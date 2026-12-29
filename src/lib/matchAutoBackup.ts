import { HISTORY_INCIDENT_LOCAL_ONLY } from "./historyIncidentMode";
import { decodeStoredHistoryPayload, encodeStoredHistoryPayload } from "./historyPayloadCodec";
import { apiDelete, apiGet, apiPost, readNasAccessToken } from "./apiClient";
import { getCanonicalAccountScopeId, getVerifiedRecoveryAccountAliases } from "./canonicalAccountScope";
import { buildCanonicalBackupArtifact } from "./backup/backupEngineV1";
import { loadStoragePrefs } from "./storagePlans";
import { queueExternalBackup } from "./externalBackupTarget";
import { uploadPersonalCloudSnapshot, isPersonalCloudProvider, type PersonalCloudProvider } from "./personalCloudApi";
import { createDirectR2Backup, getDirectR2Usage, isDirectR2PremiumWriteAllowed } from "./directR2BackupApi";
import { isRuntimeHidden, shouldDeferHeavyRuntimeWork } from "./runtimePerformance";
import { shouldAttemptRemoteWork } from "./offlineFirstRuntime";
import {
  captureIncrementalJournalScope,
  isIncrementalJournalScopeCurrent,
  markIncrementalCheckpoint,
  recordIncrementalChange,
  shouldCreateIncrementalCheckpoint,
  type IncrementalJournalScope,
} from "./incrementalBackupJournal";
import {
  CLOUD_VAULT_OBJECT_TYPE,
  deleteCloudObjectRemote,
  downloadCloudObject,
  getAccountStorageUsage,
  listCloudObjects,
  uploadCloudObject,
  type CloudObjectIndexItem,
} from "./cloudStorageApi";

const DB_NAME = "dc-match-backups-v1";
const DB_VERSION = 2;
const STORE_NAME = "matches";
const MAX_LOCAL_MATCH_BACKUPS = 1000;
const MAX_LOCAL_REVISIONS_PER_MATCH = 5;
const CLOUD_MATCH_BACKUP_OBJECT_TYPE = "cloud_match_backup_v1";
const CLOUD_MATCH_FULL_SNAPSHOT_KEY = "backups/cloud_vault_v1/auto_latest.json";
const CLOUD_FULL_SNAPSHOT_MIN_INTERVAL_MS = 90_000;

type StorageProviderCache = { at: number; provider: string; ok: boolean } | null;
let storageProviderCache: StorageProviderCache = null;

type DeferredPersonalCloudSnapshot = {
  provider: PersonalCloudProvider;
  metadata: Record<string, any>;
  scope: IncrementalJournalScope;
};

let deferredPersonalCloudSnapshot: DeferredPersonalCloudSnapshot | null = null;
let deferredPersonalCloudListenersInstalled = false;
let deferredPersonalCloudRunning: Promise<void> | null = null;

async function runPersonalCloudFullSnapshot(job: DeferredPersonalCloudSnapshot): Promise<void> {
  if (!job.scope.ownerUserId || !isIncrementalJournalScopeCurrent(job.scope)) return;
  if (deferredPersonalCloudRunning) {
    deferredPersonalCloudSnapshot = job;
    return deferredPersonalCloudRunning;
  }

  deferredPersonalCloudRunning = (async () => {
    const checkpointCutoffMs = Date.now();
    const built = await buildCanonicalBackupArtifact();
    if (!isIncrementalJournalScopeCurrent(job.scope) || built.artifact.ownerUserId !== job.scope.ownerUserId) return;
    await uploadPersonalCloudSnapshot(job.provider, built.artifactJson, {
      ...job.metadata,
      artifactId: built.artifact.artifactId,
      payloadSha256: built.artifact.payloadSha256,
      summary: built.summary,
    });
    await markIncrementalCheckpoint({
      provider: job.provider,
      reason: job.metadata?.reason || "auto-checkpoint",
      throughUpdatedAt: checkpointCutoffMs,
    }, job.scope).catch(() => undefined);
  })().catch((error) => {
    try {
      localStorage.setItem("dc_personal_cloud_last_error_v1", JSON.stringify({
        at: nowIso(),
        provider: job.provider,
        message: error?.message || String(error),
      }));
    } catch {}
  }).finally(() => {
    deferredPersonalCloudRunning = null;
    if (deferredPersonalCloudSnapshot && isRuntimeHidden()) {
      const next = deferredPersonalCloudSnapshot;
      deferredPersonalCloudSnapshot = null;
      void runPersonalCloudFullSnapshot(next);
    }
  });

  return deferredPersonalCloudRunning;
}

function installDeferredPersonalCloudListeners(): void {
  if (deferredPersonalCloudListenersInstalled || typeof window === "undefined") return;
  deferredPersonalCloudListenersInstalled = true;

  const flushWhenHidden = () => {
    if (!deferredPersonalCloudSnapshot || !isRuntimeHidden()) return;
    const job = deferredPersonalCloudSnapshot;
    deferredPersonalCloudSnapshot = null;
    window.setTimeout(() => {
      if (shouldDeferHeavyRuntimeWork()) {
        deferredPersonalCloudSnapshot = job;
        return;
      }
      void runPersonalCloudFullSnapshot(job);
    }, 1200);
  };

  try { document.addEventListener("visibilitychange", flushWhenHidden, { passive: true }); } catch {}
  try { window.addEventListener("pagehide", flushWhenHidden, { passive: true }); } catch {}
  try {
    window.addEventListener("online", () => {
      if (!deferredPersonalCloudSnapshot || !shouldAttemptRemoteWork()) return;
      const job = deferredPersonalCloudSnapshot;
      deferredPersonalCloudSnapshot = null;
      window.setTimeout(() => {
        if (shouldDeferHeavyRuntimeWork()) {
          deferredPersonalCloudSnapshot = job;
          return;
        }
        void runPersonalCloudFullSnapshot(job);
      }, 600);
    }, { passive: true });
  } catch {}
}

