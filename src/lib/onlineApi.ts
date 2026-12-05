let __authReady = false;
let __authBootstrapPromise: Promise<void> | null = null;
// ============================================================
// src/lib/onlineApi.ts
// API Mode Online (V7 STABLE -> A+B SPECTATOR READY)
// - Auth / Profil → Supabase (table: profiles)
// - Données lourdes / sauvegardes → Cloudflare R2 via le backend dédié
// - Salons X01 (lobbies) → Supabase (table: online_lobbies)
// - Matchs online live (state_json) → Supabase (table: online_matches)
//
// ✅ IMPORTANT : PAS de création auto d'utilisateur anonyme.
// ✅ Compat UI: expose ensureAutoSession() (restore only).
// ✅ A: listActiveLobbies()
// ✅ B: startMatch / updateMatchState / endMatch + fetchMatchByCode
//
// ✅ PATCH NAS AUTH + RESTORE:
// - force la restauration de session NAS avant pull/push/getProfile
// - journalise clairement les cas "token manquant"
// - garde TOUTE la logique existante
// ============================================================

import { supabase, __SUPABASE_ENV__, isSupabaseRestCircuitOpen, isSupabaseTransientUnavailableError } from "./supabaseClient";
import {
  clearSupabaseBrowserAuthStorage,
  decodeJwtPayloadUnsafe,
  isInvalidRefreshSessionError,
} from "./authSessionGuard";
import { isNasDataSyncEnabled, isNasProviderEnabled } from "./serverConfig";
import {
  ensureSupabaseAuthBackup,
  getLiveSupabaseSession,
  isSupabaseFailoverSession,
  rememberCanonicalUserMapping,
  resolveCanonicalUserId,
} from "./supabaseAuthFailover";
import {
  nasDeleteAccount,
  nasGetProfile,
  nasLogin,
  nasLogout,
  nasPullStoreSnapshot,
  nasPushStoreSnapshot,
  nasRequestPasswordReset,
  nasRestoreSession,
  nasSignup,
  nasUpdateEmail,
  nasUpdateProfile,
  nasUploadAvatarImage,
  nasUploadMediaAsset,
  saveNasTokens,
  nasBulkResolveMediaAssets,
  nasMediaHealth,
} from "./nasApi";
import { EventBuffer } from "./sync/EventBuffer";
import { importHistoryFromCloud } from "./sync/CloudHistoryImport";
import { apiGet, apiPost, buildApiUrl, canUseNasOnlineApi, getApiUrl, readNasAccessToken } from "./apiClient";
import type { UserAuth, OnlineProfile, OnlineMatch } from "./onlineTypes";
import { loadStoragePrefs } from "./storagePlans";
import { buildMissingSocialProfilePatch, buildSocialProfileCreatePayload, extractSocialProfileSeed } from "./socialProfileImport";
import { scheduleRuntimeIdle } from "./runtimePerformance";
import { purgeObsoleteDerivedStatsCaches, reclaimDerivedStatsStorageForCriticalWrite } from "./statsRenderCacheStorage";
import {
  clearQueuedAccountProfileUpdate,
  markQueuedAccountProfileAttempt,
  mergeAccountProfilePatches,
  queueAccountProfileUpdate,
  readQueuedAccountProfileUpdate,
} from "./accountProfileOutbox";

export const CLOUD_STORE_KEY = "main";

// Verrou explicite de déconnexion : empêche une ancienne session NAS/Supabase
// résiduelle d’être restaurée après que l’utilisateur a demandé SE DÉCONNECTER.
const EXPLICIT_LOGOUT_KEY = "dc_explicit_logout_v1";

function isExplicitlyLoggedOut(): boolean {
  try { return localStorage.getItem(EXPLICIT_LOGOUT_KEY) === "1"; } catch { return false; }
}

function clearExplicitLogout(): void {
  try { localStorage.removeItem(EXPLICIT_LOGOUT_KEY); } catch {}
}

function markExplicitLogout(): void {
  try { localStorage.setItem(EXPLICIT_LOGOUT_KEY, "1"); } catch {}
}

function resumeSupabaseAuthRuntime(): void {
  // logout() stoppe volontairement l’auto-refresh pour figer une ancienne session.
  // Une nouvelle action de connexion explicite doit toujours réarmer le client
  // Supabase déjà vivant dans la SPA, sinon on peut rester avec un client stoppé.
  try {
    const authAny: any = (supabase as any)?.auth;
    if (typeof authAny?.startAutoRefresh === "function") authAny.startAutoRefresh();
  } catch {}
}

// ============================================================
// ✅ PGRST204 column-missing fallback (schema cache / tables legacy)
// ============================================================
function extractMissingColumn(err: any): string | null {
  try {
    const msg = String(err?.message ?? "");
    const m = msg.match(/Could not find the '([^']+)' column/i);
    return m?.[1] ?? null;
  } catch {
    return null;
  }
}

async function writeWithColumnFallback<T>(
  exec: (obj: Record<string, any>) => Promise<{ data: T | null; error: any }>,
  payload: Record<string, any>,
  opts?: { maxStrips?: number; debugLabel?: string }
): Promise<{ data: T | null; error: any; stripped: string[] }> {
  const maxStrips = opts?.maxStrips ?? 8;
  const debugLabel = opts?.debugLabel ?? "write";
  const originalKeys = Object.keys(payload || {});
  let obj: Record<string, any> = { ...(payload || {}) };

  for (let i = 0; i <= maxStrips; i++) {
    const { data, error } = await exec(obj);
    if (!error) {
      const stripped = originalKeys.filter((k) => !(k in obj));
      if (stripped.length) {
        console.warn(`[onlineApi] ${debugLabel}: stripped missing cols =`, stripped);
      }
      return { data, error: null, stripped };
    }

    const code = String((error as any)?.code ?? "");
    if (code !== "PGRST204") return { data: null, error, stripped: [] };

    const col = extractMissingColumn(error);
    if (!col) return { data: null, error, stripped: [] };

    if (col in obj) {
      delete obj[col];
      continue;
    }

    return { data: null, error, stripped: [] };
  }

  return {
    data: null,
    error: { message: `Too many missing columns while writing (${debugLabel}).` },
    stripped: [],
  };
}

// --------------------------------------------
// Types publics
// --------------------------------------------
export type AuthSession = {
  token: string;
  refreshToken: string;
  expiresAt: number | null;
  userId: string | null;
  user: UserAuth;
  profile: OnlineProfile | null;
  authProvider?: "nas" | "supabase" | "supabase_failover";
  degradedMode?: boolean;
  supabaseUserId?: string | null;
  /** Alias technique NAS/legacy. Ne jamais utiliser comme identité UI/stockage quand supabaseUserId existe. */
  canonicalUserId?: string | null;
};

export type PrivateNasCapability = {
  checked: boolean;
  authorized: boolean;
  reason?: string | null;
  supabaseUserId?: string | null;
  canonicalUserId?: string | null;
  user?: UserAuth | null;
  profile?: OnlineProfile | null;
  storage?: any;
  profileSync?: any;
  checkedAt: number;
};

export type SignupPayload = {
  email?: string;
  nickname: string;
  password?: string;
  invitationCode?: string;
};

export type LoginPayload = {
  email?: string;
  nickname?: string;
  password?: string;
  invitationCode?: string;
};

export type UpdateProfilePayload = {
  displayName?: string;
  avatarUrl?: string;
  country?: string;
  surname?: string;
  firstName?: string;
  lastName?: string;
  birthDate?: string;
  city?: string;
  email?: string;
  phone?: string;
  nickname?: string;
  preferences?: {
    appLang?: string;
    appTheme?: string;
    favX01?: number;
    favDoubleOut?: boolean;
    ttsVoice?: string;
    sfxVolume?: number;
  };
  privateInfo?: Record<string, any>;
};

export type UploadMatchPayload = Omit<
  OnlineMatch,
  "id" | "userId" | "startedAt" | "finishedAt" | "isTraining"
> & {
  startedAt?: number;
  finishedAt?: number;
  isTraining?: boolean;
};


export type UploadMediaAssetPayload = {
  dataUrl?: string;
  base64?: string;
  mimeType?: string;
  kind: string;
  ownerId?: string | null;
  variant?: string | null;
};

export type ResolvedMediaAsset = {
  id: string;
  assetId?: string;
  kind?: string | null;
  ownerId?: string | null;
  variant?: string | null;
  mimeType?: string | null;
  byteSize?: number | null;
  sha256?: string | null;
  path?: string | null;
  publicUrl?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

// --------------------------------------------
// Lobbies
// --------------------------------------------
export type OnlineLobbySettings = {
  start: number;
  doubleOut: boolean;
  [k: string]: any;
};

export type OnlineLobby = {
  id: string;
  code: string;
  mode: string;
  maxPlayers: number;
  hostUserId: string;
  hostNickname: string;
  settings: OnlineLobbySettings;
  status: string;
  createdAt: string;
  updatedAt?: string;
  players?: any[];
  playersCount?: number;
  isFull?: boolean;
};

// --------------------------------------------
// Match live (B)
// --------------------------------------------
export type OnlineMatchStatus = "started" | "ended";
export type OnlineMatchRow = {
  id: string;
  lobby_code: string | null;
  status: OnlineMatchStatus | string;
  state_json: any;
  updated_at?: string;
  created_at?: string;
  finished_at?: string | null;
  owner_user?: string | null;
  revision?: number | null;
  updated_by?: string | null;
};

// --------------------------------------------
// Config
// --------------------------------------------
const USE_MOCK = false;
function useNasOnlineBackend(): boolean {
  // L'ONLINE grand public ne doit jamais dépendre du NAS.
  // VITE_NAS_DATA_SYNC autorise uniquement les sauvegardes privées / le bridge compte,
  // pas les salons, matchs, présence ou fonctions sociales publiques.
  return isNasProviderEnabled();
}

function shouldUsePrivateNasDataSync(): boolean {
  if (isNasProviderEnabled()) return true;
  try {
    // Le choix explicite NAS fondateur doit fonctionner dans la version Play Store
    // publique sans activer VITE_NAS_DATA_SYNC pour tous les utilisateurs. Le droit
    // réel reste contrôlé côté serveur par /auth/supabase/bridge.
    if (loadStoragePrefs().selectedDestination === "founder_nas") return true;
  } catch {}
  return isNasDataSyncEnabled();
}

const LS_AUTH_KEY = "dc_online_auth_supabase_v1";
const NAS_TOKEN_KEY = "dc_nas_access_token_v1";
const NAS_REFRESH_KEY = "dc_nas_refresh_token_v1";
const PRIVATE_NAS_CAPABILITY_PREFIX = "dc_private_nas_capability_v1:";
const PRIVATE_NAS_CAPABILITY_TTL_MS = 5 * 60 * 1000;
let __privateNasCapabilityMemory: PrivateNasCapability | null = null;
const AUTH_LOCAL_KEYS_TO_PURGE = [
  LS_AUTH_KEY,
  NAS_TOKEN_KEY,
  NAS_REFRESH_KEY,
  "dc_nas_auth_session_v1",
  "auth_token",
  "auth_session",
  "current_user",
  "dc_session",
  "dc_user",
  "dc_user_id",
  "dc_nas_profile_onboarding_uid",
  "supabase.auth.token",
];

function purgeAuthLocalState() {
  if (typeof window === "undefined") return;

  try {
    for (const key of AUTH_LOCAL_KEYS_TO_PURGE) {
      window.localStorage.removeItem(key);
    }

    // Supabase garde parfois ses JWT dans des clés dynamiques du type sb-xxx-auth-token.
    for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
      const key = window.localStorage.key(i) || "";
      if (/^(sb-|supabase\.)/i.test(key) || /auth.*token|token.*auth|refresh.*token/i.test(key)) {
        window.localStorage.removeItem(key);
      }
    }
  } catch {}

  try { window.sessionStorage.clear(); } catch {}

  try {
    window.dispatchEvent(new CustomEvent("dc-auth-changed", { detail: { status: "signed_out" } }));
  } catch {}
}

// ============================================================
// ✅ PROFILES TABLE RESOLUTION (compat)
// ============================================================
const PROFILE_TABLE_PRIMARY = "profiles";
const PROFILE_TABLE_FALLBACK = "profiles_online";

let __profilesTableCached: string | null = null;
let __profilesTablePromise: Promise<string> | null = null;

async function resolveProfilesTable(): Promise<string> {
  if (__profilesTableCached) return __profilesTableCached;
  if (__profilesTablePromise) return __profilesTablePromise;

  __profilesTablePromise = (async () => {
    try {
      const { error } = await supabase.from(PROFILE_TABLE_PRIMARY).select("id").limit(1);
      if (!error) {
        __profilesTableCached = PROFILE_TABLE_PRIMARY;
        return __profilesTableCached;
      }

      const code = (error as any)?.code;
      if (code === "PGRST205") {
        const { error: err2 } = await supabase.from(PROFILE_TABLE_FALLBACK).select("id").limit(1);
        if (!err2) {
          __profilesTableCached = PROFILE_TABLE_FALLBACK;
          return __profilesTableCached;
        }
      }

      __profilesTableCached = PROFILE_TABLE_PRIMARY;
      return __profilesTableCached;
    } catch {
      __profilesTableCached = PROFILE_TABLE_PRIMARY;
      return __profilesTableCached;
    } finally {
      __profilesTablePromise = null;
    }
  })();

  return __profilesTablePromise;
}

function now() {
  return Date.now();
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function loadAuthFromLS(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LS_AUTH_KEY);
    return safeParse<AuthSession | null>(raw, null);
  } catch {
    return null;
  }
}

function isAuthStorageQuotaError(error: any): boolean {
  const name = String(error?.name || "");
  const code = Number(error?.code || 0);
  return name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED" || code === 22 || code === 1014;
}

/**
 * La session de compte possède UNE source navigateur : localStorage.
 * On ne la bascule jamais dans sessionStorage, car cela créait deux identités
 * concurrentes et pouvait faire charger un autre namespace de profil/historique.
 */
function persistAuthSessionCritical(session: AuthSession | null): void {
  if (typeof window === "undefined") return;

  if (!session) {
    try { window.localStorage.removeItem(LS_AUTH_KEY); } catch {}
    try { window.sessionStorage.removeItem(LS_AUTH_KEY); } catch {}
    return;
  }

  const raw = JSON.stringify(session);
  const tryLocal = (): boolean => {
    try {
      window.localStorage.setItem(LS_AUTH_KEY, raw);
      // Nettoyage d’un éventuel fallback créé par les builds V5/V6.
      try { window.sessionStorage.removeItem(LS_AUTH_KEY); } catch {}
      return true;
    } catch (error) {
      return false;
    }
  };

  if (tryLocal()) return;
  try { purgeObsoleteDerivedStatsCaches(); } catch {}
  if (tryLocal()) return;
  try { reclaimDerivedStatsStorageForCriticalWrite(); } catch {}
  if (tryLocal()) return;

  // Ne jamais supprimer une session locale existante pour créer une seconde
  // session dans sessionStorage. Si l’écriture reste impossible, on garde la
  // dernière session locale valide et la session courante reste en mémoire.
  console.warn("[onlineApi] stockage local saturé : session existante conservée après purge des caches dérivés.");
}

function normalizeAuthSessionIdentity(session: AuthSession | null): AuthSession | null {
  if (!session) return null;
  const supabaseUserId = String(session.supabaseUserId || "").trim();
  if (!supabaseUserId) return session;

  const rawCanonical = String(
    session.canonicalUserId ||
    session.user?.id ||
    session.userId ||
    ""
  ).trim();
  const canonicalUserId = rawCanonical && rawCanonical !== supabaseUserId ? rawCanonical : null;

  return {
    ...session,
    userId: supabaseUserId,
    canonicalUserId,
    user: {
      ...(session.user || ({} as any)),
      id: supabaseUserId,
    },
  };
}

