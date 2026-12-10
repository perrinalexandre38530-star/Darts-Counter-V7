// =============================================================
// src/lib/tournaments/storeLocal.ts
// Stockage TOURNOIS LOCAL -> IndexedDB (anti QuotaExceededError)
// - API sync côté UI via cache mémoire (chargement async au boot)
// - ✅ NEW: API ASYNC (getTournamentLocalAsync / listMatchesForTournamentLocalAsync)
//   pour éviter les écrans vides au 1er render (lazy cache).
// - Migration automatique depuis localStorage:
//   - dc_tournaments_v1
//   - dc_tournament_matches_v1:<id> / dc_tournament_matches_<id> / dc_tournament_<id>_matches
//   - dc_tournament_matches_v1  (map: Record<id, matches[]>)
// =============================================================

import { emitCloudChange } from "../cloudEvents";
import { getAccountScopeId } from "../accountScope";
import { mergeCompetitionDocuments, stableCompetitionJson, syncStamp, type CompetitionDocument } from "./competitionSyncMerge";

type AnyObj = any;

/** --- LocalStorage legacy keys --- */
const LS_TOURNAMENTS = "dc_tournaments_v1";
const LS_TOURNAMENTS_DELETED = "dc_tournaments_deleted_v1";

function readDeletedTournamentIds(): Set<string> {
  try {
    const raw = localStorage.getItem(LS_TOURNAMENTS_DELETED);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr.map((v) => String(v || "")).filter(Boolean) : []);
  } catch {
    return new Set();
  }
}

function markTournamentDeleted(id: string) {
  const tid = String(id || "").trim();
  if (!tid) return;
  try {
    const deleted = readDeletedTournamentIds();
    deleted.add(tid);
    localStorage.setItem(LS_TOURNAMENTS_DELETED, JSON.stringify(Array.from(deleted)));
  } catch {}
}

function removeTournamentFromLegacyLocalStorage(id: string) {
  const tid = String(id || "").trim();
  if (!tid) return;
  try {
    const arr = safeParseJSON(localStorage.getItem(LS_TOURNAMENTS));
    if (Array.isArray(arr)) {
      const next = arr.filter((t: any) => String(t?.id || t?.tournamentId || t?.tid || t?.code || "") !== tid);
      if (next.length) localStorage.setItem(LS_TOURNAMENTS, JSON.stringify(next));
      else localStorage.removeItem(LS_TOURNAMENTS);
    }

    const map = safeParseJSON(localStorage.getItem(LS_TOURNAMENT_MATCHES_MAP));
    if (map && typeof map === "object" && !Array.isArray(map)) {
      delete map[tid];
      localStorage.setItem(LS_TOURNAMENT_MATCHES_MAP, JSON.stringify(map));
    }

    for (const k of lsMatchesKeyCandidates(tid)) localStorage.removeItem(k);
  } catch {}
}

// format "map": { [tournamentId]: matches[] }
const LS_TOURNAMENT_MATCHES_MAP = "dc_tournament_matches_v1";

// formats legacy "par tournoi"
const lsMatchesKeyCandidates = (id: string) => [
  `dc_tournament_matches_v1:${id}`,
  `dc_tournament_matches_${id}`,
  `dc_tournament_${id}_matches`,
];

/** --- IndexedDB --- */
const DB_NAME = "dc_tournaments_db_v1";
const DB_VER = 2;
const STORE_SYNC = "competitionSync";
const STORE_T = "tournaments";
const STORE_M = "matchesByTournament";

/* =============================================================
 * ✅ Event: refresh UI quand tournois/matchs changent
 * ============================================================= */
export const TOURNAMENTS_UPDATED_EVENT = "dc_tournaments_updated";

