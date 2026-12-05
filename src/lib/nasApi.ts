// ============================================================
// src/lib/nasApi.ts
// Client NAS final
// - Auth JWT
// - Profil utilisateur
// - Avatar compte
// - Snapshot store (push/pull)
// - Gestion compte
//
// ✅ PATCH FINAL
// - persiste AUSSI une session auth complète compatible onlineApi
// - extraction token beaucoup plus robuste
// - force la restauration de session avant profils/sync
// ============================================================

import type { AuthSession, LoginPayload, SignupPayload, UpdateProfilePayload } from "./onlineApi";
import type { OnlineProfile, UserAuth } from "./onlineTypes";
import { NAS_API_URL } from "./serverConfig";
import { gzipSync } from "fflate";
import { bytesToBase64 } from "./backup/base64";
import { runtimeDiag } from "./runtimeDiag";

export function isNasSyncEnabled(): boolean {
  return !!NAS_API_URL;
}

const NAS_TOKEN_KEY = "dc_nas_access_token_v1";
const NAS_REFRESH_KEY = "dc_nas_refresh_token_v1";
// IMPORTANT : la session NAS technique ne partage plus JAMAIS la clé de la
// session primaire Supabase. C'était la cause des bascules UUID <-> usr_* qui
// rechargeaient un autre store et faisaient disparaître profil/avatar/stats.
const NAS_AUTH_SESSION_KEY = "dc_nas_auth_session_v1";
const PRIMARY_AUTH_SESSION_KEY = "dc_online_auth_supabase_v1";

const NAS_RESTORE_TIMEOUT_MS = 5000;
const NAS_RESTORE_ERROR_BACKOFF_MS = 60000;
let nasLastRestoreErrorAt = 0;
let nasLastRestoreErrorKey = "";


function now() {
  return Date.now();
}

function readJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLs(key: string, value: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (value == null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {}
}

function readLs(key: string): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function sanitizeNasBaseUrl(raw: unknown): string {
  const value = String(raw || "").trim().replace(/\/+$/, "");
  if (!value) return "";
  if (value.includes("sustainability-accordingly-steven-investments.trycloudflare.com")) return "";
  return value;
}

function uniqueNasBaseUrls(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const clean = sanitizeNasBaseUrl(raw);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

function legacyNasHttpAllowed(): boolean {
  if (typeof window === "undefined") return false;
  const manual = String(readLs("dc_allow_legacy_http_api") || "").trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(manual)) return true;
  return window.location.protocol !== "https:";
}

function getSameOriginNasProxyBase(): string {
  if (typeof window === "undefined") return "";
  try {
    const host = String(window.location.hostname || "").toLowerCase();
    if (window.location.protocol === "https:" && host.endsWith(".pages.dev")) {
      return `${window.location.origin}/api/backend`;
    }
  } catch {}
  return "";
}

function getNasApiBaseCandidates(): string[] {
  const legacyAllowed = legacyNasHttpAllowed();
  const legacyHttp = "http://api.multisports-api.fr:3000";
  const rawLastOk = sanitizeNasBaseUrl(readLs("dc_api_url_last_ok"));
  const lastOk = (!legacyAllowed && rawLastOk === legacyHttp) ? "" : rawLastOk;
  const manualOverride = sanitizeNasBaseUrl(readLs("dc_api_url"));
  const legacy = legacyAllowed ? legacyHttp : "";
  return uniqueNasBaseUrls([
    getSameOriginNasProxyBase(),
    lastOk,
    manualOverride,
    NAS_API_URL,
    "https://api.multisports-api.fr",
    legacy,
  ]);
}

function rememberNasApiBaseUrl(url: string) {
  try {
    const clean = sanitizeNasBaseUrl(url);
    if (clean) writeLs("dc_api_url_last_ok", clean);
  } catch {}
}

function dispatchAuthChanged(detail?: any) {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent("dc-auth-changed", { detail }));
  } catch {}
}

function purgeNasAuthLocalState() {
  if (typeof window === "undefined") return;
  // Ne touche qu'aux identifiants NAS. La session Supabase publique appartient
  // à onlineApi/AuthOnlineProvider et doit survivre à une panne/déconnexion NAS.
  try {
    for (const key of [
      NAS_TOKEN_KEY,
      NAS_REFRESH_KEY,
      NAS_AUTH_SESSION_KEY,
      "dc_nas_profile_onboarding_uid",
    ]) window.localStorage.removeItem(key);
    try { window.sessionStorage.removeItem(NAS_TOKEN_KEY); } catch {}
    try { window.sessionStorage.removeItem(NAS_REFRESH_KEY); } catch {}
    try { window.sessionStorage.removeItem(NAS_AUTH_SESSION_KEY); } catch {}
  } catch {}
}

function authToken(): string {
  return readLs(NAS_TOKEN_KEY);
}

function activePublicSupabaseSession(): boolean {
  try {
    const raw = readLs(PRIMARY_AUTH_SESSION_KEY);
    if (!raw) return false;
    const session: any = readJson<any>(raw, null);
    const provider = String(session?.authProvider || session?.auth_provider || "").trim().toLowerCase();
    return provider === "supabase" ||
      provider === "supabase_failover" ||
      provider === "supabase_bridge" ||
      session?.degradedMode === true ||
      !!session?.supabaseUserId ||
      !!session?.supabaseAccessToken ||
      !!session?.supabase_access_token;
  } catch {
    return false;
  }
}

function jwtExpiredOrInvalidShape(token: string, skewMs = 15_000): boolean {
  const raw = String(token || "").trim();
  if (!raw) return true;
  const parts = raw.split(".");
  if (parts.length !== 3) return false; // ancien token opaque : laisser le serveur décider
  try {
    const base = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base + "=".repeat((4 - (base.length % 4 || 4)) % 4);
    const payload = JSON.parse(atob(padded));
    const expMs = Number(payload?.exp || 0) * 1000;
    return expMs > 0 && expMs <= Date.now() + skewMs;
  } catch {
    return false;
  }
}

function isAuthFailureMessage(message: string): boolean {
  return /session invalide|token|unauthorized|401|jwt|expired/i.test(String(message || ""));
}