function authIdentitySignature(session: AuthSession | null | undefined): string {
  // Un bridge NAS, un refresh token ou un changement de provider n'est PAS un
  // changement de compte. Le signal d'identité ne varie que lorsque l'identité
  // utilisateur stable varie réellement.
  const stableUserId = String(session?.supabaseUserId || session?.user?.id || session?.userId || "").trim();
  return stableUserId ? `signed_in|${stableUserId}` : "signed_out";
}

function saveAuthToLS(session: AuthSession | null) {
  if (typeof window === "undefined") return;

  // PERF ANDROID / AUTH : dc-auth-changed est un signal d'IDENTITÉ, pas un
  // signal de persistance. Avant ce correctif, chaque refresh de token, bridge
  // NAS ou mise à jour de profil redispatchait l'événement. AuthOnlineProvider
  // relançait alors getCurrentSession() -> restoreSession() -> bridge/profil, qui
  // réécrivait à son tour la session et pouvait créer une tempête de traitements.
  const previous = normalizeAuthSessionIdentity(loadAuthFromLS());
  const normalized = normalizeAuthSessionIdentity(session);
  const previousSignature = authIdentitySignature(previous);
  const nextSignature = authIdentitySignature(normalized);

  persistAuthSessionCritical(normalized);

  if (previousSignature === nextSignature) return;

  try {
    window.dispatchEvent(new CustomEvent("dc-auth-changed", {
      detail: {
        status: normalized?.user?.id ? "signed_in" : "signed_out",
        reason: "auth_identity_changed",
        userId: String(normalized?.user?.id || normalized?.userId || "") || null,
        supabaseUserId: String(normalized?.supabaseUserId || "") || null,
        canonicalUserId: String(normalized?.canonicalUserId || "") || null,
        provider: String(normalized?.authProvider || "") || null,
      },
    }));
  } catch {}
}

function normalizedAccountIds(values: any[]): Set<string> {
  const out = new Set<string>();
  for (const value of values) {
    const id = String(value || "").trim();
    if (id) out.add(id);
  }
  return out;
}

function supabaseAccountIds(user: any): Set<string> {
  const meta = user?.user_metadata || {};
  return normalizedAccountIds([
    user?.id,
    resolveCanonicalUserId(user),
    meta?.canonical_user_id,
    meta?.nas_user_id,
    meta?.multisports_user_id,
  ]);
}

function cachedAuthAccountIds(session: AuthSession | null | undefined): Set<string> {
  return normalizedAccountIds([
    session?.user?.id,
    session?.userId,
    session?.supabaseUserId,
    session?.canonicalUserId,
  ]);
}

function accountSetsOverlap(a: Set<string>, b: Set<string>): boolean {
  for (const id of a) if (b.has(id)) return true;
  return false;
}

function cachedAuthMatchesSupabaseUser(session: AuthSession | null | undefined, user: any): boolean {
  if (!session || !user) return false;
  return accountSetsOverlap(cachedAuthAccountIds(session), supabaseAccountIds(user));
}

function cachedProfileForSupabaseUser(user: any): OnlineProfile | null {
  try {
    const cached = loadAuthFromLS();
    if (!cachedAuthMatchesSupabaseUser(cached, user)) return null;
    return cached?.profile || null;
  } catch {
    return null;
  }
}

/**
 * Coupe uniquement les identifiants techniques qui appartiennent clairement à
 * un AUTRE compte. C'est indispensable lors d'un changement Google/Facebook/etc. :
 * un ancien JWT NAS ne doit jamais survivre assez longtemps pour sélectionner
 * l'espace NAS/R2 du précédent utilisateur.
 */
function clearStaleAccountCredentialsForSupabaseUser(user: any): void {
  if (typeof window === "undefined" || !user?.id) return;
  const validIds = supabaseAccountIds(user);
  if (!validIds.size) return;

  const cached = loadAuthFromLS();
  const cachedIds = cachedAuthAccountIds(cached);
  const cachedMismatch = cachedIds.size > 0 && !accountSetsOverlap(cachedIds, validIds);

  let nasSub = "";
  try {
    const rawNas = String(
      window.localStorage.getItem(NAS_TOKEN_KEY) ||
      window.sessionStorage.getItem(NAS_TOKEN_KEY) ||
      "",
    ).trim();
    nasSub = String(decodeJwtPayloadUnsafe(rawNas)?.sub || "").trim();
  } catch {}
  const nasMismatch = !!nasSub && !validIds.has(nasSub);

  if (!cachedMismatch && !nasMismatch) return;

  try {
    window.localStorage.removeItem(NAS_TOKEN_KEY);
    window.localStorage.removeItem(NAS_REFRESH_KEY);
    window.sessionStorage.removeItem(NAS_TOKEN_KEY);
    window.sessionStorage.removeItem(NAS_REFRESH_KEY);
    if (cachedMismatch) window.localStorage.removeItem(LS_AUTH_KEY);
  } catch {}

  __nasLastGoodSession = null;
  __nasLastRestoreAt = 0;
  __nasEnsureInFlight = null;
  if (__privateNasCapabilityMemory?.supabaseUserId && !validIds.has(String(__privateNasCapabilityMemory.supabaseUserId))) {
    __privateNasCapabilityMemory = null;
  }
}

function shouldUseNasForCurrentSession(): boolean {
  // Une session legacy NAS explicitement active reste valide même dans un build
  // dont le provider public par défaut est Supabase. C’est indispensable pour ne
  // pas casser les comptes invités/fondateur créés avant la migration OAuth.
  const cached = loadAuthFromLS();
  if (isValidNasSession(cached)) return !!readNasAccessToken();

  // Pour les autres cas, on conserve le routage historique du build NAS.
  return useNasOnlineBackend()
    && canUseNasOnlineApi()
    && !isSupabaseFailoverSession(cached);
}

function safeUpper(code: string) {
  return String(code || "").trim().toUpperCase();
}

function isMissingOnlineRpc(error: any): boolean {
  const code = String(error?.code || "").toUpperCase();
  const message = String(error?.message || error || "").toLowerCase();
  return code === "PGRST202" || code === "42883" || message.includes("could not find the function") || message.includes("does not exist");
}

function mapRpcLobby(payload: any): OnlineLobby | null {
  if (!payload || typeof payload !== "object") return null;
  const players = Array.isArray(payload.players) ? payload.players : [];
  return mapLobbyRow(payload as SupabaseLobbyRow, players);
}

// ✅ Redirects stables (Cloudflare Pages + HashRouter)
function getSiteUrl(): string {
  const fromEnv =
    (typeof import.meta !== "undefined" &&
      (import.meta as any).env &&
      (import.meta as any).env.VITE_SITE_URL) ||
    "";

  const SITE_URL = String(fromEnv || "https://multisports-scoring.pages.dev").trim();
  return SITE_URL.replace(/\/+$/, "");
}

function getEmailConfirmRedirect(): string {
  return `${getSiteUrl()}/#/auth/callback`;
}

function getResetPasswordRedirect(): string {
  return `${getSiteUrl()}/#/auth/reset`;
}

// ============================================================
// Image helpers (dataUrl -> Blob)
// ============================================================
function dataUrlToBlob(dataUrl: string): Blob {
  const parts = String(dataUrl || "").split(",");
  if (parts.length < 2) throw new Error("dataUrl invalide (pas de base64).");

  const meta = parts[0] || "";
  const b64 = parts[1] || "";
  const mime = (meta.match(/data:(.*?);base64/i) || [])[1] || "image/png";

  const bin = atob(b64);
  const len = bin.length;
  const arr = new Uint8Array(len);
  for (let i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);

  return new Blob([arr], { type: mime });
}

function extFromMime(mime: string) {
  const m = String(mime || "").toLowerCase();
  if (m.includes("png")) return "png";
  if (m.includes("jpeg") || m.includes("jpg")) return "jpg";
  if (m.includes("webp")) return "webp";
  return "png";
}

// ============================================================
// DB mapping
// ============================================================
type SupabaseProfileRow = {
  id: string;
  nickname?: string | null;
  display_name?: string | null;
  avatar_url?: string | null;
  country?: string | null;
  created_at?: string | null;
  updated_at?: string | null;

  surname?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  birth_date?: string | null;
  city?: string | null;
  email?: string | null;
  phone?: string | null;
  preferences?: any | null;
  private_info?: any | null;

  bio?: string | null;
  stats?: any | null;
};

function mapProfile(row: SupabaseProfileRow): OnlineProfile {
  const privateInfo = (row.private_info && typeof row.private_info === "object") ? row.private_info : {};
  const rawAvatarUpdatedAt = Number((privateInfo as any)?.avatarUpdatedAt ?? (privateInfo as any)?.avatar_updated_at ?? 0);
  const avatarUpdatedAt = Number.isFinite(rawAvatarUpdatedAt) && rawAvatarUpdatedAt > 0 ? rawAvatarUpdatedAt : undefined;
  return {
    id: String(row.id),
    userId: String(row.id),
    displayName: (row.display_name ?? row.nickname ?? "") as any,
    nickname: (row.nickname ?? row.display_name ?? "") as any,
    avatarUrl: (row.avatar_url ?? undefined) as any,
    avatarUpdatedAt,
    country: (row.country ?? undefined) as any,

    surname: row.surname ?? "",
    firstName: row.first_name ?? "",
    lastName: row.last_name ?? "",
    birthDate: (row.birth_date ?? null) as any,
    city: row.city ?? "",
    email: row.email ?? "",
    phone: row.phone ?? "",
    preferences: row.preferences ?? {},
    privateInfo,

    bio: row.bio ?? "",
    stats:
      row.stats ?? {
        totalMatches: 0,
        totalLegs: 0,
        avg3: 0,
        bestVisit: 0,
        bestCheckout: 0,
      },
    updatedAt: row.updated_at ? Date.parse(row.updated_at) : now(),
  } as any;
}

type SupabaseLobbyRow = {
  id: string; code: string; mode: string; max_players: number; host_user_id: string; host_nickname: string; settings: any; status: string; created_at: string; updated_at?: string | null;
};
function mapSupabaseLobbyPlayer(row: any) {
  const lastSeenAt = row?.last_seen_at || row?.updated_at || null;
  const parsedLastSeen = lastSeenAt ? Date.parse(String(lastSeenAt)) : NaN;
  const stale = Number.isFinite(parsedLastSeen) && Date.now() - parsedLastSeen > 2 * 60 * 1000;
  const presenceStatus = stale ? "offline" : String(row?.presence_status || "online").toLowerCase();
  return {
    id: String(row?.id || ""),
    userId: String(row?.user_id || ""),
    nickname: row?.nickname || row?.display_name || "Joueur",
    displayName: row?.display_name || row?.nickname || "Joueur",
    avatarUrl: row?.avatar_url || null,
    role: row?.role || "player",
    status: row?.status || "online",
    presenceStatus,
    lastSeenAt,
    ready: String(row?.status || "").toLowerCase() === "ready",
    readyAt: row?.ready_at || null,
    joinedAt: row?.joined_at || null,
    updatedAt: row?.updated_at || null,
  };
}
function mapLobbyRow(row: SupabaseLobbyRow, players: any[] = []): OnlineLobby {
  const mappedPlayers = (players || []).map(mapSupabaseLobbyPlayer).filter((p) => p.userId);
  return { id: String(row.id), code: String(row.code).toUpperCase(), mode: row.mode || "x01", maxPlayers: Number(row.max_players ?? 2), hostUserId: String(row.host_user_id), hostNickname: row.host_nickname || "Hôte", settings: (row.settings as OnlineLobbySettings) || { start: 501, doubleOut: true }, status: row.status || "waiting", createdAt: row.created_at || new Date().toISOString(), updatedAt: row.updated_at || undefined, players: mappedPlayers, playersCount: mappedPlayers.length, isFull: mappedPlayers.filter((p) => p.role !== "spectator").length >= Number(row.max_players ?? 2) };
}
async function loadSupabaseLobbyWithPlayers(codeInput: string): Promise<OnlineLobby | null> {
  const code = safeUpper(codeInput); if (!code) return null;
  const { data: lobby, error: lobbyError } = await supabase.from("online_lobbies").select("*").eq("code", code).limit(1).maybeSingle();
  if (lobbyError) throw new Error(lobbyError.message || "Impossible de lire ce salon."); if (!lobby) return null;
  const { data: players, error: playersError } = await supabase.from("online_lobby_players").select("*").eq("lobby_code", code).order("joined_at", { ascending: true });
  if (playersError) throw new Error(playersError.message || "Impossible de lire les joueurs du salon.");
  return mapLobbyRow(lobby as any, players || []);
}

// ============================================================
// ✅ NAS session guard
// - anti-boucle: cache dernière session valide
// - anti-rafale: mutualise les restores concurrents
// - tolère une micro-fenêtre où /auth/me n'est pas encore stabilisé
// ============================================================
let __nasEnsureInFlight: Promise<AuthSession> | null = null;
let __nasLastGoodSession: AuthSession | null = null;
let __nasLastRestoreAt = 0;
const NAS_RESTORE_MIN_INTERVAL_MS = 60_000;

let __nasWarnAt = 0;
function warnNasOnce(label: string, extra?: any) {
  const nowTs = Date.now();
  if (nowTs - __nasWarnAt < 15000) return;
  __nasWarnAt = nowTs;
  if (extra !== undefined) console.warn(label, extra);
  else console.warn(label);
}

function isValidNasSession(session: AuthSession | null | undefined): session is AuthSession {
  const provider = String(session?.authProvider || "").trim().toLowerCase();
  return !!session
    && provider !== "supabase"
    && provider !== "supabase_failover"
    && !isSupabaseFailoverSession(session)
    && !!String(session?.token || "").trim()
    && !!String(session?.user?.id || session?.userId || "").trim();
}

function refreshNasSessionInBackground(reason: string) {
  if (__nasEnsureInFlight) return;

  __nasEnsureInFlight = (async () => {
    try {
      const refreshed = await nasRestoreSession({ timeoutMs: 1800 });
      if (isValidNasSession(refreshed)) {
        __nasLastGoodSession = refreshed;
        saveAuthToLS(refreshed);
        return refreshed;
      }
      return null;
    } catch (e) {
      warnNasOnce(`[onlineApi] NAS background restore skipped (${reason})`, e);
      return null;
    } finally {
      __nasEnsureInFlight = null;
    }
  })() as Promise<any>;
}

async function ensureNasSession(): Promise<AuthSession> {
  const cached = loadAuthFromLS();
  if (isValidNasSession(cached)) {
    __nasLastGoodSession = cached;
    const nowTs = Date.now();

    if (nowTs - __nasLastRestoreAt >= NAS_RESTORE_MIN_INTERVAL_MS) {
      __nasLastRestoreAt = nowTs;
      refreshNasSessionInBackground("cached-session");
    }

    return cached;
  }

  if (__nasEnsureInFlight) return __nasEnsureInFlight;

  const nowTs = Date.now();
  if (nowTs - __nasLastRestoreAt < NAS_RESTORE_MIN_INTERVAL_MS && isValidNasSession(__nasLastGoodSession)) {
    return __nasLastGoodSession!;
  }

  __nasEnsureInFlight = (async () => {
    __nasLastRestoreAt = nowTs;
    const session = await nasRestoreSession({ timeoutMs: 1800 });
    const token = String(session?.token || "").trim();
    const userId = String(session?.user?.id || session?.userId || "").trim();

    if (!token || !userId) {
      const cachedAuth = loadAuthFromLS();
      if (isValidNasSession(cachedAuth)) {
        __nasLastGoodSession = cachedAuth;
        warnNasOnce("[onlineApi] NAS restore incomplete -> keep cached session", {
          hasToken: !!token,
          hasUserId: !!userId,
          cachedUserId: cachedAuth?.user?.id || cachedAuth?.userId || null,
        });
        return cachedAuth;
      }
      if (isValidNasSession(__nasLastGoodSession)) {
        warnNasOnce("[onlineApi] NAS restore incomplete -> keep last good session", {
          hasToken: !!token,
          hasUserId: !!userId,
          cachedUserId: __nasLastGoodSession?.user?.id || __nasLastGoodSession?.userId || null,
        });
        return __nasLastGoodSession!;
      }
      throw new Error("Token NAS manquant. Reconnecte-toi.");
    }

    __nasLastGoodSession = session;
    saveAuthToLS(session);
    markAuthReady(!!session?.token);
      return session;
  })();

  try {
    return await __nasEnsureInFlight;
  } finally {
    __nasEnsureInFlight = null;
  }
}