export const COMPETITION_SYNC_DIRTY_EVENT = "msc:competition-sync-dirty";
export const COMPETITION_SYNC_APPLIED_EVENT = "msc:competition-sync-applied";
let mutationGeneration = 0;
let pendingWrites = 0;
let writeTail: Promise<void> = Promise.resolve();
function persistMutation(work: () => Promise<void>): Promise<void> {
  mutationGeneration++;
  pendingWrites++;
  const scope = getAccountScopeId();
  const job = writeTail.then(async () => { await ensureLoaded(); if (getAccountScopeId() !== scope) throw new Error("Compte changé pendant une écriture"); await work(); });
  writeTail = job.catch(e => console.error("[competition] local write failed", e));
  void job.then(() => {
    pendingWrites--;
    notifyTournamentsUpdated(true);
    window.dispatchEvent(new Event(COMPETITION_SYNC_DIRTY_EVENT));
  }, () => { pendingWrites--; });
  return job;
}
function notifyTournamentsUpdated(changed = false) {
  try {
    window.dispatchEvent(new CustomEvent(TOURNAMENTS_UPDATED_EVENT));
  } catch {}
  if (changed) try { emitCloudChange("tournaments:changed"); } catch {}
}

/* ---------------------- IDB tiny wrapper ---------------------- */

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SYNC)) db.createObjectStore(STORE_SYNC, { keyPath: "id" });
      if (!db.objectStoreNames.contains(STORE_T)) {
        db.createObjectStore(STORE_T, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_M)) {
        db.createObjectStore(STORE_M, { keyPath: "id" }); // { id: tid, matches: [] }
      }
    };

    req.onsuccess = () => { req.result.onversionchange = () => req.result.close(); resolve(req.result); };
    req.onerror = () => reject(req.error);
  });
}

async function idbGetAll(storeName: string): Promise<any[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const st = tx.objectStore(storeName);
    const req = st.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  });
}

async function idbGet(storeName: string, key: string): Promise<any | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const st = tx.objectStore(storeName);
    const req = st.get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  });
}

async function idbPut(storeName: string, value: any): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const st = tx.objectStore(storeName);
    const req = st.put(value);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onabort = tx.onerror = () => { db.close(); reject(tx.error || new Error("IndexedDB write aborted")); };
  });
}

async function idbDelete(storeName: string, key: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const st = tx.objectStore(storeName);
    const req = st.delete(key);
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onabort = tx.onerror = () => { db.close(); reject(tx.error || new Error("IndexedDB write aborted")); };
  });
}

/* ---------------------- Cache mémoire (API sync) ---------------------- */

let loaded = false;
let loadingPromise: Promise<void> | null = null;

let cacheTournaments: AnyObj[] = [];
let cacheMatchesByTid: Record<string, AnyObj[] | undefined> = {};
function isAccountUuid(value: string): boolean { return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value); }
function visibleTournament(t: any): boolean {
  const owner = String(t?.ownerOnlineUserId || "");
  return t?.source === "online" || !isAccountUuid(owner) || owner === getAccountScopeId();
}
function canAccessTournamentId(tid: string): boolean {
  const t = cacheTournaments.find(row => String(row?.id) === tid);
  return !t || visibleTournament(t);
}

function safeParseJSON(raw: string | null): any {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Migration best-effort depuis localStorage
 * - tournois : dc_tournaments_v1 (array)
 * - matches :
 *   A) map: dc_tournament_matches_v1 => Record<id, matches[]>
 *   B) keys legacy par tournoi
 */