function getCachedNasSession(): AuthSession | null {
  const direct = readJson<AuthSession | null>(readLs(NAS_AUTH_SESSION_KEY), null);
  if (direct && String(direct?.token || "").trim()) return direct;

  // Migration douce des builds où le NAS écrivait encore dans la clé Supabase.
  // Lecture seulement : aucune nouvelle écriture n'est faite dans cette clé.
  const legacy = readJson<AuthSession | null>(readLs(PRIMARY_AUTH_SESSION_KEY), null);
  const provider = String((legacy as any)?.authProvider || "").trim().toLowerCase();
  if (provider === "nas" && legacy && String(legacy?.token || "").trim()) {
    try { writeLs(NAS_AUTH_SESSION_KEY, JSON.stringify(legacy)); } catch {}
    return legacy;
  }
  return null;
}

const R2_DIRECT_BASE = "/api/storage/backups";
const R2_MIRROR_TIMEOUT_MS = 12_000;
let r2MirrorLastPushAt = 0;
let r2MirrorPushInFlight: Promise<any> | null = null;
const R2_MIRROR_PUSH_MIN_INTERVAL_MS = 30_000;

async function r2DirectFetch(path: string, init: RequestInit = {}, timeoutMs = R2_MIRROR_TIMEOUT_MS): Promise<any> {
  const token = authToken() || String(getCachedNasSession()?.token || "").trim();
  if (!token) throw new Error("Token NAS manquant pour le miroir R2.");
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), Math.max(5_000, timeoutMs));
  try {
    const headers = new Headers(init.headers || {});
    headers.set("Authorization", `Bearer ${token}`);
    headers.set("Accept", "application/json");
    if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    const response = await fetch(`${R2_DIRECT_BASE}${path}`, { ...init, headers, signal: controller.signal, cache: "no-store" });
    const text = await response.text().catch(() => "");
    let json: any = null;
    try { json = text ? JSON.parse(text) : null; } catch {}
    if (!response.ok || json?.ok === false) {
      const err: any = new Error(json?.message || json?.error || `R2 HTTP ${response.status}`);
      err.status = response.status;
      throw err;
    }
    return json;
  } finally {
    window.clearTimeout(timer);
  }
}

async function readR2NasUserMirror(): Promise<any | null> {
  try {
    const json = await r2DirectFetch("/mirror/user", { method: "GET" });
    return json?.mirror && typeof json.mirror === "object" ? json.mirror : null;
  } catch (error: any) {
    if (Number(error?.status || 0) === 404) return null;
    throw error;
  }
}

async function readLatestR2PortableSnapshot(): Promise<any | null> {
  try {
    const list = await r2DirectFetch("?limit=1&includeDeleted=0", { method: "GET" });
    const row = Array.isArray(list?.backups) ? list.backups[0] : null;
    if (!row?.id) return null;
    const downloaded = await r2DirectFetch(`/${encodeURIComponent(String(row.id))}`, { method: "GET" }, 45_000);
    const raw = String(downloaded?.snapshotJson || "");
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { return null; }
  } catch {
    return null;
  }
}

async function mirrorPortableSnapshotDirectToR2(payload: any, reason = "nas_sync", force = false): Promise<void> {
  const nowTs = Date.now();
  if (!force && r2MirrorLastPushAt && nowTs - r2MirrorLastPushAt < R2_MIRROR_PUSH_MIN_INTERVAL_MS) return;
  if (r2MirrorPushInFlight) {
    if (!force) return;
    try { await r2MirrorPushInFlight; } catch {}
  }
  const task = (async () => {
    const snapshotJson = JSON.stringify(payload ?? null);
    await r2DirectFetch("", {
      method: "POST",
      body: JSON.stringify({
        snapshotJson,
        title: `Miroir automatique NAS/R2 — ${new Date().toLocaleString("fr-FR")}`,
        summary: summarizeSnapshotForDiag(payload),
        metadata: { source: reason, engine: "nas-r2-mirror-v2", automatic: true },
      }),
    }, 60_000);
    r2MirrorLastPushAt = Date.now();
  })();
  r2MirrorPushInFlight = task;
  try { await task; } finally { if (r2MirrorPushInFlight === task) r2MirrorPushInFlight = null; }
}

export type NasMediaUploadPayload = {
  dataUrl?: string;
  base64?: string;
  mimeType?: string;
  kind: string;
  ownerId?: string | null;
  variant?: string | null;
  sha256?: string | null;
};

