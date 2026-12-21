import { HISTORY_INCIDENT_LOCAL_ONLY } from "./historyIncidentMode";
import { stableLiveJSON } from "./historyLiveSyncPolicy";
import { getCanonicalAccountScopeId } from "./canonicalAccountScope";
import { decodeStoredHistoryPayload } from "./historyPayloadCodec";

export const HISTORY_V4_SCHEMA_VERSION = 4 as const;
export const HISTORY_DB_BASE_V4 = "dc-store-v1";
export const HISTORY_DB_VERSION_V4 = 4;

export const HISTORY_V4_HEADERS = "match_headers_v4";
export const HISTORY_V4_PAYLOADS = "match_payloads_v4";
export const HISTORY_V4_TOMBSTONES = "match_tombstones_v4";
export const HISTORY_V4_INDEX = "match_index_v4";

const LEGACY_HEADERS = "history_headers";
const LEGACY_DETAILS = "history_details";
const META_ID = "__history_v4_meta__";

type AnyRecord = Record<string, any>;

export type HistoryV4Tombstone = {
  id: string;
  matchId?: string;
  deletedAt: number;
  reason: string;
  schemaVersion: 4;
};

export type HistoryV4IndexRow = {
  id: string;
  matchId?: string;
  kind: "match" | "meta";
  schemaVersion: 4;
  status?: string;
  mode?: string;
  createdAt?: number;
  updatedAt?: number;
  finishedAt?: number;
  playerIds?: string[];
  deleted?: boolean;
  revision?: number;
  migratedAt?: number;
  lastBackfillAt?: number;
};


export type HistoryV4AuthorityStamp = {
  schemaVersion: 4;
  activeRows: number;
  finishedRows: number;
  maxUpdatedAt: number;
  revisionSum: number;
  fingerprint: string;
};

export type HistoryV4Snapshot = {
  schemaVersion: 4;
  rows: Record<string, any>;
  tombstones: Record<string, HistoryV4Tombstone>;
  meta: {
    exportedAt: number;
    activeRows: number;
    tombstones: number;
  };
};

function cleanId(value: any): string {
  return String(value ?? "").trim();
}

function toTs(value: any): number {
  const n = Number(value || 0);
  if (Number.isFinite(n) && n > 0) return n;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 0;
}


function fnv1a32(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

function indexRowIsFinished(row: HistoryV4IndexRow): boolean {
  const status = String(row?.status || "").trim().toLowerCase();
  return ["finished", "done", "ended", "complete", "completed", "match_end"].includes(status) || toTs(row?.finishedAt) > 0;
}

export function historyV4DbName(): string {
  const uid = getCanonicalAccountScopeId();
  return uid ? `${HISTORY_DB_BASE_V4}:${uid}` : HISTORY_DB_BASE_V4;
}

function ensureIndex(store: IDBObjectStore, name: string, path: string, options?: IDBIndexParameters): void {
  try {
    if (!(store.indexNames as any)?.contains?.(name)) store.createIndex(name, path, options || { unique: false });
  } catch {
    try { store.createIndex(name, path, options || { unique: false }); } catch {}
  }
}

/** Called from every history DB upgrader so DB version 4 can never exist without the canonical stores. */
export function ensureHistoryV4Stores(db: IDBDatabase, tx?: IDBTransaction | null): void {
  const getOrCreate = (name: string): IDBObjectStore => {
    if (!db.objectStoreNames.contains(name)) return db.createObjectStore(name, { keyPath: "id" });
    if (!tx) throw new Error(`History V4 upgrade transaction missing for ${name}`);
    return tx.objectStore(name);
  };

  const headers = getOrCreate(HISTORY_V4_HEADERS);
  ensureIndex(headers, "by_updatedAt", "updatedAt");
  ensureIndex(headers, "by_createdAt", "createdAt");
  ensureIndex(headers, "by_status", "status");
  ensureIndex(headers, "by_matchId", "matchId");

  const payloads = getOrCreate(HISTORY_V4_PAYLOADS);
  ensureIndex(payloads, "by_updatedAt", "updatedAt");

  const tombstones = getOrCreate(HISTORY_V4_TOMBSTONES);
  ensureIndex(tombstones, "by_deletedAt", "deletedAt");

  const index = getOrCreate(HISTORY_V4_INDEX);
  ensureIndex(index, "by_updatedAt", "updatedAt");
  ensureIndex(index, "by_createdAt", "createdAt");
  ensureIndex(index, "by_status", "status");
  ensureIndex(index, "by_mode", "mode");
  ensureIndex(index, "by_deleted", "deleted");
}

let dbCache: { name: string; db: IDBDatabase | null; pending: Promise<IDBDatabase> | null } = { name: "", db: null, pending: null };

function clearDbCache(): void {
  try { dbCache.db?.close?.(); } catch {}
  dbCache = { name: "", db: null, pending: null };
}

export function openHistoryV4Db(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("IndexedDB unavailable"));
  const name = historyV4DbName();
  if (dbCache.name === name && dbCache.db) return Promise.resolve(dbCache.db);
  if (dbCache.name === name && dbCache.pending) return dbCache.pending;
  if (dbCache.name && dbCache.name !== name) clearDbCache();

  const pending = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(name, HISTORY_DB_VERSION_V4);
    req.onupgradeneeded = () => {
      try {
        // Keep the legacy split stores available because History.list/get still use them during the transition.
        if (!req.result.objectStoreNames.contains(LEGACY_HEADERS)) {
          const st = req.result.createObjectStore(LEGACY_HEADERS, { keyPath: "id" });
          ensureIndex(st, "by_updatedAt", "updatedAt");
          ensureIndex(st, "by_matchId", "matchId");
        }
        if (!req.result.objectStoreNames.contains(LEGACY_DETAILS)) {
          const st = req.result.createObjectStore(LEGACY_DETAILS, { keyPath: "id" });
          ensureIndex(st, "by_updatedAt", "updatedAt");
        }
        ensureHistoryV4Stores(req.result, req.transaction);
      } catch (error) {
        console.warn("[history-v4] schema upgrade warning", error);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      try {
        db.onversionchange = () => { try { db.close(); } catch {} clearDbCache(); };
        (db as any).onclose = () => { if (dbCache.db === db) clearDbCache(); };
      } catch {}
      dbCache = { name, db, pending: null };
      resolve(db);
    };
    req.onerror = () => {
      if (dbCache.name === name) dbCache.pending = null;
      reject(req.error || new Error("History V4 IndexedDB open failed"));
    };
    req.onblocked = () => reject(new Error("History V4 IndexedDB upgrade blocked"));
  });
  dbCache = { name, db: null, pending };
  return pending;
}