async function migrateFromLocalStorageIfNeeded() {
  const rawTours = localStorage.getItem(LS_TOURNAMENTS);
  const tours = safeParseJSON(rawTours);

  const deletedIds = readDeletedTournamentIds();
  const migratedTours = Array.isArray(tours)
    ? tours.filter((t: any) => !deletedIds.has(String(t?.id || t?.tournamentId || t?.tid || t?.code || "")))
    : [];
  const hasTours = Array.isArray(migratedTours) && migratedTours.length > 0;
  const matchesMap = safeParseJSON(localStorage.getItem(LS_TOURNAMENT_MATCHES_MAP));
  const hasMap = matchesMap && typeof matchesMap === "object";

  if (!hasTours && !hasMap) return;

  // 1) Tournois
  if (hasTours) {
    for (const t of migratedTours) {
      const existing = await idbGet(STORE_T, String(t.id));
      if (!existing || syncStamp(t) > syncStamp(existing)) await idbPut(STORE_T, t);
    }
  }

  // 2) Matches via map (si présent)
  if (hasMap) {
    const mapObj = matchesMap as Record<string, any[]>;
    for (const [tid, matches] of Object.entries(mapObj)) {
      if (!tid || deletedIds.has(String(tid))) continue;
      if (Array.isArray(matches)) {
        if (!(await idbGet(STORE_M, String(tid)))) await idbPut(STORE_M, { id: String(tid), matches });
      }
    }
  }

  // 3) Matches legacy par tournoi (si tours dispo)
  if (hasTours) {
    for (const t of migratedTours as any[]) {
      const tid = String(t?.id || "");
      if (!tid) continue;

      // si déjà migré via map, on skip
      const existing = await idbGet(STORE_M, tid);
      if (existing?.matches && Array.isArray(existing.matches) && existing.matches.length) continue;

      let matches: any[] | null = null;
      for (const k of lsMatchesKeyCandidates(tid)) {
        const m = safeParseJSON(localStorage.getItem(k));
        if (Array.isArray(m)) {
          matches = m;
          break;
        }
      }
      if (matches) {
        await idbPut(STORE_M, { id: tid, matches });
      }
    }
  }

  // 4) Cleanup localStorage (libère le quota)
  try {
    localStorage.removeItem(LS_TOURNAMENTS);
    localStorage.removeItem(LS_TOURNAMENT_MATCHES_MAP);

    if (hasTours) {
      for (const t of migratedTours as any[]) {
        const tid = String(t?.id || "");
        for (const k of lsMatchesKeyCandidates(tid)) localStorage.removeItem(k);
      }
    }
  } catch {}
}

async function ensureLoaded() {
  if (loaded) return;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    try {
      await migrateFromLocalStorageIfNeeded();

      const tours = await idbGetAll(STORE_T);
      cacheTournaments = Array.isArray(tours) ? tours : [];

      // matches: lazy par tournoi
      cacheMatchesByTid = {};
    } catch (e) {
      console.error("[tournaments/storeLocal] load failed:", e);
      cacheTournaments = [];
      cacheMatchesByTid = {};
    } finally {
      loaded = true;
      // ✅ IMPORTANT UI: les pages peuvent avoir rendu une liste vide pendant le chargement IDB.
      // On force un refresh dès que le cache mémoire est hydraté, sinon "À reprendre / En cours"
      // reste vide jusqu'à un autre événement utilisateur.
      notifyTournamentsUpdated();
    }
  })();

  return loadingPromise;
}

// Lance le chargement ASAP (sans bloquer)
void ensureLoaded();

/* ---------------------- Public API (sync-friendly) ---------------------- */

export function listTournamentsLocal(): AnyObj[] {
  void ensureLoaded();
  return cacheTournaments
    .filter(visibleTournament)
    .sort(
      (a, b) =>
        Number(b?.updatedAt || b?.createdAt || 0) -
        Number(a?.updatedAt || a?.createdAt || 0)
    );
}

/**
 * ✅ ASYNC — liste fiable pour les écrans de reprise.
 * Attend la migration/local IndexedDB avant de filtrer, au lieu de rendre définitivement vide.
 */
export async function listTournamentsLocalAsync(): Promise<AnyObj[]> {
  await ensureLoaded();
  return cacheTournaments
    .filter(visibleTournament)
    .sort(
      (a, b) =>
        Number(b?.updatedAt || b?.createdAt || 0) -
        Number(a?.updatedAt || a?.createdAt || 0)
    );
}

/**
 * ✅ IMPORTANT: sync-friendly
 * Si pas encore chargé : renvoie null et déclenche le load en fond.
 */
export function getTournamentLocal(tournamentId: string): AnyObj | null {
  void ensureLoaded();
  const tid = String(tournamentId || "");
  if (!tid) return null;
  return cacheTournaments.find((t) => String(t?.id) === tid && visibleTournament(t)) ?? null;
}

/**
 * ✅ NEW: ASYNC — toujours fiable (attend le load + fallback IDB)
 */
export async function getTournamentLocalAsync(tournamentId: string): Promise<AnyObj | null> {
  const tid = String(tournamentId || "");
  if (!tid) return null;

  await ensureLoaded();

  const cached = cacheTournaments.find((t) => String(t?.id) === tid) ?? null;
  if (cached) return visibleTournament(cached) ? cached : null;

  // fallback (au cas où cache pas à jour)
  try {
    const rec = await idbGet(STORE_T, tid);
    if (rec && !visibleTournament(rec)) return null;
    if (rec) {
      // hydrate cache (best effort)
      const idx = cacheTournaments.findIndex((x) => String(x?.id) === tid);
      if (idx >= 0) cacheTournaments[idx] = rec;
      else cacheTournaments.unshift(rec);
    }
    return rec ?? null;
  } catch {
    return null;
  }
}