function queuePersonalCloudFullSnapshot(provider: PersonalCloudProvider, metadata: Record<string, any>): void {
  const job: DeferredPersonalCloudSnapshot = { provider, metadata, scope: captureIncrementalJournalScope() };

  // LOCAL-FIRST WAVE 4: never build/upload a full personal-cloud snapshot while
  // the runtime is offline. Keep the latest requested checkpoint in memory and
  // flush it when connectivity returns. The incremental journal remains durable
  // in IndexedDB in the meantime.
  if (!shouldAttemptRemoteWork()) {
    deferredPersonalCloudSnapshot = job;
    installDeferredPersonalCloudListeners();
    try {
      localStorage.setItem("dc_personal_cloud_deferred_snapshot_v1", JSON.stringify({
        at: nowIso(),
        provider,
        reason: metadata?.reason || "history-upsert",
        offline: true,
      }));
    } catch {}
    return;
  }

  if (shouldDeferHeavyRuntimeWork()) {
    deferredPersonalCloudSnapshot = job;
    installDeferredPersonalCloudListeners();
    try {
      localStorage.setItem("dc_personal_cloud_deferred_snapshot_v1", JSON.stringify({
        at: nowIso(),
        provider,
        reason: metadata?.reason || "history-upsert",
      }));
    } catch {}
    return;
  }

  void runPersonalCloudFullSnapshot(job);
}

export type MatchBackupOrigin = "local" | "nas" | "cloud";

export type MatchBackupItem = {
  id: string;
  /** Compte propriétaire de la sauvegarde locale. Empêche un autre compte du même navigateur de la voir/restaurer. */
  ownerId?: string | null;
  matchId: string;
  origin?: MatchBackupOrigin;
  sport: string;
  kind: string;
  title: string;
  status: string;
  createdAt: number;
  updatedAt: number;
  savedAt: string;
  players: Array<{ id?: string; profileId?: string; name?: string; displayName?: string; nickname?: string }>;
  winnerId?: string | null;
  summary?: any;
  game?: any;
  header: any;
  payloadCompressed: string;
  payloadEncoding: "lz-string-utf16";
  payloadBytes: number;
  source?: string;
  revisionId?: string | null;
  payloadFingerprint?: string | null;
  cloudObjectId?: string | null;
  cloudObjectKey?: string | null;
};

function nowIso() {
  return new Date().toISOString();
}

function hashString(value: string): string {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function revisionIdFor(matchId: string, _savedAt: string, payloadCompressed: string): string {
  // Content-addressed revision: identical payload => identical revision/object key.
  // A real content change creates a new immutable revision without cloud spam.
  const fingerprint = hashString(payloadCompressed || "");
  return `${matchId}__rev__${fingerprint}`;
}

function currentOwnerId(): string | null {
  return getCanonicalAccountScopeId();
}


function safeSegment(value: any, fallback = "item"): string {
  const raw = String(value ?? "").trim().toLowerCase();
  const out = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 90);
  return out || fallback;
}

function parseMs(value: any, fallback = 0): number {
  const n = Number(value);
  if (Number.isFinite(n) && n > 0) return n;
  const t = Date.parse(String(value || ""));
  return Number.isFinite(t) && t > 0 ? t : fallback;
}

function readStorageProviderFromCachedAuthSession(): string {
  try {
    const raw = localStorage.getItem("dc_online_auth_supabase_v1") || "";
    if (!raw) return "";
    const parsed = JSON.parse(raw);
    return String(
      parsed?.storage?.storage_provider ||
      parsed?.preference?.storage_provider ||
      parsed?.user?.storage?.storage_provider ||
      ""
    ).trim();
  } catch {
    return "";
  }
}

async function getActiveStorageProviderCached(): Promise<string> {
  const localPrefs = loadStoragePrefs();
  if (localPrefs.updatedAt > 0) {
    if (localPrefs.selectedDestination === "cloud_r2") return "cloud_r2";
    if (localPrefs.selectedDestination === "founder_nas") return "nas_founder";
    if (isPersonalCloudProvider(localPrefs.selectedDestination)) return localPrefs.selectedDestination;
    if (localPrefs.selectedDestination === "device_file" || localPrefs.selectedDestination === "external_sd_manual") return "external_file";
    return "local_device";
  }

  if (!readNasAccessToken()) return "local_device";
  const cachedAuthProvider = readStorageProviderFromCachedAuthSession();
  if (cachedAuthProvider === "nas_founder") {
    storageProviderCache = { at: Date.now(), provider: "nas_founder", ok: true };
    return "nas_founder";
  }
  const now = Date.now();
  if (storageProviderCache && now - storageProviderCache.at < 60_000) return storageProviderCache.provider;
  try {
    const usage = await getAccountStorageUsage();
    const provider = String(usage?.preference?.storage_provider || "").trim();
    storageProviderCache = { at: now, provider, ok: true };
    return provider;
  } catch (error) {
    storageProviderCache = { at: now, provider: "", ok: false };
    throw error;
  }
}

async function shouldUseCloudR2(): Promise<boolean> {
  try {
    if ((await getActiveStorageProviderCached()) !== "cloud_r2") return false;
    const usage = await getDirectR2Usage();
    return isDirectR2PremiumWriteAllowed(usage);
  } catch {
    return false;
  }
}