export type NasMediaAsset = {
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
async function apiFetchWithFallback(paths: string[], init?: RequestInit): Promise<any> {
  let lastError: any = null;
  for (const path of paths) {
    try {
      return await apiFetch(path, init);
    } catch (err: any) {
      lastError = err;
      const msg = String(err?.message || "");
      if (!/404|not found|introuvable/i.test(msg)) throw err;
    }
  }
  throw lastError || new Error("Endpoint NAS introuvable.");
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(extra || {}),
  };
  const token = authToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

type NasFetchInit = RequestInit & { timeoutMs?: number };

function humanizeNasBackendError(message: unknown, status?: number): string {
  const raw = String(message || "Erreur backend NAS").trim();
  const haystack = raw.toLowerCase();

  const dbConnectionFailure =
    haystack.includes("timeout exceeded when trying to connect") ||
    haystack.includes("connection terminated unexpectedly") ||
    haystack.includes("connection refused") ||
    haystack.includes("econnrefused") ||
    haystack.includes("etimedout") ||
    haystack.includes("enotfound") ||
    haystack.includes("could not connect to server") ||
    haystack.includes("the database system is starting up");

  if (dbConnectionFailure) {
    return "Base PostgreSQL du NAS inaccessible. L’API répond, mais elle ne parvient pas à joindre PostgreSQL. Vérifie PGHOST/PGPORT, l’adresse du conteneur PostgreSQL et son état, puis redémarre l’API NAS.";
  }

  if (haystack.includes("too many clients") || haystack.includes("remaining connection slots are reserved")) {
    return "PostgreSQL refuse de nouvelles connexions car son pool est saturé. Redémarre l’API NAS/PostgreSQL puis vérifie la limite de connexions.";
  }

  if (Number(status || 0) === 503 && /database|postgres|db/i.test(raw)) {
    return `Base de données NAS indisponible : ${raw}`;
  }

  return raw;
}

async function apiFetch(path: string, init?: NasFetchInit): Promise<any> {
  const bases = getNasApiBaseCandidates();
  if (!bases.length) {
    throw new Error("VITE_NAS_API_URL manquant.");
  }

  const pathPart = path.startsWith("/") ? path : `/${path}`;
  const timeoutMs = Math.max(0, Number((init as any)?.timeoutMs ?? 0) || 0);
  let lastError: any = null;

  for (const baseUrl of bases) {
    const url = `${baseUrl}${pathPart}`;
    const ctrl = timeoutMs > 0 ? new AbortController() : null;
    const timer = ctrl
      ? window.setTimeout(() => {
          try {
            ctrl.abort(new DOMException("timeout", "AbortError"));
          } catch {
            ctrl.abort();
          }
        }, timeoutMs)
      : null;

    let res: Response;
    try {
      res = await fetch(url, {
        ...init,
        signal: ctrl?.signal ?? init?.signal,
        headers: {
          ...authHeaders(),
          ...((init?.headers as Record<string, string> | undefined) || {}),
        },
      });
    } catch (e: any) {
      const msg = String(e?.message || "");
      const aborted = e?.name === "AbortError" || /abort|timeout/i.test(msg);
      lastError = new Error(aborted
        ? `Backend NAS trop lent (timeout ${timeoutMs}ms).`
        : `Backend NAS injoignable (${baseUrl}).`);
      if (timer) window.clearTimeout(timer);
      continue;
    } finally {
      if (timer) window.clearTimeout(timer);
    }

    const text = await res.text();
    const json = readJson<any>(text, {});

    if (!res.ok) {
      const rawMessage = json?.message || json?.error || text || `Erreur backend NAS (${res.status})`;
      const message = humanizeNasBackendError(rawMessage, res.status);
      if (res.status === 401) {
        runtimeDiag("nas:http401", { path, message });
        try { saveNasTokens(null, { silent: true }); } catch {}
      }
      const err: any = new Error(message);
      err.rawMessage = String(rawMessage || "");
      err.status = res.status;
      err.path = path;
      err.baseUrl = baseUrl;

      // Un reverse proxy/tunnel peut répondre 502/503/504 pendant le réveil.
      // On tente alors l’override manuel ou le dernier endpoint fonctionnel.
      if ((res.status >= 500 || (res.status === 404 && pathPart === "/health")) && baseUrl !== bases[bases.length - 1]) {
        lastError = err;
        continue;
      }
      throw err;
    }

    rememberNasApiBaseUrl(baseUrl);
    return json;
  }

  throw lastError || new Error("Backend NAS injoignable.");
}

function normalizeUser(raw: any, fallbackEmail?: string): UserAuth {
  const id = String(raw?.id || raw?.userId || raw?.user_id || raw?.uid || raw?.sub || "");
  const email = raw?.email || fallbackEmail || undefined;
  const nickname =
    String(
      raw?.nickname ||
        raw?.displayName ||
        raw?.display_name ||
        raw?.name ||
        (email ? String(email).split("@")[0] : "") ||
        "Player"
    ) || "Player";

  return {
    id,
    email,
    nickname,
    createdAt:
      typeof raw?.createdAt === "number"
        ? raw.createdAt
        : raw?.created_at
          ? Date.parse(raw.created_at)
          : now(),
  };
}

function normalizeProfile(raw: any, user: UserAuth): OnlineProfile | null {
  if (!raw && !user?.id) return null;
  const statsRaw = raw?.stats || raw?.summaryStats || raw?.profileStats || {};

  const displayName = String(
    raw?.displayName ||
      raw?.display_name ||
      raw?.nickname ||
      raw?.name ||
      raw?.username ||
      raw?.surname ||
      user.nickname ||
      "Player"
  );

  const nickname = String(
    raw?.nickname ||
      raw?.displayName ||
      raw?.display_name ||
      raw?.name ||
      raw?.username ||
      raw?.surname ||
      user.nickname ||
      "Player"
  );

  return {
    id: String(raw?.id || user.id || ""),
    userId: String(raw?.userId || raw?.user_id || user.id || ""),
    displayName,
    nickname: nickname as any,
    avatarUrl:
      raw?.avatarUrl ||
      raw?.avatar_url ||
      raw?.avatar ||
      raw?.avatarDataUrl ||
      raw?.avatar_data_url ||
      undefined,
    country: raw?.country || raw?.pays || null,
    countryCode: raw?.countryCode || raw?.country_code || null,

    surname: raw?.surname ?? raw?.nickname ?? raw?.displayName ?? raw?.display_name ?? "",
    firstName: raw?.firstName ?? raw?.first_name ?? raw?.prenom ?? "",
    lastName: raw?.lastName ?? raw?.last_name ?? raw?.nom ?? "",
    birthDate: raw?.birthDate ?? raw?.birth_date ?? raw?.date_de_naissance ?? null,
    city: raw?.city ?? raw?.ville ?? "",
    email: raw?.email ?? user.email ?? "",
    phone: raw?.phone ?? raw?.telephone ?? "",
    preferences: raw?.preferences ?? raw?.prefs ?? {},
    privateInfo: raw?.privateInfo ?? raw?.private_info ?? {},

    bio: raw?.bio || undefined,
    stats: {
      totalMatches: Number(statsRaw?.totalMatches || statsRaw?.total_matches || 0),
      totalLegs: Number(statsRaw?.totalLegs || statsRaw?.total_legs || 0),
      avg3: Number(statsRaw?.avg3 || statsRaw?.avg_3 || 0),
      bestVisit: Number(statsRaw?.bestVisit || statsRaw?.best_visit || 0),
      bestCheckout: Number(statsRaw?.bestCheckout || statsRaw?.best_checkout || 0),
    },
    updatedAt:
      typeof raw?.updatedAt === "number"
        ? raw.updatedAt
        : raw?.updated_at
          ? Date.parse(raw.updated_at)
          : now(),
  } as any;
}

function buildSessionFromResponse(json: any, fallbackEmail?: string): AuthSession {
  const token =
    String(
      json?.token ||
        json?.accessToken ||
        json?.access_token ||
        json?.jwt ||
        json?.access ||
        json?.session?.token ||
        json?.session?.accessToken ||
        json?.session?.access_token ||
        json?.data?.token ||
        json?.data?.accessToken ||
        json?.data?.access_token ||
        json?.data?.session?.token ||
        json?.data?.session?.accessToken ||
        json?.data?.session?.access_token ||
        ""
    ) || "";

  const refreshToken =
    String(
      json?.refreshToken ||
        json?.refresh_token ||
        json?.session?.refreshToken ||
        json?.session?.refresh_token ||
        json?.data?.refreshToken ||
        json?.data?.refresh_token ||
        json?.data?.session?.refreshToken ||
        json?.data?.session?.refresh_token ||
        ""
    ) || "";

  const user = normalizeUser(
    json?.user || json?.account || json?.me?.user || json?.data?.user || json?.data || json,
    fallbackEmail
  );
  const profile = normalizeProfile(
    json?.profile || json?.me?.profile || json?.user?.profile || json?.data?.profile || null,
    user
  );

  const resolvedUser: UserAuth = profile
    ? {
        ...user,
        nickname:
          String(
            (profile as any)?.displayName ||
              (profile as any)?.nickname ||
              user.nickname ||
              (user.email ? String(user.email).split("@")[0] : "Player")
          ) || user.nickname,
      }
    : user;

  return {
    token,
    refreshToken,
    expiresAt:
      typeof json?.expiresAt === "number"
        ? json.expiresAt
        : json?.expires_at
          ? Date.parse(json.expires_at)
          : json?.data?.expires_at
            ? Date.parse(json.data.expires_at)
            : null,
    userId: resolvedUser.id || null,
    user: resolvedUser,
    profile,
  };
}

export function saveNasTokens(session: AuthSession | null, opts?: { silent?: boolean }) {
  const prevRaw = readLs(NAS_AUTH_SESSION_KEY);
  const prev = readJson<AuthSession | null>(prevRaw, null);
  const nextRaw = session ? JSON.stringify(session) : "";

  writeLs(NAS_TOKEN_KEY, session?.token || null);
  writeLs(NAS_REFRESH_KEY, session?.refreshToken || null);
  writeLs(NAS_AUTH_SESSION_KEY, session ? nextRaw : null);

  // Compte public Supabase + bridge NAS : le NAS est une capacité technique,
  // pas une deuxième identité. Aucun dc-auth-changed ne doit être émis.
  if (opts?.silent || session?.supabaseUserId || activePublicSupabaseSession()) return;

  const prevToken = String(prev?.token || "");
  const nextToken = String(session?.token || "");
  const prevUserId = String(prev?.user?.id || prev?.userId || "");
  const nextUserId = String(session?.user?.id || session?.userId || "");
  const changed = prevRaw !== nextRaw || prevToken !== nextToken || prevUserId !== nextUserId;
  if (changed) dispatchAuthChanged();
}

export async function nasLogin(payload: LoginPayload): Promise<AuthSession> {
  const json = await apiFetch("/auth/login", {
    method: "POST",
    timeoutMs: 3500,
    body: JSON.stringify({
      email: payload.email,
      password: payload.password,
      nickname: payload.nickname,
      invitationCode: (payload as any).invitationCode,
    }),
  });
  const session = buildSessionFromResponse(json, payload.email);
  if (!session.token) {
    console.warn("[nasApi] login response without token", json);
    throw new Error("Réponse login NAS invalide : token absent.");
  }
  saveNasTokens(session);
  return session;
}

export async function nasSignup(payload: SignupPayload): Promise<AuthSession> {
  const json = await apiFetch("/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: payload.email,
      password: payload.password,
      nickname: payload.nickname,
      invitationCode: (payload as any).invitationCode,
    }),
  });
  const session = buildSessionFromResponse(json, payload.email);
  if (!session.token) {
    console.warn("[nasApi] signup response without token", json);
    throw new Error("Réponse inscription NAS invalide : token absent.");
  }
  saveNasTokens(session);
  return session;
}