function reqValue<T = any>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("History V4 transaction aborted"));
  });
}

async function getAll(store: IDBObjectStore): Promise<any[]> {
  if (typeof (store as any).getAll === "function") return (await reqValue((store as any).getAll())) || [];
  const rows: any[] = [];
  await new Promise<void>((resolve, reject) => {
    const req = store.openCursor();
    req.onsuccess = () => {
      const cur = req.result as IDBCursorWithValue | null;
      if (!cur) return resolve();
      rows.push(cur.value);
      cur.continue();
    };
    req.onerror = () => reject(req.error);
  });
  return rows;
}

function isFinished(rec: any): boolean {
  const status = String(rec?.status || rec?.summary?.status || "").trim().toLowerCase();
  return ["finished", "done", "ended", "complete", "completed", "match_end"].includes(status)
    || !!rec?.winnerId || rec?.summary?.finished === true || toTs(rec?.finishedAt) > 0;
}

function inferMode(rec: any): string {
  const parts = [rec?.game, rec?.mode, rec?.kind, rec?.variant, rec?.variantId, rec?.summary?.mode, rec?.summary?.variantId]
    .filter(Boolean).map((value) => String(value).toLowerCase()).join(" ");
  if (parts.includes("x01") || parts.includes("301") || parts.includes("501")) return "x01";
  if (parts.includes("cricket") || parts.includes("cut throat") || parts.includes("cut_throat")) return "cricket";
  if (parts.includes("babyfoot") || parts.includes("foosball")) return "babyfoot";
  return cleanId(rec?.mode || rec?.game || rec?.kind || "unknown").toLowerCase() || "unknown";
}

function collectPlayerIds(rec: any): string[] {
  const values: string[] = [];
  const add = (value: any) => { const id = cleanId(value); if (id && !values.includes(id)) values.push(id); };
  const players = Array.isArray(rec?.players) ? rec.players : [];
  for (const player of players) add(player?.profileId || player?.playerId || player?.id || player?.uid);
  const summaryPlayers = Array.isArray(rec?.summary?.players) ? rec.summary.players : [];
  for (const player of summaryPlayers) add(player?.profileId || player?.playerId || player?.id || player?.uid);
  add(rec?.winnerId);
  return values;
}

function toCanonicalHeader(rec: any): any {
  const out: any = { ...(rec || {}) };
  delete out.payload;
  delete out.payloadCompressed;
  out.schemaVersion = HISTORY_V4_SCHEMA_VERSION;
  out.canonicalHistory = true;
  return out;
}

function toCanonicalPayload(id: string, rec: any, payloadCompressed?: string): any {
  const updatedAt = toTs(rec?.updatedAt) || Date.now();
  return {
    id,
    matchId: cleanId(rec?.matchId || id) || id,
    schemaVersion: HISTORY_V4_SCHEMA_VERSION,
    createdAt: toTs(rec?.createdAt) || updatedAt,
    updatedAt,
    payloadCompressed: String(payloadCompressed ?? rec?.payloadCompressed ?? ""),
  };
}

function toCanonicalIndex(id: string, rec: any, revision: number, deleted = false): HistoryV4IndexRow {
  return {
    id,
    matchId: cleanId(rec?.matchId || id) || id,
    kind: "match",
    schemaVersion: HISTORY_V4_SCHEMA_VERSION,
    status: String(rec?.status || ""),
    mode: inferMode(rec),
    createdAt: toTs(rec?.createdAt) || undefined,
    updatedAt: toTs(rec?.updatedAt) || Date.now(),
    finishedAt: toTs(rec?.finishedAt || rec?.summary?.finishedAt) || undefined,
    playerIds: collectPlayerIds(rec),
    deleted,
    revision: Math.max(1, Number(revision || 1)),
  };
}

function decodePayload(raw: any): any | null {
  return decodeStoredHistoryPayload(raw);
}

let backfillPromise: Promise<{ migrated: number; active: number }> | null = null;