export function upsertTournamentLocal(tour: AnyObj) {
  void ensureLoaded();

  const t = { ...(tour || {}) };
  const now = Date.now();

  if (!t.id) t.id = `tour-${now}-${Math.random().toString(36).slice(2, 8)}`;
  if (!t.createdAt) t.createdAt = now;
  const previous = cacheTournaments.find(x => String(x?.id) === String(t.id));
  if (previous && !visibleTournament(previous)) throw new Error("Compétition appartenant à un autre compte");
  if (!previous && t.source !== "online" && !isAccountUuid(String(t.ownerOnlineUserId || "")) && isAccountUuid(String(getAccountScopeId() || ""))) t.ownerOnlineUserId = getAccountScopeId();
  const same = previous && stableCompetitionJson({ ...previous, updatedAt: 0 }) === stableCompetitionJson({ ...t, updatedAt: 0 });
  t.updatedAt = same ? previous.updatedAt : now;

  const tid = String(t.id);
  const idx = cacheTournaments.findIndex((x) => String(x?.id) === tid);
  if (idx >= 0) cacheTournaments[idx] = t;
  else cacheTournaments.unshift(t);

  void persistMutation(async () => {
    await idbPut(STORE_T, t);
    const i = cacheTournaments.findIndex(x => String(x?.id) === tid);
    if (i < 0) cacheTournaments.unshift(t);
  }).catch(() => {});

  // ✅ refresh immédiat (même si IDB est en async)
  notifyTournamentsUpdated();

  return t;
}

/**
 * ✅ NEW: suppression matches uniquement (utile si tu veux purger sans supprimer le tournoi)
 */
export function deleteMatchesForTournamentLocal(tournamentId: string) {
  void ensureLoaded();

  const tid = String(tournamentId || "");
  if (!tid || !canAccessTournamentId(tid)) return;

  cacheMatchesByTid[tid] = [];
  void persistMutation(async () => {
    const previous = await idbGet(STORE_M, tid);
    await rememberMatchRemovals(tid, previous?.matches || [], []);
    await idbDelete(STORE_M, tid);
  }).catch(() => {});

  notifyTournamentsUpdated();
}

/**
 * ✅ Delete tournoi + purge matches (IDB + cache)
 */
export function deleteTournamentLocal(tournamentId: string) {
  void ensureLoaded();

  const tid = String(tournamentId || "");
  if (!tid || !canAccessTournamentId(tid)) return;

  markTournamentDeleted(tid);
  removeTournamentFromLegacyLocalStorage(tid);

  cacheTournaments = cacheTournaments.filter((t) => String(t?.id || t?.tournamentId || t?.tid || t?.code || "") !== tid);
  delete cacheMatchesByTid[tid];

  void persistMutation(async () => {
    const previous = await idbGet(STORE_T, tid);
    const meta = await idbGet(STORE_SYNC, tid);
    const owner = String(meta?.owner || previous?.ownerOnlineUserId || "");
    if (owner && owner === getAccountScopeId()) await idbPut(STORE_SYNC, { ...meta, id: tid, owner, deletedAt: Date.now() });
    await idbDelete(STORE_T, tid);
    await idbDelete(STORE_M, tid);
    cacheTournaments = cacheTournaments.filter(x => String(x?.id) !== tid);
    delete cacheMatchesByTid[tid];
  }).catch(() => {});

  notifyTournamentsUpdated();
}

/**
 * LIST (sync) : renvoie le cache si chargé.
 * Si pas chargé / pas en cache : renvoie [] et lance un lazy load en tâche de fond.
 */
