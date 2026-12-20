// Durable, account-scoped local archive. The legacy localStorage snapshot remains
// the compatibility source for backup/sync; archive rows never replay counters.
const OWNER_KEY = "mss_account_stats_sources_owner_v1";
const DB = "mss_training_archive_v1";
type Row = { id: string; endedAt: number; modeId: string };
type Kind = "individual" | "group";
type Entry = { key: string; scope: string; row: Row };
const caches = new Map<string, Map<string, Row>>();
const loading = new Map<string, Promise<void>>();
const pending = new Map<string, Map<string, Row>>();
const writing = new Map<string, Promise<void>>();
const warned = new Set<string>();
let database: Promise<IDBDatabase> | undefined;
export function trainingArchiveOwner(): string | null {
  try { return localStorage.getItem(OWNER_KEY)?.trim() || null; } catch { return null; }
}
function openDB(): Promise<IDBDatabase> {
  if (!database) database = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore("sessions", { keyPath: "key" });
      store.createIndex("scope", "scope");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("Training archive blocked"));
  }).catch(error => { database = undefined; throw error; }) as Promise<IDBDatabase>;
  return database;
}
function report(error: unknown) {
  console.warn("[training-archive] Persistence unavailable", error);
  window.dispatchEvent(new CustomEvent("dc-training-storage-error", { detail: { message: String(error) } }));
}
function scopeFor(kind: Kind) {
  const uid = trainingArchiveOwner();
  if (!uid) return null;
  try {
    const generation = localStorage.getItem(`mss_training_archive_generation:${uid}:${kind}`);
    return JSON.stringify(generation ? [uid, kind, generation] : [uid, kind]);
  } catch { return null; }
}
/** Isolate previously archived rows after a snapshot is replaced; never replay them into restored data. */
export function isolateTrainingArchiveAfterRestore(kind: Kind) {
  const uid = trainingArchiveOwner();
  if (!uid) return;
  try {
    localStorage.setItem(`mss_training_archive_generation:${uid}:${kind}`, crypto.randomUUID());
  } catch (error) { report(error); }
}
function notify(kind: Kind) {
  window.dispatchEvent(new Event(kind === "individual" ? "dc-training-history-updated" : "dc-training-group-history-updated"));
}
function hydrate(scope: string, kind: Kind) {
  if (loading.has(scope)) return loading.get(scope)!;
  const work = openDB().then(db => new Promise<void>((resolve, reject) => {
    const req = db.transaction("sessions", "readonly").objectStore("sessions").index("scope").getAll(scope);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const cache = caches.get(scope) || new Map<string, Row>();
      for (const entry of req.result as Entry[]) if (!cache.has(entry.row.id)) cache.set(entry.row.id, entry.row);
      caches.set(scope, cache); resolve();
    };
  })).then(() => { if (scopeFor(kind) === scope) notify(kind); }).catch(error => { loading.delete(scope); report(error); });
  loading.set(scope, work);
  return work;
}
/** Wait for the scoped archive before a one-shot historical statistics rebuild. */
export async function awaitTrainingIndividualArchive(): Promise<void> {
  const scope=scopeFor("individual");
  if(scope)await hydrate(scope,"individual");
}
/** Only archive a known account's rows; never attach anonymous data automatically. */
export function archiveTrainingRows(kind: Kind, rows: Row[]): Promise<boolean> {
  const scope = scopeFor(kind);
  if (!scope || !rows.length) return Promise.resolve(false);
  hydrate(scope, kind);
  return openDB().then(db => new Promise<boolean>((resolve, reject) => {
    const tx = db.transaction("sessions", "readwrite");
    const store = tx.objectStore("sessions");
    for (const row of rows) store.put({ key: JSON.stringify([scope, row.id]), scope, row });
    tx.oncomplete = () => {
      const cache = caches.get(scope) || new Map<string, Row>();
      for (const row of rows) cache.set(row.id, row);
      caches.set(scope, cache); resolve(true);
    };
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Archive transaction aborted"));
  })).catch(error => { report(error); return false; });
}
/** Require a matching snapshot anchor: an empty/replaced snapshot must not
 * silently resurrect an unrelated archive. Recent snapshot wins on conflicts. */