// ============================================================
// Auth helpers
// ============================================================
async function ensureAuthedUser() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;

  const user = data?.session?.user;
  const session = data?.session;

  if (!user || !session) throw new Error("Non authentifié (reconnecte-toi).");
  return { user, session };
}

async function getOrCreateProfile(userId: string, fallbackNickname: string, authUser?: any): Promise<OnlineProfile | null> {
  if (isSupabaseRestCircuitOpen()) return null;
  const PROFILES_TABLE = await resolveProfilesTable();

  const { data: profileRow, error: selErr } = await supabase
    .from(PROFILES_TABLE)
    .select("*")
    .eq("id", userId)
    .limit(1)
    .maybeSingle();

  if (selErr) {
    if (!isSupabaseTransientUnavailableError(selErr)) console.warn("[onlineApi] profiles select error", selErr);
    return null;
  }

  // Profil existant : importe uniquement les champs sociaux encore vides.
  // Ainsi une photo, un pseudo ou un prénom choisis ensuite dans MON PROFIL
  // restent prioritaires et ne sont jamais écrasés à la reconnexion.
  if (profileRow) {
    if (authUser) {
      const socialPatch = buildMissingSocialProfilePatch(profileRow as any, authUser);
      if (Object.keys(socialPatch).length) {
        const hydrated = await writeWithColumnFallback<any>(
          async (obj) => {
            const { data, error } = await supabase
              .from(PROFILES_TABLE)
              .update(obj as any)
              .eq("id", userId)
              .select()
              .single();
            return { data, error };
          },
          socialPatch,
          { maxStrips: 16, debugLabel: `profiles social hydrate (${PROFILES_TABLE})` }
        );
        if (!hydrated.error && hydrated.data) return mapProfile(hydrated.data as any);
        if (hydrated.error) {
          console.warn("[onlineApi] social profile hydration skipped", hydrated.error);
        }
      }
    }
    return mapProfile(profileRow as any);
  }

  const socialSeed = authUser ? extractSocialProfileSeed(authUser) : null;
  const baseNick = String(socialSeed?.nickname || fallbackNickname || "")
    .trim()
    .replace(/^mailto:/i, "")
    .replace(/@.*$/, "")
    .replace(/\s+/g, "-")
    .replace(/[^a-zA-Z0-9._-]/g, "")
    .slice(0, 24) || "Player";

  const isUniqueViolation = (err: any) => {
    const code = err?.code ?? err?.details ?? err?.message;
    return String(code || "").includes("23505") || String(code || "").toLowerCase().includes("duplicate");
  };

  for (let attempt = 0; attempt < 6; attempt++) {
    const nick = attempt === 0 ? baseNick : `${baseNick}-${Math.floor(Math.random() * 900 + 100)}`;
    const payload = authUser
      ? {
          ...buildSocialProfileCreatePayload(authUser, userId),
          nickname: nick,
          // Si le display name normalisé est vide/générique, le nickname unique reste le secours.
          display_name: socialSeed?.displayName || nick,
        }
      : {
          id: userId,
          user_id: userId,
          nickname: nick,
          display_name: nick,
          country: null,
          avatar_url: null,
          updated_at: new Date().toISOString(),
        };

    const res = await writeWithColumnFallback<any>(
      async (obj) => {
        const { data, error } = await supabase
          .from(PROFILES_TABLE)
          .upsert(obj as any, { onConflict: "id" })
          .select()
          .single();
        return { data, error };
      },
      payload,
      { maxStrips: 16, debugLabel: `profiles upsert (${PROFILES_TABLE})` }
    );

    if (!res.error) return mapProfile(res.data as any);

    if (isUniqueViolation(res.error)) {
      console.warn("[onlineApi] profiles upsert nickname collision — retry", { nick });
      continue;
    }

    console.warn("[onlineApi] profiles upsert error", res.error);
    return null;
  }

  console.warn("[onlineApi] profiles upsert error: too many nickname collisions");
  return null;
}

function privateNasCapabilityCacheKey(supabaseUserId: string): string {
  return `${PRIVATE_NAS_CAPABILITY_PREFIX}${String(supabaseUserId || "unknown")}`;
}

function readPrivateNasCapabilityCache(supabaseUserId: string): PrivateNasCapability | null {
  if (__privateNasCapabilityMemory?.supabaseUserId === supabaseUserId && Date.now() - __privateNasCapabilityMemory.checkedAt < PRIVATE_NAS_CAPABILITY_TTL_MS) {
    return __privateNasCapabilityMemory;
  }
  try {
    const raw = localStorage.getItem(privateNasCapabilityCacheKey(supabaseUserId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PrivateNasCapability;
    if (!parsed?.checkedAt || Date.now() - parsed.checkedAt >= PRIVATE_NAS_CAPABILITY_TTL_MS) return null;
    __privateNasCapabilityMemory = parsed;
    return parsed;
  } catch {
    return null;
  }
}

function writePrivateNasCapabilityCache(capability: PrivateNasCapability): PrivateNasCapability {
  __privateNasCapabilityMemory = capability;
  try {
    if (capability.supabaseUserId) {
      localStorage.setItem(privateNasCapabilityCacheKey(capability.supabaseUserId), JSON.stringify(capability));
    }
  } catch {}
  return capability;
}

function mergeOnlineProfiles(primary: OnlineProfile | null, fallback: OnlineProfile | null): OnlineProfile | null {
  if (!primary) return fallback;
  if (!fallback) return primary;
  const meaningful = (value: any) => value !== undefined && value !== null && (!(typeof value === "string") || value.trim() !== "");
  const merged: any = { ...fallback };
  for (const [key, value] of Object.entries(primary as any)) {
    if (meaningful(value)) merged[key] = value;
  }
  merged.preferences = { ...((fallback as any)?.preferences || {}), ...((primary as any)?.preferences || {}) };
  merged.privateInfo = { ...((fallback as any)?.privateInfo || {}), ...((primary as any)?.privateInfo || {}) };

  // IMPORTANT — Supabase `profiles` reste l'autorité du profil léger. Le fallback
  // NAS ne peut compléter que les champs absents ; il ne doit pas conserver une
  // ancienne identité parallèle dans `privateInfo.nickname` / `avatarDataUrl`, car
  // plusieurs écrans legacy consultent encore ces alias avant les champs modernes.
  const canonicalNickname = String((primary as any)?.nickname || (primary as any)?.displayName || "").trim();
  const canonicalDisplayName = String((primary as any)?.displayName || (primary as any)?.nickname || "").trim();
  const canonicalAvatarUrl = String((primary as any)?.avatarUrl || "").trim();

  if (canonicalNickname) {
    merged.nickname = canonicalNickname;
    merged.displayName = canonicalDisplayName || canonicalNickname;
    merged.privateInfo = { ...(merged.privateInfo || {}), nickname: canonicalNickname };
  }

  if (canonicalAvatarUrl) {
    merged.avatarUrl = canonicalAvatarUrl;
    // Neutralise les anciens champs NAS qui, sinon, peuvent masquer avatarUrl
    // dans un composant encore écrit `avatarDataUrl || avatarUrl`.
    delete merged.avatarDataUrl;
    delete merged.avatar_data_url;
    delete merged.avatar;
    delete merged.photoUrl;
    delete merged.photo_url;
  }

  return merged as OnlineProfile;
}

function mergeDefinedRecord(base: Record<string, any> | null | undefined, patch: Record<string, any> | null | undefined): Record<string, any> {
  const out: Record<string, any> = { ...(base || {}) };
  for (const [key, value] of Object.entries(patch || {})) {
    if (value !== undefined) out[key] = value;
  }
  return out;
}

async function probePrivateNasCapabilityForSession(
  session: any,
  nickname: string,
  opts?: { force?: boolean; bootstrapProfile?: boolean }
): Promise<PrivateNasCapability> {
  const supabaseUserId = String(session?.user?.id || "").trim();
  if (!supabaseUserId || !session?.access_token) {
    return { checked: true, authorized: false, reason: "no_supabase_session", supabaseUserId: supabaseUserId || null, checkedAt: Date.now() };
  }
  if (!opts?.force) {
    const cached = readPrivateNasCapabilityCache(supabaseUserId);
    if (cached) return cached;
  }

  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const capabilityTimeoutMs = opts?.force ? 12_000 : 4_500;
  const timer = ctrl && typeof window !== "undefined" ? window.setTimeout(() => ctrl.abort(), capabilityTimeoutMs) : null;
  try {
    const res = await fetch(`${getApiUrl()}/auth/supabase/nas-capability`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        accessToken: session.access_token,
        nickname,
        bootstrapProfile: opts?.bootstrapProfile !== false,
      }),
      signal: ctrl?.signal,
    });
    const text = await res.text();
    let json: any = null;
    try { json = text ? JSON.parse(text) : null; } catch {}
    if (!res.ok) throw new Error(json?.message || json?.error || text || `Capability NAS HTTP ${res.status}`);
    return writePrivateNasCapabilityCache({
      checked: true,
      authorized: json?.authorized === true,
      reason: json?.reason || null,
      supabaseUserId,
      canonicalUserId: String(json?.canonicalUserId || "").trim() || null,
      user: json?.user || null,
      profile: json?.profile || null,
      storage: json?.storage || null,
      profileSync: json?.profileSync || null,
      checkedAt: Date.now(),
    });
  } catch (error: any) {
    const cached = readPrivateNasCapabilityCache(supabaseUserId);
    if (cached?.authorized) return cached;
    return {
      checked: false,
      authorized: false,
      reason: error?.name === "AbortError" ? "capability_timeout" : "capability_unavailable",
      supabaseUserId,
      checkedAt: Date.now(),
    };
  } finally {
    if (timer && typeof window !== "undefined") window.clearTimeout(timer);
  }
}

async function getPrivateNasCapability(opts?: { force?: boolean }): Promise<PrivateNasCapability> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data?.session?.user) {
    return { checked: true, authorized: false, reason: "not_signed_in", checkedAt: Date.now() };
  }
  const user = data.session.user;
  const meta = (user.user_metadata || {}) as any;
  const nickname = meta?.nickname || meta?.displayName || user.email || "Player";
  return probePrivateNasCapabilityForSession(data.session, nickname, { force: opts?.force, bootstrapProfile: true });
}

async function bridgeSupabaseSessionToNas(session: any, userAuth: UserAuth, profile: OnlineProfile | null, force = false): Promise<AuthSession | null> {
  // En mode public/hybride, Supabase authentifie l’utilisateur, mais le backend NAS
  // reste l’API de contrôle des quotas et des objets R2. On échange donc le token
  // Supabase contre une session NAS interne, sans stocker les données lourdes dans Supabase.
  if (!force && !shouldUsePrivateNasDataSync()) return null;
  const accessToken = String(session?.access_token || "").trim();
  if (!accessToken) return null;

  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const bridgeTimeoutMs = force ? 15_000 : 5_000;
  const timer = ctrl ? window.setTimeout(() => ctrl.abort(), bridgeTimeoutMs) : null;
  try {
    const res = await fetch(`${getApiUrl()}/auth/supabase/bridge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        accessToken,
        nickname: userAuth.nickname,
      }),
      signal: ctrl?.signal,
    });
    const text = await res.text();
    let json: any = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    if (!res.ok) {
      throw new Error(json?.message || json?.error || text || `Bridge Supabase/NAS HTTP ${res.status}`);
    }
    const token = String(json?.token || json?.accessToken || "").trim();
    if (!token) throw new Error("Bridge Supabase/NAS invalide : token NAS absent.");
    const bridgedUser = json?.user || {};
    const bridgedProfile = json?.profile || profile || null;
    const supabaseUserId = String(userAuth.id || session?.user?.id || "").trim();
    const canonicalUserId = String(bridgedUser?.id || json?.userId || json?.canonicalUserId || "").trim();

    // Le résultat du bridge garde DEUX identités explicites :
    // - user.id / userId = UID Supabase stable pour React + IndexedDB
    // - canonicalUserId = alias technique NAS pour les routes privées
    // Avant V15, ce helper retournait user.id=usr_* ; certains appels
    // saveAuthToLS() remplaçaient alors la session primaire quelques secondes
    // après le login et l'application rechargeait un autre store.
    const bridged: AuthSession = {
      token,
      refreshToken: String(json?.refreshToken || session?.refresh_token || ""),
      expiresAt: json?.expiresAt ? Date.parse(json.expiresAt) : (Number(session?.expires_at || 0) || null),
      userId: supabaseUserId || canonicalUserId,
      canonicalUserId: canonicalUserId && canonicalUserId !== supabaseUserId ? canonicalUserId : null,
      supabaseUserId: supabaseUserId || null,
      user: {
        id: supabaseUserId || canonicalUserId,
        email: bridgedUser?.email || userAuth.email,
        nickname: bridgedUser?.nickname || userAuth.nickname,
        createdAt: Number(bridgedUser?.createdAt || userAuth.createdAt || now()),
      },
      profile: bridgedProfile,
      authProvider: "nas",
      degradedMode: false,
    };

    // Les clés NAS reçoivent uniquement la variante technique canonique.
    const nasTechnicalSession: AuthSession = canonicalUserId
      ? {
          ...bridged,
          userId: canonicalUserId,
          user: { ...(bridged.user as any), id: canonicalUserId },
        }
      : bridged;
    saveNasTokens(nasTechnicalSession, { silent: true });
    return bridged;
  } finally {
    if (timer) window.clearTimeout(timer);
  }
}

function buildSessionFromNasBridgeResponse(json: any, fallbackEmail?: string): AuthSession {
  const user = json?.user || {};
  const profile = json?.profile || null;
  const token = String(json?.token || json?.accessToken || json?.access_token || "").trim();
  const refreshToken = String(json?.refreshToken || json?.refresh_token || "").trim();
  const rawExpiresAt = json?.expiresAt ?? json?.expires_at ?? null;
  const expiresAt = typeof rawExpiresAt === "number"
    ? (rawExpiresAt > 0 && rawExpiresAt < 1_000_000_000_000 ? rawExpiresAt * 1000 : rawExpiresAt)
    : rawExpiresAt
      ? Date.parse(String(rawExpiresAt))
      : null;
  const provider = String(json?.authProvider || json?.auth_provider || "nas");
  const degradedMode = json?.degradedMode === true || provider === "supabase_failover";
  const canonicalUserId = String(user?.id || json?.userId || json?.canonicalUserId || "").trim();
  const supabaseUserId = String(json?.supabaseUserId || json?.bridge?.supabaseUserId || "").trim();
  const stableUserId = supabaseUserId || canonicalUserId;
  const session: AuthSession = {
    token,
    refreshToken,
    expiresAt: Number.isFinite(Number(expiresAt)) ? Number(expiresAt) : null,
    userId: stableUserId || null,
    canonicalUserId: canonicalUserId && canonicalUserId !== stableUserId ? canonicalUserId : null,
    user: {
      id: stableUserId,
      email: user?.email || fallbackEmail || undefined,
      nickname: String(user?.nickname || profile?.displayName || profile?.nickname || (fallbackEmail ? String(fallbackEmail).split("@")[0] : "Player")),
      createdAt: Number(user?.createdAt || (user?.created_at ? Date.parse(user.created_at) : Date.now())),
    },
    profile,
    authProvider: degradedMode ? "supabase_failover" : provider === "supabase" ? "supabase" : "nas",
    degradedMode,
    supabaseUserId: supabaseUserId || null,
  };
  if (!session.token || !session.user?.id) {
    throw new Error("Réponse de connexion invalide : session absente.");
  }

  if (degradedMode) {
    // Le token est un JWT Supabase : ne jamais le ranger dans les clés NAS.
    try {
      localStorage.removeItem(NAS_TOKEN_KEY);
      localStorage.removeItem(NAS_REFRESH_KEY);
    } catch {}
    rememberCanonicalUserMapping({
      email: session.user.email,
      canonicalUserId: session.canonicalUserId || canonicalUserId || session.user.id,
      supabaseUserId: session.supabaseUserId,
    });
  } else {
    const nasTechnicalSession: AuthSession = session.supabaseUserId && canonicalUserId
      ? {
          ...session,
          userId: canonicalUserId,
          canonicalUserId,
          user: { ...session.user, id: canonicalUserId },
        }
      : session;
    saveNasTokens(nasTechnicalSession, { silent: !!session.supabaseUserId });
  }

  saveAuthToLS(session);
  markAuthReady(true);
  return session;
}

async function publicSupabaseViaBackend(kind: "login" | "register", payload: LoginPayload | SignupPayload): Promise<AuthSession> {
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctrl ? window.setTimeout(() => ctrl.abort(), 10000) : null;
  try {
    let res: Response;
    try {
      res = await fetch(`${getApiUrl()}/auth/supabase/${kind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: payload.email,
          password: payload.password,
          nickname: (payload as any).nickname || (payload.email ? String(payload.email).split("@")[0] : "Player"),
        }),
        signal: ctrl?.signal,
      });
    } catch (networkError: any) {
      const msg = String(networkError?.message || networkError || "");
      throw new Error(`Impossible de joindre le backend NAS/R2 pour ${kind === "register" ? "créer" : "connecter"} le compte public. URL: ${getApiUrl()}. Détail: ${msg || "erreur réseau"}`);
    }
    const text = await res.text();
    let json: any = null;
    try { json = text ? JSON.parse(text) : null; } catch {}
    if (!res.ok) {
      throw new Error(json?.message || json?.error || text || `Bridge public Supabase HTTP ${res.status}`);
    }
    return buildSessionFromNasBridgeResponse(json, payload.email);
  } finally {
    if (timer) window.clearTimeout(timer);
  }
}