function cloudMatchObjectKey(item: MatchBackupItem): string {
  const sport = safeSegment(item.sport || "darts", "darts");
  const matchId = safeSegment(item.matchId || item.id, "match");
  const revision = safeSegment(item.revisionId || item.id || revisionIdFor(item.matchId || item.id, item.savedAt || nowIso(), item.payloadCompressed || ""), "revision");
  // V2 is intentionally immutable: every distinct finished-match payload gets its
  // own R2 object instead of overwriting backups/matches_v1/<matchId>.json.
  return `backups/matches_v2/${sport}/${matchId}/${revision}.json`;
}

function cloudMatchMetadata(item: MatchBackupItem): Record<string, any> {
  return {
    source: "match_auto_backup_cloud_r2",
    backupKind: "single_match_backup",
    matchId: item.matchId,
    sport: item.sport,
    kind: item.kind,
    status: item.status,
    title: item.title,
    savedAt: item.savedAt,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    players: Array.isArray(item.players) ? item.players.slice(0, 16) : [],
    playersCount: Array.isArray(item.players) ? item.players.length : 0,
    winnerId: item.winnerId ?? null,
    payloadBytes: item.payloadBytes || 0,
    revisionId: item.revisionId || item.id || null,
    payloadFingerprint: item.payloadFingerprint || null,
    summary: item.summary || {},
  };
}

function hydrateMatchBackupFromCloudIndex(row: CloudObjectIndexItem): MatchBackupItem {
  const metadata = row?.metadata && typeof row.metadata === "object" ? row.metadata : {};
  const matchId = String(metadata.matchId || metadata.match_id || row.title || row.id || "").trim();
  const createdAt = parseMs(metadata.createdAt || row.created_at, Date.parse(String(row.created_at || "")) || Date.now());
  const updatedAt = parseMs(metadata.updatedAt || row.updated_at, Date.parse(String(row.updated_at || row.created_at || "")) || createdAt);
  return {
    id: String(row.id || matchId),
    matchId: matchId || String(row.id || ""),
    origin: "cloud",
    cloudObjectId: String(row.id || ""),
    cloudObjectKey: String(row.object_key || ""),
    sport: String(row.sport || metadata.sport || "darts"),
    kind: String(metadata.kind || "match"),
    title: String(row.title || metadata.title || "Partie cloud"),
    status: String(metadata.status || "finished"),
    createdAt,
    updatedAt,
    savedAt: String(metadata.savedAt || row.updated_at || row.created_at || nowIso()),
    players: Array.isArray(metadata.players) ? metadata.players : [],
    winnerId: metadata.winnerId ?? null,
    summary: metadata.summary || {},
    game: metadata.game || null,
    header: metadata.header || {},
    payloadCompressed: "",
    payloadEncoding: "lz-string-utf16",
    payloadBytes: Number(metadata.payloadBytes || row.size_bytes || 0) || 0,
    revisionId: metadata.revisionId ? String(metadata.revisionId) : null,
    payloadFingerprint: metadata.payloadFingerprint ? String(metadata.payloadFingerprint) : null,
    source: "cloud-index",
  };
}

function normalizeDownloadedCloudMatch(downloaded: any, id: string): MatchBackupItem | null {
  const content = downloaded?.content ?? downloaded?.text ?? downloaded;
  let item: any = content;
  if (typeof content === "string") {
    try { item = JSON.parse(content); } catch { item = null; }
  }
  if (!item || typeof item !== "object") return null;
  const object = downloaded?.object || {};
  const fallback = object?.id ? hydrateMatchBackupFromCloudIndex(object) : null;
  const matchId = String(item.matchId || item.id || fallback?.matchId || "").trim();
  if (!matchId || !item.payloadCompressed) return null;
  return {
    ...(fallback || {}),
    ...item,
    id: String(object.id || id || item.id || matchId),
    matchId,
    origin: "cloud",
    cloudObjectId: String(object.id || id || item.cloudObjectId || ""),
    cloudObjectKey: String(object.object_key || item.cloudObjectKey || ""),
    payloadEncoding: "lz-string-utf16",
  } as MatchBackupItem;
}

function backupBelongsToCurrentUser(item: any, aliases = new Set(getVerifiedRecoveryAccountAliases())): boolean {
  const uid = currentOwnerId();
  const owner = String(item?.ownerId || item?.userId || item?.user_id || "").trim();
  if (!uid) return !owner;
  return !!owner && aliases.has(owner);
}

function safeString(value: any, fallback = ""): string {
  const out = String(value ?? "").trim();
  return out || fallback;
}

