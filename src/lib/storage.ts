import { HISTORY_INCIDENT_LOCAL_ONLY } from "./historyIncidentMode";
import { compactGameSlotsForCurrentAccount, isLocalStorageQuotaError, exportGameSlotBackup, isGameSlotBackupKey, restoreGameSlotBackup } from "./gameSlotStorage";
import { readProfileDeletions, filterDeletedProfiles, profileRevision } from "./localProfileReconcile";
import { isolateTrainingArchiveAfterRestore, TRAINING_ARCHIVE_BACKUP_KEY, exportTrainingArchiveSnapshot, validateTrainingArchiveSnapshot, restoreTrainingArchiveSnapshot, trainingArchiveOwner } from "../training/stats/trainingSessionArchive";
// ============================================
// src/lib/storage.ts — IndexedDB + compression + utilitaires
// Remplace totalement l'ancienne version localStorage
// API principale : loadStore(), saveStore(), clearStore()
// + Helpers : getKV()/setKV()/delKV(), exportAll(), importAll(), storageEstimate()
// + Tools : nukeAll(), migrateFromLocalStorage(), nukeAllKeepActiveProfile()
// + Cloud : exportCloudSnapshot(), importCloudSnapshot()
// ============================================

import type { Store, Profile } from "./types";
import { emitCloudChange } from "./cloudEvents";
import { isSensitiveAuthStorageKey } from "./authSessionGuard";
import { exportHistoryDump, importHistoryDump, prepareIncidentHistoryRows } from "./historyCloud";
import { recoverIncidentHistoryCopies } from "./historyIncidentRecovery";
import { listCanonicalHistoryV4 } from "./historyV4";
import { compareHistoryRowSets, assertLocalDataIntegrityReleaseGate, buildCrossDeviceReleaseManifest, assertCrossDeviceReleaseManifest } from "./historyIntegrityGate";
import { sanitizeAvatarDataUrl, MAX_AVATAR_DATA_URL_CHARS } from "./avatarSafe";
import { runtimeDiag } from "./runtimeDiag";
import { beginFreezeOperation, endFreezeOperation, recordFreezeWatchEvent } from "./freezeWatch";
import { setAvatarCache as setAvatarCacheLib, resetAvatarCacheRuntime } from "./avatarCache";
import { buildAvatarFallbackSnapshot, importAvatarFallbackSnapshot } from "./avatarR2Fallback";
import {
  captureStoreUserMedia,
  importUserMediaFromSnapshot,
  hydrateStoreUserMedia,
  galleryItemMediaKey,
  avatarAiGalleryMediaKey,
  dartSetMainMediaKey,
  dartSetThumbMediaKey,
  teamLogoMediaKey,
  teamCoverMediaKey,
  readLocalUserMediaFallback,
  migrateLegacyUserMediaFallbackToV2,
} from "./userMediaFallback";
import { unpackJsonFromStorage } from "./imageStorageCodec";
import { getAllDartSets, replaceAllDartSets, getCanonicalDartSetMediaRefs, recoverDartSetsFromPersistedStore, hasExplicitlyEmptyDartSets, mergeDartSetsFromAccountSync } from "./dartSetsStore";
import { loadBots as loadStoredBots, restoreBotsFromSnapshot, getCanonicalBotMediaRef, recoverBotsFromPersistedStore, getCustomBotsForPersistence, hasExplicitlyEmptyBots } from "./bots";
import { loadTeams as loadStoredTeams, saveTeams as saveStoredTeams, getCanonicalTeamMediaRefs } from "./petanqueTeamsStore";
import { exportLocalTournamentsSnapshot, importLocalTournamentsSnapshot } from "./tournaments/storeLocal";
import { createCooperativeYielder } from "./mainThreadYield";
import { listActivities, saveActivity } from "../activity/activityStore";
import { loadRunningRoutes, saveRunningRoutes } from "../activity/runningRoutes";
import { listRunningSessionDrafts, saveRunningSessionDraft } from "../activity/runningSessionDrafts";
import { listOutdoorOfflineRoutePacks, prepareOutdoorOfflineRoutePack } from "../activity/outdoorOfflineCache";
import { captureIncrementalJournalScope, isIncrementalJournalScopeCurrent, recordIncrementalChange, recordIncrementalChangesBatch, withIncrementalRecordingSuppressed, type IncrementalJournalScope } from "./incrementalBackupJournal";
import { beginBackupPerfStep, recordBackupPerfEvent } from "./backupPerformanceDiagnostics";
import { isCanonicalBackupArtifact, stageCanonicalBackupArtifact } from "./backup/canonicalBackupArtifact";
import { buildBackupManifestV2, validateBackupManifestV2 } from "../data/backupManifestV2";
import {
  isRegisteredPortableLocalStorageKey,
  persistentLocalStorageRule,
  portableLocalStorageKeysForDomain,
} from "../data/dataRegistry";
import { accountOwnedTeams, mergeAccountTeamsPreservingOrganizations } from "../data/organizationDataBoundary";
import { resolveCanonicalProfileIdFromAlias, registerCanonicalIdentity } from "../data/identityAliases";
import {
  getCanonicalAccountScopeId,
  stableSupabaseAccountScopeIdFromAuthStorage,
} from "./canonicalAccountScope";
import {
  clearMediaVaultV2All,
  clearMediaVaultV2ForOwner,
  collectRequiredMediaKeysFromSnapshot,
  exportMediaVaultV2Snapshot,
  importMediaVaultV2Snapshot,
  validateMediaVaultV2Snapshot,
} from "../data/mediaVaultV2";

const STORAGE_DIAG_ENABLED = false; // PERF V2: désactive les logs verbeux par défaut (les slows restent dans runtimeDiag)
const STORE_WRITE_MODE: "plain" | "gzip" = "plain";
const QUOTA_ESTIMATE_TTL_MS = 15_000;
let lastQuotaEstimateAt = 0;
let lastQuotaEstimateValue: { quota: number | null; usage: number | null } = { quota: null, usage: null };
let lastSavedStoreJsonByScope = new Map<string, string>();


// P0 FREEZE V5 — loadStore doit rester une lecture légère, même si plusieurs
// écrans/composants le demandent dans la même rafale. Sur Android, plusieurs
// parse du même gros store pouvaient coexister et provoquer un pic mémoire/GC.
const LOAD_STORE_BURST_CACHE_TTL_MS = 1800;
const LOAD_STORE_COMPACT_THRESHOLD_CHARS = 4_000_000;
const LOAD_STORE_HEAP_DELTA_WARN_MB = 64;
let loadStoreRunSeq = 0;
const loadStoreInFlightByScope = new Map<string, Promise<Store | null>>();
const loadStoreBurstCacheByScope = new Map<string, { at: number; value: Store | null }>();

function loadStoreHeapUsedMB(): number | null {
  try {
    const mem = (performance as any)?.memory;
    const used = Number(mem?.usedJSHeapSize || 0);
    if (!used) return null;
    return Math.round((used / 1048576) * 10) / 10;
  } catch {
    return null;
  }
}

function loadStorePayloadBytes(value: any): number {
  try {
    if (typeof value === "string") return value.length;
    if (value instanceof Uint8Array) return value.byteLength;
    if (value instanceof ArrayBuffer) return value.byteLength;
    if (ArrayBuffer.isView(value)) return Number((value as any).byteLength || 0);
  } catch {}
  return 0;
}

function invalidateLoadStoreBurstCache(scopeKey?: string) {
  if (scopeKey) loadStoreBurstCacheByScope.delete(scopeKey);
  else loadStoreBurstCacheByScope.clear();
}

function cloneLoadedStoreTopLevel<T extends Store>(value: T | null): T | null {
  if (!value) return null;
  return guardStoreShape(value);
}

async function runLoadStoreStage<T>(
  stage: string,
  run: () => Promise<T> | T,
  meta?: Record<string, any>,
): Promise<T> {
  const startedAt = storageNowMs();
  const heapBeforeMB = loadStoreHeapUsedMB();
  const token = beginFreezeOperation(`storage.loadStore.${stage}`, {
    ...(meta || {}),
    heapBeforeMB,
  });
  try {
    const value = await run();
    const durationMs = Math.round((storageNowMs() - startedAt) * 10) / 10;
    const heapAfterMB = loadStoreHeapUsedMB();
    const heapDeltaMB = heapBeforeMB != null && heapAfterMB != null
      ? Math.round((heapAfterMB - heapBeforeMB) * 10) / 10
      : null;
    endFreezeOperation(token, { durationMs, heapAfterMB, heapDeltaMB });
    if ((heapDeltaMB ?? 0) >= LOAD_STORE_HEAP_DELTA_WARN_MB || durationMs >= 500) {
      recordFreezeWatchEvent("storage.loadStore.stage-warning", {
        stage,
        durationMs,
        heapBeforeMB,
        heapAfterMB,
        heapDeltaMB,
        ...(meta || {}),
      });
    }
    return value;
  } catch (error: any) {
    const durationMs = Math.round((storageNowMs() - startedAt) * 10) / 10;
    const heapAfterMB = loadStoreHeapUsedMB();
    endFreezeOperation(token, {
      durationMs,
      heapAfterMB,
      error: String(error?.message || error || "unknown"),
    });
    throw error;
  }
}

function storeHasLegacyHeavyTopLevel(store: any): boolean {
  if (!store || typeof store !== "object") return false;
  try {
    if (STORE_HISTORY_KEYS.some((key) => Object.prototype.hasOwnProperty.call(store, key))) return true;
    if (STORE_HEAVY_STATS_KEYS.some((key) => Object.prototype.hasOwnProperty.call(store, key))) return true;
    return Object.keys(store).some((key) => isLikelyEphemeralStoreKey(key));
  } catch {
    return false;
  }
}

function stripLegacyHeavyTopLevelInPlace(store: any): string[] {
  if (!store || typeof store !== "object") return [];
  const removed: string[] = [];
  const remove = (key: string) => {
    if (!Object.prototype.hasOwnProperty.call(store, key)) return;
    try { delete store[key]; removed.push(key); } catch {}
  };
  for (const key of STORE_HISTORY_KEYS) remove(String(key));
  for (const key of STORE_HEAVY_STATS_KEYS) remove(String(key));
  for (const key of Object.keys(store)) {
    if (isLikelyEphemeralStoreKey(key)) remove(key);
  }
  return removed;
}

function shouldScanForRicherPersistedStore(store: any): boolean {
  try {
    const currentProfiles = validProfileList(store?.profiles);
    if (currentProfiles.length <= 1) return true;
    const cached = getCachedLocalProfilesForSafety();
    const cachedCount = cached?.profiles?.length || 0;
    // Un ancien cache peut encore contenir 1-2 clones techniques du compte
    // (UUID Supabase / usr_* / online:*). Le simple fait d'avoir "plus de profils"
    // ne prouve donc plus qu'il est plus riche. Réouvrir ce cache à chaque boot
    // réinjectait précisément les doublons que le bridge venait de supprimer.
    // On ne lance le scan coûteux que si la perte est réellement significative.
    const richerDelta = cachedCount - currentProfiles.length;
    const meaningfulDelta = Math.max(2, Math.ceil(currentProfiles.length * 0.15));
    if (richerDelta >= meaningfulDelta) return true;
    const active = String(store?.activeProfileId || "").trim();
    if (active && !currentProfiles.some((profile) => String(profile?.id || "") === active)) return true;
  } catch {}
  return false;
}

// MEDIA CAPTURE PERF/MEMORY GUARD
// Avant ce garde-fou, chaque saveStore lançait un scan média asynchrone sans
// attendre le précédent. Plusieurs scans du même gros store pouvaient donc
// coexister et retenir des data URLs/canvas en mémoire. On ne garde désormais
// qu'un seul scan en vol + le dernier store demandé.
let storeMediaCaptureInFlight = false;
let pendingStoreMediaCapture: any = null;
let storeMediaCaptureTimer: any = null;
let lastStoreMediaCaptureAt = 0;
const STORE_MEDIA_CAPTURE_MIN_INTERVAL_MS = 30_000;

function scheduleStoreUserMediaCapture(store: any): void {
  try {
    if (typeof sessionStorage !== "undefined" && sessionStorage.getItem("dc_cloud_restore_in_progress_v2") === "1") return;
  } catch {}
  pendingStoreMediaCapture = store;
  if (storeMediaCaptureInFlight || storeMediaCaptureTimer != null) return;

  const run = async () => {
    storeMediaCaptureTimer = null;
    if (storeMediaCaptureInFlight) return;
    const latest = pendingStoreMediaCapture;
    pendingStoreMediaCapture = null;
    if (!latest) return;
    storeMediaCaptureInFlight = true;
    const __freezeMediaOp = beginFreezeOperation("storage.mediaCapture", {
      profiles: Array.isArray((latest as any)?.profiles) ? (latest as any).profiles.length : 0,
      dartSets: Array.isArray((latest as any)?.dartSets) ? (latest as any).dartSets.length : 0,
    });
    try {
      await captureStoreUserMedia(latest, { mirrorR2: false, mirrorAccount: false });
    } catch {} finally {
      lastStoreMediaCaptureAt = Date.now();
      endFreezeOperation(__freezeMediaOp);
    }
    storeMediaCaptureInFlight = false;
    if (pendingStoreMediaCapture) scheduleStoreUserMediaCapture(pendingStoreMediaCapture);
  };

  try {
    const waitForCooldown = Math.max(0, STORE_MEDIA_CAPTURE_MIN_INTERVAL_MS - (Date.now() - lastStoreMediaCaptureAt));
    const delay = Math.max(900, waitForCooldown);
    storeMediaCaptureTimer = setTimeout(() => { void run(); }, delay);
  } catch {
    void run();
  }
}

function storageNowMs() {
  try {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
  } catch {
    return Date.now();
  }
}

function storageDiag(event: string, payload?: Record<string, any>) {
  try {
    if (!STORAGE_DIAG_ENABLED) return;
    console.warn(`[storage-diag] ${event}`, payload || {});
  } catch {}
}

function getActiveStoreScopeKey() {
  try {
    return scopedStorageKey(STORE_KEY);
  } catch {
    return STORE_KEY;
  }
}

async function getQuotaEstimateCached() {
  const now = Date.now();
  if (now - lastQuotaEstimateAt < QUOTA_ESTIMATE_TTL_MS) return lastQuotaEstimateValue;
  lastQuotaEstimateValue = await storageEstimate();
  lastQuotaEstimateAt = now;
  return lastQuotaEstimateValue;
}

function persistPayloadForKey(key: string, json: string) {
  if (key === scopedStorageKey(STORE_KEY) && STORE_WRITE_MODE === "plain") return json;
  return compressGzip(json);
}

/* ---------- SAFE JSON ---------- */
function safeJsonParse<T = any>(value: any, fallback: T): T {
  try {
    if (value === null || value === undefined) return fallback;
    if (typeof value !== "string") return value as T;
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function safeJsonStringify(value: any, fallback = "{}"): string {
  try {
    return JSON.stringify(value);
  } catch {
    return fallback;
  }
}


function estimateObjectSizeBytes(obj: any): number {
  try {
    return safeJsonStringify(obj, "").length;
  } catch {
    return 0;
  }
}



/* ============================================================
   🛡️ PROFILS LOCAUX — garde-fou anti-disparition
   ------------------------------------------------------------
   Plusieurs flux peuvent réécrire le store (boot, cloud/NAS, cache,
   imports). Un snapshot partiel avec profiles: [] ne doit jamais effacer
   silencieusement des profils locaux déjà connus. La suppression volontaire
   reste possible via l'écran Profils, car le cache est rafraîchi à chaque
   sauvegarde contenant au moins 1 profil.
============================================================ */
const PROFILE_SAFETY_CACHE_KEY = "dc_profiles_safety_cache_v1";

type ProfileSafetyCache = {
  _v: 1;
  scopedStoreKey: string;
  userId: string | null;
  updatedAt: number;
  profiles: any[];
  activeProfileId: string | null;
};

function profileSafetyCacheKey() {
  try {
    return `${PROFILE_SAFETY_CACHE_KEY}:${scopedStorageKey(STORE_KEY)}`;
  } catch {
    return PROFILE_SAFETY_CACHE_KEY;
  }
}

function validProfileList(value: any): any[] {
  if (!Array.isArray(value)) return [];
  return value.filter((p) => p && typeof p === "object" && String(p.id || "").trim() && String(p.name || "").trim());
}

function normalizeRestoredLocalProfileMarkers(profile: any): any {
  if (!profile || typeof profile !== "object") return profile;
  const id = String(profile?.id || "").trim();
  if (!id || id.startsWith("online:")) return profile;

  // Les anciennes sauvegardes ont pu marquer des profils locaux avec
  // source/origin="online" ou isOnlineMirror=true. Leur identifiant reste
  // pourtant un vrai identifiant local. On retire ces marqueurs obsolètes
  // pendant la restauration afin que la page PROFILS LOCAUX ne les masque pas.
  const next: any = { ...(profile || {}) };
  if (String(next.source || "").toLowerCase() === "online") delete next.source;
  if (String(next.origin || "").toLowerCase() === "online") delete next.origin;
  if (next.isOnlineMirror === true) delete next.isOnlineMirror;
  return next;
}

function mergeProfilesForSafety(primary: any[], fallback: any[]): any[] {
  const out: any[] = [];
  const seen = new Set<string>();
  for (const p of [...validProfileList(primary), ...validProfileList(fallback)]) {
    const id = String(p.id || "").trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(p);
  }
  return out;
}

function readProfilesSafetyCache(): ProfileSafetyCache | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(profileSafetyCacheKey());
    if (!raw) return null;
    const parsed = safeJsonParse<ProfileSafetyCache | null>(raw, null);
    const profiles = validProfileList(parsed?.profiles);
    if (!parsed || profiles.length <= 0) return null;
    return { ...parsed, profiles };
  } catch {
    return null;
  }
}

function writeProfilesSafetyCache(store: any) {
  try {
    if (typeof localStorage === "undefined") return;
    const profiles = validProfileList(store?.profiles);
    if (profiles.length <= 0) return;

    // Ce cache anti-disparition n'a besoin que des données de profil. Les anciennes
    // versions y recopiaient aussi les avatars base64, ce qui doublait facilement
    // plusieurs Mo dans localStorage à chaque saveStore.
    const compactProfiles = validProfileList(stripHeavyInlineImagesDeep(profiles));
    const payload: ProfileSafetyCache = {
      _v: 1,
      scopedStoreKey: scopedStorageKey(STORE_KEY),
      userId: getStorageUser(),
      updatedAt: Date.now(),
      profiles: compactProfiles,
      activeProfileId: store?.activeProfileId ? String(store.activeProfileId) : null,
    };
    const key = profileSafetyCacheKey();
    const raw = safeJsonStringify(payload);
    try {
      localStorage.setItem(key, raw);
    } catch {
      // Si l'ancienne entrée géante occupe déjà le quota, on la retire avant
      // d'écrire sa version compacte.
      try { localStorage.removeItem(key); } catch {}
      try { localStorage.setItem(key, raw); } catch {}
    }
  } catch {}
}

export function getCachedLocalProfilesForSafety(): { profiles: any[]; activeProfileId: string | null } | null {
  const cache = readProfilesSafetyCache();
  if (!cache?.profiles?.length) return null;
  const profiles = filterDeletedProfiles(cache.profiles, readProfileDeletions(getStorageUser()));
  if (!profiles.length) return null;
  return { profiles, activeProfileId: profiles.some(p => p.id === cache.activeProfileId) ? cache.activeProfileId : profiles[0]?.id ?? null };
}

async function getPersistedStoreProfilesForSafety(): Promise<{ profiles: any[]; activeProfileId: string | null } | null> {
  try {
    const raw = (await idbGet<ArrayBuffer | Uint8Array | string>(scopedStorageKey(STORE_KEY))) ?? null;
    if (raw == null) return null;
    const json = await decompressGzip(raw as any);
    const parsed = safeJsonParse<any>(json, null);
    const profiles = validProfileList(parsed?.profiles);
    if (!profiles.length) return null;
    return { profiles, activeProfileId: parsed?.activeProfileId ? String(parsed.activeProfileId) : null };
  } catch {
    return null;
  }
}

async function protectProfilesAgainstEmptyOverwrite<T extends Store>(store: T, reason: string): Promise<T> {
  const deletions = readProfileDeletions(getStorageUser());
  const currentProfiles = filterDeletedProfiles(validProfileList((store as any)?.profiles), deletions);
  if (currentProfiles.length > 0) {
    writeProfilesSafetyCache(store as any);
    return { ...(store as any), profiles: currentProfiles } as T;
  }

  const persisted = await getPersistedStoreProfilesForSafety();
  const cached = getCachedLocalProfilesForSafety();
  const recovered = filterDeletedProfiles(mergeProfilesForSafety(persisted?.profiles || [], cached?.profiles || []), deletions);
  if (recovered.length <= 0) return { ...store, profiles: currentProfiles, activeProfileId: null } as T;

  const activeProfileId =
    (store as any)?.activeProfileId ||
    persisted?.activeProfileId ||
    cached?.activeProfileId ||
    recovered[0]?.id ||
    null;

  try {
    console.warn("[storage] profils locaux protégés contre écrasement vide", {
      reason,
      recovered: recovered.length,
      activeProfileId,
    });
  } catch {}

  const next = { ...(store as any), profiles: recovered, activeProfileId } as T;
  writeProfilesSafetyCache(next as any);
  return next;
}


function pickBestStoreWithProfilesFromSnapshot(dump: any): { store: any; profiles: any[]; label: string } | null {
  const candidates: Array<{ store: any; profiles: any[]; label: string; score: number }> = [];

  const addCandidate = (storeLike: any, label: string, bonus = 0) => {
    try {
      if (!storeLike || typeof storeLike !== "object") return;
      const profiles = validProfileList((storeLike as any).profiles);
      if (profiles.length <= 0) return;
      const active = String((storeLike as any).activeProfileId || "");
      const activeBonus = active && profiles.some((p) => String(p?.id || "") === active) ? 25 : 0;
      candidates.push({ store: storeLike, profiles, label, score: profiles.length * 100 + activeBonus + bonus });
    } catch {}
  };

  try { addCandidate((dump as any)?.store, "dump.store", 5); } catch {}
  try { addCandidate((dump as any)?.data?.store, "dump.data.store", 5); } catch {}

  try {
    const extracted = extractStoreObjectFromSnapshot(dump)?.store;
    addCandidate(extracted, "extractStoreObjectFromSnapshot", 10);
  } catch {}

  try {
    const idb = (dump as any)?.idb;
    if (idb && typeof idb === "object") {
      const currentKey = scopedStorageKey(STORE_KEY);
      for (const [rawKey, value] of Object.entries(idb)) {
        const key = String(rawKey || "");
        const isStoreKey = key === STORE_KEY || key === currentKey || key.startsWith(`${STORE_KEY}:`) || /(^|[:/])store(?::[^:/]+)?$/.test(key);
        if (!isStoreKey) continue;
        addCandidate(value, `idb.${key}`, key === currentKey ? 50 : key === STORE_KEY ? 20 : 0);
      }
    }
  } catch {}

  if (!candidates.length) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] || null;
}

async function registerIdentityAliasesFromSnapshotForStats(dump: any): Promise<number> {
  try {
    const accountUserId = String(getStorageUser() || "").trim() || null;
    const byId = new Map<string, any>();
    const portableProfiles = effectivePortableProfiles(
      (dump as any)?.portableAccountData?.profiles ||
      (dump as any)?.portable_account_data?.profiles ||
      [],
    );
    for (const profile of portableProfiles) {
      const id = String(profile?.id || "").trim();
      if (id) byId.set(id, profile);
    }
    const best = pickBestStoreWithProfilesFromSnapshot(dump);
    for (const profile of best?.profiles || []) {
      const id = String(profile?.id || "").trim();
      if (id && !byId.has(id)) byId.set(id, profile);
    }

    const knownIds = new Set(byId.keys());
    // Les profils qui déclarent explicitement leur identité canonique passent
    // d'abord. Ainsi un vieux profil technique usr_* ne peut pas devenir
    // temporairement l'autorité avant que le vrai profil local soit enregistré.
    const orderedProfiles = Array.from(byId.values()).sort((a: any, b: any) => {
      const score = (profile: any) => {
        const pi: any = profile?.privateInfo || profile?.private_info || {};
        const id = String(profile?.id || "").trim();
        const declared = String(pi?.canonicalLocalProfileId || profile?.canonicalLocalProfileId || "").trim();
        if (declared && declared === id) return 3;
        if (declared) return 2;
        return 1;
      };
      return score(b) - score(a);
    });
    let registered = 0;
    for (const profile of orderedProfiles) {
      const pi: any = profile?.privateInfo || profile?.private_info || {};
      const profileId = String(profile?.id || "").trim();
      if (!profileId) continue;
      const declaredCanonical = String(
        pi?.canonicalLocalProfileId ||
        profile?.canonicalLocalProfileId ||
        profileId
      ).trim();
      const canonicalProfileId = declaredCanonical && knownIds.has(declaredCanonical)
        ? declaredCanonical
        : profileId;
      const canonicalProfile = byId.get(canonicalProfileId) || profile;
      const legacyProfileIds = [
        ...(profileId !== canonicalProfileId ? [profileId] : []),
        ...(Array.isArray(pi?.linkedLocalProfileIds) ? pi.linkedLocalProfileIds : []),
        ...(Array.isArray(profile?.linkedLocalProfileIds) ? profile.linkedLocalProfileIds : []),
        ...(Array.isArray(pi?.legacyProfileIds) ? pi.legacyProfileIds : []),
      ].filter(Boolean);
      const accountIds = [
        pi?.accountUserId,
        pi?.onlineUserId,
        profile?.accountUserId,
        profile?.onlineUserId,
        ...(Array.isArray(pi?.linkedAccountIds) ? pi.linkedAccountIds : []),
        ...(Array.isArray(pi?.accountIdentityAliases) ? pi.accountIdentityAliases : []),
        ...(Array.isArray(profile?.accountIdentityAliases) ? profile.accountIdentityAliases : []),
      ].filter(Boolean);
      // Les profils ordinaires n'ont pas besoin d'un registre d'alias : leur ID
      // est déjà canonique. Ne persister que les identités qui portent une preuve
      // explicite évite 60 écritures localStorage + 60 refresh Stats pendant restore.
      const hasExplicitIdentityEvidence =
        canonicalProfileId !== profileId ||
        legacyProfileIds.length > 0 ||
        accountIds.length > 0;
      if (!hasExplicitIdentityEvidence) continue;
      try {
        registerCanonicalIdentity({
          accountUserId,
          canonicalProfileId,
          profile: canonicalProfile,
          legacyProfileIds,
          accountIds,
        });
        registered += 1;
      } catch {}
    }
    return registered;
  } catch (error) {
    console.warn("[storage] snapshot identity alias bootstrap skipped", error);
    return 0;
  }
}