export async function ensureHistoryV4Backfill(): Promise<{ migrated: number; active: number }> {
  if (backfillPromise) return backfillPromise;
  backfillPromise = (async () => {
    const db = await openHistoryV4Db();
    if (!db.objectStoreNames.contains(LEGACY_HEADERS) || !db.objectStoreNames.contains(LEGACY_DETAILS)) {
      return { migrated: 0, active: 0 };
    }

    const metaTx = db.transaction(HISTORY_V4_INDEX, "readonly");
    const meta = await reqValue<any>(metaTx.objectStore(HISTORY_V4_INDEX).get(META_ID)).catch(() => null);
    await txDone(metaTx).catch(() => {});
    if (Number(meta?.schemaVersion || 0) === HISTORY_V4_SCHEMA_VERSION && Number(meta?.migratedAt || 0) > 0) {
      // V123 SINGLE SOURCE: le marqueur de migration ne suffit pas. Certains anciens
      // restores/imports ont encore pu écrire dans les stores legacy APRÈS la création
      // du marqueur V4. On vérifie donc qu'aucune ligne legacy absente/plus récente
      // n'attend d'être absorbée par History V4 avant de considérer le backfill terminé.
      const probeTx = db.transaction([LEGACY_HEADERS, HISTORY_V4_INDEX], "readonly");
      const [legacyHeadersProbe, all] = await Promise.all([
        getAll(probeTx.objectStore(LEGACY_HEADERS)).catch(() => []),
        getAll(probeTx.objectStore(HISTORY_V4_INDEX)).catch(() => []),
      ]);
      await txDone(probeTx).catch(() => {});
      const activeRows = all.filter((row) => row?.kind === "match" && !row?.deleted);
      const byId = new Map(activeRows.map((row) => [cleanId(row?.id), row]));
      const needsReconcile = legacyHeadersProbe.some((row) => {
        const id = cleanId(row?.id || row?.matchId);
        if (!id) return false;
        const current = byId.get(id);
        if (!current) return true;
        return toTs(row?.updatedAt) > toTs(current?.updatedAt);
      });
      if (!needsReconcile) return { migrated: 0, active: activeRows.length };
    }

    const readTx = db.transaction([LEGACY_HEADERS, LEGACY_DETAILS, HISTORY_V4_HEADERS, HISTORY_V4_INDEX, HISTORY_V4_TOMBSTONES], "readonly");
    const [legacyHeaders, legacyDetails, currentHeaders, currentIndex, currentTombstones] = await Promise.all([
      getAll(readTx.objectStore(LEGACY_HEADERS)),
      getAll(readTx.objectStore(LEGACY_DETAILS)),
      getAll(readTx.objectStore(HISTORY_V4_HEADERS)),
      getAll(readTx.objectStore(HISTORY_V4_INDEX)),
      getAll(readTx.objectStore(HISTORY_V4_TOMBSTONES)),
    ]);
    await txDone(readTx).catch(() => {});

    const detailById = new Map<string, any>();
    for (const row of legacyDetails) detailById.set(cleanId(row?.id || row?.matchId), row);
    const existingHeaderById = new Map<string, any>();
    for (const row of currentHeaders) existingHeaderById.set(cleanId(row?.id || row?.matchId), row);
    const existingIndexById = new Map<string, any>();
    for (const row of currentIndex) if (row?.kind === "match") existingIndexById.set(cleanId(row?.id), row);

    const blockedIds = new Set(currentTombstones.map(row => cleanId(row?.id)));
    let migrated = 0;
    const writeTx = db.transaction([HISTORY_V4_HEADERS, HISTORY_V4_PAYLOADS, HISTORY_V4_INDEX], "readwrite");
    const hStore = writeTx.objectStore(HISTORY_V4_HEADERS);
    const pStore = writeTx.objectStore(HISTORY_V4_PAYLOADS);
    const iStore = writeTx.objectStore(HISTORY_V4_INDEX);
    for (const raw of legacyHeaders) {
      const id = cleanId(raw?.id || raw?.matchId);
      if (!id) continue;
      const existing = existingHeaderById.get(id);
      // Never downgrade a V4 record with an older legacy mirror.
      if (existing && toTs(existing?.updatedAt) > toTs(raw?.updatedAt)) continue;
      const detail = detailById.get(id) || null;
      if (HISTORY_INCIDENT_LOCAL_ONLY && (existing || existingIndexById.get(id)?.deleted || blockedIds.has(id) || !decodePayload(detail?.payloadCompressed || raw?.payloadCompressed))) continue;
      hStore.put(toCanonicalHeader({ ...raw, id, matchId: cleanId(raw?.matchId || id) || id }));
      pStore.put(toCanonicalPayload(id, raw, detail?.payloadCompressed || raw?.payloadCompressed || ""));
      const previousRevision = Number(existingIndexById.get(id)?.revision || 0);
      iStore.put(toCanonicalIndex(id, raw, Math.max(1, previousRevision || 1), false));
      migrated += 1;
    }
    iStore.put({
      id: META_ID,
      kind: "meta",
      schemaVersion: HISTORY_V4_SCHEMA_VERSION,
      migratedAt: Date.now(),
      lastBackfillAt: Date.now(),
      deleted: false,
    } satisfies HistoryV4IndexRow);
    await txDone(writeTx);

    return { migrated, active: legacyHeaders.length };
  })();
  try {
    return await backfillPromise;
  } finally {
    backfillPromise = null;
  }
}

export async function upsertCanonicalHistoryV4(rec: any, payloadCompressed?: string): Promise<boolean> {
  const id = cleanId(rec?.id || rec?.matchId || rec?.resumeId);
  if (!id) return false;
  await ensureHistoryV4Backfill();
  const db = await openHistoryV4Db();

  const readTx = db.transaction([HISTORY_V4_HEADERS, HISTORY_V4_INDEX, HISTORY_V4_TOMBSTONES], "readonly");
  const [existing, existingIndex, tombstone] = await Promise.all([
    reqValue<any>(readTx.objectStore(HISTORY_V4_HEADERS).get(id)).catch(() => null),
    reqValue<any>(readTx.objectStore(HISTORY_V4_INDEX).get(id)).catch(() => null),
    reqValue<any>(readTx.objectStore(HISTORY_V4_TOMBSTONES).get(id)).catch(() => null),
  ]);
  await txDone(readTx).catch(() => {});
  if (tombstone) return false;
  if (existing && isFinished(existing) && !isFinished(rec)) return false;

  const merged = existing && isFinished(existing) && isFinished(rec)
    ? { ...existing, ...rec, createdAt: toTs(existing?.createdAt) || toTs(rec?.createdAt), finishedAt: Math.max(toTs(existing?.finishedAt), toTs(rec?.finishedAt)) || undefined }
    : { ...(existing || {}), ...(rec || {}) };
  merged.id = id;
  merged.matchId = cleanId(merged?.matchId || id) || id;
  merged.updatedAt = Math.max(toTs(existing?.updatedAt), toTs(rec?.updatedAt)) || Date.now();

  const tx = db.transaction([HISTORY_V4_HEADERS, HISTORY_V4_PAYLOADS, HISTORY_V4_INDEX], "readwrite");
  tx.objectStore(HISTORY_V4_HEADERS).put(toCanonicalHeader(merged));
  tx.objectStore(HISTORY_V4_PAYLOADS).put(toCanonicalPayload(id, merged, payloadCompressed));
  tx.objectStore(HISTORY_V4_INDEX).put(toCanonicalIndex(id, merged, Number(existingIndex?.revision || 0) + 1, false));
  await txDone(tx);
  return true;
}