async function tryNasLoginWithoutInvitation(payload: LoginPayload): Promise<AuthSession | null> {
  try {
    const session = await nasLogin({ email: payload.email, password: payload.password, nickname: payload.nickname });
    if (session?.token) {
      session.authProvider = "nas";
      session.degradedMode = false;
      saveAuthToLS(session);
      markAuthReady(true);

      const canonicalUserId = String(session.user?.id || session.userId || "").trim();
      rememberCanonicalUserMapping({ email: payload.email, canonicalUserId });
      // Ne bloque jamais la connexion NAS : la copie Supabase est créée/vérifiée en arrière-plan.
      if (__SUPABASE_ENV__.hasEnv && canonicalUserId && payload.email && payload.password) {
        void ensureSupabaseAuthBackup({
          email: payload.email,
          password: payload.password,
          nickname: session.user?.nickname || payload.nickname,
          canonicalUserId,
        }).catch((error) => console.warn("[onlineApi] Supabase auth backup failed", error));
      }
      return session;
    }
  } catch (error: any) {
    const msg = String(error?.message || error || "");
    const status = Number(error?.status || 0);
    // 401 = normal pour un compte public Supabase dont le mot de passe NAS interne
    // est aléatoire. En revanche, un 5xx signifie que la connexion NAS est cassée :
    // on le remonte pour ne plus afficher à tort “Invalid login credentials”.
    if (status >= 500 || /Internal Server Error|Erreur login|failed \(500\)|Backend NAS trop lent/i.test(msg)) {
      throw error;
    }
    console.warn("[onlineApi] fallback NAS login skipped", error);
  }
  return null;
}

async function buildAuthSessionFromSupabaseUncoalesced(opts?: { allowNasFailure?: boolean }): Promise<AuthSession | null> {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) {
    console.warn("[onlineApi] getSession error", sessionError);
    return null;
  }

  const session = sessionData.session;
  const user = session?.user;
  if (!user) return null;

  // Une session Supabase fraîche est l'autorité du compte courant. Nettoie les
  // restes techniques d'un compte précédent avant le bridge NAS / les accès R2.
  clearStaleAccountCredentialsForSupabaseUser(user);

  const meta = (user.user_metadata || {}) as any;
  const socialSeed = extractSocialProfileSeed(user);
  const nickname =
    socialSeed.nickname ||
    meta?.nickname ||
    meta?.full_name ||
    meta?.name ||
    user.email ||
    "Player";
  const supabaseUserId = String(user.id || "");

  const supabaseUserAuth: UserAuth = {
    id: supabaseUserId,
    email: user.email ?? undefined,
    nickname,
    createdAt: user.created_at ? Date.parse(user.created_at) : now(),
  };

  let profile = await getOrCreateProfile(supabaseUserId, nickname, user);
  // V134 — une panne PostgREST ne doit JAMAIS effacer le dernier profil compte
  // valide déjà stocké sur l'appareil. V132 pouvait construire une session avec
  // profile=null puis l'écrire dans localStorage, ce qui faisait retomber MON
  // PROFIL sur le nickname social/email au prochain démarrage.
  if (!profile) profile = cachedProfileForSupabaseUser(user);
  let privateNasCapability: PrivateNasCapability | null = null;
  try {
    privateNasCapability = await probePrivateNasCapabilityForSession(session, nickname, { bootstrapProfile: true });
    if (privateNasCapability.authorized && privateNasCapability.profile) {
      // Identité compte multi-appareils : Supabase est la source canonique.
      // Le profil NAS reste uniquement un fallback pour compléter les champs
      // absents ; il ne doit jamais réinjecter un ancien nom/avatar sur un
      // téléphone quelques secondes après la réhydratation Supabase.
      profile = mergeOnlineProfiles(profile, privateNasCapability.profile);
    }
  } catch (capabilityError) {
    console.warn("[onlineApi] private NAS capability probe ignored", capabilityError);
  }

  let bridgedCanonicalUserId = "";
  try {
    const bridged = await bridgeSupabaseSessionToNas(session, supabaseUserAuth, profile);
    if (bridged?.token) {
      // Le bridge NAS ne devient plus la session primaire de l'application.
      // Il ne sert qu'à fournir le JWT technique utilisé par les routes privées.
      bridgedCanonicalUserId = String((bridged as any)?.canonicalUserId || bridged.user?.id || bridged.userId || "").trim();
      try {
        // Session NAS = credential technique uniquement. Elle conserve l'alias
        // canonique NAS mais porte aussi le Supabase UID afin que nasApi sache
        // explicitement qu'elle ne doit jamais émettre dc-auth-changed.
        saveNasTokens({
          ...(bridged as any),
          userId: bridgedCanonicalUserId || bridged.userId || null,
          canonicalUserId: bridgedCanonicalUserId || null,
          supabaseUserId,
          user: { ...(bridged.user as any), id: bridgedCanonicalUserId || bridged.user?.id },
        }, { silent: true });
      } catch {}
      rememberCanonicalUserMapping({
        email: user.email,
        canonicalUserId: bridgedCanonicalUserId || supabaseUserId,
        supabaseUserId,
      });
    }
  } catch (bridgeError) {
    console.warn("[onlineApi] private NAS bridge unavailable; keeping Supabase session", bridgeError);
  }

  const canonicalUserId = String(bridgedCanonicalUserId || privateNasCapability?.canonicalUserId || resolveCanonicalUserId(user) || supabaseUserId);
  rememberCanonicalUserMapping({ email: user.email, canonicalUserId, supabaseUserId });

  const authSession: AuthSession = {
    token: session?.access_token ?? "",
    refreshToken: (session as any)?.refresh_token ?? "",
    expiresAt: (session as any)?.expires_at ?? null,
    userId: supabaseUserId,
    canonicalUserId: canonicalUserId && canonicalUserId !== supabaseUserId ? canonicalUserId : null,
    user: {
      ...supabaseUserAuth,
      id: supabaseUserId,
    },
    profile,
    authProvider: "supabase",
    degradedMode: false,
    supabaseUserId,
  };

  // En secours, ne jamais recopier le JWT Supabase dans la clé JWT NAS.
  if (authSession.degradedMode) {
    try {
      localStorage.removeItem(NAS_TOKEN_KEY);
      localStorage.removeItem(NAS_REFRESH_KEY);
    } catch {}
  }

  saveAuthToLS(authSession);
  markAuthReady(!!authSession?.token);
  return authSession;
}

let __buildAuthFromSupabaseInFlight: Promise<AuthSession | null> | null = null;

async function buildAuthSessionFromSupabase(opts?: { allowNasFailure?: boolean }): Promise<AuthSession | null> {
  if (__buildAuthFromSupabaseInFlight) return __buildAuthFromSupabaseInFlight;
  const task = buildAuthSessionFromSupabaseUncoalesced(opts);
  __buildAuthFromSupabaseInFlight = task;
  try {
    return await task;
  } finally {
    if (__buildAuthFromSupabaseInFlight === task) __buildAuthFromSupabaseInFlight = null;
  }
}

// ============================================================
// Compte utilisateur unique
// ============================================================
async function ensureAutoSession(): Promise<AuthSession | null> {
  if (isNasProviderEnabled()) {
    try {
      return await ensureNasSession();
    } catch {
      return null;
    }
  }

  const existing = await buildAuthSessionFromSupabase();
  return existing?.user?.id ? existing : null;
}

async function ensureAnonymousSession(): Promise<AuthSession | null> {
  return await ensureAutoSession();
}

// ============================================================
// Error mapping (login)
// ============================================================
function normalizeAuthErrorMessage(msg: string) {
  const m = String(msg || "").toLowerCase();

  if (m.includes("email not confirmed") || m.includes("email_not_confirmed")) {
    return "Email non confirmé. Clique sur le lien reçu par email, puis réessaie (ou renvoie l’email de confirmation).";
  }
  if (m.includes("invalid login credentials")) {
    return "Identifiants invalides (email ou mot de passe).";
  }
  if (m.includes("user not found")) {
    return "Compte introuvable (vérifie l’email).";
  }

  return msg || "Erreur de connexion.";
}

// ============================================================
// Public AUTH
// ============================================================
let __publicAuthHydrationPromise: Promise<AuthSession | null> | null = null;

function buildFastPublicAuthSession(session: any): AuthSession | null {
  const user = session?.user;
  if (!user?.id) return null;

  // Ne conserve un cache bridge/profil que s'il appartient avec certitude au
  // compte Supabase qui vient d'être authentifié. Aucun appel réseau ici.
  clearStaleAccountCredentialsForSupabaseUser(user);
  const cached = loadAuthFromLS();
  const cachedForSameAccount = cachedAuthMatchesSupabaseUser(cached, user) ? cached : null;
  const meta = (user.user_metadata || {}) as any;
  const socialSeed = extractSocialProfileSeed(user);
  const nickname =
    socialSeed.nickname ||
    meta?.nickname ||
    meta?.full_name ||
    meta?.name ||
    user.email ||
    "Player";
  const supabaseUserId = String(user.id || "");
  const canonicalUserId = String(
    cachedForSameAccount?.canonicalUserId ||
    (cachedForSameAccount?.user?.id && cachedForSameAccount?.user?.id !== supabaseUserId ? cachedForSameAccount.user.id : "") ||
    resolveCanonicalUserId(user) ||
    supabaseUserId,
  );

  const fastSession: AuthSession = {
    token: String(session?.access_token || ""),
    refreshToken: String(session?.refresh_token || ""),
    expiresAt: session?.expires_at ?? null,
    userId: supabaseUserId,
    canonicalUserId: canonicalUserId && canonicalUserId !== supabaseUserId ? canonicalUserId : null,
    user: {
      id: supabaseUserId,
      email: user.email ?? undefined,
      nickname,
      createdAt: user.created_at ? Date.parse(user.created_at) : now(),
    },
    profile: cachedForSameAccount?.profile || null,
    authProvider: "supabase",
    degradedMode: false,
    supabaseUserId,
  };

  saveAuthToLS(fastSession);
  markAuthReady(!!fastSession.token);
  return fastSession;
}

function schedulePublicAuthHydration(): void {
  if (typeof window === "undefined") return;
  scheduleRuntimeIdle(() => {
    if (__publicAuthHydrationPromise) return;
    __publicAuthHydrationPromise = buildAuthSessionFromSupabase({ allowNasFailure: true })
      .catch((error) => {
        console.warn("[onlineApi] deferred public auth hydration ignored", error);
        return null;
      })
      .finally(() => {
        __publicAuthHydrationPromise = null;
      });
  }, { timeoutMs: 5000, fallbackDelayMs: 1200 });
}

async function signupPublic(payload: SignupPayload): Promise<AuthSession> {
  clearExplicitLogout();
  resumeSupabaseAuthRuntime();
  const email = payload.email?.trim();
  const password = payload.password?.trim();
  const nickname = payload.nickname?.trim() || (email ? email.split("@")[0] : "Player");
  if (!email || !password) throw new Error("Pour créer un compte public, email et mot de passe sont requis.");
  if (!__SUPABASE_ENV__.hasEnv) throw new Error("Backend public Supabase non configuré sur cette version de l'application.");
  try {
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { nickname, displayName: nickname } } });
    if (error) throw error;
    if (!data?.session) {
      if (data?.user) throw new Error("Compte public créé. Confirme ton adresse e-mail avec le message envoyé par MULTISPORTS SCORING, puis connecte-toi.");
      throw new Error("Compte public créé mais aucune session Supabase n'a été retournée.");
    }
    const session = buildFastPublicAuthSession(data.session);
    if (!session) throw new Error("Compte créé, mais impossible d'ouvrir la session publique.");
    // Profil, capability NAS et bridge sont utiles, mais ne doivent plus retarder
    // l'ouverture de l'application. Ils se construisent au prochain idle.
    schedulePublicAuthHydration();
    return session;
  } catch (error: any) {
    const msg = String(error?.message || error || "");
    if (/already registered|user already registered|already exists|existe déjà/i.test(msg)) throw new Error("Un compte public existe déjà avec cet email. Utilise “J’ai déjà un compte”.");
    throw error instanceof Error ? error : new Error(msg || "Création du compte public impossible.");
  }
}