async function forceRestoreProfilesFromSnapshotIntoCurrentStore(
  dump: any,
  reason: string,
  authoritative = false,
): Promise<boolean> {
  try {
    const best = pickBestStoreWithProfilesFromSnapshot(dump);
    if (!best?.profiles?.length) return false;

    const key = scopedStorageKey(STORE_KEY);
    let currentStore: any = {};
    try {
      const raw = await idbGet<any>(key);
      if (raw != null) {
        const json = await decompressGzip(raw as any);
        currentStore = safeJsonParse<any>(json, {}) || {};
      }
    } catch {
      currentStore = {};
    }

    const incomingStore = best.store || {};
    const incomingProfiles = validProfileList(best.profiles).map(normalizeRestoredLocalProfileMarkers);
    const currentProfiles = validProfileList(currentStore?.profiles).map(normalizeRestoredLocalProfileMarkers);
    const profiles = (authoritative
      ? incomingProfiles
      : mergeProfilesForSafety(incomingProfiles, currentProfiles)
    ).map(normalizeRestoredLocalProfileMarkers);

    if (!profiles.length) return false;

    const incomingActive = String(incomingStore?.activeProfileId || "").trim();
    const currentActive = String(currentStore?.activeProfileId || "").trim();
    const activeProfileId =
      (incomingActive && profiles.some((p) => String(p?.id || "") === incomingActive) ? incomingActive : "") ||
      (!authoritative && currentActive && profiles.some((p) => String(p?.id || "") === currentActive) ? currentActive : "") ||
      String(profiles[0]?.id || "") ||
      null;

    const nextStore = guardStoreShape({
      ...currentStore,
      ...incomingStore,
      profiles,
      activeProfileId,
      friends: Array.isArray(incomingStore?.friends) ? incomingStore.friends : (Array.isArray(currentStore?.friends) ? currentStore.friends : []),
      dartSets: Array.isArray(incomingStore?.dartSets) ? incomingStore.dartSets : (Array.isArray(currentStore?.dartSets) ? currentStore.dartSets : getAllDartSets()),
      bots: Array.isArray(incomingStore?.bots) ? incomingStore.bots : (Array.isArray(currentStore?.bots) ? currentStore.bots : loadStoredBots()),
      teams: Array.isArray(incomingStore?.teams) ? incomingStore.teams : (Array.isArray(currentStore?.teams) ? currentStore.teams : loadStoredTeams()),
    } as any);

    const json = safeJsonStringify(nextStore);
    const currentJson = safeJsonStringify(guardStoreShape(currentStore as any));

    // Une restauration récente contient déjà le store dans idbDump. L'ancien
    // code le recompressait ensuite 2 à N fois (scope courant + base + chaque
    // ancien UID du snapshot), ce qui expliquait plusieurs minutes sur Android.
    // Désormais : zéro écriture si identique, sinon UNE écriture canonique +
    // un miroir base en texte brut (loadStore sait relire les deux).
    if (currentJson !== json) {
      const payload = await persistPayloadForKey(key, json);
      await idbSet(key, payload);
      if (key !== STORE_KEY) {
        try { await idbSet(STORE_KEY, json); } catch {}
      }
    }

    // Les anciens scopes simples restent des archives legacy consultables par
    // le migrateur, mais on ne réplique plus le nouveau store vers eux. Cela
    // évite à une ancienne identité Supabase/NAS de redevenir autoritaire au boot.
    try {
      const keys = await idbKeys();
      for (const rawKey of keys) {
        const raw = String(rawKey || "");
        if (/^store:[^:]+:/.test(raw)) await idbDel(rawKey);
      }
    } catch {}

    lastSavedStoreJsonByScope.set(key, json);
    lastSavedStoreJsonByScope.set(STORE_KEY, json);
    writeProfilesSafetyCache(nextStore);

    try {
      console.warn("[storage] profils locaux restaurés explicitement depuis snapshot", {
        reason,
        source: best.label,
        profiles: profiles.length,
        activeProfileId,
        key,
        authoritative,
        skippedWrite: currentJson === json,
      });
    } catch {}

    return true;
  } catch (e) {
    console.warn("[storage] forceRestoreProfilesFromSnapshotIntoCurrentStore failed", e);
    return false;
  }
}



function unwrapNasSnapshotPayload(input: any): any {
  try {
    let cur = input;
    for (let i = 0; i < 4; i++) {
      if (!cur || typeof cur !== "object") break;
      if ((cur._v === 1 || cur._v === 2) && cur.idb) return cur;
      if (cur.payload && typeof cur.payload === "object") {
        cur = cur.payload;
        continue;
      }
      if (cur.data && typeof cur.data === "object" && ((cur.data._v === 1 || cur.data._v === 2) && cur.data.idb)) {
        cur = cur.data;
        continue;
      }
      break;
    }
    return cur;
  } catch {
    return input;
  }
}

async function readStoreFromRawPayload(raw: any): Promise<any | null> {
  try {
    if (raw == null) return null;
    const json = await decompressGzip(raw as any);
    const parsed = safeJsonParse<any>(json, null);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function currentAccountStoreAliases(): Set<string> {
  const aliases = new Set<string>();
  const add = (value: any) => {
    const id = String(value || "").trim();
    if (id && !id.includes(":")) aliases.add(id);
  };

  add(getStorageUser());
  try {
    const raw = localStorage.getItem(AUTH_SESSION_LS_KEY) || "";
    const session = raw ? safeJsonParse<any>(raw, null) : null;
    add(session?.userId);
    add(session?.user?.id);
    add(session?.session?.user?.id);
    add(session?.canonicalUserId);
    add(session?.user?.user_metadata?.canonical_user_id);
    add(session?.user?.user_metadata?.nas_user_id);
    add(session?.supabaseUserId);
    add(session?.user?.user_metadata?.supabase_user_id);
  } catch {}

  // Depuis V14 la session NAS technique possède sa propre clé. La lire ici
  // permet de retrouver les anciens scopes store:usr_* sans jamais en faire
  // l'identité primaire de l'application.
  try {
    const rawNas = localStorage.getItem("dc_nas_auth_session_v1") || "";
    const nas = rawNas ? safeJsonParse<any>(rawNas, null) : null;
    add(nas?.userId);
    add(nas?.user?.id);
    add(nas?.canonicalUserId);
    add(nas?.supabaseUserId);
  } catch {}

  // Compatibilité du pont Supabase <-> identifiant canonique NAS.
  try {
    const raw = localStorage.getItem("dc_supabase_auth_failover_map_v1") || "";
    const map = raw ? safeJsonParse<any>(raw, null) : null;
    if (map && typeof map === "object") {
      const current = Array.from(aliases);
      for (const row of Object.values<any>(map)) {
        const canonical = String(row?.canonicalUserId || "").trim();
        const supabase = String(row?.supabaseUserId || "").trim();
        if (!current.length || current.includes(canonical) || current.includes(supabase)) {
          add(canonical);
          add(supabase);
        }
      }
    }
  } catch {}
  return aliases;
}

/** Identifiants historiques appartenant au même compte courant. */
export function getStorageUserAliases(): string[] {
  return Array.from(currentAccountStoreAliases());
}

function currentAuthEmailForStoreRecovery(): string {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_LS_KEY) || "";
    const session = raw ? safeJsonParse<any>(raw, null) : null;
    return String(session?.user?.email || session?.email || "").trim().toLowerCase();
  } catch {
    return "";
  }
}

function profileBelongsToCurrentAccount(profile: any, aliases: Set<string>, authEmail: string): boolean {
  if (!profile || typeof profile !== "object") return false;
  const pi = (profile?.privateInfo && typeof profile.privateInfo === "object") ? profile.privateInfo : {};
  const ids = [
    profile?.id, profile?.onlineUserId, profile?.accountUserId,
    pi?.onlineUserId, pi?.online_user_id, pi?.accountUserId,
    ...(Array.isArray(pi?.linkedAccountIds) ? pi.linkedAccountIds : []),
    ...(Array.isArray(pi?.linkedLocalProfileIds) ? pi.linkedLocalProfileIds : []),
  ].map((value) => String(value || "").trim()).filter(Boolean);
  if (ids.some((id) => aliases.has(id))) return true;

  if (authEmail) {
    const emails = [profile?.email, pi?.email, pi?.onlineEmail]
      .map((value) => String(value || "").trim().toLowerCase())
      .filter(Boolean);
    if (emails.includes(authEmail)) return true;
  }
  return false;
}

function storeBelongsToCurrentAliasFamily(store: any, aliases: Set<string>): boolean {
  if (!aliases.size) return true;
  const active = String(store?.activeProfileId || "").trim();
  if (active && aliases.has(active)) return true;
  const authEmail = currentAuthEmailForStoreRecovery();
  return validProfileList(store?.profiles).some((profile) => profileBelongsToCurrentAccount(profile, aliases, authEmail));
}

async function findBestPersistedStoreAcrossKeys(opts?: { excludeKey?: string | null }): Promise<{ key: string; store: any; profiles: any[] } | null> {
  try {
    const keys = await idbKeys();
    const aliases = currentAccountStoreAliases();
    const candidates: Array<{ key: string; store: any; profiles: any[]; score: number }> = [];
    for (const rawKey of keys) {
      const key = String(rawKey || "");
      if (opts?.excludeKey && key === opts.excludeKey) continue;
      const simpleScope = key.match(/^store:([^:]+)$/)?.[1] || "";
      // Ignore les anciennes clés récursives store:a:b:c : elles appartiennent
      // au bug de re-scoping et ne doivent plus participer au choix canonique.
      if (key !== STORE_KEY && !simpleScope) continue;
      const raw = await idbGet<any>(rawKey);
      const store = await readStoreFromRawPayload(raw);
      const profiles = validProfileList(store?.profiles);
      if (!store || profiles.length <= 0) continue;
      // Une ancienne clé store:usr_* peut ne plus être référencée dans la
      // session courante après réparation de l'auth. On l'accepte uniquement si
      // le CONTENU prouve l'appartenance au compte (binding/email), jamais juste
      // parce qu'elle existe.
      if (simpleScope && aliases.size > 0 && !aliases.has(simpleScope) && !storeBelongsToCurrentAliasFamily(store, aliases)) continue;
      if (key === STORE_KEY && !storeBelongsToCurrentAliasFamily(store, aliases)) continue;
      const active = String(store?.activeProfileId || "");
      const activeBonus = active && profiles.some((p) => String(p?.id || "") === active) ? 25 : 0;
      const scopedBonus = key === scopedStorageKey(STORE_KEY) ? 100 : key === STORE_KEY ? 50 : 0;
      candidates.push({ key, store, profiles, score: profiles.length * 100 + scopedBonus + activeBonus });
    }
    if (!candidates.length) return null;
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];
    return { key: best.key, store: best.store, profiles: best.profiles };
  } catch {
    return null;
  }
}


// Recovery is independent of the number of profiles: a full profile store can
// coexist with an older, richer DartSets partition of the SAME account.
async function recoverDartSetsAcrossAccountStores(scopeKey: string, selected: any): Promise<number> {
  if (scopeKey !== getActiveStoreScopeKey() || getAllDartSets().length || hasExplicitlyEmptyDartSets()) return 0;
  const aliases = currentAccountStoreAliases();
  const accountScope = scopeKey !== STORE_KEY;
  const rows: any[] = [];
  const profileIds = new Set<string>();
  const addStore = (store: any) => {
    if (!store || typeof store !== "object") return;
    for (const p of validProfileList(store.profiles)) profileIds.add(String(p.id || ""));
    const list = store.dartSets ?? store.dartsets;
    if (Array.isArray(list)) rows.push(...list);
    else if (list && typeof list === "object") rows.push(...Object.values(list));
  };
  addStore(selected);
  for (const rawKey of await idbKeys()) {
    if (scopeKey !== getActiveStoreScopeKey()) return 0;
    const key = String(rawKey || "");
    if (key === scopeKey) continue;
    const alias = key.match(/^store:([^:]+)$/)?.[1];
    if (key !== STORE_KEY && !alias) continue;
    if (!accountScope) continue; // never import a signed-in account into guest mode
    const candidate = await readStoreFromRawPayload(await idbGet<any>(rawKey));
    if (!candidate) continue;
    if (!(alias && aliases.has(alias)) && !storeBelongsToCurrentAliasFamily(candidate, aliases)) continue;
    if (!aliases.size) continue;
    addStore(candidate);
  }
  // Legacy browser collections are unscoped: only rows whose owner is proven
  // by a local profile or account identifier may be added for a signed-in user.
  for (const key of ["dc-dartsets-v1", "dc-dartSets-v1", "dc_lite_dartsets_v1", "dc-lite-dartsets-v1"]) {
    try {
      const raw = unpackJsonFromStorage<any>(localStorage.getItem(key), null);
      const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? Object.values(raw) : [];
      for (const row of list) {
        const owner = String(row?.profileId || row?.ownerProfileId || row?.localProfileId || "");
        const uid = String(row?.ownerUserId || row?.userId || row?.accountId || "");
        if ((!accountScope && !uid) || (uid ? aliases.has(uid) : profileIds.has(owner))) rows.push(row);
      }
    } catch {}
  }
  if (scopeKey !== getActiveStoreScopeKey()) return 0;
  if (rows.length) recoverDartSetsFromPersistedStore(rows);
  return getAllDartSets().length;
}

/** Manual recheck is read-only until confirmed same-account rows are found. */
export async function recoverMissingLocalDartSets(): Promise<number> {
  const scope = getActiveStoreScopeKey();
  const selected = await readStoreFromRawPayload(await idbGet<any>(scope));
  return recoverDartSetsAcrossAccountStores(scope, selected);
}


function canonicalProfileCompleteness(profile: any): number {
  if (!profile || typeof profile !== "object") return 0;
  const keys = [
    "name", "displayName", "nickname", "avatarUrl", "avatarDataUrl",
    "country", "surname", "firstName", "lastName", "birthDate", "city", "phone",
  ];
  let score = 0;
  for (const key of keys) {
    const value = profile?.[key];
    if (typeof value === "string" ? value.trim().length > 0 : value != null) score += 1;
  }
  if (profile?.privateInfo && typeof profile.privateInfo === "object") score += Object.keys(profile.privateInfo).length * 0.05;
  if (profile?.preferences && typeof profile.preferences === "object") score += Object.keys(profile.preferences).length * 0.05;
  return score;
}

function mergeCanonicalProfileLists(...lists: any[][]): any[] {
  const byId = new Map<string, any>();
  for (const list of lists) {
    for (const raw of validProfileList(list).map(normalizeRestoredLocalProfileMarkers)) {
      const id = String(raw?.id || "").trim();
      if (!id) continue;
      const previous = byId.get(id);
      if (!previous || canonicalProfileCompleteness(raw) >= canonicalProfileCompleteness(previous)) {
        byId.set(id, previous ? mergePortableProfile(previous, raw) : raw);
      }
    }
  }
  return Array.from(byId.values());
}

/**
 * Sélectionne le store de compte le plus complet, indépendamment du scope actif.
 *
 * Sur Android, le même compte a historiquement pu alterner entre un UUID
 * Supabase et un identifiant NAS `usr_*`. Le store courant pouvait donc ne
 * contenir que le profil actif tandis que le store non scopé contenait tous les
 * profils locaux. Une sauvegarde ne doit jamais prendre aveuglément le scope
 * courant comme source canonique.
 */
async function loadCanonicalAccountStoreForSnapshot(): Promise<any> {
  const candidates: any[] = [];
  try {
    const runtime = (window as any)?.__appStore?.store;
    if (runtime && typeof runtime === "object") candidates.push(runtime);
  } catch {}
  try {
    const current = await loadStore<any>();
    if (current && typeof current === "object") candidates.push(current);
  } catch {}
  try {
    const persisted = await findBestPersistedStoreAcrossKeys();
    if (persisted?.store) candidates.push(persisted.store);
  } catch {}

  if (!candidates.length) return {};
  const scored = candidates.map((store, index) => {
    const profiles = validProfileList(store?.profiles);
    const collectionScore = [store?.dartSets, store?.friends, store?.history, store?.teams, store?.bots]
      .reduce((sum, value) => sum + (Array.isArray(value) ? Math.min(value.length, 100) : 0), 0);
    return { store, profiles, score: profiles.length * 10000 + collectionScore * 10 + (index === 0 ? 5 : 0) };
  }).sort((a, b) => b.score - a.score);

  const base = scored[0]?.store || {};
  const profiles = mergeCanonicalProfileLists(...scored.map((row) => row.profiles));
  const preferredActiveIds = candidates
    .map((store) => String(store?.activeProfileId || "").trim())
    .filter(Boolean);
  const activeProfileId = preferredActiveIds.find((id) => profiles.some((profile) => String(profile?.id || "") === id))
    || String(profiles[0]?.id || "")
    || null;

  return guardStoreShape({ ...base, profiles, activeProfileId } as any);
}

function knownStoreScopeAliasesFromSnapshot(dump: any): string[] {
  const aliases = new Set<string>();
  const add = (value: any) => {
    const id = String(value || "").trim();
    if (id && !id.includes(":")) aliases.add(id);
  };
  add(getStorageUser());
  add(dump?.portableAccountData?.userId || dump?.portable_account_data?.userId);
  try {
    const idb = dump?.idb && typeof dump.idb === "object" ? dump.idb : {};
    for (const key of Object.keys(idb)) {
      const match = String(key || "").match(/^store:([^:]+)$/);
      if (match?.[1]) add(match[1]);
    }
  } catch {}
  return Array.from(aliases);
}

function recoveredProfileAvatarTimestamp(profile: any): number {
  const value = Number(profile?.avatarUpdatedAt ?? profile?.avatar_updated_at ?? 0);
  return Number.isFinite(value) ? value : 0;
}

function mergeRecoveredProfile(aliasProfile: any, currentProfile: any): any {
  if (!aliasProfile) return currentProfile;
  if (!currentProfile) return aliasProfile;
  // Le scope courant gagne pour les champs métier, sauf si l'ancien scope porte
  // explicitement un avatar plus récent (cas des bascules usr_* / UUID Supabase).
  const merged = mergePortableProfile(aliasProfile, currentProfile);
  const aliasAvatarTs = recoveredProfileAvatarTimestamp(aliasProfile);
  const currentAvatarTs = recoveredProfileAvatarTimestamp(currentProfile);
  if (aliasAvatarTs > currentAvatarTs) {
    for (const key of ["avatarUrl", "avatarPath", "avatarDataUrl", "avatarThumbDataUrl", "avatarFullDataUrl", "avatarCastDataUrl", "avatarAssetId", "avatarThumbAssetId", "avatarUpdatedAt"]) {
      if ((aliasProfile as any)?.[key] !== undefined) (merged as any)[key] = (aliasProfile as any)[key];
    }
  }
  return merged;
}

function shouldRecoverStoreFromAlias(currentStore: any, aliasStore: any): boolean {
  const currentProfiles = validProfileList(currentStore?.profiles);
  const aliasProfiles = validProfileList(aliasStore?.profiles);
  if (!aliasProfiles.length) return false;
  if (!currentProfiles.length) return true;

  const currentActiveId = String(currentStore?.activeProfileId || "").trim();
  const aliasActiveId = String(aliasStore?.activeProfileId || "").trim();
  const currentActive = currentProfiles.find((p) => String(p?.id || "") === currentActiveId) || null;
  const aliasActive = aliasProfiles.find((p) => String(p?.id || "") === aliasActiveId) || null;
  if (currentActiveId && !currentActive && aliasActive) return true;
  if (aliasProfiles.length > currentProfiles.length) return true;

  const aliases = currentAccountStoreAliases();
  const currentIsTechnical = !!currentActiveId && aliases.has(currentActiveId);
  const aliasIsTechnical = !!aliasActiveId && aliases.has(aliasActiveId);
  if (currentIsTechnical && aliasActive && !aliasIsTechnical) return true;

  if (currentActive && aliasActive) {
    const currentScore = canonicalProfileCompleteness(currentActive);
    const aliasScore = canonicalProfileCompleteness(aliasActive);
    if (aliasScore >= currentScore + 3) return true;
  }
  return false;
}

function mergeRecoveredStoreFromAlias(currentStore: any, aliasStore: any): any {
  const currentProfiles = validProfileList(currentStore?.profiles);
  const aliasProfiles = validProfileList(aliasStore?.profiles);
  const byId = new Map<string, any>();
  for (const p of aliasProfiles) {
    const id = String(p?.id || "").trim();
    if (id) byId.set(id, p);
  }
  for (const p of currentProfiles) {
    const id = String(p?.id || "").trim();
    if (!id) continue;
    byId.set(id, mergeRecoveredProfile(byId.get(id), p));
  }
  const profiles = Array.from(byId.values());

  const currentActiveId = String(currentStore?.activeProfileId || "").trim();
  const aliasActiveId = String(aliasStore?.activeProfileId || "").trim();
  const aliases = currentAccountStoreAliases();
  const currentActiveValid = !!currentActiveId && profiles.some((p) => String(p?.id || "") === currentActiveId);
  const aliasActiveValid = !!aliasActiveId && profiles.some((p) => String(p?.id || "") === aliasActiveId);
  const currentActiveProfile = currentActiveValid ? profiles.find((p) => String(p?.id || "") === currentActiveId) : null;
  const aliasActiveProfile = aliasActiveValid ? profiles.find((p) => String(p?.id || "") === aliasActiveId) : null;
  const aliasClearlyRicher = !!aliasActiveProfile && !!currentActiveProfile
    && canonicalProfileCompleteness(aliasActiveProfile) >= canonicalProfileCompleteness(currentActiveProfile) + 1;
  // Cette fonction n'est désormais utilisée que pendant la migration one-way
  // vers le scope Supabase. L'ancien scope stable porte souvent le dernier vrai
  // activeProfileId (ex. Ninja), tandis que le scope récent a été créé par les
  // correctifs et peut pointer vers un faux profil compte (ex. Perrin). Dans ce
  // contexte de migration, un actif local non technique provenant de l'alias
  // est une preuve plus forte que le profil fabriqué dans le scope récent.
  const aliasIsHumanLocal = aliasActiveValid && !aliases.has(aliasActiveId) && !String(aliasActiveId).startsWith("online:");
  const preferAliasActive = aliasActiveValid && (
    !currentActiveValid ||
    (aliases.has(currentActiveId) && !aliases.has(aliasActiveId)) ||
    (aliasIsHumanLocal && aliasActiveId !== currentActiveId) ||
    aliasClearlyRicher
  );
  const activeProfileId = preferAliasActive
    ? aliasActiveId
    : (currentActiveValid ? currentActiveId : (aliasActiveValid ? aliasActiveId : String(profiles[0]?.id || "") || null));

  return guardStoreShape({
    ...(aliasStore || {}),
    ...(currentStore || {}),
    profiles,
    activeProfileId,
  } as any);
}

function guardStoreShape<T extends Store>(store: T | null | undefined): T {
  const base: any = store && typeof store === "object" ? { ...(store as any) } : {};
  if (!Array.isArray(base.profiles)) base.profiles = [];
  if (base.activeProfileId !== undefined && base.activeProfileId !== null) {
    base.activeProfileId = String(base.activeProfileId);
  } else {
    base.activeProfileId = null;
  }
  return base as T;
}

function makeMinimalLegacyFallback<T extends Store>(store: T): Record<string, any> {
  const guarded = guardStoreShape(store);
  return {
    profiles: Array.isArray((guarded as any).profiles)
      ? (guarded as any).profiles.map((p: any) => ({
          id: p?.id ?? null,
          name: typeof p?.name === "string" ? p.name : "",
          color: typeof p?.color === "string" ? p.color : undefined,
        }))
      : [],
    activeProfileId: (guarded as any).activeProfileId ?? null,
    updatedAt: Date.now(),
    fallback: "minimal",
  };
}

const STORE_TOO_BIG_WARN_BYTES = 8 * 1024 * 1024;
const STORE_SOFT_TARGET_BYTES = 7_500_000;
const STORE_HARD_TARGET_BYTES = 6_500_000;

function guardStoreSizeForMobile<T>(store: T): T {
  try {
    const bytes = estimateObjectSizeBytes(store);
    const mb = Math.round((bytes / 1024 / 1024) * 100) / 100;
    if (bytes > STORE_TOO_BIG_WARN_BYTES) {
      storageDiag("store-too-big", { bytes, mb, reason: "store_too_big_for_mobile" });
    }
  } catch {}
  return store;
}

function trimArrayTail<T>(arr: T[], keep: number): T[] {
  if (!Array.isArray(arr)) return [];
  if (keep <= 0) return [];
  return arr.length > keep ? arr.slice(arr.length - keep) : arr;
}

const STORE_HISTORY_KEYS = [
  "history",
  "historyCache",
  "savedMatches",
  "matchHistory",
  "matchesHistory",
  "recentMatches",
  "historyRows",
  "historyDump",
  "matchArchive",
  "historyState",
] as const;

const STORE_HEAVY_STATS_KEYS = [
  "stats",
  "statsByPlayer",
  "statsByMode",
  "profileStats",
  "leaderboards",
  "statsCache",
  "statsCaches",
  "statsSnapshots",
  "statsBySport",
  "matchStatsCache",
] as const;

function stripStoreHistoryFields(target: any) {
  if (!target || typeof target !== "object") return target;
  for (const key of STORE_HISTORY_KEYS) delete target[key];
  delete target.lastHistorySync;
  delete target.historyVersion;
  return target;
}

function stripStoreHeavyStatsFields(target: any) {
  if (!target || typeof target !== "object") return target;
  for (const key of STORE_HEAVY_STATS_KEYS) delete target[key];
  return target;
}

function sanitizeBotLikeEntry(input: any) {
  const out = { ...(input || {}) };
  const avatarDataUrl = sanitizeAvatarFieldSync(out.avatarDataUrl);
  if (!avatarDataUrl) delete out.avatarDataUrl;
  else out.avatarDataUrl = avatarDataUrl;
  if (typeof out.avatar === "string" && out.avatar.length > MAX_AVATAR_DATA_URL_CHARS) delete out.avatar;
  if (typeof out.photoDataUrl === "string" && out.photoDataUrl.length > MAX_AVATAR_DATA_URL_CHARS) delete out.photoDataUrl;
  return out;
}

function isObjectLike(value: any): value is Record<string, any> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isHeavyImageDataUrl(value: any) {
  return typeof value === "string" && value.startsWith("data:image/") && value.length > 256;
}

function stripHeavyInlineImagesDeep(value: any, seen?: WeakSet<object>): any {
  if (!value || typeof value !== "object") return value;

  const guard = seen || new WeakSet<object>();
  if (guard.has(value)) return undefined;
  guard.add(value);

  if (Array.isArray(value)) {
    return value
      .map((item) => stripHeavyInlineImagesDeep(item, guard))
      .filter((item) => item !== undefined);
  }

  if (!isObjectLike(value)) return value;

  const out: Record<string, any> = {};
  for (const [key, raw] of Object.entries(value)) {
    const lower = String(key || "").toLowerCase();

    if (
      isHeavyImageDataUrl(raw) &&
      (
        lower.includes("avatar") ||
        lower.includes("photo") ||
        lower.includes("image") ||
        lower.includes("thumbnail") ||
        lower.includes("screenshot") ||
        lower.includes("preview")
      )
    ) {
      continue;
    }

    const cleaned = stripHeavyInlineImagesDeep(raw, guard);
    if (cleaned !== undefined) out[key] = cleaned;
  }
  return out;
}

function stripHeavyImagePayloads(target: any) {
  if (!target || typeof target !== "object") return target;

  const KEYS = [
    "saved",
    "matches",
    "recentMatches",
    "liveMatches",
    "resumes",
    "draftMatches",
    "pendingMatches",
  ] as const;

  for (const key of KEYS) {
    if (Array.isArray((target as any)[key])) {
      (target as any)[key] = stripHeavyInlineImagesDeep((target as any)[key]);
    }
  }

  return target;
}


function getStoreTopLevelHotspots(target: any, limit = 12) {
  try {
    if (!target || typeof target !== "object") return [];
    return Object.entries(target)
      .map(([key, value]) => ({
        key,
        bytes: estimateObjectSizeBytes(value),
      }))
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, limit)
      .map((row) => ({
        ...row,
        mb: Math.round((row.bytes / 1024 / 1024) * 100) / 100,
      }));
  } catch {
    return [];
  }
}

function recordStoreHotspots(_kind: string, _target: any) {}

function trimStoreCollection(target: any, key: string, keep: number) {
  if (!target || typeof target !== "object") return;
  if (!Array.isArray((target as any)[key])) return;
  (target as any)[key] = trimArrayTail((target as any)[key], keep);
}

function isEssentialStoreKey(key: string) {
  const lower = String(key || "").toLowerCase();
  return [
    "profiles",
    "activeprofileid",
    "settings",
    "dartsets",
    "activedartsetid",
    "teams",
    "profileteams",
    "bots",
    "friends",
    "friendinvites",
    "lang",
    "theme",
    "preferences",
    "version",
    "updatedat",
  ].includes(lower);
}

function isLikelyEphemeralStoreKey(key: string) {
  const lower = String(key || "").toLowerCase();
  if (!lower || isEssentialStoreKey(lower)) return false;
  if (STORE_HISTORY_KEYS.some((item) => String(item).toLowerCase() === lower)) return true;
  if (STORE_HEAVY_STATS_KEYS.some((item) => String(item).toLowerCase() === lower)) return true;

  return (
    lower.includes("cache") ||
    lower.includes("snapshot") ||
    lower.includes("debug") ||
    lower.includes("diagnostic") ||
    lower.includes("perf") ||
    lower.includes("leaderboard") ||
    lower.includes("summary") ||
    lower.includes("ticker") ||
    lower.includes("feed") ||
    lower.includes("tipofday") ||
    lower.includes("lastrecord") ||
    lower.includes("lastmatch") ||
    lower.includes("onlinelast") ||
    lower.includes("onlineleader") ||
    lower.includes("cloudsnapshot")
  );
}


function stripTopLevelHeavyBeforeClone(input: any): any {
  if (!input || typeof input !== "object") return input;
  const out: any = { ...(input as any) };
  stripStoreHistoryFields(out);
  stripStoreHeavyStatsFields(out);
  for (const key of Object.keys(out)) {
    const lower = String(key || "").toLowerCase();
    if (isLikelyEphemeralStoreKey(lower)) delete out[key];
  }
  return out;
}