export function mergeTrainingArchive<T extends Row>(kind: Kind, recent: T[]): T[] {
  const scope = scopeFor(kind);
  if (scope) hydrate(scope, kind);
  const cache = scope ? caches.get(scope) : undefined;
  const merged = new Map<string, T>();
  if (cache && recent.some(row => cache.has(row.id))) for (const row of cache.values()) merged.set(row.id, row as T);
  for (const row of recent) merged.set(row.id, row);
  for (const row of pending.get(scope || `anonymous:${kind}`)?.values() || []) merged.set(row.id, row as T);
  return Array.from(merged.values()).sort((a,b) => b.endedAt - a.endedAt);
}


// Embedded in the canonical IDB snapshot, not written to the generic KV store.
export const TRAINING_ARCHIVE_BACKUP_KEY = "mss_training_archive_snapshot_v1";
const KINDS = ["individual", "group"] as const;
const KEYS = { individual: "dc_training_sessions_v3", group: "dc_training_group_sessions_v4" } as const;
type ArchiveSnapshot = { version: 1; ownerUserId: string; individual: Row[]; group: Row[] };
function validRow(row: any): row is Row {
  return !!row && typeof row.id === "string" && !!row.id && typeof row.modeId === "string" && !!row.modeId && Number.isFinite(row.endedAt) && row.endedAt >= 0;
}
function uniqueRows(rows: Row[]): Row[] {
  return Array.from(new Map(rows.map(row => [row.id, row])).values()).sort((a,b) => b.endedAt - a.endedAt);
}
function readRecent(kind: Kind, values: Record<string,string>): Row[] {
  const rows = JSON.parse(values[KEYS[kind]] ?? "[]");
  if (!Array.isArray(rows) || !rows.every(validRow)) throw new Error("Invalid TRAINING session snapshot: " + kind);
  return uniqueRows(rows);
}
async function readScope(scope: string): Promise<Row[]> {
  const db = await openDB();
  return new Promise((resolve,reject) => {
    const req = db.transaction("sessions", "readonly").objectStore("sessions").index("scope").getAll(scope);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const rows = (req.result as Entry[]).map(entry => entry.row);
      if (!rows.every(validRow)) reject(new Error("Invalid TRAINING archive rows"));
      else resolve(rows);
    };
  });
}
export async function exportTrainingArchiveSnapshot(uid: string | null, values: Record<string,string>): Promise<ArchiveSnapshot | null> {
  if (!uid || trainingArchiveOwner() !== uid) return null;
  const result: ArchiveSnapshot = { version: 1, ownerUserId: uid, individual: [], group: [] };
  for (const kind of KINDS) {
    const scope = scopeFor(kind);
    if (!scope) throw new Error("TRAINING archive scope unavailable");
    if (pending.get(scope)?.size) throw new Error("TRAINING quota recovery pending; retry backup after storage commit");
    const recent = readRecent(kind, values);
    const archived = await readScope(scope);
    if (scopeFor(kind) !== scope) throw new Error("TRAINING account or archive changed during export");
    // An anchor prevents stale account-sync snapshots from resurrecting deleted rows.
    const archivedIds = new Set(archived.map(row => row.id));
    if (archived.length && !recent.some(row => archivedIds.has(row.id))) {
      throw new Error("TRAINING archive has no matching local snapshot; backup stopped to avoid data loss or resurrection");
    }
    result[kind] = uniqueRows([...archived, ...recent]);
  }
  return result.individual.length || result.group.length ? result : null;
}
export function validateTrainingArchiveSnapshot(value: unknown, uid: string | null, values?: Record<string,string>): ArchiveSnapshot | null {
  if (value === undefined) return null;
  const data = value as ArchiveSnapshot;
  if (!data || data.version !== 1 || !uid || data.ownerUserId !== uid || !KINDS.every(kind => Array.isArray(data[kind]) && data[kind].every(validRow))) {
    throw new Error("Invalid TRAINING archive or account mismatch");
  }
  if (values) for (const kind of KINDS) readRecent(kind, values);
  return data;
}
/** Restore both collections in a fresh generation. Never replay aggregate counters. */
export async function restoreTrainingArchiveSnapshot(data: ArchiveSnapshot, values: Record<string,string>): Promise<void> {
  const uid = trainingArchiveOwner();
  if (!uid || uid !== data.ownerUserId) throw new Error("TRAINING account namespace unavailable during restore");
  const generation = crypto.randomUUID();
  const scopes = KINDS.map(kind => JSON.stringify([uid, kind, generation]));
  const rows = KINDS.map(kind => uniqueRows([...data[kind], ...readRecent(kind, values)]));
  const db = await openDB();
  await new Promise<void>((resolve,reject) => {
    const tx = db.transaction("sessions", "readwrite");
    const store = tx.objectStore("sessions");
    rows.forEach((list,i) => list.forEach(row => store.put({ key: JSON.stringify([scopes[i], row.id]), scope: scopes[i], row })));
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error("TRAINING archive restore aborted"));
    tx.onerror = () => reject(tx.error);
  });
  if (trainingArchiveOwner() !== uid) throw new Error("TRAINING account changed during restore");
  KINDS.forEach((kind,i) => {
    // Restore the recent anchor even when the old snapshot contained no local rows.
    localStorage.setItem(KEYS[kind], JSON.stringify(rows[i].slice(0, kind === "individual" ? 600 : 300)));
    localStorage.setItem(`mss_training_archive_generation:${uid}:${kind}`, generation);
    caches.set(scopes[i], new Map(rows[i].map(row => [row.id,row])));
    notify(kind);
  });
}
/** Only compact after every row has been committed, and only if the snapshot has not changed. */
export function persistTrainingArchive(kind: Kind, rows: Row[], recentLimit: number): void {
  const scope = scopeFor(kind);
  if (!scope || !rows.length) return;
  const key = KEYS[kind];
  const expected = localStorage.getItem(key);
  void archiveTrainingRows(kind, rows).then(ok => {
    if (!ok || scopeFor(kind) !== scope || localStorage.getItem(key) !== expected) return;
    if (rows.length > recentLimit) localStorage.setItem(key, JSON.stringify(rows.slice(0,recentLimit)));
    notify(kind);
  }).catch(report);
}