async function loginPublic(payload: LoginPayload): Promise<AuthSession> {
  // Une connexion volontaire annule immédiatement le verrou de logout et
  // réactive le client Supabase qui a pu être stoppé lors de la déconnexion.
  clearExplicitLogout();
  resumeSupabaseAuthRuntime();

  const email = payload.email?.trim();
  const password = payload.password?.trim();
  if (!email || !password) throw new Error("Email et mot de passe requis pour se connecter.");
  if (!__SUPABASE_ENV__.hasEnv) throw new Error("Backend public Supabase non configuré sur cette version de l'application.");

  let supabaseError: any = null;

  try {
    const signInResult: any = await Promise.race([
      supabase.auth.signInWithPassword({ email, password }),
      new Promise((_, reject) => window.setTimeout(() => reject(new Error("Supabase ne répond pas (timeout 9000ms).")), 9000)),
    ]);
    const { data, error } = signInResult || {};
    if (error) throw error;

    // Changement de compte : purge immédiatement les JWT NAS/compat qui ne
    // correspondent pas au nouvel utilisateur AVANT toute lecture de backup.
    if (data?.session?.user) clearStaleAccountCredentialsForSupabaseUser(data.session.user);

    const session = buildFastPublicAuthSession(data?.session);
    if (!session) throw new Error("Impossible de récupérer la session Supabase après la connexion.");
    // IMPORTANT : ne plus attendre profil + NAS capability + bridge ici. Sur
    // Android cela pouvait prolonger la connexion plusieurs secondes et entrer
    // en concurrence avec le callback OAuth / le premier rendu de navigation.
    schedulePublicAuthHydration();
    return session;
  } catch (error: any) {
    supabaseError = error;
    console.warn("[onlineApi] direct Supabase login failed; trying legacy NAS compatibility", error);
  }

  // COMPATIBILITÉ ABSOLUE : l’UI promet que les anciens comptes NAS déjà créés
  // se reconnectent ici sans retaper le code d’invitation. Cette voie avait été
  // perdue pendant la migration Supabase/OAuth. On la restaure en fallback doux.
  try {
    const legacy = await tryNasLoginWithoutInvitation({ email, password, nickname: payload.nickname });
    if (legacy?.user?.id && legacy?.token) {
      clearExplicitLogout();
      saveAuthToLS(legacy);
      markAuthReady(true);
      return legacy;
    }
  } catch (legacyError) {
    console.warn("[onlineApi] legacy NAS login fallback unavailable", legacyError);
  }

  const rawMessage = String(supabaseError?.message || supabaseError || "Connexion impossible.");
  throw new Error(normalizeAuthErrorMessage(rawMessage));
}

async function ensureNasAccountFailoverCopy(session: AuthSession, payload: LoginPayload | SignupPayload): Promise<void> {
  const email = String(payload.email || session.user?.email || "").trim();
  const password = String(payload.password || "").trim();
  const canonicalUserId = String(session.user?.id || session.userId || "").trim();
  if (!__SUPABASE_ENV__.hasEnv || !email || !password || !canonicalUserId) return;
  rememberCanonicalUserMapping({ email, canonicalUserId });
  await ensureSupabaseAuthBackup({
    email,
    password,
    nickname: session.user?.nickname || payload.nickname,
    canonicalUserId,
  });
}

async function signupWithInvitation(payload: SignupPayload): Promise<AuthSession> {
  clearExplicitLogout();
  const invitationCode = String(payload.invitationCode || "").trim();
  if (!invitationCode) throw new Error("Code d’invitation requis pour cet accès privé.");
  try { await supabase.auth.signOut(); } catch {}
  const s = await nasSignup({ ...payload, invitationCode });
  s.authProvider = "nas";
  s.degradedMode = false;
  saveAuthToLS(s);
  void ensureNasAccountFailoverCopy(s, payload).catch((error) => console.warn("[onlineApi] Supabase auth backup failed", error));
  return s;
}

async function loginWithInvitation(payload: LoginPayload): Promise<AuthSession> {
  clearExplicitLogout();
  const invitationCode = String(payload.invitationCode || "").trim();
  if (!invitationCode) throw new Error("Code d’invitation requis pour cet accès privé.");
  try { await supabase.auth.signOut(); } catch {}
  const s = await nasLogin({ ...payload, invitationCode });
  s.authProvider = "nas";
  s.degradedMode = false;
  saveAuthToLS(s);
  void ensureNasAccountFailoverCopy(s, payload).catch((error) => console.warn("[onlineApi] Supabase auth backup failed", error));
  return s;
}

async function signup(payload: SignupPayload): Promise<AuthSession> {
  // Compatibilité : les anciens appels restent branchés sur le provider historique.
  // Les écrans V7 utilisent désormais explicitement signupPublic ou signupWithInvitation.
  if (isNasProviderEnabled()) return signupWithInvitation(payload);
  return signupPublic(payload);
}

async function login(payload: LoginPayload): Promise<AuthSession> {
  // Compatibilité : les anciens appels restent branchés sur le provider historique.
  // Les écrans V7 utilisent désormais explicitement loginPublic ou loginWithInvitation.
  if (isNasProviderEnabled()) return loginWithInvitation(payload);
  return loginPublic(payload);
}

async function switchAccountInfrastructure(target: "public" | "nas"): Promise<AuthSession> {
  if (target === "public") {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw new Error(error.message || "Session Supabase publique indisponible.");
    if (!data?.session?.user) throw new Error("Aucune session publique Supabase disponible. Reconnecte le compte public avant de quitter le mode NAS privé.");
    const publicSession = await buildAuthSessionFromSupabase({ allowNasFailure: true });
    if (!publicSession) throw new Error("Impossible d'activer le mode public Supabase.");
    publicSession.authProvider = "supabase"; publicSession.degradedMode = false; saveAuthToLS(publicSession); markAuthReady(true); return publicSession;
  }
  const cached = loadAuthFromLS();
  if (String(cached?.authProvider || "") === "nas" && cached?.token) return cached;
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error(error.message || "Session Supabase publique indisponible.");
  const session = data?.session; const user = session?.user;
  if (!session || !user) throw new Error("Aucune session publique disponible pour ouvrir le NAS privé.");
  const meta = (user.user_metadata || {}) as any; const nickname = meta?.nickname || meta?.displayName || user.email || "Player";
  const capability = await probePrivateNasCapabilityForSession(session, nickname, { force: true, bootstrapProfile: true });
  const userAuth: UserAuth = { id: String(user.id), email: user.email ?? undefined, nickname, createdAt: user.created_at ? Date.parse(user.created_at) : now() };
  const supabaseProfile = await getOrCreateProfile(String(user.id), nickname, user);
  const profile = mergeOnlineProfiles(supabaseProfile, capability.profile || null);

  // IMPORTANT : /nas-capability est un pré-contrôle UX, pas l'autorité finale.
  // Sur Android/NAS au réveil il peut expirer ou être momentanément indisponible.
  // On tente donc TOUJOURS le bridge lorsque l'utilisateur demande explicitement
  // le NAS. Le endpoint /auth/supabase/bridge reste l'autorité serveur et refuse
  // lui-même les comptes réellement non autorisés.
  let bridged: AuthSession | null = null;
  try {
    bridged = await bridgeSupabaseSessionToNas(session, userAuth, profile, true);
  } catch (bridgeError: any) {
    if (capability.checked && !capability.authorized) {
      throw new Error("Ce compte n'est pas autorisé à accéder au NAS privé du fondateur.");
    }
    throw new Error(`NAS privé temporairement inaccessible : ${bridgeError?.message || bridgeError}`);
  }
  if (!bridged?.token) throw new Error("Le NAS privé n'a pas pu être activé pour ce compte.");
  bridged.authProvider = "nas"; bridged.degradedMode = false; saveAuthToLS(bridged); markAuthReady(true); return bridged;
}

// ============================================================
// HASH-ROUTER AUTH (/#/auth/...)
// ============================================================
async function maybeConsumeAuthRedirectFromHash(): Promise<void> {
  if (typeof window === "undefined") return;

  const rawHash = String(window.location.hash || "");
  if (!rawHash) return;

  // Le callback OAuth possède son propre échange PKCE dans App.tsx. Laisser
  // restoreSession() consommer le même code en parallèle provoquait deux
  // exchangeCodeForSession(), supprimait le verifier PKCE et pouvait ensuite
  // retomber sur la session de l'ancien compte.
  if (rawHash.startsWith("#/auth/callback")) return;

  const qIndex = rawHash.indexOf("?");
  if (qIndex >= 0) {
    const query = rawHash.slice(qIndex + 1);
    const sp = new URLSearchParams(query);
    const code = sp.get("code");
    if (code) {
      try {
        await supabase.auth.exchangeCodeForSession(code);
      } catch (e) {
        console.warn("[onlineApi] exchangeCodeForSession failed", e);
      }
      return;
    }
  }

  const lastHash = rawHash.lastIndexOf("#");
  if (lastHash >= 0) {
    const frag = rawHash.slice(lastHash + 1);
    if (frag.includes("access_token=") || frag.includes("refresh_token=")) {
      const sp = new URLSearchParams(frag);
      const access_token = sp.get("access_token") || "";
      const refresh_token = sp.get("refresh_token") || "";
      if (access_token && refresh_token) {
        try {
          await supabase.auth.setSession({ access_token, refresh_token });
        } catch (e) {
          console.warn("[onlineApi] setSession failed", e);
        }
      }
    }
  }
}


function markAuthReady(v: boolean) {
  __authReady = !!v;
}

export function isOnlineAuthReady(): boolean {
  return __authReady;
}

async function waitOnlineAuthReady(timeoutMs = 4000): Promise<boolean> {
  const start = Date.now();
  while (!__authReady) {
    if (Date.now() - start > timeoutMs) return false;
    await new Promise((r) => setTimeout(r, 50));
  }
  return true;
}
async function restoreSession(): Promise<AuthSession | null> {
  if (isExplicitlyLoggedOut()) {
    markAuthReady(false);
    return null;
  }

  // En build public, la session Supabase ACTUELLE est toujours l'autorité de
  // compte. C'est ce qui empêche une session NAS mise en cache par l'utilisateur
  // précédent de reprendre la main après une connexion Google/Facebook/email.
  if (!isNasProviderEnabled()) {
    try {
      await maybeConsumeAuthRedirectFromHash();
      const liveSupabase = await getLiveSupabaseSession();
      if (liveSupabase?.user) {
        clearStaleAccountCredentialsForSupabaseUser(liveSupabase.user);
        const cachedForSameAccount = loadAuthFromLS();
        if (isValidNasSession(cachedForSameAccount) && cachedAuthMatchesSupabaseUser(cachedForSameAccount, liveSupabase.user)) {
          // Compatibilité NAS conservée uniquement comme jeton technique.
          __nasLastGoodSession = cachedForSameAccount;
          saveNasTokens(cachedForSameAccount, { silent: true });
        }

        const live = await buildAuthSessionFromSupabase({ allowNasFailure: true });
        if (live) {
          try { importHistoryFromCloud({ maxPages: 2, pageSize: 150 }).catch(() => {}); } catch {}
          return live;
        }
      }
    } catch (error) {
      console.warn("[onlineApi] live Supabase restore preflight skipped", error);
    }
  }

  // Sans session Supabase active, les anciens comptes NAS restent compatibles.
  const cachedNas = loadAuthFromLS();
  if (isValidNasSession(cachedNas)) {
    __nasLastGoodSession = cachedNas;
    saveNasTokens(cachedNas, { silent: true });
    markAuthReady(true);
    return cachedNas;
  }

  if (isSupabaseFailoverSession(cachedNas)) {
    const liveSupabase = await getLiveSupabaseSession();
    if (liveSupabase?.user && cachedAuthMatchesSupabaseUser(cachedNas, liveSupabase.user)) {
      markAuthReady(true);
      return cachedNas;
    }
  }

  if (isNasProviderEnabled()) return null;

  try {
    const cached = loadAuthFromLS();
    if (cached?.token && cached.refreshToken && String(cached.authProvider || "") !== "nas") {
      try {
        const restored = await supabase.auth.setSession({
          access_token: cached.token,
          refresh_token: cached.refreshToken,
        });
        if (restored?.error) {
          if (isInvalidRefreshSessionError(restored.error)) {
            clearSupabaseBrowserAuthStorage({ includeCompatSession: true });
            markAuthReady(false);
            return null;
          }
          throw restored.error;
        }
        const retry = await buildAuthSessionFromSupabase({ allowNasFailure: true });
        if (retry) {
          try { importHistoryFromCloud({ maxPages: 2, pageSize: 150 }).catch(() => {}); } catch {}
          return retry;
        }
      } catch (e) {
        console.warn("[onlineApi] rehydrate setSession failed", e);
      }
    }

    return null;
  } catch (e) {
    markAuthReady(false);
    console.warn("[onlineApi] restoreSession error", e);
    try { saveAuthToLS(null); } catch {}
    return null;
  }
}

async function logout(): Promise<void> {
  // LOGOUT DUR : le verrou et les données locales sont supprimés EN PREMIER.
  // Aucun appel réseau ne doit pouvoir bloquer la sortie ni restaurer une session.
  markExplicitLogout();
  __nasLastGoodSession = null;
  __nasLastRestoreAt = 0;
  __nasEnsureInFlight = null;
  markAuthReady(false);

  try {
    const authAny: any = (supabase as any)?.auth;
    if (typeof authAny?.stopAutoRefresh === "function") authAny.stopAutoRefresh();
  } catch {}

  saveAuthToLS(null);
  purgeAuthLocalState();
  clearSupabaseBrowserAuthStorage({ includeCompatSession: true });

  // Les révocations distantes restent best-effort et bornées dans le temps.
  // La session locale est déjà détruite à ce stade.
  const withTimeout = async (job: Promise<any>, ms = 1200) => {
    await Promise.race([
      job.catch(() => null),
      new Promise((resolve) => setTimeout(resolve, ms)),
    ]);
  };

  try {
    if (isNasProviderEnabled()) {
      await withTimeout(nasLogout(), 1200);
    }
    await withTimeout(supabase.auth.signOut({ scope: "local" }) as any, 1200);
  } catch (error) {
    console.warn("[onlineApi] remote logout best-effort error", error);
  } finally {
    // Si l’utilisateur a déjà lancé une NOUVELLE connexion, loginPublic/signup/OAuth
    // a retiré le verrou. Dans ce cas un ancien logout tardif n’a plus le droit de
    // repurger la nouvelle session.
    if (isExplicitlyLoggedOut()) {
      __nasLastGoodSession = null;
      __nasLastRestoreAt = 0;
      __nasEnsureInFlight = null;
      saveAuthToLS(null);
      purgeAuthLocalState();
      clearSupabaseBrowserAuthStorage({ includeCompatSession: true });
      markAuthReady(false);
    }
  }
}

async function getCurrentSession(): Promise<AuthSession | null> {
  if (isExplicitlyLoggedOut()) return null;

  // Même règle qu'au restore : en mode public, une session Supabase vivante
  // prime sur tout cache NAS. On ne réutilise le bridge NAS que s'il est prouvé
  // qu'il appartient au même compte Supabase/canonique.
  if (!isNasProviderEnabled()) {
    const liveSupabase = await getLiveSupabaseSession();
    if (liveSupabase?.user) {
      clearStaleAccountCredentialsForSupabaseUser(liveSupabase.user);
      const cached = loadAuthFromLS();
      if (isValidNasSession(cached) && cachedAuthMatchesSupabaseUser(cached, liveSupabase.user)) {
        __nasLastGoodSession = cached;
        try { saveNasTokens(cached, { silent: true }); } catch {}
      }
      return await restoreSession();
    }
  }

  const cached = loadAuthFromLS();
  if (isValidNasSession(cached)) return cached;
  if (isSupabaseFailoverSession(cached)) {
    const liveSupabase = await getLiveSupabaseSession();
    if (liveSupabase?.user && cachedAuthMatchesSupabaseUser(cached, liveSupabase.user)) return cached;
  }

  if (useNasOnlineBackend()) {
    try {
      return await ensureNasSession();
    } catch {
      if (!isNasProviderEnabled()) return await restoreSession();
      return null;
    }
  }
  return await restoreSession();
}