function compactStoreForMobile<T extends Store>(store: T, mode: "soft" | "hard" = "soft"): T {
  let clone: any;
  try {
    // PERF V2: on retire les gros blocs top-level AVANT le JSON.stringify.
    // Avant, on clonait tout le store puis on supprimait history/stats/cache, ce qui coûtait
    // cher sur mobile même quand ces blocs étaient ensuite jetés.
    clone = safeJsonParse(safeJsonStringify(stripTopLevelHeavyBeforeClone(store) || {}), {});
  } catch {
    clone = { ...(stripTopLevelHeavyBeforeClone(store) || {}) };
  }

  stripStoreHistoryFields(clone);
  stripStoreHeavyStatsFields(clone);
  stripHeavyImagePayloads(clone);

  trimStoreCollection(clone, "resumes", mode === "hard" ? 4 : 8);
  trimStoreCollection(clone, "liveMatches", mode === "hard" ? 4 : 8);
  trimStoreCollection(clone, "recentMatches", mode === "hard" ? 4 : 8);
  trimStoreCollection(clone, "matches", mode === "hard" ? 6 : 10);
  trimStoreCollection(clone, "saved", mode === "hard" ? 6 : 10);
  trimStoreCollection(clone, "draftMatches", mode === "hard" ? 2 : 4);
  trimStoreCollection(clone, "pendingMatches", mode === "hard" ? 2 : 4);

  minimizeProfilesForPersistence(clone, mode === "hard");

  if (Array.isArray(clone.bots)) {
    clone.bots = clone.bots.map((b: any) => sanitizeBotLikeEntry(b));
  }

  for (const [key, value] of Object.entries(clone)) {
    const lower = String(key || "").toLowerCase();
    if (isEssentialStoreKey(lower)) continue;

    if (isLikelyEphemeralStoreKey(lower)) {
      delete clone[key];
      continue;
    }

    const bytes = estimateObjectSizeBytes(value);

    if (Array.isArray(value) && bytes > (mode === "hard" ? 180_000 : 350_000)) {
      clone[key] = trimArrayTail(value as any[], mode === "hard" ? 3 : 6);
      continue;
    }

    if (
      isObjectLike(value) &&
      bytes > (mode === "hard" ? 220_000 : 450_000) &&
      (
        lower.includes("cache") ||
        lower.includes("summary") ||
        lower.includes("stats") ||
        lower.includes("diagnostic") ||
        lower.includes("debug") ||
        lower.includes("snapshot")
      )
    ) {
      delete clone[key];
      continue;
    }

    if ((Array.isArray(value) || isObjectLike(value)) && bytes > (mode === "hard" ? 250_000 : 500_000)) {
      clone[key] = stripHeavyInlineImagesDeep(value);
    }
  }

  return guardStoreShape(clone as T);
}

function recordStoreMetric(_kind: string, _payload: Record<string, any>) {}

function cacheProfileAvatar(profile: any) {
  try {
    const profileId = String(profile?.id || "").trim();
    if (!profileId) return;

    const avatarDataUrl =
      sanitizeAvatarFieldSync(profile?.avatarDataUrl) ||
      sanitizeAvatarFieldSync(profile?.avatar) ||
      sanitizeAvatarFieldSync(profile?.photoDataUrl);

    const rawAvatarUrl =
      typeof profile?.avatarUrl === "string" && !profile.avatarUrl.startsWith("data:image/")
        ? profile.avatarUrl
        : typeof profile?.avatar === "string" && !profile.avatar.startsWith("data:image/")
          ? profile.avatar
          : undefined;

    if ((!avatarDataUrl || avatarDataUrl.startsWith("data:image/svg+xml")) && !rawAvatarUrl) return;

    setAvatarCacheLib({
      profileId,
      avatarDataUrl: avatarDataUrl || null,
      avatarUrl: rawAvatarUrl || null,
      avatarUpdatedAt: Number(profile?.avatarUpdatedAt || 1),
    });
  } catch {}
}

function stripInlineProfileAvatar(profile: any) {
  if (!profile || typeof profile !== "object") return profile;

  cacheProfileAvatar(profile);

  const out = { ...(profile || {}) };
  delete out.avatarDataUrl;
  delete out.photoDataUrl;

  if (typeof out.avatar === "string") {
    if (out.avatar.startsWith("data:image/") || out.avatar.length > MAX_AVATAR_DATA_URL_CHARS) {
      delete out.avatar;
    }
  }

  if (typeof out.avatarUrl === "string" && out.avatarUrl.startsWith("data:image/")) {
    delete out.avatarUrl;
  }

  return out;
}

function minimizeProfilesForPersistence(target: any, aggressive = false) {
  if (!target || typeof target !== "object" || !Array.isArray(target.profiles)) return target;

  const activeProfileId = String(target.activeProfileId || "").trim();

  target.profiles = target.profiles.map((p: any) => {
    const out = { ...(p || {}) };
    const profileId = String(out?.id || "").trim();
    const keepInlineAvatar = !aggressive && !!activeProfileId && profileId === activeProfileId;

    cacheProfileAvatar(out);

    const safeAvatarDataUrl = sanitizeAvatarFieldSync(out.avatarDataUrl);
    if (keepInlineAvatar && safeAvatarDataUrl) {
      out.avatarDataUrl = safeAvatarDataUrl;
    } else {
      delete out.avatarDataUrl;
    }

    if (typeof out.avatar === "string") {
      const isDataUrl = out.avatar.startsWith("data:image/");
      if (isDataUrl || out.avatar.length > MAX_AVATAR_DATA_URL_CHARS || !keepInlineAvatar) {
        delete out.avatar;
      }
    }

    if (typeof out.photoDataUrl === "string") delete out.photoDataUrl;
    if (typeof out.avatarUrl === "string" && out.avatarUrl.startsWith("data:image/")) delete out.avatarUrl;

    try {
      if (out.privateInfo && typeof out.privateInfo === "object") {
        const pi = { ...(out.privateInfo as any) };
        delete pi.password;
        delete pi.passwordHash;
        delete pi.confirmPassword;
        out.privateInfo = pi;
      }
    } catch {}

    return out;
  });

  return target;
}

function sanitizeStoreForPersistence<T extends Store>(store: T): T {
  let clone: any;
  try {
    // PERF V2: clone léger. Les blocs qui n'ont plus vocation à vivre dans le store
    // principal (historique, stats lourdes, caches, diagnostics) sont supprimés AVANT
    // le stringify. C'est ce qui réduit le plus les freeze/saveStore-slow.
    clone = safeJsonParse(safeJsonStringify(stripTopLevelHeavyBeforeClone(store) || {}), {});
  } catch {
    clone = { ...(stripTopLevelHeavyBeforeClone(store) || {}) };
  }

  stripStoreHeavyStatsFields(clone);
  stripStoreHistoryFields(clone);
  stripHeavyImagePayloads(clone);

  // Profiles: on conserve au maximum l'avatar inline du profil actif.
  // Les autres avatars sont déplacés vers le cache partagé pour éviter
  // d'exploser le store principal sur mobile.
  minimizeProfilesForPersistence(clone, false);

  // Bots: même traitement que les profils, mais jamais de duplication d'history ici.
  if (Array.isArray(clone.bots)) {
    clone.bots = clone.bots.map((b: any) => sanitizeBotLikeEntry(b));
  }

  // Éventuels caches de reprise ultra lourds conservés par d'anciennes versions.
  if (Array.isArray(clone.resumes)) clone.resumes = trimArrayTail(clone.resumes, 20);
  if (Array.isArray(clone.liveMatches)) clone.liveMatches = trimArrayTail(clone.liveMatches, 20);

  return clone as T;
}

/* ---------- Constantes ---------- */
const DB_NAME = "darts-counter-v5";
const STORE_NAME = "kv";
// Exporté car utilisé par d'autres modules (sync/auth/migrations)
export const STORE_KEY = "store";
const LEGACY_LS_KEY = "darts-counter-store-v3";

const STORAGE_USER_LS_KEY = "dc_storage_user_id_v1";
const AUTH_SESSION_LS_KEY = "dc_online_auth_supabase_v1";
const ACCOUNT_SCOPE_MIGRATION_PREFIX = "dc_account_scope_migrated_v16:";
// `var` sans initialiseur est intentionnel : en cas de cycle ESM, la liaison
// existe déjà avec la valeur undefined au lieu d'être dans la TDZ. Elle n'est
// jamais réinitialisée plus tard pendant l'évaluation du module.
var CURRENT_USER_ID: string | null | undefined;

function normalizeUserId(value: unknown): string | null {
  const s = typeof value === "string" ? value.trim() : String(value || "").trim();
  return s ? s : null;
}

function runtimePrimaryAuthUserId(): string | null {
  // Toujours utiliser le scope canonique résolu : un alias NAS `usr_*` ne doit
  // plus pouvoir reprendre la priorité sur le vrai UID Supabase persistant.
  return getCanonicalAccountScopeId();
}

function stableSupabaseUserIdFromAuthLS(): string | null {
  return stableSupabaseAccountScopeIdFromAuthStorage();
}

function detectUserIdFromAuthLS(): string | null {
  const canonical = getCanonicalAccountScopeId();
  if (canonical && typeof localStorage !== "undefined") {
    try {
      if (normalizeUserId(localStorage.getItem(STORAGE_USER_LS_KEY)) !== canonical) {
        localStorage.setItem(STORAGE_USER_LS_KEY, canonical);
      }
    } catch {}
  }
  return canonical;
}

export function getStorageUser(): string | null {
  if (CURRENT_USER_ID) return CURRENT_USER_ID;
  const detected = detectUserIdFromAuthLS();
  CURRENT_USER_ID = detected;
  return detected;
}

export function setStorageUser(userId: string | null) {
  const requested = normalizeUserId(userId);
  if (!requested) {
    CURRENT_USER_ID = null;
    if (typeof localStorage !== "undefined") {
      try { localStorage.removeItem(STORAGE_USER_LS_KEY); } catch {}
    }
    return;
  }

  // Un appel secondaire (NAS, restauration, ancien module) peut encore passer
  // usr_* ou un id de profil local. Tant qu'une vraie session Supabase est
  // active, ces ids ne doivent JAMAIS devenir le scope IndexedDB.
  const primary = runtimePrimaryAuthUserId() || stableSupabaseUserIdFromAuthLS();
  CURRENT_USER_ID = primary || requested;
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STORAGE_USER_LS_KEY, CURRENT_USER_ID);
  } catch {}
}

export function scopedStorageKey(key: string): string {
  const uid = getStorageUser();
  return uid ? `${key}:${uid}` : key;
}

function scopedLegacyStoreKey(): string {
  const uid = getStorageUser();
  return uid ? `${LEGACY_LS_KEY}:${uid}` : LEGACY_LS_KEY;
}

function scopedCloudChangeReason(reason: string): string {
  const uid = getStorageUser();
  return uid ? `${reason}:${uid}` : reason;
}

async function migrateLegacyStoreIfNeeded() {
  const uid = getStorageUser();
  if (!uid || typeof localStorage === "undefined") return;
  try {
    const namespacedKey = scopedLegacyStoreKey();
    if (localStorage.getItem(namespacedKey)) return;
    const legacy = localStorage.getItem(LEGACY_LS_KEY);
    if (!legacy) return;
    localStorage.setItem(namespacedKey, legacy);
  } catch {}
}

/* ============================================================
   ✅ CLOUD SNAPSHOT (LOCAL) — inclut IndexedDB + localStorage(dc_* ET dc-*)
============================================================ */
// ✅ IMPORTANT : ton app a des clés en dc_ ET en dc- selon les versions
const LS_PREFIXES = ["dc_", "dc-", "dc:"] as const;
const LEGACY_USER_CREATED_APP_KEYS = new Set<string>([
  // Compat historique. Les clés modernes mss-/mss_/msc_ sont décidées
  // explicitement par le Data Registry WAVE 5.
  "babyfoot_league_store_v1",
  "pingpong_history",
  "settings_x01",
  "cloudStatsEnabled",
]);
function isDcKey(k: string) {
  return LS_PREFIXES.some((p) => k.startsWith(p));
}
function isAppUserCreatedLocalStorageKey(k: string) {
  const key = String(k || "");
  const rule = persistentLocalStorageRule(key);
  if (rule) return rule.portable === true;
  // Compatibilité des anciennes familles Darts Counter : elles restent
  // exportables tant qu'elles ne sont pas encore migrées dans le registre.
  return isDcKey(key) || LEGACY_USER_CREATED_APP_KEYS.has(key);
}

const LS_EXCLUDE = new Set<string>([
  // auth online (ne jamais écraser)
  "dc_online_auth_supabase_v1",
  "dc_profiles_nav_diag_v1",
  "dc_profiles_nav_diag_v2",
  "sb-auth-token",
  "supabase.auth.token",

  // si tu as des clés “presence/ping” anciennes
  "dc_online_presence_v1",
  "dc_presence_v1",

  // divers flags techniques (optionnel)
  "dc_sw_purge_once",
  "dc_last_crash",
  "dc_last_runtime_error_v1",
  "dc_safe_mode_v1",
  "dc_force_purge_sw",
  "dc_sw_purge_once",
  "dc_nas_access_token_v1",
  "dc_nas_refresh_token_v1",
  "dc_nas_profile_onboarding_uid",
  "dc_user_id",
  "dc_storage_user_id_v1",
  // état technique de synchronisation : ne doit jamais déclencher une nouvelle
  // sauvegarde via le hook localStorage, sinon boucle dirty -> backup -> dirty.
  "dc_nas_sync_dirty_v1",
  "dc_nas_sync_dirty_v1:at",
  "dc_nas_sync_dirty_reason_v1",
  "dc_nas_sync_last_push_v1",
  "dc_nas_sync_last_pull_v1",

  // historique / caches legacy désormais gérés hors localStorage
  "dc-history-v1",
  "dc-history-cache-v1",
  "dc_stats_cache_v1",
  "dc_stats_cache_v2",
  "dc_stats_quick_v1",
  "dc_stats_render_cache_v2",
  "dc_stats_render_cache_v1",
  "dc_match_stats_cache_v1",
]);

const LS_LARGE_PAYLOAD_KEYS = new Set<string>([
  "dc_dart_sets_v1",
  "dc-dartsets-v1",
  "dc-dartSets-v1",
  "dc_lite_dartsets_v1",
  "dc-lite-dartsets-v1",
  "dc_bots_avatars_v1",
  "dc-teams-v1",
  "babyfoot_league_store_v1",
  "settings_x01",
]);

function maxLocalStorageExportLenForKey(key: string): number {
  // WAVE 2 : le registre d'identités doit toujours voyager avec le compte.
  if (String(key || "").startsWith("dc_identity_aliases_v1")) return 2_500_000;
  return LS_LARGE_PAYLOAD_KEYS.has(key) ? 2_500_000 : 250_000;
}

/**
 * ✅ HOOK GLOBAL localStorage -> emitCloudChange
 * Objectif: capturer les setItem/removeItem faits "directement" (ex: dartSetsStore)
 * Sans avoir à modifier 50 fichiers.
 *
 * - Ne touche que les clés dc_ / dc-
 * - Ignore LS_EXCLUDE
 * - Safe: no-op si déjà patché
 */
export const ACCOUNT_LOCAL_STORAGE_MUTATION_EVENT = "dc:local-storage-user-data-changed";

let __dcLsHookInstalled = false;

export function installLocalStorageDcHook() {
  if (typeof window === "undefined") return;
  if (__dcLsHookInstalled) return;
  __dcLsHookInstalled = true;

  try {
    const ls = window.localStorage;
    if (!ls) return;

    const originalSetItem = ls.setItem.bind(ls);
    const originalRemoveItem = ls.removeItem.bind(ls);
    const originalClear = ls.clear.bind(ls);

    // @ts-ignore
    if ((ls as any).__dc_hooked) return;
    // @ts-ignore
    (ls as any).__dc_hooked = true;

    ls.setItem = (key: string, value: string) => {
      originalSetItem(key, value);
      try {
        if (key && isAppUserCreatedLocalStorageKey(key) && !LS_EXCLUDE.has(key) && !isSensitiveAuthStorageKey(key)) {
          emitCloudChange(`ls:set:${key}`);
          window.dispatchEvent(new CustomEvent(ACCOUNT_LOCAL_STORAGE_MUTATION_EVENT, { detail: { key, op: "set" } }));
        }
      } catch {}
    };

    ls.removeItem = (key: string) => {
      originalRemoveItem(key);
      try {
        if (key && isAppUserCreatedLocalStorageKey(key) && !LS_EXCLUDE.has(key) && !isSensitiveAuthStorageKey(key)) {
          emitCloudChange(`ls:del:${key}`);
          window.dispatchEvent(new CustomEvent(ACCOUNT_LOCAL_STORAGE_MUTATION_EVENT, { detail: { key, op: "remove" } }));
        }
      } catch {}
    };

    ls.clear = () => {
      originalClear();
      try {
        emitCloudChange(`ls:clear`);
        window.dispatchEvent(new CustomEvent(ACCOUNT_LOCAL_STORAGE_MUTATION_EVENT, { detail: { key: "*", op: "clear" } }));
      } catch {}
    };
  } catch {
    // si le navigateur bloque le monkey patch (rare), on ignore
  }
}

// install auto au chargement du module (web only)
try {
  if (typeof window !== "undefined") installLocalStorageDcHook();
} catch {}

/* ---------- Détection compression (gzip) ---------- */
const supportsCompression =
  typeof (globalThis as any).CompressionStream !== "undefined" &&
  typeof (globalThis as any).DecompressionStream !== "undefined";

/* ---------- Encodage / décodage ---------- */
async function compressGzip(data: string): Promise<Uint8Array | string> {
  if (!supportsCompression) return data;
  try {
    const cs = new (globalThis as any).CompressionStream("gzip");
    const stream = new Blob([data]).stream().pipeThrough(cs);
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return data;
  }
}

async function decompressGzip(payload: ArrayBuffer | Uint8Array | string): Promise<string> {
  if (typeof payload === "string") return payload;

  // Pas de support gzip : on essaye de décoder brut
  if (!supportsCompression) {
    return new TextDecoder().decode(payload as ArrayBufferLike);
  }

  try {
    const ds = new (globalThis as any).DecompressionStream("gzip");
    const stream = new Blob([payload as ArrayBuffer]).stream().pipeThrough(ds);
    return await new Response(stream).text();
  } catch {
    // Dernier recours
    return new TextDecoder().decode(payload as ArrayBufferLike);
  }
}

/* ---------- Mini-wrapper IndexedDB (aucune lib externe) ---------- */
let mainDbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (mainDbPromise) return mainDbPromise;
  mainDbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        try { db.close(); } catch {}
        mainDbPromise = null;
      };
      try {
        (db as any).onclose = () => { mainDbPromise = null; };
      } catch {}
      resolve(db);
    };
    req.onerror = () => {
      mainDbPromise = null;
      reject(req.error);
    };
  });
  return mainDbPromise;
}

async function idbGet<T = unknown>(key: IDBValidKey): Promise<T | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);

    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key: IDBValidKey, value: any): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(value, key);

    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function idbDel(key: IDBValidKey): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(key);

    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function idbKeys(): Promise<IDBValidKey[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);

    // getAllKeys n’est pas supporté partout -> fallback curseur
    if ("getAllKeys" in store) {
      const req = (store as any).getAllKeys();
      req.onsuccess = () => resolve(req.result as IDBValidKey[]);
      req.onerror = () => reject(req.error);
    } else {
      const keys: IDBValidKey[] = [];
      const req = store.openKeyCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          keys.push(cursor.key);
          cursor.continue();
        } else {
          resolve(keys);
        }
      };
      req.onerror = () => reject(req.error);
    }
  });
}

async function idbClear(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = store.clear();

    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

/* ---------- Estimation de quota (quand disponible) ---------- */
export async function storageEstimate() {
  try {
    const est = (await (navigator.storage?.estimate?.() ?? Promise.resolve(undefined as any))) ?? null;

    return {
      quota: est?.quota ?? null, // bytes
      usage: est?.usage ?? null, // bytes
      usageDetails: est?.usageDetails ?? null,
    };
  } catch {
    return { quota: null, usage: null, usageDetails: null };
  }
}

function shouldExportLocalStorageDcKey(key: string, value: string | null): boolean {
  // Les tokens/session Supabase-NAS ne font JAMAIS partie d'une sauvegarde.
  if (!key || LS_EXCLUDE.has(key) || isSensitiveAuthStorageKey(key)) return false;
  // Rebuildable History V4 projection; never copy it across devices or fill localStorage with it.
  if (key.startsWith("dc-x01-canonical-index-v2:")) return false;

  // WAVE 5 : une clé moderne déclarée dans le registre est gouvernée par son
  // contrat explicite. Un nom contenant "history" ne doit plus exclure par
  // accident `pingpong_history`, qui est une vraie donnée utilisateur.
  const registered = persistentLocalStorageRule(key);
  if (registered) {
    // Une donnée explicitement portable ne doit plus disparaître silencieusement
    // à cause d'un plafond hérité de Darts Counter. Si localStorage a accepté la
    // valeur, le snapshot portable doit l'embarquer intégralement.
    return registered.portable === true;
  }

  // Compat legacy dc_* : conserver l'ancien filtre jusqu'à migration complète.
  if (!isAppUserCreatedLocalStorageKey(key)) return false;
  const lower = key.toLowerCase();
  if (
    lower.includes("history") ||
    lower.includes("stats") ||
    lower.includes("matchcache") ||
    lower.includes("historycache")
  ) return false;
  if (typeof value === "string" && value.length > maxLocalStorageExportLenForKey(key)) return false;
  return true;
}

function exportLocalStorageDc(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const out: Record<string, string> = {};
  try {
    const ls = window.localStorage;
    Object.assign(out, exportGameSlotBackup());
    for (let i = 0; i < ls.length; i++) {
      const k = ls.key(i) || "";
      if (!k) continue;
      const v = ls.getItem(k);
      if (!shouldExportLocalStorageDcKey(k, v)) continue;
      if (v != null) out[k] = v;
    }
  } catch {}
  return out;
}

/** WAVE 5 — surface portable commune pour les moteurs de backup secondaires. */
export function exportPortableLocalStorageData(): Record<string, string> {
  return exportLocalStorageDc();
}

export function importPortableLocalStorageData(map: Record<string, string> | null | undefined): void {
  if (!map || typeof map !== "object") return;
  importLocalStorageDc(map);
}

// WAVE 5 : aucune préférence RUNNING portable ne doit être oubliée parce
// qu'une nouvelle clé a été ajoutée dans un écran. Le registre est l'autorité.
const RUNNING_BACKUP_LOCAL_KEYS = portableLocalStorageKeysForDomain("running");

export type RunningBackupSnapshot = {
  _v: 2;
  exportedAt: string;
  activities: any[];
  routes: any[];
  drafts: any[];
  offlineRoutePacks: any[];
  preferences: Record<string, string>;
};

async function exportRunningBackupSnapshot(): Promise<RunningBackupSnapshot> {
  const preferences: Record<string, string> = {};
  if (typeof window !== "undefined") {
    for (const key of RUNNING_BACKUP_LOCAL_KEYS) {
      try {
        const value = window.localStorage.getItem(key);
        if (value != null) preferences[key] = value;
      } catch {}
    }
  }

  const [activities, drafts, offlineRoutePacks] = await Promise.all([
    listActivities().catch(() => []),
    listRunningSessionDrafts().catch(() => []),
    listOutdoorOfflineRoutePacks().catch(() => []),
  ]);

  let routes: any[] = [];
  try { routes = loadRunningRoutes(); } catch {}

  return {
    _v: 2,
    exportedAt: new Date().toISOString(),
    activities,
    routes,
    drafts,
    offlineRoutePacks,
    preferences,
  };
}

async function importRunningBackupSnapshot(snapshot: any, report: (progress: number, message: string) => void): Promise<void> {
  if (!snapshot || typeof snapshot !== "object") return;

  const activities = Array.isArray(snapshot.activities) ? snapshot.activities : [];
  const drafts = Array.isArray(snapshot.drafts) ? snapshot.drafts : [];
  const routes = Array.isArray(snapshot.routes) ? snapshot.routes : [];
  const offlineRoutePacks = Array.isArray(snapshot.offlineRoutePacks) ? snapshot.offlineRoutePacks : [];
  const preferences = snapshot.preferences && typeof snapshot.preferences === "object" ? snapshot.preferences : {};

  report(80, `Restauration des sorties : 0/${activities.length}`);
  for (let i = 0; i < activities.length; i += 1) {
    try { await saveActivity(activities[i] as any); } catch (error) {
      console.warn("[storage] restore running activity failed", activities[i]?.id, error);
    }
    if ((i + 1) % 8 === 0 || i + 1 === activities.length) {
      report(80 + Math.round(((i + 1) / Math.max(1, activities.length)) * 8), `Restauration des sorties : ${i + 1}/${activities.length}`);
    }
  }

  if (routes.length) {
    try { saveRunningRoutes(routes as any); } catch (error) {
      console.warn("[storage] restore running routes failed", error);
    }
  }

  for (const draft of drafts) {
    try { await saveRunningSessionDraft(draft as any); } catch (error) {
      console.warn("[storage] restore running draft failed", draft?.sessionId, error);
    }
  }

  for (const pack of offlineRoutePacks) {
    try {
      if (!pack?.route || !pack?.sport) continue;
      await prepareOutdoorOfflineRoutePack(pack.route, pack.sport, pack.extras || {}, pack.longDistancePrefs || {});
    } catch (error) {
      console.warn("[storage] restore outdoor offline pack failed", pack?.routeId, error);
    }
  }

  if (typeof window !== "undefined") {
    for (const key of RUNNING_BACKUP_LOCAL_KEYS) {
      if (!(key in preferences)) continue;
      try {
        const nextValue = String(preferences[key] ?? "");
        if (window.localStorage.getItem(key) !== nextValue) window.localStorage.setItem(key, nextValue);
      } catch {}
    }
    // Le propriétaire du service GPS natif est volontairement exclu :
    // restaurer cet identifiant sur un autre appareil lierait la session à un
    // service Android qui n'existe pas sur ce téléphone.
    try { window.localStorage.removeItem("mss-running-native-tracking-owner-v1"); } catch {}
    try { window.dispatchEvent(new Event("mss-running-backup-restored")); } catch {}
    try { window.dispatchEvent(new Event("storage")); } catch {}
  }

  report(96, "Sorties, parcours, photos et réglages RUNNING restaurés.");
}

export type RegisteredAppDataSnapshotV1 = {
  _v: 1;
  exportedAt: string;
  localStorage: Record<string, string>;
  running: RunningBackupSnapshot;
};

/**
 * WAVE 5 — bloc portable commun aux moteurs de sauvegarde secondaires
 * (Sync Center / ancien CloudBackup). Il réutilise exactement le même contrat
 * localStorage que le snapshot principal et le snapshot RUNNING complet.
 */
export async function exportRegisteredAppDataSnapshot(): Promise<RegisteredAppDataSnapshotV1> {
  return {
    _v: 1,
    exportedAt: new Date().toISOString(),
    localStorage: exportPortableLocalStorageData(),
    running: await exportRunningBackupSnapshot(),
  };
}

export async function importRegisteredAppDataSnapshot(
  snapshot: any,
  report: (progress: number, message: string) => void = () => {},
): Promise<void> {
  if (!snapshot || typeof snapshot !== "object") return;
  if (snapshot.localStorage && typeof snapshot.localStorage === "object") {
    importPortableLocalStorageData(snapshot.localStorage as Record<string, string>);
  }
  const running = snapshot.running || snapshot.outdoorActivities;
  if (running && typeof running === "object") {
    await importRunningBackupSnapshot(running, report);
  }
}

/** FINISH DO : la restauration de ces deux clés est idempotente.
 * Les sauvegardes transportent un état JSON complet, pas des deltas à sommer.
 * On refuse les objets malformés pour ne pas effacer une progression saine.
 */
function validPortableFinishDoState(key: string, value: string): boolean {
  const precision = key.startsWith("mss.training.finish-do.precision.v1:");
  const cycles = key.startsWith("mss.training.finish-do.cycles.v1:");
  if (!precision && !cycles) return true;
  try {
    const parsed = JSON.parse(value);
    if (!parsed || parsed.version !== 1 || typeof parsed !== "object") return false;
    if (precision) {
      return typeof parsed.aims === "object" && parsed.aims !== null &&
        Number.isSafeInteger(parsed.darts) && parsed.darts >= 0 &&
        Number.isSafeInteger(parsed.sessions) && parsed.sessions >= 0;
    }
    return parsed.active && typeof parsed.active === "object" &&
      typeof parsed.active.focus === "string" &&
      Array.isArray(parsed.completed);
  } catch { return false; }
}

function importLocalStorageDc(map: Record<string, string>) {
  if (typeof window === "undefined") return;
  if (!map || typeof map !== "object") return;

  // Make space before writing portable preferences; never clear storage.
  compactGameSlotsForCurrentAccount();
  let restoredDartSets = false;
  let restoredBots = false;
  let restoredTeams = false;
  let restoredFinishDo = false;
  let restoredTraining = false;

  for (const [k, v] of Object.entries(map)) {
    if (HISTORY_INCIDENT_LOCAL_ONLY && k === "dc-history-deleted-ids-v1") continue;
    if (isGameSlotBackupKey(k)) { if(typeof v === "string") restoreGameSlotBackup(k,v); continue; }
    if (!shouldExportLocalStorageDcKey(k, typeof v === "string" ? v : String(v ?? ""))) continue;
    try {
      const nextValue = String(v ?? "");
      if (!validPortableFinishDoState(k, nextValue)) continue;
      if (["dc_training_stats_v1", "dc_training_stats_v2", "dc_training_sessions_v3", "dc_training_group_sessions_v4"].includes(k)) {
        const parsed = JSON.parse(nextValue);
        const isSessions = k === "dc_training_sessions_v3" || k === "dc_training_group_sessions_v4";
        if (isSessions ? !Array.isArray(parsed) || parsed.some((row: any) => !row || typeof row.id !== "string" || !row.id || typeof row.modeId !== "string" || !row.modeId)
          : !parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          console.warn("[storage] Invalid TRAINING backup key", k);
          continue;
        }
      }
      const previousValue = window.localStorage.getItem(k);
      if (LS_DARTSETS_KEYS.includes(k as any)) {
        const incoming = unpackJsonFromStorage<any>(nextValue, null);
        const existing = unpackJsonFromStorage<any>(previousValue, null);
        const count = (value: any) => Array.isArray(value) ? value.length : value && typeof value === "object" ? Object.keys(value).length : 0;
        if (!count(incoming) && count(existing)) continue;
      }
      if (previousValue !== nextValue) window.localStorage.setItem(k, nextValue);
      if (previousValue !== nextValue && ["dc_training_stats_v1", "dc_training_stats_v2", "dc_training_sessions_v3", "dc_training_group_sessions_v4"].includes(k)) {
        restoredTraining = true;
        if (k === "dc_training_sessions_v3") isolateTrainingArchiveAfterRestore("individual");
        if (k === "dc_training_group_sessions_v4") isolateTrainingArchiveAfterRestore("group");
      }
      if (LS_DARTSETS_KEYS.includes(k as any) || LS_ACTIVE_DARTSET_KEYS.includes(k as any)) restoredDartSets = restoredDartSets || previousValue !== nextValue;
      if ((k === "dc_bots_v1" || k === "dc_bots_avatars_v1") && previousValue !== nextValue) restoredBots = true;
      if (k === "dc-teams-v1" && previousValue !== nextValue) restoredTeams = true;
      if ((k.startsWith("mss.training.finish-do.precision.v1:") || k.startsWith("mss.training.finish-do.cycles.v1:")) && previousValue !== nextValue) restoredFinishDo = true;
      if (k === "babyfoot_league_store_v1") {
        try { window.dispatchEvent(new Event("babyfoot-leagues-updated")); } catch {}
        try { window.dispatchEvent(new Event("dc:babyfoot-leagues-updated")); } catch {}
      }
    } catch (error) {
      if (isLocalStorageQuotaError(error)) console.warn("[storage] Préférence non restaurée : quota local atteint", k);
    }
  }

  try {
    if (restoredDartSets) window.dispatchEvent(new Event("dc-dartsets-updated"));
  } catch {}
  try {
    if (restoredBots) window.dispatchEvent(new Event("dc:bots-changed"));
  } catch {}
  try {
    if (restoredTraining) {
      for (const event of ["dc-training-stats-updated", "dc-training-history-updated", "dc-training-group-history-updated"]) window.dispatchEvent(new Event(event));
    }
  } catch {}
  try {
    if (restoredFinishDo) {
      window.dispatchEvent(new Event("mss-finish-do-progress"));
      window.dispatchEvent(new Event("mss-finish-do-cycle"));
    }
  } catch {}
  try {
    if (restoredTeams) {
      window.dispatchEvent(new Event("dc-teams-updated"));
      window.dispatchEvent(new Event("dc:teams-changed"));
    }
  } catch {}
}

// Utile en mode "replace" : évite de garder des dc_* / dc-* obsolètes
function clearLocalStorageDc(): void {
  if (typeof window === "undefined") return;
  try {
    const toDelete: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i) || "";
      if (!k) continue;
      if (!shouldExportLocalStorageDcKey(k, window.localStorage.getItem(k))) continue;
      toDelete.push(k);
    }
    for (const k of toDelete) {
      try {
        window.localStorage.removeItem(k);
      } catch {}
    }
  } catch {}
}

