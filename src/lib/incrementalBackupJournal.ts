// Local incremental backup journal
// Compact local change journal: one latest record per logical entity.
// It never replaces manual full backups; it only prevents rebuilding/sending a
// full account snapshot after every small mutation.

import { getCanonicalAccountScopeId } from "./canonicalAccountScope";

export type IncrementalEntityType =
  | "profile"
  | "store_meta"
  | "team"
  | "match"
  | "settings"
  | "generic";

export type IncrementalChange = {
  key: string;
  entityType: IncrementalEntityType;
  entityId: string;
  op: "upsert" | "delete";
  updatedAt: number;
  revision: string;
  payload?: any;
};

type JournalMeta = {
  key: string;
  value: any;
};

// V1 had no owner. Keep its file intact as a quarantine, outside every active journal.
const LEGACY_DB_NAME = "dc-incremental-backup-v1";
const DB_NAME = "dc-incremental-backup-v2";
const DB_VERSION = 1;
const STORE_CHANGES = "changes";
const STORE_META = "meta";
const LAST_CHECKPOINT_KEY = "lastCheckpoint";
const SYNC_META_PREFIX = "synced:";
const MAX_PENDING_BEFORE_CHECKPOINT = 500;
const MAX_CHECKPOINT_AGE_MS = 7 * 24 * 60 * 60 * 1000;
// WAVE 7: a brand-new installation must eventually create its first full
// checkpoint. Previously lastCheckpointAt=0 disabled checkpoints forever unless
// a manual full backup happened first.
const INITIAL_CHECKPOINT_PENDING = 25;
const INITIAL_CHECKPOINT_AGE_MS = 6 * 60 * 60 * 1000;
let incrementalRecordingSuppressDepth = 0;

export type IncrementalJournalScope = Readonly<{
  ownerUserId: string | null;
  generation: number;
  transportGeneration: number;
}>;

let account: { ownerUserId: string; backendUserId: string | null } | null | undefined;
let generation = 0;
let transportGeneration = 0;

export function setIncrementalJournalAccount(userId: string | null, backendUserId?: string | null): void {
  const ownerUserId = userId?.trim() || null;
  const next = ownerUserId ? { ownerUserId, backendUserId: backendUserId?.trim() || null } : null;
  const ownerChanged = account === undefined || account?.ownerUserId !== next?.ownerUserId;
  if (ownerChanged) generation += 1;
  if (ownerChanged || account?.backendUserId !== next?.backendUserId) transportGeneration += 1;
  account = next;
}

export function captureIncrementalJournalScope(): IncrementalJournalScope {
  return {
    ownerUserId: account === undefined ? getCanonicalAccountScopeId() : account?.ownerUserId ?? null,
    generation,
    transportGeneration,
  };
}

export function isIncrementalJournalScopeCurrent(scope: IncrementalJournalScope): boolean {
  const current = captureIncrementalJournalScope();
  return current.generation === scope.generation && current.ownerUserId === scope.ownerUserId;
}

export function incrementalTransportSubjects(scope: IncrementalJournalScope): string[] {
  if (!account || !isIncrementalJournalScopeCurrent(scope) || scope.transportGeneration !== transportGeneration || getCanonicalAccountScopeId() !== scope.ownerUserId) return [];
  return account.backendUserId && account.backendUserId !== account.ownerUserId
    ? [account.ownerUserId, account.backendUserId]
    : [account.ownerUserId];
}