export async function tombstoneCanonicalHistoryV4(idsInput: Iterable<any>, reason = "user_delete"): Promise<number> {
  await ensureHistoryV4Backfill();
  const ids = Array.from(new Set(Array.from(idsInput || []).map(cleanId).filter(Boolean)));
  if (!ids.length) return 0;
  const db = await openHistoryV4Db();
  const tx = db.transaction([HISTORY_V4_TOMBSTONES, HISTORY_V4_INDEX], "readwrite");
  const tStore = tx.objectStore(HISTORY_V4_TOMBSTONES);
  const iStore = tx.objectStore(HISTORY_V4_INDEX);
  const now = Date.now();
  for (const id of ids) {
    tStore.put({ id, matchId: id, deletedAt: now, reason, schemaVersion: HISTORY_V4_SCHEMA_VERSION } satisfies HistoryV4Tombstone);
    const req = iStore.get(id);
    req.onsuccess = () => {
      const current = req.result as HistoryV4IndexRow | undefined;
      if (current) iStore.put({ ...current, deleted: true, updatedAt: Math.max(Number(current.updatedAt || 0), now) });
    };
  }
  await txDone(tx);
  return ids.length;
}

export async function tombstoneAllCanonicalHistoryV4(reason = "user_clear"): Promise<number> {
  await ensureHistoryV4Backfill();
  const db = await openHistoryV4Db();
  const tx = db.transaction(HISTORY_V4_INDEX, "readonly");
  const rows = await getAll(tx.objectStore(HISTORY_V4_INDEX));
  await txDone(tx).catch(() => {});
  const ids = rows.filter((row) => row?.kind === "match" && !row?.deleted).map((row) => cleanId(row?.id)).filter(Boolean);
  return tombstoneCanonicalHistoryV4(ids, reason);
}

export async function reviveCanonicalHistoryV4(idsInput: Iterable<any>): Promise<number> {
  await ensureHistoryV4Backfill();
  const ids = Array.from(new Set(Array.from(idsInput || []).map(cleanId).filter(Boolean)));
  if (!ids.length) return 0;
  const db = await openHistoryV4Db();
  const tx = db.transaction([HISTORY_V4_TOMBSTONES, HISTORY_V4_INDEX], "readwrite");
  const tStore = tx.objectStore(HISTORY_V4_TOMBSTONES);
  const iStore = tx.objectStore(HISTORY_V4_INDEX);
  for (const id of ids) {
    tStore.delete(id);
    const req = iStore.get(id);
    req.onsuccess = () => {
      const current = req.result as HistoryV4IndexRow | undefined;
      if (current) iStore.put({ ...current, deleted: false, updatedAt: Math.max(Number(current.updatedAt || 0), Date.now()) });
    };
  }
  await txDone(tx);
  return ids.length;
}

// A replace-mode restore can temporarily hide matches absent from an old backup.
// This is not a user deletion. Only lift that precise marker after a remote match
// has been confirmed. Never lift user_delete/user_clear/superseded tombstones.
export async function reviveHistoryRestoreGapV4(id: string): Promise<boolean> {
  const scope = historyV4DbName();
  await ensureHistoryV4Backfill();
  if (historyV4DbName() !== scope) return false;
  const db = await openHistoryV4Db();
  if (historyV4DbName() !== scope) return false;
  const tx = db.transaction([HISTORY_V4_TOMBSTONES, HISTORY_V4_INDEX], "readwrite");
  const done = txDone(tx);
  const tombstones = tx.objectStore(HISTORY_V4_TOMBSTONES);
  const indexes = tx.objectStore(HISTORY_V4_INDEX);
  let revived = false;
  const req = tombstones.get(id);
  req.onsuccess = () => {
    if (req.result?.reason !== "restore_replace") return;
    tombstones.delete(id);
    const indexReq = indexes.get(id);
    indexReq.onsuccess = () => {
      if (indexReq.result) indexes.put({ ...indexReq.result, deleted: false });
    };
    revived = true;
  };
  await done;
  return revived && historyV4DbName() === scope;
}

export async function listCanonicalHistoryV4(options?: { hydratePayload?: boolean; includeCompressed?: boolean; includeDeleted?: boolean }): Promise<any[]> {
  await ensureHistoryV4Backfill();
  const db = await openHistoryV4Db();
  const withPayload = !!(options?.hydratePayload || options?.includeCompressed);
  const stores = withPayload
    ? [HISTORY_V4_HEADERS, HISTORY_V4_PAYLOADS, HISTORY_V4_TOMBSTONES, HISTORY_V4_INDEX]
    : [HISTORY_V4_HEADERS, HISTORY_V4_TOMBSTONES, HISTORY_V4_INDEX];
  const tx = db.transaction(stores, "readonly");
  const done = txDone(tx);
  const [headers, tombstones, indexes, payloads] = await Promise.all([
    getAll(tx.objectStore(HISTORY_V4_HEADERS)),
    getAll(tx.objectStore(HISTORY_V4_TOMBSTONES)),
    getAll(tx.objectStore(HISTORY_V4_INDEX)),
    withPayload ? getAll(tx.objectStore(HISTORY_V4_PAYLOADS)) : Promise.resolve([]),
  ]);
  await done;

  const payloadById = withPayload ? new Map(payloads.map((row) => [cleanId(row?.id), row])) : new Map<string, any>();
  const tombstoneIds = new Set(tombstones.map((row) => cleanId(row?.id)).filter(Boolean));
  const indexById = new Map(indexes.filter((row) => row?.kind === "match").map((row) => [cleanId(row?.id), row]));
  const out: any[] = [];
  for (const header of headers) {
    const id = cleanId(header?.id || header?.matchId);
    if (!id) continue;
    const deleted = tombstoneIds.has(id) || indexById.get(id)?.deleted === true;
    if (deleted && !options?.includeDeleted) continue;
    const row: any = { ...header, id, matchId: cleanId(header?.matchId || id) || id };
    if (withPayload) {
      const payloadRow = payloadById.get(id) || null;
      row.payloadCompressed = String(payloadRow?.payloadCompressed || "");
      if (options?.hydratePayload) {
        const payload = decodePayload(row.payloadCompressed);
        if (payload && typeof payload === "object") row.payload = payload;
      }
    }
    if (deleted) row.deleted = true;
    out.push(row);
  }
  out.sort((a, b) => (toTs(b?.updatedAt) || toTs(b?.createdAt)) - (toTs(a?.updatedAt) || toTs(a?.createdAt)));
  return out;
}