export function listMatchesForTournamentLocal(tournamentId: string): AnyObj[] {
  void ensureLoaded();

  const tid = String(tournamentId || "");
  if (!tid || !canAccessTournamentId(tid)) return [];

  const cached = cacheMatchesByTid[tid];
  if (Array.isArray(cached)) return cached.slice();

  // lazy load async
  void (async () => {
    try {
      const rec = await idbGet(STORE_M, tid);
      const matches = Array.isArray(rec?.matches) ? rec.matches : [];
      if (!Array.isArray(cacheMatchesByTid[tid])) cacheMatchesByTid[tid] = matches;
      notifyTournamentsUpdated();
    } catch (e) {
      console.error("[tournaments] load matches failed:", e);
      cacheMatchesByTid[tid] = [];
    }
  })();

  return [];
}

/**
 * ✅ NEW: ASYNC — toujours fiable (attend le load + lit IDB direct)
 */
export async function listMatchesForTournamentLocalAsync(tournamentId: string): Promise<AnyObj[]> {
  const tid = String(tournamentId || "");
  if (!tid) return [];

  await ensureLoaded();
  if (!canAccessTournamentId(tid)) return [];

  const cached = cacheMatchesByTid[tid];
  if (Array.isArray(cached)) return cached.slice();

  try {
    const rec = await idbGet(STORE_M, tid);
    const matches = Array.isArray(rec?.matches) ? rec.matches : [];
    if (!Array.isArray(cacheMatchesByTid[tid])) cacheMatchesByTid[tid] = matches;
    return (cacheMatchesByTid[tid] || []).slice();
  } catch (e) {
    console.error("[tournaments] async load matches failed:", e);
    cacheMatchesByTid[tid] = [];
    return [];
  }
}

/**
 * SAVE (alias) : persiste + met à jour cache
 */
export function saveMatchesForTournamentLocal(tournamentId: string, matches: AnyObj[], options: { replace?: boolean } = {}) {
  void ensureLoaded();

  const tid = String(tournamentId || "");
  if (!tid || !canAccessTournamentId(tid)) return;

  const incoming = Array.isArray(matches) ? matches : [];
  const known = cacheMatchesByTid[tid] || [];
  const list = options.replace ? incoming : [...incoming, ...known.filter(m => !incoming.some(n => String(n?.id) === String(m?.id)))];
  cacheMatchesByTid[tid] = list;

  void persistMutation(async () => {
    const previous = await idbGet(STORE_M, tid);
    if (options.replace) await rememberMatchRemovals(tid, previous?.matches || [], list);
    const before = new Map<string, any>((previous?.matches || []).map((m: any) => [String(m.id), m]));
    const complete = options.replace ? list : [...list, ...(previous?.matches || []).filter((m:any) => !list.some(n => String(n?.id) === String(m?.id)))];
    const stamped = complete.map(m => {
      const old = before.get(String(m?.id));
      if (old && syncStamp(m) < syncStamp(old) && !options.replace) return old;
      return old && stableCompetitionJson({ ...old, updatedAt: 0 }) !== stableCompetitionJson({ ...m, updatedAt: 0 })
        ? { ...m, updatedAt: Math.max(Date.now(), syncStamp(m)) } : old ? { ...m, updatedAt: Math.max(syncStamp(old), syncStamp(m)) } : m;
    });
    await idbPut(STORE_M, { id: tid, matches: stamped });
    if (cacheMatchesByTid[tid] === list) cacheMatchesByTid[tid] = stamped;
  }).catch(() => {});

  notifyTournamentsUpdated();
}

/**
 * UPSERT : même comportement que saveMatches... (compat avec tes imports)
 * Utilisé à la création du tournoi.
 */
export function upsertMatchesForTournamentLocal(tournamentId: string, matches: AnyObj[], options: { replace?: boolean } = {}) {
  saveMatchesForTournamentLocal(tournamentId, matches, options);
}

/**
 * ✅ Alias optionnel (au cas où un fichier importe "getMatchesForTournamentLocal")
 */
export function getMatchesForTournamentLocal(tournamentId: string): AnyObj[] {
  return listMatchesForTournamentLocal(tournamentId);
}

/* =============================================================
 * ✅ NAS BACKUP / RESTORE
 * Les tournois/ligues sont stockés dans une IndexedDB séparée
 * (dc_tournaments_db_v1), donc ils ne sont PAS inclus par l’export
 * générique src/lib/storage.ts si on ne les injecte pas explicitement.
 * Ces helpers sont appelés par exportCloudSnapshot()/importCloudSnapshot().
 * ============================================================= */