function openDb(scope: IncrementalJournalScope): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const name = scope.ownerUserId === null ? `${DB_NAME}:guest` : `${DB_NAME}:account:${encodeURIComponent(scope.ownerUserId)}`;
    const req = indexedDB.open(name, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CHANGES)) db.createObjectStore(STORE_CHANGES, { keyPath: "key" });
      if (!db.objectStoreNames.contains(STORE_META)) db.createObjectStore(STORE_META, { keyPath: "key" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function hashText(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function stableJson(value: any): string {
  try { return JSON.stringify(value ?? null); } catch { return "null"; }
}

function changeKey(entityType: string, entityId: string): string {
  return `${String(entityType || "generic")}:${String(entityId || "default")}`;
}

export async function withIncrementalRecordingSuppressed<T>(run: () => Promise<T>): Promise<T> {
  incrementalRecordingSuppressDepth += 1;
  try { return await run(); } finally { incrementalRecordingSuppressDepth = Math.max(0, incrementalRecordingSuppressDepth - 1); }
}

type IncrementalMutation = {
  entityType: IncrementalEntityType;
  entityId: string;
  op?: "upsert" | "delete";
  payload?: any;
  updatedAt?: number;
};

function awaitTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("Échec du journal incrémental"));
    tx.onabort = () => reject(tx.error || new Error("Transaction du journal incrémental annulée"));
  });
}

export async function recordIncrementalChange(args: IncrementalMutation, scope = captureIncrementalJournalScope()): Promise<boolean> {
  return (await recordIncrementalChangesBatch([args], scope)) > 0;
}

export async function recordIncrementalChangesBatch(items: IncrementalMutation[], scope = captureIncrementalJournalScope()): Promise<number> {
  if (incrementalRecordingSuppressDepth > 0 || typeof indexedDB === "undefined" || !Array.isArray(items) || !items.length) return 0;
  const batch = new Map<string, IncrementalChange>();
  for (const args of items) {
    const entityType = args.entityType || "generic";
    const entityId = String(args.entityId || "default").trim() || "default";
    const op = args.op || "upsert";
    const updatedAt = Number(args.updatedAt || Date.now());
    const json = op === "delete" ? "delete" : stableJson(args.payload);
    const revision = hashText(`${op}|${json}`);
    const key = changeKey(entityType, entityId);
    batch.set(key, { key, entityType, entityId, op, updatedAt, revision, ...(op === "upsert" ? { payload: args.payload } : {}) });
  }
  const db = await openDb(scope);
  try {
    const tx = db.transaction(STORE_CHANGES, "readwrite");
    const finished = awaitTransaction(tx);
    const store = tx.objectStore(STORE_CHANGES);
    let changed = 0;
    for (const row of batch.values()) {
      const existing = store.get(row.key);
      existing.onsuccess = () => {
        if (existing.result?.revision === row.revision && existing.result?.op === row.op) return;
        store.put(row);
        changed += 1;
      };
    }
    await finished;
    if (changed && isIncrementalJournalScopeCurrent(scope)) {
      try { window.dispatchEvent(new CustomEvent("dc:incremental-backup-change", { detail: { batch: true, changed } })); } catch {}
    }
    return changed;
  } finally {
    db.close();
  }
}

export async function listIncrementalChanges(scope = captureIncrementalJournalScope()): Promise<IncrementalChange[]> {
  if (typeof indexedDB === "undefined") return [];
  const db = await openDb(scope);
  try {
    const tx = db.transaction(STORE_CHANGES, "readonly");
    return await new Promise<IncrementalChange[]>((resolve) => {
      const req = tx.objectStore(STORE_CHANGES).getAll();
      req.onsuccess = () => resolve((Array.isArray(req.result) ? req.result : []).sort((a, b) => Number(a.updatedAt || 0) - Number(b.updatedAt || 0)));
      req.onerror = () => resolve([]);
    });
  } finally { db.close(); }
}