function safeNum(value: any, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function safeClone<T = any>(value: T): T {
  try {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
}

function stripAvatarData(value: any): any {
  if (value == null) return value;
  if (Array.isArray(value)) return value.map(stripAvatarData);
  if (typeof value !== "object") return value;
  const out: any = {};
  for (const [key, child] of Object.entries(value)) {
    if (/avatarDataUrl|avatar_data_url|dataUrl|base64/i.test(key) && typeof child === "string" && child.startsWith("data:image/")) continue;
    if (typeof child === "string" && child.startsWith("data:image/") && child.length > 2000) continue;
    out[key] = stripAvatarData(child);
  }
  return out;
}

export function decodeMatchBackupPayload(payloadCompressed: string): any | null {
  return decodeStoredHistoryPayload(payloadCompressed);
}

const decodePayloadCompressed = decodeMatchBackupPayload;

function encodePayload(payload: any, fallbackPayloadCompressed = ""): { payloadCompressed: string; bytes: number } {
  const clean = stripAvatarData(payload);
  try {
    if (clean && typeof clean === "object") {
      const json = JSON.stringify(clean);
      return {
        payloadCompressed: encodeStoredHistoryPayload(clean),
        bytes: json.length,
      };
    }
  } catch {}
  const decoded = decodePayloadCompressed(fallbackPayloadCompressed);
  if (decoded) {
    try {
      const json = JSON.stringify(decoded);
      return { payloadCompressed: fallbackPayloadCompressed, bytes: json.length };
    } catch {}
  }
  return { payloadCompressed: String(fallbackPayloadCompressed || ""), bytes: String(fallbackPayloadCompressed || "").length };
}

function inferSport(row: any): string {
  const raw = String(row?.sport || row?.summary?.sport || row?.game?.sport || row?.payload?.sport || row?.kind || "").toLowerCase();
  if ([row?.kind,row?.mode,row?.game?.mode,row?.summary?.mode,row?.payload?.mode].includes("axe_throwing_local")||raw==="axethrowing") return "axethrowing";
  if ([row?.kind,row?.mode,row?.game?.mode,row?.summary?.mode,row?.payload?.mode].includes("bowling_tenpin")) return "bowling";
  if (raw.includes("baby")) return "babyfoot";
  if (raw.includes("petanque") || raw.includes("pétanque")) return "petanque";
  if (raw.includes("ping")) return "pingpong";
  if (raw.includes("molkky")) return "molkky";
  if (raw.includes("dice")) return "dice";
  return "darts";
}

function inferTitle(row: any, players: any[]): string {
  const mode = safeString(row?.game?.mode || row?.summary?.mode || row?.kind, "partie").toUpperCase();
  const names = players.map((p: any) => safeString(p?.name || p?.displayName || p?.nickname)).filter(Boolean).slice(0, 4).join(" · ");
  return names ? `${mode} — ${names}` : mode;
}

export function buildMatchBackupItem(args: {
  header: any;
  payload?: any;
  payloadCompressed?: string;
  source?: string;
}): MatchBackupItem | null {
  const header = safeClone(args.header || {});
  const matchId = safeString(header?.matchId || header?.id);
  if (!matchId) return null;
  const status = safeString(header?.status, "finished").toLowerCase();
  if (status === "in_progress" || status === "playing" || status === "live") return null;

  const players = Array.isArray(header?.players) ? stripAvatarData(header.players) : [];
  if (!players.length && !header?.summary && !args.payload && !args.payloadCompressed) return null;

  const encoded = encodePayload(args.payload, args.payloadCompressed || "");
  if (!encoded.payloadCompressed || encoded.payloadCompressed.length < 12) return null;

  const createdAt = safeNum(header?.createdAt || header?.playedAt || header?.date, Date.now());
  const updatedAt = safeNum(header?.updatedAt || header?.finishedAt || createdAt, createdAt);
  const cleanHeader = stripAvatarData({
    ...header,
    id: matchId,
    matchId,
    status: header.status || "finished",
    players,
  });

  const savedAt = nowIso();
  const payloadFingerprint = hashString(encoded.payloadCompressed);
  const revisionId = revisionIdFor(matchId, savedAt, encoded.payloadCompressed);

  return {
    id: revisionId,
    revisionId,
    payloadFingerprint,
    matchId,
    sport: inferSport(header),
    kind: safeString(header?.kind || header?.game?.mode || header?.summary?.mode, "match"),
    title: inferTitle(header, players),
    status: safeString(header?.status, "finished"),
    createdAt,
    updatedAt,
    savedAt,
    players,
    winnerId: header?.winnerId ?? header?.summary?.winnerId ?? null,
    summary: stripAvatarData(header?.summary || null),
    game: stripAvatarData(header?.game || null),
    header: cleanHeader,
    payloadCompressed: encoded.payloadCompressed,
    payloadEncoding: "lz-string-utf16",
    payloadBytes: encoded.bytes,
    source: args.source || "history-upsert",
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB indisponible"));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      let store: IDBObjectStore;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
      } else {
        store = req.transaction!.objectStore(STORE_NAME);
      }
      try { store.createIndex("by_savedAt", "savedAt", { unique: false }); } catch {}
      try { store.createIndex("by_updatedAt", "updatedAt", { unique: false }); } catch {}
      try { store.createIndex("by_sport", "sport", { unique: false }); } catch {}
      try { store.createIndex("by_matchId", "matchId", { unique: false }); } catch {}
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Ouverture sauvegardes parties impossible"));
  });
}

function txStore<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => Promise<T> | T): Promise<T> {
  return openDb().then((db) => new Promise<T>((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, mode);
      const store = tx.objectStore(STORE_NAME);
      let result: T;
      Promise.resolve(fn(store)).then((value) => { result = value; }).catch(reject);
      tx.oncomplete = () => { try { db.close(); } catch {}; resolve(result!); };
      tx.onerror = () => { try { db.close(); } catch {}; reject(tx.error || new Error("Transaction sauvegardes parties impossible")); };
      tx.onabort = () => { try { db.close(); } catch {}; reject(tx.error || new Error("Transaction sauvegardes parties annulée")); };
    } catch (e) {
      try { db.close(); } catch {}
      reject(e);
    }
  }));
}

async function readBackupsForMatch(store: IDBObjectStore, matchId: string): Promise<MatchBackupItem[]> {
  const wanted = String(matchId || "").trim();
  if (!wanted) return [];
  try {
    if (store.indexNames?.contains("by_matchId")) {
      return await new Promise<MatchBackupItem[]>((resolve) => {
        const req = store.index("by_matchId").getAll(wanted);
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      });
    }
  } catch {}
  // Migration/backward-compat fallback only. Normal databases have by_matchId.
  return await new Promise<MatchBackupItem[]>((resolve) => {
    const req = store.getAll();
    req.onsuccess = () =>
      resolve(
        (Array.isArray(req.result) ? req.result : []).filter(
          (row: any) => String(row?.matchId || row?.id || "") === wanted
        )
      );
    req.onerror = () => resolve([]);
  });
}

let localTrimTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleLocalBackupTrim() {
  if (HISTORY_INCIDENT_LOCAL_ONLY) return; // preserve all recovery copies during the incident
  if (localTrimTimer) return;
  localTrimTimer = setTimeout(() => {
    localTrimTimer = null;
    void trimLocalMatchBackups();
  }, 1800);
}

async function trimLocalMatchBackups(): Promise<void> {
  if (HISTORY_INCIDENT_LOCAL_ONLY) return;
  await txStore("readwrite", async (store) => {
    const rows: MatchBackupItem[] = await new Promise((resolve) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    });

    // Keep at most 5 immutable revisions per logical match. A buggy later write can
    // therefore never destroy the only recoverable copy of an earlier rich payload.
    const byMatch = new Map<string, MatchBackupItem[]>();
    for (const row of rows) {
      const matchId = String(row?.matchId || row?.id || "").trim();
      if (!matchId) continue;
      const list = byMatch.get(matchId) || [];
      list.push(row);
      byMatch.set(matchId, list);
    }
    const deleted = new Set<string>();
    for (const list of byMatch.values()) {
      list.sort((a, b) => Date.parse(b.savedAt || "") - Date.parse(a.savedAt || ""));
      for (const item of list.slice(MAX_LOCAL_REVISIONS_PER_MATCH)) {
        try { store.delete(item.id); deleted.add(String(item.id)); } catch {}
      }
    }

    const remaining = rows
      .filter((row) => !deleted.has(String(row.id)))
      .sort((a, b) => Date.parse(b.savedAt || "") - Date.parse(a.savedAt || ""));
    for (const item of remaining.slice(MAX_LOCAL_MATCH_BACKUPS)) {
      try { store.delete(item.id); } catch {}
    }
  }).catch(() => undefined);
}

export async function saveLocalMatchBackup(item: MatchBackupItem): Promise<void> {
  const fingerprint = item.payloadFingerprint || hashString(item.payloadCompressed || "");
  const revisionId = item.revisionId || revisionIdFor(item.matchId || item.id, item.savedAt || nowIso(), item.payloadCompressed || "");
  const revision: MatchBackupItem = {
    ...item,
    id: revisionId,
    revisionId,
    payloadFingerprint: fingerprint,
    ownerId: item.ownerId || currentOwnerId(),
    origin: "local",
  };

  await txStore("readwrite", async (store) => {
    // Never scan the whole revision vault for one match. The previous getAll()
    // made History hydration increasingly slow as the backup vault grew.
    const rows = await readBackupsForMatch(store, String(revision.matchId || ""));
    const duplicate = rows.find((row) =>
      String(row?.payloadFingerprint || hashString(String(row?.payloadCompressed || ""))) === fingerprint
    );
    if (duplicate) return;

    await new Promise<void>((resolve, reject) => {
      const req = store.put(revision);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  });
  // Trimming is maintenance, not part of the hot save path.
  scheduleLocalBackupTrim();
}

export async function listLocalMatchBackups(): Promise<MatchBackupItem[]> {
  return txStore("readonly", async (store) => {
    const rows: MatchBackupItem[] = await new Promise((resolve) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    });
    const aliases = new Set(getVerifiedRecoveryAccountAliases());
    return rows
      .filter((r) => r?.matchId && r?.payloadCompressed && backupBelongsToCurrentUser(r, aliases))
      .map((r) => ({ ...r, ownerId: r.ownerId || currentOwnerId(), origin: "local" as const }))
      .sort((a, b) => Date.parse(b.savedAt || "") - Date.parse(a.savedAt || ""));
  }).catch(() => []);
}

export async function getLocalMatchBackup(id: string): Promise<MatchBackupItem | null> {
  const wanted = String(id || "").trim();
  if (!wanted) return null;
  return txStore("readonly", async (store) => {
    // O(revisions of this match), not O(all revisions).
    const rows = await readBackupsForMatch(store, wanted);
    const aliases = new Set(getVerifiedRecoveryAccountAliases());
    const candidates = rows.filter((row) => backupBelongsToCurrentUser(row, aliases));
    if (!candidates.length) return null;
    candidates.sort((a, b) => {
      // Recovery must prefer the richest surviving revision, not blindly the latest
      // one (the exact Cricket incident was a rich 18KB payload overwritten by 423B).
      const bytes = Number(b.payloadBytes || 0) - Number(a.payloadBytes || 0);
      if (bytes) return bytes;
      return Date.parse(b.savedAt || "") - Date.parse(a.savedAt || "");
    });
    return { ...candidates[0], origin: "local" as const };
  }).catch(() => null);
}

export async function deleteLocalMatchBackup(id: string): Promise<void> {
  const wanted = String(id || "").trim();
  await txStore("readwrite", async (store) => {
    const rows: MatchBackupItem[] = await new Promise((resolve) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    });
    for (const row of rows) {
      if (String(row?.id || "") === wanted || String(row?.matchId || "") === wanted) {
        try { store.delete(row.id); } catch {}
      }
    }
  }).catch(() => undefined);
}



export async function pushMatchBackupToCloud(item: MatchBackupItem): Promise<void> {
  // WAVE 7: R2 PREMIUM is authenticated independently from the founder NAS.
  // Never require a NAS token for a cloud copy.
  if (!(await shouldUseCloudR2())) return;
  const clean: MatchBackupItem = {
    ...item,
    origin: "cloud",
    cloudObjectKey: cloudMatchObjectKey(item),
    cloudObjectId: item.cloudObjectId || null,
  };
  await uploadCloudObject({
    objectType: CLOUD_MATCH_BACKUP_OBJECT_TYPE,
    sport: clean.sport || "darts",
    title: clean.title || `Partie ${clean.matchId}`,
    objectKey: clean.cloudObjectKey || cloudMatchObjectKey(clean),
    mimeType: "application/json",
    content: JSON.stringify(clean),
    gzip: true,
    metadata: cloudMatchMetadata(clean),
  });
}

