import { HISTORY_INCIDENT_LOCAL_ONLY } from "./historyIncidentMode";
import { beginUniversalSync, endUniversalSync, recordAccountSignal, signalUniversalSync, UNIVERSAL_SYNC_REQUEST } from "./universalSyncStatus";
import { createGameSlotSync } from "./gameSlotAccountSync";
import { GAME_SLOT_DOCUMENT, GAME_SLOT_EVENT } from "./gameSlotStorage";
import { createHistoryLiveSync } from "./historyLiveAccountSync";
import { LIVE_HISTORY_DOCUMENT, LIVE_HISTORY_EVENT, liveRecord, stableLiveJSON, isGlobalLiveCandidate } from "./historyLiveSyncPolicy";
import { readAccountLiveCheckpoint, applyAccountLiveCheckpoint } from "./historyV4";
import { getX01CriticalCheckpoint } from "./x01CriticalCheckpoint";
import { createDartsDraftAccountSync, DARTS_DRAFT_DOCUMENT } from "./dartsDraftAccountSync";
import { DARTS_DRAFT_MODES, DARTS_DRAFT_CHANGE_EVENT, DARTS_DRAFT_SYNC_EVENT, type DartsDraftMode } from "./dartsMatchDrafts";
import { isP7TrainingKey, reconcileTrainingValues, trainingAcknowledgements } from "./trainingSyncPolicy";
import { listHistoryV4Tombstones } from "./historyV4";
import { historySyncDecision, historySyncDeletion, historySyncEligible, HISTORY_SYNC_MAX_BYTES } from "./historySyncPolicy";
import { normalizePrivateTeams, preserveTeamImageCache } from "./teamSyncPolicy";
import { startPrivateMediaSync } from "./privateMediaSync";
import { mergePrivateCollection, collectionItems, collectionItemRevision, type PrivateCollection } from "./accountCollectionMerge";
import { readCollectionDeletions, rememberCollectionDeletions } from "./accountCollectionDeletions";
import { readProfileDeletions, rememberProfileDeletions, filterDeletedProfiles } from "./localProfileReconcile";
// ============================================================
// src/lib/accountOwnedSync.ts
// Synchro privée multi-appareils des données appartenant au compte.
//
// Principe :
// - auth.uid() est le propriétaire canonique.
// - Supabase ne reçoit que les métadonnées JSON privées (RLS owner-only).
// - Les images lourdes restent dans le coffre média IndexedDB/R2 existant.
// - History est la source de vérité des stats ; l'index stats reste un cache.
// - Les changements locaux sont poussés en Realtime, avec refresh focus/online
//   et polling de secours comme pour le profil du compte.
// ============================================================

import { supabase, isSupabaseRestCircuitOpen, isSupabaseTransientUnavailableError, supabaseRestRetryAfterMs } from "./supabaseClient";
import { History, ACCOUNT_HISTORY_LOCAL_CHANGE_EVENT, type SavedMatch } from "./history";
import { loadBots, restoreBotsFromSnapshot, hasExplicitlyEmptyBots } from "./bots";
import { isOfficialBotId } from "./officialBots";
import { loadTeams, saveTeams, type TeamEntity } from "./petanqueTeamsStore";
import { getAllDartSets, mergeDartSetsFromAccountSync, hasExplicitlyEmptyDartSets, type DartSet } from "./dartSetsStore";
import { AVATAR_GALLERY_EVENT, readAvatarGallery, writeAvatarGallery, type AvatarGalleryItem } from "./avatarGallery";
import { scheduleStatsIndexRefresh } from "./stats/rebuildStatsFromHistory";
import {
  ORGANIZATION_WORKSPACE_EVENT,
  loadOrganizationWorkspace,
  saveOrganizationWorkspace,
  type OrganizationWorkspace,
} from "../organizations/organizationWorkspace";
import {
  ACCOUNT_MEDIA_SYNCED_EVENT,
  botAvatarMediaKey,
  captureStoreUserMedia,
  reconcileReferencedPrivateMedia,
  dartSetMainMediaKey,
  dartSetThumbMediaKey,
  galleryItemMediaKey,
  profileAvatarMediaKey,
  resolveUserMediaFallback,
  teamCoverMediaKey,
  teamLogoMediaKey,
} from "./userMediaFallback";
import { ACCOUNT_LOCAL_STORAGE_MUTATION_EVENT, getStorageUser } from "./storage";
import { accountScopedLocalStorageKey, getAccountScopeId } from "./accountScope";
import { collectCanonicalEntityMediaRefs } from "../data/canonicalEntityStores";
import { accountOwnedTeams, mergeAccountTeamsPreservingOrganizations } from "../data/organizationDataBoundary";
import { readAuthoritativeRestorePending, sealAuthoritativeRestore } from "./restoreAuthority";
import { shouldAttemptRemoteWork } from "./offlineFirstRuntime";
import { getBoundAccountProfileId } from "./canonicalAccountProfile";
import { startCompetitionAccountSync, COMPETITION_SYNC_STATUS_EVENT } from "./tournaments/competitionAccountSync";

export const ACCOUNT_OWNED_STORE_MUTATED_EVENT = "dc:account-owned-store-mutated";
export const ACCOUNT_OWNED_SYNC_STATUS_EVENT = "dc:account-owned-sync-status";
export const ACCOUNT_OWNED_FORCE_SYNC_EVENT = "dc:account-owned-force-sync";
export const ACCOUNT_OWNED_SYNC_CYCLE_EVENT = "msc:account-owned-sync-cycle";

const TABLE = "account_sync_documents";
const DEFAULT_DOCUMENT_ID = "default";
const LOCAL_DEBOUNCE_MS = 420;
const HISTORY_BATCH_SIZE = 10;
const REVISION_KEY = "mss_account_owned_sync_revisions_v1";
const STATS_SOURCE_OWNER_KEY = "mss_account_stats_sources_owner_v1";
const STATS_SOURCE_MIRROR_KEY = "mss_account_stats_sources_mirror_v1";

const DOC = {
  profiles: "local_profiles",
  bots: "bots",
  teams: "teams",
  gallery: "avatar_gallery",
  dartSets: "dart_sets",
  statsIndex: "stats_index",
  statsSources: "stats_sources",
  organizationWorkspace: "organization_workspace",
  historyMatch: "history_match",
} as const;

type DocumentType = (typeof DOC)[keyof typeof DOC];

type SyncRow = {
  owner_user_id: string;
  document_type: DocumentType | string;
  document_id: string;
  payload: any;
  client_updated_at: number;
  deleted_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

type StartOptions = {
  userId: string;
  getProfiles: () => any[];
  applyLocalProfiles: (profiles: any[]) => void | Promise<void>;
};

type RevisionMap = Record<string, number>;

type Cleanup = () => void;

const STATS_SOURCE_EXACT_KEYS = new Set([
  "dc_training_hits_v1",
  "dc_training_sessions_v1",
  "dc_training_x01_full_v1",
  "dc_training_x01_stats_v1",
  "dc_training_clock_stats_v1",
  "dc_training_clock_sessions_v1",
  "dc_training_stats_v2",
  "dc_training_stats_v1",
  "dc_training_sessions_v3",
  "dc_training_group_sessions_v4",
  "babyfoot_league_store_v1",
]);
// W2 SINGLE SOURCE: per-sport match histories no longer travel in stats_sources.
 // History V4/history_match is their only cross-device authority. These legacy
 // keys remain local derived caches or one-time migration inputs.
const STATS_SOURCE_PREFIXES = [] as const;

function dispatchAccountStatus(detail: any) {
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(ACCOUNT_OWNED_SYNC_STATUS_EVENT, { detail }));
    }
  } catch {}
}

function cleanId(v: unknown): string {
  return String(v ?? "").trim();
}

function toTimestamp(v: any): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim()) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n;
    const d = Date.parse(v);
    if (Number.isFinite(d)) return d;
  }
  return 0;
}

function itemTimestamp(item: any): number {
  return Math.max(
    toTimestamp(item?.updatedAt),
    toTimestamp(item?.updated_at),
    toTimestamp(item?.avatarUpdatedAt),
    toTimestamp(item?.createdAt),
    toTimestamp(item?.created_at),
  );
}

function isInlineImage(value: any): boolean {
  return typeof value === "string" && /^data:image\//i.test(value.trim());
}

function isSensitiveKey(key: string): boolean {
  const k = String(key || "").toLowerCase();
  return /(^|_)(password|passwd|secret|access_token|refresh_token|authorization|pkce|code_verifier)($|_)/.test(k);
}

function sanitizeUnicodeScalarString(input: string): string {
  const s = String(input || "");
  let out = "";
  for (let i = 0; i < s.length; i += 1) {
    const code = s.charCodeAt(i);
    // PostgreSQL json/jsonb refuse les surrogates UTF-16 orphelins et U+0000.
    if (code === 0) { out += "\uFFFD"; continue; }
    if (code >= 0xD800 && code <= 0xDBFF) {
      const next = i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
      if (next >= 0xDC00 && next <= 0xDFFF) {
        out += s[i] + s[i + 1];
        i += 1;
      } else {
        out += "\uFFFD";
      }
      continue;
    }
    if (code >= 0xDC00 && code <= 0xDFFF) { out += "\uFFFD"; continue; }
    out += s[i];
  }
  return out;
}

function cloudSafe(value: any, depth = 0, seen?: WeakSet<object>): any {
  if (depth > 28) return null;
  if (value == null) return value;
  if (typeof value === "string") {
    if (isInlineImage(value)) return null;
    return sanitizeUnicodeScalarString(value);
  }
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "boolean") return value;
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "function" || typeof value === "symbol" || typeof value === "undefined") return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof Blob !== "undefined" && value instanceof Blob) return null;

  const refs = seen || new WeakSet<object>();
  if (typeof value === "object") {
    if (refs.has(value)) return null;
    refs.add(value);
  }

  if (Array.isArray(value)) {
    return value.map((entry) => cloudSafe(entry, depth + 1, refs));
  }

  if (typeof value === "object") {
    const out: Record<string, any> = {};
    for (const [key, raw] of Object.entries(value)) {
      if (isSensitiveKey(key)) continue;
      const safeKey = sanitizeUnicodeScalarString(key);
      const cleaned = cloudSafe(raw, depth + 1, refs);
      if (cleaned !== undefined) out[safeKey] = cleaned;
    }
    return out;
  }
  return null;
}

function stableStringify(value: any): string {
  const sort = (v: any): any => {
    if (Array.isArray(v)) return v.map(sort);
    if (!v || typeof v !== "object") return v;
    const out: Record<string, any> = {};
    for (const key of Object.keys(v).sort()) out[key] = sort(v[key]);
    return out;
  };
  try { return JSON.stringify(sort(value)); } catch { return ""; }
}