export async function getCanonicalHistoryV4(idInput: any, options?: { hydratePayload?: boolean; includeDeleted?: boolean }): Promise<any | null> {
  const wanted = cleanId(idInput);
  if (!wanted) return null;
  await ensureHistoryV4Backfill();
  const db = await openHistoryV4Db();

  const stores = options?.hydratePayload
    ? [HISTORY_V4_HEADERS, HISTORY_V4_PAYLOADS, HISTORY_V4_TOMBSTONES, HISTORY_V4_INDEX]
    : [HISTORY_V4_HEADERS, HISTORY_V4_TOMBSTONES, HISTORY_V4_INDEX];
  const tx = db.transaction(stores, "readonly");
  const headers = tx.objectStore(HISTORY_V4_HEADERS);
  let header = await reqValue<any>(headers.get(wanted)).catch(() => null);
  if (!header) {
    try { header = await reqValue<any>(headers.index("by_matchId").get(wanted)).catch(() => null); } catch {}
  }
  if (!header) {
    await txDone(tx).catch(() => {});
    return null;
  }

  const id = cleanId(header?.id || header?.matchId || wanted);
  const [tombstone, indexRow] = await Promise.all([
    reqValue<any>(tx.objectStore(HISTORY_V4_TOMBSTONES).get(id)).catch(() => null),
    reqValue<any>(tx.objectStore(HISTORY_V4_INDEX).get(id)).catch(() => null),
  ]);
  const deleted = !!tombstone || indexRow?.deleted === true;
  if (deleted && !options?.includeDeleted) {
    await txDone(tx).catch(() => {});
    return null;
  }

  const row: any = { ...header, id, matchId: cleanId(header?.matchId || id) || id };
  if (options?.hydratePayload) {
    const payloadRow = await reqValue<any>(tx.objectStore(HISTORY_V4_PAYLOADS).get(id)).catch(() => null);
    row.payloadCompressed = String(payloadRow?.payloadCompressed || "");
    const payload = decodePayload(row.payloadCompressed);
    if (payload && typeof payload === "object") row.payload = payload;
  }
  await txDone(tx).catch(() => {});
  if (deleted) row.deleted = true;
  return row;
}

/** One reconciliation per stats scan; preserve actual storage IDs and account scope. */
export async function prepareCanonicalHistoryV4StatsRead() {
  const scope=historyV4DbName();
  const rows=await listCanonicalHistoryV4({hydratePayload:false,includeDeleted:false});
  if(historyV4DbName()!==scope)throw new Error("history_scope_changed");
  const db=await openHistoryV4Db();
  if(db.name!==scope||historyV4DbName()!==scope)throw new Error("history_scope_changed");
  const ids=new Set(rows.map(r=>cleanId(r.id)));
  return {rows,async get(id:string){
    if(historyV4DbName()!==scope)throw new Error("history_scope_changed");
    if(!ids.has(id))return null;
    const tx=db.transaction([HISTORY_V4_HEADERS,HISTORY_V4_PAYLOADS,HISTORY_V4_TOMBSTONES,HISTORY_V4_INDEX],"readonly");
    const done=txDone(tx);
    void done.catch(()=>{});
    const [header,payload,tombstone,index]=await Promise.all([
      reqValue<any>(tx.objectStore(HISTORY_V4_HEADERS).get(id)),
      reqValue<any>(tx.objectStore(HISTORY_V4_PAYLOADS).get(id)),
      reqValue<any>(tx.objectStore(HISTORY_V4_TOMBSTONES).get(id)),
      reqValue<any>(tx.objectStore(HISTORY_V4_INDEX).get(id)),
    ]);
    await done;
    if(historyV4DbName()!==scope)throw new Error("history_scope_changed");
    if(!header||tombstone||index?.deleted)return null;
    const row:any={...header,id,matchId:cleanId(header.matchId)||id};
    const detail=decodePayload(payload?.payloadCompressed);
    if(detail&&typeof detail==="object")row.payload=detail;
    else if(payload?.payloadCompressed)row.perfectPayloadUnread=true;
    return row;
  }};
}

export async function listHistoryV4Tombstones(): Promise<HistoryV4Tombstone[]> {
  await ensureHistoryV4Backfill();
  const db = await openHistoryV4Db();
  const tx = db.transaction(HISTORY_V4_TOMBSTONES, "readonly");
  const rows = await getAll(tx.objectStore(HISTORY_V4_TOMBSTONES));
  await txDone(tx).catch(() => {});
  return rows as HistoryV4Tombstone[];
}