async function getProfile(): Promise<OnlineProfile | null> {
  // L'identité visuelle du compte (nom, avatar, préférences légères) vit dans
  // Supabase. Le provider NAS peut être actif pour les routes privées / backups,
  // mais il ne doit pas redevenir l'autorité du profil lorsqu'une session
  // Supabase publique existe encore.
  try {
    const { data } = await supabase.auth.getSession();
    if (data?.session?.user?.id) {
      const s = await restoreSession();
      return s?.profile ?? null;
    }
  } catch {}

  if (shouldUseNasForCurrentSession()) {
    const cached = loadAuthFromLS();
    // Compatibilité anciens comptes réellement NAS-only.
    try {
      const live = await nasGetProfile();
      return live || cached?.profile || null;
    } catch {
      return cached?.profile || null;
    }
  }

  const s = await restoreSession();
  return s?.profile ?? null;
}

async function resendSignupConfirmation(email: string): Promise<void> {
  const e = email.trim();
  if (!e) throw new Error("Email requis.");

  if (isNasProviderEnabled()) {
    return;
  }

  const { error } = await supabase.auth.resend({
    type: "signup",
    email: e,
    options: { emailRedirectTo: getEmailConfirmRedirect() },
  } as any);

  if (error) throw new Error(error.message);
}

// ============================================================
// Gestion compte
// ============================================================
async function requestPasswordReset(email: string): Promise<void> {
  if (isNasProviderEnabled()) {
    await nasRequestPasswordReset(email);
    return;
  }
  const trimmed = email.trim();
  if (!trimmed) throw new Error("Adresse mail requise pour réinitialiser le mot de passe.");

  const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
    redirectTo: getResetPasswordRedirect(),
  });
  if (error) throw new Error(error.message);
}

async function changePassword(newPassword: string): Promise<void> {
  if (isNasProviderEnabled()) {
    await ensureNasSession();
    await nasChangePassword(newPassword);
    return;
  }
  const pw = newPassword.trim();
  if (!pw || pw.length < 6) throw new Error("Mot de passe trop court (min. 6 caractères).");
  const { error } = await supabase.auth.updateUser({ password: pw });
  if (error) throw new Error(error.message);
}

async function updateEmail(newEmail: string): Promise<void> {
  if (isNasProviderEnabled()) {
    await ensureNasSession();
    await nasUpdateEmail(newEmail);
    return;
  }
  const trimmed = newEmail.trim();
  if (!trimmed) throw new Error("Nouvelle adresse mail invalide.");

  const { error } = await supabase.auth.updateUser({ email: trimmed });
  if (error) throw new Error(error.message);
}


async function deletePublicSupabaseAccountThroughNas(): Promise<boolean> {
  if (!shouldUsePrivateNasDataSync()) return false;
  let accessToken = "";
  try {
    const { data } = await supabase.auth.getSession();
    accessToken = String(data?.session?.access_token || "").trim();
  } catch {}
  if (!accessToken) return false;

  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctrl ? window.setTimeout(() => ctrl.abort(), 15000) : null;
  try {
    const res = await fetch(`${getApiUrl()}/auth/supabase/account`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessToken }),
      signal: ctrl?.signal,
    });
    const text = await res.text();
    let json: any = null;
    try { json = text ? JSON.parse(text) : null; } catch {}
    if (!res.ok) throw new Error(json?.error || json?.message || text || `Suppression Supabase/NAS HTTP ${res.status}`);
    try { await supabase.auth.signOut(); } catch {}
    return true;
  } finally {
    if (timer) window.clearTimeout(timer);
  }
}

async function deleteAccount(): Promise<void> {
  // Challenge uses Supabase identity even when personal data uses NAS. Purge rooms
  // before the account backend revokes that identity. Failure must not clear the session.
  let purgedUid: string | null = null;
  const purgeChallengeBeforeDelete = async () => {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    const uid = data?.session?.user?.id || null;
    if (purgedUid && uid !== purgedUid) throw new Error('Le compte ONLINE a changé.');
    if (!uid || uid === purgedUid) return;
    const { purgeContextAccountCloud } = await import('./challengeCloudflareApi');
    await purgeContextAccountCloud(uid);
    purgedUid = uid;
  };
  await purgeChallengeBeforeDelete();
  let deleted = false;
  try {
    // Compte public : Supabase Auth + NAS/R2 bridge doivent être supprimés ensemble.
    // Sinon l’email reste bloqué dans Supabase ou dans la table users NAS.
    const publicDeleted = await deletePublicSupabaseAccountThroughNas().catch((error) => {
      console.warn("[onlineApi] public Supabase/NAS delete failed", error);
      return false;
    });
    if (publicDeleted) { deleted = true; return; }

    if (isNasProviderEnabled()) {
      await ensureNasSession();
      await purgeChallengeBeforeDelete();
      await nasDeleteAccount();
      deleted = true;
      return;
    }

    await ensureAuthedUser();
    await purgeChallengeBeforeDelete();
    const { data, error } = await supabase.functions.invoke("delete-account");
    if (error) throw new Error(error.message || "Suppression impossible (Edge Function).");
    if ((data as any)?.error) throw new Error((data as any).error);
    deleted = true;
    await supabase.auth.signOut();
  } finally {
    if (deleted) {
      __nasLastGoodSession = null;
      __nasLastRestoreAt = 0;
      __nasEnsureInFlight = null;
      saveAuthToLS(null);
      purgeAuthLocalState();
    }
  }
}

// ============================================================
// Profil
// ============================================================

function profileUserIdFromCachedSession(): string {
  try {
    const cached: any = loadAuthFromLS();
    return String(
      cached?.supabaseUserId ||
      cached?.user?.user_metadata?.supabase_user_id ||
      cached?.user?.id ||
      cached?.userId ||
      ""
    ).trim();
  } catch {
    return "";
  }
}

function profileNetworkHintAvailable(): boolean {
  try { return typeof navigator === "undefined" || navigator.onLine !== false; } catch { return true; }
}

function isRetryableProfileSyncError(error: any): boolean {
  if (!profileNetworkHintAvailable()) return true;
  if (isSupabaseTransientUnavailableError(error)) return true;
  const text = String(error?.message || error || "").toLowerCase();
  return /failed to fetch|networkerror|network error|load failed|timeout|timed out|connection|offline|fetch failed/.test(text);
}

function profileRevision(value: any, key: "identityUpdatedAt" | "avatarUpdatedAt"): number {
  const pi = value?.privateInfo || value?.private_info || value || {};
  const raw = pi?.[key] ?? pi?.[key === "identityUpdatedAt" ? "identity_updated_at" : "avatar_updated_at"] ?? 0;
  const num = Number(raw || 0);
  if (Number.isFinite(num) && num > 0) return num;
  const parsed = raw ? Date.parse(String(raw)) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function ensureProfilePatchRevisions(patchInput: UpdateProfilePayload): UpdateProfilePayload {
  const patch: any = mergeAccountProfilePatches({}, patchInput as any);
  const privateInfo: Record<string, any> = patch.privateInfo && typeof patch.privateInfo === "object" ? { ...patch.privateInfo } : {};
  const identityKeys = ["nickname","displayName","country","surname","firstName","lastName","birthDate","city","email","phone"];
  const touchesIdentity = identityKeys.some((key) => Object.prototype.hasOwnProperty.call(patch, key));
  if (touchesIdentity && profileRevision(privateInfo, "identityUpdatedAt") <= 0) {
    privateInfo.identityUpdatedAt = Date.now();
  }
  if (Object.prototype.hasOwnProperty.call(patch, "avatarUrl") && profileRevision(privateInfo, "avatarUpdatedAt") <= 0) {
    privateInfo.avatarUpdatedAt = Date.now();
  }
  if (Object.keys(privateInfo).length) patch.privateInfo = privateInfo;
  return patch as UpdateProfilePayload;
}

function applyProfilePatchToCachedProfile(userId: string, patch: UpdateProfilePayload): OnlineProfile {
  const current: any = loadAuthFromLS();
  const base: any = current?.profile && typeof current.profile === "object" ? current.profile : {};
  const privateInfo = mergeAccountProfilePatches(base?.privateInfo || {}, (patch as any)?.privateInfo || {});
  const preferences = mergeAccountProfilePatches(base?.preferences || {}, (patch as any)?.preferences || {});
  const next: any = {
    ...base,
    id: String(base?.id || userId),
    userId,
    displayName: patch.displayName !== undefined ? patch.displayName : (patch.nickname !== undefined ? patch.nickname : base?.displayName),
    nickname: patch.nickname !== undefined ? patch.nickname : base?.nickname,
    avatarUrl: patch.avatarUrl !== undefined ? patch.avatarUrl : base?.avatarUrl,
    country: patch.country !== undefined ? patch.country : base?.country,
    surname: patch.surname !== undefined ? patch.surname : base?.surname,
    firstName: patch.firstName !== undefined ? patch.firstName : base?.firstName,
    lastName: patch.lastName !== undefined ? patch.lastName : base?.lastName,
    birthDate: patch.birthDate !== undefined ? patch.birthDate : base?.birthDate,
    city: patch.city !== undefined ? patch.city : base?.city,
    email: patch.email !== undefined ? patch.email : base?.email,
    phone: patch.phone !== undefined ? patch.phone : base?.phone,
    preferences,
    privateInfo,
    avatarUpdatedAt: Math.max(Number(base?.avatarUpdatedAt || 0) || 0, profileRevision(privateInfo, "avatarUpdatedAt")) || undefined,
    updatedAt: Date.now(),
  };
  if (current && (String(current?.user?.id || "") === userId || String(current?.supabaseUserId || "") === userId)) {
    saveAuthToLS({ ...current, profile: next, supabaseUserId: userId });
  }
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("dc:account-profile-cloud-updated", {
        detail: { userId, profile: next, source: "onlineApi.updateProfile.local-outbox", pending: true },
      }));
    }
  } catch {}
  return next as OnlineProfile;
}

function stripOlderQueuedProfileFields(patchInput: UpdateProfilePayload, remoteRow: any): UpdateProfilePayload {
  const patch: any = mergeAccountProfilePatches({}, patchInput as any);
  const remotePrivate = remoteRow?.private_info && typeof remoteRow.private_info === "object" ? remoteRow.private_info : {};
  const localPrivate = patch?.privateInfo && typeof patch.privateInfo === "object" ? patch.privateInfo : {};
  const localIdentityTs = profileRevision(localPrivate, "identityUpdatedAt");
  const remoteIdentityTs = profileRevision(remotePrivate, "identityUpdatedAt");
  if (remoteIdentityTs > 0 && remoteIdentityTs > localIdentityTs) {
    for (const key of ["nickname","displayName","country","surname","firstName","lastName","birthDate","city","email","phone"]) delete patch[key];
    if (patch.privateInfo && typeof patch.privateInfo === "object") {
      for (const key of ["nickname","country","firstName","lastName","birthDate","city","email","phone","identityUpdatedAt","identity_updated_at"]) delete patch.privateInfo[key];
    }
  }
  const localAvatarTs = profileRevision(localPrivate, "avatarUpdatedAt");
  const remoteAvatarTs = profileRevision(remotePrivate, "avatarUpdatedAt");
  if (remoteAvatarTs > 0 && remoteAvatarTs > localAvatarTs) {
    delete patch.avatarUrl;
    if (patch.privateInfo && typeof patch.privateInfo === "object") {
      delete patch.privateInfo.avatarUpdatedAt;
      delete patch.privateInfo.avatar_updated_at;
    }
  }
  return patch as UpdateProfilePayload;
}

async function currentRemoteProfileRowForConflict(userId: string): Promise<any | null> {
  if (!userId || !profileNetworkHintAvailable()) return null;
  try {
    const table = await resolveProfilesTable();
    const { data, error } = await supabase.from(table).select("*").eq("id", userId).limit(1).maybeSingle();
    // Pour vider une outbox on exige une lecture de conflit fiable. En cas de
    // panne, mieux vaut conserver la mutation locale et réessayer que pousser
    // aveuglément au-dessus d'un profil potentiellement plus récent.
    if (error) throw error;
    return data || null;
  } catch {
    return null;
  }
}

export async function flushQueuedAccountProfileUpdate(userIdInput?: string | null): Promise<OnlineProfile | null> {
  const userId = String(userIdInput || profileUserIdFromCachedSession() || "").trim();
  if (!userId || !profileNetworkHintAvailable()) return null;
  const pending = readQueuedAccountProfileUpdate(userId);
  if (!pending) return null;
  try {
    const remoteRow = await currentRemoteProfileRowForConflict(userId);
    const safePatch = remoteRow ? stripOlderQueuedProfileFields(pending.patch as UpdateProfilePayload, remoteRow) : pending.patch as UpdateProfilePayload;
    const profile = await updateProfileRemote(safePatch);
    clearQueuedAccountProfileUpdate(userId);
    return profile;
  } catch (error) {
    markQueuedAccountProfileAttempt(userId, error);
    if (!isRetryableProfileSyncError(error)) throw error;
    return null;
  }
}

async function updateProfile(patch: UpdateProfilePayload): Promise<OnlineProfile> {
  patch = ensureProfilePatchRevisions(patch);
  const userIdHint = profileUserIdFromCachedSession();
  const pending = userIdHint ? readQueuedAccountProfileUpdate(userIdHint) : null;

  if (!profileNetworkHintAvailable()) {
    if (!userIdHint) throw new Error("Profil local disponible, mais aucun compte n'est identifié pour la synchronisation.");
    const effectivePatch = mergeAccountProfilePatches(pending?.patch || {}, patch as any) as UpdateProfilePayload;
    queueAccountProfileUpdate(userIdHint, effectivePatch as any, { attempted: false });
    return applyProfilePatchToCachedProfile(userIdHint, effectivePatch);
  }

  // Si une ancienne mutation offline existe, elle passe d'abord par le filtre
  // de conflit. On ne mélange jamais aveuglément un vieux patch en attente avec
  // une nouvelle action utilisateur effectuée maintenant en ligne.
  if (userIdHint && pending) {
    try { await flushQueuedAccountProfileUpdate(userIdHint); } catch (error) {
      if (!isRetryableProfileSyncError(error)) throw error;
    }
    const remaining = readQueuedAccountProfileUpdate(userIdHint);
    if (remaining) {
      const deferredPatch = mergeAccountProfilePatches(remaining.patch || {}, patch as any) as UpdateProfilePayload;
      queueAccountProfileUpdate(userIdHint, deferredPatch as any, { attempted: false });
      return applyProfilePatchToCachedProfile(userIdHint, deferredPatch);
    }
  }

  try {
    const profile = await updateProfileRemote(patch);
    const userId = String((profile as any)?.userId || (profile as any)?.id || userIdHint || "").trim();
    if (userId) clearQueuedAccountProfileUpdate(userId);
    return profile;
  } catch (error) {
    const userId = userIdHint || profileUserIdFromCachedSession();
    if (!userId || !isRetryableProfileSyncError(error)) throw error;
    queueAccountProfileUpdate(userId, patch as any, { error, attempted: true });
    return applyProfilePatchToCachedProfile(userId, patch);
  }
}

