import { HISTORY_INCIDENT_LOCAL_ONLY } from "./historyIncidentMode";
// ============================================================
// src/lib/historyCloud.ts
// Export / Import du store IndexedDB history pour snapshots cloud.
// ✅ Compat DB_VER=4 (History V4 canonique + mirrors history_headers/history_details) + fallback legacy.
// ============================================================

import { isNonPlayedCompetitionHistory } from "./tournaments/competitionHistoryPolicy";
import type { SavedMatch } from "./history";
import { getCanonicalAccountScopeId } from "./canonicalAccountScope";
import { decodeStoredHistoryPayload, encodeStoredHistoryPayload } from "./historyPayloadCodec";
import { mergeHistoryPayloadMonotonic, protectFinishedHistoryPayload } from "./historyIntegrity";
import { createCooperativeYielder } from "./mainThreadYield";
import { buildHistoryPortableIntegrityManifest, type HistoryPortableIntegrityManifest } from "./historyIntegrityGate";
import {
  ensureHistoryV4Stores,
  exportHistoryV4Snapshot,
  importHistoryV4Snapshot,
  restoreHistoryV4Additive,
  listCanonicalHistoryV4,
  HISTORY_V4_SCHEMA_VERSION,
} from "./historyV4";

const HISTORY_DB_BASE = "dc-store-v1";
const DB_VER = 4;

function historyDbName(): string {
  const uid = getCanonicalAccountScopeId();
  return uid ? `${HISTORY_DB_BASE}:${uid}` : HISTORY_DB_BASE;
}
const STORE_LEGACY = "history";
const STORE_HEADERS = "history_headers";
const STORE_DETAILS = "history_details";


const HISTORY_DELETED_IDS_KEY = "dc-history-deleted-ids-v1";
const HISTORY_DELETED_IDS_TTL_MS = 1000 * 60 * 60 * 24 * 90;