export async function exportHistoryV4Snapshot(): Promise<HistoryV4Snapshot> {
  const [rows, tombstones] = await Promise.all([
    listCanonicalHistoryV4({ includeCompressed: true, includeDeleted: true }),
    listHistoryV4Tombstones(),
  ]);
  const rowMap: Record<string, any> = {};
  for (const row of rows) {
    const id = cleanId(row?.id || row?.matchId);
    if (!id) continue;
    const copy = { ...row };
    delete copy.deleted;
    rowMap[id] = copy;
  }
  const tombstoneMap: Record<string, HistoryV4Tombstone> = {};
  for (const tombstone of tombstones) if (cleanId(tombstone?.id)) tombstoneMap[cleanId(tombstone.id)] = tombstone;
  const deleted = new Set(Object.keys(tombstoneMap));
  return {
    schemaVersion: HISTORY_V4_SCHEMA_VERSION,
    rows: rowMap,
    tombstones: tombstoneMap,
    meta: {
      exportedAt: Date.now(),
      activeRows: Object.keys(rowMap).filter((id) => !deleted.has(id)).length,
      tombstones: Object.keys(tombstoneMap).length,
    },
  };
}

/** Incident recovery: restore only rows explicitly present in the selected backup.
 * All canonical + compatibility writes commit together. Existing complete active
 * records are left unchanged, including those absent from an older backup.
 */
export async function restoreHistoryV4Additive(rows: Record<string, any>, owner: string): Promise<void> {
  const activeOwner = () => String(getCanonicalAccountScopeId() || "");
  if (activeOwner() !== owner) throw new Error("Compte modifié pendant la restauration.");
  await ensureHistoryV4Backfill();
  if (activeOwner() !== owner) throw new Error("Compte modifié pendant la restauration.");
  const db = await openHistoryV4Db();
  if (activeOwner() !== owner || db.name !== historyV4DbName()) throw new Error("Compte modifié pendant la restauration.");
  const tx = db.transaction([HISTORY_V4_HEADERS, HISTORY_V4_PAYLOADS, HISTORY_V4_INDEX, HISTORY_V4_TOMBSTONES, LEGACY_HEADERS, LEGACY_DETAILS], "readwrite");
  const done = txDone(tx);
  const h = tx.objectStore(HISTORY_V4_HEADERS), p = tx.objectStore(HISTORY_V4_PAYLOADS), i = tx.objectStore(HISTORY_V4_INDEX), t = tx.objectStore(HISTORY_V4_TOMBSTONES);
  const lh = tx.objectStore(LEGACY_HEADERS), lp = tx.objectStore(LEGACY_DETAILS);
  let failure: Error | undefined;
  for (const [id, row] of Object.entries(rows)) {
    const requests = [h.get(id), p.get(id), i.get(id), t.get(id)];
    let pending = requests.length;
    for (const request of requests) request.onsuccess = () => {
      if (--pending) return;
      try {
        if (activeOwner() !== owner) throw new Error("Compte modifié pendant la restauration.");
        const [header, payload, index, tombstone] = requests.map(r => r.result);
        const active = !!header && !index?.deleted && !tombstone;
        // Do not regress a local match. Repair missing/corrupt payloads only.
        const currentPayload = decodePayload(payload?.payloadCompressed);
        const currentPartial = !!(header?.historyArchiveDetail || currentPayload?.historyArchiveDetail);
        const incomingPartial = !!row.historyArchiveDetail;
        // A genuine complete local match always wins. A reconstructed archive
        // representation can later be upgraded from a verified complete revision.
        const safeUpgrade = currentPartial && !incomingPartial && toTs(row.updatedAt) >= toTs(header?.updatedAt);
        if (active && currentPayload && typeof currentPayload === "object" && (isFinished(header) || !isFinished(row)) && !safeUpgrade) return;
        const incomingPayload = decodePayload(row.payloadCompressed);
        if (!incomingPayload || typeof incomingPayload !== "object") throw new Error(`Partie ${id} : contenu de sauvegarde absent ou illisible.`);
        // If a header already exists, retain a finished local state over a draft.
        if (active && isFinished(header) && !isFinished(row)) throw new Error(`Partie ${id} : sauvegarde incomplète (brouillon).`);
        const next = { ...row, id, matchId: cleanId(row.matchId || id) || id };
        delete next.deleted;
        t.delete(id); // only the selected, validated row is revived
        h.put(toCanonicalHeader(next));
        p.put(toCanonicalPayload(id, next, next.payloadCompressed));
        i.put(toCanonicalIndex(id, next, Number(index?.revision || 0) + 1, false));
        lh.put(toCanonicalHeader(next));
        lp.put(toCanonicalPayload(id, next, next.payloadCompressed));
      } catch (error) {
        failure = error instanceof Error ? error : new Error(String(error));
        tx.abort();
      }
    };
  }
  try { await done; } catch (error) { throw failure || error; }
  if (activeOwner() !== owner) throw new Error("Compte modifié pendant la restauration.");
  void import('./x01CanonicalIndexStoreV2').then(({ scheduleCanonicalX01IndexRebuildV2 }) => {
    scheduleCanonicalX01IndexRebuildV2('history-v4-incident-additive-restore');
  }).catch(() => {});
}