function fingerprint(value: any): string {
  const s = stableStringify(value);
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${s.length}:${(h >>> 0).toString(16)}`;
}

function revisionStorageKey(userId: string): string {
  return accountScopedLocalStorageKey(REVISION_KEY, userId);
}

function readRevisions(userId: string): RevisionMap {
  try {
    const raw = localStorage.getItem(revisionStorageKey(userId));
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeRevisions(userId: string, value: RevisionMap): void {
  try { localStorage.setItem(revisionStorageKey(userId), JSON.stringify(value)); } catch {}
}

function revisionKey(type: string, id = DEFAULT_DOCUMENT_ID): string {
  return `${type}:${id}`;
}

function isCanonicalAccountProfile(profile: any, userId: string): boolean {
  const uid = cleanId(userId);
  if (!uid || !profile) return false;
  const boundProfileId = cleanId(getBoundAccountProfileId(uid));
  const profileId = cleanId(profile?.id);
  // W5 : le binding persistant COMPTE -> MON PROFIL est une preuve suffisante,
  // même si un ancien snapshot a perdu privateInfo.onlineUserId. Sans ce test,
  // le profil canonique pouvait réapparaître dans `local_profiles` et être
  // recréé comme doublon sur un autre appareil.
  if (boundProfileId && profileId === boundProfileId) return true;
  if (profileId === `online:${uid}`) return true;
  const pi = profile?.privateInfo || {};
  if (boundProfileId && cleanId(pi?.canonicalLocalProfileId || pi?.canonicalProfileId) === boundProfileId) return true;
  const ids = [
    profile?.id,
    profile?.onlineUserId,
    profile?.online_user_id,
    profile?.accountUserId,
    profile?.account_user_id,
    profile?.supabaseUserId,
    profile?.userId,
    profile?.user_id,
    pi?.onlineUserId,
    pi?.online_user_id,
    pi?.accountUserId,
    pi?.account_user_id,
    pi?.supabaseUserId,
    pi?.userId,
    pi?.user_id,
    ...(Array.isArray(pi?.linkedAccountIds) ? pi.linkedAccountIds : []),
  ].map(cleanId).filter(Boolean);
  return ids.includes(uid);
}

export function getAccountOwnedLocalProfiles(input: any[], userId: string): any[] {
  return (Array.isArray(input) ? input : [])
    .filter((profile) => profile && !isCanonicalAccountProfile(profile, userId))
    .filter((profile) => !!cleanId(profile?.id));
}

function collectionPayloadItems(payload: any): any[] | null {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object" && Array.isArray(payload.items)) return payload.items;
  return null;
}

function normalizeSyncRow(value: any, expectedUserId: string): SyncRow | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const owner = cleanId(value.owner_user_id);
  const documentType = cleanId(value.document_type);
  const documentId = cleanId(value.document_id || DEFAULT_DOCUMENT_ID) || DEFAULT_DOCUMENT_ID;
  if (!owner || owner != cleanId(expectedUserId) || !documentType || !documentId) return null;
  return {
    ...value,
    owner_user_id: owner,
    document_type: documentType,
    document_id: documentId,
    payload: value.payload ?? {},
    client_updated_at: Number(value.client_updated_at || 0) || 0,
  } as SyncRow;
}

function serializeProfiles(input: any[], userId: string): any[] {
  return getAccountOwnedLocalProfiles(input, userId)
    .map((profile) => {
      const primary = cleanId(profile?.avatarDataUrl || profile?.avatar || profile?.avatarUrl);
      const row = cloudSafe(profile) || {};
      row.id = cleanId(profile?.id);
      row.__syncAvatarMedia = !!(row.id && isInlineImage(primary));
      if (isInlineImage(row.avatarDataUrl)) row.avatarDataUrl = null;
      return row;
    })
    .filter((profile) => cleanId(profile?.id));
}

function serializeBots(): any[] {
  return loadBots()
    .filter((bot: any) => bot && !isOfficialBotId(bot.id) && !bot?.systemBot)
    .map((bot: any) => {
      const primary = cleanId(bot?.avatarDataUrl || bot?.avatar || bot?.avatarUrl);
      const row = cloudSafe(bot) || {};
      row.__syncAvatarMedia = !!(row.id && isInlineImage(primary));
      row.avatarDataUrl = null;
      if (isInlineImage(row.avatar)) row.avatar = null;
      return row;
    });
}

function serializeTeams(): any[] {
  return accountOwnedTeams(loadTeams()).map((team: any) => {
    const row = cloudSafe(team) || {};
    row.__syncLogoMedia = !!(row.id && row.logoMediaKey && !row.logoLibraryId);
    row.__syncCoverMedia = !!(row.id && row.coverMediaKey);
    row.logoDataUrl = null;
    row.coverDataUrl = null;
    row.regionLogoDataUrl = null;
    return row;
  });
}

function serializeGallery(userId: string): any[] {
  return readAvatarGallery(userId).map((item: any) => {
    const src = cleanId(item?.src);
    const row = cloudSafe(item) || {};
    row.__syncMedia = !!(row.id && isInlineImage(src));
    if (isInlineImage(src)) row.src = null;
    return row;
  });
}

function serializeDartSets(): any[] {
  return getAllDartSets()
    .map((set: any) => {
      const id = cleanId(set?.id);
      if (!id) return null;
      const main = cleanId(
        set?.photoDataUrl || set?.imageDataUrl || set?.mainImageDataUrl ||
        set?.dartSetImageDataUrl || set?.mainImageUrl || set?.photoUrl || set?.imageUrl
      );
      const thumb = cleanId(
        set?.photoThumbDataUrl || set?.thumbDataUrl || set?.thumbImageDataUrl ||
        set?.thumbImageUrl || set?.photoThumbUrl
      );
      const row = cloudSafe(set) || {};
      row.id = id;
      row.__syncMainMedia = !!(set?.kind === "photo" || isInlineImage(main));
      row.__syncThumbMedia = !!(set?.kind === "photo" || isInlineImage(thumb) || row.__syncMainMedia);
      row.photoDataUrl = null;
      row.imageDataUrl = null;
      row.mainImageDataUrl = null;
      row.dartSetImageDataUrl = null;
      row.photoThumbDataUrl = null;
      row.thumbDataUrl = null;
      row.thumbImageDataUrl = null;
      return row;
    })
    .filter(Boolean);
}

function mergeById(localInput: any[], remoteInput: any[]): any[] {
  const local = Array.isArray(localInput) ? localInput : [];
  const remote = Array.isArray(remoteInput) ? remoteInput : [];
  const map = new Map<string, any>();
  for (const item of local) {
    const id = cleanId(item?.id);
    if (id) map.set(id, item);
  }
  for (const item of remote) {
    const id = cleanId(item?.id);
    if (!id) continue;
    const prev = map.get(id);
    if (!prev) {
      map.set(id, item);
      continue;
    }
    const localTs = itemTimestamp(prev);
    const remoteTs = itemTimestamp(item);
    // W5 : une égalité ou l'absence de timestamp ne constitue PAS une preuve
    // que le serveur est plus récent. Le local gagne donc les égalités ; le
    // distant ne remplace un objet existant que s'il porte une révision stricte
    // plus récente. Cela protège les modifications faites hors ligne.
    map.set(id, remoteTs > localTs ? { ...prev, ...item } : { ...item, ...prev });
  }
  return Array.from(map.values());
}


async function mapWithConcurrency<T, R>(input: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(input.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, input.length || 1)) }, async () => {
    while (cursor < input.length) {
      const index = cursor++;
      out[index] = await fn(input[index]);
    }
  });
  await Promise.all(workers);
  return out;
}

async function hydrateProfiles(input: any[]): Promise<any[]> {
  return mapWithConcurrency(Array.isArray(input) ? input : [], 4, async (raw: any) => {
    const row = { ...(raw || {}) };
    const id = cleanId(row.id);
    if (id && row.__syncAvatarMedia) {
      const primary = cleanId(row.avatarUrl || row.avatar);
      const recovered = await resolveUserMediaFallback(profileAvatarMediaKey(id), primary, { kind: "profile_avatar", allowR2: true }).catch(() => "");
      if (recovered) {
        row.avatarDataUrl = recovered.startsWith("data:image/") ? recovered : null;
        row.avatarUrl = recovered.startsWith("data:image/") ? row.avatarUrl || null : recovered;
      }
    }
    delete row.__syncAvatarMedia;
    return row;
  });
}

async function hydrateBots(input: any[]): Promise<any[]> {
  return mapWithConcurrency(Array.isArray(input) ? input : [], 4, async (raw: any) => {
    const row = { ...(raw || {}) };
    const id = cleanId(row.id);
    if (id && row.__syncAvatarMedia) {
      const primary = cleanId(row.avatarUrl);
      const recovered = await resolveUserMediaFallback(botAvatarMediaKey(id), primary, { kind: "bot_avatar", allowR2: true }).catch(() => "");
      if (recovered) {
        row.avatarDataUrl = recovered.startsWith("data:image/") ? recovered : null;
        row.avatarUrl = recovered.startsWith("data:image/") ? row.avatarUrl || null : recovered;
        row.avatar = recovered;
      }
    }
    delete row.__syncAvatarMedia;
    return row;
  });
}

async function hydrateGallery(input: any[]): Promise<AvatarGalleryItem[]> {
  const rows = await mapWithConcurrency(Array.isArray(input) ? input : [], 4, async (raw: any) => {
    const row = { ...(raw || {}) };
    const id = cleanId(row.id);
    if (id && (!cleanId(row.src) || row.__syncMedia)) {
      const recovered = await resolveUserMediaFallback(galleryItemMediaKey(id), cleanId(row.src), { kind: "gallery_item", allowR2: true }).catch(() => "");
      if (recovered) row.src = recovered;
    }
    delete row.__syncMedia;
    return row;
  });
  return rows.filter((row: any) => cleanId(row?.id) && cleanId(row?.src)) as AvatarGalleryItem[];
}

async function hydrateDartSets(input: any[]): Promise<DartSet[]> {
  const rows = await mapWithConcurrency(Array.isArray(input) ? input : [], 3, async (raw: any) => {
    const row = { ...(raw || {}) };
    const id = cleanId(row.id);
    if (!id) return row as DartSet;

    if (row.__syncMainMedia) {
      const primary = cleanId(row.mainImageUrl || row.photoUrl || row.imageUrl);
      const recovered = await resolveUserMediaFallback(dartSetMainMediaKey(id), primary, { kind: "dartset_main", allowR2: true }).catch(() => "");
      if (recovered) {
        row.photoDataUrl = recovered;
        row.mainImageUrl = recovered;
      }
    }
    if (row.__syncThumbMedia) {
      const primary = cleanId(row.thumbImageUrl || row.photoThumbUrl);
      const recovered = await resolveUserMediaFallback(dartSetThumbMediaKey(id), primary, { kind: "dartset_thumb", allowR2: true }).catch(() => "");
      if (recovered) {
        row.photoThumbDataUrl = recovered;
        row.thumbImageUrl = recovered;
      }
    }
    delete row.__syncMainMedia;
    delete row.__syncThumbMedia;
    return row as DartSet;
  });
  return rows.filter((row: any) => cleanId(row?.id));
}

function isAccountSyncFinishedMatch(record: any): boolean {
  const status = String(record?.status || "").trim().toLowerCase();
  if (status === "in_progress" || status === "in-progress" || status === "running" || status === "active") return false;
  if (["finished", "done", "ended", "match_end", "completed", "complete"].includes(status)) return true;
  if (record?.winnerId || record?.winner?.id || record?.summary?.winnerId || record?.summary?.finished === true) return true;
  // Une grande partie de l'historique legacy n'avait pas le littéral
  // `finished` (champ vide ou ancien statut). Ces lignes vivent déjà dans
  // History, pas dans le store de reprise : sauf statut explicitement actif,
  // elles sont donc terminées afin de préserver toutes les Stats multi-appareils.
  return status !== "in_progress";
}

function historyUpdatedAt(record: any): number {
  const ts = Math.max(
    toTimestamp(record?.updatedAt),
    toTimestamp(record?.finishedAt),
    toTimestamp(record?.createdAt),
  );
  return ts || 1; // stable fallback for legacy records without timestamps
}

function serializeHistory(record: SavedMatch): any {
  const clean = cloudSafe(record) || {};
  // Les pixels ne sont jamais nécessaires pour recalculer les stats.
  const stripPlayerPixels = (players: any) => {
    if (!Array.isArray(players)) return;
    for (const player of players) {
      if (!player || typeof player !== "object") continue;
      if (isInlineImage(player.avatarDataUrl)) player.avatarDataUrl = null;
      if (isInlineImage(player.avatar)) player.avatar = null;
    }
  };
  stripPlayerPixels(clean.players);
  stripPlayerPixels(clean?.payload?.players);
  stripPlayerPixels(clean?.payload?.state?.players);
  // History.get includes both the decoded and compressed representations.
  // Keep the decoded original; IndexedDB compresses it again on import.
  if (clean.payload && typeof clean.payload === "object") delete clean.payloadCompressed;
  return clean;
}

// P13B: explicit, one-match recovery. Never called by bootstrap or Realtime.
export type HistoryRecoveryCandidate = { id: string; localRevision: number; remoteRevision: number; deletedAt: string; kind: string };
export type HistoryRecoveryScan = { candidates: HistoryRecoveryCandidate[]; total: number; unavailable: number };
const historyRecoveryBusy = new Set<string>();
function historyRecoveryCurrent(owner: string): boolean {
  return !HISTORY_INCIDENT_LOCAL_ONLY && !!owner && getAccountScopeId() === owner && getStorageUser() === owner &&
    sessionStorage.getItem('dc_cloud_restore_in_progress_v2') !== '1' && !readAuthoritativeRestorePending(owner) &&
    shouldAttemptRemoteWork() && !isSupabaseRestCircuitOpen();
}
function assertHistoryRecoveryCurrent(owner: string) {
  if (!historyRecoveryCurrent(owner)) throw new Error('Récupération suspendue : compte, connexion ou restauration.');
}
async function verifyHistoryRecoverySession(owner: string) {
  assertHistoryRecoveryCurrent(owner);
  const session = await supabase.auth.getSession();
  if (session.error || session.data.session?.user.id !== owner) throw new Error('Session non vérifiée.');
  assertHistoryRecoveryCurrent(owner);
}
export async function scanHistoryRecovery(owner: string): Promise<HistoryRecoveryScan> {
  await verifyHistoryRecoverySession(owner);
  const {data,error,count} = await supabase.from(TABLE).select('document_id,client_updated_at,deleted_at',{count:'exact'})
    .eq('owner_user_id',owner).eq('document_type',DOC.historyMatch).not('deleted_at','is',null).order('document_id').limit(1000);
  assertHistoryRecoveryCurrent(owner);
  const rows = data || [];
  if (error || count == null || rows.length !== count || new Set(rows.map(r=>r.document_id)).size !== count || rows.some(r=>!r.document_id || !r.deleted_at || !Number.isSafeInteger(Number(r.client_updated_at)) || Number(r.client_updated_at)<=0)) throw new Error('Inventaire des quarantaines incomplet : aucune récupération proposée.');
  const headers = await History.listFinished();
  const blocked = new Set((await listHistoryV4Tombstones()).map(t=>cleanId(t.id)));
  assertHistoryRecoveryCurrent(owner);
  const local = new Map(headers.filter(historySyncEligible).map(h=>[cleanId(h.id),h]));
  const candidates: HistoryRecoveryCandidate[] = [];
  for (const row of rows) {
    const h = local.get(row.document_id);
    if (!h || blocked.has(row.document_id)) continue;
    candidates.push({id:row.document_id,localRevision:historyUpdatedAt(h),remoteRevision:Number(row.client_updated_at),deletedAt:row.deleted_at,kind:String(h.kind || 'Partie')});
  }
  return {candidates,total:count,unavailable:count-candidates.length};
}
export async function recoverQuarantinedHistory(owner: string, candidate: HistoryRecoveryCandidate): Promise<void> {
  if (historyRecoveryBusy.has(owner)) throw new Error('Une récupération est déjà en cours.');
  historyRecoveryBusy.add(owner);
  try {
    await verifyHistoryRecoverySession(owner);
    const blocked = (await listHistoryV4Tombstones()).some(t=>cleanId(t.id)===candidate.id);
    const full = await History.getCanonicalV4(candidate.id);
    assertHistoryRecoveryCurrent(owner);
    if (blocked || !full || full.id!==candidate.id || (full.matchId && full.matchId!==candidate.id) || !historySyncEligible(full) || full.status!=='finished' || historyUpdatedAt(full)!==candidate.localRevision || !full.payload || typeof full.payload!=='object' || Array.isArray(full.payload) || !Object.keys(full.payload).length) throw new Error('Partie locale absente, modifiée, bloquée ou sans contenu complet. Relance le diagnostic.');
    const payload = serializeHistory(full);
    if (!payload.payload || !Object.keys(payload.payload).length || new TextEncoder().encode(JSON.stringify(payload)).length > HISTORY_SYNC_MAX_BYTES) throw new Error('Partie non publiable : contenu indisponible ou limite de taille.');
    assertHistoryRecoveryCurrent(owner);
    // Compare-and-swap on the exact remote tombstone. Original local revision is
    // preserved: do not fabricate a newer game and override another device.
    const {data,error} = await supabase.rpc('mss_recover_history_p13b', {p_owner:owner,p_id:candidate.id,p_deleted_at:candidate.deletedAt,p_expected_revision:candidate.remoteRevision,p_local_revision:candidate.localRevision,p_payload:payload});
    assertHistoryRecoveryCurrent(owner);
    if (error) throw new Error(/QUOTA/.test(String(error.message))?'Quota atteint : partie locale conservée.':'Récupération non confirmée (migration, réseau ou conflit). Relance le diagnostic.');
    if (data!==true) throw new Error('La quarantaine a changé ou contient encore des données : aucune republication confirmée. Relance le diagnostic.');
  } finally { historyRecoveryBusy.delete(owner); }
}


function isStatsSourceKey(key: string): boolean {
  const k = String(key || "");
  return isP7TrainingKey(k) || STATS_SOURCE_EXACT_KEYS.has(k) || STATS_SOURCE_PREFIXES.some((prefix) => k.startsWith(prefix));
}

function listStatsSourceKeys(): string[] {
  if (typeof localStorage === "undefined") return [];
  const out: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i) || "";
      if (isStatsSourceKey(key)) out.push(key);
    }
  } catch {}
  return Array.from(new Set(out)).sort();
}

function readStatsSources(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of listStatsSourceKeys()) {
    try {
      const value = localStorage.getItem(key);
      if (value != null) out[key] = value;
    } catch {}
  }
  return out;
}

function statsMirrorKey(userId: string): string {
  return accountScopedLocalStorageKey(STATS_SOURCE_MIRROR_KEY, userId);
}

function readStatsMirror(userId: string): Record<string, string> | null {
  try {
    const raw = localStorage.getItem(statsMirrorKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeStatsMirror(userId: string, values: Record<string, string>): boolean {
  try { localStorage.setItem(statsMirrorKey(userId), JSON.stringify(values || {})); return true; } catch { return false; }
}

function applyStatsSourceValues(valuesInput: Record<string, string>, removeMissing = true): void {
  const values = valuesInput && typeof valuesInput === "object" ? valuesInput : {};
  if (removeMissing) {
    for (const key of listStatsSourceKeys()) {
      if (!(key in values)) {
        try { localStorage.removeItem(key); } catch {}
      }
    }
  }
  for (const [key, value] of Object.entries(values)) {
    if (!isStatsSourceKey(key) || typeof value !== "string") continue;
    try { localStorage.setItem(key, value); } catch {}
  }
  try { window.dispatchEvent(new Event("dc-history-updated")); } catch {}
  try { window.dispatchEvent(new Event("dc-training-history-updated")); } catch {}
  try { window.dispatchEvent(new Event("dc-training-group-history-updated")); } catch {}
  try { window.dispatchEvent(new Event("dc-training-stats-updated")); } catch {}
  try { window.dispatchEvent(new Event("mss-training-account-synced")); } catch {}
  try { window.dispatchEvent(new Event("dc-training-plan-updated")); } catch {}
  try { window.dispatchEvent(new Event("storage")); } catch {}
}

function activateStatsSourceNamespace(userId: string): Record<string, string> {
  if (typeof localStorage === "undefined") return {};
  const uid = cleanId(userId);
  if (!uid) return {};
  let owner = "";
  try { owner = cleanId(localStorage.getItem(STATS_SOURCE_OWNER_KEY)); } catch {}

  if (!owner) {
    const current = readStatsSources();
    writeStatsMirror(uid, current);
    try { localStorage.setItem(STATS_SOURCE_OWNER_KEY, uid); } catch {}
    return current;
  }

  if (owner !== uid) {
    // Avant de changer de compte, préserver les anciennes sources brutes dans
    // leur miroir privé. Ensuite seulement charger celles du nouveau UID.
    const previous = readStatsSources();
    if (!writeStatsMirror(owner, previous)) throw new Error("Training namespace: cannot preserve previous account");
    const next = readStatsMirror(uid) || {};
    // Do not change the owner until the previous account has been preserved.
    applyStatsSourceValues(next, true);
    if (fingerprint(readStatsSources()) !== fingerprint(next)) {
      applyStatsSourceValues(previous, true);
      throw new Error("Training namespace: cannot hydrate target account");
    }
    try { localStorage.setItem(STATS_SOURCE_OWNER_KEY, uid); } catch {
      applyStatsSourceValues(previous, true);
      throw new Error("Training namespace: cannot change account owner");
    }
    try { window.dispatchEvent(new Event("mss-training-account-synced")); } catch {}
    return next;
  }

  const current = readStatsSources();
  writeStatsMirror(uid, current);
  return current;
}

export function prepareAccountOwnedLocalNamespaces(userId: string): void {
  const uid = cleanId(userId);
  if (!uid || typeof window === "undefined") return;
  activateStatsSourceNamespace(uid);
}

export function startAccountOwnedDataSync(options: StartOptions): Cleanup {
  const userId = cleanId(options?.userId);
  if (!userId || typeof window === "undefined") return () => {};

  if (HISTORY_INCIDENT_LOCAL_ONLY) {
    dispatchAccountStatus({userId, state: "cloud-paused", action: "history-incident", error: "Synchronisation suspendue : protection des données locales."});
    return () => {};
  }
  const stopCompetitionSync = startCompetitionAccountSync(userId, options.getProfiles);
  beginUniversalSync(userId);
  const emitStatus = (detail:any) => { if (!stopped && getAccountScopeId() === userId) { recordAccountSignal(userId,detail); dispatchAccountStatus({...detail,userId}); } };
  let stopped = false;
  let remoteApplyDepth = 0;
  let tableUnavailable = false;
  let remotePausedUntil = 0;
  let lastTransientNoticeAt = 0;

  const restoreInProgress = () => {
    try { return typeof sessionStorage !== "undefined" && sessionStorage.getItem("dc_cloud_restore_in_progress_v2") === "1"; }
    catch { return false; }
  };
  const remotePaused = () =>
    !shouldAttemptRemoteWork() ||
    restoreInProgress() ||
    Date.now() < remotePausedUntil ||
    isSupabaseRestCircuitOpen();
  const pauseRemote = (error: any, action: string) => {
    const retryMs = Math.max(20_000, supabaseRestRetryAfterMs() || 0);
    remotePausedUntil = Math.max(remotePausedUntil, Date.now() + retryMs);
    emitStatus({ state: "cloud-paused", action, retryAt: remotePausedUntil, error: String(error?.message || error || "Supabase indisponible") });
    if (Date.now() - lastTransientNoticeAt > 30_000) {
      lastTransientNoticeAt = Date.now();
      console.warn(`[account-sync] Supabase indisponible : synchro suspendue ${Math.ceil(retryMs / 1000)}s`, { action, code: error?.code || null });
    }
  };
  let channel: any = null;
  let statsNamespaceReady = false;
  const localTimers = new Map<string, number>();
  const revisions = readRevisions(userId);
  const signatures = new Map<string, string>();
  // Empreinte locale indépendante du réseau. Elle permet de détecter une vraie
  // mutation des profils même lorsque Supabase est hors ligne et que le timer
  // d'upload ne peut pas être armé.
  let localProfilesFingerprint = fingerprint(serializeProfiles(options.getProfiles(), userId));
  // Empêche de retraiter en Realtime nos propres écritures. Sans ce garde, un
  // upsert local peut être reçu par le websocket avant que la Promise Supabase
  // ne rende la main, ce qui déclenchait parfois une réapplication concurrente
  // du Store (et les erreurs `reading length` vues pendant le diagnostic).
  const pendingOutbound = new Map<string, number>();
  const outboundKey = (type: string, id = DEFAULT_DOCUMENT_ID) => revisionKey(type, id);
  const markOutbound = (type: string, id: string, ts: number) => {
    const key = outboundKey(type, id);
    const value = Number(ts || 0);
    pendingOutbound.set(key, value);
    window.setTimeout(() => {
      if (pendingOutbound.get(key) === value) pendingOutbound.delete(key);
    }, 30_000);
  };
  const clearOutbound = (type: string, id: string, ts?: number) => {
    const key = outboundKey(type, id);
    if (ts == null || pendingOutbound.get(key) === Number(ts || 0)) pendingOutbound.delete(key);
  };
  const isOwnRealtimeEcho = (row: SyncRow): boolean => {
    const type = String(row?.document_type || "");
    const id = cleanId(row?.document_id || DEFAULT_DOCUMENT_ID) || DEFAULT_DOCUMENT_ID;
    const ts = Number(row?.client_updated_at || 0) || 0;
    return !!type && !!ts && pendingOutbound.get(outboundKey(type, id)) === ts;
  };

  const persistRevisions = () => writeRevisions(userId, revisions);
  const getRevision = (type: string, id = DEFAULT_DOCUMENT_ID) => Number(revisions[revisionKey(type, id)] || 0) || 0;
  const setRevision = (type: string, id: string, ts: number) => {
    revisions[revisionKey(type, id)] = Math.max(getRevision(type, id), Number(ts || 0) || 0);
    persistRevisions();
  };

  const markLocalProfilesRevisionIfChanged = (profilesInput?: any[]): boolean => {
    if (remoteApplyDepth > 0) return false;
    const payload = serializeProfiles(Array.isArray(profilesInput) ? profilesInput : options.getProfiles(), userId);
    const nextFingerprint = fingerprint(payload);
    if (nextFingerprint === localProfilesFingerprint) return false;
    localProfilesFingerprint = nextFingerprint;
    setRevision(DOC.profiles, DEFAULT_DOCUMENT_ID, Date.now());
    emitStatus({ state: "local-dirty", type: DOC.profiles, userId, at: Date.now() });
    return true;
  };

  const runRemoteApply = async <T>(fn: () => Promise<T> | T): Promise<T> => {
    remoteApplyDepth += 1;
    try { return await fn(); }
    finally { remoteApplyDepth = Math.max(0, remoteApplyDepth - 1); }
  };

  const noteSupabaseError = (error: any, action: string) => {
    const code = String(error?.code || "");
    const msg = String(error?.message || error || "");
    if (code === "42P01" || /account_sync_documents.*does not exist|relation .*account_sync_documents/i.test(msg)) {
      tableUnavailable = true;
      emitStatus({ state: "migration-required", action, error: msg });
      return;
    }
    if (isSupabaseTransientUnavailableError(error)) {
      pauseRemote(error, action);
      return;
    }
    console.warn(`[account-sync] ${action} failed`, error);
    emitStatus({ state: "error", action, error: msg });
  };

  const fetchDocument = async (type: DocumentType, id = DEFAULT_DOCUMENT_ID): Promise<SyncRow | null> => {
    if (stopped || tableUnavailable || remotePaused()) return null;
    const { data, error } = await supabase
      .from(TABLE)
      .select("owner_user_id,document_type,document_id,payload,client_updated_at,deleted_at,created_at,updated_at")
      .eq("owner_user_id", userId)
      .eq("document_type", type)
      .eq("document_id", id)
      .maybeSingle();
    if (error) {
      noteSupabaseError(error, `fetch:${type}`);
      return null;
    }
    return (data as SyncRow | null) || null;
  };

  // P8: separate private live slots, never part of finished History/statistics.
  const isP8Mode = (id: string): id is DartsDraftMode => (DARTS_DRAFT_MODES as readonly string[]).includes(id);
  const p8 = createDartsDraftAccountSync(userId, {
    async closed(id) {
      const {data,error}=await supabase.from(TABLE).select("document_id").eq("owner_user_id",userId).eq("document_type",DOC.historyMatch).eq("document_id",id).maybeSingle();
      if(error){noteSupabaseError(error,"p8-history-check");throw error;} return !!data;
    },
    async read(mode) {
      const {data,error} = await supabase.from(TABLE).select("owner_user_id,document_type,document_id,payload,client_updated_at,deleted_at,updated_at")
        .eq("owner_user_id",userId).eq("document_type",DARTS_DRAFT_DOCUMENT).eq("document_id",mode).maybeSingle();
      if(error){noteSupabaseError(error,"p8-read");throw error;} return data as any;
    },
    async write(mode,raw,previous) {
      if(stopped || remotePaused() || getAccountScopeId()!==userId) throw new Error("P8_SCOPE_CHANGED");
      const ts=Math.max(Date.now(),Number(previous?.client_updated_at||0)+1);
      const row={owner_user_id:userId,document_type:DARTS_DRAFT_DOCUMENT,document_id:mode,payload:{value:raw},client_updated_at:ts,deleted_at:null};
      const result=previous ? await supabase.from(TABLE).update(row as any).eq("owner_user_id",userId).eq("document_type",DARTS_DRAFT_DOCUMENT).eq("document_id",mode).eq("client_updated_at",previous.client_updated_at).eq("updated_at",previous.updated_at).select("owner_user_id,document_type,document_id,payload,client_updated_at,deleted_at,updated_at")
        : await supabase.from(TABLE).insert(row as any).select("owner_user_id,document_type,document_id,payload,client_updated_at,deleted_at,updated_at");
      if(result.error){noteSupabaseError(result.error,"p8-write");throw result.error;}
      if(result.data?.length!==1)throw new Error("P8_CONCURRENT_WRITE"); return result.data[0] as any;
    },
  },()=>!stopped && !tableUnavailable && !remotePaused() && getAccountScopeId()===userId && !readAuthoritativeRestorePending(userId));

  // P8 bis uses a distinct per-match document. No live record enters P6 stats.
  const liveAllowed = () => !stopped && !tableUnavailable && !remotePaused() && getAccountScopeId()===userId && getStorageUser()===userId && !readAuthoritativeRestorePending(userId);
  const liveApplyAllowed = () => liveAllowed() && ["home","games","gameSelect","stats","statsHub","settings","history"].includes(String((window as any).__mscActiveTab || ""));
  const readLocalLive = async (id:string) => {
    if(!liveAllowed())throw Error("P8B_SCOPE_CHANGED");
    const local=await readAccountLiveCheckpoint(id,liveAllowed);
    const row=local.row;
    if(!liveAllowed())throw Error("P8B_SCOPE_CHANGED");
    const critical=row?.kind==="x01" ? await getX01CriticalCheckpoint(id) : null;
    if(!liveAllowed())throw Error("P8B_SCOPE_CHANGED");
    const snapshot=liveRecord(row,critical);
    return {raw:snapshot?stableLiveJSON(snapshot):null,headerTime:local.headerTime,signature:local.signature,closed:local.closed||!!row&&(row.deleted||row.status!=="in_progress"||!snapshot)};
  };
  const p8b=createHistoryLiveSync(userId,{
    local:readLocalLive,
    async closed(id){
      const {data,error}=await supabase.from(TABLE).select("document_id").eq("owner_user_id",userId).eq("document_type",DOC.historyMatch).eq("document_id",id).maybeSingle();
      if(error){noteSupabaseError(error,"p8b-closed");throw error;}return !!data;
    },
    async read(id){
      const {data,error}=await supabase.from(TABLE).select("payload,client_updated_at,updated_at,deleted_at").eq("owner_user_id",userId).eq("document_type",LIVE_HISTORY_DOCUMENT).eq("document_id",id).maybeSingle();
      if(error){noteSupabaseError(error,"p8b-read");throw error;}return data as any;
    },
    async write(id,raw,previous){
      if(!liveAllowed())throw Error("P8B_SCOPE_CHANGED");
      const row={owner_user_id:userId,document_type:LIVE_HISTORY_DOCUMENT,document_id:id,payload:{value:raw},client_updated_at:Math.max(Date.now(),Number(previous?.client_updated_at||0)+1),deleted_at:null};
      const query=supabase.from(TABLE);
      const result=previous?await query.update(row as any).eq("owner_user_id",userId).eq("document_type",LIVE_HISTORY_DOCUMENT).eq("document_id",id).eq("client_updated_at",previous.client_updated_at).eq("updated_at",previous.updated_at).select("payload,client_updated_at,updated_at,deleted_at"):await query.insert(row as any).select("payload,client_updated_at,updated_at,deleted_at");
      if(result.error){noteSupabaseError(result.error,"p8b-write");throw result.error;}
      if(result.data?.length!==1)throw Error("P8B_CONCURRENT_WRITE");return result.data[0] as any;
    },
    async apply(id,value,previous){
      if(!liveApplyAllowed())return false;
      const current=await readLocalLive(id);
      if(!liveApplyAllowed()||current.closed||current.raw!==previous.raw||current.headerTime!==previous.headerTime||current.signature!==previous.signature)return false;
      const applied=await applyAccountLiveCheckpoint(JSON.parse(value),current.headerTime,current.signature,liveApplyAllowed);
      if(applied&&liveAllowed())History.notifyAccountLiveImport();
      return applied;
    }
  },liveAllowed,(id,state,error)=>emitStatus({state:`live-${state}`,type:LIVE_HISTORY_DOCUMENT,id,userId,error,at:Date.now()}));
  let p8bRefresh:Promise<void>|null=null;
  const refreshP8b=()=>{
    if(!liveAllowed())return Promise.resolve();
    if(p8bRefresh)return p8bRefresh;
    p8bRefresh=(async()=>{
      // Paginated metadata only; an absent row never means deletion.
      const ids=new Map<string,number>();
      for(let offset=0;liveAllowed();offset+=200){
        const {data,error}=await supabase.from(TABLE).select("document_id,client_updated_at").eq("owner_user_id",userId).eq("document_type",LIVE_HISTORY_DOCUMENT).order("document_id").range(offset,offset+199);
        if(error){noteSupabaseError(error,"p8b-index");throw error;}
        for(const row of data||[])ids.set(String(row.document_id),Number(row.client_updated_at));
        if(!data||data.length<200)break;
      }
      if(!liveAllowed())return;
      for(const row of await History.listInProgress())if(isGlobalLiveCandidate(row)&&!ids.has(String(row.id)))ids.set(String(row.id),0);
      for(const [id,revision] of ids){if(!liveAllowed())return;await p8b.sync(id,revision);}
      if(liveAllowed())emitStatus({state:"live-observed",type:LIVE_HISTORY_DOCUMENT,id:"index",userId,at:Date.now()});
    })().catch(error=>{if(liveAllowed())emitStatus({state:"live-pending",type:LIVE_HISTORY_DOCUMENT,id:"index",userId,error:String(error?.message||error)});console.warn("[p8b-refresh]",error);}).finally(()=>{p8bRefresh=null;});return p8bRefresh;
  };

  const slotsAllowed=()=>liveAllowed();
  // Never apply remote game/config state while a screen is editing it.
  const slotsApplyAllowed=()=>slotsAllowed()&&["home","games","gameSelect","stats","statsHub","settings","babyfoot_menu","petanque_menu","pingpong_menu","molkky_menu","dice_menu","tossit_menu","foot_menu","petanque.menu"].includes(String((window as any).__mscActiveTab||""));
  const p9slots=createGameSlotSync(userId,{
    async index(){
      const rows:any[]=[];
      for(let offset=0;slotsAllowed();offset+=200){
        const {data,error}=await supabase.from(TABLE).select("document_id,client_updated_at").eq("owner_user_id",userId).eq("document_type",GAME_SLOT_DOCUMENT).order("document_id").range(offset,offset+199);
        if(error){noteSupabaseError(error,"p9-slot-index");throw error;}
        rows.push(...(data||[]));if(!data||data.length<200)break;
      }
      return rows;
    },
    async read(id){
      const {data,error}=await supabase.from(TABLE).select("document_id,payload,client_updated_at,updated_at,deleted_at").eq("owner_user_id",userId).eq("document_type",GAME_SLOT_DOCUMENT).eq("document_id",id).maybeSingle();
      if(error){noteSupabaseError(error,"p9-slot-read");throw error;}return data as any;
    },
    async write(id,payload,previous){
      if(!slotsAllowed())throw Error("P9_SCOPE_CHANGED");
      const row={owner_user_id:userId,document_type:GAME_SLOT_DOCUMENT,document_id:id,payload,client_updated_at:Math.max(Date.now(),Number(previous?.client_updated_at||0)+1),deleted_at:null};
      const query=supabase.from(TABLE);
      const result=previous?await query.update(row as any).eq("owner_user_id",userId).eq("document_type",GAME_SLOT_DOCUMENT).eq("document_id",id).eq("client_updated_at",previous.client_updated_at).eq("updated_at",previous.updated_at).select("document_id,payload,client_updated_at,updated_at,deleted_at"):await query.insert(row as any).select("document_id,payload,client_updated_at,updated_at,deleted_at");
      if(result.error){noteSupabaseError(result.error,"p9-slot-write");throw result.error;}
      if(result.data?.length!==1)throw Error("P9_CONCURRENT_WRITE");return result.data[0] as any;
    }
  },slotsAllowed,slotsApplyAllowed,(key,state,error)=>emitStatus({state:`game-slot-${state}`,type:GAME_SLOT_DOCUMENT,id:key,userId,error,at:Date.now()}));

  const pushDocument = async (type: DocumentType, payload: any, id = DEFAULT_DOCUMENT_ID, explicitTs?: number): Promise<boolean> => {
    if (stopped || tableUnavailable || remotePaused() || remoteApplyDepth > 0) return false;
    if (id === DEFAULT_DOCUMENT_ID && isP3(type)) return syncP3(type);
    const ts = Math.max(Date.now(), Number(explicitTs || 0) || 0);
    // A missing/unhydrated library is not evidence that the user deleted it.
    if (Array.isArray(payload) && payload.length === 0) {
      if (type === DOC.bots && !hasExplicitlyEmptyBots()) return false;
      if (type === DOC.dartSets && !hasExplicitlyEmptyDartSets()) return false;
      if (type === DOC.bots) payload = { items: [], explicitEmpty: true };
    }
    if (type === DOC.profiles && Array.isArray(payload)) {
      const deletions = readProfileDeletions(userId);
      payload = { items: filterDeletedProfiles(payload, deletions).sort((a, b) => String(a.id).localeCompare(String(b.id))), deletions };
    }
    const safePayload = cloudSafe(payload);
    const row = {
      owner_user_id: userId,
      document_type: type,
      document_id: id,
      payload: safePayload ?? {},
      client_updated_at: ts,
      deleted_at: null,
    };
    markOutbound(type, id, ts);
    const { error } = await supabase.from(TABLE).upsert(row as any, { onConflict: "owner_user_id,document_type,document_id" });
    if (error) {
      clearOutbound(type, id, ts);
      noteSupabaseError(error, `push:${type}`);
      return false;
    }
    setRevision(type, id, ts);
    signatures.set(revisionKey(type, id), fingerprint(safePayload));
    emitStatus({ state: "synced", direction: "up", type, id, at: ts });
    return true;
  };

  const historyScopeCurrent = () => !stopped && getAccountScopeId() === userId && getStorageUser() === userId;
  const applyProfilesPayload = async (payload: any) => {
    const rows = collectionPayloadItems(payload);
    if (!rows) return;
    // Un ancien document account_sync peut encore contenir MON PROFIL. Le
    // binding persistant permet de l'écarter avant hydratation, donc aucun clone
    // technique ne peut être réinjecté dans le store React.
    const deletions = rememberProfileDeletions(userId, payload?.deletions);
    const accountOwnedRows = filterDeletedProfiles(getAccountOwnedLocalProfiles(rows, userId), deletions);
    const old = new Map(options.getProfiles().map(p => [String(p?.id), p]));
    const hydrated = await hydrateProfiles(accountOwnedRows);
    if (stopped || remotePaused()) return;
    for (const profile of hydrated) {
      const previous = old.get(String(profile.id));
      if (previous && !profile.avatarDataUrl && !profile.avatarUrl && !profile.avatar) {
        profile.avatarDataUrl = previous.avatarDataUrl;
        profile.avatarUrl = previous.avatarUrl;
        profile.avatar = previous.avatar;
      }
    }
    await options.applyLocalProfiles(hydrated);
    localProfilesFingerprint = fingerprint(serializeProfiles(options.getProfiles(), userId));
  };

  const applyBotsPayload = async (payload: any) => {
    const rows = collectionPayloadItems(payload);
    if (!rows) return;
    const hydrated = await hydrateBots(rows);
    if (stopped || getAccountScopeId() !== userId) return;
    const current = loadBots().filter(bot => !isOfficialBotId(bot.id) && !(bot as any).systemBot);
    const old = new Map(current.map(bot => [String(bot.id), bot]));
    for (const bot of hydrated) {
      const previous = old.get(String(bot.id));
      if (previous && !bot.avatarDataUrl && !bot.avatarUrl && !bot.avatar) {
        bot.avatarDataUrl = previous.avatarDataUrl;
        bot.avatarUrl = previous.avatarUrl;
        bot.avatar = previous.avatar;
      }
    }
    const reconciled = mergePrivateCollection({ items: current, deletions: readCollectionDeletions("bots", userId) }, { items: hydrated, deletions: payload?.deletions });
    if (!restoreBotsFromSnapshot(reconciled.items, { protectEmpty: true, explicitEmpty: payload?.explicitEmpty === true })) throw new Error("BOT local persistence failed");
  };

  const applyTeamsPayload = async (payload: any) => {
    if (!collectionPayloadItems(payload) || stopped || getAccountScopeId() !== userId) return;
    const current = loadTeams();
    const privateRows = normalizePrivateTeams(payload).items;
    // Metadata first: do not wait for image downloads or overwrite a newer local edit.
    const merged = mergePrivateCollection({ items: accountOwnedTeams(current), deletions: readCollectionDeletions("teams", userId) }, { items: privateRows, deletions: payload?.deletions });
    const byId = new Map(current.map(team => [team.id, team]));
    const rows = merged.items.map(row => preserveTeamImageCache(row, byId.get(row.id)));
    const next = mergeAccountTeamsPreservingOrganizations(current, rows as TeamEntity[]);
    saveTeams(next, { remote: true });
    const persisted = new Map(loadTeams().map(team => [team.id, team]));
    if (next.some(team => !persisted.has(team.id) || collectionItemRevision(persisted.get(team.id)) < collectionItemRevision(team))) throw new Error("Teams local persistence failed");
  };

  const applyGalleryPayload = async (payload: any) => {
    const rows = collectionPayloadItems(payload);
    if (!rows) return;
    const hydrated = await hydrateGallery(rows);
    writeAvatarGallery(userId, hydrated);
  };

  const applyDartSetsPayload = async (payload: any) => {
    const rows = collectionPayloadItems(payload);
    if (!rows) return;
    if (stopped || (!rows.length && !Object.keys(payload?.deletions || {}).length)) return;
    // Activate records now. A missing photo or slow R2 download must never
    // keep the entire library empty. The card image resolver remains lazy.
    if (!mergeDartSetsFromAccountSync(rows)) throw new Error("Dartsets local persistence failed");
  };

  // P3 reuses the existing owner-only documents and Realtime channel. All
  // entry points (live, startup, reconnect, restore) share one merge path.
  type P3Type = typeof DOC.profiles | typeof DOC.bots | typeof DOC.dartSets | typeof DOC.teams;
  const isP3 = (type: string): type is P3Type => type === DOC.profiles || type === DOC.bots || type === DOC.dartSets || type === DOC.teams;
  const p3InFlight = new Map<P3Type, Promise<boolean>>();
  const p3Acknowledged = new Map<P3Type, string>();
  const p3SeenRemote = new Map<P3Type, number>();
  const p3Queued = new Set<P3Type>();
  const p3Local = (type: P3Type): PrivateCollection => ({
    items: type === DOC.profiles ? serializeProfiles(options.getProfiles(), userId) : type === DOC.bots ? serializeBots() : type === DOC.teams ? serializeTeams() : serializeDartSets(),
    deletions: type === DOC.profiles ? readProfileDeletions(userId) : readCollectionDeletions(type, userId),
  });
  const p3Normalize = (type: P3Type, payload: any): PrivateCollection => {
    if (type === DOC.teams) return normalizePrivateTeams(payload);
    const raw = collectionItems(payload);
    const items = type === DOC.profiles ? getAccountOwnedLocalProfiles(raw, userId)
      : type === DOC.bots ? raw.filter(b => b?.id && !isOfficialBotId(b.id) && !b.systemBot) : raw;
    return mergePrivateCollection({ items, deletions: payload?.deletions }, null);
  };
  const p3Wire = (type: P3Type, payload: PrivateCollection) => cloudSafe({
    ...payload, ...(type === DOC.bots && !payload.items.length && Object.keys(payload.deletions).length ? { explicitEmpty: true } : {}),
  });
  const p3Fingerprint = (type: P3Type, payload: any) => fingerprint(p3Normalize(type, payload));
  const syncP3 = (type: P3Type): Promise<boolean> => {
    if (stopped || tableUnavailable || remotePaused() || getAccountScopeId() !== userId) return Promise.resolve(false);
    const running = p3InFlight.get(type);
    if (running) { p3Queued.add(type); return running; }
    const task = (async (): Promise<boolean> => {
      // A read failure is NOT a missing document. Do not write after a failed read.
      const { data, error } = await supabase.from(TABLE)
        .select("owner_user_id,document_type,document_id,payload,client_updated_at,deleted_at,created_at,updated_at")
        .eq("owner_user_id", userId).eq("document_type", type).eq("document_id", DEFAULT_DOCUMENT_ID).maybeSingle();
      if (error) { noteSupabaseError(error, `p3-read:${type}`); return false; }
      if (stopped || remotePaused() || getAccountScopeId() !== userId) return false;
      const row = data as SyncRow | null;
      if (row && (!normalizeSyncRow(row, userId) || row.deleted_at || !collectionPayloadItems(row.payload))) {
        emitStatus({ state: "error", action: `p3-invalid:${type}` }); return false;
      }
      const remote = p3Normalize(type, row?.payload);
      const local = p3Normalize(type, p3Local(type));
      const merged = mergePrivateCollection(local, remote);
      const payload = p3Wire(type, merged);
      let observedRevision: number | undefined;
      // No new empty documents; no repeated writes to unchanged collections.
      const needsWrite = row ? (type === DOC.teams && collectionItems(row.payload).some(item => !accountOwnedTeams([item]).length)) || p3Fingerprint(type, payload) !== p3Fingerprint(type, row.payload) : !!(merged.items.length || Object.keys(merged.deletions).length);
      if (needsWrite) {
        const bytes = new TextEncoder().encode(JSON.stringify(payload)).length;
        const oldBytes = row ? new TextEncoder().encode(JSON.stringify(row.payload)).length : 0;
        if (bytes > 1024 * 1024 && bytes >= oldBytes) {
          emitStatus({ state: "error", action: `p3-size-limit:${type}`, error: "Collection exceeds 1 MiB; local changes retained" });
          return false;
        }
        const ts = Math.max(Date.now(), Number(row?.client_updated_at || 0) + 1);
        const write = { owner_user_id: userId, document_type: type, document_id: DEFAULT_DOCUMENT_ID, payload, client_updated_at: ts, deleted_at: null };
        markOutbound(type, DEFAULT_DOCUMENT_ID, ts);
        // CAS against the exact row observed (including server timestamp). No
        // blind upsert, and no new SQL migration. A competing insert/update
        // leaves both devices' data intact; next cycle re-reads and merges.
        const result = row
          ? await supabase.from(TABLE).update(write as any).eq("owner_user_id", userId).eq("document_type", type).eq("document_id", DEFAULT_DOCUMENT_ID).eq("client_updated_at", row.client_updated_at).eq("updated_at", row.updated_at).select("client_updated_at")
          : await supabase.from(TABLE).insert(write as any).select("client_updated_at");
        if (result.error || !result.data?.length) {
          clearOutbound(type, DEFAULT_DOCUMENT_ID, ts);
          if (result.error && result.error.code !== "23505") noteSupabaseError(result.error, `p3-write:${type}`);
          else emitStatus({ state: "local-dirty", type, reason: "revision-conflict", userId });
          return false;
        }
        setRevision(type, DEFAULT_DOCUMENT_ID, ts);
        observedRevision = ts;
      } else if (row) {
        setRevision(type, DEFAULT_DOCUMENT_ID, Number(row.client_updated_at || 0));
        observedRevision = Number(row.client_updated_at || 0);
      }
      if (stopped || remotePaused() || getAccountScopeId() !== userId) return false;
      // Include edits that happened during the request before applying to UI.
      const latest = p3Normalize(type, p3Local(type));
      const reconciled = mergePrivateCollection(latest, merged);
      if (p3Fingerprint(type, latest) !== p3Fingerprint(type, reconciled)) {
        await runRemoteApply(async () => {
          if (type === DOC.profiles) await applyProfilesPayload(reconciled);
          else {
            rememberCollectionDeletions(type, reconciled.deletions, userId);
            if (type === DOC.bots) await applyBotsPayload(p3Wire(type, reconciled));
            else if (type === DOC.teams) await applyTeamsPayload(reconciled);
            else await applyDartSetsPayload(reconciled);
          }
        });
      }
      if (stopped || remotePaused() || getAccountScopeId() !== userId) return false;
      if (observedRevision !== undefined) p3SeenRemote.set(type, observedRevision);
      else p3SeenRemote.delete(type);
      // Only acknowledge the state actually published, not a local edit made
      // while remote hydration or a network request was pending.
      const actual = p3Normalize(type, p3Local(type));
      const publishedById = new Map(merged.items.map(item => [String(item.id), item]));
      const hasNewLocal = actual.items.some(item => !publishedById.has(String(item.id)) || collectionItemRevision(item) > collectionItemRevision(publishedById.get(String(item.id))))
        || Object.entries(actual.deletions).some(([id, stamp]) => stamp > (merged.deletions[id] || 0));
      p3Acknowledged.set(type, p3Fingerprint(type, hasNewLocal ? merged : actual));
      if (hasNewLocal) p3Queued.add(type);
      emitStatus({ state: "synced", type, direction: needsWrite ? "up" : "down", userId, at: Date.now() });
      return true;
    })().catch(error => { noteSupabaseError(error, `p3:${type}`); return false; }).finally(() => {
      p3InFlight.delete(type);
      if (p3Queued.delete(type) && !stopped && !remotePaused()) scheduleLocalPush(type, () => syncP3(type), 800);
    });
    p3InFlight.set(type, task);
    return task;
  };

  // P7: one serialized read/merge/CAS path, including realtime and forced sync.
  const p7BaseKey = accountScopedLocalStorageKey("mss_p7_training_ack_v1", userId);
  let p7InFlight: Promise<boolean> | null = null;
  let p7SeenRemote: number | undefined;
  let p7SeenLocal = "";
  let p7RetryAt = 0;
  const p7Current = () => !stopped && !remotePaused() && getAccountScopeId() === userId && localStorage.getItem(STATS_SOURCE_OWNER_KEY) === userId;
  const p7ReadBase = (): Record<string,string> => {
    try { const base=JSON.parse(localStorage.getItem(p7BaseKey) || "{}"); return base && typeof base==="object" && !Array.isArray(base) ? base : {}; } catch { return {}; }
  };
  const syncP7 = (): Promise<boolean> => {
    if (!p7Current() || tableUnavailable || Date.now() < p7RetryAt) return Promise.resolve(false);
    if (p7InFlight) return p7InFlight;
    p7InFlight = (async () => {
      const {data,error} = await supabase.from(TABLE)
        .select("owner_user_id,document_type,document_id,payload,client_updated_at,deleted_at,created_at,updated_at")
        .eq("owner_user_id",userId).eq("document_type",DOC.statsSources).eq("document_id",DEFAULT_DOCUMENT_ID).maybeSingle();
      if (error) { noteSupabaseError(error,"p7-read"); p7RetryAt=Date.now()+20000; return false; }
      if (!p7Current()) return false;
      const row = data as SyncRow | null;
      if (row && (!normalizeSyncRow(row,userId) || row.deleted_at || !row.payload || typeof row.payload !== "object")) return false;
      const rawRemote = row?.payload?.values ?? row?.payload ?? {};
      if (Array.isArray(rawRemote) || typeof rawRemote !== "object" || !rawRemote) return false;
      // Preserve unknown legacy keys on the server; do not silently truncate.
      const remote = Object.fromEntries(Object.entries(rawRemote).filter(([k,v])=>isStatsSourceKey(k)&&typeof v==="string")) as Record<string,string>;
      const local = readStatsSources();
      const base = readAuthoritativeRestorePending(userId) ? {} : p7ReadBase();
      const merged = reconcileTrainingValues(local,remote,base,fingerprint);
      const payload = {values:{...rawRemote,...merged.upload}};
      const changed = fingerprint(payload.values) !== fingerprint(rawRemote);
      if (changed) {
        const bytes = new TextEncoder().encode(JSON.stringify(payload)).length;
        if (bytes > 4 * 1024 * 1024) {
          p7RetryAt=Date.now()+120000;
          emitStatus({state:"error",action:"p7-size-limit",error:"Training document exceeds 4 MiB; local data retained"}); return false;
        }
        const ts = Math.max(Date.now(),Number(row?.client_updated_at||0)+1);
        const write={owner_user_id:userId,document_type:DOC.statsSources,document_id:DEFAULT_DOCUMENT_ID,payload,client_updated_at:ts,deleted_at:null};
        markOutbound(DOC.statsSources,DEFAULT_DOCUMENT_ID,ts);
        const result = row
          ? await supabase.from(TABLE).update(write as any).eq("owner_user_id",userId).eq("document_type",DOC.statsSources).eq("document_id",DEFAULT_DOCUMENT_ID).eq("client_updated_at",row.client_updated_at).eq("updated_at",row.updated_at).select("client_updated_at")
          : await supabase.from(TABLE).insert(write as any).select("client_updated_at");
        if (result.error || !result.data?.length) {
          clearOutbound(DOC.statsSources,DEFAULT_DOCUMENT_ID,ts);
          if (result.error && result.error.code!=="23505") noteSupabaseError(result.error,"p7-write");
          p7RetryAt=Date.now()+(/MSS_TRAINING_.*QUOTA/.test(String(result.error?.message||""))?120000:20000); return false;
        }
        p7SeenRemote=ts; setRevision(DOC.statsSources,DEFAULT_DOCUMENT_ID,ts);
      } else p7SeenRemote=row ? Number(row.client_updated_at) : undefined;
      if (!p7Current()) return false;
      // Never apply over an edit made while the network request was pending.
      const latest=readStatsSources();
      const nextBase={...base};
      const updates:Record<string,string>={};
      let pending=false;
      for (const k of merged.acknowledged) {
        if (latest[k]!==local[k]) { pending=true; continue; }
        const value=merged.apply[k];
        if (latest[k]!==value) updates[k]=value;
        Object.assign(nextBase,trainingAcknowledgements(k,value,fingerprint));
      }
      await runRemoteApply(()=>{
        if (!p7Current()) return;
        if (Object.keys(updates).length) applyStatsSourceValues(updates,false);
        // A failed local write must not be acknowledged.
        const actual=readStatsSources();
        for (const k of Object.keys(updates)) if (actual[k]!==updates[k]) { delete nextBase[k]; for (const entry of Object.keys(nextBase)) if (entry.startsWith(JSON.stringify([k]).slice(0,-1)+",")) delete nextBase[entry]; pending=true; }
        writeStatsMirror(userId,actual);
        try { localStorage.setItem(p7BaseKey,JSON.stringify(nextBase)); } catch {}
        p7SeenLocal=pending ? "" : fingerprint(actual);
      });
      if (merged.conflicts.length) emitStatus({state:"error",action:"p7-conflict",error:"Training sources diverged; both versions retained",keys:merged.conflicts});
      else emitStatus({state:pending?"local-dirty":"synced",type:DOC.statsSources,userId});
      return !pending && !merged.conflicts.length;
    })().catch(error=>{noteSupabaseError(error,"p7");p7RetryAt=Date.now()+20000;return false;}).finally(()=>{p7InFlight=null;});
    return p7InFlight;
  };

  const applyOrganizationWorkspacePayload = async (payload: any) => {
    const workspace: OrganizationWorkspace = payload?.kind === "organization" && cleanId(payload?.organizationId)
      ? { kind: "organization", organizationId: cleanId(payload.organizationId) }
      : { kind: "personal" };
    saveOrganizationWorkspace(userId, workspace);
  };

  const applyHistoryRow = async (row: SyncRow) => {
    if (!historyScopeCurrent() || restoreInProgress() || cleanId(row.owner_user_id) !== userId) return;
    const id = cleanId(row?.document_id);
    if (!id) return;
    const remoteTs = Number(row?.client_updated_at || 0) || toTimestamp(row?.updated_at);
    if (row?.deleted_at) {
      // Emergency: legacy remote tombstones have no trustworthy user intent.
      // Never turn a remote deletion into a new local user_delete tombstone.
      const local = await History.getCanonicalV4(id);
      if (historyScopeCurrent() && !restoreInProgress() && local) {
        emitStatus({state:"conflict",type:DOC.historyMatch,error:"HISTORY_REMOTE_DELETE_QUARANTINED"});
      }
      return;
    }
    const record = row?.payload && typeof row.payload === "object" ? row.payload as SavedMatch : null;
    if (!record || cleanId((record as any)?.id || (record as any)?.matchId) !== id || ((record as any)?.matchId && cleanId((record as any).matchId) !== id) || !historySyncEligible(record)) return;
    let local = await History.getCanonicalV4(id);
    if (!historyScopeCurrent() || restoreInProgress()) return;
    if (!local && await History.reviveRestoreGapForAccountSync(id)) {
      if (!historyScopeCurrent() || restoreInProgress()) return;
      local = await History.getCanonicalV4(id);
      void scheduleStatsIndexRefresh({ reason: "account-history-gap-recovered", debounceMs: 350, includeNonFinished: false });
    }
    if (!historyScopeCurrent() || restoreInProgress()) return;
    if (local && historySyncEligible(local) && isAccountSyncFinishedMatch(local) && historyUpdatedAt(local) >= remoteTs) return true;
    await History.upsertFromCloud({ ...record, id, matchId: id, updatedAt: Math.max(toTimestamp(record.updatedAt), remoteTs, local && !isAccountSyncFinishedMatch(local) ? historyUpdatedAt(local)+1 : 0) } as SavedMatch, {
      cloudEventId: `account-sync:${id}:${remoteTs || "remote"}`,
      cloudCreatedAt: row?.updated_at || row?.created_at || undefined,
    });
    if (!historyScopeCurrent() || restoreInProgress()) return;
    // Do not acknowledge a tombstone-blocked or rejected import.
    const persisted = await History.getCanonicalV4(id);
    if (!historyScopeCurrent() || restoreInProgress() || !persisted || !historySyncEligible(persisted) || !isAccountSyncFinishedMatch(persisted) || historyUpdatedAt(persisted) < remoteTs) return;
    setRevision(DOC.historyMatch, id, remoteTs);
    void scheduleStatsIndexRefresh({ reason: "account-realtime-history", debounceMs: 350, includeNonFinished: false });
    return true;
  };

  const applyRemoteRow = async (row: SyncRow, force = false) => {
    if (stopped || !row || cleanId(row.owner_user_id) !== userId) return;
    const type = String(row.document_type || "") as DocumentType;
    const id = cleanId(row.document_id || DEFAULT_DOCUMENT_ID) || DEFAULT_DOCUMENT_ID;
    if (id === DEFAULT_DOCUMENT_ID && isP3(type as string)) { await syncP3(type as P3Type); return; }
    const remoteTs = Number(row.client_updated_at || 0) || toTimestamp(row.updated_at);
    if (type === DOC.statsSources) { await syncP7(); return; }
    if (type === DOC.historyMatch) {
      await runRemoteApply(() => applyHistoryRow(row));
      return;
    }
    if (!force && remoteTs && remoteTs <= getRevision(type, id)) return;

    await runRemoteApply(async () => {
      if (row.deleted_at) return;
      if (type === DOC.profiles) await applyProfilesPayload(row.payload);
      else if (type === DOC.bots) await applyBotsPayload(row.payload);
      else if (type === DOC.teams) await applyTeamsPayload(row.payload);
      else if (type === DOC.gallery) await applyGalleryPayload(row.payload);
      else if (type === DOC.dartSets) await applyDartSetsPayload(row.payload);
      else if (type === DOC.statsIndex) {
        // Legacy remote cache: ignored. History rows are the only stats authority.
      }
      else if (type === DOC.organizationWorkspace) await applyOrganizationWorkspacePayload(row.payload);
    });

    setRevision(type, id, remoteTs || Date.now());
    signatures.set(revisionKey(type, id), fingerprint(type === DOC.teams ? accountOwnedTeams(collectionPayloadItems(row.payload) || []) : row.payload));
    emitStatus({ state: "synced", direction: "down", type, id, at: remoteTs || Date.now() });
    if (type === DOC.profiles && !row.deleted_at) scheduleLocalPush(DOC.profiles, pushProfiles);
  };

  const syncCollection = async (
    type: DocumentType,
    getLocal: () => any[] | Promise<any[]>,
    applyMerged: (payload: any[]) => void | Promise<void>,
    sanitizeRemote: (payload: any[]) => any[] = (payload) => payload,
  ) => {
    if (stopped || tableUnavailable || remotePaused()) return;
    if (isP3(type as string)) { await syncP3(type as P3Type); return; }
    const localPayload = await getLocal();
    const remote = await fetchDocument(type);
    if (stopped || tableUnavailable || remotePaused()) return;
    if (!remote) {
      if (type === DOC.profiles) await pushProfiles();
      else await pushDocument(type, localPayload);
      return;
    }
    if (type === DOC.profiles) {
      await runRemoteApply(() => applyProfilesPayload(remote.payload));
      if (stopped || remotePaused()) return;
      setRevision(type, DEFAULT_DOCUMENT_ID, Number(remote.client_updated_at || 0) || toTimestamp(remote.updated_at));
      signatures.set(revisionKey(type), fingerprint(remote.payload));
      await pushProfiles();
      return;
    }
    const remotePayloadRaw = Array.isArray(remote.payload) ? remote.payload : remote?.payload?.items || [];
    const remotePayload = sanitizeRemote(remotePayloadRaw);
    const remotePayloadWasSanitized = fingerprint(remotePayloadRaw) !== fingerprint(remotePayload);
    const localRevision = getRevision(type);
    const remoteRevision = Number(remote.client_updated_at || 0) || toTimestamp(remote.updated_at);

    // An empty local cache with no deletion intent must be hydrated even when
    // its revision counter is newer than the remote collection.
    const emptyWithoutIntent = !localPayload.length && remotePayload.length > 0 && (
      (type === DOC.bots && !hasExplicitlyEmptyBots()) ||
      (type === DOC.dartSets && !hasExplicitlyEmptyDartSets())
    );
    if (type === DOC.dartSets && remotePayload.length && !hasExplicitlyEmptyDartSets()) {
      await runRemoteApply(() => applyMerged(remotePayload));
      const reconciled = await getLocal();
      setRevision(type, DEFAULT_DOCUMENT_ID, remoteRevision || Date.now());
      signatures.set(revisionKey(type), fingerprint(remotePayload));
      if (reconciled.length && fingerprint(reconciled) !== fingerprint(remotePayload)) await pushDocument(type, reconciled);
      return;
    }
    if (localRevision > remoteRevision && !emptyWithoutIntent) {
      await pushDocument(type, localPayload, DEFAULT_DOCUMENT_ID, localRevision);
      return;
    }

    // Première connexion d'un appareil : union par ID pour ne pas perdre ses
    // anciennes données locales, mais le serveur gagne les conflits/égalités.
    if (type === DOC.bots && !remotePayload.length && localPayload.length && remote.payload?.explicitEmpty !== true) {
      // A legacy empty remote document is ambiguous. Preserve and republish the local records.
      await pushDocument(type, localPayload);
      return;
    }
    const merged = localRevision === 0 ? mergeById(localPayload, remotePayload) : remotePayload;
    const applyPayload = type === DOC.bots && remote.payload?.explicitEmpty === true && !merged.length
      ? { items: [], explicitEmpty: true } : merged;
    await runRemoteApply(() => applyMerged(applyPayload as any));
    setRevision(type, DEFAULT_DOCUMENT_ID, remoteRevision || Date.now());
    signatures.set(revisionKey(type), fingerprint(merged));
    if (remotePayloadWasSanitized || fingerprint(merged) !== fingerprint(remotePayload)) {
      // L'union a ajouté des objets locaux absents du compte, ou WAVE 8 a
      // retiré d'anciens objets Organisation du document privé : réécrire
      // immédiatement la version strictement account-owned.
      await pushDocument(type, merged);
    }
  };

  const syncScalarDocument = async (
    type: DocumentType,
    localPayload: any,
    applyRemote: (payload: any) => void | Promise<void>,
    localTimestamp = 0,
  ) => {
    if (stopped || tableUnavailable || remotePaused()) return;
    const remote = await fetchDocument(type);
    if (!remote) {
      await pushDocument(type, localPayload, DEFAULT_DOCUMENT_ID, localTimestamp || Date.now());
      return;
    }
    const remoteTs = Number(remote.client_updated_at || 0) || toTimestamp(remote.updated_at);
    const localRev = Math.max(getRevision(type), Number(localTimestamp || 0) || 0);
    if (localRev > remoteTs) {
      await pushDocument(type, localPayload, DEFAULT_DOCUMENT_ID, localRev);
      return;
    }
    await runRemoteApply(() => applyRemote(remote.payload));
    setRevision(type, DEFAULT_DOCUMENT_ID, remoteTs || Date.now());
    signatures.set(revisionKey(type), fingerprint(remote.payload));
  };

  const pushProfiles = async () => { await syncP3(DOC.profiles); };
  const pushBots = async () => { await syncP3(DOC.bots); };
  const pushTeams = async () => { await syncP3(DOC.teams); };
  const pushGallery = async () => {
    const payload = serializeGallery(userId);
    const sigKey = revisionKey(DOC.gallery);
    const sig = fingerprint(payload);
    if (signatures.get(sigKey) === sig) return;
    await pushDocument(DOC.gallery, payload);
  };

  const pushDartSets = async () => { await syncP3(DOC.dartSets); };
  const pushStatsSources = syncP7;
  const pushOrganizationWorkspace = async () => {
    const payload = loadOrganizationWorkspace(userId);
    const sigKey = revisionKey(DOC.organizationWorkspace);
    const sig = fingerprint(payload);
    if (signatures.get(sigKey) === sig) return;
    await pushDocument(DOC.organizationWorkspace, payload);
  };

  const scheduleLocalPush = (key: string, fn: () => Promise<any>, delay = LOCAL_DEBOUNCE_MS) => {
    if (stopped || remoteApplyDepth > 0) return;
    if ([DOC.profiles,DOC.bots,DOC.teams,DOC.dartSets,DOC.gallery,DOC.statsSources,DOC.organizationWorkspace].includes(key as any)) emitStatus({state:"local-dirty",type:key});
    if (tableUnavailable || remotePaused()) return;
    const existing = localTimers.get(key);
    if (existing != null) window.clearTimeout(existing);
    const timer = window.setTimeout(() => {
      localTimers.delete(key);
      // Le timer a pu être armé juste AVANT le début d'une restauration.
      // Revalider le verrou au moment réel de l'exécution évite qu'un ancien
      // état local parte vers Supabase pendant l'import transactionnel.
      if (stopped || remoteApplyDepth > 0 || remotePaused()) return;
      void fn().catch((error) => console.warn(`[account-sync] local push ${key} failed`, error));
    }, delay);
    localTimers.set(key, timer);
  };

  const fetchAllHistoryRows = async (): Promise<SyncRow[]> => {
    const out: SyncRow[] = [];
    let cursor = "";
    const pageSize = 250;
    while (historyScopeCurrent() && !tableUnavailable && !remotePaused()) {
      // Keyset pagination: an update must not shift other matches between pages.
      let query = supabase.from(TABLE)
        .select("owner_user_id,document_type,document_id,client_updated_at,deleted_at,created_at,updated_at")
        .eq("owner_user_id", userId).eq("document_type", DOC.historyMatch)
        .order("document_id", { ascending: true }).limit(pageSize);
      if (cursor) query = query.gt("document_id", cursor);
      const { data, error } = await query;
      if (error) { noteSupabaseError(error, "history-list"); throw error; }
      if (!historyScopeCurrent()) throw new Error("history_scope_changed");
      const raw = Array.isArray(data) ? data : [];
      const rows = raw.map((candidate: any) => normalizeSyncRow(candidate, userId)).filter(Boolean) as SyncRow[];
      if (rows.length !== raw.length) throw new Error("history_inventory_invalid");
      out.push(...rows);
      if (raw.length < pageSize) return out;
      const next = cleanId(rows[rows.length - 1]?.document_id);
      if (!next || next === cursor) throw new Error("history_inventory_cursor");
      cursor = next;
    }
    throw new Error("history_inventory_incomplete");
  };

  const upsertHistoryRowsResilient = async (rowsInput: any[], action: string): Promise<{ written: number; failedIds: string[] }> => {
    const rows = Array.isArray(rowsInput) ? rowsInput.filter(Boolean) : [];
    // Defence in depth: no destructive History writes during the incident.
    if (rows.some(row => row.deleted_at)) {
      emitStatus({state:"history-pending",type:DOC.historyMatch,error:"HISTORY_DELETE_QUARANTINED"});
      return {written:0, failedIds:rows.map(row=>cleanId(row.document_id))};
    }
    const failed = new Set<string>(rows.map(row => cleanId(row.document_id)));
    let written = 0;
    for (let i = 0; i < rows.length; i += HISTORY_BATCH_SIZE) {
      if (!historyScopeCurrent() || tableUnavailable || remotePaused()) break;
      if (Date.now() < historyQuotaRetryAt && rows.slice(i, i + HISTORY_BATCH_SIZE).some(row => !row.deleted_at)) break;
      const batch = rows.slice(i, i + HISTORY_BATCH_SIZE).map(row => ({
        ...row, document_id: sanitizeUnicodeScalarString(cleanId(row.document_id)), payload: cloudSafe(row.payload) ?? {},
      })).filter(row => {
        if (new TextEncoder().encode(JSON.stringify(row.payload)).length <= HISTORY_SYNC_MAX_BYTES) return true;
        emitStatus({ state: "history-pending", action, id: row.document_id, error: "MSS_HISTORY_ITEM_QUOTA" });
        return false;
      });
      if (!batch.length) continue;
      // Server P6 trigger rejects stale rows atomically. Only returned IDs are acknowledged.
      for (const row of batch) markOutbound(DOC.historyMatch, row.document_id, row.client_updated_at);
      const { data, error } = await supabase.from(TABLE)
        .upsert(batch as any, { onConflict: "owner_user_id,document_type,document_id" })
        .select("document_id,client_updated_at");
      if (error) {
        for (const row of batch) clearOutbound(DOC.historyMatch, row.document_id, row.client_updated_at);
        noteSupabaseError(error, action);
        // A quota rejection must not cause ten additional writes.
        if (/MSS_HISTORY_.*QUOTA/.test(String(error.message || ""))) {
          historyQuotaRetryAt = Date.now() + 300_000;
          emitStatus({ state: "history-pending", action, retryAt: historyQuotaRetryAt, error: String(error.message) });
        }
        break;
      }
      if (!historyScopeCurrent()) break;
      const accepted = new Map((Array.isArray(data) ? data : []).map((r: any) => [cleanId(r.document_id), Number(r.client_updated_at)]));
      for (const row of batch) {
        if (accepted.has(row.document_id) && (row.deleted_at ? accepted.get(row.document_id)! >= Number(row.client_updated_at) : accepted.get(row.document_id) === Number(row.client_updated_at))) {
          failed.delete(row.document_id); written++;
          setRevision(DOC.historyMatch, row.document_id, accepted.get(row.document_id)!);
        } else clearOutbound(DOC.historyMatch, row.document_id, row.client_updated_at);
      }
    }
    return { written, failedIds: [...failed] };
  };

  let historyQuotaRetryAt = 0;
  let historyBootstrapInFlight: Promise<void> | null = null;
  let lastHistoryAttempt = 0;
  const runHistoryBootstrap = async () => {
    if (!historyScopeCurrent() || tableUnavailable || remotePaused()) throw new Error("history_sync_unavailable");
    lastHistoryAttempt = Date.now();
    const remoteRows = await fetchAllHistoryRows();
    const remoteById = new Map(remoteRows.map(row => [cleanId(row.document_id), row]));
    const headers = await History.listFinished();
    const tombstones = await listHistoryV4Tombstones();
    if (!historyScopeCurrent()) throw new Error("history_scope_changed");
    const localHeaderById = new Map(headers.filter(historySyncEligible).map(header => [cleanId(header.id || (header as any).matchId), header]));
    const deletedById = new Map(tombstones.filter(historySyncDeletion).map(t => [cleanId(t.id), t]));
    const pending: any[] = [];
    // Keep local tombstones local. Existing tombstones may have been produced
    // by an older client applying a remote deletion, not by the user.
    const quarantined = remoteRows.filter(row => row.deleted_at && localHeaderById.has(cleanId(row.document_id))).length;
    const locallyBlocked = remoteRows.filter(row => !row.deleted_at && deletedById.has(cleanId(row.document_id)) && !localHeaderById.has(cleanId(row.document_id))).length;
    let unconfirmedPulls = 0;
    const rowsToFetch = remoteRows.filter(row => {
      const id = cleanId(row.document_id);
      const local = localHeaderById.get(id);
      if (row.deleted_at) return false;
      if (deletedById.has(id)) return false;
      return historySyncDecision(local ? historyUpdatedAt(local) : null, Number(row.client_updated_at), false) === "pull";
    });
    for (let i = 0; i < rowsToFetch.length; i += HISTORY_BATCH_SIZE) {
      if (!historyScopeCurrent() || remotePaused()) throw new Error("history_sync_interrupted");
      const batchMeta = rowsToFetch.slice(i, i + HISTORY_BATCH_SIZE);
      const fetched = await Promise.all(batchMeta.map(async meta => {
        if (meta.deleted_at) return meta;
        const row = await fetchDocument(DOC.historyMatch, cleanId(meta.document_id));
        if (!row) throw new Error("history_payload_unavailable");
        return row;
      }));
      await runRemoteApply(async () => {
        for (let j = 0; j < fetched.length; j++) {
          if (!historyScopeCurrent() || remotePaused()) throw new Error("history_sync_interrupted");
          const row = fetched[j], meta = batchMeta[j];
          if (!row || !meta || cleanId(row.document_id) !== cleanId(meta.document_id) || Number(row.client_updated_at) < Number(meta.client_updated_at) || !await applyHistoryRow(row)) unconfirmedPulls++;
        }
      });
    }
    // Re-read each candidate before sending: the initial header may have been deleted/edited during pull.
    let failedCount = 0;
    // No outgoing tombstones: preserve the cloud copy too.
    for (const [id, header] of localHeaderById) {
      if (Date.now() < historyQuotaRetryAt) throw new Error("history_quota_retry_pending");
      if (!historyScopeCurrent() || remotePaused()) throw new Error("history_sync_interrupted");
      if (!id || deletedById.has(id)) continue;
      const remote = remoteById.get(id);
      if (historySyncDecision(historyUpdatedAt(header), remote ? Number(remote.client_updated_at) : null, !!remote?.deleted_at) !== "push") continue;
      const full = await History.getCanonicalV4(id);
      if (!historyScopeCurrent()) throw new Error("history_scope_changed");
      if (!full || !historySyncEligible(full) || !isAccountSyncFinishedMatch(full)) { failedCount++; continue; }
      pending.push({ owner_user_id: userId, document_type: DOC.historyMatch, document_id: id, payload: serializeHistory(full), client_updated_at: historyUpdatedAt(full), deleted_at: null });
      if (pending.length >= HISTORY_BATCH_SIZE) {
        const writes = await upsertHistoryRowsResilient(pending.splice(0), "history-bootstrap-push");
        failedCount += writes.failedIds.length;
        if (Date.now() < historyQuotaRetryAt || remotePaused()) throw new Error("history_sync_pending");
        await new Promise<void>(resolve => setTimeout(resolve, 0));
      }
    }
    if (pending.length) failedCount += (await upsertHistoryRowsResilient(pending, "history-bootstrap-push")).failedIds.length;
    if (failedCount) throw new Error(`History : ${failedCount} partie(s) en attente de synchronisation.`);
    if (unconfirmedPulls) throw new Error(`History : ${unconfirmedPulls} import(s) non confirmés ; aucune suppression propagée.`);
    if (quarantined) throw new Error(`History : ${quarantined} suppression(s) distante(s) mise(s) en quarantaine ; parties locales conservées.`);
    if (!historyScopeCurrent() || remotePaused()) throw new Error("history_sync_interrupted");
    if (rowsToFetch.length) void scheduleStatsIndexRefresh({ reason: "account-history-bootstrap", debounceMs: 500, includeNonFinished: false });
    // A local explicit tombstone does not prevent other collections from finishing.
    return locallyBlocked;
  };
  const bootstrapHistory = (): Promise<void> => {
    if (historyBootstrapInFlight) return historyBootstrapInFlight;
    historyBootstrapInFlight = runHistoryBootstrap().then(locallyBlocked => { if(historyScopeCurrent()) emitStatus(locallyBlocked ? {state:"history-pending",type:DOC.historyMatch,error:`HISTORY_LOCAL_DELETE_QUARANTINED (${locallyBlocked})`} : {state:"synced",type:DOC.historyMatch}); }).catch(error => { if(historyScopeCurrent()) emitStatus({state:"history-pending",type:DOC.historyMatch,error:String(error?.message||error)}); throw error; }).finally(() => { historyBootstrapInFlight = null; });
    return historyBootstrapInFlight;
  };

  const refreshRemoteDocuments = async () => {
    if (stopped || tableUnavailable || remotePaused()) return;
    // Polling de secours = métadonnées seulement. `stats_sources` peut à lui
    // seul approcher 4 Mo : le relire intégralement toutes les 30 s était une
    // source d'egress disproportionnée. Realtime reste instantané ; ce poll ne
    // télécharge un payload que si client_updated_at a réellement changé.
    const { data, error } = await supabase
      .from(TABLE)
      .select("owner_user_id,document_type,document_id,client_updated_at,deleted_at,created_at,updated_at")
      .eq("owner_user_id", userId)
      .neq("document_type", DOC.historyMatch).neq("document_type",LIVE_HISTORY_DOCUMENT).neq("document_type",GAME_SLOT_DOCUMENT);
    if (error) {
      noteSupabaseError(error, "refresh");
      return;
    }
    const p3Refreshed = new Set<P3Type>();
    let p7Found=false;
    const p8Found=new Set<DartsDraftMode>();
    for (const candidate of (Array.isArray(data) ? data : [])) {
      const meta = normalizeSyncRow(candidate, userId);
      if (!meta) continue;
      const type = String(meta.document_type || "") as DocumentType;
      const id = cleanId(meta.document_id || DEFAULT_DOCUMENT_ID) || DEFAULT_DOCUMENT_ID;
      const remoteTs = Number(meta.client_updated_at || 0) || toTimestamp(meta.updated_at);
      if (meta.document_type === DARTS_DRAFT_DOCUMENT && isP8Mode(id)) { p8Found.add(id); if(p8.needsSync(id,remoteTs)) await p8.sync(id); continue; }
      if (type === DOC.statsSources && id === DEFAULT_DOCUMENT_ID) {
        p7Found=true;
        if (remoteTs !== p7SeenRemote || p7SeenLocal !== fingerprint(readStatsSources())) await syncP7();
        continue;
      }
      if (id === DEFAULT_DOCUMENT_ID && isP3(type)) {
        p3Refreshed.add(type);
        if (remoteTs !== p3SeenRemote.get(type) || p3Acknowledged.get(type) !== p3Fingerprint(type, p3Local(type))) await syncP3(type);
        continue;
      }
      if (remoteTs && remoteTs <= getRevision(type, id)) continue;
      const full = await fetchDocument(type, id);
      if (full) await applyRemoteRow(full, false);
    }
    for(const mode of DARTS_DRAFT_MODES) if(!p8Found.has(mode)&&p8.needsSync(mode,0)) await p8.sync(mode);
    if (!p7Found && (p7SeenRemote !== undefined || p7SeenLocal !== fingerprint(readStatsSources()))) await syncP7();
    for (const type of [DOC.profiles, DOC.bots, DOC.dartSets, DOC.teams] as const) {
      if (!p3Refreshed.has(type) && (p3SeenRemote.has(type) || p3Acknowledged.get(type) !== p3Fingerprint(type, p3Local(type)))) await syncP3(type);
    }
  };

  const initialSync = async (cycleOptions: { awaitHistory?: boolean; reason?: string } = {}) => {
    emitStatus({ state: "starting", userId, reason: cycleOptions.reason || "initial" });
    // Avant toute lecture cloud, verrouiller les anciennes sources stats brutes
    // sur le bon compte local (évite compte A -> compte B sur le même téléphone).
    await runRemoteApply(async () => {
      activateStatsSourceNamespace(userId);
      statsNamespaceReady = true;
    });

    // Un restore manuel explicite gagne sur l'ancien cloud. Tant qu'il n'est pas
    // scellé, aucune collection distante ne doit être appliquée localement.
    if (readAuthoritativeRestorePending(userId)) {
      await sealPendingAuthoritativeRestore("initial-sync");
      return;
    }

    const profilesReady = await syncP3(DOC.profiles);
    const dartSetsReady = await syncP3(DOC.dartSets);
    const botsReady = await syncP3(DOC.bots);
    const teamsReady = await syncP3(DOC.teams);
    await syncCollection(DOC.gallery, () => serializeGallery(userId), applyGalleryPayload);

    const trainingReady = await syncP7();
    // Do not block account boot/history on a live-match conflict.
    void p8.all();
    void refreshP8b(); void p9slots.all();
    await syncScalarDocument(DOC.organizationWorkspace, loadOrganizationWorkspace(userId), applyOrganizationWorkspacePayload);

    if (!tableUnavailable && !remotePaused()) {
      emitStatus({ state: profilesReady && dartSetsReady && botsReady && teamsReady && trainingReady ? "ready" : "local-dirty", userId, reason: cycleOptions.reason || "initial" });
      // L'historique peut être volumineux. Au boot on le laisse hors critical path ;
      // au reconnect demandé par l'orchestrateur W6 on l'attend afin de republier
      // aussi les parties terminées hors ligne avant de considérer le cycle repris.
      if (cycleOptions.awaitHistory) {
        await bootstrapHistory();
      } else {
        window.setTimeout(() => { void bootstrapHistory().catch((error) => console.warn("[account-sync] history bootstrap failed", error)); }, 900);
      }
    }
  };

  let syncCycleInFlight: Promise<void> | null = null;
  let queuedHistoryCycle = false;
  const runAccountOwnedSyncCycle = async (cycleOptions: { awaitHistory?: boolean; reason?: string } = {}) => {
    if (cycleOptions.awaitHistory) queuedHistoryCycle = true;
    if (syncCycleInFlight) return syncCycleInFlight;
    syncCycleInFlight = (async () => {
      const awaitHistory = queuedHistoryCycle || cycleOptions.awaitHistory === true;
      queuedHistoryCycle = false;
      await initialSync({ ...cycleOptions, awaitHistory });
    })().finally(() => {
      syncCycleInFlight = null;
      if (queuedHistoryCycle && !stopped && shouldAttemptRemoteWork()) {
        const shouldHistory = queuedHistoryCycle;
        queuedHistoryCycle = false;
        void runAccountOwnedSyncCycle({ awaitHistory: shouldHistory, reason: "queued" });
      }
    });
    return syncCycleInFlight;
  };

  const onStoreMutated = (event: Event) => {
    // App joint le snapshot de profils à l'événement : on ne dépend donc pas du
    // prochain render React pour voir la mutation qui vient juste d'être validée.
    const profilesSnapshot = (event as CustomEvent<any>)?.detail?.profiles;
    // Même hors ligne, mémoriser immédiatement une révision locale. Le push peut
    // attendre ; la preuve que le local est plus récent, elle, ne doit jamais se
    // perdre au redémarrage.
    if (!markLocalProfilesRevisionIfChanged(Array.isArray(profilesSnapshot) ? profilesSnapshot : undefined)) return;
    scheduleLocalPush(DOC.profiles, pushProfiles);
  };
  const onBotsChanged = () => scheduleLocalPush(DOC.bots, pushBots);
  const onTeamsChanged = () => scheduleLocalPush(DOC.teams, pushTeams);
  const onGalleryChanged = (event: Event) => {
    const accountId = cleanId((event as CustomEvent)?.detail?.accountId);
    if (accountId && accountId !== userId) return;
    scheduleLocalPush(DOC.gallery, pushGallery);
  };

  const onDartSetsChanged = () => scheduleLocalPush(DOC.dartSets, pushDartSets);

  const forcePushHistoryReplacement = async () => {
    // Historical name retained for callers. P6: manual sync/restore merges history,
    // never deletes remote-only matches or gives an old backup a fresh revision.
    await bootstrapHistory();
  };

  const collectReferencedAccountMediaKeys = (): Set<string> => {
    const keys = new Set<string>();
    for (const profile of getAccountOwnedLocalProfiles(options.getProfiles(), userId)) {
      const id = cleanId(profile?.id);
      if (id) keys.add(profileAvatarMediaKey(id));
    }
    for (const ref of collectCanonicalEntityMediaRefs({ bots: loadBots(), dartSets: getAllDartSets(), teams: accountOwnedTeams(loadTeams()) })) {
      keys.add(ref.mediaKey);
    }
    for (const item of readAvatarGallery(userId)) {
      const id = cleanId((item as any)?.id || (item as any)?.hash);
      if (id) keys.add(galleryItemMediaKey(id));
    }
    return new Set(Array.from(keys).filter(Boolean));
  };

  const stopPrivateMediaSync = startPrivateMediaSync(userId, collectReferencedAccountMediaKeys);

  const forcePushAllLocalToAccount = async (reason = "manual") => {
    if (stopped || tableUnavailable || remotePaused() || remoteApplyDepth > 0) return;
    emitStatus({ state: "force-sync", direction: "up", userId, reason });

    // D'abord sceller toutes les images restaurées/créées dans le petit coffre
    // média du compte. mirrorR2:false désactive uniquement le BACKUP R2 premium.
    try {
      await captureStoreUserMedia({
        profiles: getAccountOwnedLocalProfiles(options.getProfiles(), userId),
        bots: loadBots().filter(b => !isOfficialBotId(b.id) && !(b as any).systemBot),
        dartSets: getAllDartSets(),
        teams: accountOwnedTeams(loadTeams()),
      }, { mirrorR2: false, mirrorAccount: false });
      // Les snapshots Drive/NAS/SD peuvent contenir un média uniquement dans le
      // coffre IndexedDB séparé. On republie uniquement les médias réellement
      // rattachés au compte courant (plus les petits médias Organisation), jamais
      // les centaines d'orphelins historiques du cache.
      const referencedKeys = collectReferencedAccountMediaKeys();
      const mirrored = await reconcileReferencedPrivateMedia({
        keys: referencedKeys,
        kinds: ["avatar_ai_gallery", "team_logo", "team_cover"],
        concurrency: 1,
      });
      if (mirrored.failed) throw new Error(`Médias privés P4 : ${mirrored.failed} média(s) non synchronisé(s).`);
    } catch (mediaError) {
      console.warn("[account-sync] account media mirror incomplete", mediaError);
      // La synchro JSON/History continue : le prochain focus ou diagnostic pourra
      // reprendre les médias sans bloquer une restauration locale valide.
    }

    const ts = Date.now();
    if (!await syncP3(DOC.profiles) || !await syncP3(DOC.bots)) throw new Error("P3 profiles/bots sync pending");
    if (!await syncP3(DOC.teams)) throw new Error("P5 teams sync pending");
    await pushDocument(DOC.gallery, serializeGallery(userId), DEFAULT_DOCUMENT_ID, ts + 3);
    if (!await syncP3(DOC.dartSets)) throw new Error("P3 dartsets sync pending");
    // A P7 conflict remains pending independently; do not block recovery of
    // unrelated history/profiles behind the global restore marker.
    if (!await syncP7()) emitStatus({state:"local-dirty",type:DOC.statsSources,reason:"p7-pending",userId});
    await pushDocument(DOC.organizationWorkspace, loadOrganizationWorkspace(userId), DEFAULT_DOCUMENT_ID, ts + 7);
    await forcePushHistoryReplacement();
    if(!readAuthoritativeRestorePending(userId)) { await p8.all(); await refreshP8b(); await p9slots.all(); }
    emitStatus({ state: "synced", direction: "up", userId, reason, forced: true, at: Date.now() });
  };

  const sealPendingAuthoritativeRestore = async (trigger = "authoritative-restore") => {
    const marker = readAuthoritativeRestorePending(userId);
    if (!marker) return false;
    // Tant que le restore local ou une panne réseau est actif, NE JAMAIS tirer
    // l'ancien distant : on conserve simplement le marker et on réessaiera.
    if (stopped || tableUnavailable || remotePaused() || restoreInProgress()) {
      emitStatus({ state: "restore-authority-pending", userId, trigger, marker });
      return true;
    }
    try {
      await forcePushAllLocalToAccount(`${trigger}:${marker.provider || "manual"}`);
      if (tableUnavailable || remotePaused()) {
        emitStatus({ state: "restore-authority-pending", userId, trigger, marker });
        return true;
      }
      sealAuthoritativeRestore(userId);
      emitStatus({ state: "restore-authority-sealed", direction: "up", userId, trigger, marker, at: Date.now() });
      return true;
    } catch (error) {
      console.warn("[account-sync] authoritative restore seal deferred", error);
      emitStatus({ state: "restore-authority-pending", userId, trigger, marker, error: String((error as any)?.message || error) });
      return true;
    }
  };

  const onAccountMediaSynced = (event: Event) => {
    if (stopped || tableUnavailable || remotePaused() || remoteApplyDepth > 0) return;
    const kind = cleanId((event as CustomEvent)?.detail?.kind).toLowerCase();
    // Un média arrive parfois quelques centaines de ms après la métadonnée.
    // On repousse donc le document léger afin que l'autre appareil retente
    // immédiatement l'hydratation au lieu d'attendre le polling.
    if (kind.includes("dartset")) void pushDartSets();
    else if (kind.includes("team_")) void pushTeams();
    else if (kind.includes("bot_avatar")) void pushBots();
    else if (kind.includes("gallery")) void pushDocument(DOC.gallery, serializeGallery(userId));
    else if (kind.includes("profile_avatar") || kind.includes("local_profile")) void pushProfiles();
  };

  const onForceSync = (event: Event) => {
    const detail: any = (event as CustomEvent)?.detail || {};
    if (detail?.userId && cleanId(detail.userId) !== userId) return;
    // Les CustomEvent contournaient auparavant le garde du bridge global.
    // Pendant un restore, aucune réplication distante ne doit partir.
    if (remotePaused()) return;
    if (readAuthoritativeRestorePending(userId)) {
      void sealPendingAuthoritativeRestore(cleanId(detail?.reason) || "external");
      return;
    }
    void forcePushAllLocalToAccount(cleanId(detail?.reason) || "external").catch((error) => console.warn("[account-sync] forced sync failed", error));
  };
  const onWorkspaceChanged = () => scheduleLocalPush(DOC.organizationWorkspace, pushOrganizationWorkspace);
  const onLocalStorageMutation = (event: Event) => {
    if (!statsNamespaceReady || remoteApplyDepth > 0) return;
    const key = cleanId((event as CustomEvent)?.detail?.key);
    if (key === "*" || isStatsSourceKey(key)) scheduleLocalPush(DOC.statsSources, pushStatsSources, 700);
  };
  const onP8bCheckpoint = (event:Event) => {
    const detail=(event as CustomEvent)?.detail;
    if(detail?.owner&&detail.owner!==userId)return;
    const id=cleanId(detail?.id);
    if(id && !stopped && getAccountScopeId()===userId) signalUniversalSync(userId,"live",id,{state:"pending"});
    if(id&&liveAllowed()&&!localTimers.has(`p8b:${id}`))scheduleLocalPush(`p8b:${id}`,()=>p8b.sync(id),5000);
  };
  const onP8bRoute = () => { if(liveApplyAllowed())scheduleLocalPush("p8b:refresh",refreshP8b,700); if(slotsApplyAllowed())scheduleLocalPush("p9:refresh",p9slots.all,700); };
  const onP9Slot = (event:Event) => {
    const detail=(event as CustomEvent)?.detail;
    if(detail?.owner!==userId||detail.remote||!detail.key)return;
    emitStatus({state:"game-slot-pending",type:GAME_SLOT_DOCUMENT,id:detail.key});
    if(!slotsAllowed())return;
    // Leading coalescing prevents continuous input from starving the outbox.
    if(!localTimers.has(`p9:${detail.key}`))scheduleLocalPush(`p9:${detail.key}`,()=>p9slots.sync(detail.key),5000);
  };
  const onP8DraftChanged = (event: Event) => {
    const detail=(event as CustomEvent)?.detail;
    if(detail?.scope!==userId || detail.remote || !isP8Mode(detail.mode))return;
    const mode=detail.mode as DartsDraftMode;
    if(!stopped && getAccountScopeId()===userId) signalUniversalSync(userId,"drafts",mode,{state:"pending"});
    scheduleLocalPush(`p8:${mode}`,()=>p8.sync(mode),3500);
  };
  const onHistoryChanged = (event: Event) => {
    if (!historyScopeCurrent()) return;
    const detail: any = (event as CustomEvent)?.detail || {};
    if(detail.op==="upsert"||detail.op==="delete"||detail.op==="clear") emitStatus({state:"history-pending",type:DOC.historyMatch});
    if (tableUnavailable || remotePaused()) return;
    if (detail.op === "upsert" && detail.record && historySyncEligible(detail.record)) {
      const id = cleanId(detail.record.id || detail.record.matchId);
      if (!id || !isAccountSyncFinishedMatch(detail.record)) return;
      scheduleLocalPush(`${DOC.historyMatch}:${id}`, async () => {
        if (!historyScopeCurrent() || Date.now() < historyQuotaRetryAt) return;
        const record = await History.getCanonicalV4(id);
        if (!historyScopeCurrent() || !record || !historySyncEligible(record) || !isAccountSyncFinishedMatch(record)) return;
        const result = await upsertHistoryRowsResilient([{ owner_user_id: userId, document_type: DOC.historyMatch, document_id: id,
          payload: serializeHistory(record), client_updated_at: historyUpdatedAt(record), deleted_at: null }], "history-live-push");
        if (result.failedIds.length) emitStatus({ state: "history-pending", action: "history-live-push", id });
        // A single acknowledged match does not prove complete History parity.
      }, 250);
    } else if (detail.op === "delete" || detail.op === "clear") {
      // Intent cannot be reconstructed reliably from legacy tombstones.
      // Explicit local removal still works; propagation is suspended.
      emitStatus({state:"history-pending",type:DOC.historyMatch,error:"HISTORY_DELETE_QUARANTINED"});
    }
  };

  let organizationRefreshInFlight = false;
  let lastOrganizationRefresh = 0;
  const refreshOrganizationProjections = (force = false) => {
    if (stopped || organizationRefreshInFlight || remotePaused() || getAccountScopeId() !== userId || document.visibilityState === "hidden") return;
    if (!force && Date.now() - lastOrganizationRefresh < 120_000) return;
    organizationRefreshInFlight = true;
    lastOrganizationRefresh = Date.now();
    void import("../organizations/organizationService").then(({ syncAllOrganizationGroupsToSharedTeams }) => syncAllOrganizationGroupsToSharedTeams(userId, () => !stopped && getAccountScopeId() === userId && !remotePaused()))
      .then(() => { if(!stopped && getAccountScopeId()===userId) signalUniversalSync(userId,"organizations","cycle",{state:"observed"}); })
      .catch(error => { emitStatus({state:"error",type:"organizations",error:String(error?.message||error)}); console.warn("[account-sync] organization projection refresh deferred", error); })
      .finally(() => { organizationRefreshInFlight = false; });
  };
  const runLightweightRefresh = () => {
    if (stopped || document.visibilityState === "hidden") return;
    // Un vrai retour réseau autorise un retry immédiat ; le circuit-breaker
    // Supabase reste de toute façon prioritaire dans remotePaused().
    if (remotePaused()) return;
    ensureRealtimeChannel();
    if (readAuthoritativeRestorePending(userId)) {
      void sealPendingAuthoritativeRestore("focus-online");
      return;
    }
    // W5 : le document profiles est resynchronisé explicitement au reconnect.
    // Une mutation faite en mode avion a déjà augmenté sa révision locale ;
    // syncCollection poussera donc le local si le cloud est plus ancien.
    void (async () => {
      try {
        if (!remotePaused()) await refreshRemoteDocuments();
        if (!remotePaused()) { void refreshP8b(); void p9slots.all(); }
        if (!remotePaused() && Date.now() - lastHistoryAttempt >= 120_000) await bootstrapHistory();
      } catch (error) {
        console.warn("[account-sync] reconnect refresh failed", error);
      }
    })();
  };
  const onOrchestratedSyncCycle = (event: Event) => {
    const detail: any = (event as CustomEvent)?.detail || {};
    const requestedUserId = cleanId(detail?.userId);
    if (requestedUserId && requestedUserId !== userId) return;
    if (stopped || !shouldAttemptRemoteWork()) return;
    // Un retour réseau explicite annule uniquement notre cooldown local. Le
    // circuit-breaker Supabase global reste prioritaire dans remotePaused().
    const reason = cleanId(detail?.reason) || "orchestrator";
    if (reason.split(",").includes("online")) remotePausedUntil = 0;
    if (remotePaused()) return;
    ensureRealtimeChannel();
    if (!readAuthoritativeRestorePending(userId)) refreshOrganizationProjections(reason === "online" || reason === "p11-manual");
    if (detail?.includeHistory === true || reason === "online") {
      void runAccountOwnedSyncCycle({
        awaitHistory: detail?.includeHistory === true,
        reason,
      }).catch((error) => console.warn("[account-sync] orchestrated cycle failed", error));
      return;
    }
    // Focus/visible/heartbeat : refresh léger. Les changements locaux courants
    // ont leurs révisions/timers ; le reconnect complet est réservé à `online`.
    runLightweightRefresh();
  };

  // P11 manual action requests the ordinary reconciliation cycle, never the
  // authoritative restore / force-push bridge. Existing backoff stays in force.
  let lastUniversalRequest = 0;
  const onUniversalRequest = (event:Event) => {
    const detail=(event as CustomEvent)?.detail;
    if(stopped || detail?.userId!==userId || getAccountScopeId()!==userId) return;
    if(restoreInProgress() || readAuthoritativeRestorePending(userId) || remotePaused() || tableUnavailable || Date.now()-lastUniversalRequest<30000) {
      signalUniversalSync(userId,"request","cycle",{state:"pending"}); return;
    }
    lastUniversalRequest=Date.now();
    signalUniversalSync(userId,"request","cycle",{state:"requested"});
    window.dispatchEvent(new CustomEvent(ACCOUNT_OWNED_SYNC_CYCLE_EVENT,{detail:{userId,reason:"p11-manual",includeHistory:true}}));
    window.dispatchEvent(new Event("msc:competition-sync-force"));
  };
  const onUniversalMedia = (event:Event) => {
    const d=(event as CustomEvent)?.detail;
    if(!stopped && d?.owner===userId && getAccountScopeId()===userId) signalUniversalSync(userId,"media","cycle",{state:d.state,count:Number(d.count)||undefined,error:d.error?(/quota/i.test(String(d.error))?"QUOTA":"SERVICE"):undefined});
  };
  const onUniversalDraft = (event:Event) => {
    const d=(event as CustomEvent)?.detail;
    if(!stopped && d?.scope===userId && getAccountScopeId()===userId) signalUniversalSync(userId,"drafts",String(d.mode),{state:String(d.state),error:d.error?(/quota/i.test(String(d.error))?"QUOTA":"SERVICE"):undefined});
  };
  window.addEventListener(DARTS_DRAFT_SYNC_EVENT,onUniversalDraft);
  const onUniversalCompetition = (event:Event) => {
    const d=(event as CustomEvent)?.detail;
    if(!stopped && d?.userId===userId && getAccountScopeId()===userId) signalUniversalSync(userId,"competition","cycle",{state:String(d.state)});
  };
  window.addEventListener(COMPETITION_SYNC_STATUS_EVENT,onUniversalCompetition);
  window.addEventListener(UNIVERSAL_SYNC_REQUEST,onUniversalRequest);
  window.addEventListener("msc:private-media-sync-status",onUniversalMedia);

  const globalForceSync = async (detail?: any) => {
    const requestedUserId = cleanId(detail?.userId);
    if (requestedUserId && requestedUserId !== userId) return false;
    if (restoreInProgress()) return false;
    await forcePushAllLocalToAccount(cleanId(detail?.reason) || "global-bridge");
    return true;
  };
  try { (window as any).__forceAccountOwnedSyncNow = globalForceSync; } catch {}

  window.addEventListener(ACCOUNT_OWNED_STORE_MUTATED_EVENT, onStoreMutated as EventListener);
  window.addEventListener("dc:bots-changed", onBotsChanged as EventListener);
  window.addEventListener("dc:teams-changed", onTeamsChanged as EventListener);
  window.addEventListener(AVATAR_GALLERY_EVENT, onGalleryChanged as EventListener);
  window.addEventListener("dc-dartsets-updated", onDartSetsChanged as EventListener);
  window.addEventListener(ACCOUNT_MEDIA_SYNCED_EVENT, onAccountMediaSynced as EventListener);
  window.addEventListener(ACCOUNT_OWNED_FORCE_SYNC_EVENT, onForceSync as EventListener);
  window.addEventListener(ORGANIZATION_WORKSPACE_EVENT, onWorkspaceChanged as EventListener);
  window.addEventListener(ACCOUNT_LOCAL_STORAGE_MUTATION_EVENT, onLocalStorageMutation as EventListener);
  window.addEventListener(DARTS_DRAFT_CHANGE_EVENT,onP8DraftChanged);
  window.addEventListener(LIVE_HISTORY_EVENT,onP8bCheckpoint);
  window.addEventListener(GAME_SLOT_EVENT,onP9Slot);
  window.addEventListener("msc:route-change",onP8bRoute);
  window.addEventListener(ACCOUNT_HISTORY_LOCAL_CHANGE_EVENT, onHistoryChanged as EventListener);
  window.addEventListener(ACCOUNT_OWNED_SYNC_CYCLE_EVENT, onOrchestratedSyncCycle as EventListener);

  const ensureRealtimeChannel = () => {
    if (stopped || channel || !shouldAttemptRemoteWork()) return;
    try {
      channel = supabase
      .channel(`account-owned:${userId}:${Math.random().toString(36).slice(2, 8)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: TABLE, filter: `owner_user_id=eq.${userId}` },
        (event: any) => {
          // Les payloads DELETE / partiels de Realtime ne doivent jamais vider
          // une collection locale. On valide propriétaire/type/id avant apply.
          const eventType = String(event?.eventType || event?.event || "").toUpperCase();
          const candidate = eventType === "DELETE" ? event?.old : (event?.new ?? event?.old);
          const row = normalizeSyncRow(candidate, userId);
          if (!row) return;
          if (eventType === "DELETE") return; // physical absence is not an explicit tombstone
          if(row.document_type===GAME_SLOT_DOCUMENT){scheduleLocalPush(`p9remote:${row.document_id}`,()=>p9slots.syncId(row.document_id,undefined,Number(row.client_updated_at)),5000);return;}
          if(row.document_type===LIVE_HISTORY_DOCUMENT){scheduleLocalPush(`p8b:${row.document_id}`,()=>p8b.sync(row.document_id,Number(row.client_updated_at)),5000);return;}
          if(row.document_type===DARTS_DRAFT_DOCUMENT && isP8Mode(row.document_id)) { if(p8.needsSync(row.document_id,Number(row.client_updated_at))) scheduleLocalPush(`p8:${row.document_id}`,()=>p8.sync(row.document_id as DartsDraftMode),3500); return; }
          if (isP3(row.document_type) && row.document_id === DEFAULT_DOCUMENT_ID) {
            // Realtime row is only a wake-up; the serialized P3 path fetches
            // the authoritative revision. Ignore only exact acknowledged rows.
            if (p3SeenRemote.get(row.document_type) === Number(row.client_updated_at) && p3Acknowledged.get(row.document_type) === p3Fingerprint(row.document_type, p3Local(row.document_type))) return;
            if (isOwnRealtimeEcho(row) && p3InFlight.has(row.document_type)) return;
            void syncP3(row.document_type);
            return;
          }
          if (isOwnRealtimeEcho(row)) {
            const type = String(row?.document_type || "");
            const id = cleanId(row?.document_id || DEFAULT_DOCUMENT_ID) || DEFAULT_DOCUMENT_ID;
            const ts = Number(row?.client_updated_at || 0) || toTimestamp(row?.updated_at) || Date.now();
            setRevision(type, id, ts);
            if (row?.payload !== undefined) signatures.set(revisionKey(type, id), fingerprint(row.payload));
            emitStatus({ state: "realtime-echo", direction: "up", type, id, at: ts });
            return;
          }
          void applyRemoteRow(row, false).catch((error) => console.warn("[account-sync] realtime apply failed", {
            type: row?.document_type, id: row?.document_id, message: String((error as any)?.message || error), error,
          }));
        },
      )
      .subscribe((status: string) => emitStatus({ state: "realtime", status, userId }));
    } catch (error) {
      channel = null;
      console.warn("[account-sync] realtime subscribe failed", error);
    }
  };

  // OFFLINE-FIRST W3: aucune ouverture websocket au boot si le téléphone est
  // hors ligne. Le canal est créé au retour du réseau.
  ensureRealtimeChannel();

  // Demande UNE passe au coordinateur global une fois le bridge réellement prêt.
  // Si son boot de 2,5 s a déjà eu lieu sur un téléphone lent, cette demande
  // garantit que la synchro du compte ne reste pas en attente jusqu'au heartbeat.
  // Le coordinateur fusionne cette demande avec une passe déjà planifiée/en cours.
  if (shouldAttemptRemoteWork()) {
    try {
      window.dispatchEvent(new CustomEvent("msc:sync-request", {
        detail: { reason: "account-owned-ready", delayMs: 450, includeAccountHistory: false },
      }));
    } catch {}
  }

  // W3: le boot distant est piloté uniquement par syncOrchestrator. Cela évite
  // une seconde passe account_sync_documents concurrente au démarrage. Les
  // mutations locales conservent leurs révisions et seront poussées au prochain
  // cycle orchestré (boot/online/focus/heartbeat).

  return () => {
    stopped = true;
    endUniversalSync(userId);
    window.removeEventListener(DARTS_DRAFT_SYNC_EVENT,onUniversalDraft);
    window.removeEventListener(COMPETITION_SYNC_STATUS_EVENT,onUniversalCompetition);
    window.removeEventListener(UNIVERSAL_SYNC_REQUEST,onUniversalRequest);
    window.removeEventListener("msc:private-media-sync-status",onUniversalMedia);
    p8.stop();
    p8b.stop();
    p9slots.stop();
    stopCompetitionSync();
    stopPrivateMediaSync();
    for (const timer of localTimers.values()) window.clearTimeout(timer);
    localTimers.clear();
    window.removeEventListener(ACCOUNT_OWNED_STORE_MUTATED_EVENT, onStoreMutated as EventListener);
    window.removeEventListener("dc:bots-changed", onBotsChanged as EventListener);
    window.removeEventListener("dc:teams-changed", onTeamsChanged as EventListener);
    window.removeEventListener(AVATAR_GALLERY_EVENT, onGalleryChanged as EventListener);
    window.removeEventListener("dc-dartsets-updated", onDartSetsChanged as EventListener);
    window.removeEventListener(ACCOUNT_MEDIA_SYNCED_EVENT, onAccountMediaSynced as EventListener);
    window.removeEventListener(ACCOUNT_OWNED_FORCE_SYNC_EVENT, onForceSync as EventListener);
    window.removeEventListener(ORGANIZATION_WORKSPACE_EVENT, onWorkspaceChanged as EventListener);
    window.removeEventListener(ACCOUNT_LOCAL_STORAGE_MUTATION_EVENT, onLocalStorageMutation as EventListener);
    window.removeEventListener(DARTS_DRAFT_CHANGE_EVENT,onP8DraftChanged);
    window.removeEventListener(LIVE_HISTORY_EVENT,onP8bCheckpoint);
    window.removeEventListener(GAME_SLOT_EVENT,onP9Slot);
    window.removeEventListener("msc:route-change",onP8bRoute);
    window.removeEventListener(ACCOUNT_HISTORY_LOCAL_CHANGE_EVENT, onHistoryChanged as EventListener);
    window.removeEventListener(ACCOUNT_OWNED_SYNC_CYCLE_EVENT, onOrchestratedSyncCycle as EventListener);
    try {
      if ((window as any).__forceAccountOwnedSyncNow === globalForceSync) {
        delete (window as any).__forceAccountOwnedSyncNow;
      }
    } catch {}
    if (channel) {
      try { void supabase.removeChannel(channel); } catch {}
      channel = null;
    }
  };
}