export async function listUnsyncedIncrementalChanges(provider: string, scope = captureIncrementalJournalScope()): Promise<IncrementalChange[]> {
  const changes = await listIncrementalChanges(scope);
  if (!changes.length || typeof indexedDB === "undefined") return changes;
  const db = await openDb(scope);
  try {
    const tx = db.transaction(STORE_META, "readonly");
    const rows = await new Promise<JournalMeta[]>((resolve) => {
      const req = tx.objectStore(STORE_META).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    });
    const synced = new Map<string, string>();
    const prefix = `${SYNC_META_PREFIX}${provider}:`;
    for (const row of rows) {
      const key = String(row?.key || "");
      if (!key.startsWith(prefix)) continue;
      synced.set(key.slice(prefix.length), String(row?.value?.revision || ""));
    }
    return changes.filter((change) => synced.get(change.key) !== String(change.revision || ""));
  } finally { db.close(); }
}

export async function markIncrementalProviderSynced(provider: string, changes: IncrementalChange[], scope: IncrementalJournalScope): Promise<boolean> {
  if (!changes.length || !incrementalTransportSubjects(scope).length || typeof indexedDB === "undefined") return false;
  const db = await openDb(scope);
  try {
    if (!incrementalTransportSubjects(scope).length) return false;
    const tx = db.transaction(STORE_META, "readwrite");
    const finished = awaitTransaction(tx);
    const store = tx.objectStore(STORE_META);
    const at = Date.now();
    for (const change of changes) {
      store.put({ key: `${SYNC_META_PREFIX}${provider}:${change.key}`, value: { revision: change.revision, at } });
    }
    await finished;
    return true;
  } finally { db.close(); }
}

export type IncrementalBackupStats = {
  pending: number;
  lastCheckpointAt: number;
  oldestChangeAt: number | null;
  newestChangeAt: number | null;
  lastCheckpointProvider: string | null;
  lastCheckpointReason: string | null;
  compactedChanges: number;
  checkpointCount: number;
};