export async function importHistoryV4Snapshot(
  snapshot: Partial<HistoryV4Snapshot> | null | undefined,
  options?: { replace?: boolean },
): Promise<{ imported: number; tombstoned: number }> {
  if (!snapshot || Number(snapshot.schemaVersion || 0) !== HISTORY_V4_SCHEMA_VERSION) return { imported: 0, tombstoned: 0 };
  await ensureHistoryV4Backfill();
  const rows = snapshot.rows && typeof snapshot.rows === "object" ? snapshot.rows : {};
  const incomingTombstones = snapshot.tombstones && typeof snapshot.tombstones === "object" ? snapshot.tombstones : {};

  if (options?.replace) {
    // Une restauration autoritaire ne doit ni relancer le backfill pour chaque
    // match, ni fusionner silencieusement les anciennes versions locales.
    const db = await openHistoryV4Db();
    const tx = db.transaction([HISTORY_V4_HEADERS, HISTORY_V4_PAYLOADS, HISTORY_V4_INDEX, HISTORY_V4_TOMBSTONES], "readwrite");
    const done = txDone(tx);
    const h = tx.objectStore(HISTORY_V4_HEADERS);
    const p = tx.objectStore(HISTORY_V4_PAYLOADS);
    const i = tx.objectStore(HISTORY_V4_INDEX);
    const t = tx.objectStore(HISTORY_V4_TOMBSTONES);
    const incomingActive = new Map<string, any>();
    const deletes = new Map<string, HistoryV4Tombstone>();
    for (const [key, raw] of Object.entries<any>(incomingTombstones)) {
      const id = cleanId(raw?.id || raw?.matchId || key);
      if (id) deletes.set(id, { id, matchId: cleanId(raw?.matchId || id), deletedAt: toTs(raw?.deletedAt) || Date.now(), reason: String(raw?.reason || "snapshot_delete"), schemaVersion: HISTORY_V4_SCHEMA_VERSION });
    }
    for (const [key, raw] of Object.entries<any>(rows)) {
      const id = cleanId(key || raw?.id || raw?.matchId);
      if (id && !deletes.has(id)) incomingActive.set(id, { ...(raw || {}), id, matchId: cleanId(raw?.matchId || id) || id });
    }
    const req = i.getAll();
    req.onsuccess = () => {
      try {
        const previous = new Map<string, HistoryV4IndexRow>((req.result || []).filter((row: HistoryV4IndexRow) => row.kind === "match").map((row: HistoryV4IndexRow) => [row.id, row]));
        for (const [id, old] of previous) {
          if (!old.deleted && !incomingActive.has(id) && !deletes.has(id)) deletes.set(id, { id, matchId: id, deletedAt: Date.now(), reason: "restore_replace", schemaVersion: HISTORY_V4_SCHEMA_VERSION });
        }
        for (const [id, row] of incomingActive) {
          t.delete(id);
          h.put(toCanonicalHeader(row));
          p.put(toCanonicalPayload(id, row, row.payloadCompressed || ""));
          i.put(toCanonicalIndex(id, row, Number(previous.get(id)?.revision || 0) + 1, false));
        }
        for (const [id, tombstone] of deletes) {
          t.put(tombstone);
          const old = previous.get(id);
          if (old) i.put({ ...old, deleted: true, updatedAt: Math.max(Number(old.updatedAt || 0), tombstone.deletedAt) });
        }
      } catch (error) {
        console.error("[history-v4] authoritative batch aborted", error);
        tx.abort();
      }
    };
    await done;
    void import('./x01CanonicalIndexStoreV2').then(({ scheduleCanonicalX01IndexRebuildV2 }) => {
      scheduleCanonicalX01IndexRebuildV2('history-v4-snapshot-import');
    }).catch(() => {});
    return { imported: incomingActive.size, tombstoned: deletes.size };
  }

  let imported = 0;
  for (const [idRaw, rowRaw] of Object.entries<any>(rows)) {
    const id = cleanId(idRaw || rowRaw?.id || rowRaw?.matchId);
    if (!id || incomingTombstones[id]) continue;
    const ok = await upsertCanonicalHistoryV4({ ...(rowRaw || {}), id, matchId: cleanId(rowRaw?.matchId || id) || id }, rowRaw?.payloadCompressed || "");
    if (ok) imported += 1;
  }

  const tombstoneRows = Object.values<any>(incomingTombstones);
  if (tombstoneRows.length) {
    const db = await openHistoryV4Db();
    const tx = db.transaction([HISTORY_V4_TOMBSTONES, HISTORY_V4_INDEX], "readwrite");
    const tStore = tx.objectStore(HISTORY_V4_TOMBSTONES);
    const iStore = tx.objectStore(HISTORY_V4_INDEX);
    for (const raw of tombstoneRows) {
      const id = cleanId(raw?.id || raw?.matchId);
      if (!id) continue;
      const tombstone: HistoryV4Tombstone = {
        id,
        matchId: cleanId(raw?.matchId || id) || id,
        deletedAt: toTs(raw?.deletedAt) || Date.now(),
        reason: String(raw?.reason || "snapshot_delete"),
        schemaVersion: HISTORY_V4_SCHEMA_VERSION,
      };
      tStore.put(tombstone);
      const req = iStore.get(id);
      req.onsuccess = () => {
        const current = req.result as HistoryV4IndexRow | undefined;
        if (current) iStore.put({ ...current, deleted: true, updatedAt: Math.max(Number(current.updatedAt || 0), tombstone.deletedAt) });
      };
    }
    await txDone(tx);
  }

  // V121: restore may replace the entire History set. Invalidate derived X01 stats
  // only after all History V4 writes have committed; never delay the restore.
  if (imported || tombstoneRows.length || options?.replace) {
    void import('./x01CanonicalIndexStoreV2').then(({ scheduleCanonicalX01IndexRebuildV2 }) => {
      scheduleCanonicalX01IndexRebuildV2('history-v4-snapshot-import');
    }).catch(() => {});
  }
  return { imported, tombstoned: tombstoneRows.length };
}