export async function nasRestoreSession(opts?: { timeoutMs?: number; force?: boolean }): Promise<AuthSession | null> {
  const cached = getCachedNasSession();

  // STABILITÉ AUTH : le probe /auth/me n'est plus exécuté en arrière-plan lorsqu'une
  // session NAS valide est déjà en cache. Les opérations réellement protégées sont de
  // toute façon validées par le serveur au moment de l'action. Cela supprime les 401
  // intermittents provoqués par les micro-fenêtres de bascule Supabase/NAS au boot.
  if (!opts?.force && cached?.token && !jwtExpiredOrInvalidShape(String(cached.token))) {
    return cached;
  }

  // Une session publique Supabase n'a aucune raison de sonder /auth/me en arrière-plan.
  // Un ancien JWT NAS peut rester quelques secondes en localStorage après un basculement
  // de provider et produisait le 401 rouge intermittent visible dans DevTools.
  // Les actions NAS explicites passent par les routes hybrides /sync/* et ne dépendent
  // pas de ce probe de restauration de session.
  if (!opts?.force && activePublicSupabaseSession()) return null;

  let token = authToken();
  if (token && jwtExpiredOrInvalidShape(token)) {
    writeLs(NAS_TOKEN_KEY, null);
    writeLs(NAS_REFRESH_KEY, null);
    token = "";
  }
  if (!token && cached?.token) {
    writeLs(NAS_TOKEN_KEY, cached.token);
    writeLs(NAS_REFRESH_KEY, cached.refreshToken || null);
    token = cached.token;
  }
  if (!token) return null;

  const timeoutMs = Math.max(1200, Number(opts?.timeoutMs ?? NAS_RESTORE_TIMEOUT_MS) || NAS_RESTORE_TIMEOUT_MS);
  const nowTs = Date.now();
  if (!opts?.force && cached?.token && nasLastRestoreErrorAt && nowTs - nasLastRestoreErrorAt < NAS_RESTORE_ERROR_BACKOFF_MS) {
    runtimeDiag("nas:restoreSession:cached_during_backoff", {
      waitMs: NAS_RESTORE_ERROR_BACKOFF_MS - (nowTs - nasLastRestoreErrorAt),
      error: nasLastRestoreErrorKey,
    });
    return cached;
  }

  try {
    const json = await apiFetch("/auth/me", { method: "GET", timeoutMs });
    const probe = buildSessionFromResponse(json, json?.user?.email);
    const session = buildSessionFromResponse(
      {
        ...json,
        token: probe.token || token,
        refreshToken: probe.refreshToken || readLs(NAS_REFRESH_KEY) || cached?.refreshToken || "",
      },
      json?.user?.email
    );
    if (!session.token) session.token = token;
    saveNasTokens(session, { silent: true });
    nasLastRestoreErrorAt = 0;
    nasLastRestoreErrorKey = "";
    return session;
  } catch (e: any) {
    const status = Number(e?.status || 0) || null;
    const message = String(e?.message || e || "restoreSession failed");
    runtimeDiag("nas:restoreSession:error", { status, message, hadCached: !!cached?.token });
    if (status === 401 || isAuthFailureMessage(message)) {
      saveNasTokens(null, { silent: true });
      nasLastRestoreErrorAt = 0;
      nasLastRestoreErrorKey = "auth";
      runtimeDiag("nas:restoreSession:cleared_invalid_session", { message });
      return null;
    }

    nasLastRestoreErrorAt = Date.now();
    nasLastRestoreErrorKey = message.slice(0, 120);

    // NAS/PostgreSQL indisponible : Cloudflare Pages lit directement le miroir
    // utilisateur R2 créé par le backend. La session reste donc complète (profil
    // inclus) au lieu de dépendre uniquement du cache du navigateur.
    try {
      const mirror = await readR2NasUserMirror();
      if (mirror?.user) {
        const r2Session = buildSessionFromResponse({
          ok: true,
          token,
          refreshToken: readLs(NAS_REFRESH_KEY) || cached?.refreshToken || "",
          user: mirror.user,
          profile: mirror.profile || cached?.profile || null,
          degradedMode: true,
          authProvider: "r2_nas_mirror",
        }, mirror.user?.email);
        if (r2Session?.token) {
          saveNasTokens(r2Session, { silent: true });
          console.warn("[nasApi] restoreSession NAS unavailable -> R2 mirror reused", { status, message });
          return r2Session;
        }
      }
    } catch (r2Error) {
      runtimeDiag("nas:restoreSession:r2_mirror_error", { message: String((r2Error as any)?.message || r2Error) });
    }

    console.warn("[nasApi] restoreSession soft-failed -> cached auth reused", { status, message });
    if (cached?.token) {
      try {
        writeLs(NAS_TOKEN_KEY, cached.token);
        writeLs(NAS_REFRESH_KEY, cached.refreshToken || null);
      } catch {}
      return cached;
    }
    return null;
  }
}