export type LocalTournamentsBackupV1 = {
  _v: 1;
  exportedAt: string;
  tournaments: AnyObj[];
  matchesByTournament: Record<string, AnyObj[]>;
  counts: {
    tournaments: number;
    matchesBuckets: number;
    matches: number;
  };
};

export async function exportLocalTournamentsSnapshot(): Promise<LocalTournamentsBackupV1> {
  await ensureLoaded();

  await writeTail;
  const tournaments = (await idbGetAll(STORE_T).catch(() => cacheTournaments.slice())).filter(visibleTournament);
  const allowed = new Set(tournaments.map(t => String(t.id)));
  const matchRows = await idbGetAll(STORE_M).catch(() => []);

  const matchesByTournament: Record<string, AnyObj[]> = {};
  for (const row of Array.isArray(matchRows) ? matchRows : []) {
    const tid = String(row?.id || "").trim();
    if (!tid || !allowed.has(tid)) continue;
    matchesByTournament[tid] = Array.isArray(row?.matches) ? row.matches : [];
  }

  // Si certains matchs ne sont qu’en cache mémoire, on les ajoute aussi.
  for (const [tid, matches] of Object.entries(cacheMatchesByTid || {})) {
    if (!tid || !allowed.has(tid) || !Array.isArray(matches)) continue;
    if (!matchesByTournament[tid]) {
      matchesByTournament[tid] = matches.slice();
    }
  }

  const safeTournaments = Array.isArray(tournaments) ? tournaments : [];
  const matchesCount = Object.values(matchesByTournament).reduce((sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0), 0);

  return {
    _v: 1,
    exportedAt: new Date().toISOString(),
    tournaments: safeTournaments,
    matchesByTournament,
    counts: {
      tournaments: safeTournaments.length,
      matchesBuckets: Object.keys(matchesByTournament).length,
      matches: matchesCount,
    },
  };
}

export async function importLocalTournamentsSnapshot(snapshot: any, opts: { replace?: boolean } = {}): Promise<void> {
  const data = snapshot && typeof snapshot === "object" ? snapshot : null;
  const tours = Array.isArray(data?.tournaments) ? data.tournaments : [];
  const buckets = data?.matchesByTournament && typeof data.matchesByTournament === 'object' ? data.matchesByTournament : {};
  await persistMutation(async () => {
    const uid = getAccountScopeId();
    const existing = new Map((await idbGetAll(STORE_T)).map(t => [String(t.id), t]));
    const tombstones = new Map((await idbGetAll(STORE_SYNC)).map(m => [String(m.id), m]));
    // Anonymous restore retains legacy replace semantics. Signed-in restores are
    // merges: omission is not deletion, and other accounts are never cleared.
    if (opts.replace && !uid) {
      for (const [id, t] of existing) if (visibleTournament(t)) { await idbDelete(STORE_T,id); await idbDelete(STORE_M,id); existing.delete(id); }
    }
    for (const tour of tours) {
      const id = String(tour?.id || '').trim();
      if (!id || !visibleTournament(tour)) continue;
      const current = existing.get(id);
      const meta = tombstones.get(id);
      if ((current && !visibleTournament(current)) || (meta?.owner && meta.owner !== uid) || meta?.deletedAt || readDeletedTournamentIds().has(id)) continue;
      const incoming = { ...tour, ...(current?.ownerOnlineUserId ? { ownerOnlineUserId: current.ownerOnlineUserId } : {}) };
      const priorMatches = (await idbGet(STORE_M,id))?.matches || [];
      const merged = mergeCompetitionDocuments({ tournament: incoming, matches: Array.isArray(buckets[id]) ? buckets[id] : [] }, { tournament: current, matches: priorMatches, matchDeleted: meta?.matchDeleted || {} });
      await idbPut(STORE_T,merged.tournament);
      await idbPut(STORE_M,{ id, matches: merged.matches });
    }
    cacheTournaments = await idbGetAll(STORE_T);
    cacheMatchesByTid = Object.fromEntries((await idbGetAll(STORE_M)).map(row => [String(row.id), Array.isArray(row.matches) ? row.matches : []]));
  });
}