async function updateProfileRemote(patch: UpdateProfilePayload): Promise<OnlineProfile> {
  // Le profil léger du compte est canonique dans Supabase, indépendamment de la
  // destination NAS/R2/Drive choisie pour les sauvegardes. C'était la source du
  // bug multi-appareils : un téléphone pouvait relire/écrire le vieux profil NAS
  // "Perrin" alors que le PC affichait déjà "Ninja".
  let publicUser: any = null;
  try {
    const { data } = await supabase.auth.getSession();
    publicUser = data?.session?.user || null;
  } catch {}

  if (!publicUser && shouldUseNasForCurrentSession()) {
    // Compatibilité anciens comptes réellement NAS-only.
    await ensureNasSession();
    return await nasUpdateProfile(patch);
  }

  const user = publicUser || (await ensureAuthedUser()).user;
  const userId = String(user?.id || "").trim();
  if (!userId) throw new Error("Utilisateur Supabase absent.");

  const PROFILES_TABLE = await resolveProfilesTable();

  // JSONB non destructif : conserver canonicalLocalProfileId, avatarUpdatedAt,
  // linkedAccountIds, etc. Un simple formulaire MON PROFIL ne doit jamais
  // remplacer tout private_info/preferences.
  let existingPreferences: Record<string, any> = {};
  let existingPrivateInfo: Record<string, any> = {};
  try {
    const cachedProfile: any = (loadAuthFromLS() as any)?.profile || null;
    if (cachedProfile?.preferences && typeof cachedProfile.preferences === "object") {
      existingPreferences = { ...cachedProfile.preferences };
    }
    if (cachedProfile?.privateInfo && typeof cachedProfile.privateInfo === "object") {
      existingPrivateInfo = { ...cachedProfile.privateInfo };
    }
  } catch {}

  try {
    const { data: currentRow, error: currentRowError } = await supabase
      .from(PROFILES_TABLE)
      .select("preferences,private_info")
      .eq("id", userId)
      .limit(1)
      .maybeSingle();
    if (!currentRowError && currentRow) {
      if ((currentRow as any)?.preferences && typeof (currentRow as any).preferences === "object") {
        existingPreferences = { ...existingPreferences, ...(currentRow as any).preferences };
      }
      if ((currentRow as any)?.private_info && typeof (currentRow as any).private_info === "object") {
        existingPrivateInfo = { ...existingPrivateInfo, ...(currentRow as any).private_info };
      }
    }
  } catch {}

  const dbPatch: any = { updated_at: new Date().toISOString() };

  if (patch.nickname !== undefined) dbPatch.nickname = patch.nickname;
  if (patch.displayName !== undefined) dbPatch.display_name = patch.displayName;
  if (patch.avatarUrl !== undefined) dbPatch.avatar_url = patch.avatarUrl;
  if (patch.country !== undefined) dbPatch.country = patch.country;

  if (patch.surname !== undefined) dbPatch.surname = patch.surname;
  if (patch.firstName !== undefined) dbPatch.first_name = patch.firstName;
  if (patch.lastName !== undefined) dbPatch.last_name = patch.lastName;
  if (patch.birthDate !== undefined) dbPatch.birth_date = patch.birthDate;
  if (patch.city !== undefined) dbPatch.city = patch.city;
  if (patch.email !== undefined) dbPatch.email = patch.email;
  if (patch.phone !== undefined) dbPatch.phone = patch.phone;
  if (patch.preferences !== undefined) dbPatch.preferences = mergeDefinedRecord(existingPreferences, patch.preferences as any);
  if (patch.privateInfo !== undefined) dbPatch.private_info = mergeDefinedRecord(existingPrivateInfo, patch.privateInfo);

  const upsertPayload: any = { id: userId, user_id: userId, ...dbPatch };

  const res = await writeWithColumnFallback<any>(
    async (obj) => {
      const { data, error } = await supabase
        .from(PROFILES_TABLE)
        .upsert(obj as any, { onConflict: "id" })
        .select()
        .single();
      return { data, error };
    },
    upsertPayload,
    { debugLabel: `profiles upsert (${PROFILES_TABLE})` }
  );

  if (res.error) throw new Error(res.error.message || "Erreur updateProfile.");

  const profile = mapProfile(res.data as any);

  const current = loadAuthFromLS();
  if (current?.user?.id === userId || current?.supabaseUserId === userId) {
    saveAuthToLS({ ...current, profile, supabaseUserId: userId });
  }

  // Propagation immédiate dans la SPA : useAuthOnline écoute cet événement et
  // met à jour son profil sans relancer toute l'authentification. Cela aligne
  // instantanément Home / Online / Réglages / Organisations après une modif
  // de MON PROFIL, tout en conservant Supabase comme autorité cross-device.
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("dc:account-profile-cloud-updated", {
        detail: { userId, profile, source: "onlineApi.updateProfile" },
      }));
    }
  } catch {}

  return profile;
}

// ============================================================
// Avatar Storage
// ============================================================
async function uploadAvatarImage(opts: {
  dataUrl: string;
  folder?: string;
  updateProfile?: boolean;
}): Promise<{ publicUrl: string; path: string; avatarUpdatedAt?: number }> {
  // AVATAR COMPTE = SUPABASE STORAGE dès qu'une session Supabase publique est
  // disponible. Le choix NAS/R2/Drive concerne les sauvegardes, pas l'identité
  // visuelle du compte. Mélanger ces deux responsabilités rendait l'avatar
  // dépendant de la destination de backup et produisait des affichages divergents.
  let hasPublicSupabaseUser = false;
  try {
    const { data } = await supabase.auth.getSession();
    hasPublicSupabaseUser = !!data?.session?.user?.id;
  } catch {}

  if (!hasPublicSupabaseUser && shouldUseNasForCurrentSession()) {
    await ensureNasSession();
    const uploaded = await nasUploadAvatarImage(opts);
    const rawRevision = (uploaded as any)?.avatarUpdatedAt;
    const parsedRevision = typeof rawRevision === "number"
      ? rawRevision
      : (rawRevision ? Date.parse(String(rawRevision)) : NaN);
    return {
      publicUrl: String(uploaded?.publicUrl || ""),
      path: String(uploaded?.path || ""),
      avatarUpdatedAt: Number.isFinite(parsedRevision) && parsedRevision > 0 ? parsedRevision : Date.now(),
    };
  }
  const { dataUrl } = opts;
  const { user } = await ensureAuthedUser();

  // Le premier dossier doit toujours être l'auth.uid() Supabase réel : les
  // policies Storage autorisent uniquement `<auth.uid()>/...`. Un alias local,
  // un canonical_user_id ou un profile.id ne doit jamais piloter ce chemin.
  const folder = String(user.id || "").trim();

  const blob = dataUrlToBlob(dataUrl);
  const mime = (blob as any).type || "image/png";
  const ext = extFromMime(mime);

  const avatarUpdatedAt = Date.now();
  const path = `${folder}/avatar-${avatarUpdatedAt}.${ext}`;

  const { error: upErr } = await supabase.storage.from("avatars").upload(path, blob, {
    upsert: true,
    contentType: mime,
    cacheControl: "3600",
  });

  if (upErr) throw new Error(upErr.message);

  const { data } = supabase.storage.from("avatars").getPublicUrl(path);
  const publicUrl = data?.publicUrl;
  if (!publicUrl) throw new Error("Impossible de récupérer l’URL publique de l’avatar.");

  if (opts.updateProfile !== false) {
    // La révision de l'avatar doit être explicite. `profiles.updated_at` bouge
    // aussi lors d'un changement de nom/pays/préférences et ne peut donc pas
    // servir à départager une photo locale et une photo distante.
    let currentPrivateInfo: Record<string, any> = {};
    try {
      const cachedProfile = (loadAuthFromLS() as any)?.profile;
      if (cachedProfile?.privateInfo && typeof cachedProfile.privateInfo === "object") {
        currentPrivateInfo = { ...cachedProfile.privateInfo };
      }
    } catch {}
    try {
      const profilesTable = await resolveProfilesTable();
      const { data: currentRow } = await supabase
        .from(profilesTable)
        .select("private_info")
        .eq("id", user.id)
        .limit(1)
        .maybeSingle();
      if ((currentRow as any)?.private_info && typeof (currentRow as any).private_info === "object") {
        currentPrivateInfo = { ...currentPrivateInfo, ...(currentRow as any).private_info };
      }
    } catch {}

    await updateProfile({
      avatarUrl: publicUrl,
      privateInfo: { ...currentPrivateInfo, avatarUpdatedAt },
    });
  }

  return { publicUrl, path, avatarUpdatedAt };
}

// ============================================================
// Snapshot de compte — NAS uniquement
// Supabase reste strictement limité à l’authentification et au profil léger.
// Les données lourdes sont routées vers Cloudflare R2 par cloudStorageApi /
// matchAutoBackup, ou vers un fichier/local/NAS selon la destination choisie.
// ============================================================
type StoreSnapshotPullResult = {
  status: "ok" | "not_found" | "error";
  payload?: any;
  updatedAt?: string | null;
  version?: number | null;
  error?: any;
  provider?: "nas";
  degradedMode?: boolean;
  skipped?: boolean;
  reason?: string;
};

async function pullStoreSnapshot(): Promise<StoreSnapshotPullResult> {
  const cached = loadAuthFromLS();
  const failoverSession = isSupabaseFailoverSession(cached);

  // En session Supabase de secours, aucune partie ni sauvegarde n’est lue
  // depuis Supabase. L’app continue avec sa copie locale et, si configuré,
  // les sauvegardes R2/fichier restent gérées par leurs modules dédiés.
  if (failoverSession) {
    return {
      status: "not_found",
      payload: null,
      updatedAt: null,
      version: null,
      provider: "nas",
      degradedMode: true,
      skipped: true,
      reason: "supabase_auth_only",
    };
  }

  if (!shouldUsePrivateNasDataSync()) {
    return {
      status: "not_found",
      payload: null,
      updatedAt: null,
      version: null,
      provider: "nas",
      skipped: true,
      reason: "nas_sync_disabled",
    };
  }

  try {
    await ensureNasSession();
    const result = await nasPullStoreSnapshot();
    return { ...(result as any), provider: "nas", degradedMode: false };
  } catch (error) {
    return { status: "error", error, provider: "nas", degradedMode: false };
  }
}

async function pushStoreSnapshot(payload: any, version = 8, opts?: { force?: boolean; reason?: string }): Promise<any> {
  const cached = loadAuthFromLS();
  const failoverSession = isSupabaseFailoverSession(cached);

  // Garde-fou absolu : jamais de snapshot, partie, historique ou sauvegarde
  // dans Supabase, même lorsque le NAS est en panne.
  if (failoverSession || !shouldUsePrivateNasDataSync()) {
    return {
      ok: false,
      skipped: true,
      provider: "nas",
      degradedMode: failoverSession,
      reason: failoverSession ? "supabase_auth_only" : "nas_sync_disabled",
    };
  }

  await ensureNasSession();
  const result = await nasPushStoreSnapshot(payload, version, opts);
  return result?.ok === true ? { ...result, provider: "nas" } : { ok: false, skipped: true, provider: "nas", reason: "nas_push_not_confirmed" };
}

// ============================================================
// ONLINE SERVER PING (safe)
// ============================================================
export type PingResult = { ok: true; authRequired?: boolean; provider?: "nas" | "supabase"; dbReady?: boolean };

async function ping(): Promise<PingResult> {
  // Le ONLINE public est toujours validé contre Supabase. Le NAS peut rester
  // disponible pour les sauvegardes privées, mais il n'est jamais le healthcheck
  // des salons publics.
  const { error } = await supabase.from("online_lobbies").select("id").limit(1);
  if (error) {
    const msg = String((error as any).message || error).toLowerCase();
    if (msg.includes("permission")) return { ok: true, authRequired: true, provider: "supabase" };
    throw error;
  }
  return { ok: true, provider: "supabase", dbReady: true };
}

// ============================================================
// Lobbies (online_lobbies)
// ============================================================
function generateLobbyCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

async function createLobby(args: { mode: string; maxPlayers: number; settings: OnlineLobbySettings }): Promise<OnlineLobby> {
  await ensureAuthedUser();

  const rpc = await supabase.rpc("ms_online_create_lobby", {
    p_mode: args.mode || "x01",
    p_max_players: Math.max(2, Math.min(64, Number(args.maxPlayers || 2))),
    p_settings: args.settings || {},
  });
  if (!rpc.error && rpc.data) {
    const mapped = mapRpcLobby(rpc.data);
    if (mapped) return mapped;
  }
  if (rpc.error && !isMissingOnlineRpc(rpc.error)) throw new Error(rpc.error.message || "Impossible de créer un salon online.");

  // Compatibilité avant application de la migration V2.
  const { user } = await ensureAuthedUser();
  const meta = (user.user_metadata || {}) as any;
  const nickname = meta.nickname || meta.displayName || user.email || "Hôte";
  let lastError: any = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateLobbyCode();
    const { data, error } = await supabase.from("online_lobbies").insert({
      code, mode: args.mode, max_players: args.maxPlayers, host_user_id: user.id,
      host_nickname: nickname, settings: args.settings, status: "waiting",
    }).select("*").single();
    if (!error && data) {
      const avatarUrl = meta.avatar_url || meta.avatarUrl || null;
      const { error: playerError } = await supabase.from("online_lobby_players").upsert({
        lobby_id: (data as any).id, lobby_code: code, user_id: user.id, nickname,
        display_name: nickname, avatar_url: avatarUrl, role: "player", status: "ready",
        updated_at: new Date().toISOString(),
      }, { onConflict: "lobby_id,user_id" });
      if (playerError) throw new Error(playerError.message || "Salon créé, mais inscription de l'hôte impossible.");
      return (await loadSupabaseLobbyWithPlayers(code)) || mapLobbyRow(data as any);
    }
    lastError = error;
    if (error && (error as any).code === "23505") continue;
    break;
  }
  throw new Error(lastError?.message || "Impossible de créer un salon online pour le moment.");
}

async function joinLobby(args: { code: string; [k: string]: any }): Promise<OnlineLobby> {
  const codeUpper = safeUpper(args.code);
  if (!codeUpper) throw new Error("Code salon manquant.");
  await ensureAuthedUser();

  const rpc = await supabase.rpc("ms_online_join_lobby", {
    p_code: codeUpper,
    p_nickname: args.nickname || null,
    p_role: args.role || "player",
  });
  if (!rpc.error && rpc.data) {
    const mapped = mapRpcLobby(rpc.data);
    if (mapped) return mapped;
  }
  if (rpc.error && !isMissingOnlineRpc(rpc.error)) throw new Error(rpc.error.message || "Impossible de rejoindre ce salon.");

  const { user } = await ensureAuthedUser();
  const lobby = await loadSupabaseLobbyWithPlayers(codeUpper);
  if (!lobby) throw new Error("Aucun salon trouvé avec ce code.");
  if (["closed", "ended"].includes(String(lobby.status || "").toLowerCase())) throw new Error("Ce salon est terminé.");
  const role = String(args.role || "player").trim().toLowerCase() === "spectator" ? "spectator" : "player";
  const alreadyJoined = (lobby.players || []).some((p: any) => String(p?.userId || p?.user_id || "") === user.id);
  if (!alreadyJoined && role !== "spectator" && lobby.isFull) throw new Error("Ce salon est complet.");
  const meta = (user.user_metadata || {}) as any;
  const nickname = String(args.nickname || meta.nickname || meta.displayName || user.email || "Joueur").trim();
  const { error: joinError } = await supabase.from("online_lobby_players").upsert({
    lobby_id: lobby.id, lobby_code: codeUpper, user_id: user.id, nickname, display_name: nickname,
    avatar_url: meta.avatar_url || meta.avatarUrl || null, role, status: "online",
    updated_at: new Date().toISOString(),
  }, { onConflict: "lobby_id,user_id" });
  if (joinError) throw new Error(joinError.message || "Impossible de rejoindre ce salon pour le moment.");
  return (await loadSupabaseLobbyWithPlayers(codeUpper)) || lobby;
}