async function pushLatestSnapshotToCloud(reason: string): Promise<void> {
  const scope = captureIncrementalJournalScope();
  if (!scope.ownerUserId) return;
  if (!(await shouldUseCloudR2())) return;

  // Le backup de la partie elle-même est déjà envoyé juste avant. Sur mobile,
  // ne jamais reconstruire le gros snapshot pendant la navigation. Le marqueur
  // persistant est repris par l'orchestrateur au passage hidden/background.
  if (shouldDeferHeavyRuntimeWork()) {
    try {
      localStorage.setItem("dc_cloud_auto_full_backup_deferred_v1", JSON.stringify({
        at: nowIso(),
        reason,
      }));
    } catch {}
    return;
  }

  const now = Date.now();
  try {
    const last = Number(localStorage.getItem("dc_cloud_auto_full_backup_last_at_v1") || "0") || 0;
    if (last > 0 && now - last < CLOUD_FULL_SNAPSHOT_MIN_INTERVAL_MS) return;
  } catch {}

  const checkpointCutoffMs = Date.now();
  const built = await buildCanonicalBackupArtifact();
  if (!isIncrementalJournalScopeCurrent(scope) || built.artifact.ownerUserId !== scope.ownerUserId) return;
  const json = built.artifactJson;
  // WAVE 7: full R2 checkpoints use the direct Supabase-authenticated route,
  // completely independent from the founder NAS/proxy.
  await createDirectR2Backup({
    snapshotJson: json,
    title: `Sauvegarde cloud automatique — ${new Date().toLocaleString("fr-FR")}`,
    summary: built.summary as any,
    metadata: {
      source: "match_auto_backup_cloud_r2",
      backupKind: "auto_full_snapshot",
      reason,
      exportedAt: new Date().toISOString(),
      rawSizeBytes: json.length,
      artifactId: built.artifact.artifactId,
      payloadSha256: built.artifact.payloadSha256,
    },
  });
  if (!isIncrementalJournalScopeCurrent(scope)) return;
  try {
    localStorage.setItem("dc_cloud_auto_full_backup_last_at_v1", String(Date.now()));
    localStorage.removeItem("dc_cloud_auto_full_backup_deferred_v1");
  } catch {}
  await markIncrementalCheckpoint({ provider: "cloud_r2", reason, throughUpdatedAt: checkpointCutoffMs }, scope).catch(() => undefined);
}

/**
 * WAVE 7 — full checkpoint/compaction for the ACTIVE backup destination.
 * Called by the global orchestrator only when a checkpoint is due. Heavy work
 * is never forced in the foreground on constrained devices.
 */
export async function createSelectedDestinationCheckpointIfDue(reason = "sync-orchestrator"): Promise<{
  due: boolean;
  provider: string;
  status: "not-due" | "local-compacted" | "deferred" | "completed" | "manual-only" | "offline";
}> {
  if (HISTORY_INCIDENT_LOCAL_ONLY) return { due: false, provider: "local_device", status: "deferred" };
  const scope = captureIncrementalJournalScope();
  const provider = await getActiveStorageProviderCached().catch(() => "local_device");
  if (!isIncrementalJournalScopeCurrent(scope)) return { due: false, provider, status: "deferred" };
  const due = await shouldCreateIncrementalCheckpoint().catch(() => false);
  if (!isIncrementalJournalScopeCurrent(scope)) return { due, provider, status: "deferred" };
  const hasDeferredR2 = (() => {
    try { return !!localStorage.getItem("dc_cloud_auto_full_backup_deferred_v1"); } catch { return false; }
  })();
  if (!due && !(provider === "cloud_r2" && hasDeferredR2)) return { due: false, provider, status: "not-due" };

  if (provider === "local_device") {
    // A local-only user still needs a durable full checkpoint before compaction.
    // Previously this branch simply cleared the journal, which was fast but did
    // not leave a restorable account snapshot behind.
    if (shouldDeferHeavyRuntimeWork()) return { due: true, provider, status: "deferred" };
    try {
      const checkpointCutoffMs = Date.now();
      const built = await buildCanonicalBackupArtifact();
      const { createLocalMemorySlotFromSnapshot } = await import("./storageVault");
      if (!isIncrementalJournalScopeCurrent(scope) || built.artifact.ownerUserId !== scope.ownerUserId) {
        return { due: true, provider, status: "deferred" };
      }
      const slot = await createLocalMemorySlotFromSnapshot(
        built.artifact,
        `Checkpoint local automatique — ${new Date().toLocaleString("fr-FR")}`,
        "auto",
        built.summary as any,
        built.artifactJson,
      );
      if (!isIncrementalJournalScopeCurrent(scope)) return { due: true, provider, status: "deferred" };
      await markIncrementalCheckpoint({
        provider: "app_local",
        reason: `${reason}:local-checkpoint`,
        checkpointId: slot.id,
        throughUpdatedAt: checkpointCutoffMs,
      }, scope);
      return { due: true, provider, status: "local-compacted" };
    } catch (error: any) {
      try {
        localStorage.setItem("dc_local_checkpoint_last_error_v1", JSON.stringify({
          at: nowIso(),
          message: error?.message || String(error),
        }));
      } catch {}
      // Never compact if the durable local checkpoint failed.
      return { due: true, provider, status: "deferred" };
    }
  }
  if (!shouldAttemptRemoteWork()) return { due: true, provider, status: "offline" };
  if (shouldDeferHeavyRuntimeWork()) return { due: true, provider, status: "deferred" };

  if (isPersonalCloudProvider(provider)) {
    await runPersonalCloudFullSnapshot({
      provider,
      scope,
      metadata: { reason, exportedAt: new Date().toISOString(), ownerId: currentOwnerId() },
    });
    return { due: true, provider, status: "completed" };
  }

  if (provider === "cloud_r2") {
    await pushLatestSnapshotToCloud(reason);
    return { due: true, provider, status: "completed" };
  }

  if (provider === "nas_founder") {
    // NAS V124 : ne plus transformer un checkpoint automatique en gros POST
    // /sync/push. Avec un historique/médias volumineux ce chemin dépassait la
    // limite du transport (413) et pouvait se déclencher pendant une simple
    // association de profils. On envoie uniquement le journal incrémental.
    // Le snapshot complet NAS reste une action manuelle explicite (transport
    // chunké/diagnostiqué) et c'est lui seul qui pourra compacter le journal.
    const { flushIncrementalRemoteSyncForProvider } = await import("./incrementalRemoteSync");
    const result = await flushIncrementalRemoteSyncForProvider("founder_nas", { forceProbe: true });
    if (result.error) throw new Error(result.error);
    if (!result.supported || result.synced < result.attempted) {
      return { due: true, provider, status: "manual-only" };
    }
    return { due: true, provider, status: "manual-only" };
  }

  // File/SD/USB require a user-granted target/permission. Keep journal deltas
  // intact until the user runs the manual backup; never clear them pre-emptively.
  if (provider === "external_file") {
    queueExternalBackup("incremental-checkpoint");
    return { due: true, provider, status: "manual-only" };
  }

  return { due: true, provider, status: "manual-only" };
}