// Private sync metadata is kept in the same IndexedDB, not in cloud backups.
async function rememberMatchRemovals(tid: string, previous: any[], next: any[]) {
  const t = await idbGet(STORE_T, tid);
  const meta = await idbGet(STORE_SYNC, tid);
  const owner = String(meta?.owner || t?.ownerOnlineUserId || '');
  if (!owner || owner !== getAccountScopeId()) return;
  const keep = new Set(next.map(m => String(m?.id || '')));
  const removed = previous.filter(m => m?.id && !keep.has(String(m.id)));
  if (!removed.length) return;
  const matchDeleted = { ...meta?.matchDeleted };
  for (const m of removed) matchDeleted[String(m.id)] = Date.now();
  await idbPut(STORE_SYNC, { ...meta, id: tid, owner, matchDeleted });
}

export async function readCompetitionSyncSnapshot(uid: string, profileIds: ReadonlySet<string>) {
  await ensureLoaded();
  await writeTail;
  const generation = mutationGeneration;
  const [tours, buckets, metadata] = await Promise.all([idbGetAll(STORE_T), idbGetAll(STORE_M), idbGetAll(STORE_SYNC)]);
  if (pendingWrites || generation !== mutationGeneration || getAccountScopeId() !== uid) throw new Error('Local competitions changed; retry');
  const metas = new Map(metadata.map(m => [String(m.id), m]));
  const matches = new Map(buckets.map(b => [String(b.id), b.matches || []]));
  const documents = new Map<string, CompetitionDocument>();
  const blocked = new Set<string>();
  const needsClaim = new Set<string>();
  let unclaimed = 0;
  for (const t of tours) {
    const id = String(t?.id || '');
    if (!id) continue;
    const meta = metas.get(id);
    const explicit = String(t.ownerOnlineUserId || '');
    const owner = String(meta?.owner || (isAccountUuid(explicit) ? explicit : ''));
    if (t.source === 'online' || t.__publicSnapshot || (owner && owner !== uid) || (isAccountUuid(explicit) && explicit !== uid)) { blocked.add(id); continue; }
    if (!owner && !profileIds.has(String(t.ownerProfileId || ''))) { unclaimed++; blocked.add(id); continue; }
    if (explicit !== uid) needsClaim.add(id);
    documents.set(id, { tournament: { ...t, ownerOnlineUserId: uid }, matches: matches.get(id) || [], deletedAt: meta?.deletedAt, matchDeleted: meta?.matchDeleted || {} });
  }
  for (const m of metadata) if (m.owner === uid && m.deletedAt && !blocked.has(String(m.id))) {
    documents.set(String(m.id), { tournament: null, matches: [], deletedAt: m.deletedAt });
  }
  return { generation, documents, blocked, unclaimed, needsClaim };
}

// Recheck the local generation just before starting the atomic IDB transaction.
// A remote change never passes through the ordinary local upsert (which stamps Date.now()).
export async function applyCompetitionSyncDocument(uid: string, tid: string, document: CompetitionDocument, generation: number, previous?: CompetitionDocument): Promise<boolean> {
  const db = await openDB();
  if (getAccountScopeId() !== uid || pendingWrites || generation !== mutationGeneration) { db.close(); return false; }
  const tx = db.transaction([STORE_T, STORE_M, STORE_SYNC], 'readwrite');
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error || new Error('Competition sync transaction failed'));
  });
  const meta = tx.objectStore(STORE_SYNC);
  const prior = meta.get(tid);
  prior.onsuccess = () => {
    const old = prior.result || {};
    meta.put({ ...old, id: tid, owner: uid, deletedAt: document.deletedAt || 0, matchDeleted: document.matchDeleted || {},
      // Preserve the previous local snapshot for manual recovery of ambiguous conflicts.
      ...(previous ? { previousLocal: previous } : {}) });
  };
  if (document.deletedAt) {
    tx.objectStore(STORE_T).delete(tid);
    tx.objectStore(STORE_M).delete(tid);
  } else {
    tx.objectStore(STORE_T).put(document.tournament);
    tx.objectStore(STORE_M).put({ id: tid, matches: document.matches });
  }
  try { await done; } finally { db.close(); }
  if (getAccountScopeId() !== uid || pendingWrites || generation !== mutationGeneration) return false;
  cacheTournaments = cacheTournaments.filter(t => String(t.id) !== tid);
  if (document.deletedAt) { delete cacheMatchesByTid[tid]; markTournamentDeleted(tid); }
  else { cacheTournaments.unshift(document.tournament); cacheMatchesByTid[tid] = document.matches; }
  notifyTournamentsUpdated();
  window.dispatchEvent(new CustomEvent(COMPETITION_SYNC_APPLIED_EVENT, { detail: { id: tid, deleted: !!document.deletedAt } }));
  return true;
}