export async function getIncrementalBackupStats(scope = captureIncrementalJournalScope()): Promise<IncrementalBackupStats> {
  const changes = await listIncrementalChanges(scope);
  const db = await openDb(scope);
  try {
    const tx = db.transaction(STORE_META, "readonly");
    const meta = await new Promise<JournalMeta | null>((resolve) => {
      const req = tx.objectStore(STORE_META).get(LAST_CHECKPOINT_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
    const checkpoint = meta?.value && typeof meta.value === "object" ? meta.value : {};
    return {
      pending: changes.length,
      lastCheckpointAt: Number(checkpoint?.at || 0),
      oldestChangeAt: changes.length ? Number(changes[0]?.updatedAt || 0) : null,
      newestChangeAt: changes.length ? Number(changes[changes.length - 1]?.updatedAt || 0) : null,
      lastCheckpointProvider: String(checkpoint?.provider || "").trim() || null,
      lastCheckpointReason: String(checkpoint?.reason || "").trim() || null,
      compactedChanges: Math.max(0, Number(checkpoint?.compactedChanges || 0) || 0),
      checkpointCount: Math.max(0, Number(checkpoint?.checkpointCount || 0) || 0),
    };
  } finally { db.close(); }
}

export async function shouldCreateIncrementalCheckpoint(now = Date.now()): Promise<boolean> {
  const stats = await getIncrementalBackupStats();
  if (!stats.pending) return false;
  if (stats.pending >= MAX_PENDING_BEFORE_CHECKPOINT) return true;
  if (!stats.lastCheckpointAt) {
    if (stats.pending >= INITIAL_CHECKPOINT_PENDING) return true;
    const oldestAt = Number(stats.oldestChangeAt || 0);
    return oldestAt > 0 && now - oldestAt >= INITIAL_CHECKPOINT_AGE_MS;
  }
  return now - stats.lastCheckpointAt >= MAX_CHECKPOINT_AGE_MS;
}

export async function markIncrementalCheckpoint(metadata: Record<string, any>, scope: IncrementalJournalScope): Promise<void> {
  if (typeof indexedDB === "undefined" || !isIncrementalJournalScopeCurrent(scope)) return;
  // W6: a full snapshot represents the account only up to the instant at which
  // its payload was completely assembled. Changes committed while that snapshot
  // is uploading MUST stay in the journal. The old clear() could erase those
  // post-snapshot mutations and create a silent restore gap.
  const requestedCutoff = Number(metadata?.throughUpdatedAt || 0);
  const throughUpdatedAt = Number.isFinite(requestedCutoff) && requestedCutoff > 0
    ? requestedCutoff
    : Date.now();
  const before = await listIncrementalChanges(scope).catch(() => [] as IncrementalChange[]);
  const compactable = before.filter((change) => Number(change?.updatedAt || 0) <= throughUpdatedAt);
  const retained = before.length - compactable.length;
  const previous = await getIncrementalBackupStats(scope).catch(() => null);
  const db = await openDb(scope);
  try {
    if (!isIncrementalJournalScopeCurrent(scope)) return;
    const tx = db.transaction([STORE_CHANGES, STORE_META], "readwrite");
    const changesStore = tx.objectStore(STORE_CHANGES);
    const metaStore = tx.objectStore(STORE_META);

    // Delete only rows that are known to be represented by the durable snapshot.
    // A newer revision of the same logical entity has a newer updatedAt and is kept.
    const cursorReq = changesStore.openCursor();
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (!cursor) return;
      const row = cursor.value as IncrementalChange;
      if (Number(row?.updatedAt || 0) <= throughUpdatedAt) cursor.delete();
      cursor.continue();
    };

    // Sync markers are merely delivery caches. Resetting them after a checkpoint
    // guarantees that every retained post-checkpoint delta is eligible for resend
    // to whichever provider becomes active next, and prevents unbounded meta growth.
    const metaCursorReq = metaStore.openCursor();
    metaCursorReq.onsuccess = () => {
      const cursor = metaCursorReq.result;
      if (!cursor) return;
      const key = String(cursor.key || "");
      if (key.startsWith(SYNC_META_PREFIX)) cursor.delete();
      cursor.continue();
    };

    metaStore.put({
      key: LAST_CHECKPOINT_KEY,
      value: {
        at: Date.now(),
        throughUpdatedAt,
        compactedChanges: compactable.length,
        retainedChanges: retained,
        checkpointCount: Math.max(0, Number(previous?.checkpointCount || 0)) + 1,
        ...metadata,
      },
    });
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("Incremental checkpoint transaction failed"));
      tx.onabort = () => reject(tx.error || new Error("Incremental checkpoint transaction aborted"));
    });
    try {
      window.dispatchEvent(new CustomEvent("msc:incremental-checkpoint", {
        detail: {
          compactedChanges: compactable.length,
          retainedChanges: retained,
          throughUpdatedAt,
          provider: metadata?.provider || null,
          reason: metadata?.reason || null,
        },
      }));
    } catch {}
  } finally { db.close(); }
}

export async function exportIncrementalJournal(): Promise<{ version: 1; changes: IncrementalChange[]; stats: Awaited<ReturnType<typeof getIncrementalBackupStats>> }> {
  const scope = captureIncrementalJournalScope();
  return { version: 1, changes: await listIncrementalChanges(scope), stats: await getIncrementalBackupStats(scope) };
}

// Explicit, local-only recovery. Neither account exports nor transport read V1.
export async function readQuarantinedIncrementalJournal(): Promise<IncrementalChange[]> {
  if (typeof indexedDB === "undefined") return [];
  const db = await new Promise<IDBDatabase | null>((resolve, reject) => {
    const request = indexedDB.open(LEGACY_DB_NAME);
    let missing = false;
    request.onupgradeneeded = () => {
      missing = true;
      request.transaction?.abort();
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => missing ? resolve(null) : reject(request.error);
  });
  if (!db) return [];
  try {
    if (!db.objectStoreNames.contains(STORE_CHANGES)) return [];
    return await new Promise<IncrementalChange[]>((resolve, reject) => {
      const tx = db.transaction(STORE_CHANGES, "readonly");
      const request = tx.objectStore(STORE_CHANGES).getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}