/** Keep quota-failed rows visible immediately, then commit before compacting.
 * No deletion of the legacy snapshot until IDB has confirmed the transaction. */
export function queueTrainingQuotaRecovery(kind: Kind, rows: Row[]): void {
  const scope = scopeFor(kind);
  const token = scope || `anonymous:${kind}`;
  const buffer = pending.get(token) || new Map<string, Row>();
  for (const row of rows) buffer.set(row.id, row);
  pending.set(token, buffer);
  if (writing.has(token)) return;
  const warn = () => {
    if (warned.has(token)) return;
    warned.add(token);
    try { window.alert("TRAINING : stockage saturé. Les résultats restent en mémoire, mais leur sauvegarde n’est pas confirmée. Ne ferme pas MSS avant d’avoir sécurisé tes données."); } catch {}
  };
  if (!scope) { warn(); return; }
  const key = KEYS[kind];
  const work = (async () => {
    while (buffer.size && scopeFor(kind) === scope) {
      const batch = [...buffer.values()];
      const expected = localStorage.getItem(key);
      if (!await archiveTrainingRows(kind, batch)) { warn(); return; }
      if (scopeFor(kind) !== scope) return;
      if (localStorage.getItem(key) !== expected) { warn(); return; }
      // Preserve a full existing row as anchor; choose the smallest committed row
      // to release quota without losing any telemetry from the durable archive.
      const anchor = batch.reduce((a,b) => JSON.stringify(a).length <= JSON.stringify(b).length ? a : b);
      try { localStorage.setItem(key, JSON.stringify([anchor])); }
      catch (error) { report(error); warn(); return; }
      for (const row of batch) if (buffer.get(row.id) === row) buffer.delete(row.id);
      warned.delete(token);
      notify(kind);
    }
  })().catch(error => { report(error); warn(); }).finally(() => { writing.delete(token); });
  writing.set(token, work);
}
export function retryTrainingQuotaRecovery(kind: Kind): void {
  const token = scopeFor(kind) || `anonymous:${kind}`;
  const rows = pending.get(token);
  if (rows?.size) queueTrainingQuotaRecovery(kind, [...rows.values()]);
}
export function hasPendingTrainingRecovery(kind: Kind): boolean {
  return !!pending.get(scopeFor(kind) || `anonymous:${kind}`)?.size;
}
export function hasPendingTrainingRow(kind: Kind, id: string): boolean {
  return pending.get(scopeFor(kind) || `anonymous:${kind}`)?.has(id) || false;
}