export async function nasLogout(): Promise<void> {
  try {
    await apiFetch("/auth/logout", { method: "POST" });
  } catch {}
  nasLastRestoreErrorAt = 0;
  nasLastRestoreErrorKey = "logout";
  const publicSessionStillActive = activePublicSupabaseSession();
  saveNasTokens(null, { silent: true });
  purgeNasAuthLocalState();
  if (!publicSessionStillActive) dispatchAuthChanged({ status: "signed_out" });
}

export async function nasGetProfile(): Promise<OnlineProfile | null> {
  const session0 = await nasRestoreSession();
  if (!session0?.token) throw new Error("Token NAS manquant. Reconnecte-toi.");

  try {
    const json = await apiFetch("/profiles/me", { method: "GET" }).catch(async () => {
      const fallback = await apiFetch("/auth/me", { method: "GET" });
      return fallback;
    });
    const session = buildSessionFromResponse(
      {
        ...json,
        token: authToken(),
        refreshToken: readLs(NAS_REFRESH_KEY),
      },
      json?.user?.email
    );
    if (session?.token) saveNasTokens(session, { silent: true });
    return session.profile;
  } catch (error) {
    const mirror = await readR2NasUserMirror().catch(() => null);
    if (mirror?.profile) return normalizeProfile(mirror.profile, normalizeUser(mirror.user || {}, mirror.user?.email));
    if (session0?.profile) return session0.profile;
    throw error;
  }
}

export async function nasUpdateProfile(patch: UpdateProfilePayload): Promise<OnlineProfile> {
  const session0 = await nasRestoreSession();
  if (!session0?.token) throw new Error("Token NAS manquant. Reconnecte-toi.");

  const json = await apiFetch("/profiles/me", {
    method: "PUT",
    body: JSON.stringify(patch),
  });

  const user = normalizeUser(json?.user || json, undefined);
  const profile = normalizeProfile(json?.profile || json, user);
  if (!profile) throw new Error("Réponse profil NAS invalide.");

  saveNasTokens({
    ...session0,
    profile,
  });

  return profile;
}