export async function pushMatchBackupToNas(item: MatchBackupItem): Promise<void> {
  // L’API gère le renouvellement du jeton NAS et confirme l’écriture.
  const response = await apiPost("/sync/match-backups", {
    backupId: item.revisionId || item.id,
    revisionId: item.revisionId || item.id,
    payloadFingerprint: item.payloadFingerprint || null,
    matchId: item.matchId,
    sport: item.sport,
    kind: item.kind,
    title: item.title,
    status: item.status,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    savedAt: item.savedAt,
    players: item.players,
    winnerId: item.winnerId ?? null,
    summary: item.summary || {},
    game: item.game || null,
    header: item.header || {},
    payloadCompressed: item.payloadCompressed,
    payloadEncoding: item.payloadEncoding,
    payloadBytes: item.payloadBytes,
    source: item.source || "history-upsert",
  }, { manual: true, timeoutMs: 120000 });
  if (response?.ok !== true || String(response?.item?.matchId) !== item.matchId) throw new Error("Écriture individuelle NAS non confirmée.");
}

export async function listNasMatchBackups(): Promise<MatchBackupItem[]> {
  const data = await apiGet("/sync/match-backups?limit=500", { manual: true, timeoutMs: 60000 });
  if (data?.ok === false || !Array.isArray(data?.items)) throw new Error(data?.error || "Liste des parties NAS invalide.");
  const items = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
  return items.map((it: any) => ({ ...it, id: String(it.id || it.matchId), matchId: String(it.matchId || it.id), origin: "nas" as const }));
}

export async function pullNasMatchBackup(id: string): Promise<MatchBackupItem | null> {
  if (!String(id || "").trim()) throw new Error("Identifiant de sauvegarde NAS manquant.");
  const data = await apiGet(`/sync/match-backups/${encodeURIComponent(String(id || ""))}`, { manual: true, timeoutMs: 120000 });
  if (data?.ok === false) throw new Error(data?.error || "Lecture de la partie NAS impossible.");
  const item = data?.item || data;
  if (!item?.matchId && !item?.id) throw new Error("Réponse NAS sans partie exploitable.");
  if (!item.payloadCompressed) throw new Error("La sauvegarde NAS ne contient aucun détail de partie.");
  return { ...item, id: String(item.id || item.matchId), matchId: String(item.matchId || item.id), origin: "nas" };
}

export async function deleteNasMatchBackup(id: string): Promise<void> {
  if (!readNasAccessToken()) throw new Error("Compte NAS non connecté.");
  await apiDelete(`/sync/match-backups/${encodeURIComponent(String(id || ""))}`);
}


export async function listCloudMatchBackups(): Promise<MatchBackupItem[]> {
  // W8: R2 is a standalone PREMIUM provider authenticated through the account,
  // never through the founder NAS token.
  if (!(await shouldUseCloudR2())) return [];
  const rows = await listCloudObjects({ objectType: CLOUD_MATCH_BACKUP_OBJECT_TYPE, limit: 500 }).catch(() => []);
  return rows
    .filter((row: any) => row?.id && !row?.is_deleted)
    .map(hydrateMatchBackupFromCloudIndex)
    .filter((item) => !!item.matchId)
    .sort((a, b) => parseMs(b.updatedAt || b.savedAt) - parseMs(a.updatedAt || a.savedAt));
}

export async function pullCloudMatchBackup(idOrItem: string | MatchBackupItem): Promise<MatchBackupItem | null> {
  const objectId = typeof idOrItem === "string"
    ? String(idOrItem || "").trim()
    : String(idOrItem.cloudObjectId || idOrItem.id || "").trim();
  if (!objectId) return null;
  const downloaded = await downloadCloudObject(objectId).catch(() => null);
  if (!downloaded?.ok) return null;
  return normalizeDownloadedCloudMatch(downloaded, objectId);
}

export async function deleteCloudMatchBackup(idOrItem: string | MatchBackupItem): Promise<void> {
  const objectId = typeof idOrItem === "string"
    ? String(idOrItem || "").trim()
    : String(idOrItem.cloudObjectId || idOrItem.id || "").trim();
  if (!objectId) throw new Error("Sauvegarde cloud introuvable.");
  await deleteCloudObjectRemote(objectId, { force: true });
}