export async function claimUnownedLocalCompetitions(uid: string): Promise<void> {
  if (getAccountScopeId() !== uid) throw new Error('Compte actif différent');
  await persistMutation(async () => {
    if (getAccountScopeId() !== uid) throw new Error('Compte actif différent');
    const [tours, metadata] = await Promise.all([idbGetAll(STORE_T), idbGetAll(STORE_SYNC)]);
    const metas = new Map(metadata.map(m => [String(m.id), m]));
    for (const t of tours) {
      if (getAccountScopeId() !== uid) break;
      if (!t?.id || t.source === 'online' || t.__publicSnapshot || isAccountUuid(String(t.ownerOnlineUserId || "")) || metas.get(String(t.id))?.owner) continue;
      const claimed = { ...t, ownerOnlineUserId: uid };
      await idbPut(STORE_T, claimed);
      cacheTournaments = cacheTournaments.map(row => row.id === t.id ? claimed : row);
    }
  });
}

export async function exportCompetitionSyncRecovery(uid: string): Promise<any[]> {
  if (uid !== getAccountScopeId()) throw new Error('Compte actif différent');
  const rows = await idbGetAll(STORE_SYNC);
  if (uid !== getAccountScopeId()) throw new Error('Compte actif différent');
  return rows.filter(r => r.owner === uid && r.previousLocal).map(r => ({ id:r.id, previousLocal:r.previousLocal }));
}

/** Confirm a linked result only after both IndexedDB stores commit together. */
export async function saveTournamentAndMatchesConfirmed(tour:AnyObj,matches:AnyObj[]) {
  const tid=String(tour?.id||'');
  if(!tid) throw Error('Tournoi introuvable.');
  await persistMutation(async()=>{
    if(!canAccessTournamentId(tid)) throw Error('Compétition appartenant à un autre compte.');
    const db=await openDB();
    const now=Date.now();
    const savedTour={...tour,updatedAt:now};
    let savedMatches:AnyObj[]=[];
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction([STORE_T,STORE_M],'readwrite');
      const st=tx.objectStore(STORE_M),req=st.get(tid);
      let conflict:Error|undefined;
      tx.oncomplete=()=>{db.close();resolve();};
      tx.onabort=tx.onerror=()=>{db.close();reject(conflict||tx.error||Error('Écriture IndexedDB interrompue.'));};
      req.onsuccess=()=>{
        const old=Array.isArray(req.result?.matches)?req.result.matches:[];
        const incoming=new Map(matches.map(m=>[String(m.id),m]));
        // Never overwrite a result that arrived while this import was prepared.
        for(const row of old){const next=incoming.get(String(row.id));if(next&&row.status==='done'&&(next.status!=='done'||String(row.historyMatchId||'')!==String(next.historyMatchId||'')||row.scoreA!==next.scoreA||row.scoreB!==next.scoreB)){conflict=Error('Un résultat existant a changé. Actualise le tournoi avant de réessayer.');tx.abort();return;}}
        const before=new Map<string,AnyObj>(old.map((m:AnyObj)=>[String(m.id),m]));
        savedMatches=[...matches.map(m=>{const prev=before.get(String(m.id));return prev&&stableCompetitionJson({...prev,updatedAt:0})===stableCompetitionJson({...m,updatedAt:0})?prev:{...m,updatedAt:Math.max(syncStamp(m),now)};}),...old.filter((m:any)=>!incoming.has(String(m.id)))];
        tx.objectStore(STORE_T).put(savedTour);st.put({id:tid,matches:savedMatches});
      };
    });
    const index=cacheTournaments.findIndex(x=>String(x.id)===tid);
    if(index>=0)cacheTournaments[index]=savedTour;else cacheTournaments.unshift(savedTour);
    cacheMatchesByTid[tid]=savedMatches;
  });
}