function readHistoryDeletedIdsSet(): Set<string> {
  try {
    if (typeof localStorage === "undefined") return new Set();
    const raw = localStorage.getItem(HISTORY_DELETED_IDS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return new Set();
    const now = Date.now();
    const out = new Set<string>();
    const cleaned: Record<string, number> = {};
    for (const [id, ts] of Object.entries(parsed)) {
      const key = String(id || "").trim();
      const n = Number(ts || 0);
      if (key && n > 0 && now - n < HISTORY_DELETED_IDS_TTL_MS) {
        out.add(key);
        cleaned[key] = n;
      }
    }
    if (Object.keys(cleaned).length !== Object.keys(parsed).length) {
      try { localStorage.setItem(HISTORY_DELETED_IDS_KEY, JSON.stringify(cleaned)); } catch {}
    }
    return out;
  } catch {
    return new Set();
  }
}

function isDeletedHistoryRecord(rec: any, deleted: Set<string>): boolean {
  if (!deleted.size) return false;
  const ids = [
    rec?.id,
    rec?.matchId,
    rec?.resumeId,
    rec?.sessionId,
    rec?.summary?.id,
    rec?.summary?.matchId,
    rec?.summary?.resumeId,
    rec?.payload?.id,
    rec?.payload?.matchId,
    rec?.payload?.resumeId,
    rec?.payload?.sessionId,
  ].map((x) => String(x ?? "").trim()).filter(Boolean);
  return ids.some((id) => deleted.has(id));
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(historyDbName(), DB_VER);

    req.onupgradeneeded = () => {
      const db = req.result;

      if (!db.objectStoreNames.contains(STORE_LEGACY)) {
        try {
          db.createObjectStore(STORE_LEGACY, { keyPath: "id" });
        } catch {}
      }

      let headers: IDBObjectStore;
      if (!db.objectStoreNames.contains(STORE_HEADERS)) {
        headers = db.createObjectStore(STORE_HEADERS, { keyPath: "id" });
      } else {
        headers = req.transaction!.objectStore(STORE_HEADERS);
      }
      try {
        if (!(headers.indexNames as any)?.contains?.("by_updatedAt")) {
          headers.createIndex("by_updatedAt", "updatedAt", { unique: false });
        }
      } catch {
        try { headers.createIndex("by_updatedAt", "updatedAt", { unique: false }); } catch {}
      }
      try {
        if (!(headers.indexNames as any)?.contains?.("by_matchId")) {
          headers.createIndex("by_matchId", "matchId", { unique: false });
        }
      } catch {
        try { headers.createIndex("by_matchId", "matchId", { unique: false }); } catch {}
      }

      let details: IDBObjectStore;
      if (!db.objectStoreNames.contains(STORE_DETAILS)) {
        details = db.createObjectStore(STORE_DETAILS, { keyPath: "id" });
      } else {
        details = req.transaction!.objectStore(STORE_DETAILS);
      }
      try {
        if (!(details.indexNames as any)?.contains?.("by_updatedAt")) {
          details.createIndex("by_updatedAt", "updatedAt", { unique: false });
        }
      } catch {
        try { details.createIndex("by_updatedAt", "updatedAt", { unique: false }); } catch {}
      }

      ensureHistoryV4Stores(db, req.transaction);
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export type HistoryDumpV1 = {
  _v: 1;
  rows: Record<string, SavedMatch>;
  historySchemaVersion?: 4;
  tombstones?: Record<string, { id: string; matchId?: string; deletedAt: number; reason?: string; schemaVersion?: number }>;
  integrity?: HistoryPortableIntegrityManifest;
};

function attachHistoryIntegrity(dump: HistoryDumpV1): HistoryDumpV1 {
  return {
    ...dump,
    integrity: buildHistoryPortableIntegrityManifest(dump?.rows || {}),
  };
}


function historyRowIsFinished(rec: any): boolean {
  const status = String(rec?.status || rec?.summary?.status || "").toLowerCase();
  if (["finished", "done", "ended", "match_end"].includes(status)) return true;
  return !!(
    rec?.winnerId ||
    rec?.summary?.winnerId ||
    rec?.summary?.finished === true ||
    rec?.finishedAt
  );
}

function decodeHistoryPayloadCompressed(raw: any): any | null {
  return decodeStoredHistoryPayload(raw);
}

function encodeHistoryPayloadCompressed(payload: any): string {
  try { return encodeStoredHistoryPayload(payload); } catch { return ""; }
}

function positiveMin(a: any, b: any): number {
  const aa = Number(a || 0);
  const bb = Number(b || 0);
  if (aa > 0 && bb > 0) return Math.min(aa, bb);
  return aa > 0 ? aa : bb > 0 ? bb : 0;
}

function positiveMax(a: any, b: any): number {
  const aa = Number(a || 0);
  const bb = Number(b || 0);
  return Math.max(Number.isFinite(aa) ? aa : 0, Number.isFinite(bb) ? bb : 0);
}

/**
 * Fusion monotone d'une ligne d'historique venant d'un snapshot avec la copie
 * déjà présente localement. C'est LE garde-fou des restaurations NAS/R2 :
 * une ligne plus récente mais plus pauvre ne peut plus remplacer le détail d'un
 * match terminé (ex. Cricket 18 649 B -> 862 B).
 */
export function mergeHistorySnapshotRowMonotonic(existing: any, incoming: any): any {
  if (!existing) return { ...(incoming || {}) };
  if (!incoming) return { ...(existing || {}) };

  const existingHeader: any = { ...(existing || {}) };
  const incomingHeader: any = { ...(incoming || {}) };
  delete existingHeader.payloadCompressed;
  delete incomingHeader.payloadCompressed;

  let merged: any = mergeHistoryPayloadMonotonic(existingHeader, incomingHeader, "historyRow");

  const id = String(incoming?.id || incoming?.matchId || existing?.id || existing?.matchId || "").trim();
  if (id) {
    merged.id = id;
    merged.matchId = String(incoming?.matchId || existing?.matchId || id);
  }

  // Un match fini ne redevient jamais "en cours" à cause d'un snapshot plus vieux.
  if (historyRowIsFinished(existing) || historyRowIsFinished(incoming)) merged.status = "finished";

  const createdAt = positiveMin(existing?.createdAt, incoming?.createdAt);
  const updatedAt = positiveMax(existing?.updatedAt, incoming?.updatedAt);
  const finishedAt = positiveMax(existing?.finishedAt ?? existing?.summary?.finishedAt, incoming?.finishedAt ?? incoming?.summary?.finishedAt);
  if (createdAt) merged.createdAt = createdAt;
  if (updatedAt) merged.updatedAt = updatedAt;
  if (finishedAt) merged.finishedAt = finishedAt;

  // compactBytes est un excellent signal de régression pour les anciens Cricket.
  const compactBytes = positiveMax(existing?.compactBytes ?? existing?.summary?.compactBytes, incoming?.compactBytes ?? incoming?.summary?.compactBytes);
  if (compactBytes) {
    merged.compactBytes = compactBytes;
    merged.summary = {
      ...(merged?.summary && typeof merged.summary === "object" ? merged.summary : {}),
      compact: true,
      compactBytes,
    };
  }

  // Les révisions identiques n'ont besoin ni de deux décodages LZ, ni d'une
  // nouvelle compression. Les protections de métadonnées ci-dessus restent actives.
  if (existing?.payloadCompressed && existing.payloadCompressed === incoming?.payloadCompressed) {
    merged.payloadCompressed = existing.payloadCompressed;
    return merged;
  }
  const previousPayload = decodeHistoryPayloadCompressed(existing?.payloadCompressed);
  const incomingPayload = decodeHistoryPayloadCompressed(incoming?.payloadCompressed);

  let payloadCompressed = String(incoming?.payloadCompressed || "");
  if (previousPayload && (historyRowIsFinished(existing) || historyRowIsFinished(incoming))) {
    const protectedPayload = protectFinishedHistoryPayload(previousPayload, incomingPayload);
    const encoded = encodeHistoryPayloadCompressed(protectedPayload.payload);
    payloadCompressed = encoded || String(existing?.payloadCompressed || incoming?.payloadCompressed || "");
    if (protectedPayload.regressionPrevented) {
      merged.summary = {
        ...(merged?.summary && typeof merged.summary === "object" ? merged.summary : {}),
        integrityGuard: {
          version: 2,
          source: "snapshot-import",
          protectedAt: Date.now(),
          previousBytes: protectedPayload.previous.jsonBytes,
          incomingBytes: protectedPayload.incoming.jsonBytes,
          mergedBytes: protectedPayload.merged.jsonBytes,
        },
      };
    }
  } else if (!incomingPayload && previousPayload) {
    payloadCompressed = String(existing?.payloadCompressed || "");
  } else if (incomingPayload && previousPayload) {
    // Même pour un match ancien sans marqueur de fin fiable, privilégier une fusion
    // structurelle plutôt qu'un remplacement aveugle.
    const payload = mergeHistoryPayloadMonotonic(previousPayload, incomingPayload, "payload");
    payloadCompressed = encodeHistoryPayloadCompressed(payload) || String(incoming?.payloadCompressed || existing?.payloadCompressed || "");
  } else if (!payloadCompressed && existing?.payloadCompressed) {
    payloadCompressed = String(existing.payloadCompressed);
  }

  merged.payloadCompressed = payloadCompressed;
  return merged;
}

async function enrichHistoryDumpFromLocalRevisions(dump: HistoryDumpV1): Promise<HistoryDumpV1> {
  try {
    // Import dynamique pour éviter une dépendance cyclique storage -> historyCloud -> matchAutoBackup -> storage.
    const mod = await import("./matchAutoBackup");
    const revisions = await mod.listLocalMatchBackups();
    if (!Array.isArray(revisions) || !revisions.length) return dump;

    const bestByMatch = new Map<string, any>();
    for (const revision of revisions) {
      const matchId = String(revision?.matchId || "").trim();
      if (!matchId || !dump.rows?.[matchId]) continue; // ne ressuscite jamais une partie supprimée
      if (!decodeHistoryPayloadCompressed(revision?.payloadCompressed)) continue; // une révision plus grosse mais illisible ne répare rien
      const previous = bestByMatch.get(matchId);
      const score = Number(revision?.payloadBytes || 0);
      const prevScore = Number(previous?.payloadBytes || 0);
      if (!previous || score > prevScore || (score === prevScore && Date.parse(String(revision?.savedAt || "")) > Date.parse(String(previous?.savedAt || "")))) {
        bestByMatch.set(matchId, revision);
      }
    }

    if (!bestByMatch.size) return dump;
    const rows: Record<string, SavedMatch> = { ...(dump.rows || {}) };
    for (const [matchId, revision] of bestByMatch.entries()) {
      const revisionRow = {
        ...(revision?.header || {}),
        id: matchId,
        matchId,
        kind: revision?.kind || revision?.header?.kind,
        status: revision?.status || revision?.header?.status || "finished",
        createdAt: revision?.createdAt || revision?.header?.createdAt,
        updatedAt: revision?.updatedAt || revision?.header?.updatedAt,
        winnerId: revision?.winnerId ?? revision?.header?.winnerId ?? null,
        summary: revision?.summary || revision?.header?.summary || null,
        game: revision?.game || revision?.header?.game || null,
        players: revision?.players || revision?.header?.players || [],
        payloadCompressed: revision?.payloadCompressed || "",
      };
      rows[matchId] = mergeHistorySnapshotRowMonotonic(rows[matchId], revisionRow) as SavedMatch;
    }
    return { ...dump, _v: 1, rows };
  } catch (error) {
    console.warn("[historyCloud] local revision safety enrichment skipped", error);
    return dump;
  }
}

function compactFinishedHistoryHeaderForBackup(header: any): any {
  if (!header || typeof header !== "object") return header;
  const status = String(header?.status || header?.summary?.status || "").toLowerCase();
  const finished = ["finished", "done", "ended", "complete", "completed", "match_end"].includes(status)
    || header?.summary?.finished === true;
  if (!finished) return header;

  // V130 BACKUP PERF: history_details contient déjà le payload complet compressé.
  // Un header terminé n'a donc pas à réembarquer les mêmes volées/télémétries dans
  // 4 à 6 chemins différents. On allège UNIQUEMENT la copie d'export : l'IndexedDB
  // locale n'est pas modifiée et le champ compact/statistiques reste intact.
  const out: any = { ...header, backupHeaderCompacted: 1 };
  for (const key of [
    "visitHistory", "visitsHistory", "visits", "volleys", "vollees", "rounds", "turns",
    "darts", "replayDarts", "dartsDetail", "throws", "hits", "dartHits",
    "telemetry", "dartTelemetry", "events", "dartLog", "cricketDartLog",
  ]) delete out[key];

  if (out.__legStats && typeof out.__legStats === "object") {
    const legStats = { ...out.__legStats };
    for (const key of ["visits", "visitHistory", "visitsHistory", "darts", "throws", "legs", "legDetails"]) delete legStats[key];
    out.__legStats = legStats;
  }

  if (out.summary && typeof out.summary === "object") {
    const summary = { ...out.summary };
    for (const key of ["visitHistory", "visitsHistory", "visits", "volleys", "darts", "throws", "telemetry", "dartTelemetry", "events"]) delete summary[key];
    if (summary.__legStats && typeof summary.__legStats === "object") {
      const stats = { ...summary.__legStats };
      for (const key of ["visits", "visitHistory", "visitsHistory", "darts", "throws", "legs", "legDetails"]) delete stats[key];
      summary.__legStats = stats;
    }
    out.summary = summary;
  }

  // Une partie terminée n'a plus besoin d'un checkpoint de reprise. Le payload
  // détaillé compressé reste, lui, intégralement présent dans history_details.
  delete out.resume;
  return out;
}

function getAllFromStore<T = any>(store: IDBObjectStore): Promise<T[]> {
  return new Promise((resolve, reject) => {
    if ("getAll" in store) {
      const req = (store as any).getAll();
      req.onsuccess = () => resolve((req.result || []) as T[]);
      req.onerror = () => reject(req.error);
      return;
    }
    const rows: T[] = [];
    const req = store.openCursor();
    req.onsuccess = () => {
      const cur = req.result as IDBCursorWithValue | null;
      if (!cur) return resolve(rows);
      rows.push(cur.value as T);
      cur.continue();
    };
    req.onerror = () => reject(req.error);
  });
}

export async function exportHistoryDump(): Promise<HistoryDumpV1> {
  const db = await openDB();

  // WAVE 6: canonical V4 is the export authority. `_v:1` remains only as a
  // compatibility envelope for the existing transport/restore code.
  try {
    const canonical = await exportHistoryV4Snapshot();
    const deleted = new Set(Object.keys(canonical.tombstones || {}));
    const activeRows: Record<string, SavedMatch> = {};
    for (const [id, row] of Object.entries<any>(canonical.rows || {})) {
      if (!deleted.has(String(id))) activeRows[String(id)] = row as SavedMatch;
    }
    // History V4 est l'autorité même quand il est vide. Revenir vers les
    // anciens stores dans ce cas pouvait ressusciter des parties obsolètes après
    // une restauration autoritaire vide. Le fallback legacy ci-dessous ne sert
    // plus qu'en cas d'échec réel d'accès au store canonique.
    const enriched = await enrichHistoryDumpFromLocalRevisions({
      _v: 1,
      historySchemaVersion: HISTORY_V4_SCHEMA_VERSION,
      rows: activeRows,
      tombstones: canonical.tombstones,
    });
    return attachHistoryIntegrity(enriched);
  } catch (error) {
    console.warn("[historyCloud] canonical V4 export fallback", error);
  }

  // ✅ format moderne split header/detail
  if (db.objectStoreNames.contains(STORE_HEADERS) && db.objectStoreNames.contains(STORE_DETAILS)) {
    const dump = await new Promise<HistoryDumpV1>((resolve, reject) => {
      const tx = db.transaction([STORE_HEADERS, STORE_DETAILS], "readonly");
      const headers = tx.objectStore(STORE_HEADERS);
      const details = tx.objectStore(STORE_DETAILS);
      const out: Record<string, SavedMatch> = {};

      Promise.all([getAllFromStore<any>(headers), getAllFromStore<any>(details)])
        .then(([headerRows, detailRows]) => {
          const detailsById = new Map<string, any>();
          for (const d of detailRows || []) detailsById.set(String(d?.id || ""), d);
          for (const h of headerRows || []) {
            const id = String(h?.id || h?.matchId || "").trim();
            if (!id) continue;
            const detail = detailsById.get(id) || null;
            const compactHeader = compactFinishedHistoryHeaderForBackup(h || {});
            out[id] = {
              ...(compactHeader || {}),
              id,
              matchId: String(h?.matchId || id),
              payloadCompressed: String(detail?.payloadCompressed || ""),
            } as any;
          }
        })
        .catch(reject);

      tx.oncomplete = () => resolve({ _v: 1, rows: out });
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    return attachHistoryIntegrity(await enrichHistoryDumpFromLocalRevisions(dump));
  }

  // fallback legacy
  if (db.objectStoreNames.contains(STORE_LEGACY)) {
    const dump = await new Promise<HistoryDumpV1>((resolve, reject) => {
      const tx = db.transaction(STORE_LEGACY, "readonly");
      const store = tx.objectStore(STORE_LEGACY);
      const out: Record<string, SavedMatch> = {};
      getAllFromStore<any>(store)
        .then((rows) => {
          for (const r of rows || []) {
            const id = String(r?.id || r?.matchId || "").trim();
            if (id) out[id] = r as any;
          }
        })
        .catch(reject);
      tx.oncomplete = () => resolve({ _v: 1, rows: out });
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    return attachHistoryIntegrity(await enrichHistoryDumpFromLocalRevisions(dump));
  }

  return attachHistoryIntegrity({ _v: 1, rows: {} });
}

function toHeaderRecord(rec: any) {
  const out: any = { ...(rec || {}) };
  delete out.payload;
  delete out.payloadCompressed;
  return out;
}

function toDetailRecord(id: string, rec: any) {
  const updatedAt = Number(rec?.updatedAt || Date.now());
  return {
    id: String(id),
    matchId: String(rec?.matchId ?? id),
    kind: String(rec?.kind || ""),
    status: String(rec?.status || ""),
    createdAt: Number(rec?.createdAt || updatedAt),
    updatedAt,
    payloadCompressed: String(rec?.payloadCompressed || ""),
  };
}

function historyRowsExactlyEqual(a: any, b: any): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  try {
    // Fast path avant le stringify complet.
    if (String(a?.id || a?.matchId || "") !== String(b?.id || b?.matchId || "")) return false;
    if (Number(a?.updatedAt || 0) !== Number(b?.updatedAt || 0)) return false;
    if (String(a?.status || "") !== String(b?.status || "")) return false;
    if (String(a?.payloadCompressed || "").length !== String(b?.payloadCompressed || "").length) return false;
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

/** Administrative tournament scores are not played matches. Keep the source
 * archive untouched; use the same inventory for import and final verification. */
export function prepareIncidentHistoryRows(dump: Pick<HistoryDumpV1, "rows" | "tombstones">, options?: { fullDetailOnly?: boolean }) {
  const rows: Record<string, SavedMatch> = Object.create(null);
  const excludedAdministrativeIds: string[] = [];
  const unreadableHistoryIds: string[] = [];
  const validPayload = (value: any) => value && typeof value === "object" && Object.keys(value).length > 0;
  const tombstones = new Set(Object.entries(dump.tombstones || {}).map(([key, value]) => String(value?.id || key)));
  for (const [key, raw] of Object.entries(dump.rows || {})) {
    const row: any = raw;
    const id = String(row?.id || row?.matchId || key || "").trim();
    if (!id || row?.deleted || tombstones.has(id)) continue;
    const normalized = { ...row, id, matchId: String(row?.matchId || id) };
    // Consult the original decoded metadata before classifying a linked match;
    // the existing competition policy explicitly preserves actual Match Connect games.
    let compressed = typeof row?.payloadCompressed === "string" ? row.payloadCompressed : "";
    let payload = decodeHistoryPayloadCompressed(compressed);
    if (options?.fullDetailOnly && (row.historyArchiveDetail || payload?.historyArchiveDetail)) {
      unreadableHistoryIds.push(id);
      continue;
    }
    // Older backups may contain an uncompressed payload alongside a broken
    // compressed field. Use the actual payload, never synthesize from summary.
    const inline = validPayload(row?.payload) ? row.payload : decodeHistoryPayloadCompressed(row?.payload);
    if (!validPayload(payload) && validPayload(inline)) {
      compressed = encodeHistoryPayloadCompressed(inline);
      payload = decodeHistoryPayloadCompressed(compressed);
    }
    if (isNonPlayedCompetitionHistory(normalized) &&
        isNonPlayedCompetitionHistory({ ...normalized, payload: payload || row?.payload })) {
      excludedAdministrativeIds.push(id);
      continue;
    }
    // A compact match is a deliberately persisted second representation, not a
    // synthetic score. Older V4 exports can have an EMPTY details store while
    // the header still contains the original compact match or live checkpoint.
    // Preserve those representations exactly, under an explicit provenance flag.
    if (!validPayload(payload) && !options?.fullDetailOnly) {
      const compact = row.compact;
      const resume = row.resume;
      const live = resume?.livePayload;
      const isFinished = ["finished", "done", "ended", "complete", "completed", "match_end"].includes(String(row.status || "").toLowerCase());
      const compactValid = isFinished && compact?.__compact === "match.v1" && compact.v === 1 &&
        String(compact.id || "") === id && compact.st === "f" && typeof compact.m === "string" &&
        Array.isArray(compact.p) && compact.p.length > 0 && compact.p.every((p: any) => typeof p === "string" && p.length > 0) &&
        Array.isArray(compact.ps) && compact.ps.length > 0;
      const checkpointValid = !isFinished && String(row.status) === "in_progress" && validPayload(live) && validPayload(resume?.config) &&
        (Array.isArray(live.darts) || validPayload(live.state) || validPayload(live.stateSnapshot));
      if (compactValid || checkpointValid) {
        const provenance = compactValid ? "compact" : "checkpoint";
        // Copy only fields actually stored in the archive; never infer a throw,
        // score, player, timestamp or winner. Keep the compact codec intact.
        const recovered: any = checkpointValid ? { ...live } : {};
        for (const field of ["kind", "mode", "sport", "game", "status", "matchId", "resumeId", "players", "summary", "winnerId", "quickParty", "partyMode", "profileStatsDeferred", "temporaryParticipants", "teams", "visitHistory", "visitsHistory", "visits", "events", "dartLog", "telemetry", "__legStats", "legDetails", "legSummaries", "finalScores", "remainingScores", "scores", "legs", "matchFormat", "meta", "config"]) {
          if (recovered[field] === undefined && row[field] !== undefined) recovered[field] = row[field];
        }
        if (validPayload(resume)) {
          recovered.resume = resume;
          for (const field of ["config", "state", "darts", "visitHistory", "visitsHistory", "__legStats"]) {
            if (recovered[field] === undefined && resume[field] !== undefined) recovered[field] = resume[field];
          }
        }
        if (compactValid) recovered.compact = compact;
        recovered.historyArchiveDetail = provenance;
        compressed = encodeHistoryPayloadCompressed(recovered);
        payload = recovered;
        (normalized as any).historyArchiveDetail = provenance;
      }
    }
    if (!validPayload(payload)) {
      unreadableHistoryIds.push(id);
      continue;
    }
    rows[id] = { ...normalized, payloadCompressed: compressed };
  }
  return { rows, excludedAdministrativeIds, unreadableHistoryIds };
}

export async function importHistoryDump(
  dump: HistoryDumpV1,
  opts?: {
    replace?: boolean;
    preserveExisting?: boolean;
    onProgress?: (completed: number, total: number) => void;
  },
) {
  if (!dump || dump._v !== 1) return;
  const replace = opts?.replace ?? false;
  const preserveExisting = opts?.preserveExisting ?? !replace;
  if (HISTORY_INCIDENT_LOCAL_ONLY && replace) {
    const owner = String(getCanonicalAccountScopeId() || "");
    const before = await listCanonicalHistoryV4({includeDeleted: false});
    const { rows, excludedAdministrativeIds, unreadableHistoryIds } = prepareIncidentHistoryRows(dump);
    if (unreadableHistoryIds.length && !Object.keys(rows).length) throw new Error(`Aucune partie lisible dans cet historique : ${unreadableHistoryIds.join(", ")}. Aucune partie importée.`);
    if (unreadableHistoryIds.length) console.warn("[history] Restore: unreadable source rows preserved in original archive", unreadableHistoryIds);
    if (excludedAdministrativeIds.length) console.info("[history] Restore: administrative results excluded from played history", excludedAdministrativeIds);
    if (String(getCanonicalAccountScopeId() || "") !== owner) throw new Error("Compte modifié pendant la restauration.");
    opts?.onProgress?.(0, Object.keys(rows).length);
    await restoreHistoryV4Additive(rows, owner);
    const after = await listCanonicalHistoryV4({includeDeleted: false});
    if (String(getCanonicalAccountScopeId() || "") !== owner) throw new Error("Compte modifié pendant la restauration.");
    const active = new Set(after.map(r => String(r.id)));
    const required = new Set([...before.map(r => String(r.id)), ...Object.keys(rows)]);
    const missing = [...required].filter(id => !active.has(id));
    if (missing.length) throw new Error(`Restauration incomplète : ${missing.length} partie(s) absente(s) après relecture.`);
    // Never replay the old backup's deletion journal. Clear only aliases of rows
    // explicitly selected and committed, not unrelated locally deleted matches.
    let journal: any = null;
    try { journal = JSON.parse(localStorage.getItem(HISTORY_DELETED_IDS_KEY) || "{}"); } catch { /* malformed legacy journal: no destructive action */ }
    if (journal && typeof journal === "object" && !Array.isArray(journal)) {
      let journalChanged = false;
      for (const row of Object.values<any>(rows)) {
        const payload = decodeHistoryPayloadCompressed(row.payloadCompressed) || row.payload || {};
        for (const id of [row.id, row.matchId, row.resumeId, row.sessionId, row.summary?.id, row.summary?.matchId, row.summary?.resumeId, payload.id, payload.matchId, payload.resumeId, payload.sessionId]) {
          if (id && Object.prototype.hasOwnProperty.call(journal, String(id))) {
            delete journal[String(id)];
            journalChanged = true;
          }
        }
      }
      if (journalChanged) localStorage.setItem(HISTORY_DELETED_IDS_KEY, JSON.stringify(journal));
    }
    opts?.onProgress?.(Object.keys(rows).length, Object.keys(rows).length);
    return;
  }

  const db = await openDB();
  // Une restauration "replace" est autoritaire : le backup doit pouvoir
  // ressusciter une partie supprimée localement après la date de sauvegarde.
  // Les tombstones locaux ne doivent donc filtrer les lignes que lors d'un merge.
  const deletedIds = replace ? new Set<string>() : readHistoryDeletedIdsSet();
  const snapshotTombstones = dump?.tombstones && typeof dump.tombstones === "object" ? dump.tombstones : {};
  // A merge is additive: never apply deletion marks from an old remote backup.
  // Explicit authoritative restore keeps its existing semantics.
  const incomingTombstones = replace ? snapshotTombstones : {};
  const incomingTombstoneIds = new Set(Object.keys(incomingTombstones));
  const snapshotDeletedIds = new Set(Object.keys(snapshotTombstones));

  // V63 restauration différentielle : même en mode replace, on lit l'état actuel
  // afin de ne réécrire que les matchs réellement différents. Le coût de lecture
  // est nettement inférieur au clear + réécriture de dizaines de gros payloads,
  // surtout lors d'une restauration vers un appareil déjà presque à jour.
  // W7 PERF: pour le diff de restauration, nous n'avons besoin que des lignes
  // V4 actuelles. exportHistoryDump() recalcule aussi révisions + manifeste/hash,
  // travail utile pour un backup mais inutile ici. On prend donc le snapshot V4
  // brut et on ne retombe sur l'export complet qu'en compatibilité legacy.
  const existingDump = await exportHistoryV4Snapshot()
    .then((current) => ({ _v: 1 as const, rows: (current?.rows || {}) as Record<string, SavedMatch> }))
    .catch(() => exportHistoryDump()
      .catch(() => ({ _v: 1 as const, rows: {} as Record<string, SavedMatch> })));
  const preparedRows: Record<string, SavedMatch> = {};
  const incomingRows = Object.values(dump.rows || {});
  const totalRows = incomingRows.length;
  const yieldIfNeeded = createCooperativeYielder(9);
  opts?.onProgress?.(0, totalRows);
  for (let rowIndex = 0; rowIndex < incomingRows.length; rowIndex += 1) {
    const raw = incomingRows[rowIndex];
    try {
      const r: any = raw || {};
      const id = String(r?.id || r?.matchId || "").trim();
      if (!id || snapshotDeletedIds.has(id) || deletedIds.has(id) || isDeletedHistoryRecord(r, deletedIds)) continue;
      const incoming = { ...r, id, matchId: String(r?.matchId || id) };
      const existing = (existingDump.rows || {})[id] || null;
      // En replace, le snapshot est la source de vérité exacte. Ne pas laisser
      // un état local plus récent/partiel modifier la sauvegarde restaurée.
      preparedRows[id] = (replace ? incoming : mergeHistorySnapshotRowMonotonic(existing, incoming)) as SavedMatch;
    } catch {}
    if ((rowIndex + 1) % 8 === 0 || rowIndex + 1 === totalRows) {
      if (rowIndex + 1 < totalRows) opts?.onProgress?.(rowIndex + 1, totalRows);
      await yieldIfNeeded(true);
    } else {
      await yieldIfNeeded();
    }
  }

  await yieldIfNeeded(true);
  if (db.objectStoreNames.contains(STORE_HEADERS) && db.objectStoreNames.contains(STORE_DETAILS)) {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_HEADERS, STORE_DETAILS], "readwrite");
      const headers = tx.objectStore(STORE_HEADERS);
      const details = tx.objectStore(STORE_DETAILS);

      // Mirror V4 tombstones into the legacy compatibility stores so current
      // History UI readers cannot display a canonically deleted match.
      for (const deletedId of incomingTombstoneIds) {
        try { headers.delete(deletedId); } catch {}
        try { details.delete(deletedId); } catch {}
      }

      if (replace) {
        const nextIds = new Set(Object.keys(preparedRows));
        for (const existingId of Object.keys(existingDump.rows || {})) {
          if (nextIds.has(existingId)) continue;
          try { headers.delete(existingId); } catch {}
          try { details.delete(existingId); } catch {}
        }
      }

      for (const [id, r] of Object.entries(preparedRows)) {
        try {
          const existing = (existingDump.rows || {})[id] || null;
          if (historyRowsExactlyEqual(existing, r)) continue;
          headers.put(toHeaderRecord({ ...(r as any), id, matchId: String((r as any)?.matchId || id) }));
          details.put(toDetailRecord(id, r));
        } catch {}
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    await yieldIfNeeded(true);
    if (replace) {
      try { localStorage.removeItem(HISTORY_DELETED_IDS_KEY); } catch {}
    }
    // Les 100 % de parties ne sont annoncés qu'après le commit V4.
    await importHistoryV4Snapshot({
      schemaVersion: HISTORY_V4_SCHEMA_VERSION,
      rows: preparedRows,
      tombstones: incomingTombstones as any,
      meta: {
        exportedAt: Date.now(),
        activeRows: Object.keys(preparedRows).length,
        tombstones: incomingTombstoneIds.size,
      },
    }, { replace });
    opts?.onProgress?.(totalRows, totalRows);
    return;
  }

  if (db.objectStoreNames.contains(STORE_LEGACY)) {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_LEGACY, "readwrite");
      const store = tx.objectStore(STORE_LEGACY);
      for (const deletedId of incomingTombstoneIds) {
        try { store.delete(deletedId); } catch {}
      }
      if (replace) {
        const nextIds = new Set(Object.keys(preparedRows));
        for (const existingId of Object.keys(existingDump.rows || {})) {
          if (!nextIds.has(existingId)) { try { store.delete(existingId); } catch {} }
        }
      }
      for (const [id, r] of Object.entries(preparedRows)) {
        try {
          const existing = (existingDump.rows || {})[id] || null;
          const merged = (replace ? r : mergeHistorySnapshotRowMonotonic(existing, r)) as any;
          if (historyRowsExactlyEqual(existing, merged)) continue;
          store.put(merged);
        } catch {}
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    await yieldIfNeeded(true);
    if (replace) {
      try { localStorage.removeItem(HISTORY_DELETED_IDS_KEY); } catch {}
    }
    await importHistoryV4Snapshot({
      schemaVersion: HISTORY_V4_SCHEMA_VERSION,
      rows: preparedRows,
      tombstones: incomingTombstones as any,
      meta: {
        exportedAt: Date.now(),
        activeRows: Object.keys(preparedRows).length,
        tombstones: incomingTombstoneIds.size,
      },
    }, { replace });
    opts?.onProgress?.(totalRows, totalRows);
  }
}