export async function saveMatchBackupAfterHistoryUpsert(args: {
  header: any;
  payload?: any;
  payloadCompressed?: string;
  source?: string;
}, scope = captureIncrementalJournalScope()): Promise<void> {
  const item = buildMatchBackupItem(args);
  if (!item) return;
  // La copie locale reste le filet de sécurité, quelle que soit la destination choisie.
  await saveLocalMatchBackup(item).catch(() => undefined);
  if (args.source !== "history-prewrite-revision") await recordIncrementalChange({ entityType: "match", entityId: item.matchId || item.id, payload: {
    id: item.id, matchId: item.matchId, sport: item.sport, kind: item.kind, title: item.title,
    status: item.status, createdAt: item.createdAt, updatedAt: item.updatedAt, savedAt: item.savedAt,
    players: item.players, winnerId: item.winnerId ?? null, summary: item.summary || {}, game: item.game || null,
    header: item.header || {}, payloadCompressed: item.payloadCompressed, payloadEncoding: item.payloadEncoding,
    revisionId: item.revisionId || null, payloadFingerprint: item.payloadFingerprint || null,
  }, updatedAt: item.updatedAt || Date.now() }, scope).catch((error) => { console.warn("[match-backup] journal:", error); });
  if (HISTORY_INCIDENT_LOCAL_ONLY || !isIncrementalJournalScopeCurrent(scope)) return;
  const provider = await getActiveStorageProviderCached().catch(() => "local_device");
  if (!isIncrementalJournalScopeCurrent(scope)) return;

  // LOCAL-FIRST WAVE 4: the durable local match backup + incremental journal are
  // already committed above. Remote providers are strictly secondary and must
  // never be contacted while offline. Their journal entries stay pending and
  // will be synchronized by the reconnect pipeline.
  if (!shouldAttemptRemoteWork()) return;

  if (provider === "external_file") {
    if (args.source !== "history-prewrite-revision") queueExternalBackup("history-upsert");
    return;
  }
  if (provider === "local_device") return;

  if (isPersonalCloudProvider(provider)) {
    // La révision PRECEDENTE reste protégée localement, mais elle ne doit pas
    // déclencher à elle seule un export complet du compte. Le snapshot personnel
    // est coalescé sur l'état courant et, sur mobile, reporté hors navigation.
    if (args.source !== "history-prewrite-revision" && await shouldCreateIncrementalCheckpoint().catch(() => false)) {
      queuePersonalCloudFullSnapshot(provider, {
        reason: "incremental-checkpoint",
        exportedAt: new Date().toISOString(),
        matchId: item.matchId,
        sport: item.sport,
        ownerId: currentOwnerId(),
      });
    }
    return;
  }

  if (provider === "cloud_r2") {
    await pushMatchBackupToCloud(item).catch((error) => {
      try {
        localStorage.setItem("dc_match_backup_last_cloud_error", JSON.stringify({ at: nowIso(), message: error?.message || String(error) }));
      } catch {}
    });
    if (args.source !== "history-prewrite-revision" && await shouldCreateIncrementalCheckpoint().catch(() => false)) {
      void pushLatestSnapshotToCloud("incremental-checkpoint").catch((error) => {
        try {
          localStorage.setItem("dc_cloud_auto_full_backup_last_error", JSON.stringify({ at: nowIso(), message: error?.message || String(error) }));
        } catch {}
      });
    }
    return;
  }
  if (provider === "nas_founder") {
    // Le journal et les archives individuelles sont deux sources distinctes.
    // Conserver le journal même si l’archive individuelle échoue.
    if (item.status === "finished") {
      try { await pushMatchBackupToNas(item); } catch (error: any) {
        try { localStorage.setItem("dc_match_backup_last_nas_error", JSON.stringify({ at: nowIso(), message: error?.message || String(error) })); } catch {}
      }
    }
    const { flushIncrementalRemoteSyncForProvider } = await import("./incrementalRemoteSync");
    const result = await flushIncrementalRemoteSyncForProvider("founder_nas");
    if (result.error) {
      try {
        localStorage.setItem("dc_match_backup_last_nas_error", JSON.stringify({ at: nowIso(), message: result.error }));
      } catch {}
    }
    return;
  }
}

export async function restoreMatchBackupItem(item: MatchBackupItem): Promise<void> {
  const payload = decodePayloadCompressed(item.payloadCompressed);
  if (!payload || typeof payload !== "object") throw new Error("Détail de partie introuvable dans cette sauvegarde.");
  const rec = {
    ...(item.header || {}),
    id: item.matchId || item.id,
    matchId: item.matchId || item.id,
    sport: item.sport || item.header?.sport || payload?.sport || "darts",
    kind: item.kind || item.header?.kind || payload?.kind || payload?.mode || "match",
    status: "finished",
    players: Array.isArray(item.header?.players) ? item.header.players : Array.isArray(payload?.players) ? payload.players : item.players || [],
    winnerId: item.winnerId ?? item.header?.winnerId ?? payload?.winnerId ?? payload?.summary?.winnerId ?? null,
    createdAt: item.createdAt || item.header?.createdAt || Date.now(),
    updatedAt: item.updatedAt || item.header?.updatedAt || Date.now(),
    game: item.game || item.header?.game || payload?.game || null,
    summary: item.summary || item.header?.summary || payload?.summary || null,
    payload,
  };
  const mod = await import("./history");
  await mod.restoreExplicitHistoryMatch(rec as any);
  try { window.dispatchEvent(new CustomEvent("dc-history-updated", { detail: { reason: "restore-single-match", matchId: rec.matchId } })); } catch {}
  try { window.dispatchEvent(new CustomEvent("dc-store-updated", { detail: { reason: "restore-single-match", matchId: rec.matchId } })); } catch {}
}