function findStoreDumpKey(idbDump: Record<string, any>): string | null {
  const scoped = scopedStorageKey(STORE_KEY);
  if (Object.prototype.hasOwnProperty.call(idbDump, scoped)) return scoped;
  if (Object.prototype.hasOwnProperty.call(idbDump, STORE_KEY)) return STORE_KEY;
  const keys = Object.keys(idbDump || {});
  return keys.find((k) => k === STORE_KEY || /(^|[:/])store(?::[^:/]+)?$/.test(String(k))) || null;
}

function injectCollectionsIntoSnapshotStore(idbDump: Record<string, any>): Record<string, any> {
  try {
    const nextIdb = { ...(idbDump || {}) };
    const storeKey = findStoreDumpKey(nextIdb) || scopedStorageKey(STORE_KEY);
    const baseStore = isRecord(nextIdb[storeKey]) ? { ...(nextIdb[storeKey] as any) } : {};

    const dartSets = getAllDartSets();
    if (dartSets.length || hasExplicitlyEmptyDartSets() || !Array.isArray(baseStore.dartSets)) baseStore.dartSets = dartSets;

    const bots = loadStoredBots();
    if (Array.isArray(bots)) baseStore.bots = bots;

    // ✅ NAS BACKUP TEAMS: Profiles > Teams écrit dans localStorage (dc-teams-v1),
    // pas toujours dans le store principal. On l'injecte explicitement pour que
    // le backup NAS soit restaurable même si la clé localStorage est trop lourde.
    const teams = accountOwnedTeams(loadStoredTeams());
    if (Array.isArray(teams)) baseStore.teams = teams;

    nextIdb[storeKey] = sanitizeStoreForPersistence(baseStore as any);
    return nextIdb;
  } catch (err) {
    console.warn("[storage] injectCollectionsIntoSnapshotStore failed", err);
    return idbDump;
  }
}

/* ============================================================
   ✅ NORMALISATION AVATARS (COMPAT)
============================================================ */
function normalizeStoreAvatarsCompatSync<T extends any>(store: T): { store: T; changed: boolean } {
  try {
    const profiles = (store as any)?.profiles;
    if (!Array.isArray(profiles) || profiles.length === 0) {
      return { store, changed: false };
    }

    let changed = false;

    const nextProfiles = profiles.map((p: any) => {
      if (!p || typeof p !== "object") return p;

      const avatarUrl = typeof p.avatarUrl === "string" ? p.avatarUrl.trim() : "";
      const avatarPath = typeof p.avatarPath === "string" ? p.avatarPath.trim() : "";
      const rawAvatarDataUrl = typeof p.avatarDataUrl === "string" ? p.avatarDataUrl.trim() : "";
      const avatarDataUrl = typeof p.avatarDataUrl === "string" && p.avatarDataUrl.startsWith("data:image/svg+xml") && p.avatarGeneratedFallback ? null : sanitizeAvatarFieldSync(p.avatarDataUrl);
      const rawAvatarDataIsUsableUrl = /^(?:https?:|blob:)/i.test(rawAvatarDataUrl);

      // ✅ legacy champs rencontrés dans d'anciennes versions
      const legacyAvatar =
        sanitizeAvatarFieldSync(p.avatar) ||
        sanitizeAvatarFieldSync(p.photoDataUrl) ||
        (typeof p.photoUrl === "string" ? String(p.photoUrl).trim() : "");

      if (!avatarDataUrl) {
        if (typeof p?.avatarDataUrl === "string" && p.avatarDataUrl.length > MAX_AVATAR_DATA_URL_CHARS) {
          changed = true;
          return { ...p, avatarDataUrl: undefined, avatarGeneratedFallback: false };
        }
        if (rawAvatarDataIsUsableUrl) {
          return p;
        }
        if (avatarUrl) {
          changed = true;
          return { ...p, avatarDataUrl: avatarUrl };
        }

        if (
          legacyAvatar &&
          (legacyAvatar.startsWith("http://") ||
            legacyAvatar.startsWith("https://") ||
            legacyAvatar.startsWith("data:") ||
            legacyAvatar.startsWith("blob:"))
        ) {
          changed = true;
          return { ...p, avatarDataUrl: legacyAvatar };
        }

        if (
          avatarPath &&
          (avatarPath.startsWith("http://") ||
            avatarPath.startsWith("https://") ||
            avatarPath.startsWith("data:") ||
            avatarPath.startsWith("blob:"))
        ) {
          changed = true;
          return { ...p, avatarDataUrl: avatarPath };
        }

        // Aucun média utilisable : médaillon local déterministe au lieu d'une image cassée.
        changed = true;
        return {
          ...p,
          avatarDataUrl: undefined,
          avatarGeneratedFallback: false,
        };
      }

      return p;
    });

    if (!changed) return { store, changed: false };

    return {
      store: { ...(store as any), profiles: nextProfiles } as T,
      changed: true,
    };
  } catch {
    return { store, changed: false };
  }
}

/* ============================================================
   ✅ NORMALISATION AVATAR (PERF)
============================================================ */
function isHugeImageDataUrl(s: any, minLen = 200_000): s is string {
  return typeof s === "string" && s.startsWith("data:image/") && s.length > minLen;
}


function sanitizeAvatarFieldSync(v: any): string {
  try {
    return sanitizeAvatarDataUrl(v, MAX_AVATAR_DATA_URL_CHARS) || "";
  } catch {
    return "";
  }
}

async function downscaleImageDataUrl(dataUrl: string, maxSize = 256, quality = 0.82): Promise<string> {
  if (typeof document === "undefined") return dataUrl;

  return new Promise<string>((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width || 1;
          const h = img.naturalHeight || img.height || 1;

          const scale = Math.min(1, maxSize / Math.max(w, h));
          const tw = Math.max(1, Math.round(w * scale));
          const th = Math.max(1, Math.round(h * scale));

          const canvas = document.createElement("canvas");
          canvas.width = tw;
          canvas.height = th;

          const ctx = canvas.getContext("2d");
          if (!ctx) return resolve(dataUrl);

          ctx.drawImage(img, 0, 0, tw, th);

          const out = canvas.toDataURL("image/jpeg", quality);
          resolve(out || dataUrl);
        } catch {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    } catch {
      resolve(dataUrl);
    }
  });
}

async function normalizeStoreAvatarsPerf<T extends Store>(store: T): Promise<{ store: T; changed: boolean }> {
  try {
    const profiles: any[] = Array.isArray((store as any)?.profiles) ? (store as any).profiles : [];
    if (profiles.length === 0) return { store, changed: false };

    let changed = false;

    const nextProfiles = await Promise.all(
      profiles.map(async (p) => {
        if (!p) return p;

        const hasAvatarUrl = typeof p.avatarUrl === "string" && p.avatarUrl.trim().length > 0;
        if (hasAvatarUrl) return p;

        const raw = sanitizeAvatarFieldSync(p.avatarDataUrl) || p.avatarDataUrl;

        if (typeof raw === "string" && raw.startsWith("data:image/") && raw.length > MAX_AVATAR_DATA_URL_CHARS) {
          changed = true;
          return { ...p, avatarDataUrl: undefined };
        }

        if (isHugeImageDataUrl(raw)) {
          const slim = await downscaleImageDataUrl(raw, 256, 0.82);
          if (typeof slim === "string" && slim !== raw) {
            changed = true;
            return { ...p, avatarDataUrl: slim };
          }
        }

        return p;
      })
    );

    if (!changed) return { store, changed: false };

    return {
      store: { ...(store as any), profiles: nextProfiles } as T,
      changed: true,
    };
  } catch {
    return { store, changed: false };
  }
}

async function normalizeStoreAll<T extends Store>(store: T): Promise<{ store: T; changed: boolean }> {
  const compat = normalizeStoreAvatarsCompatSync(store);
  const perf = await normalizeStoreAvatarsPerf(compat.store);
  return { store: perf.store, changed: compat.changed || perf.changed };
}

function attachAuthoritativeDartSetsToStore<T extends any>(store: T): T {
  try {
    const dartSets = getAllDartSets();
    const bots = getCustomBotsForPersistence();
    const next: any = { ...(store as any) };
    if (dartSets.length || hasExplicitlyEmptyDartSets()) next.dartSets = dartSets;
    if (bots.length || hasExplicitlyEmptyBots()) next.bots = bots;
    return next as T;
  } catch {}
  return store;
}

/* ---------- API publique principale ---------- */

export async function loadStore<T extends Store>(): Promise<T | null> {
  const scopeKey = getActiveStoreScopeKey();
  const now = Date.now();
  const cached = loadStoreBurstCacheByScope.get(scopeKey);
  if (cached && now - cached.at <= LOAD_STORE_BURST_CACHE_TTL_MS) {
    recordFreezeWatchEvent("storage.loadStore.cache-hit", {
      scope: scopeKey,
      ageMs: now - cached.at,
    });
    return cloneLoadedStoreTopLevel(cached.value as T | null);
  }

  const existing = loadStoreInFlightByScope.get(scopeKey);
  if (existing) {
    recordFreezeWatchEvent("storage.loadStore.coalesced", { scope: scopeKey });
    const value = await existing;
    return cloneLoadedStoreTopLevel(value as T | null);
  }

  const runId = ++loadStoreRunSeq;
  const promise = loadStoreInternal<Store>(scopeKey, runId);
  loadStoreInFlightByScope.set(scopeKey, promise);
  try {
    const value = await promise;
    loadStoreBurstCacheByScope.set(scopeKey, { at: Date.now(), value });
    return cloneLoadedStoreTopLevel(value as T | null);
  } finally {
    if (loadStoreInFlightByScope.get(scopeKey) === promise) {
      loadStoreInFlightByScope.delete(scopeKey);
    }
  }
}

async function loadStoreInternal<T extends Store>(scopeKey: string, runId: number): Promise<T | null> {
  const __freezeOp = beginFreezeOperation("storage.loadStore", { scope: scopeKey, runId });
  const heapAtStartMB = loadStoreHeapUsedMB();
  try {
    await runLoadStoreStage("migrateLegacy", () => migrateLegacyStoreIfNeeded(), { scope: scopeKey, runId });
    let raw = (await runLoadStoreStage(
      "idbGet",
      () => idbGet<ArrayBuffer | Uint8Array | string>(scopeKey),
      { scope: scopeKey, runId },
    )) ?? null;

    const exactScopeRead = raw != null;

    // Si la clé attendue n'existe pas, on autorise le scan de secours. Ce scan
    // est volontairement absent du chemin normal : il peut décoder plusieurs
    // anciennes copies du store et devenir très coûteux sur un compte ancien.
    if (raw == null) {
      const best = await runLoadStoreStage(
        "fallbackStoreScan",
        () => findBestPersistedStoreAcrossKeys(),
        { scope: scopeKey, runId, reason: "missing-current-store" },
      );
      if (best?.store && best.profiles.length > 0) {
        const targetKey = scopeKey;
        const repaired = guardStoreShape(best.store);
        const repairedJson = await runLoadStoreStage(
          "fallbackRepairStringify",
          () => safeJsonStringify(repaired),
          { scope: scopeKey, runId, profiles: best.profiles.length },
        );
        try {
          const repairedPayload = await runLoadStoreStage(
            "fallbackRepairPersist",
            () => persistPayloadForKey(targetKey, repairedJson),
            { scope: scopeKey, runId, jsonChars: repairedJson.length },
          );
          await runLoadStoreStage("fallbackRepairWrite", () => idbSet(targetKey, repairedPayload), {
            scope: scopeKey,
            runId,
            payloadBytes: loadStorePayloadBytes(repairedPayload),
          });
          try { await idbSet(STORE_KEY, await persistPayloadForKey(STORE_KEY, repairedJson)); } catch {}
          lastSavedStoreJsonByScope.set(targetKey, repairedJson);
          lastSavedStoreJsonByScope.set(STORE_KEY, repairedJson);
          writeProfilesSafetyCache(repaired);
          console.warn("[storage] store profils récupéré depuis une autre clé", { from: best.key, to: targetKey, profiles: best.profiles.length });
        } catch {}
        raw = await idbGet<ArrayBuffer | Uint8Array | string>(targetKey) ?? await idbGet<ArrayBuffer | Uint8Array | string>(STORE_KEY) ?? null;
      }
    }

    if (raw != null) {
      const rawBytes = loadStorePayloadBytes(raw);
      const json = await runLoadStoreStage(
        "decode",
        () => decompressGzip(raw as any),
        { scope: scopeKey, runId, rawBytes, rawKind: typeof raw === "string" ? "string" : "binary" },
      );
      let parsed = await runLoadStoreStage<T | null>(
        "jsonParse",
        () => safeJsonParse<T | null>(json, null),
        { scope: scopeKey, runId, rawBytes, jsonChars: json.length },
      );

      if (!parsed) return null;

      // Recover ONLY from the exact selected IDB key, before alias/profile scans.
      // Never use a fallback from another account to recreate private collections.
      if (exactScopeRead && scopeKey === getActiveStoreScopeKey()) {
        // Scan known copies before publishing the first (possibly partial) library.
        try { await recoverDartSetsAcrossAccountStores(scopeKey, parsed); } catch (e) { console.warn("[storage] dartsets boot recovery", e); }
        try { recoverBotsFromPersistedStore((parsed as any).bots); } catch (e) { console.warn("[storage] bots boot recovery", e); }
      }

      // MIGRATION ONE-WAY V15 : les anciens scopes usr_*/profil local sont lus
      // uniquement pour réparer le scope Supabase canonique. Une fois la fusion
      // réussie, ils ne participent plus au boot normal et ne peuvent donc plus
      // remettre Perrin/Ninja/avatar/stats en alternance à chaque rechargement.
      try {
        const canonicalUid = runtimePrimaryAuthUserId() || stableSupabaseUserIdFromAuthLS() || getStorageUser();
        const canonicalScopeKey = canonicalUid ? `${STORE_KEY}:${canonicalUid}` : STORE_KEY;
        const migrationKey = canonicalUid ? `${ACCOUNT_SCOPE_MIGRATION_PREFIX}${canonicalUid}` : "";
        const profilesNow = validProfileList(parsed?.profiles);
        const activeNow = String((parsed as any)?.activeProfileId || "").trim();
        const activeMissing = !!activeNow && !profilesNow.some((p) => String(p?.id || "") === activeNow);
        const forceRepair = profilesNow.length === 0 || activeMissing;
        const alreadyMigrated = !!migrationKey && (() => { try { return localStorage.getItem(migrationKey) === "1"; } catch { return false; } })();

        if (scopeKey === canonicalScopeKey && (!alreadyMigrated || forceRepair)) {
          const alternate = await runLoadStoreStage(
            "accountAliasRecoveryScan",
            () => findBestPersistedStoreAcrossKeys({ excludeKey: scopeKey }),
            { scope: scopeKey, runId },
          );
          if (alternate?.store && shouldRecoverStoreFromAlias(parsed, alternate.store)) {
            const recovered = mergeRecoveredStoreFromAlias(parsed, alternate.store);
            const recoveredJson = safeJsonStringify(recovered);
            const recoveredPayload = await persistPayloadForKey(scopeKey, recoveredJson);
            await idbSet(scopeKey, recoveredPayload);
            lastSavedStoreJsonByScope.set(scopeKey, recoveredJson);
            writeProfilesSafetyCache(recovered);
            parsed = recovered as T;
            if (migrationKey) { try { localStorage.setItem(migrationKey, "1"); } catch {} }
            console.warn("[storage] scope compte migré une fois depuis un alias", { from: alternate.key, to: scopeKey, profiles: validProfileList(recovered?.profiles).length, activeProfileId: recovered?.activeProfileId || null });
          }
        }
      } catch (error) {
        console.warn("[storage] account alias recovery skipped", error);
      }

      // Recover the collection even if profile migration was skipped or the exact
      // scope existed but held an empty DartSets array.
      try {
        if (!exactScopeRead && scopeKey === getActiveStoreScopeKey() && !getAllDartSets().length && !hasExplicitlyEmptyDartSets()) {
          const trusted = exactScopeRead || (scopeKey !== STORE_KEY && storeBelongsToCurrentAliasFamily(parsed, currentAccountStoreAliases()));
          await recoverDartSetsAcrossAccountStores(scopeKey, trusted ? parsed : null);
        }
      } catch (e) { console.warn("[storage] dartsets alias recovery", e); }

      // MIGRATION PERF/MEMORY : les anciennes versions ont pu conserver history,
      // stats/caches ou snapshots directement dans le store principal. On les
      // retire immédiatement après le premier parse et on réécrit une version
      // compacte. Le prochain démarrage n'a donc plus à recréer ces centaines de
      // Mo temporaires. Les vraies parties restent dans dc-history-v1.
      const legacyHeavy = storeHasLegacyHeavyTopLevel(parsed);
      if (legacyHeavy || json.length >= LOAD_STORE_COMPACT_THRESHOLD_CHARS) {
        const beforeChars = json.length;
        const removedKeys = stripLegacyHeavyTopLevelInPlace(parsed as any);
        let compacted = await runLoadStoreStage(
          "legacyCompaction",
          () => sanitizeStoreForPersistence(guardStoreShape(parsed as T)),
          { scope: scopeKey, runId, beforeChars, removedKeys: removedKeys.slice(0, 24) },
        );
        let compactJson = await runLoadStoreStage(
          "legacyCompactionStringify",
          () => safeJsonStringify(compacted),
          { scope: scopeKey, runId, beforeChars, removedCount: removedKeys.length },
        );

        // Même politique que saveStore : une vieille clé peut encore contenir
        // store.matches/resumes/etc. Si elle reste trop grosse, on applique le
        // compactage mobile afin que la migration soit réellement définitive.
        if (compactJson.length > STORE_SOFT_TARGET_BYTES) {
          compacted = compactStoreForMobile(compacted as T, "soft");
          compactJson = safeJsonStringify(compacted);
        }
        if (compactJson.length > STORE_HARD_TARGET_BYTES) {
          compacted = compactStoreForMobile(compacted as T, "hard");
          compactJson = safeJsonStringify(compacted);
        }
        parsed = compacted as T;

        const materiallySmaller = compactJson.length <= beforeChars * 0.92;
        if (legacyHeavy || materiallySmaller) {
          try {
            const compactPayload = await runLoadStoreStage(
              "legacyCompactionPersist",
              () => persistPayloadForKey(scopeKey, compactJson),
              { scope: scopeKey, runId, beforeChars, afterChars: compactJson.length },
            );
            await runLoadStoreStage("legacyCompactionWrite", () => idbSet(scopeKey, compactPayload), {
              scope: scopeKey,
              runId,
              beforeChars,
              afterChars: compactJson.length,
              payloadBytes: loadStorePayloadBytes(compactPayload),
            });
            lastSavedStoreJsonByScope.set(scopeKey, compactJson);
            recordFreezeWatchEvent("storage.loadStore.legacy-store-compacted", {
              scope: scopeKey,
              runId,
              beforeMB: Math.round((beforeChars / 1048576) * 100) / 100,
              afterMB: Math.round((compactJson.length / 1048576) * 100) / 100,
              removedKeys: removedKeys.slice(0, 24),
            });
          } catch (compactError) {
            console.warn("[storage] legacy store compaction persist skipped", compactError);
          }
        }
      }

      // ANDROID PROFILS : le scan de toutes les copies du store n'est plus fait
      // à CHAQUE loadStore. Il n'est autorisé que si l'état courant est suspect
      // (0/1 profil, profil actif absent, ou cache de sécurité plus riche).
      try {
        const currentProfiles = validProfileList((parsed as any)?.profiles);
        if (shouldScanForRicherPersistedStore(parsed)) {
          const best = await runLoadStoreStage(
            "richerProfileScan",
            () => findBestPersistedStoreAcrossKeys(),
            { scope: scopeKey, runId, currentProfiles: currentProfiles.length },
          );
          if (best?.store && best.profiles.length > currentProfiles.length) {
            const targetKey = scopeKey;
            const repaired = guardStoreShape({
              ...(best.store || {}),
              activeProfileId: (parsed as any)?.activeProfileId || best.store?.activeProfileId || best.profiles[0]?.id || null,
              profiles: mergeCanonicalProfileLists(best.profiles, currentProfiles),
            } as any);
            const repairedJson = safeJsonStringify(repaired);
            await idbSet(targetKey, await persistPayloadForKey(targetKey, repairedJson));
            try { await idbSet(STORE_KEY, await persistPayloadForKey(STORE_KEY, repairedJson)); } catch {}
            lastSavedStoreJsonByScope.set(targetKey, repairedJson);
            lastSavedStoreJsonByScope.set(STORE_KEY, repairedJson);
            writeProfilesSafetyCache(repaired);
            parsed = repaired as T;
            console.warn("[storage] store scopé enrichi depuis la source locale canonique", {
              from: best.key,
              to: targetKey,
              beforeProfiles: currentProfiles.length,
              afterProfiles: repaired.profiles.length,
            });
          }
        }
      } catch (repairError) {
        console.warn("[storage] richer scoped store recovery skipped", repairError);
      }

      const guarded = await runLoadStoreStage(
        "profileProtection",
        () => protectProfilesAgainstEmptyOverwrite(guardStoreShape(parsed), "loadStore:idb"),
        { scope: scopeKey, runId, profiles: validProfileList((parsed as any)?.profiles).length },
      );
      const norm = await runLoadStoreStage(
        "avatarNormalization",
        () => normalizeStoreAll(guarded),
        { scope: scopeKey, runId, profiles: validProfileList((guarded as any)?.profiles).length },
      );

      if (norm.changed) {
        try {
          const normJson = safeJsonStringify(norm.store);
          const payload = await persistPayloadForKey(scopeKey, normJson);
          await idbSet(scopeKey, payload);
          lastSavedStoreJsonByScope.set(scopeKey, normJson);

          try {
            emitCloudChange(scopedCloudChangeReason("idb:set:store"));
          } catch (e) {
            console.warn("emitCloudChange failed", e);
          }
        } catch {}
      }

      return await runLoadStoreStage(
        "finalize",
        () => guardStoreShape(attachAuthoritativeDartSetsToStore(norm.store)),
        { scope: scopeKey, runId },
      );
    }

    try { await recoverDartSetsAcrossAccountStores(scopeKey, null); } catch {}
    const legacy = localStorage.getItem(LEGACY_LS_KEY);
    if (legacy) {
      const parsed = await runLoadStoreStage<T | null>(
        "legacyLocalStorageParse",
        () => safeJsonParse<T | null>(legacy, null),
        { scope: scopeKey, runId, jsonChars: legacy.length },
      );
      if (!parsed) return null;

      const guarded = await protectProfilesAgainstEmptyOverwrite(guardStoreShape(parsed), "loadStore:idb");
      const norm = await normalizeStoreAll(guarded);

      await saveStore(norm.store);
      try {
        localStorage.removeItem(scopedLegacyStoreKey());
      } catch {}

      return guardStoreShape(attachAuthoritativeDartSetsToStore(norm.store));
    }

    return null;
  } catch (err) {
    console.warn("[storage] loadStore error:", err);
    return null;
  } finally {
    const heapAtEndMB = loadStoreHeapUsedMB();
    endFreezeOperation(__freezeOp, {
      runId,
      heapAtStartMB,
      heapAtEndMB,
      heapDeltaMB: heapAtStartMB != null && heapAtEndMB != null
        ? Math.round((heapAtEndMB - heapAtStartMB) * 10) / 10
        : null,
    });
  }
}

type SaveOpts = {
  skipAsyncNormalize?: boolean;
  /** Restore/snapshot imports already own media persistence; do not recapture 60+ images. */
  skipMediaCapture?: boolean;
  /** Applying a remote/backup state must not create a fresh local delta for every entity. */
  suppressIncremental?: boolean;
};

// HIST/BACKUP STABILITY V30 — toutes les écritures du store principal passent
// désormais par une file unique par scope. Plusieurs services peuvent appeler
// saveStore() en parallèle (UI, sync compte, restauration, NAS/R2). Sans cette
// sérialisation, une sauvegarde construite plus tôt pouvait terminer après une
// mutation plus récente et réécrire IndexedDB avec un état ancien.
const saveStoreQueueByScope = new Map<string, Promise<void>>();