async function setLobbyReady(args: { code: string; ready: boolean; nickname?: string; role?: string }): Promise<OnlineLobby> {
  const codeUpper = safeUpper(args.code);
  if (!codeUpper) throw new Error("Code salon manquant.");
  await ensureAuthedUser();

  const rpc = await supabase.rpc("ms_online_set_ready", {
    p_code: codeUpper,
    p_ready: !!args.ready,
    p_nickname: args.nickname || null,
  });
  if (!rpc.error && rpc.data) {
    const mapped = mapRpcLobby(rpc.data);
    if (mapped) return mapped;
  }
  if (rpc.error && !isMissingOnlineRpc(rpc.error)) throw new Error(rpc.error.message || "Impossible de modifier l'état du joueur.");

  const { user } = await ensureAuthedUser();
  const status = args.ready ? "ready" : "online";
  const lobby = await loadSupabaseLobbyWithPlayers(codeUpper);
  if (!lobby) throw new Error("Salon introuvable.");
  const meta = (user.user_metadata || {}) as any;
  const nickname = String(args.nickname || meta.nickname || meta.displayName || user.email || "Joueur").trim();
  const { error: readyError } = await supabase.from("online_lobby_players").upsert({
    lobby_id: lobby.id, lobby_code: codeUpper, user_id: user.id, nickname, display_name: nickname,
    avatar_url: meta.avatar_url || meta.avatarUrl || null,
    role: String(args.role || "player").trim().toLowerCase() === "spectator" ? "spectator" : "player",
    status, ready_at: args.ready ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  }, { onConflict: "lobby_id,user_id" });
  if (readyError) throw new Error(readyError.message || "Impossible de modifier l'état du joueur.");
  return (await loadSupabaseLobbyWithPlayers(codeUpper)) || lobby;
}

async function touchLobby(code: string, presence: "online" | "away" | "offline" = "online"): Promise<void> {
  const codeUpper = safeUpper(code);
  if (!codeUpper) return;
  const { error } = await supabase.rpc("ms_online_touch_lobby", { p_code: codeUpper, p_presence: presence });
  if (error && !isMissingOnlineRpc(error)) throw new Error(error.message || "Heartbeat salon impossible.");
}

async function leaveLobby(code: string): Promise<OnlineLobby | null> {
  const codeUpper = safeUpper(code);
  if (!codeUpper) return null;
  await ensureAuthedUser();
  const rpc = await supabase.rpc("ms_online_leave_lobby", { p_code: codeUpper });
  if (!rpc.error) return mapRpcLobby(rpc.data);
  if (!isMissingOnlineRpc(rpc.error)) throw new Error(rpc.error.message || "Impossible de quitter le salon.");

  const { user } = await ensureAuthedUser();
  const lobby = await loadSupabaseLobbyWithPlayers(codeUpper);
  if (!lobby) return null;
  const { error } = await supabase.from("online_lobby_players").delete().eq("lobby_id", lobby.id).eq("user_id", user.id);
  if (error) throw new Error(error.message || "Impossible de quitter le salon.");
  return await loadSupabaseLobbyWithPlayers(codeUpper);
}

async function getLobby(code: string): Promise<OnlineLobby> {
  const codeUpper = safeUpper(code);
  if (!codeUpper) throw new Error("Code salon manquant.");
  await ensureAuthedUser();
  const rpc = await supabase.rpc("ms_online_lobby_snapshot", { p_code: codeUpper });
  if (!rpc.error && rpc.data) {
    const mapped = mapRpcLobby(rpc.data);
    if (mapped) return mapped;
  }
  if (rpc.error && !isMissingOnlineRpc(rpc.error)) throw new Error(rpc.error.message || "Salon introuvable.");
  const lobby = await loadSupabaseLobbyWithPlayers(codeUpper);
  if (!lobby) throw new Error("Salon introuvable.");
  return lobby;
}

// ✅ A) Lobbies actifs pour page “ONLINE / Spectateur”
async function listActiveLobbies(limit = 50): Promise<OnlineLobby[]> {
  await ensureAuthedUser();
  const { data, error } = await supabase
    .from("online_lobbies")
    .select("*")
    .in("status", ["waiting", "started"])
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  const lobbies = (data || []) as any[];
  const codes = lobbies.map((r: any) => safeUpper(r?.code)).filter(Boolean);
  if (!codes.length) return [];
  const { data: players, error: playersError } = await supabase.from("online_lobby_players").select("*").in("lobby_code", codes).order("joined_at", { ascending: true });
  if (playersError) throw new Error(playersError.message || "Impossible de lire les joueurs des salons.");
  const byCode = new Map<string, any[]>();
  for (const player of players || []) {
    const key = safeUpper((player as any)?.lobby_code);
    if (!key) continue;
    const bucket = byCode.get(key) || [];
    bucket.push(player);
    byCode.set(key, bucket);
  }
  return lobbies.map((r: any) => mapLobbyRow(r, byCode.get(safeUpper(r?.code)) || []));
}

// ============================================================
// B) Match live state (online_matches)
// ============================================================
async function startMatch(args: { lobbyCode: string; initialState?: any }): Promise<OnlineMatchRow> {
  const code = safeUpper(args.lobbyCode);
  if (!code) throw new Error("Code salon manquant.");
  await ensureAuthedUser();

  const rpc = await supabase.rpc("ms_online_start_match", { p_code: code, p_initial_state: args.initialState ?? {} });
  if (!rpc.error && rpc.data) return rpc.data as OnlineMatchRow;
  if (rpc.error && !isMissingOnlineRpc(rpc.error)) throw new Error(rpc.error.message || "Impossible de démarrer le match.");

  const { user } = await ensureAuthedUser();
  const row = { lobby_code: code, status: "started", state_json: args.initialState ?? {}, owner_user: user.id, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
  const { data, error } = await supabase.from("online_matches").upsert(row as any, { onConflict: "lobby_code" }).select("*").single();
  if (error || !data) throw new Error(error?.message || "Impossible de démarrer le match.");
  const { error: lobbyError } = await supabase.from("online_lobbies").update({ status: "started", updated_at: new Date().toISOString() }).eq("code", code);
  if (lobbyError) throw new Error(lobbyError.message || "Match créé mais salon non démarré.");
  return data as any;
}

async function updateMatchState(args: { lobbyCode: string; state: any; status?: OnlineMatchStatus }): Promise<void> {
  const code = safeUpper(args.lobbyCode);
  if (!code) return;
  const rpc = await supabase.rpc("ms_online_update_match_state", {
    p_code: code,
    p_state: args.state ?? {},
    p_status: args.status || null,
  });
  if (!rpc.error) return;
  if (!isMissingOnlineRpc(rpc.error)) throw new Error(rpc.error.message || "Impossible de mettre à jour le match.");

  const patch: any = { state_json: args.state ?? {}, updated_at: new Date().toISOString() };
  if (args.status) patch.status = args.status;
  const { error } = await supabase.from("online_matches").update(patch).eq("lobby_code", code);
  if (error) throw new Error(error.message || "Impossible de mettre à jour le match.");
}

async function endMatch(args: { lobbyCode: string; finalState?: any }): Promise<void> {
  const code = safeUpper(args.lobbyCode);
  if (!code) return;
  const rpc = await supabase.rpc("ms_online_end_match", { p_code: code, p_final_state: args.finalState ?? null });
  if (!rpc.error) return;
  if (!isMissingOnlineRpc(rpc.error)) throw new Error(rpc.error.message || "Impossible de terminer le match.");

  const patch: any = { status: "ended", finished_at: new Date().toISOString(), updated_at: new Date().toISOString() };
  if (args.finalState !== undefined) patch.state_json = args.finalState;
  const { error } = await supabase.from("online_matches").update(patch).eq("lobby_code", code);
  if (error) throw new Error(error.message || "Impossible de terminer le match.");
  await supabase.from("online_lobbies").update({ status: "ended", closed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("code", code);
}

async function fetchMatchByCode(lobbyCode: string): Promise<OnlineMatchRow | null> {
  const code = safeUpper(lobbyCode);
  if (!code) return null;
  const { data, error } = await supabase.from("online_matches").select("*").eq("lobby_code", code).order("updated_at", { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  return ((data || [])[0] as any) || null;
}

type OnlineStreamHandlers = {
  onMatch?: (match: OnlineMatchRow, event?: MessageEvent) => void;
  onLobby?: (lobby: any, event?: MessageEvent) => void;
  onMessage?: (message: any, event?: MessageEvent) => void;
  onEvent?: (payload: any, event?: MessageEvent) => void;
  onOpen?: () => void;
  onError?: (error: any) => void;
};

function subscribeOnlineStream(lobbyCode: string, handlers: OnlineStreamHandlers = {}) {
  const code = safeUpper(lobbyCode);
  if (!code || typeof window === "undefined") return () => {};

  let stopped = false;
  const emitLobby = async () => {
    if (stopped) return;
    try {
      const lobby = await loadSupabaseLobbyWithPlayers(code);
      if (lobby && !stopped) handlers.onLobby?.(lobby as any);
    } catch (error) {
      if (!stopped) handlers.onError?.(error);
    }
  };
  const channel = supabase
    .channel(`ms-online:${code}:${Math.random().toString(36).slice(2)}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "online_matches", filter: `lobby_code=eq.${code}` }, (payload: any) => {
      const row = payload?.new || payload?.old || null;
      if (row) handlers.onMatch?.(row as OnlineMatchRow);
      handlers.onEvent?.({ type: "match:update", code, match: row, realtime: true } as any);
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "online_lobbies", filter: `code=eq.${code}` }, (payload: any) => {
      handlers.onEvent?.({ type: "lobby:update", code, lobby: payload?.new || payload?.old || null, realtime: true } as any);
      void emitLobby();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "online_lobby_players", filter: `lobby_code=eq.${code}` }, (payload: any) => {
      handlers.onEvent?.({ type: "lobby:players", code, player: payload?.new || payload?.old || null, realtime: true } as any);
      void emitLobby();
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "online_messages", filter: `lobby_code=eq.${code}` }, (payload: any) => {
      const message = payload?.new || null;
      if (message) handlers.onMessage?.(message);
      handlers.onEvent?.({ type: "lobby:message", code, message, realtime: true } as any);
    })
    .subscribe((status: any) => {
      if (status === "SUBSCRIBED") {
        handlers.onOpen?.();
        void emitLobby();
        void fetchMatchByCode(code).then((match) => {
          if (match && !stopped) handlers.onMatch?.(match);
        }).catch((error) => { if (!stopped) handlers.onError?.(error); });
      }
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        handlers.onError?.(new Error(`Supabase Realtime: ${status}`));
      }
    });

  return () => {
    stopped = true;
    try { void supabase.removeChannel(channel); } catch {}
  };
}

// ============================================================
// Matchs “historique” (compat OnlineMatch de ton app)
// ============================================================
function mapOnlineMatchFromRow(row: OnlineMatchRow): OnlineMatch {
  const startedAt = row.created_at ? Date.parse(row.created_at) : now();
  const finishedAt = row.finished_at
    ? Date.parse(row.finished_at)
    : row.status === "ended"
      ? (row.updated_at ? Date.parse(row.updated_at) : startedAt)
      : (row.updated_at ? Date.parse(row.updated_at) : now());

  // On conserve les identifiants racines NAS dans l'objet mappé :
  // ils servent au nettoyage Online pour masquer/supprimer durablement un match
  // même après un refresh qui recharge /online/matches.
  return {
    id: String(row.id),
    matchId: String(row.id),
    onlineMatchId: String(row.id),
    lobbyCode: row.lobby_code || null,
    status: row.status,
    userId: String(row.owner_user || "unknown"),
    mode: String((row as any)?.mode || (row as any)?.state_json?.mode || (row as any)?.state_json?.onlineMode || "x01") as any,
    payload: {
      id: String(row.id),
      matchId: String(row.id),
      onlineMatchId: String(row.id),
      lobbyCode: row.lobby_code,
      status: row.status,
      createdAt: startedAt,
      updatedAt: row.updated_at ? Date.parse(row.updated_at) : finishedAt,
      finishedAt,
      state: row.state_json,
      rawOnlineMatchRow: row,
    },
    isTraining: false,
    startedAt,
    createdAt: startedAt,
    finishedAt,
    updatedAt: row.updated_at ? Date.parse(row.updated_at) : finishedAt,
    rawOnlineMatchRow: row,
  } as any;
}

async function uploadMatch(payload: UploadMatchPayload): Promise<OnlineMatch> {
  const lobbyCode = safeUpper((payload as any)?.payload?.lobbyCode || (payload as any)?.payload?.code || "");
  if (!lobbyCode) {
    return {
      id: `no_code_${now()}`,
      userId: "unknown",
      mode: payload.mode,
      payload: payload.payload,
      isTraining: !!payload.isTraining,
      startedAt: payload.startedAt ?? now(),
      finishedAt: payload.finishedAt ?? now(),
    } as any;
  }

  await endMatch({ lobbyCode, finalState: payload.payload });
  const row = await fetchMatchByCode(lobbyCode);
  if (!row) throw new Error("Match introuvable après upload.");
  return mapOnlineMatchFromRow(row);
}

async function listMatches(limit = 50): Promise<OnlineMatch[]> {
  const { data, error } = await supabase
    .from("online_matches")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data || []).map((r: any) => mapOnlineMatchFromRow(r as any));
}


async function uploadMediaAsset(payload: UploadMediaAssetPayload): Promise<ResolvedMediaAsset> {
  if (shouldUseNasForCurrentSession()) {
    await ensureNasSession();
    return await nasUploadMediaAsset(payload as any);
  }
  throw new Error("uploadMediaAsset n'est supporté que via le backend NAS dans cette version.");
}

async function bulkResolveMediaAssets(ids: string[]): Promise<ResolvedMediaAsset[]> {
  const cleanIds = (Array.isArray(ids) ? ids : []).map((v) => String(v || "").trim()).filter(Boolean);
  if (!cleanIds.length) return [];

  if (shouldUseNasForCurrentSession()) {
    await ensureNasSession();
    return await nasBulkResolveMediaAssets(cleanIds);
  }
  return [];
}

async function mediaHealth(): Promise<any> {
  if (shouldUseNasForCurrentSession()) {
    return await nasMediaHealth();
  }
  return { ok: false, provider: "supabase" };
}


// ============================================================
// Export
// ============================================================
export const onlineApi = {
  signup,
  login,
  signupPublic,
  loginPublic,
  signupWithInvitation,
  loginWithInvitation,
  switchAccountInfrastructure,
  getPrivateNasCapability,
  restoreSession,
  ensureAnonymousSession,
  ensureAutoSession,
  logout,
  getCurrentSession,

  resendSignupConfirmation,

  getProfile,

  requestPasswordReset,
  changePassword,
  updateEmail,
  deleteAccount,

  updateProfile,
  flushQueuedAccountProfileUpdate,
  uploadAvatarImage,
  uploadMediaAsset,
  bulkResolveMediaAssets,
  mediaHealth,

  pullStoreSnapshot,
  pushStoreSnapshot,

  ping,

  createLobby,
  joinLobby,
  setLobbyReady,
  touchLobby,
  leaveLobby,
  getLobby,
  listActiveLobbies,

  startMatch,
  updateMatchState,
  endMatch,
  fetchMatchByCode,
  subscribeOnlineStream,

  uploadMatch,
  listMatches,

  USE_MOCK,

  loadAuthFromLS,
}
async function ensureOnlineAuth(): Promise<any> {
  const cached = loadAuthFromLS?.();
  if (cached?.token) { markAuthReady(true); return cached; }
  if (!__authBootstrapPromise) {
    __authBootstrapPromise = restoreSession().then(()=>{}).finally(()=>{ __authBootstrapPromise=null;});
  }
  await __authBootstrapPromise;
  const ok = await waitOnlineAuthReady();
  if (!ok) return null;
  return loadAuthFromLS?.();
}
;