export async function getHistoryV4AuthorityStamp(): Promise<HistoryV4AuthorityStamp> {
  await ensureHistoryV4Backfill();
  const db = await openHistoryV4Db();
  const tx = db.transaction(HISTORY_V4_INDEX, "readonly");
  const rows = await getAll(tx.objectStore(HISTORY_V4_INDEX));
  await txDone(tx).catch(() => {});

  const active = rows
    .filter((row: HistoryV4IndexRow) => row?.kind === "match" && !row?.deleted)
    .sort((a: HistoryV4IndexRow, b: HistoryV4IndexRow) => cleanId(a?.id).localeCompare(cleanId(b?.id)));

  let finishedRows = 0;
  let maxUpdatedAt = 0;
  let revisionSum = 0;
  const fingerprintParts: string[] = [];
  for (const row of active) {
    const id = cleanId(row?.id || row?.matchId);
    const updatedAt = toTs(row?.updatedAt);
    const revision = Math.max(0, Number(row?.revision || 0) || 0);
    if (indexRowIsFinished(row)) finishedRows += 1;
    if (updatedAt > maxUpdatedAt) maxUpdatedAt = updatedAt;
    revisionSum += revision;
    fingerprintParts.push(`${id}|${String(row?.status || "")}|${updatedAt}|${toTs(row?.finishedAt)}|${revision}`);
  }

  const body = fingerprintParts.join("\n");
  return {
    schemaVersion: HISTORY_V4_SCHEMA_VERSION,
    activeRows: active.length,
    finishedRows,
    maxUpdatedAt,
    revisionSum,
    fingerprint: `${active.length}:${finishedRows}:${maxUpdatedAt}:${revisionSum}:${fnv1a32(body)}`,
  };
}

export async function historyV4Diagnostics(): Promise<{ schemaVersion: 4; active: number; totalHeaders: number; tombstones: number; payloads: number }> {
  await ensureHistoryV4Backfill();
  const db = await openHistoryV4Db();
  const tx = db.transaction([HISTORY_V4_HEADERS, HISTORY_V4_PAYLOADS, HISTORY_V4_TOMBSTONES, HISTORY_V4_INDEX], "readonly");
  const [headers, payloads, tombstones, indexes] = await Promise.all([
    getAll(tx.objectStore(HISTORY_V4_HEADERS)),
    getAll(tx.objectStore(HISTORY_V4_PAYLOADS)),
    getAll(tx.objectStore(HISTORY_V4_TOMBSTONES)),
    getAll(tx.objectStore(HISTORY_V4_INDEX)),
  ]);
  await txDone(tx).catch(() => {});
  return {
    schemaVersion: HISTORY_V4_SCHEMA_VERSION,
    active: indexes.filter((row) => row?.kind === "match" && !row?.deleted).length,
    totalHeaders: headers.length,
    tombstones: tombstones.length,
    payloads: payloads.length,
  };
}

// A point read avoids scanning/backfilling the entire History on each autosave.
async function readLiveInTransaction(tx: IDBTransaction,id:string) {
  const [current,legacy,idx,tomb]=await Promise.all([
    reqValue(tx.objectStore(HISTORY_V4_HEADERS).get(id)),reqValue(tx.objectStore(LEGACY_HEADERS).get(id)),
    reqValue(tx.objectStore(HISTORY_V4_INDEX).get(id)),reqValue(tx.objectStore(HISTORY_V4_TOMBSTONES).get(id)),
  ]);
  const row= !current ? legacy : !legacy ? current : toTs(legacy.updatedAt)>toTs(current.updatedAt)?legacy:current;
  const closed=!!(tomb||idx?.deleted||(current&&isFinished(current))||(legacy&&isFinished(legacy)));
  return {row:row||null,closed,headerTime:row?toTs(row.updatedAt):null,signature:row?stableLiveJSON(row):null,revision:Number(idx?.revision||0)};
}
export async function readAccountLiveCheckpoint(id:string,allowed:()=>boolean) {
  const scope=historyV4DbName();
  if(!allowed())throw Error("P8B_SCOPE_CHANGED");
  const db=await openHistoryV4Db();
  if(!allowed()||scope!==historyV4DbName()||db.name!==scope)throw Error("P8B_SCOPE_CHANGED");
  const tx=db.transaction([HISTORY_V4_HEADERS,LEGACY_HEADERS,HISTORY_V4_INDEX,HISTORY_V4_TOMBSTONES],"readonly");
  const done=txDone(tx);
  try { const result=await readLiveInTransaction(tx,id); await done; if(!allowed()||scope!==historyV4DbName())throw Error("P8B_SCOPE_CHANGED");return result; }
  catch(error){await done.catch(()=>{});throw error;}
}
/** P8 bis: compare-and-replace a live checkpoint in both V4 and its legacy mirror.
 * Do not pass through finished-history import, which enriches stats and may merge logs.
 */
export async function applyAccountLiveCheckpoint(record: any, expectedUpdatedAt: number|null, expectedSignature:string|null, allowed: () => boolean): Promise<boolean> {
  const scope = historyV4DbName();
  if (!allowed() || record?.status !== "in_progress" || isFinished(record)) return false;
  const id = cleanId(record?.id);
  if (!id || id !== cleanId(record.matchId)) return false;
  const db = await openHistoryV4Db();
  if (!allowed() || scope !== historyV4DbName() || db.name!==scope) return false;
  const tx = db.transaction([HISTORY_V4_HEADERS,HISTORY_V4_PAYLOADS,HISTORY_V4_INDEX,HISTORY_V4_TOMBSTONES,LEGACY_HEADERS,LEGACY_DETAILS], "readwrite");
  const done = txDone(tx);
  try {
    const h = tx.objectStore(HISTORY_V4_HEADERS), l = tx.objectStore(LEGACY_HEADERS), i = tx.objectStore(HISTORY_V4_INDEX);
    const current=await readLiveInTransaction(tx,id);
    if (!allowed() || scope !== historyV4DbName() || current.closed || current.headerTime!==expectedUpdatedAt || current.signature!==expectedSignature) { await done; return false; }
    const header = toCanonicalHeader({ ...record, __mssLiveImportedAt: Date.now() });
    h.put(header); l.put(header);
    tx.objectStore(HISTORY_V4_PAYLOADS).put(toCanonicalPayload(id, header, ""));
    tx.objectStore(LEGACY_DETAILS).delete(id);
    i.put(toCanonicalIndex(id,header,current.revision+1,false));
    await done; return true;
  } catch (error) { try { tx.abort(); } catch {} await done.catch(()=>{}); throw error; }
}