async function saveStoreInternal<T extends Store>(store: T, opts: SaveOpts | undefined, journalScope: IncrementalJournalScope): Promise<void> {
  if (!isIncrementalJournalScopeCurrent(journalScope)) return;
  invalidateLoadStoreBurstCache(getActiveStoreScopeKey());
  let guardedInput = await protectProfilesAgainstEmptyOverwrite(guardStoreShape(store), "saveStore");
  if (!isIncrementalJournalScopeCurrent(journalScope)) return;
  // Last-line protection against an early empty React snapshot overwriting the
  // exact account's previous IDB copy. No reads of foreign scopes here.
  if (!getAllDartSets().length && !hasExplicitlyEmptyDartSets() && !(Array.isArray((guardedInput as any).dartSets) && (guardedInput as any).dartSets.length)) {
    const scope = getActiveStoreScopeKey();
    try {
      const previousJson = lastSavedStoreJsonByScope.get(scope);
      const previous = previousJson != null
        ? (/"dartSets"\s*:\s*\[\s*\{/.test(previousJson) ? safeJsonParse<any>(previousJson, null) : null)
        : await readStoreFromRawPayload(await idbGet<any>(scope));
      if (scope === getActiveStoreScopeKey() && Array.isArray(previous?.dartSets) && previous.dartSets.length) {
        guardedInput = { ...guardedInput, dartSets: previous.dartSets } as T;
      }
    } catch {}
  }
  if (!isIncrementalJournalScopeCurrent(journalScope)) return;
  const __freezeOp = beginFreezeOperation("storage.saveStore", {
    profiles: Array.isArray((guardedInput as any)?.profiles) ? (guardedInput as any).profiles.length : 0,
    scope: getActiveStoreScopeKey(),
  });

  // MEDIA FAILOVER: capture les pixels AVANT que le store principal soit allégé.
  // Ainsi avatars/photos de sets/logos restent dans un coffre IndexedDB dédié et
  // sont répliqués vers R2 sans dépendre du NAS.
  // Sauvegarde locale uniquement à chaque mutation du store. La réplication R2
  // est déclenchée par le pipeline cloud dédié, jamais par un simple rendu/navigation.
  if (!opts?.skipMediaCapture) {
    await captureStoreUserMedia({ profiles: (guardedInput as any).profiles }, { mirrorR2: false, mirrorAccount: false, profilesOnly: true });
    if (isIncrementalJournalScopeCurrent(journalScope)) scheduleStoreUserMediaCapture(guardedInput as any);
  }
  const startedAt = storageNowMs();

  try {
    if (!isIncrementalJournalScopeCurrent(journalScope)) return;
    const tCompat0 = storageNowMs();
    const compat = normalizeStoreAvatarsCompatSync(guardedInput);
    const tCompat1 = storageNowMs();

    // IMPORTANT:
    // We no longer re-run expensive async avatar downscaling on every global store save.
    // Avatar compression must happen at import/edit time, not during routine navigation saves.
    let persistedStore = guardStoreShape(sanitizeStoreForPersistence(attachAuthoritativeDartSetsToStore(compat.store as T)));
    const tSanitize1 = storageNowMs();

    let json = safeJsonStringify(persistedStore);
    let bytes = json.length;

    if (bytes > STORE_SOFT_TARGET_BYTES) {
      persistedStore = attachAuthoritativeDartSetsToStore(compactStoreForMobile(persistedStore, "soft"));
      json = safeJsonStringify(persistedStore);
      bytes = json.length;
    }

    if (bytes > STORE_HARD_TARGET_BYTES) {
      persistedStore = attachAuthoritativeDartSetsToStore(compactStoreForMobile(persistedStore, "hard"));
      json = safeJsonStringify(persistedStore);
      bytes = json.length;
    }

    persistedStore = attachAuthoritativeDartSetsToStore(guardStoreSizeForMobile(persistedStore));
    json = safeJsonStringify(persistedStore);
    bytes = json.length;
    const tCompact1 = storageNowMs();

    const storeScopeKey = scopedStorageKey(STORE_KEY);
    const prevJson = lastSavedStoreJsonByScope.get(storeScopeKey);
    if (prevJson === json) {
      const endedAt = storageNowMs();
      const totalMs = Math.round((endedAt - startedAt) * 10) / 10;
      const diagPayload = {
        totalMs,
        compatMs: Math.round((tCompat1 - tCompat0) * 10) / 10,
        sanitizeMs: Math.round((tSanitize1 - tCompat1) * 10) / 10,
        compactMs: Math.round((tCompact1 - tSanitize1) * 10) / 10,
        gzipMs: 0,
        jsonBytes: bytes,
        payloadBytes: 0,
        profiles: Array.isArray((persistedStore as any)?.profiles) ? (persistedStore as any).profiles.length : 0,
        bots: Array.isArray((persistedStore as any)?.bots) ? (persistedStore as any).bots.length : 0,
        dartSets: Array.isArray((persistedStore as any)?.dartSets) ? (persistedStore as any).dartSets.length : 0,
        skippedWrite: true,
        activeProfileId: (persistedStore as any)?.activeProfileId ?? null,
      };
      if (STORAGE_DIAG_ENABLED) storageDiag("saveStore-skipped", diagPayload);
      if (totalMs >= 50) runtimeDiag("storage:saveStore:skipped", diagPayload);
      return;
    }

    let payload = await persistPayloadForKey(storeScopeKey, json);
    const tGzip1 = storageNowMs();

    const est = await getQuotaEstimateCached();
    if (isIncrementalJournalScopeCurrent(journalScope) && est.quota != null && est.usage != null && typeof payload !== "string") {
      const projected = est.usage + (payload as Uint8Array).byteLength;
      if (projected > est.quota * 0.98) {
        storageDiag("quota-near-full", {
          usage: est.usage,
          quota: est.quota,
          projected,
          bytes,
        });
        const emergencyStore = attachAuthoritativeDartSetsToStore(compactStoreForMobile(persistedStore, "hard"));
        persistedStore = guardStoreShape(emergencyStore as T);
        json = safeJsonStringify(persistedStore);
        payload = await persistPayloadForKey(storeScopeKey, json);
        bytes = json.length;
      }
    }

    await idbSet(storeScopeKey, payload);
    lastSavedStoreJsonByScope.set(storeScopeKey, json);

    // Journal incrémental V2 : n'enregistre QUE les entités réellement modifiées.
    // L'ancien code remettait les 60+ profils dans le journal à chaque saveStore(),
    // ce qui transformait une modification d'avatar en faux « 60 changements ».
    if (!opts?.suppressIncremental) try {
      const previousPersisted: any = prevJson ? safeJsonParse<any>(prevJson, {}) : {};
      const previousProfiles = new Map<string, any>();
      for (const profile of Array.isArray(previousPersisted?.profiles) ? previousPersisted.profiles : []) {
        const id = String(profile?.id || "").trim();
        if (id) previousProfiles.set(id, profile);
      }
      const nextProfiles = Array.isArray((persistedStore as any)?.profiles) ? (persistedStore as any).profiles : [];
      const nextIds = new Set<string>();
      const changes: any[] = [];
      for (const profile of nextProfiles) {
        const id = String(profile?.id || "").trim();
        if (!id) continue;
        nextIds.add(id);
        const before = previousProfiles.get(id);
        if (!before || safeJsonStringify(before) !== safeJsonStringify(profile)) {
          changes.push({ entityType: "profile", entityId: id, payload: profile, updatedAt: Number((profile as any)?.updatedAt || (profile as any)?.avatarUpdatedAt || Date.now()) });
        }
      }
      for (const id of previousProfiles.keys()) {
        if (!nextIds.has(id)) changes.push({ entityType: "profile", entityId: id, op: "delete", updatedAt: Date.now() });
      }
      const prevActive = previousPersisted?.activeProfileId ?? null;
      const nextActive = (persistedStore as any)?.activeProfileId ?? null;
      if (prevActive !== nextActive) {
        changes.push({ entityType: "store_meta", entityId: "main", payload: { activeProfileId: nextActive }, updatedAt: Date.now() });
      }
      if (changes.length) void recordIncrementalChangesBatch(changes, journalScope).catch(() => undefined);
    } catch {}
    const endedAt = storageNowMs();
    const totalMs = Math.round((endedAt - startedAt) * 10) / 10;
    const payloadBytes = typeof payload === "string" ? payload.length : ((payload as Uint8Array)?.byteLength || 0);

    const diagPayload = {
      totalMs,
      compatMs: Math.round((tCompat1 - tCompat0) * 10) / 10,
      sanitizeMs: Math.round((tSanitize1 - tCompat1) * 10) / 10,
      compactMs: Math.round((tCompact1 - tSanitize1) * 10) / 10,
      gzipMs: Math.round((tGzip1 - tCompact1) * 10) / 10,
      jsonBytes: bytes,
      payloadBytes,
      profiles: Array.isArray((persistedStore as any)?.profiles) ? (persistedStore as any).profiles.length : 0,
      bots: Array.isArray((persistedStore as any)?.bots) ? (persistedStore as any).bots.length : 0,
      dartSets: Array.isArray((persistedStore as any)?.dartSets) ? (persistedStore as any).dartSets.length : 0,
      skipAsyncNormalize: opts?.skipAsyncNormalize === true,
      activeProfileId: (persistedStore as any)?.activeProfileId ?? null,
    };
    if (STORAGE_DIAG_ENABLED) {
      storageDiag(totalMs >= 120 ? "saveStore-slow" : "saveStore", diagPayload);
    }
    if (totalMs >= 50) {
      runtimeDiag(totalMs >= 120 ? "storage:saveStore:slow" : "storage:saveStore", diagPayload);
      recordBackupPerfEvent({
        operationId: `store:${Date.now()}`,
        operation: "store",
        phase: "saveStore",
        startedAt: Date.now() - totalMs,
        endedAt: Date.now(),
        durationMs: totalMs,
        ok: true,
        bytes: payloadBytes,
        count: Number(diagPayload.profiles || 0),
        detail: `${totalMs} ms`,
        meta: diagPayload,
      });
    }
  } catch (err) {
    console.error("[storage] saveStore error:", err);
    try {
      if (!isIncrementalJournalScopeCurrent(journalScope)) return;
      const minimalFallback = makeMinimalLegacyFallback(guardedInput);
      localStorage.setItem(scopedLegacyStoreKey(), safeJsonStringify(minimalFallback));
    } catch {
      console.warn("[storage] legacy fallback skipped");
    }
  } finally {
    endFreezeOperation(__freezeOp);
  }
}

export async function saveStore<T extends Store>(store: T, opts?: SaveOpts): Promise<void> {
  const journalScope = captureIncrementalJournalScope();
  const scopeKey = getActiveStoreScopeKey();
  const previous = saveStoreQueueByScope.get(scopeKey) || Promise.resolve();
  const queued = previous
    .catch(() => undefined)
    .then(() => saveStoreInternal(store, opts, journalScope));
  saveStoreQueueByScope.set(scopeKey, queued);
  try {
    await queued;
  } finally {
    if (saveStoreQueueByScope.get(scopeKey) === queued) {
      saveStoreQueueByScope.delete(scopeKey);
    }
  }
}

async function drainPendingStoreWrites(scopeKey = getActiveStoreScopeKey()): Promise<void> {
  const pending = saveStoreQueueByScope.get(scopeKey);
  if (!pending) return;
  try { await pending; } catch {}
}

export async function clearStore(): Promise<void> {
  const scopeKey = getActiveStoreScopeKey();
  await drainPendingStoreWrites(scopeKey);
  invalidateLoadStoreBurstCache(scopeKey);
  try {
    await idbDel(scopedStorageKey(STORE_KEY));
    lastSavedStoreJsonByScope.delete(scopedStorageKey(STORE_KEY));
  } catch {}
  try {
    localStorage.removeItem(scopedLegacyStoreKey());
  } catch {}
}

/* ---------- KV générique ---------- */
export async function getKV<T = unknown>(key: string): Promise<T | null> {
  try {
    const raw = await idbGet<ArrayBuffer | Uint8Array | string>(scopedStorageKey(key));
    if (raw == null) return null;
    const json = await decompressGzip(raw as any);
    return safeJsonParse<T | null>(json, null);
  } catch (err) {
    console.warn("[storage] getKV error:", key, err);
    return null;
  }
}

/** Enregistre une valeur JSON (gzip si dispo). */
export async function setKV(key: string, value: any): Promise<void> {
  try {
    const json = safeJsonStringify(value);
    const payload = await compressGzip(json);

    await idbSet(scopedStorageKey(key), payload);

    // ✅ signal cloud après écriture OK
    emitCloudChange(scopedCloudChangeReason(`idb:set:${key}`));
  } catch (err) {
    console.error("[storage] setKV error:", key, err);
  }
}

/** Supprime une clé. */
export async function delKV(key: string): Promise<void> {
  try {
    await idbDel(scopedStorageKey(key));

    // ✅ signal cloud après suppression OK
    emitCloudChange(scopedCloudChangeReason(`idb:del:${key}`));
  } catch (err) {
    console.warn("[storage] delKV error:", key, err);
  }
}

/* ---------- Helpers export IDB ---------- */
async function listKVKeys(): Promise<string[]> {
  const keys = await idbKeys();
  return keys.map((k) => String(k));
}

/* ============================================================
   Export / Import ALL (IDB + localStorage dc_* & dc-*)
   ✅ FIX : importAll supporte _v:2 (exportAll actuel) + restore history
============================================================ */
export async function exportAll(onProgress?: (progress: number, message: string) => void): Promise<any> {
  const report = (p: number, message: string) => { try { onProgress?.(p, message); } catch {} };
  const idbDump: Record<string, any> = {};

  report(2, "Lecture du stockage local…");
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const [keys, values] = await Promise.all([
      new Promise<IDBValidKey[]>((resolve, reject) => {
        const req = store.getAllKeys();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      }),
      new Promise<any[]>((resolve, reject) => {
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      }),
    ]);

    // Décompression par petits lots : l'ancien code faisait tout strictement en
    // série. Une entrée lourde suffisait à donner l'impression d'un gel complet.
    const chunkSize = 4;
    for (let base = 0; base < keys.length; base += chunkSize) {
      const end = Math.min(keys.length, base + chunkSize);
      await Promise.all(Array.from({ length: end - base }, async (_, offset) => {
        const i = base + offset;
        try {
          const rawKey = String(keys[i] || "");
          const raw = values[i];
          if (raw == null) return;
          if (/^(store|dc_stats_index_v2):[^:]+:/.test(rawKey)) return;
          const json = await Promise.race([
            decompressGzip(raw),
            new Promise<string>((_, reject) => setTimeout(() => reject(new Error(`timeout decode ${rawKey}`)), 12_000)),
          ]);
          const parsed = safeJsonParse(json, null);
          idbDump[rawKey] = rawKey === scopedStorageKey(STORE_KEY) && parsed && typeof parsed === "object"
            ? sanitizeStoreForPersistence(parsed as any)
            : parsed;
        } catch (error) {
          console.warn("[storage] exportAll entry skipped", String(keys[i] || ""), error);
        }
      }));
      report(4 + Math.round((end / Math.max(1, keys.length)) * 28), `Stockage local ${end}/${keys.length}…`);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  } catch (err) {
    console.warn("[storage] exportAll optimized read failed:", err);
  }

  report(34, "Consolidation des profils et réglages…");
  try {
    const canonicalStore = await Promise.race([
      loadCanonicalAccountStoreForSnapshot(),
      new Promise<any>((resolve) => setTimeout(() => resolve(null), 12_000)),
    ]);
    if (validProfileList(canonicalStore?.profiles).length > 0) {
      const safeCanonical = sanitizeStoreForPersistence(canonicalStore as any);
      idbDump[STORE_KEY] = safeCanonical;
      idbDump[scopedStorageKey(STORE_KEY)] = safeCanonical;
    }
  } catch (error) {
    console.warn("[storage] canonical store export fallback failed", error);
  }

  const lsDump = exportLocalStorageDc();
  const nextIdbDump = injectCollectionsIntoSnapshotStore(idbDump);
  delete nextIdbDump[TRAINING_ARCHIVE_BACKUP_KEY];
  const trainingArchive = await exportTrainingArchiveSnapshot(getStorageUser(), lsDump);
  if (trainingArchive) nextIdbDump[TRAINING_ARCHIVE_BACKUP_KEY] = trainingArchive;

  report(40, "Collecte des compétitions…");
  const tournaments = await Promise.race([
    exportLocalTournamentsSnapshot(),
    new Promise<any>((resolve) => setTimeout(() => resolve(null), 8_000)),
  ]).catch((err) => {
    console.warn("[storage] export tournaments snapshot failed", err);
    return null;
  }) || { _v: 1, exportedAt: new Date().toISOString(), tournaments: [], matchesByTournament: {}, counts: { tournaments: 0, matchesBuckets: 0, matches: 0 } };

  report(46, "Collecte Running / outdoor…");
  const running = await Promise.race([
    exportRunningBackupSnapshot(),
    new Promise<any>((resolve) => setTimeout(() => resolve(null), 8_000)),
  ]).catch((err) => {
    console.warn("[storage] export running snapshot failed", err);
    return null;
  }) || { _v: 2, exportedAt: new Date().toISOString(), activities: [], routes: [], drafts: [], offlineRoutePacks: [], preferences: {} };

  report(54, "Collecte de l'historique des parties…");
  const history = await exportHistoryDump().catch((error) => {
    console.warn("[storage] export history snapshot failed", error);
    return { _v: 1, rows: {} };
  });

  // WAVE 6: stats are a derived cache, never a portable authority. A new
  // History V4 snapshot must rebuild dc_stats_index_v2 after restore.
  if (Number((history as any)?.historySchemaVersion || 0) === 4) {
    for (const key of Object.keys(nextIdbDump)) {
      if (key === "dc_stats_index_v2" || key.startsWith("dc_stats_index_v2:")) delete nextIdbDump[key];
    }
  }

  report(72, "Snapshot local principal assemblé.");

  return {
    _v: 2,
    idb: nextIdbDump,
    localStorage: lsDump,
    history,
    tournaments,
    competitions: tournaments,
    teams: loadStoredTeams(),
    running,
    outdoorActivities: running,
    exportedAt: new Date().toISOString(),
  };
}

function storageKeyAlreadyCarriesAccountScope(key: string): boolean {
  const parts = String(key || "").split(":").slice(1).filter(Boolean);
  if (!parts.length) return false;
  const uuidLike = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const legacyUserLike = /^usr_[a-z0-9_-]{8,}$/i;
  return parts.some((part) => uuidLike.test(part) || legacyUserLike.test(part));
}

async function importIdbEntryRaw(rawKey: string, value: any): Promise<void> {
  const key = String(rawKey || "").trim();
  if (!key) return;

  const isStoreLikeKey = key === STORE_KEY || key.startsWith(`${STORE_KEY}:`) || /(^|[:/])store$/.test(key);
  const valueToPersist = isStoreLikeKey ? sanitizeStoreForPersistence(value as any) : value;
  const json = safeJsonStringify(valueToPersist);
  const payload = await persistPayloadForKey(key, json);

  const targets = new Set<string>();
  targets.add(key);

  const currentUid = getStorageUser();
  const currentScopedStoreKey = currentUid ? `${STORE_KEY}:${currentUid}` : STORE_KEY;
  // Un ancien `store:<uidLegacy>` doit rester consultable pour la migration,
  // mais ne doit jamais écraser le store canonique du compte actuellement connecté.
  if (isStoreLikeKey && (key === STORE_KEY || key === currentScopedStoreKey)) {
    targets.add(STORE_KEY);
  }

  // ✅ Compat snapshots legacy/non-namespacés:
  // si la clé importée n'est pas déjà scoped pour l'utilisateur courant,
  // on écrit AUSSI la version scoped afin que loadStore()/getKV("store")
  // relisent correctement le store après reconnexion.
  if (currentUid) {
    if (isStoreLikeKey) {
      // Ne jamais transformer `store:<uidA>` en `store:<uidA>:<uidB>`.
      // Le store non scopé est le seul qui doit être recopié vers le scope actif.
      if (key === STORE_KEY) targets.add(scopedStorageKey(STORE_KEY));
    } else {
      const alreadyScopedForCurrentUser = key.endsWith(`:${currentUid}`);
      const alreadyCarriesAnyAccountScope = storageKeyAlreadyCarriesAccountScope(key);
      // WAVE 0 DATA GUARD:
      // Une clé déjà scopée pour un ancien compte/profil ne doit JAMAIS être
      // rescopée avec l'utilisateur courant. C'est ce qui fabriquait des clés
      // récursives du type agenda:<uidA>:<uidB>:usr_<uidC>:<uidA> à chaque restore.
      // On conserve la clé legacy telle quelle pour la future migration contrôlée.
      if (!alreadyScopedForCurrentUser && !alreadyCarriesAnyAccountScope) {
        const scoped = scopedStorageKey(key);
        if (scoped !== key) targets.add(scoped);
      }
    }
  }

  for (const target of targets) {
    // Restauration différentielle : ne réécrit pas une clé IndexedDB déjà identique.
    // Sur un second appareil déjà presque à jour, cela évite compression + transaction
    // IDB pour tous les blocs inchangés sans modifier le format des sauvegardes.
    let unchanged = false;
    try {
      const currentRaw = await idbGet<any>(target);
      if (currentRaw != null) {
        const currentJson = await decompressGzip(currentRaw as any);
        unchanged = currentJson === json;
      }
    } catch {}
    if (!unchanged) await idbSet(target, payload);
  }
}



// ============================================================
// W5 LEGACY RESTORE GUARD
// Old snapshots may still contain dc_stats_index_v2. This cache is never
// restored and never used to fabricate History rows. We only inspect it during
// preflight so a stats-only backup fails clearly before mutating local data.
// ============================================================
function countLegacyStatsOnlyMatchesFromDump(dump: any): number {
  try {
    const idb = dump?.idb && typeof dump.idb === "object" ? dump.idb : {};
    const currentUid = getStorageUser();
    let bestMatches = 0;
    let bestScopedMatches = 0;
    for (const [rawKey, rawValue] of Object.entries(idb)) {
      const key = String(rawKey || "");
      if (!key.startsWith("dc_stats_index_v2")) continue;
      const idx: any = rawValue || {};
      const matches = Math.max(
        0,
        Number(idx?.totals?.matches || 0) || 0,
        ...(Object.values(idx?.byMode && typeof idx.byMode === "object" ? idx.byMode : {})
          .map((row: any) => Number(row?.matches || 0) || 0)),
      );
      bestMatches = Math.max(bestMatches, matches);
      if (currentUid && key.includes(currentUid)) bestScopedMatches = Math.max(bestScopedMatches, matches);
    }
    return bestScopedMatches || bestMatches;
  } catch {
    return 0;
  }
}

export async function importAll(
  dump: any,
  opts?: {
    historyReplace?: boolean;
    onProgress?: (progress: number, message: string) => void;
  },
): Promise<void> {
  dump = unwrapNasSnapshotPayload(dump);
  if (!dump) return;
  // Une restauration ne commence jamais pendant qu'une ancienne écriture du
  // store attend encore dans la file. Sinon cette écriture peut terminer après
  // l'import et ressusciter l'état précédant la sauvegarde restaurée.
  await drainPendingStoreWrites();
  const historyReplace = opts?.historyReplace ?? true;
  const report = opts?.onProgress || (() => {});
  const yieldIfNeeded = createCooperativeYielder(10);

  // ✅ Support snapshots structurés (v1 et v2)
  // - v2 = format produit par exportAll() dans ce fichier
  if ((dump._v === 1 || dump._v === 2) && dump.idb) {
    const idbDump = dump.idb || {};
    const lsDump = dump.localStorage || {};
    const trainingArchive = validateTrainingArchiveSnapshot(idbDump[TRAINING_ARCHIVE_BACKUP_KEY], getStorageUser(), lsDump);
    if (trainingArchive && (!historyReplace || trainingArchiveOwner() !== trainingArchive.ownerUserId)) throw new Error("TRAINING archive requires authoritative restore in the active account namespace");
    const legacyStatsOnlyCount = countLegacyStatsOnlyMatchesFromDump(dump);

    // V162 AUTHORITY LOCK: fail BEFORE mutating local state when a replace restore
    // contains only a derived Stats cache and no canonical History payload.
    if (historyReplace) {
      const rawRows = dump?.history?.rows && typeof dump.history.rows === "object" ? dump.history.rows : {};
      const historyTombstones = dump?.history?.tombstones && typeof dump.history.tombstones === "object"
        ? Object.keys(dump.history.tombstones).length
        : 0;
      const hasCanonicalHistoryV4 = Number(dump?.history?.historySchemaVersion || 0) === 4 || historyTombstones > 0;
      const hasRealHistoryRows = Object.keys(rawRows).length > 0;
      const statsOnlyCount = legacyStatsOnlyCount;
      if (!hasRealHistoryRows && !hasCanonicalHistoryV4 && statsOnlyCount > 0) {
        throw new Error(`Sauvegarde incomplète : ${statsOnlyCount} match(s) présents uniquement dans l'index Stats, sans historique canonique. Restauration annulée avant toute modification locale.`);
      }
    }

    // 1) restore KV (IDB kv)
    // Les anciens snapshots peuvent contenir des dizaines de copies récursives
    // `store:uidA:uidB:...` et `dc_stats_index_v2:uidA:uidB:...`.
    // Les réimporter toutes réécrit plusieurs fois le même store et ralentit
    // énormément Android. Le store canonique non scopé est la source de vérité ;
    // importIdbEntryRaw le recopie déjà vers le scope actuellement connecté.
    const idbEntries = Object.entries(idbDump).filter(([rawKey]) => {
      const key = String(rawKey || "");
      if (key === TRAINING_ARCHIVE_BACKUP_KEY) return false;
      if (key === STORE_KEY) return true;
      if (key.startsWith(`${STORE_KEY}:`)) return false;
      if (key === "dc_stats_index_v2" || key.startsWith("dc_stats_index_v2:")) return false;
      return true;
    });
    report(8, `Import du stockage principal : 0/${Math.max(1, idbEntries.length)}`);
    // W7 PERF: les clés IndexedDB indépendantes peuvent être comparées/compressées
    // par petits lots. On conserve une concurrence faible pour Android afin de
    // réduire le temps total sans saturer le thread principal ni IndexedDB.
    const restoreChunkSize = 3;
    for (let base = 0; base < idbEntries.length; base += restoreChunkSize) {
      const chunk = idbEntries.slice(base, Math.min(idbEntries.length, base + restoreChunkSize));
      await Promise.all(chunk.map(async ([k, v]) => {
        try {
          await importIdbEntryRaw(String(k), v);
        } catch (e) {
          console.warn("[storage] importAll idb entry failed", k, e);
        }
      }));
      const completed = Math.min(idbEntries.length, base + chunk.length);
      report(8 + Math.round((completed / Math.max(1, idbEntries.length)) * 22), `Import du stockage principal : ${completed}/${idbEntries.length}`);
      await yieldIfNeeded(true);
    }
    await yieldIfNeeded(true);

    // V123 SINGLE SOURCE: dc_stats_index_v2 is a derived cache only.
    // Never restore it as data authority. Stats are rebuilt from canonical
    // History V4 after the history import has completed successfully.

    // 2) restore localStorage (dc_* + dc-*)
    report(32, "Restauration des préférences locales…");
    importLocalStorageDc(lsDump);
    if (historyReplace) {
      if (trainingArchive) await restoreTrainingArchiveSnapshot(trainingArchive, lsDump);
      else { isolateTrainingArchiveAfterRestore("individual"); isolateTrainingArchiveAfterRestore("group"); }
    }
    await yieldIfNeeded(true);

    // 2.0) ✅ RESTORE PROFILS LOCAUX PRIORITAIRE
    // Certains snapshots NAS affichent bien "46 profils", mais l'app relit ensuite
    // une clé de store scopée différente ou un store partiel. On force donc la
    // réécriture du meilleur bloc profiles trouvé dans le snapshot vers la clé
    // courante `store:<userId>` AVANT le reload React.
    try {
      await forceRestoreProfilesFromSnapshotIntoCurrentStore(dump, "importAll:explicit-profiles-restore", historyReplace);
    } catch (e) {
      console.warn("[storage] importAll explicit profiles restore failed", e);
    }

    // 2.1) 🛡️ Protection profils locaux : si le snapshot NAS/cloud a restauré
    // un store partiel avec profiles: [], on réinjecte les profils connus avant
    // que l'app ne recharge l'état React.
    try {
      const key = scopedStorageKey(STORE_KEY);
      const raw = await idbGet<any>(key);
      if (raw != null) {
        const json = await decompressGzip(raw as any);
        const parsedStore = safeJsonParse<any>(json, null);
        if (parsedStore && typeof parsedStore === "object") {
          const protectedStore = await protectProfilesAgainstEmptyOverwrite(guardStoreShape(parsedStore), "importAll:snapshot");
          const protectedJson = safeJsonStringify(protectedStore);
          await idbSet(key, await persistPayloadForKey(key, protectedJson));
          lastSavedStoreJsonByScope.set(key, protectedJson);
        }
      }
    } catch (e) {
      console.warn("[storage] importAll profile safety failed", e);
    }

    // 2bis) ✅ NAS BACKUP TEAMS : restore Profiles > Teams depuis le champ
    // explicite du snapshot ou depuis le store injecté. Ça couvre aussi les cas
    // où dc-teams-v1 a été exclu du localStorage dump car trop volumineux.
    try {
      const { teams } = extractTeamsFromSnapshot(dump);
      if (Array.isArray(teams)) {
        saveStoredTeams(teams as any[]);
        try { window.dispatchEvent(new Event("dc-teams-updated")); } catch {}
        try { window.dispatchEvent(new Event("dc:teams-changed")); } catch {}
      }
    } catch (e) {
      console.warn("[storage] importAll teams restore failed", e);
    }

    await yieldIfNeeded(true);

    // 3) ✅ CRITIQUE : restore DB historique (historyCloud).
    // History V4 est la seule vérité des matchs. Un ancien stats_index peut être
    // détecté pour expliquer une sauvegarde incomplète, mais il n'est jamais
    // converti en fausses parties ni restauré comme autorité.
    try {
      const rawRows = dump?.history?.rows && typeof dump.history.rows === "object" ? dump.history.rows : {};
      const hasRealHistoryRows = Object.keys(rawRows).length > 0;
      const historyTombstones = dump?.history?.tombstones && typeof dump.history.tombstones === "object"
        ? Object.keys(dump.history.tombstones).length
        : 0;
      const hasCanonicalHistoryV4 = Number(dump?.history?.historySchemaVersion || 0) === 4 || historyTombstones > 0;
      if (dump.history && dump.history._v === 1 && (hasRealHistoryRows || hasCanonicalHistoryV4)) {
        report(46, `Restauration des ${Object.keys(rawRows).length} partie(s)…`);
        await importHistoryDump(dump.history, {
          replace: historyReplace,
          preserveExisting: !historyReplace,
          onProgress: (completed, total) => {
            report(46 + Math.round((completed / Math.max(1, total)) * 24), `Restauration des parties : ${completed}/${total}`);
          },
        });
      } else {
        // V123 SINGLE SOURCE: never fabricate History rows from a Stats cache.
        // If a backup has no real History payload, it is incomplete for match
        // restoration and must not overwrite the current canonical history.
        const statsOnlyCount = legacyStatsOnlyCount;
        if (statsOnlyCount > 0) {
          throw new Error(`Sauvegarde incomplète : ${statsOnlyCount} match(s) présents uniquement dans l'index Stats, sans historique canonique.`);
        }
        if (dump.history && dump.history._v === 1) {
          await importHistoryDump(dump.history, { replace: historyReplace, preserveExisting: !historyReplace });
        }
      }
      if (hasCanonicalHistoryV4) {
        // Never let a restored derived index override canonical History V4.
        await idbDel(scopedStorageKey("dc_stats_index_v2")).catch(() => {});
        try {
          localStorage.removeItem(scopedStorageKey("dc_stats_quick_v1"));
          localStorage.removeItem(scopedStorageKey("dc-stats-index-v1"));
        } catch {}
      }
      try { if (typeof window !== "undefined") window.dispatchEvent(new Event("dc-history-updated")); } catch {}
    } catch (e) {
      console.error("[storage] importAll history restore failed", e);
      if (historyReplace) throw e;
    }

    // Derived stats are never restored as data. Force a clean rebuild from the
    // canonical History that has just been imported.
    await idbDel(scopedStorageKey("dc_stats_index_v2")).catch(() => {});
    try {
      localStorage.removeItem(scopedStorageKey("dc_stats_quick_v1"));
      localStorage.removeItem(scopedStorageKey("dc-stats-index-v1"));
      const staleRenderKeys: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = String(localStorage.key(i) || "");
        if (key.startsWith("dc_stats_render_profile_v4:")) staleRenderKeys.push(key);
      }
      for (const key of staleRenderKeys) localStorage.removeItem(key);
      localStorage.removeItem("dc_stats_render_cache_v4");
      localStorage.removeItem("dc_stats_render_cache_v4_legacy");
    } catch {}
    await yieldIfNeeded(true);

    // 4) ✅ NAS BACKUP : restore ligues/tournois créés.
    // Compat: "tournaments" est le champ officiel, "competitions" est gardé
    // comme alias de sécurité pour les snapshots patchés.
    report(72, "Restauration des compétitions et équipes…");
    try {
      const competitionsDump = dump.tournaments || dump.competitions || null;
      if (competitionsDump && typeof competitionsDump === "object") {
        await importLocalTournamentsSnapshot(competitionsDump, { replace: true });
      }
    } catch (e) {
      console.warn("[storage] importAll tournaments restore failed", e);
    }

    // 5) RUNNING / outdoor : activités GPS complètes, photos, parcours, brouillons
    // et préférences vivent hors du store IndexedDB principal. Ils sont restaurés
    // explicitement pour qu'un backup chargé sur un autre appareil réaffiche tout.
    try {
      const runningDump = dump.running || dump.outdoorActivities || null;
      if (runningDump && typeof runningDump === "object") {
        await importRunningBackupSnapshot(runningDump, report);
      }
    } catch (e) {
      console.warn("[storage] importAll running/outdoor restore failed", e);
    }

    report(98, "Finalisation du stockage principal…");
    await yieldIfNeeded(true);
    try {
      const maybeStoreKey = scopedStorageKey(STORE_KEY);
      const rawStore = await idbGet<any>(maybeStoreKey);
      if (typeof rawStore === "string") lastSavedStoreJsonByScope.set(maybeStoreKey, rawStore);
    } catch {}
    return;
  }

  // fallback legacy (imports très anciens clé->valeur)
  if (typeof dump === "object") {
    for (const [k, v] of Object.entries(dump)) {
      try {
        await importIdbEntryRaw(String(k), v);
      } catch (e) {
        console.warn("[storage] importAll legacy entry failed", k, e);
      }
      await yieldIfNeeded();
    }
  }
}

/* ============================================================
   🧩 DartSets — compat localStorage (SOURCE DE VÉRITÉ UI)
   Objectif : restaurer les dartSets EXACTEMENT là où l’UI lit
============================================================ */

const LS_DARTSETS_KEYS = ["dc_dart_sets_v1", "dc-dartsets-v1", "dc-dartSets-v1", "dc_lite_dartsets_v1", "dc-lite-dartsets-v1"];

const LS_ACTIVE_DARTSET_KEYS = ["dc-active-dartset-id", "dc-active-dartSet-id", "dc_dartset_active"];

function isRecord(x: any): x is Record<string, any> {
  return x && typeof x === "object" && !Array.isArray(x);
}

function pickFirst<T>(...vals: Array<T | undefined | null>): T | undefined {
  for (const v of vals) if (v !== undefined && v !== null) return v as T;
  return undefined;
}

function writeDartSetsToLocalStorage(dartSets: any) {
  try {
    // ✅ NAS RESTORE FIX: passer par le store officiel des DartSets.
    // Il sait relire/écrire le format compressé et garde la même clé que l'UI.
    if (Array.isArray(dartSets)) {
      replaceAllDartSets(dartSets as any);
      return;
    }
  } catch (e) {
    console.warn("[dartsets] replaceAllDartSets failed, fallback localStorage", e);
  }

  try {
    const s = safeJsonStringify(dartSets ?? {});
    for (const k of LS_DARTSETS_KEYS) localStorage.setItem(k, s);
  } catch (e) {
    console.warn("[dartsets] write localStorage failed", e);
  }
}

function writeActiveDartSetIdToLocalStorage(activeId: any) {
  if (!activeId) return;
  try {
    const v = String(activeId);
    for (const k of LS_ACTIVE_DARTSET_KEYS) localStorage.setItem(k, v);
  } catch (e) {
    console.warn("[dartsets] write active id failed", e);
  }
}

function extractStoreObjectFromSnapshot(snap: any) {
  if (!isRecord(snap)) return { store: null as any, data: null as any };

  let store = isRecord(snap.store) ? snap.store : null;
  const data = isRecord(snap.data) ? snap.data : null;

  if (!store && isRecord((snap as any).idb)) {
    const idb = (snap as any).idb as Record<string, any>;
    const scoped = scopedStorageKey(STORE_KEY);
    const candidateKeys = [
      scoped,
      STORE_KEY,
      ...Object.keys(idb).filter((k) => k === STORE_KEY || /(^|[:/])store(?::[^:/]+)?$/.test(String(k))),
    ];
    for (const key of candidateKeys) {
      const candidate = idb?.[key];
      if (isRecord(candidate)) {
        store = candidate;
        break;
      }
    }
  }

  return { store, data };
}

/**
 * Extrait dartSets depuis un snapshot cloud (tolère plusieurs formats)
 */
function extractDartSetsFromSnapshot(snap: any) {
  if (!isRecord(snap)) return { dartSets: null as any, activeId: null as any };

  const { store, data } = extractStoreObjectFromSnapshot(snap);

  const dartSets =
    [snap?.portableAccountData?.dartSets, snap?.portable_account_data?.dartSets, store?.dartSets, store?.dartsets, data?.dartSets, data?.dartsets, snap.dartSets, snap.dartsets].find(value => Array.isArray(value) && value.length) ?? null;

  const activeId =
    pickFirst(
      store?.activeDartSetId,
      store?.active_dartset_id,
      data?.activeDartSetId,
      snap.activeDartSetId,
      snap.active_dartset_id
    ) ?? null;

  return { dartSets, activeId };
}

function extractTeamsFromSnapshot(snap: any) {
  if (!isRecord(snap)) return { teams: null as any };

  const { store, data } = extractStoreObjectFromSnapshot(snap);
  const teams =
    pickFirst(
      store?.teams,
      store?.profileTeams,
      data?.teams,
      data?.profileTeams,
      (snap as any)?.teams,
      (snap as any)?.profileTeams
    ) ?? null;

  return { teams };
}

function extractBotsFromSnapshot(snap: any) {
  if (!isRecord(snap)) return { bots: null as any };

  const { store, data } = extractStoreObjectFromSnapshot(snap);
  const bots =
    pickFirst(
      store?.bots,
      store?.cpuBots,
      store?.botPlayers,
      data?.bots,
      data?.cpuBots,
      data?.botPlayers,
      (snap as any)?.bots,
      (snap as any)?.cpuBots,
      (snap as any)?.botPlayers
    ) ?? null;

  return { bots };
}

/* ============================================================
   ✅ SNAPSHOT PORTABLE (destination choisie : R2 / NAS / fichier / local)
============================================================ */

export type CloudSnapshot = any;

const PORTABLE_ACCOUNT_DATA_VERSION = 2;
const LEGACY_AI_GALLERY_KEY = "msc_avatar_ia_gallery_v1";
const AVATAR_GALLERY_PREFIX = "dc_avatar_gallery_v1:";
const CRITICAL_LOCAL_STORAGE_KEYS = [
  "babyfoot_league_store_v1",
  "settings_x01",
  "cloudStatsEnabled",
  "dc-active-dartset-id",
  "dc-active-dartSet-id",
  "dc_dartset_active",
] as const;

function sanitizePortableProfile(profile: any): any {
  const out = stripInlineProfileAvatar(profile || {});
  try {
    if (out?.privateInfo && typeof out.privateInfo === "object") {
      const pi = { ...(out.privateInfo as any) };
      delete pi.password;
      delete pi.passwordHash;
      delete pi.confirmPassword;
      out.privateInfo = pi;
    }
  } catch {}
  return out;
}

function durableGalleryMetadataItem(raw: any, legacyAi = false): any | null {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw?.id || raw?.galleryId || "").trim();
  if (!id) return null;
  const src = String(raw?.src || raw?.dataUrl || raw?.avatarDataUrl || raw?.imageDataUrl || raw?.url || "").trim();
  const isInline = src.startsWith("data:image/");
  const mediaKey = legacyAi ? avatarAiGalleryMediaKey(id) : galleryItemMediaKey(id);
  const out: any = { ...(raw || {}), id, mediaKey };
  if (isInline) {
    delete out.src;
    delete out.dataUrl;
    delete out.avatarDataUrl;
    delete out.imageDataUrl;
    delete out.url;
  } else if (src) {
    out.src = src;
  }
  return out;
}