export async function nasRequestPasswordReset(email: string): Promise<void> {
  await apiFetch("/auth/request-password-reset", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function nasChangePassword(newPassword: string): Promise<void> {
  const session0 = await nasRestoreSession();
  if (!session0?.token) throw new Error("Token NAS manquant. Reconnecte-toi.");

  const pw = String(newPassword || "").trim();
  if (pw.length < 6) throw new Error("Mot de passe trop court (min. 6 caractères).");

  await apiFetchWithFallback([
    "/auth/password",
    "/auth/change-password",
    "/auth/update-password",
  ], {
    method: "PUT",
    body: JSON.stringify({ password: pw, newPassword: pw }),
  });
}

export async function nasUpdateEmail(newEmail: string): Promise<void> {
  const session0 = await nasRestoreSession();
  if (!session0?.token) throw new Error("Token NAS manquant. Reconnecte-toi.");

  await apiFetch("/auth/email", {
    method: "PUT",
    body: JSON.stringify({ email: newEmail }),
  });
}

export async function nasDeleteAccount(): Promise<void> {
  const session0 = await nasRestoreSession();
  if (!session0?.token) throw new Error("Token NAS manquant. Reconnecte-toi.");

  try {
    await apiFetch("/auth/account", { method: "DELETE" });
  } finally {
    nasLastRestoreErrorAt = 0;
    nasLastRestoreErrorKey = "deleted";
    const publicSessionStillActive = activePublicSupabaseSession();
    saveNasTokens(null, { silent: true });
    purgeNasAuthLocalState();
    if (!publicSessionStillActive) dispatchAuthChanged({ status: "signed_out", deleted: true });
  }
}


export async function nasUploadMediaAsset(payload: NasMediaUploadPayload): Promise<NasMediaAsset> {
  const session0 = await nasRestoreSession();
  if (!session0?.token) throw new Error("Token NAS manquant. Reconnecte-toi.");

  const json = await apiFetch("/media/upload", {
    method: "POST",
    body: JSON.stringify({
      dataUrl: payload.dataUrl,
      base64: payload.base64,
      mimeType: payload.mimeType,
      kind: payload.kind,
      ownerId: payload.ownerId ?? null,
      variant: payload.variant ?? null,
      sha256: payload.sha256 ?? null,
    }),
  });

  return {
    id: String(json?.id || json?.assetId || ""),
    assetId: String(json?.assetId || json?.id || ""),
    kind: json?.kind || payload.kind || null,
    ownerId: json?.ownerId || payload.ownerId || null,
    variant: json?.variant || payload.variant || null,
    mimeType: json?.mimeType || payload.mimeType || null,
    byteSize: Number(json?.byteSize || 0) || null,
    sha256: json?.sha256 || null,
    path: json?.path || null,
    publicUrl: json?.publicUrl || null,
    createdAt: json?.createdAt || null,
    updatedAt: json?.updatedAt || null,
    deduped: Boolean(json?.deduped || false) as any,
  } as any;
}

export async function nasBulkResolveMediaAssets(ids: string[]): Promise<NasMediaAsset[]> {
  const cleanIds = (Array.isArray(ids) ? ids : []).map((v) => String(v || "").trim()).filter(Boolean);
  if (!cleanIds.length) return [];

  const session0 = await nasRestoreSession();
  if (!session0?.token) throw new Error("Token NAS manquant. Reconnecte-toi.");

  const json = await apiFetch("/media/bulk-resolve", {
    method: "POST",
    body: JSON.stringify({ ids: cleanIds }),
  });

  const assets = Array.isArray(json?.assets) ? json.assets : [];
  return assets.map((row: any) => ({
    id: String(row?.id || ""),
    assetId: String(row?.assetId || row?.id || ""),
    kind: row?.kind || null,
    ownerId: row?.ownerId || null,
    variant: row?.variant || null,
    mimeType: row?.mimeType || null,
    byteSize: Number(row?.byteSize || 0) || null,
    sha256: row?.sha256 || null,
    path: row?.path || null,
    publicUrl: row?.publicUrl || null,
    createdAt: row?.createdAt || null,
    updatedAt: row?.updatedAt || null,
  }));
}

export async function nasUploadAvatarImage(opts: {
  dataUrl: string;
  folder?: string;
  updateProfile?: boolean;
  ownerId?: string | null;
  kind?: string;
  variant?: string | null;
  thumbDataUrl?: string | null;
  fullDataUrl?: string | null;
  castDataUrl?: string | null;
}): Promise<{
  publicUrl: string;
  path: string;
  assetId?: string;
  avatarAssetId?: string | null;
  avatarThumbAssetId?: string | null;
  avatarFullAssetId?: string | null;
  avatarCastAssetId?: string | null;
  avatarVersion?: number | null;
  avatarUpdatedAt?: string | null;
}> {
  const session0 = await nasRestoreSession();
  if (!session0?.token) throw new Error("Token NAS manquant. Reconnecte-toi.");

  if (opts.updateProfile !== false) {
    const json = await apiFetch("/profiles/avatar", {
      method: "POST",
      body: JSON.stringify({
        dataUrl: opts.dataUrl,
        thumbDataUrl: opts.thumbDataUrl || null,
        fullDataUrl: opts.fullDataUrl || null,
        castDataUrl: opts.castDataUrl || null,
      }),
    });
    return {
      publicUrl: String(json?.publicUrl || json?.avatarUrl || json?.avatar_data_url || ""),
      path: String(json?.path || `/media/${String(json?.assetId || json?.avatarAssetId || "")}` || "avatar-media"),
      assetId: String(json?.assetId || json?.avatarAssetId || ""),
      avatarAssetId: json?.avatarAssetId || json?.assetId || null,
      avatarThumbAssetId: json?.avatarThumbAssetId || null,
      avatarFullAssetId: json?.avatarFullAssetId || null,
      avatarCastAssetId: json?.avatarCastAssetId || null,
      avatarVersion: Number(json?.avatarVersion || 0) || null,
      avatarUpdatedAt: json?.avatarUpdatedAt || null,
    };
  }

  const uploaded = await nasUploadMediaAsset({
    dataUrl: opts.dataUrl,
    kind: opts.kind || "generic_avatar",
    ownerId: opts.ownerId ?? null,
    variant: opts.variant ?? null,
  });

  return {
    publicUrl: String(uploaded.publicUrl || ""),
    path: String(uploaded.path || `/media/${uploaded.id}`),
    assetId: uploaded.id,
    avatarAssetId: uploaded.id,
    avatarThumbAssetId: null,
    avatarFullAssetId: uploaded.id,
    avatarCastAssetId: uploaded.id,
    avatarVersion: null,
    avatarUpdatedAt: null,
  };
}


const NAS_PUSH_MIN_INTERVAL_MS = 8000;
const NAS_PUSH_MAX_BACKOFF_MS = 120000;
let nasPushInFlight = false;
let nasPushLastAttemptAt = 0;
let nasPushFailureCount = 0;
let nasPushBlockedUntil = 0;
let nasPushLastWarnAt = 0;


function summarizeSnapshotForDiag(payload: any) {
  try {
    const root = payload && typeof payload === "object" ? payload : {};
    const isStoreLikeKey = (key: string) => {
      const k = String(key || "");
      return k === "store" || k.startsWith("store:") || /(^|[:/])store(?::[^:/]+)?$/.test(k);
    };
    const stores: any[] = [];
    if (root.store && typeof root.store === "object") stores.push(root.store);
    if (root.data && typeof root.data === "object") stores.push(root.data);
    if (root.idb && typeof root.idb === "object") {
      for (const [key, value] of Object.entries(root.idb as Record<string, any>)) {
        if (isStoreLikeKey(key) && value && typeof value === "object") stores.push(value);
      }
    }
    if (!stores.length) stores.push(root);
    let best = stores[0] || {};
    for (const s of stores) {
      const bestCount = Math.max(
        Array.isArray((best as any)?.profiles) ? (best as any).profiles.length : 0,
        Array.isArray((best as any)?.localProfiles) ? (best as any).localProfiles.length : 0,
        Array.isArray((best as any)?.players) ? (best as any).players.length : 0,
      );
      const count = Math.max(
        Array.isArray((s as any)?.profiles) ? (s as any).profiles.length : 0,
        Array.isArray((s as any)?.localProfiles) ? (s as any).localProfiles.length : 0,
        Array.isArray((s as any)?.players) ? (s as any).players.length : 0,
      );
      if (count > bestCount) best = s;
    }
    const store = best || {};
    const profiles = Math.max(
      Array.isArray((store as any)?.profiles) ? (store as any).profiles.length : 0,
      Array.isArray((store as any)?.localProfiles) ? (store as any).localProfiles.length : 0,
      Array.isArray((store as any)?.players) ? (store as any).players.length : 0,
    );
    const bots = Math.max(
      Array.isArray((store as any)?.bots) ? (store as any).bots.length : 0,
      Array.isArray((store as any)?.cpuBots) ? (store as any).cpuBots.length : 0,
      Array.isArray((store as any)?.botPlayers) ? (store as any).botPlayers.length : 0,
    );
    const dartSets = Array.isArray((store as any)?.dartSets) ? (store as any).dartSets.length : 0;
    const teams = Array.isArray((store as any)?.teams) ? (store as any).teams.length : Array.isArray((root as any)?.teams) ? (root as any).teams.length : 0;
    const history = Array.isArray((store as any)?.history) ? (store as any).history.length : 0;
    return { profiles, bots, dartSets, teams, history, keys: Object.keys(store || {}).slice(0, 12) };
  } catch {
    return { profiles: 0, bots: 0, dartSets: 0, teams: 0, history: 0, keys: [] as string[] };
  }
}

function logNasPushSkip(kind: "blocked" | "inflight" | "throttled", extra?: Record<string, any>) {
  const now = Date.now();
  if (now - nasPushLastWarnAt < 5000) return;
  nasPushLastWarnAt = now;
  try {
    console.warn(`[nasSync] push skipped (${kind})`, extra || {});
  } catch {}
}

export async function nasPullStoreSnapshot(): Promise<{
  status: "ok" | "not_found" | "error";
  payload?: any;
  updatedAt?: string | null;
  version?: number | null;
  error?: any;
}> {
  try {
    const session0 = await nasRestoreSession();
    if (!session0?.token) throw new Error("Token NAS manquant. Reconnecte-toi.");

    const json = await apiFetch("/sync/pull", { method: "GET" });
    const payload = json?.payload ?? json?.storeSnapshot ?? json?.store ?? json?.data ?? null;
    if (payload == null) {
      try { console.log("[nasSync] pull not_found", { updatedAt: json?.updatedAt || json?.updated_at || null, version: json?.version ?? null }); } catch {}
      return { status: "not_found", payload: null, updatedAt: null, version: null };
    }
    const result = {
      status: "ok" as const,
      payload,
      updatedAt: json?.updatedAt || json?.updated_at || null,
      version: Number(json?.version ?? 1),
    };
    try { console.log("[nasSync] pull success", { updatedAt: result.updatedAt, version: result.version, summary: summarizeSnapshotForDiag(payload) }); } catch {}
    return result;
  } catch (e) {
    try { console.warn("[nasSync] pull failed -> R2 failover", e); } catch {}
    runtimeDiag("nas:pull:error", { message: String((e as any)?.message || e), status: Number((e as any)?.status || 0) || null });

    // 1) Miroir serveur : correspond au dernier user_store PostgreSQL exporté.
    const mirror = await readR2NasUserMirror().catch(() => null);
    const mirroredStore = mirror?.storeSnapshot?.payload ?? mirror?.storeSnapshot?.data ?? null;
    if (mirroredStore != null) {
      return {
        status: "ok",
        payload: mirroredStore,
        updatedAt: mirror?.storeSnapshot?.updatedAt || mirror?.createdAt || null,
        version: Number(mirror?.storeSnapshot?.version || 1),
      };
    }

    // 2) Snapshot portable R2 courant : il est écrit directement par le frontend
    // et peut donc être plus récent que le dernier cycle serveur.
    const portable = await readLatestR2PortableSnapshot();
    if (portable != null) {
      return { status: "ok", payload: portable, updatedAt: null, version: 1 };
    }
    return { status: "error", error: e };
  }
}

export async function nasPushStoreSnapshot(
  payload: any,
  version = 8,
  opts?: { force?: boolean; reason?: string }
): Promise<{ ok: boolean; version: number; updatedAt?: string | null; verify?: { status: string; updatedAt?: string | null; version?: number | null; summary?: any } } | undefined> {
  const force = !!opts?.force;
  const now = Date.now();

  // CRITIQUE HISTORIQUE : une suppression ne doit jamais être annulée par le throttle.
  // Sans force, l'ancien comportement reste inchangé pour éviter de spammer le NAS.
  if (!force && nasPushBlockedUntil && now < nasPushBlockedUntil) {
    logNasPushSkip("blocked", { waitMs: nasPushBlockedUntil - now, failures: nasPushFailureCount });
    return;
  }

  if (nasPushInFlight) {
    if (!force) {
      logNasPushSkip("inflight");
      return;
    }
    const started = Date.now();
    while (nasPushInFlight && Date.now() - started < 180_000) {
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
    if (nasPushInFlight) {
      throw new Error("Une sauvegarde NAS est déjà en cours. Aucun envoi confirmé.");
    }
  }

  const sinceLastAttempt = now - nasPushLastAttemptAt;
  if (!force && nasPushLastAttemptAt && sinceLastAttempt < NAS_PUSH_MIN_INTERVAL_MS) {
    logNasPushSkip("throttled", { waitMs: NAS_PUSH_MIN_INTERVAL_MS - sinceLastAttempt });
    return;
  }

  nasPushInFlight = true;
  nasPushLastAttemptAt = Date.now();

  // RÈGLE DE FACTURATION : une sauvegarde NAS ne doit JAMAIS déclencher une
  // écriture Cloudflare R2 implicite. R2 est une destination PREMIUM distincte
  // et n'est utilisée que lorsque l'utilisateur choisit explicitement Cloud R2.
  const r2MirrorPromise = Promise.resolve();

  try {
    const session0 = await nasRestoreSession();
    if (!session0?.token) throw new Error("Token NAS manquant. Reconnecte-toi.");

    const raw = new TextEncoder().encode(JSON.stringify(payload));
    const compressed = typeof CompressionStream !== "undefined"
      ? new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer())
      : gzipSync(raw);
    const checksum = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", compressed)), b => b.toString(16).padStart(2, "0")).join("");
    const summary = payload?.summary || summarizeSnapshotForDiag(payload);
    const reason = opts?.reason || "push";
    const header = bytesToBase64(new TextEncoder().encode(JSON.stringify(summary)));
    let pushRes: any;
    const chunked = async () => {
      const chunkSize = 512 * 1024;
      const totalChunks = Math.ceil(compressed.length / chunkSize);
      if (totalChunks > 512) throw new Error("Archive NAS trop volumineuse pour le transport découpé.");
      const start = await apiFetch("/sync/push/chunked/start", { method: "POST", timeoutMs: 30_000, body: JSON.stringify({ totalChunks, compressedBytes: compressed.length, rawBytes: raw.length, checksum, version, reason, summary }) });
      if (start?.ok !== true || !start.uploadId || start.maxChunkBytes < chunkSize) throw new Error("Initialisation NAS non confirmée.");
      const path = `/sync/push/chunked/${encodeURIComponent(start.uploadId)}`;
      for (let i = 0; i < totalChunks; i++) {
        const part = await apiFetch(`${path}/${i}`, { method: "POST", timeoutMs: 60_000, body: JSON.stringify({ data: bytesToBase64(compressed.subarray(i * chunkSize, (i + 1) * chunkSize)) }) });
        if (part?.ok !== true || part.index !== i) throw new Error(`Bloc NAS ${i} non confirmé.`);
      }
      return apiFetch(`${path}/finalize`, { method: "POST", timeoutMs: 180_000, body: "{}" });
    };
    try {
      pushRes = compressed.length > 8 * 1024 * 1024 ? await chunked() : await apiFetch("/sync/push/raw", {
        method: "POST", timeoutMs: 180_000, body: new Blob([compressed]),
        headers: { "Content-Type": "application/gzip", "X-MSS-Version": String(version), "X-MSS-Reason": encodeURIComponent(reason), "X-MSS-Raw-Bytes": String(raw.length), "X-MSS-Checksum": checksum, "X-MSS-Summary": header },
      });
    } catch (error: any) {
      if (compressed.length <= 8 * 1024 * 1024 && error?.status === 413) pushRes = await chunked();
      else if ([404, 405, 415].includes(error?.status) && raw.length < 20 * 1024 * 1024) {
        pushRes = await apiFetch("/sync/push", { method: "POST", timeoutMs: 180_000, body: JSON.stringify({ payload, version, reason, summary }) });
      } else throw error;
    }
    if (pushRes?.ok !== true) throw new Error(pushRes?.error || "Écriture NAS non confirmée.");
    if (pushRes.checksum && pushRes.checksum !== checksum) throw new Error("Contrôle du transfert NAS échoué.");

    nasPushFailureCount = 0;
    nasPushBlockedUntil = 0;

    // Le serveur confirme l'écriture durable ; ne pas télécharger immédiatement
    // une deuxième fois l'intégralité de l'archive pour une simple vérification.
    const verify = { status: "acknowledged", updatedAt: pushRes.updatedAt || null, version, summary: pushRes.summary || summary };

    try {
      console.log("[nasSync] push success", {
        version,
        forced: force || undefined,
        reason: opts?.reason || undefined,
        updatedAt: pushRes?.updatedAt || pushRes?.updated_at || null,
        summary: summarizeSnapshotForDiag(payload),
        verify,
      });
    } catch {}
    await r2MirrorPromise;
    return {
      ok: true,
      version,
      updatedAt: pushRes?.updatedAt || pushRes?.updated_at || null,
      verify,
    };
  } catch (e) {
    nasPushFailureCount += 1;
    const backoffMs = Math.min(NAS_PUSH_MAX_BACKOFF_MS, Math.max(NAS_PUSH_MIN_INTERVAL_MS, 5000 * (2 ** Math.max(0, nasPushFailureCount - 1))));
    nasPushBlockedUntil = Date.now() + backoffMs;
    console.warn("[nasSync] /sync/push failed -> backoff", { failures: nasPushFailureCount, backoffMs, error: e });
    await r2MirrorPromise;
    throw e;
  } finally {
    nasPushInFlight = false;
  }
}

export async function nasMediaHealth(): Promise<any> {
  return await apiFetch("/media/health", { method: "GET" });
}

export const nasApi = {
  isEnabled: isNasSyncEnabled,
  login: nasLogin,
  signup: nasSignup,
  restoreSession: nasRestoreSession,
  logout: nasLogout,
  getProfile: nasGetProfile,
  updateProfile: nasUpdateProfile,
  requestPasswordReset: nasRequestPasswordReset,
  changePassword: nasChangePassword,
  updateEmail: nasUpdateEmail,
  deleteAccount: nasDeleteAccount,
  uploadAvatarImage: nasUploadAvatarImage,
  uploadMediaAsset: nasUploadMediaAsset,
  bulkResolveMediaAssets: nasBulkResolveMediaAssets,
  mediaHealth: nasMediaHealth,
  pullStoreSnapshot: nasPullStoreSnapshot,
  pushStoreSnapshot: nasPushStoreSnapshot,
};

export function normalizeNasProfile(raw:any){
  if(!raw) return raw;
  const avatarUrl = raw.avatarUrl || raw.avatar_url || raw.avatar || raw.avatarDataUrl || raw.avatar_data_url || null;
  const avatarDataUrl = raw.avatarDataUrl || raw.avatar_data_url || null;
  const name = raw.name || raw.displayName || raw.display_name || raw.nickname || raw.username || null;
  return {
    ...raw,
    name,
    displayName: name,
    avatarUrl,
    avatarDataUrl,
  };
}