function exportAvatarGalleryMetadata(): { galleries: Record<string, any[]>; legacyAiGallery: any[]; count: number } {
  const galleries: Record<string, any[]> = {};
  let count = 0;
  if (typeof window !== "undefined") {
    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i) || "";
        if (!key.startsWith(AVATAR_GALLERY_PREFIX)) continue;
        const rows = safeJsonParse<any[]>(localStorage.getItem(key), []);
        const safeRows = (Array.isArray(rows) ? rows : []).map((row) => durableGalleryMetadataItem(row, false)).filter(Boolean);
        if (safeRows.length) {
          galleries[key] = safeRows;
          count += safeRows.length;
        }
      }
    } catch {}
  }
  const legacyRows = typeof window !== "undefined"
    ? safeJsonParse<any[]>(localStorage.getItem(LEGACY_AI_GALLERY_KEY), [])
    : [];
  const legacyAiGallery = (Array.isArray(legacyRows) ? legacyRows : []).map((row) => durableGalleryMetadataItem(row, true)).filter(Boolean);
  count += legacyAiGallery.length;
  return { galleries, legacyAiGallery, count };
}

function exportCriticalLocalStorageValues(): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof window === "undefined") return out;
  for (const key of CRITICAL_LOCAL_STORAGE_KEYS) {
    try {
      const value = localStorage.getItem(key);
      if (value != null) out[key] = value;
    } catch {}
  }
  return out;
}

async function exportPortableAccountData(opts?: {
  currentStore?: any;
  tournaments?: any;
  mediaAlreadyCaptured?: boolean;
}): Promise<any> {
  const currentStore: any = opts?.currentStore ?? await loadCanonicalAccountStoreForSnapshot().catch(() => null);
  const profiles = Array.isArray(currentStore?.profiles) ? effectivePortableProfiles(currentStore.profiles).map(sanitizePortableProfile) : [];
  const dartSets = getAllDartSets();
  const bots = loadStoredBots();
  const teams = accountOwnedTeams(loadStoredTeams());

  // ÉQUIPES MULTI-APPAREILS : les snapshots cloud rapides retirent volontairement
  // les data:image du store principal. Les logos/couvertures d'équipe doivent
  // néanmoins voyager AVEC le profil, quelle que soit la destination choisie
  // (Google Drive, NAS, fichier, etc.). On capture donc d'abord le média local
  // puis on embarque un petit bloc dédié dans portableAccountData.
  if (!opts?.mediaAlreadyCaptured) {
    try {
      await captureStoreUserMedia({ teams }, { mirrorR2: false, mirrorAccount: false });
    } catch {}
  }
  const teamMedia: Record<string, { logoDataUrl?: string; coverDataUrl?: string }> = {};
  for (const team of Array.isArray(teams) ? teams : []) {
    const id = String((team as any)?.id || "").trim();
    if (!id) continue;
    const logo = await readLocalUserMediaFallback(teamLogoMediaKey(id)).catch(() => "");
    const cover = await readLocalUserMediaFallback(teamCoverMediaKey(id)).catch(() => "");
    if (logo || cover) {
      teamMedia[id] = {
        ...(logo ? { logoDataUrl: logo } : {}),
        ...(cover ? { coverDataUrl: cover } : {}),
      };
    }
  }

  const tournaments = opts?.tournaments ?? await exportLocalTournamentsSnapshot().catch(() => null);
  const gallery = exportAvatarGalleryMetadata();
  const sanitizedCollections = sanitizeStoreForCloud({ profiles, dartSets, bots, teams });
  const portableDartSets = (Array.isArray(sanitizedCollections?.dartSets) ? sanitizedCollections.dartSets : dartSets).map((set: any) => {
    const id = String(set?.id || "").trim();
    if (!id) return set;
    const customPhoto = set?.kind === "photo" || Boolean(set?.photoAssetId || set?.mainImageAssetId);
    return {
      ...(set || {}),
      ...(customPhoto ? (() => {
        const refs = getCanonicalDartSetMediaRefs(set);
        return {
          mainMediaKey: refs.main,
          thumbMediaKey: refs.thumb,
          r2MainMediaKey: refs.main,
          r2ThumbMediaKey: refs.thumb,
          mediaUpdatedAt: Number(set?.mediaUpdatedAt || set?.createdAt || set?.updatedAt || 0) || undefined,
        };
      })() : {}),
    };
  });
  const portableBots = (Array.isArray(sanitizedCollections?.bots) ? sanitizedCollections.bots : bots).map((bot: any) => ({
    ...(bot || {}),
    avatarMediaKey: getCanonicalBotMediaRef(bot) || bot?.avatarMediaKey || null,
  }));
  const portableTeams = (Array.isArray(sanitizedCollections?.teams) ? sanitizedCollections.teams : teams).map((team: any) => {
    const refs = getCanonicalTeamMediaRefs(team);
    return { ...(team || {}), logoMediaKey: refs.logo, coverMediaKey: refs.cover };
  });

  return {
    _v: PORTABLE_ACCOUNT_DATA_VERSION,
    exportedAt: new Date().toISOString(),
    userId: getStorageUser(),
    activeProfileId: currentStore?.activeProfileId ?? null,
    profiles: Array.isArray(sanitizedCollections?.profiles) ? sanitizedCollections.profiles : profiles,
    bots: portableBots,
    dartSets: portableDartSets,
    teams: portableTeams,
    teamMedia,
    avatarGalleries: gallery.galleries,
    legacyAiGallery: gallery.legacyAiGallery,
    criticalLocalStorage: exportCriticalLocalStorageValues(),
    tournaments,
    counts: {
      profiles: profiles.length,
      bots: Array.isArray(bots) ? bots.length : 0,
      dartSets: Array.isArray(dartSets) ? dartSets.length : 0,
      teams: Array.isArray(teams) ? teams.length : 0,
      galleryItems: gallery.count,
      tournaments: Number(tournaments?.counts?.tournaments || tournaments?.tournaments?.length || 0) || 0,
    },
  };
}

async function restoreGalleryMetadata(portable: any): Promise<number> {
  if (typeof window === "undefined") return 0;
  let restored = 0;
  const restoreRows = async (rowsInput: any, legacyAi: boolean) => {
    const rows = Array.isArray(rowsInput) ? rowsInput : [];
    const out: any[] = [];
    for (const raw of rows) {
      if (!raw || typeof raw !== "object") continue;
      const id = String(raw?.id || raw?.galleryId || "").trim();
      if (!id) continue;
      let src = String(raw?.src || raw?.dataUrl || raw?.avatarDataUrl || raw?.imageDataUrl || raw?.url || "").trim();
      if (!src) {
        const mediaKey = String(raw?.mediaKey || (legacyAi ? avatarAiGalleryMediaKey(id) : galleryItemMediaKey(id)));
        // RESTORE FAST PATH: le coffre média du snapshot a déjà été importé
        // juste avant. Ne jamais rescanner Local Vault / fichier / R2 ici : une
        // galerie sans image ne doit pas bloquer les profils à 85 %.
        src = await readLocalUserMediaFallback(mediaKey).catch(() => "");
      }
      // Ne jamais perdre la métadonnée d’une entrée de galerie uniquement parce
      // que son média n’est pas encore disponible localement. Les snapshots NAS/R2
      // peuvent contenir la référence durable (mediaKey) sans le blob/image au
      // moment exact de la restauration. Conserver la ligne permet au fallback
      // média de la réhydrater plus tard et garantit que la galerie ne fait pas
      // échouer la restauration des blocs critiques (profils/stats/parties).
      const next = { ...(raw || {}), id, src: src || "" };
      if (legacyAi) {
        next.dataUrl = src || "";
      }
      delete next.mediaKey;
      out.push(next);
    }
    restored += out.length;
    return out;
  };

  const galleries = portable?.avatarGalleries && typeof portable.avatarGalleries === "object" ? portable.avatarGalleries : {};
  for (const [key, rows] of Object.entries<any>(galleries)) {
    if (!String(key).startsWith(AVATAR_GALLERY_PREFIX)) continue;
    const next = await restoreRows(rows, false);
    if (next.length) {
      try { localStorage.setItem(String(key), safeJsonStringify(next)); } catch {}
    }
  }
  const legacy = await restoreRows(portable?.legacyAiGallery, true);
  if (legacy.length) {
    try { localStorage.setItem(LEGACY_AI_GALLERY_KEY, safeJsonStringify(legacy)); } catch {}
  }
  if (restored > 0) {
    try { window.dispatchEvent(new CustomEvent("dc:avatar-gallery-changed", { detail: { restored } })); } catch {}
  }
  return restored;
}

export type PortableAccountRestoreCounts = {
  profiles: number;
  bots: number;
  dartSets: number;
  teams: number;
  galleryItems: number;
  tournaments: number;
};

export type PortableAccountRestoreReport = {
  ok: boolean;
  expected: PortableAccountRestoreCounts;
  restored: PortableAccountRestoreCounts;
  errors: string[];
  restoredAt: string;
  expectedProfileIds?: string[];
};

export type CloudSnapshotImportReport = {
  mode: "replace" | "merge" | "smart-replace";
  portable: PortableAccountRestoreReport | null;
  runtimeRefreshed: boolean;
  excludedAdministrativeHistoryIds?: string[];
  unreadableHistoryIds?: string[];
  recoveredHistoryIds?: string[];
  verifiedHistorySourceCount?: number;
  archivedCompactCount?: number;
  archivedCheckpointCount?: number;
};

export type CloudSnapshotImportOptions = {
  /** Explicit restore of a NAS archive only; read individual copies via GET. */
  incidentRecoverNasCopies?: boolean;
  mode?: "replace" | "merge" | "smart-replace";
  localOnly?: boolean;
  onProgress?: (progress: number, message: string) => void;
};

function emptyPortableCounts(): PortableAccountRestoreCounts {
  return { profiles: 0, bots: 0, dartSets: 0, teams: 0, galleryItems: 0, tournaments: 0 };
}

function effectivePortableProfiles(input: any): any[] {
  const rows = Array.isArray(input) ? input : [];
  const byId = new Map<string, any>();
  for (const raw of rows) {
    if (!raw || typeof raw !== "object") continue;
    const row = normalizeRestoredLocalProfileMarkers(raw);
    const id = String(row?.id || "").trim();
    if (!id) continue;
    const previous = byId.get(id);
    byId.set(id, previous ? mergePortableProfile(previous, row) : row);
  }
  return Array.from(byId.values());
}

function expectedPortableCounts(portable: any): PortableAccountRestoreCounts {
  const counts = portable?.counts && typeof portable.counts === "object" ? portable.counts : {};
  const galleryObjects = portable?.avatarGalleries && typeof portable.avatarGalleries === "object"
    ? Object.values<any>(portable.avatarGalleries).reduce((sum, rows) => sum + (Array.isArray(rows) ? rows.length : 0), 0)
    : 0;
  const hasProfiles = Array.isArray(portable?.profiles);
  const effectiveProfiles = hasProfiles ? effectivePortableProfiles(portable.profiles) : [];
  return {
    // Les anciens snapshots peuvent annoncer 61 lignes brutes tout en ne
    // contenant que 59 profils uniques exploitables. La sécurité compare les
    // profils effectifs, pas les doublons/rows sans ID.
    profiles: hasProfiles ? effectiveProfiles.length : Number(counts.profiles || 0),
    bots: Math.max(Number(counts.bots || 0), Array.isArray(portable?.bots) ? portable.bots.length : 0),
    dartSets: Math.max(Number(counts.dartSets || 0), Array.isArray(portable?.dartSets) ? portable.dartSets.length : 0),
    teams: Math.max(Number(counts.teams || 0), Array.isArray(portable?.teams) ? portable.teams.length : 0),
    galleryItems: Math.max(
      Number(counts.galleryItems || 0),
      galleryObjects + (Array.isArray(portable?.legacyAiGallery) ? portable.legacyAiGallery.length : 0),
    ),
    tournaments: Math.max(
      Number(counts.tournaments || 0),
      Number(portable?.tournaments?.counts?.tournaments || portable?.tournaments?.tournaments?.length || 0),
    ),
  };
}

function profileValueIsMeaningful(value: any): boolean {
  if (value == null) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.keys(value).length > 0;
  return true;
}

function mergePortableProfile(local: any, remote: any): any {
  const out: any = { ...(local || {}) };
  for (const [key, value] of Object.entries(remote || {})) {
    if (profileValueIsMeaningful(value) || !profileValueIsMeaningful(out[key])) out[key] = value;
  }
  out.privateInfo = { ...((local as any)?.privateInfo || {}), ...((remote as any)?.privateInfo || {}) };
  out.preferences = { ...((local as any)?.preferences || {}), ...((remote as any)?.preferences || {}) };
  return out;
}

async function countRestoredPortableData(): Promise<PortableAccountRestoreCounts> {
  const store: any = (await loadStore().catch(() => null)) || {};
  const gallery = exportAvatarGalleryMetadata();
  const tournaments = await exportLocalTournamentsSnapshot().catch(() => null);
  return {
    profiles: effectivePortableProfiles(store?.profiles).length,
    bots: Array.isArray(loadStoredBots()) ? loadStoredBots().length : 0,
    dartSets: Array.isArray(getAllDartSets()) ? getAllDartSets().length : 0,
    teams: accountOwnedTeams(loadStoredTeams()).length,
    galleryItems: Number(gallery.count || 0),
    tournaments: Number(tournaments?.counts?.tournaments || tournaments?.tournaments?.length || 0) || 0,
  };
}

async function revalidatePortableRestoreReport(report: PortableAccountRestoreReport | null): Promise<PortableAccountRestoreReport | null> {
  if (!report) return null;
  report.restored = await countRestoredPortableData();
  if (report.expectedProfileIds) {
    const actual = new Set(effectivePortableProfiles((await loadStore<any>())?.profiles).map(p => String(p.id).trim()));
    const expected = new Set(report.expectedProfileIds);
    const canonical = new Set<string>();
    for (const id of expected) {
      if (id.startsWith("online:")) continue;
      const resolved = resolveCanonicalProfileIdFromAlias(id, getStorageUser());
      canonical.add(resolved && expected.has(resolved) ? resolved : id);
    }
    report.expected.profiles = canonical.size;
    const missing = [...canonical].filter(id => !actual.has(id));
    report.errors = report.errors.filter(message => !message.startsWith("profile IDs missing:"));
    if (missing.length) report.errors.push(`profile IDs missing: ${missing.join(", ")}`);
  }
  const countErrorPrefix = /^(profiles|bots|dartSets|teams|galleryItems|tournaments): /;
  report.errors = report.errors.filter((message) => !countErrorPrefix.test(String(message || "")));
  for (const key of Object.keys(report.expected) as Array<keyof PortableAccountRestoreCounts>) {
    if (report.expected[key] > 0 && report.restored[key] < report.expected[key]) {
      report.errors.push(`${key}: ${report.expected[key]} attendu(s), ${report.restored[key]} relu(s)`);
    }
  }
  report.ok = report.errors.length === 0;
  report.restoredAt = new Date().toISOString();
  return report;
}

async function restorePortableAccountData(
  portable: any,
  opts?: {
    onProgress?: (progress: number, message: string) => void;
    /** Explicit Restore: the selected backup owns the personal-account partition. */
    authoritative?: boolean;
  },
): Promise<PortableAccountRestoreReport | null> {
  if (!portable || typeof portable !== "object") return null;
  const progress = (value: number, message: string) => { try { opts?.onProgress?.(value, message); } catch {} };
  progress(2, "Préparation des données de compte…");
  const portableOperationId = `portable:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`;
  const report: PortableAccountRestoreReport = {
    ok: true,
    expected: expectedPortableCounts(portable),
    restored: emptyPortableCounts(),
    errors: [],
    restoredAt: new Date().toISOString(),
  };
  let restoredDartSetsForRuntime: any[] | null = null;
  const recordError = (scope: string, error: any) => {
    const message = `${scope}: ${String(error?.message || error || "erreur inconnue")}`;
    report.errors.push(message);
    console.warn(`[storage] ${scope}`, error);
  };

  const finishPortableStorePerf = beginBackupPerfStep("restore", "portable-store", { operationId: portableOperationId });
  try {
    const current: any = (await loadStore().catch(() => null)) || {};
    const deletions = readProfileDeletions(getStorageUser());
    const remoteProfiles = effectivePortableProfiles(portable?.profiles).map(profile => {
      const deletedAt = deletions[String(profile.id)] || 0;
      // Explicit restore is a new revision, even if the backup predates a deletion.
      return opts?.authoritative && deletedAt >= profileRevision(profile) && deletedAt > 0
        ? { ...profile, updatedAt: Math.max(Date.now(), deletedAt + 1) }
        : profile;
    });
    if (Array.isArray(portable?.profiles)) report.expectedProfileIds = remoteProfiles.map(p => String(p.id).trim());
    const byId = new Map<string, any>();
    if (!opts?.authoritative) {
      for (const profile of Array.isArray(current?.profiles) ? current.profiles : []) {
        const id = String(profile?.id || "").trim();
        if (id) byId.set(id, profile);
      }
    }
    for (const remote of remoteProfiles) {
      const id = String(remote?.id || "").trim();
      if (!id) continue;
      byId.set(id, opts?.authoritative ? remote : mergePortableProfile(byId.get(id) || {}, remote));
    }
    const restoredProfiles = Array.from(byId.values());
    const restoredProfileIds = new Set(restoredProfiles.map((profile: any) => String(profile?.id || "").trim()).filter(Boolean));
    const requestedActiveId = String(portable?.activeProfileId || "").trim();
    const currentActiveId = String(current?.activeProfileId || "").trim();
    const restoredActiveId = requestedActiveId && restoredProfileIds.has(requestedActiveId)
      ? requestedActiveId
      : currentActiveId && restoredProfileIds.has(currentActiveId)
        ? currentActiveId
        : String((restoredProfiles[0] as any)?.id || "").trim() || null;
    // Le store principal ne doit transporter ici QUE la partition profil.
    // Bots/DartSets/Teams ont leurs stores canoniques juste en dessous. Les remettre
    // aussi dans mergedStore forçait saveStore() à sérialiser/recompresser un gros
    // objet alors que ces collections allaient être restaurées une seconde fois.
    const mergedStore: any = {
      ...(current || {}),
      profiles: restoredProfiles,
      activeProfileId: restoredActiveId,
    };
    progress(12, "Restauration des profils et données principales…");
    // MOBILE RECOVERY V94: le Media Vault a déjà été importé juste avant.
    // Ne pas relire 60+ médias IndexedDB ici : même en localOnly, ces lectures
    // répétées étaient le vrai palier 81-83 % sur Android. On restaure d'abord
    // les métadonnées en un seul batch ; l'hydratation image se fera ensuite
    // en tâche de fond et ne bloque plus la restauration.
    restoredDartSetsForRuntime = Array.isArray(portable?.dartSets) && portable.dartSets.length
      ? portable.dartSets
      : (Array.isArray(current?.dartSets) ? current.dartSets : null);
    // Diff profil uniquement. importAll() a déjà restauré le store complet juste
    // avant ; comparer tout le store (dartsets/teams/bots/médias inclus) déclenchait
    // presque toujours une seconde écriture inutile. Si profils + actif sont déjà
    // identiques, cette étape devient O(nombre de profils) et passe immédiatement.
    const currentProfilePartition = {
      profiles: Array.isArray(current?.profiles) ? current.profiles : [],
      activeProfileId: current?.activeProfileId ?? null,
    };
    const nextProfilePartition = {
      profiles: restoredProfiles,
      activeProfileId: restoredActiveId,
    };
    if (safeJsonStringify(currentProfilePartition) !== safeJsonStringify(nextProfilePartition)) {
      await saveStore(mergedStore as any, { skipAsyncNormalize: true, skipMediaCapture: true, suppressIncremental: true });
    }
    progress(34, "Profils restaurés. Activation des collections…");
  } catch (error) {
    recordError("portable account store restore failed", error);
  }
  finishPortableStorePerf({ ok: report.errors.length === 0, count: Number(report.expected.profiles || 0) });

  try {
    if (Array.isArray(portable?.bots) && safeJsonStringify(loadStoredBots()) !== safeJsonStringify(portable.bots)) {
      restoreBotsFromSnapshot(portable.bots as any[], { protectEmpty: true });
    }
  } catch (error) { recordError("portable bots restore failed", error); }
  progress(45, "Bots restaurés. Activation des dartsets…");
  try {
    const incomingDartSets = Array.isArray(restoredDartSetsForRuntime)
      ? restoredDartSetsForRuntime
      : (Array.isArray(portable?.dartSets) ? portable.dartSets : null);
    if (incomingDartSets && safeJsonStringify(getAllDartSets()) !== safeJsonStringify(incomingDartSets)) {
      mergeDartSetsFromAccountSync(incomingDartSets as any[]);
    }
  } catch (error) { recordError("portable dartsets restore failed", error); }
  progress(58, "Dartsets restaurés. Activation des équipes…");
  const finishPortableTeamsPerf = beginBackupPerfStep("restore", "portable-teams", { operationId: portableOperationId });
  try {
    if (Array.isArray(portable?.teams)) {
      // Priorité au média embarqué avec le profil : il rend la restauration
      // indépendante de R2 et fonctionne aussi pour Google Drive / NAS.
      const teamMedia = portable?.teamMedia && typeof portable.teamMedia === "object" ? portable.teamMedia : {};
      const portableTeamsWithMedia = portable.teams.map((team: any) => {
        const id = String(team?.id || "").trim();
        const media = id && teamMedia[id] && typeof teamMedia[id] === "object" ? teamMedia[id] : null;
        return media ? {
          ...(team || {}),
          ...(media.logoDataUrl ? { logoDataUrl: media.logoDataUrl, logoMediaKey: team?.logoMediaKey || teamLogoMediaKey(id) } : {}),
          ...(media.coverDataUrl ? { coverDataUrl: media.coverDataUrl } : {}),
        } : team;
      });
      const currentTeams = loadStoredTeams();
      // Même principe que pour les profils : aucune hydratation média synchrone
      // pendant le restore. Les logos déjà embarqués restent présents, les autres
      // seront résolus paresseusement après le retour UI.
      const nextTeams = mergeAccountTeamsPreservingOrganizations(currentTeams, portableTeamsWithMedia as any[]);
      if (safeJsonStringify(currentTeams) !== safeJsonStringify(nextTeams)) {
        await withIncrementalRecordingSuppressed(async () => { saveStoredTeams(nextTeams); });
      }
    }
  } catch (error) { recordError("portable teams restore failed", error); }
  finishPortableTeamsPerf({ ok: true, count: Array.isArray(portable?.teams) ? portable.teams.length : 0 });
  progress(70, "Équipes restaurées. Préférences et galeries…");
  try {
    const critical = portable?.criticalLocalStorage && typeof portable.criticalLocalStorage === "object" ? portable.criticalLocalStorage : {};
    for (const [key, value] of Object.entries<any>(critical)) {
      if (!CRITICAL_LOCAL_STORAGE_KEYS.includes(key as any)) continue;
      if (typeof value === "string") localStorage.setItem(key, value);
    }
  } catch (error) { recordError("portable critical localStorage restore failed", error); }
  try {
    await restoreGalleryMetadata(portable);
  } catch (error) { recordError("portable gallery restore failed", error); }
  progress(82, "Galeries restaurées. Compétitions…");
  try {
    if (portable?.tournaments && typeof portable.tournaments === "object") {
      await importLocalTournamentsSnapshot(portable.tournaments, { replace: false });
    }
  } catch (error) { recordError("portable competitions restore failed", error); }

  progress(92, "Contrôle des données de compte restaurées…");
  const finishPortableValidatePerf = beginBackupPerfStep("restore", "portable-validate", { operationId: portableOperationId });
  await revalidatePortableRestoreReport(report);
  finishPortableValidatePerf({ ok: report.ok, count: Number(report.restored.profiles || 0), detail: report.errors.length ? `${report.errors.length} avertissement(s)` : undefined });
  progress(100, "Profils, bots, dartsets et équipes restaurés.");

  if (typeof window !== "undefined") {
    const events = [
      "dc-store-updated",
      "dc-history-updated",
      "dc-dartsets-updated",
      "dc:bots-changed",
      "dc-teams-updated",
      "dc:teams-changed",
      "dc:avatar-gallery-changed",
      "dc-tournaments-updated",
      "dc-competitions-updated",
    ];
    for (const eventName of events) {
      try { window.dispatchEvent(new CustomEvent(eventName, { detail: { reason: "portable-account-restore", report } })); } catch {}
    }
    try { window.dispatchEvent(new CustomEvent("dc-portable-account-restored", { detail: report })); } catch {}
  }
  return report;
}

export async function refreshRuntimeStoreAfterRestore(reason = "snapshot-restore"): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const restored: any = await loadStore().catch(() => null);
  if (!restored) return false;
  const appStore: any = (window as any).__appStore;
  if (appStore) {
    if (typeof appStore.update === "function") appStore.update(() => restored);
    else if (typeof appStore.setState === "function") appStore.setState(restored);
  }
  const events = [
    "dc-store-updated",
    "dc-history-updated",
    "dc-dartsets-updated",
    "dc:bots-changed",
    "dc-teams-updated",
    "dc:teams-changed",
    "dc:avatar-gallery-changed",
    "dc-tournaments-updated",
    "dc-competitions-updated",
  ];
  for (const eventName of events) {
    try { window.dispatchEvent(new CustomEvent(eventName, { detail: { reason } })); } catch {}
  }
  return true;
}

// ============================================================
// ✅ Nettoyage du snapshot avant envoi vers une destination distante ou un fichier
// - Avoid pushing huge base64 blobs (data:...)
// - Avoid leaking sensitive local-only fields
// ============================================================
function sanitizeStoreForCloud(store: any) {
  let clone: any;
  try {
    clone = safeJsonParse(safeJsonStringify(store || {}), {});
  } catch {
    clone = { ...(store || {}) };
  }

  stripStoreHistoryFields(clone);
  stripStoreHeavyStatsFields(clone);

  const sanitizeProfileMedia = (p: any) => {
    const out = { ...(p || {}) };
    cacheProfileAvatar(out);
    delete out.avatarDataUrl;
    delete out.avatarThumbDataUrl;
    delete out.avatarFullDataUrl;
    delete out.avatarCastDataUrl;
    delete out.photoDataUrl;
    delete out.imageDataUrl;
    if (typeof out.avatar === "string" && out.avatar.startsWith("data:")) delete out.avatar;
    if (typeof out.avatarUrl === "string" && out.avatarUrl.startsWith("data:")) delete out.avatarUrl;
    try {
      if (out.privateInfo && typeof out.privateInfo === "object") {
        const pi: any = { ...(out.privateInfo as any) };
        delete pi.password;
        delete pi.passwordHash;
        delete pi.confirmPassword;
        out.privateInfo = pi;
      }
    } catch {}
    return out;
  };

  if (Array.isArray(clone.profiles)) clone.profiles = clone.profiles.map(sanitizeProfileMedia);
  if (Array.isArray(clone.localProfiles)) clone.localProfiles = clone.localProfiles.map(sanitizeProfileMedia);
  if (Array.isArray(clone.players)) clone.players = clone.players.map(sanitizeProfileMedia);
  const sanitizeBotMedia = (b: any) => {
    const bo: any = { ...(b || {}) };
    delete bo.avatarDataUrl;
    delete bo.photoDataUrl;
    delete bo.imageDataUrl;
    if (typeof bo.avatar === "string" && bo.avatar.startsWith("data:")) delete bo.avatar;
    if (typeof bo.avatarUrl === "string" && bo.avatarUrl.startsWith("data:")) delete bo.avatarUrl;
    return bo;
  };
  if (Array.isArray((clone as any).bots)) (clone as any).bots = (clone as any).bots.map(sanitizeBotMedia);
  if (Array.isArray((clone as any).cpuBots)) (clone as any).cpuBots = (clone as any).cpuBots.map(sanitizeBotMedia);
  if (Array.isArray((clone as any).botPlayers)) (clone as any).botPlayers = (clone as any).botPlayers.map(sanitizeBotMedia);

  if (Array.isArray((clone as any).dartSets)) {
    (clone as any).dartSets = (clone as any).dartSets.map((ds: any) => {
      const dso: any = { ...(ds || {}) };
      delete dso.photoDataUrl;
      delete dso.imageDataUrl;
      delete dso.mainImageDataUrl;
      delete dso.dartSetImageDataUrl;
      delete dso.photoThumbDataUrl;
      delete dso.thumbDataUrl;
      delete dso.thumbImageDataUrl;
      if (typeof dso.mainImageUrl === "string" && dso.mainImageUrl.startsWith("data:")) delete dso.mainImageUrl;
      if (typeof dso.photoUrl === "string" && dso.photoUrl.startsWith("data:")) delete dso.photoUrl;
      if (typeof dso.imageUrl === "string" && dso.imageUrl.startsWith("data:")) delete dso.imageUrl;
      if (typeof dso.thumbImageUrl === "string" && dso.thumbImageUrl.startsWith("data:")) delete dso.thumbImageUrl;
      if (typeof dso.photoThumbUrl === "string" && dso.photoThumbUrl.startsWith("data:")) delete dso.photoThumbUrl;
      return dso;
    });
  }

  if (Array.isArray((clone as any).teams)) {
    (clone as any).teams = accountOwnedTeams((clone as any).teams).map((team: any) => {
      const out: any = { ...(team || {}) };
      // Ne jamais retirer les logos de bibliothèque (/assets/team_logo_XXX.webp) du snapshot NAS.
      // On supprime uniquement le base64 inline, trop lourd pour la sauvegarde.
      for (const key of ["logoDataUrl", "avatarDataUrl", "imageDataUrl", "regionLogoDataUrl", "coverDataUrl"]) {
        if (typeof out[key] === "string" && out[key].startsWith("data:")) delete out[key];
      }
      if (typeof out.logoUrl === "string" && out.logoUrl.startsWith("data:")) delete out.logoUrl;
      if (typeof out.avatarUrl === "string" && out.avatarUrl.startsWith("data:")) delete out.avatarUrl;
      if (typeof out.imageUrl === "string" && out.imageUrl.startsWith("data:")) delete out.imageUrl;
      if (typeof out.regionLogoUrl === "string" && out.regionLogoUrl.startsWith("data:")) delete out.regionLogoUrl;
      if (typeof out.coverUrl === "string" && out.coverUrl.startsWith("data:")) delete out.coverUrl;
      return out;
    });
  }

  return clone;
}

export type CloudSnapshotExportOptions = {
  /**
   * await      = comportement historique : attend la réplication média R2 ;
   * background = lance la réplication sans bloquer le snapshot ;
   * skip       = ne déclenche aucune réplication média depuis cet export.
   */
  mediaMirror?: "await" | "background" | "skip";
  /** Les destinations R2 directes n'ont pas besoin de réembarquer le coffre base64. */
  includeEmbeddedMedia?: boolean;
  /** Les avatars ont déjà leurs objets R2 dédiés dans le chemin R2 rapide. */
  includeAvatarFallbacks?: boolean;
  /** Progression interne du snapshot (0..100), utilisée par le Centre de sauvegarde. */
  onProgress?: (progress: number, message: string) => void;
};

export async function exportCloudSnapshot(opts: CloudSnapshotExportOptions = {}): Promise<CloudSnapshot> {
  const finishPerf = beginBackupPerfStep("backup", "snapshot-total", { meta: { mediaMirror: opts.mediaMirror ?? "await", embeddedMedia: opts.includeEmbeddedMedia !== false } });
  const __freezeOp = beginFreezeOperation("storage.exportCloudSnapshot", {
    mediaMirror: opts.mediaMirror ?? "await",
    includeEmbeddedMedia: opts.includeEmbeddedMedia !== false,
  });
  try {
  const report = (p: number, message: string) => { try { opts.onProgress?.(p, message); } catch {} };
  report(1, "Démarrage du snapshot local…");
  const dump = await exportAll((p, message) => report(Math.min(74, 2 + Math.round(p * 0.72)), message));
  // W7 PERF: exportAll() a déjà relu et normalisé le store canonique. Réutiliser
  // cette copie évite 2 à 3 lectures/décompressions IndexedDB supplémentaires
  // pendant le même snapshot (médias, portableAccountData, avatarFallbacks).
  const snapshotStore: any = (() => {
    const idb = dump?.idb && typeof dump.idb === "object" ? dump.idb : {};
    return idb[STORE_KEY] || idb[scopedStorageKey(STORE_KEY)] || null;
  })();
  const currentStoreForSnapshot: any = snapshotStore || await loadCanonicalAccountStoreForSnapshot().catch(() => null);
  const snapshotTournaments: any = dump?.tournaments || dump?.competitions || null;
  let embeddedMediaCaptureReady = false;

  report(75, "Consolidation des médias locaux…");
  const mediaMirror = opts.mediaMirror ?? "await";
  // IMPORTANT RESTAURATION MULTI-APPAREILS : un snapshot NAS/local/fichier doit
  // être autonome. Avant d'exporter le coffre média, on capture donc réellement
  // les avatars, photos de dartsets et logos encore présents dans les stores
  // métier. `saveStore()` lançait cette capture sans l'attendre : une sauvegarde
  // immédiate pouvait ainsi embarquer les profils/dartsets mais pas leurs images.
  //
  // Pour R2 direct allégé, le clic reste non bloquant : la réplication média
  // continue séparément en arrière-plan et n'est pas réembarquée dans le JSON.
  try {
    const currentStore: any = currentStoreForSnapshot;
    if (currentStore) {
      const mediaSource = {
        ...(currentStore || {}),
        bots: loadStoredBots(),
        dartSets: getAllDartSets(),
        teams: loadStoredTeams(),
      };

      if (opts.includeEmbeddedMedia !== false) {
        // NAS / local / fichier : la copie IndexedDB locale doit être terminée
        // AVANT l’export Media Vault V2. Aucun upload R2 n'est imposé
        // lorsque mediaMirror="skip".
        embeddedMediaCaptureReady = await Promise.race([
          captureStoreUserMedia(mediaSource, { mirrorR2: mediaMirror === "await", mirrorAccount: false }).then(() => true),
          new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 10_000)),
        ]);

        if (mediaMirror === "background") {
          void captureStoreUserMedia(mediaSource, { mirrorR2: true, mirrorAccount: false })
            .catch((mediaMirrorError) => console.warn("[storage] background R2 media mirror incomplete", mediaMirrorError));
        }
      } else if (mediaMirror !== "skip") {
        const job = captureStoreUserMedia(mediaSource, { mirrorR2: true, mirrorAccount: false });
        if (mediaMirror === "await") await job;
        else void job.catch((mediaMirrorError) => console.warn("[storage] background R2 media mirror incomplete", mediaMirrorError));
      }
    }
  } catch (mediaMirrorError) {
    console.warn("[storage] exact R2 media mirror preflight incomplete", mediaMirrorError);
  }
  try {
    // W7 PERF: ne plus JSON.stringify + JSON.parse l'intégralité du snapshot pour
    // créer une copie de travail. Les étapes ci-dessous remplacent leurs blocs
    // avant mutation ; une copie superficielle de l'enveloppe et d'idb suffit.
    const clone: any = {
      ...(dump || {}),
      ...(dump?.idb && typeof dump.idb === "object" ? { idb: { ...dump.idb } } : {}),
      ...(dump?.localStorage && typeof dump.localStorage === "object" ? { localStorage: { ...dump.localStorage } } : {}),
    };

    // DONNÉES DE COMPTE CRITIQUES : copie canonique indépendante des clés
    // IndexedDB/localStorage historiques. Elle garantit le retour des profils
    // locaux, préférences, bots, dartsets, galeries et compétitions sur un nouvel appareil.
    try {
      clone.portableAccountData = await exportPortableAccountData({
        currentStore: currentStoreForSnapshot,
        tournaments: snapshotTournaments,
        mediaAlreadyCaptured: embeddedMediaCaptureReady,
      });
    } catch (portableError) {
      console.warn("[storage] portable account data export skipped", portableError);
    }

    // ORGANISATIONS / PARTENARIATS : le compte collectif vit en grande partie
    // dans Supabase et n’était jusque-là pas présent dans les snapshots. On
    // archive désormais l’organisation, ses équipes, événements, membres,
    // compétitions, communications, cotisations, partenaires, fédérations et
    // installations. Le snapshot R2 premium devient donc une vraie copie de
    // secours du workspace organisation, en plus de la persistance Supabase.
    try {
      const ownerId = String(getStorageUser() || "").trim();
      if (ownerId) {
        const { exportOrganizationsBackupSnapshot } = await import("../organizations/organizationBackup");
        report(82, "Archivage local des organisations…");
        const organizationData = await exportOrganizationsBackupSnapshot(ownerId, { remote: false });
        if (organizationData && organizationData.organizations.length) clone.organizationData = organizationData;
      }
    } catch (organizationError) {
      console.warn("[storage] organization backup export skipped", organizationError);
    }

    // WAVE 4 — MEDIA VAULT V2 : chaque média portable est un asset account-scoped
    // identifié par SHA-256. Contrairement au coffre V1, aucun plafond arbitraire
    // de 500 entrées / 14 M caractères n'est appliqué au snapshot V2.
    // Les nouveaux snapshots ne dupliquent plus les pixels dans userMediaFallbacks.
    if (opts.includeEmbeddedMedia !== false) {
      report(84, "Migration locale des médias vers Media Vault V2…");
      try {
        const requiredMediaKeys = collectRequiredMediaKeysFromSnapshot(clone);
        await migrateLegacyUserMediaFallbackToV2({
          keys: requiredMediaKeys,
          onProgress: (completed, total) => {
            if (total > 0) report(84 + Math.round((completed / total) * 2), `Indexation Media Vault V2 : ${completed}/${total}`);
          },
        });
        report(87, "Contrôle et archivage des assets Media Vault V2…");
        const mediaVaultV2 = await exportMediaVaultV2Snapshot({
          ownerUserId: String(getStorageUser() || "").trim() || null,
          requiredKeys: requiredMediaKeys,
          onProgress: (completed, total) => {
            if (total > 0) report(87 + Math.round((completed / total) * 3), `Archivage Media Vault V2 : ${completed}/${total}`);
          },
        });
        // Une référence média ancienne/manquante ne doit plus empêcher la sauvegarde
        // de TOUTES les données du compte. On la signale dans le Manifest comme
        // sauvegarde dégradée. En revanche un SHA/asset réellement corrompu reste fatal.
        if (mediaVaultV2.summary.missingRequiredRefs.length > 0) {
          console.warn(`[storage] Media Vault V2 dégradé : ${mediaVaultV2.summary.missingRequiredRefs.length} référence(s) média absente(s). Les données principales restent sauvegardables.`);
        }
        if (mediaVaultV2.summary.integrityErrors.length > 0) {
          const err: any = new Error(
            `Media Vault V2 corrompu : ${mediaVaultV2.summary.integrityErrors.length} erreur(s) d’intégrité.`,
          );
          err.code = "MEDIA_VAULT_V2_INTEGRITY";
          throw err;
        }
        if (mediaVaultV2.summary.assets > 0 || mediaVaultV2.summary.refs > 0) clone.mediaVaultV2 = mediaVaultV2;
      } catch (mediaV2Error: any) {
        console.warn("[storage] Media Vault V2 export failed", mediaV2Error);
        const err: any = mediaV2Error instanceof Error ? mediaV2Error : new Error(String(mediaV2Error || "Media Vault V2 export failed"));
        err.code = err.code || "MEDIA_VAULT_V2_EXPORT";
        throw err;
      }
    }

    // AVATARS R2 FAILOVER : les profils du store ne conservent volontairement
    // plus les gros base64. On ajoute donc au snapshot cloud un bloc séparé de
    // miniatures compactes (192px), utilisable même si le NAS est hors ligne.
    if (opts.includeAvatarFallbacks !== false) {
      report(91, "Préparation des avatars de secours…");
      try {
        const currentStore: any = currentStoreForSnapshot;
        const avatarFallbacks = await buildAvatarFallbackSnapshot(
          Array.isArray(currentStore?.profiles) ? currentStore.profiles : []
        );
        if (Object.keys(avatarFallbacks.profiles || {}).length > 0) {
          clone.avatarFallbacks = avatarFallbacks;
        }
      } catch (avatarError) {
        console.warn("[storage] avatar R2 fallback export skipped", avatarError);
      }
    }

    if (clone?.store && typeof clone.store === "object") {
      clone.store = sanitizeStoreForCloud(clone.store);
    }
    if (clone?.data && typeof clone.data === "object") {
      clone.data = sanitizeStoreForCloud(clone.data);
    }

    if (clone?.idb && typeof clone.idb === "object") {
      for (const [key, value] of Object.entries(clone.idb as Record<string, any>)) {
        const rawKey = String(key || "");
        const isStoreLikeKey = rawKey === STORE_KEY || rawKey === scopedStorageKey(STORE_KEY) || /(^|[:/])store(?::[^:/]+)?$/.test(rawKey);
        if (isStoreLikeKey && value && typeof value === "object") {
          (clone.idb as Record<string, any>)[rawKey] = sanitizeStoreForCloud(value);
        }
      }
    }

    // Toutes les nouvelles sauvegardes portent explicitement leur propriétaire.
    // Le coordinateur peut ainsi refuser sans ambiguïté un fichier d'un autre compte.
    const ownerId = String(getStorageUser() || "").trim();
    // W8 RELEASE GATE INTER-APPAREILS : signature portable incluse dans chaque
    // nouveau snapshot. Elle permet de vérifier PC ↔ Android sans dépendre des
    // révisions IndexedDB locales.
    clone.releaseGate = buildCrossDeviceReleaseManifest((clone as any)?.history?.rows || {});
    report(96, "Construction du manifeste d’intégrité V2…");
    clone.backupManifest = await buildBackupManifestV2(clone, ownerId || null);
    if (clone.backupManifest?.status === "invalid") {
      const err: any = new Error(`Snapshot invalide : ${(clone.backupManifest?.warnings || []).slice(0, 6).join(" ")}`);
      err.code = "BACKUP_MANIFEST_INVALID";
      throw err;
    }

    report(100, "Snapshot local prêt.");
    // La taille exacte sera calculée une seule fois par createCanonicalBackupArtifact
    // lors de la sérialisation réellement nécessaire. Ne pas stringify une seconde
    // fois le snapshot uniquement pour la télémétrie de performance.
    try { finishPerf({ ok: true, count: Object.keys((clone as any)?.history?.rows || {}).length }); } catch {}
    return clone;
  } catch (err) {
    console.warn("[storage] exportCloudSnapshot sanitize failed", err);
    try { finishPerf({ ok: false, detail: String((err as any)?.message || err || "snapshot failed") }); } catch {}
    const code = String((err as any)?.code || "");
    if (code === "MEDIA_VAULT_V2_INTEGRITY" || code === "MEDIA_VAULT_V2_EXPORT" || code === "BACKUP_MANIFEST_INVALID") throw err;
    return dump;
  }
  } finally {
    endFreezeOperation(__freezeOp);
  }
}

export async function importCloudSnapshot(dump: CloudSnapshot, opts?: CloudSnapshotImportOptions): Promise<CloudSnapshotImportReport> {
  const restoreOperationId = `restore:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`;
  const finishRestorePerf = beginBackupPerfStep("restore", "import-total", { operationId: restoreOperationId, meta: { mode: opts?.mode ?? "replace" } });
  const __freezeOp = beginFreezeOperation("storage.importCloudSnapshot", { mode: opts?.mode ?? "replace" });
  const mode = opts?.mode ?? "replace";
  const report = opts?.onProgress || (() => {});
  const yieldIfNeeded = createCooperativeYielder(10);
  let portableReport: PortableAccountRestoreReport | null = null;
  let runtimeRefreshed = false;
  let excludedAdministrativeHistoryIds: string[] = [];
  let unreadableHistoryIds: string[] = [];
  let recoveredHistoryIds: string[] = [];
  let incidentLocalRows: any[] = [];
  let incidentArchiveRows: any[] = [];
  let stagingCleanup: (() => Promise<void>) | null = null;
  dump = unwrapNasSnapshotPayload(dump) as any;
  try { sessionStorage.setItem("dc_cloud_restore_in_progress_v2", "1"); } catch {}

  try {
    // WAVE 7 — les nouveaux backups passent d'abord par une zone de staging
    // indépendante. L'artefact est relu depuis IndexedDB, décompressé et son
    // SHA-256 est vérifié avant que le moindre nettoyage local ne puisse avoir lieu.
    if (isCanonicalBackupArtifact(dump)) {
      report(0, "Staging et vérification SHA-256 de la sauvegarde…");
      const staged = await stageCanonicalBackupArtifact(dump, {
        expectedOwnerUserId: String(getStorageUser() || "").trim() || null,
      });
      dump = staged.snapshot as any;
      stagingCleanup = staged.cleanup;
    }
    // WAVE 1 — un snapshot V2 invalide est refusé AVANT tout nuke/écriture.
    // Les snapshots historiques sans manifeste restent compatibles et seront
    // migrés plus tard par les importeurs legacy dédiés.
    const manifestValidation = validateBackupManifestV2(dump);
    if (!manifestValidation.ok) {
      throw new Error(`Snapshot invalide : ${manifestValidation.errors.join(" ")}`);
    }
    if (manifestValidation.warnings.length > 0 && !manifestValidation.legacy) {
      console.warn("[storage] Manifest V2 warnings", manifestValidation.warnings);
    }

    // WAVE 4 : valider SHA-256 + références du Media Vault V2 AVANT tout nuke.
    // Un backup dont les pixels sont corrompus ne doit jamais effacer le coffre
    // local sain puis découvrir le problème seulement à 65 % de la restauration.
    if ((dump as any)?.mediaVaultV2 || (dump as any)?.media_vault_v2) {
      report(0, "Contrôle d’intégrité Media Vault V2…");
      const requiredMediaKeys = collectRequiredMediaKeysFromSnapshot(dump);
      const presentRefs = (dump as any)?.mediaVaultV2?.refs && typeof (dump as any).mediaVaultV2.refs === "object"
        ? new Set(Object.keys((dump as any).mediaVaultV2.refs))
        : new Set<string>();
      const requiredPresent = requiredMediaKeys.filter((key) => presentRefs.has(key));
      const missingRequired = requiredMediaKeys.filter((key) => !presentRefs.has(key));
      const mediaValidation = await validateMediaVaultV2Snapshot(dump, {
        ownerUserId: String(getStorageUser() || "").trim() || null,
        requiredKeys: requiredPresent,
      });
      if (!mediaValidation.ok) {
        throw new Error(`Media Vault V2 invalide : ${mediaValidation.errors.slice(0, 8).join(" ")}`);
      }
      if (missingRequired.length) console.warn(`[storage] Restore Media Vault V2 dégradé : ${missingRequired.length} référence(s) optionnelle(s) absente(s).`);
    }

    const trainingArchive = validateTrainingArchiveSnapshot(dump?.idb?.[TRAINING_ARCHIVE_BACKUP_KEY], getStorageUser(), dump?.localStorage || {});
    if (trainingArchive && (mode === "merge" || trainingArchiveOwner() !== trainingArchive.ownerUserId)) throw new Error("TRAINING archive requires authoritative restore in the active account namespace");
    if (mode === "replace" && !HISTORY_INCIDENT_LOCAL_ONLY) {
      report(1, "Nettoyage sécurisé de l’ancien état local…");
      await nukeAll();
      await clearMediaVaultV2ForOwner(String(getStorageUser() || "").trim() || null).catch(() => undefined);
      clearLocalStorageDc();
      resetAvatarCacheRuntime({ clearPersistent: true });
      await yieldIfNeeded(true);
    } else if (mode === "smart-replace") {
      report(1, "Comparaison avec l’état déjà présent sur cet appareil…");
      await yieldIfNeeded(true);
    }

    if (HISTORY_INCIDENT_LOCAL_ONLY && mode !== "merge") {
      incidentLocalRows = await listCanonicalHistoryV4({ includeDeleted: false });
      if ((dump as any)?.history?.rows) {
        // The archive was validated above; enrich a new in-memory copy only.
        // No archive, server or original snapshot is modified.
        const recovery = await recoverIncidentHistoryCopies((dump as any).history, {
          nas: opts?.incidentRecoverNasCopies === true,
          progress: (done, total) => report(2, `Recherche des copies individuelles NAS : ${done}/${total}`),
        });
        recoveredHistoryIds = recovery.recoveredIds;
        dump = { ...dump, history: recovery.dump } as any;
        const inventory = prepareIncidentHistoryRows((dump as any).history);
        unreadableHistoryIds = inventory.unreadableHistoryIds;
        if (unreadableHistoryIds.length && !Object.keys(inventory.rows).length) {
          throw new Error(`Aucune partie lisible dans cet historique : ${unreadableHistoryIds.join(", ")}. Import annulé avant écriture.`);
        }
      }
    }
    report(4, "Restauration du stockage et de l’historique…");
    const finishCoreImportPerf = beginBackupPerfStep("restore", "storage-history", { operationId: restoreOperationId });
    await importAll(dump, {
      historyReplace: mode !== "merge",
      onProgress: (progress, message) => report(4 + Math.round(progress * 0.56), message),
    });
    finishCoreImportPerf({ ok: true, count: Object.keys((dump as any)?.history?.rows || {}).length });
    await yieldIfNeeded(true);

    // Contrôle structurel immédiat : une restauration complète ne doit jamais
    // annoncer 118 parties si seulement 87 ont réellement été réinjectées dans
    // l'IndexedDB History. En mode replace/smart-replace, le snapshot est
    // autoritaire ; on retente une fois puis on bloque explicitement si le compte
    // reste différent.
    if (mode !== "merge") {
      const incomingRowsObject = (dump as any)?.history?.rows && typeof (dump as any).history.rows === "object"
        ? (dump as any).history.rows
        : null;
      const incomingIds = incomingRowsObject
        ? Object.values<any>(incomingRowsObject)
            .map((row: any) => String(row?.id || row?.matchId || "").trim())
            .filter(Boolean)
        : [];
      if (incomingRowsObject) {
        report(61, `Vérification des ${incomingIds.length} partie(s) restaurée(s)…`);
        const incidentInventory = HISTORY_INCIDENT_LOCAL_ONLY ? prepareIncidentHistoryRows((dump as any).history) : null;
        excludedAdministrativeHistoryIds = incidentInventory?.excludedAdministrativeIds || [];
        unreadableHistoryIds = incidentInventory?.unreadableHistoryIds || [];
        if (unreadableHistoryIds.length) report(61, `Historique : ${unreadableHistoryIds.length} entrée(s) illisible(s) dans la source ; récupération des autres parties.`);
        const incomingRows = Object.values<any>(incidentInventory?.rows || incomingRowsObject);
        if (HISTORY_INCIDENT_LOCAL_ONLY) incidentArchiveRows = incomingRows;
        if (excludedAdministrativeHistoryIds.length) report(61, `Historique : ${excludedAdministrativeHistoryIds.length} résultat(s) administratif(s) hors parties jouées.`);
        const parityFailed = (p: ReturnType<typeof compareHistoryRowSets>) => HISTORY_INCIDENT_LOCAL_ONLY
          ? p.missingIds.length > 0 || p.missingFinishedIds.length > 0
          : !p.idsEqual || !p.finishedIdsEqual;
        let restoredRows = await listCanonicalHistoryV4({ includeDeleted: false });
        let parity = compareHistoryRowSets(incomingRows, restoredRows);
        if (parityFailed(parity)) {
          console.warn("[storage] history restore ID-set mismatch; retry authoritative import", {
            expected: parity.expected.activeIdsHash,
            actual: parity.actual.activeIdsHash,
            missing: parity.missingIds.slice(0, 12),
            extra: parity.extraIds.slice(0, 12),
          });
          await importHistoryDump((dump as any).history, { replace: true, preserveExisting: false });
          restoredRows = await listCanonicalHistoryV4({ includeDeleted: false });
          parity = compareHistoryRowSets(incomingRows, restoredRows);
        }
        if (parityFailed(parity)) {
          const missing = parity.missingIds.slice(0, 8).join(", ") || "—";
          const extra = parity.extraIds.slice(0, 8).join(", ") || "—";
          throw new Error(
            `Restauration historique incomplète : hash attendu ${parity.expected.activeIdsHash}, obtenu ${parity.actual.activeIdsHash}; ` +
            `IDs manquants [${missing}] ; IDs en trop [${extra}].`,
          );
        }
      }
    }

    // Les alias d'identité doivent exister AVANT le rebuild Stats. Sur un téléphone
    // vierge, le registre WAVE 2 n'existe pas encore alors que l'historique contient
    // encore les anciens IDs usr_*/UUID. Sans ce bootstrap, l'index est correct mais
    // rangé sous l'ancien ID : Stats détaillé retrouve Ninja, Home affiche 0.
    await registerIdentityAliasesFromSnapshotForStats(dump);
    await yieldIfNeeded(true);

    // Ne pas reconstruire Stats ici : les profils portables et leurs alias ne sont
    // pas encore restaurés. Un rebuild à cet endroit rangeait correctement les
    // matchs, mais parfois sous l'ancien ID usr_* ; Home et Profil lisaient ensuite
    // le nouvel ID canonique. La reconstruction finale est faite après normalisation.
    await yieldIfNeeded(true);

  // WAVE 4 : réhydrate d'abord le coffre V2 vérifié, puis garde l'importeur V1
  // uniquement pour les sauvegardes historiques et les médias encore legacy.
  try {
    const finishMediaImportPerf = beginBackupPerfStep("media", "restore-local-media", { operationId: restoreOperationId });
    if ((dump as any)?.mediaVaultV2 || (dump as any)?.media_vault_v2) {
      const mediaV2Report = await importMediaVaultV2Snapshot(dump, {
        ownerUserId: String(getStorageUser() || "").trim() || null,
        onProgress: (completed, total, message) => {
          const ratio = total > 0 ? completed / total : 1;
          report(62 + Math.round(ratio * 10), message);
        },
      });
      if (!mediaV2Report.ok) throw new Error(mediaV2Report.errors.slice(0, 8).join(" "));
    }
    // Compat anciens snapshots : scanne aussi les profils/dartsets directement
    // lorsque le bloc V2 n'existait pas encore.
    await importUserMediaFromSnapshot(dump, {
      onProgress: (completed, total, message) => {
        const ratio = total > 0 ? completed / total : 1;
        report(72 + Math.round(ratio * 4), message);
      },
    });
    finishMediaImportPerf({ ok: true });
  } catch (mediaError) {
    console.warn("[storage] user media restore failed", mediaError);
    throw mediaError;
  }
  await yieldIfNeeded(true);

  // AVATARS R2 FAILOVER : réhydrate immédiatement le cache local des avatars
  // depuis le bloc compact embarqué dans le snapshot Cloudflare R2.
  report(77, "Restauration des avatars et données de compte…");
  try {
    importAvatarFallbackSnapshot((dump as any)?.avatarFallbacks || (dump as any)?.avatar_fallbacks || null);
  } catch (avatarError) {
    console.warn("[storage] avatar R2 fallback import skipped", avatarError);
  }
  await yieldIfNeeded(true);

  // BLOC CANONIQUE DES DONNÉES DE COMPTE : restaure explicitement les
  // catégories que les anciens snapshots pouvaient laisser vides.
  try {
    report(80, "Restauration des profils, bots, dartsets et équipes…");
    const finishPortablePerf = beginBackupPerfStep("restore", "profiles-bots-dartsets-teams", { operationId: restoreOperationId });
    portableReport = await restorePortableAccountData(
      (dump as any)?.portableAccountData || (dump as any)?.portable_account_data || null,
      {
        onProgress: (value, message) => report(80 + Math.round(Math.max(0, Math.min(100, value)) * 0.07), message),
        authoritative: mode !== "merge",
      },
    );
    finishPortablePerf({ ok: portableReport?.ok !== false, count: Number(portableReport?.restored?.profiles || 0), detail: portableReport?.errors?.length ? `${portableReport.errors.length} avertissement(s)` : undefined });
  } catch (portableError) {
    console.warn("[storage] portable account data import skipped", portableError);
    portableReport = {
      ok: false,
      expected: emptyPortableCounts(),
      restored: emptyPortableCounts(),
      errors: [String((portableError as any)?.message || portableError)],
      restoredAt: new Date().toISOString(),
    };
  }
  await yieldIfNeeded(true);

  // ✅ Important: le cloud peut contenir des doublons (ex: plusieurs profils locaux
  // clonés depuis le profil online). On nettoie systématiquement après import
  // pour éviter que l'UI "Profils locaux" explose.
  try {
    report(88, "Contrôle et normalisation des profils locaux…");
    await normalizeLocalProfilesInStore();
  } catch (err) {
    console.warn("[storage] normalizeLocalProfilesInStore failed", err);
  }
  await yieldIfNeeded(true);

  // ALIGNEMENT FINAL V132 : les profils et alias sont maintenant dans leur état
  // définitif. Rejouer le bootstrap d'identité puis reconstruire UNE SEULE source
  // Stats depuis History V4 garantit que Home / Profils / Centre Stats utilisent
  // exactement les mêmes matchs et le même joueur canonique sur PC et Android.
  report(90, "Alignement final Historique / Profils / Statistiques…");
  await registerIdentityAliasesFromSnapshotForStats(dump);
  try {
    const bridge = await import("./statsBridge");
    try { bridge.clearStatsIndexCache?.(); } catch {}
    const statsMod = await import("./stats/rebuildStatsFromHistory");
    await statsMod.refreshStatsIndexFromHistoryNow({ persist: true, reason: "restore-profile-identity-finalized" });
    try { bridge.clearStatsIndexCache?.(); } catch {}
  } catch (statsRestoreError) {
    console.error("[storage] final stats rebuild after profile restore failed", statsRestoreError);
    throw statsRestoreError;
  }

  // Release Gate seulement APRES l'alignement des identités. Pour une restauration
  // autoritaire, un écart persistant History/Stats bloque explicitement le succès.
  if (mode !== "merge") {
    report(91, "Contrôle final History / Stats / appareil…");
    const localReleaseGate = await assertLocalDataIntegrityReleaseGate({ repairStats: true });
    // The local History/Stats integrity check above still applies. In incident
    // mode the earlier verified subset is the contract, not exact equality with
    // an older archive (which would reject every additional local match).
    if (!HISTORY_INCIDENT_LOCAL_ONLY) assertCrossDeviceReleaseManifest((dump as any)?.releaseGate, localReleaseGate);
    else {
      const finalRows = await listCanonicalHistoryV4({ includeDeleted: false });
      for (const required of [incidentLocalRows, incidentArchiveRows]) {
        const check = compareHistoryRowSets(required, finalRows);
        if (check.missingIds.length || check.missingFinishedIds.length) {
          throw new Error("Restauration incomplète : des parties locales ou restaurées manquent au contrôle final.");
        }
      }
    }
  }
  await yieldIfNeeded(true);

  // ✅ CRITIQUE : restaurer les DartSets / Bots exactement là où l’UI lit réellement
  report(92, "Activation des collections restaurées…");
  const { dartSets, activeId } = extractDartSetsFromSnapshot(dump);
  if (dartSets) {
    // Ne jamais réécraser les dartsets déjà hydratés avec la copie brute du
    // snapshot. C'était la cause des cartes restaurées sans leur photo.
    if (Array.isArray(dartSets) && dartSets.length) mergeDartSetsFromAccountSync(dartSets);
    await yieldIfNeeded(true);
  }
  if (activeId) writeActiveDartSetIdToLocalStorage(activeId);

  const { bots } = extractBotsFromSnapshot(dump);
  const portableBots = ((dump as any)?.portableAccountData || (dump as any)?.portable_account_data)?.bots;
  if (Array.isArray(bots) && (!Array.isArray(portableBots) || !portableBots.length)) {
    try {
      if (safeJsonStringify(loadStoredBots()) !== safeJsonStringify(bots)) {
        restoreBotsFromSnapshot(bots as any[], { protectEmpty: true });
      }
    } catch (e) {
      console.warn("[storage] restore bots from snapshot failed", e);
    }
  }

  const { teams } = extractTeamsFromSnapshot(dump);
  if (Array.isArray(teams)) {
    try {
      // Dernière activation des équipes : ne jamais réécrire la copie brute/sanitisée
      // après avoir restauré le coffre média, sinon les logos disparaissent au reboot.
      const currentTeams = loadStoredTeams();
      const sourceTeams = Array.isArray(currentTeams) && currentTeams.length ? currentTeams : teams;
      const beforeTeams = loadStoredTeams();
      const afterTeams = mergeAccountTeamsPreservingOrganizations(beforeTeams, sourceTeams as any[]);
      if (safeJsonStringify(beforeTeams) !== safeJsonStringify(afterTeams)) {
        saveStoredTeams(afterTeams);
      }
      try { window.dispatchEvent(new Event("dc-teams-updated")); } catch {}
      try { window.dispatchEvent(new Event("dc:teams-changed")); } catch {}
    } catch (e) {
      console.warn("[storage] restore teams from snapshot failed", e);
    }
  }
  await yieldIfNeeded(true);
  report(97, "Vérification finale et mise à jour de l’application…");
  portableReport = await revalidatePortableRestoreReport(portableReport);
  await yieldIfNeeded(true);
  runtimeRefreshed = await refreshRuntimeStoreAfterRestore("cloud-snapshot-import").catch(() => false);

  // Une sauvegarde restaurée (Drive / NAS / SD / fichier / R2) devient le nouvel
  // état du compte. On force donc la réplication légère Supabase + médias R2 du
  // compte AVANT de rendre la main. Ce bridge est indépendant du transport backup.
  report(99, HISTORY_INCIDENT_LOCAL_ONLY ? "Restauration locale terminée. Synchronisation suspendue." : "Restauration locale terminée. Synchronisation du compte différée…");
  if (!HISTORY_INCIDENT_LOCAL_ONLY && !opts?.localOnly && portableReport?.ok !== false) try {
    const forceSync = typeof window !== "undefined" ? (window as any).__forceAccountOwnedSyncNow : null;
    if (typeof forceSync === "function") {
      // Ne jamais bloquer la restauration locale sur le réseau. Le backup vient
      // d'être validé localement ; la réplication compte reprend en arrière-plan.
      void Promise.resolve(forceSync({ reason: `restore:${mode}` }))
        .catch((syncError: any) => console.warn("[storage] account sync after restore deferred", syncError));
    } else if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("dc:account-owned-force-sync", {
        detail: { reason: `restore:${mode}` },
      }));
    }
  } catch (syncError) {
    console.warn("[storage] account sync after restore deferred", syncError);
  }

  report(100, "Import local terminé. Données restaurées disponibles.");
  try { finishRestorePerf({ ok: true, count: Object.keys((dump as any)?.history?.rows || {}).length }); } catch {}
  } finally {
    try { await stagingCleanup?.(); } catch {}
    try { sessionStorage.removeItem("dc_cloud_restore_in_progress_v2"); } catch {}
    // La réplication distante ne doit jamais ralentir l'import local. Elle repart
    // seulement APRES libération du verrou de restauration.
    if (!HISTORY_INCIDENT_LOCAL_ONLY && !opts?.localOnly && portableReport?.ok !== false) try {
      if (typeof window !== "undefined") {
        window.setTimeout(() => {
          try {
            window.dispatchEvent(new CustomEvent("dc:account-owned-force-sync", {
              detail: { reason: `restore-post-local:${mode}` },
            }));
          } catch {}
        }, 1800);
      }
    } catch {}
    endFreezeOperation(__freezeOp);
  }
  return { mode, portable: portableReport, runtimeRefreshed, excludedAdministrativeHistoryIds, unreadableHistoryIds, recoveredHistoryIds, archivedCompactCount: incidentArchiveRows.filter(r => r.historyArchiveDetail === "compact").length, archivedCheckpointCount: incidentArchiveRows.filter(r => r.historyArchiveDetail === "checkpoint").length, verifiedHistorySourceCount: HISTORY_INCIDENT_LOCAL_ONLY && mode !== "merge" ? incidentArchiveRows.length : undefined };
}

// ------------------------------------------------------------
// Normalisation profils locaux (post-import / pre-push)
// ------------------------------------------------------------

function scoreProfileCompleteness(p: any): number {
  let s = 0;
  const keys = ["name", "country", "avatarUrl", "surname", "firstName", "birthDate", "city", "phone"];
  for (const k of keys) if (p?.[k]) s += 1;
  return s;
}

function isOnlineShadowProfile(p: any): boolean {
  const id = String(p?.id ?? "");
  // Seul le préfixe historique online: identifie de façon certaine un miroir.
  // Les champs source/origin/isOnlineMirror ont été posés à tort sur de vrais
  // profils locaux dans certaines anciennes versions et ne doivent plus les
  // faire disparaître pendant une restauration.
  return id.startsWith("online:");
}

async function normalizeLocalProfilesInStore(): Promise<void> {
  const raw = await idbGet<ArrayBuffer | Uint8Array | string>(scopedStorageKey(STORE_KEY));
  if (raw == null) return;

  const txt = await decompressGzip(raw as any);
  const store = safeJsonParse<any | null>(txt, null);
  if (!store) return;

  const arr = Array.isArray(store?.profiles) ? [...store.profiles] : [];

  // 1) retire les "online" du tableau local
  const locals = arr
    .filter((p) => !isOnlineShadowProfile(p))
    .map(normalizeRestoredLocalProfileMarkers);

  // 2) dédoublonne par id
  const byId = new Map<string, any>();
  for (const p of locals) {
    const id = String(p?.id ?? "");
    if (!id) continue;
    const prev = byId.get(id);
    if (!prev) {
      byId.set(id, p);
    } else {
      // garde la version la plus "complète"
      const keep = scoreProfileCompleteness(p) >= scoreProfileCompleteness(prev) ? p : prev;
      byId.set(id, keep);
    }
  }

  // 3) Ne jamais fusionner par signature/nom. En revanche, WAVE 2 nous donne
  // une preuve forte pour les anciens profils techniques : si leur id est un
  // alias explicite d'un profil canonique déjà présent, on peut retirer cette
  // fiche technique sans toucher aux parties historiques qui gardent leur id.
  const dedupedById = Array.from(byId.values());
  const accountUserId = String(getStorageUser() || "").trim() || null;
  const canonicalIds = new Set(dedupedById.map((p: any) => String(p?.id || "").trim()).filter(Boolean));

  // Les vieux backups contiennent déjà des preuves fortes dans privateInfo
  // (canonicalLocalProfileId / linkedLocalProfileIds / accountUserId). Un téléphone
  // vierge n'a toutefois pas encore le registre WAVE 2. On le reconstruit ici à
  // partir de CES LIENS EXPLICITES uniquement — jamais à partir du nom.
  for (const profile of dedupedById) {
    const pi: any = profile?.privateInfo || profile?.private_info || {};
    const canonicalId = String(pi?.canonicalLocalProfileId || profile?.canonicalLocalProfileId || "").trim();
    if (!canonicalId || !canonicalIds.has(canonicalId)) continue;
    const canonicalProfile = dedupedById.find((candidate: any) => String(candidate?.id || "").trim() === canonicalId) || profile;
    try {
      registerCanonicalIdentity({
        accountUserId,
        canonicalProfileId: canonicalId,
        profile: canonicalProfile,
        legacyProfileIds: [
          ...(String(profile?.id || "").trim() && String(profile?.id || "").trim() !== canonicalId ? [String(profile.id).trim()] : []),
          ...(Array.isArray(pi?.linkedLocalProfileIds) ? pi.linkedLocalProfileIds : []),
        ],
        accountIds: [
          pi?.accountUserId,
          pi?.onlineUserId,
          ...(Array.isArray(pi?.linkedAccountIds) ? pi.linkedAccountIds : []),
        ].filter(Boolean),
      });
    } catch {}
  }
  const cleaned = dedupedById.filter((p: any) => {
    const pid = String(p?.id || "").trim();
    if (!pid) return false;
    const resolved = resolveCanonicalProfileIdFromAlias(pid, accountUserId);
    return !(resolved && resolved !== pid && canonicalIds.has(resolved));
  });

  // 4) sécurise l'activeProfileId et remappe un ancien alias technique vers son
  // canonique si celui-ci vient d'être restauré.
  const activeId = String(store?.activeProfileId ?? "").trim();
  const resolvedActiveId = activeId ? resolveCanonicalProfileIdFromAlias(activeId, accountUserId) : "";
  if (resolvedActiveId && cleaned.some((p: any) => String(p?.id || "") === resolvedActiveId)) {
    store.activeProfileId = resolvedActiveId;
  } else if (activeId && !cleaned.some((p) => String(p?.id) === activeId)) {
    store.activeProfileId = cleaned[0]?.id ?? null;
  }

  store.profiles = cleaned;

  const outTxt = safeJsonStringify(store);
  if (outTxt === txt) {
    writeProfilesSafetyCache(store);
    return;
  }
  const scopedKey = scopedStorageKey(STORE_KEY);
  const outRaw = await persistPayloadForKey(scopedKey, outTxt);
  await idbSet(scopedKey, outRaw);
  try { await idbSet(STORE_KEY, await persistPayloadForKey(STORE_KEY, outTxt)); } catch {}
  lastSavedStoreJsonByScope.set(scopedKey, outTxt);
  lastSavedStoreJsonByScope.set(STORE_KEY, outTxt);
  writeProfilesSafetyCache(store);
  invalidateLoadStoreBurstCache(getActiveStoreScopeKey());
}

export async function nukeAll(): Promise<void> {
  await drainPendingStoreWrites();
  try {
    await idbClear();
  } catch (err) {
    console.error("[storage] nukeAll error:", err);
  }
}

/* ============================================================
   ✅ WIPE TOTAL LOCAL (pour SIGNED_OUT / changement de compte)
   - Clear IndexedDB (store principal)
   - Clear toutes les clés localStorage dc_ / dc-
   - Supprime aussi la clé legacy darts-counter-store-v3
============================================================ */
export async function wipeAllLocalData(): Promise<void> {
  try {
    await nukeAll();
  } catch {}
  try {
    await clearMediaVaultV2All();
  } catch {}

  try {
    clearLocalStorageDc();
  } catch {}

  try {
    localStorage.removeItem(scopedLegacyStoreKey());
  } catch {}

  // par sécurité, retire aussi l'auth online éventuelle (si présente)
  try {
    localStorage.removeItem("dc_online_auth_supabase_v1");
  } catch {}
}

/* ============================================================
   Compat simple appSnapshot.ts (sync wrappers)
============================================================ */
export function exportAllLocalData(): any {
  try {
    return {
      localStorage: exportLocalStorageDc(),
      legacyStore: safeJsonParse(localStorage.getItem(scopedLegacyStoreKey()), null),
    };
  } catch {
    return { localStorage: {}, legacyStore: null };
  }
}

export function importAllLocalData(data: any): void {
  try {
    if (data?.localStorage) importLocalStorageDc(data.localStorage);
  } catch {}
  try {
    if (data?.legacyStore != null) localStorage.setItem(scopedLegacyStoreKey(), safeJsonStringify(data.legacyStore));
  } catch {}
}

/* ---------- Migration utilitaire ---------- */
export async function migrateFromLocalStorage(keys: string[]) {
  for (const k of keys) {
    const raw = localStorage.getItem(k);
    if (raw == null) continue;

    try {
      const parsed = safeJsonParse(raw, null);
      if (parsed !== null) {
        await setKV(k, parsed);
      } else {
        await idbSet(k, raw);
      }
    } catch {
      try {
        await idbSet(k, raw);
      } catch {}
    }

    try {
      localStorage.removeItem(k);
    } catch {}
  }
}

/* ============================================================
   RESET COMPLET : garder uniquement le profil actif (sans stats)
============================================================ */
export async function nukeAllKeepActiveProfile(): Promise<void> {
  const journalScope = captureIncrementalJournalScope();
  await drainPendingStoreWrites();
  if (!isIncrementalJournalScopeCurrent(journalScope)) return;
  let activeProfile: Profile | null = null;

  try {
    const raw = await idbGet<ArrayBuffer | Uint8Array | string>(scopedStorageKey(STORE_KEY));
    if (raw != null) {
      const txt = await decompressGzip(raw as any);
      const parsed = safeJsonParse<Store | null>(txt, null);

      const activeId = (parsed as any)?.activeProfileId ?? null;
      if (activeId) {
        const prof = parsed?.profiles?.find((p) => p.id === activeId) || null;
        activeProfile = prof ? { ...prof } : null;
      }
    }
  } catch (err) {
    console.warn("[storage] unable to load existing store before reset", err);
  }

  if (!isIncrementalJournalScopeCurrent(journalScope)) return;
  try {
    await idbClear();
  } catch (err) {
    console.warn("[storage] idbClear error during reset", err);
  }

  if (!isIncrementalJournalScopeCurrent(journalScope)) return;
  try {
    localStorage.removeItem(scopedLegacyStoreKey());
  } catch {}

  if (activeProfile) {
    const cleanProfile: Profile = { ...activeProfile };

    const newStore: Store = {
      profiles: [cleanProfile],
      activeProfileId: cleanProfile.id,
      selfStatus: "online",
    } as Store;

    try {
      const payload = await compressGzip(safeJsonStringify(newStore));
      if (!isIncrementalJournalScopeCurrent(journalScope)) return;
      const scopeKey = scopedStorageKey(STORE_KEY);
      await idbSet(scopeKey, payload);
      lastSavedStoreJsonByScope.delete(scopeKey);
      void recordIncrementalChange({ entityType: "profile", entityId: cleanProfile.id, payload: cleanProfile, updatedAt: Date.now() }, journalScope);
      void recordIncrementalChange({ entityType: "store_meta", entityId: "main", payload: { activeProfileId: cleanProfile.id }, updatedAt: Date.now() }, journalScope);
    } catch (err) {
      console.warn("[storage] unable to write minimal store after reset", err);
    }
  }
}
