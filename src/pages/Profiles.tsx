import { isPrecisionSport } from "../config/precisionSports";
import { X01ProfileAchievementPanel } from "../components/X01AchievementCards";
import {BridgeCombinedStats} from "../components/matchConnect/BridgeCombinedStats";
import DurableTeamLogo from "../components/DurableTeamLogo";
import { FloatingProfileChoices } from "../components/ProfileFilterBar";
import { useKidsVisible } from "../kids/useKidsVisible";
import KidsEntry from "../kids/KidsEntry";
import ExternalAccountsPanel from "../components/matchConnect/ExternalAccountsPanel";
import type { ExternalAccount } from "../lib/matchConnect/normalize";
import SportIdentityPanel from "../sportsLive/SportIdentityPanel";
// ============================================
// src/pages/Profiles.tsx
// Espace Profils avec menu interne
// - Vue MENU : "Créer avatar" / "Mon Profil" / "Amis" / "Profils locaux" / "BOAT"
// - Vue "Mon Profil" : profil connecté + mini-stats + infos personnelles + Amis
// - Vue "Profils locaux" : formulaire + carrousel stylé de profils locaux
// - Thème via ThemeContext + textes via LangContext
// ============================================

import { pickLegacyLocalizedText, pickLegacyLocalizedValue } from "../i18n/legacyLocalizedText";
import React, { useDeferredValue } from "react";
import { PageAdBanner } from "../monetization/AdSlot";
import { STORE_PACKS } from "../monetization/catalog";
import { monetizationUiText } from "../i18n/monetizationUiLiteralRegistry";
import { SaveToast } from "../components/ui/SaveToast";
import MssSelectorIconButton, { type MssSelectorIcon } from "../components/MssSelectorIconButton";
import ProfileAvatar from "../components/ProfileAvatar";
import AvatarLite from "../components/profile/AvatarLite";
import BackDot from "../components/BackDot";
import InfoDot from "../components/InfoDot";
import ProfileStarRing from "../components/ProfileStarRing";
import type { Store, Profile } from "../lib/types";
import { saveStore, getStorageUser } from "../lib/storage";
import { flushSync, createPortal } from "react-dom";
import { rememberProfileDeletions, readProfileDeletions, filterDeletedProfiles } from "../lib/localProfileReconcile";
import {
  getBasicProfileStats,
  getBasicProfileStatsAsync,
  type BasicProfileStats,
} from "../lib/statsBridge";
import { History } from "../lib/history";
import { loadNormalizedHistory } from "../lib/statsNormalized";
import { buildDashboardFromNormalized } from "../lib/statsUnifiedAgg";
import { computeX01LevelSnapshot, computeX01MultiAgg } from "../lib/x01MultiAgg";
import { computeCanonicalX01501DOLevel, persistCanonicalX01501DOLevel } from "../lib/x01ProfileStarring";
import { computeCanonicalX01ProfileStats } from "../lib/x01CanonicalProjection";
import {
  babyFootRating,
  computeBabyFootProfileAggregate,
  formatBabyFootRatio,
  normalizeBabyFootMatches,
} from "../lib/babyfootStatsAggregate";
import { babyFootLevelScoreFromAggregate } from "../lib/babyFootLevelStarring";
import { purgeAllStatsForProfile } from "../lib/statsLiteIDB";
import { useTheme } from "../contexts/ThemeContext";
import { useLang, type Lang } from "../contexts/LangContext";
import { useAuthOnline } from "../hooks/useAuthOnline";
import { THEMES, type ThemeId } from "../theme/themePresets";

import { sha256 } from "../lib/crypto";
import DartSetsPanel from "../components/DartSetsPanel";
import PerfectSegmentsLink from "../components/PerfectSegmentsLink";
import DartSetImage from "../components/DartSetImage";
import TopTicker from "../components/TopTicker";
import tickerDartsets from "../assets/tickers/ticker_dartsets.png";
import tickerProfilesLocaux from "../assets/tickers/ticker_profiles_locaux.webp";
import tickerLocalProfiles from "../assets/tickers/ticker_local_profiles.webp";
import tickerAmis from "../assets/tickers/ticker_amis.webp";
import tickerFriends from "../assets/tickers/ticker_friends.webp";
import tickerMonProfil from "../assets/tickers/ticker_mon_profil.png";
import tickerMyProfile from "../assets/tickers/ticker_my_profile.png";
import tickerGalerie from "../assets/tickers/ticker_galerie.png";
import tickerGallery from "../assets/tickers/ticker_gallery.png";
import { fileToAvatarVariants, fileToSafeAvatarDataUrl, sanitizeAvatarDataUrl } from "../lib/avatarSafe";
import { profilesDiagIncrement, profilesDiagLog, profilesDiagMark, profilesDiagMeasure, diffShallow } from "../lib/profilesDiag";
import { logProfileStabilityAudit, profileStabilityFingerprint } from "../lib/profileStabilityAudit";
import { loadLinkedProfileProjection, mergeLinkedProfiles, invalidateLinkedProfileProjectionCache } from "../lib/linkedProfileSync";
import {
  assignPreferredDartSetToProfile,
  getDartSetsForProfile,
  getPublicDartSetsForSelector,
  getFavoriteDartSetForProfile,
  type DartSet,
} from "../lib/dartSetsStore";
import {
  PROFILE_USAGE_UPDATED_EVENT,
  profileUsageScore,
  readProfileUsageCounts,
  readProfileUsageStore,
  type ProfileUsageCounts,
} from "../lib/profileUsage";

// 🔥 nouveau : bloc préférences joueur
import PlayerPrefsBlock, { type PlayerPrefs } from "../components/profile/PlayerPrefsBlock";
import OnlineProfileForm from "../components/OnlineProfileForm";
import {
  listFriends,
  listProfileFriendLinks,
  requestProfileFriendLink,
  respondProfileFriendLink,
  deleteProfileFriendLink,
  updateProfileFriendLinkStats,
  type OnlineFriendUser,
  type ProfileFriendLink,
} from "../lib/friendsApi";

import { getAvatarCache as getAvatarCacheLib, getAvatarCacheFast, setAvatarCache as setAvatarCacheLib } from "../lib/avatarCache";
import {
  bindCanonicalAccountProfileId,
  getBoundAccountProfileId,
  getCanonicalAccountProfileFromStore,
  getCanonicalAccountProfileId,
} from "../lib/canonicalAccountProfile";
import { resolveCanonicalProfileIdFromAlias } from "../data/identityAliases";
import { mirrorAvatarFallbackToR2, resolveAvatarFallback } from "../lib/avatarR2Fallback";
import { loadBots, saveBots } from "../lib/bots";
import { loadTeams, saveTeams, type TeamEntity } from "../lib/petanqueTeamsStore";
import { AVATAR_GALLERY_EVENT, deleteAvatarGalleryItem, readAvatarGallery, syncAvatarGalleryFromSources, upsertAvatarGalleryItem, type AvatarGalleryCategory, type AvatarGalleryItem } from "../lib/avatarGallery";
import CollectibleCardsPanel from "../components/profile/CollectibleCardsPanel";
import TeamPagedSelector from "../components/TeamPagedSelector";
import type { CollectibleUnlockMap } from "../lib/collectibleCards";

import { useSport } from "../contexts/SportContext";
import { useStableProfiles } from "../hooks/useStableProfiles";
import { useBackgroundRestoreState } from "../lib/backgroundRestore";
import { scheduleRuntimeIdle } from "../lib/runtimePerformance";
import { createCooperativeYielder } from "../lib/mainThreadYield";
import { captureUserMediaFallback, profileAvatarMediaKey, readLocalUserMediaFallback, resolveUserMediaFallback } from "../lib/userMediaFallback";
import { resolveRuntimeMediaUrl } from "../lib/serverConfig";
import { buildFitProfileSummary, fitSessionsForProfile, formatVolume as formatFitVolume, loadFitSessions } from "../fit/fitStore";

/**
 * Totalise les utilisations enregistrées dans tous les modes de jeu.
 * La page PROFILS LOCAUX n'est pas liée à un mode précis : elle doit donc
 * afficher les joueurs les plus sollicités globalement, puis les autres
 * dans l'ordre alphabétique, comme les sélecteurs de profils.
 */
function readAllModesProfileUsageCounts(): ProfileUsageCounts {
  const usageStore = readProfileUsageStore();
  const totals: ProfileUsageCounts = {};

  for (const counts of Object.values(usageStore || {})) {
    for (const [profileId, rawCount] of Object.entries(counts || {})) {
      const id = String(profileId || "").trim();
      const count = Number(rawCount);
      if (!id || !Number.isFinite(count) || count <= 0) continue;
      totals[id] = Number(totals[id] || 0) + count;
    }
  }

  // Compatibilité avec l'ancien compteur X01, qui peut encore contenir des
  // valeurs absentes du nouveau store par mode. On ajoute uniquement l'écart
  // afin de ne pas compter deux fois les mêmes parties.
  const storedX01 = usageStore?.x01 || {};
  const compatibleX01 = readProfileUsageCounts("x01");
  for (const [profileId, rawCount] of Object.entries(compatibleX01 || {})) {
    const id = String(profileId || "").trim();
    const compatibleCount = Number(rawCount);
    const alreadyCounted = Number(storedX01?.[id] || 0);
    const missing = compatibleCount - alreadyCounted;
    if (!id || !Number.isFinite(missing) || missing <= 0) continue;
    totals[id] = Number(totals[id] || 0) + missing;
  }

  return totals;
}

const DELETED_LOCAL_PROFILES_STORAGE_KEY = "dc-deleted-local-profiles-v1";

type DeletedLocalProfileArchiveEntry = {
  id: string;
  name: string;
  normalizedName: string;
  deletedAt: number;
  profile: Profile;
};

function normalizeLocalProfileArchiveName(value: unknown): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLocaleLowerCase("fr")
    .replace(/\s+/g, " ");
}

function readDeletedLocalProfileArchive(): DeletedLocalProfileArchiveEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(DELETED_LOCAL_PROFILES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry: any) => entry && entry.profile && String(entry.id || entry.profile?.id || "").trim())
      .map((entry: any) => ({
        id: String(entry.id || entry.profile.id),
        name: String(entry.name || entry.profile.name || ""),
        normalizedName: String(entry.normalizedName || normalizeLocalProfileArchiveName(entry.name || entry.profile.name)),
        deletedAt: Number(entry.deletedAt || 0) || 0,
        profile: entry.profile as Profile,
      }))
      .sort((a, b) => b.deletedAt - a.deletedAt);
  } catch {
    return [];
  }
}

function writeDeletedLocalProfileArchive(entries: DeletedLocalProfileArchiveEntry[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      DELETED_LOCAL_PROFILES_STORAGE_KEY,
      JSON.stringify(entries.slice(0, 50))
    );
  } catch {}
}

function archiveDeletedLocalProfile(profile: Profile) {
  const id = String((profile as any)?.id || "").trim();
  const name = String((profile as any)?.name || "").trim();
  if (!id || !name) return;
  const entries = readDeletedLocalProfileArchive().filter((entry) => entry.id !== id);
  entries.unshift({
    id,
    name,
    normalizedName: normalizeLocalProfileArchiveName(name),
    deletedAt: Date.now(),
    profile: { ...(profile as any) },
  });
  writeDeletedLocalProfileArchive(entries);
}

function findDeletedLocalProfileByName(name: string): DeletedLocalProfileArchiveEntry | null {
  const normalizedName = normalizeLocalProfileArchiveName(name);
  if (!normalizedName) return null;
  return readDeletedLocalProfileArchive().find((entry) => entry.normalizedName === normalizedName) || null;
}

function consumeDeletedLocalProfileArchive(id: string) {
  const cleanId = String(id || "").trim();
  if (!cleanId) return;
  writeDeletedLocalProfileArchive(readDeletedLocalProfileArchive().filter((entry) => entry.id !== cleanId));
}

async function getOnlineApi() {
  const mod = await import("../lib/onlineApi");
  return mod.onlineApi;
}

async function markNasDirtySafe(reason: string) {
  try {
    const mod = await import("../lib/manualNasSync");
    mod.markNasSyncDirty(reason);
    try { mod.pushNasSyncDirtyReason(reason); } catch {}
  } catch {}
}

function normalizeProfileLinkText(value: any): string {
  return String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

function profileLinkTargetUserId(link: any): string {
  return String(
    link?.targetUser?.userId ||
      link?.targetUser?.id ||
      link?.friendUserId ||
      link?.linkedFriendUserId ||
      link?.linkedUserId ||
      ""
  ).trim();
}

function findOutgoingProfileLink(
  links: any[],
  localProfile: any,
  profileId: string,
  opts: { acceptedOnly?: boolean } = {}
): any | null {
  const pid = String(profileId || localProfile?.id || localProfile?.profileId || localProfile?.playerId || "").trim();
  const info = localProfile?.privateInfo || localProfile?.private_info || {};
  const storedLinkId = String(info?.profileFriendLinkId || info?.linkedFriendRequestId || "").trim();
  const storedFriendId = String(info?.linkedFriendUserId || info?.linkedUserId || localProfile?.linkedFriendUserId || localProfile?.linkedUserId || "").trim();
  const localName = normalizeProfileLinkText(localProfile?.name || localProfile?.displayName || localProfile?.nickname);

  return (Array.isArray(links) ? links : []).find((link: any) => {
    if (link?.direction !== "outgoing") return false;
    const status = String(link?.status || "pending").toLowerCase();
    if (opts.acceptedOnly && status !== "accepted") return false;

    const sameLink = storedLinkId && String(link?.id || "") === storedLinkId;
    const sameProfile = pid && String(link?.localProfileId || link?.profileId || "") === pid;
    const sameFriend = storedFriendId && profileLinkTargetUserId(link) === storedFriendId;
    const sameName = localName && normalizeProfileLinkText(link?.localProfileName || link?.profileName) === localName;

    // Priorité ID lien, puis ID profil. Le fallback ami+nom récupère les liens
    // après restauration/import quand l'id local a changé mais que l'ami + nom sont les mêmes.
    return !!(sameLink || sameProfile || (sameFriend && sameName));
  }) || null;
}

function findOutgoingAcceptedProfileLink(links: any[], localProfile: any, profileId: string): any | null {
  return findOutgoingProfileLink(links, localProfile, profileId, { acceptedOnly: true });
}

const PROFILE_FRIEND_LINKS_CACHE_KEY = "dc_profile_friend_links_cache_v1";
const PROFILE_ASSOCIATION_UI_TIMEOUT_MS = 8000;

function readProfileFriendLinksCache(): ProfileFriendLink[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(PROFILE_FRIEND_LINKS_CACHE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeProfileFriendLinksCache(links: ProfileFriendLink[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROFILE_FRIEND_LINKS_CACHE_KEY, JSON.stringify(Array.isArray(links) ? links : []));
  } catch {}
}

function withProfileAssociationUiTimeout<T>(
  promise: Promise<T>,
  timeoutMs = PROFILE_ASSOCIATION_UI_TIMEOUT_MS,
  label = "Le serveur des associations met trop de temps à répondre"
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error(label));
    }, timeoutMs);

    promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        reject(error);
      }
    );
  });
}


const PREBUILT_AVATAR_COMMON_URLS = Array.from({ length: 141 }, (_, i) => i + 1)
  // Le pack fourni ne contient pas avatar-common-137.webp : on l'exclut pour éviter une image cassée.
  .filter((n) => n !== 137)
  .map((n) => `/images/prebuilt-avatars/common/avatar-common-${String(n).padStart(3, "0")}.webp`);

const PREBUILT_AVATAR_FR_URLS = Array.from({ length: 73 }, (_, i) =>
  `/images/prebuilt-avatars/fr/avatar-fr-${String(i + 1).padStart(3, "0")}.webp`
);

const PREBUILT_AVATAR_EN_URLS = Array.from({ length: 73 }, (_, i) =>
  `/images/prebuilt-avatars/en/avatar-en-${String(i + 1).padStart(3, "0")}.webp`
);

const AVATAR_PICKER_PAGE_SIZE = 12;

async function avatarUrlToFile(url: string): Promise<File> {
  const res = await fetch(url, { cache: "force-cache" });
  if (!res.ok) throw new Error(`Impossible de charger l'avatar intégré: ${url}`);
  const blob = await res.blob();
  const name = url.split("/").pop() || "avatar.webp";
  return new File([blob], name, { type: blob.type || "image/webp" });
}


// Effet "shimmer" du nom joueur (copié de StatsHub)
const statsNameCss = `
.dc-stats-name-wrapper {
  position: relative;
  display: inline-block;
  font-weight: 900;
}

/* couche de base, couleur thème — SANS GROS HALO LUMINEUX */
.dc-stats-name-base {
  color: var(--dc-accent, #f6c256);
  text-shadow: none !important;
}

/* couche animée : gradient qui défile à l'intérieur des lettres */
.dc-stats-name-shimmer {
  position: absolute;
  inset: 0;
  color: transparent;

  background-image: linear-gradient(
    90deg,
    transparent 0%,
    rgba(255,255,255,0.08) 40%,
    rgba(255,255,255,0.55) 50%,
    rgba(255,255,255,0.08) 60%,
    transparent 100%
  );

  background-size: 200% 100%;
  background-position: 0% 0%;
  -webkit-background-clip: text;
  background-clip: text;

  animation: dcStatsNameShimmer 2.4s linear infinite;
  pointer-events: none;
}

@keyframes dcStatsNameShimmer {
  0% { background-position: -80% 0%; }
  100% { background-position: 120% 0%; }
}
`;

function useInjectStatsNameCss() {
  React.useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById("dc-stats-name-css")) return;
    const style = document.createElement("style");
    style.id = "dc-stats-name-css";
    style.innerHTML = statsNameCss;
    document.head.appendChild(style);
  }, []);
}

type View = "menu" | "me" | "locals" | "friends" | "dartsets" | "avatarGallery";

// ✅ TYPE UNIQUE (évite les collisions / erreurs TS et les patchs qui partent sur un mauvais type)
export type PrivateInfo = {
  matchConnectAccounts?: ExternalAccount[];
  nickname?: string;
  lastName?: string;
  firstName?: string;
  birthDate?: string;
  country?: string;
  city?: string;
  email?: string;
  phone?: string;
  password?: string;

  // lien compte online (UID Supabase)
  onlineUserId?: string;
  onlineEmail?: string;

  // legacy: lien compte online (hash d’email)
  onlineKey?: string;

  // prefs app
  appLang?: Lang;
  appTheme?: ThemeId;
  favX01?: number;
  favDoubleOut?: boolean;
  ttsVoice?: string;
  sfxVolume?: number;
};

/* ===== Helper stats profil : même source centrale que Home / Stats X01 / Historique ===== */
type BabyFootMiniStats = {
  ratio: number | null;
  matches: number;
  wins: number;
  winRate: number;
  avgGF: number;
  avgGA: number;
  currentWinStreak: number;
  bestWinStreak: number;
  cleanSheets: number;
  rating: number;
};

type FitMiniStats = {
  score: number;
  sessions: number;
  weekSessions: number;
  volumeKg: number;
  weekVolumeKg: number;
  sets: number;
  records: number;
  bestOneRm: number;
  totalDurationMs: number;
};

type ProfileMiniStats = {
  /** Lifetime X01 AVG3D across all matches. */
  avg3: number;
  /** Current X01 AVG3D across the latest 10 matches. */
  currentAvg3: number;
  /** Number of matches used by currentAvg3 (max 10). */
  currentMatches: number;
  bestVisit: number;
  bestCheckout: number;
  wins: number;
  games: number;
  winRate: number;
  darts: number;
  babyfoot?: BabyFootMiniStats;
  fit?: FitMiniStats;
};

const EMPTY_PROFILE_MINI_STATS: ProfileMiniStats = {
  avg3: 0,
  currentAvg3: 0,
  currentMatches: 0,
  bestVisit: 0,
  bestCheckout: 0,
  wins: 0,
  games: 0,
  winRate: 0,
  darts: 0,
};

const profileMiniStatsCache = new Map<string, ProfileMiniStats>();
// Dernière valeur réellement exploitable vue pour un profil pendant la session.
// Elle ne sert pas de source de vérité : elle empêche seulement un refresh/cache
// transitoirement vide de faire clignoter la fiche à 0 avant le rebuild profond.
const stableProfileMiniStatsCache = new Map<string, ProfileMiniStats>();
const PROFILE_MINI_STATS_SESSION_KEY = "dc_profile_mini_stats_session_v18";
const PROFILE_MINI_STATS_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function readSessionStableProfileMiniStats(cacheKey: string): ProfileMiniStats | null {
  try {
    if (!cacheKey || typeof sessionStorage === "undefined") return null;
    const raw = sessionStorage.getItem(PROFILE_MINI_STATS_SESSION_KEY);
    if (!raw) return null;
    const all = JSON.parse(raw);
    const row = all?.[cacheKey];
    const at = Number(row?.at || 0) || 0;
    if (!row?.stats || !at || Date.now() - at > PROFILE_MINI_STATS_SESSION_TTL_MS) return null;
    const normalized = normalizeProfileMiniStats(row.stats);
    if (!profileMiniStatsHasData(normalized)) return null;
    stableProfileMiniStatsCache.set(cacheKey, normalized);
    return normalized;
  } catch {
    return null;
  }
}

function writeSessionStableProfileMiniStats(cacheKey: string, stats: ProfileMiniStats) {
  try {
    if (!cacheKey || typeof sessionStorage === "undefined" || !profileMiniStatsHasData(stats)) return;
    const raw = sessionStorage.getItem(PROFILE_MINI_STATS_SESSION_KEY);
    const all = raw ? JSON.parse(raw) : {};
    all[cacheKey] = { at: Date.now(), stats };
    const entries = Object.entries<any>(all)
      .sort((a, b) => Number(b?.[1]?.at || 0) - Number(a?.[1]?.at || 0))
      .slice(0, 48);
    sessionStorage.setItem(PROFILE_MINI_STATS_SESSION_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {}
}

function profileMiniStatsHasData(stats: ProfileMiniStats | null | undefined): boolean {
  if (!stats) return false;
  if (stats.fit && (stats.fit.sessions > 0 || stats.fit.score > 0 || stats.fit.volumeKg > 0)) return true;
  if (stats.babyfoot && (stats.babyfoot.matches > 0 || stats.babyfoot.rating > 0)) return true;
  return [stats.games, stats.darts, stats.avg3, stats.bestVisit, stats.bestCheckout, stats.wins]
    .some((value) => Number(value || 0) > 0);
}

function rememberStableProfileMiniStats(cacheKey: string, stats: ProfileMiniStats): ProfileMiniStats {
  if (cacheKey && profileMiniStatsHasData(stats)) {
    stableProfileMiniStatsCache.set(cacheKey, stats);
    writeSessionStableProfileMiniStats(cacheKey, stats);
  }
  return stats;
}

function normalizeProfileMiniStats(basic: any): ProfileMiniStats {
  const games = Number(basic?.games ?? 0) || 0;
  const wins = Number(basic?.wins ?? 0) || 0;
  const rawWinRate = Number(basic?.winRate ?? NaN);
  const winRate = Number.isFinite(rawWinRate)
    ? Math.max(0, Math.min(100, rawWinRate))
    : games > 0
      ? Math.max(0, Math.min(100, (wins / games) * 100))
      : 0;

  const rawBaby = basic?.babyfoot;
  const babyRatioRaw = rawBaby?.ratio;
  const babyRatio = babyRatioRaw === Infinity
    ? Infinity
    : Number.isFinite(Number(babyRatioRaw))
      ? Number(babyRatioRaw)
      : null;
  const babyMatches = Math.max(0, Number(rawBaby?.matches ?? 0) || 0);
  const babyWins = Math.max(0, Number(rawBaby?.wins ?? 0) || 0);
  const babyWinRateRaw = Number(rawBaby?.winRate ?? NaN);
  const babyWinRate = Number.isFinite(babyWinRateRaw)
    ? Math.max(0, Math.min(1, babyWinRateRaw > 1 ? babyWinRateRaw / 100 : babyWinRateRaw))
    : babyMatches > 0
      ? babyWins / babyMatches
      : 0;

  const babyfoot: BabyFootMiniStats | undefined = rawBaby
    ? {
        ratio: babyRatio,
        matches: babyMatches,
        wins: babyWins,
        winRate: babyWinRate,
        avgGF: Number(rawBaby?.avgGF ?? 0) || 0,
        avgGA: Number(rawBaby?.avgGA ?? 0) || 0,
        currentWinStreak: Math.max(0, Number(rawBaby?.currentWinStreak ?? 0) || 0),
        bestWinStreak: Math.max(0, Number(rawBaby?.bestWinStreak ?? 0) || 0),
        cleanSheets: Math.max(0, Number(rawBaby?.cleanSheets ?? 0) || 0),
        rating: Number(rawBaby?.rating ?? 0) || 0,
      }
    : undefined;

  const rawFit = basic?.fit;
  const fit: FitMiniStats | undefined = rawFit ? {
    score: Number(rawFit?.score ?? 0) || 0,
    sessions: Math.max(0, Number(rawFit?.sessions ?? 0) || 0),
    weekSessions: Math.max(0, Number(rawFit?.weekSessions ?? 0) || 0),
    volumeKg: Math.max(0, Number(rawFit?.volumeKg ?? 0) || 0),
    weekVolumeKg: Math.max(0, Number(rawFit?.weekVolumeKg ?? 0) || 0),
    sets: Math.max(0, Number(rawFit?.sets ?? 0) || 0),
    records: Math.max(0, Number(rawFit?.records ?? 0) || 0),
    bestOneRm: Math.max(0, Number(rawFit?.bestOneRm ?? 0) || 0),
    totalDurationMs: Math.max(0, Number(rawFit?.totalDurationMs ?? 0) || 0),
  } : undefined;

  return {
    avg3: Number(basic?.avg3 ?? basic?.globalAvg3D ?? basic?.lifetimeAvg3D ?? 0) || 0,
    currentAvg3: Number(
      basic?.currentAvg3 ??
      basic?.currentAvg3D ??
      basic?.x01CurrentAvg3D ??
      basic?.last10Avg3D ??
      0
    ) || 0,
    currentMatches: Math.max(0, Number(basic?.currentMatches ?? 0) || 0),
    bestVisit: Number(basic?.bestVisit ?? 0) || 0,
    bestCheckout: Number(basic?.bestCheckout ?? 0) || 0,
    wins,
    games,
    winRate,
    darts: Number(basic?.darts ?? 0) || 0,
    babyfoot,
    fit,
  };
}
const LINKED_PROFILE_STATS_OVERRIDE_KEY = "dc_linked_profile_stats_overrides_v1";

function readLinkedProfileStatsOverride(playerId: string | undefined | null): ProfileMiniStats | null {
  try {
    const key = String(playerId || "").trim();
    if (!key || typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(LINKED_PROFILE_STATS_OVERRIDE_KEY);
    if (!raw) return null;
    const all = JSON.parse(raw);
    const row = all?.[key];
    const stats = row?.miniStats || row?.stats || row;
    const normalized = normalizeProfileMiniStats(stats);
    const quality = normalized.games + normalized.darts + normalized.avg3 + normalized.bestVisit + normalized.bestCheckout;
    return quality > 0 ? normalized : null;
  } catch {
    return null;
  }
}

function writeLinkedProfileStatsOverride(playerId: string | undefined | null, input: any) {
  try {
    const key = String(playerId || "").trim();
    if (!key || typeof localStorage === "undefined") return false;
    const miniStats = normalizeProfileMiniStats(input?.miniStats || input?.stats || input);
    const quality = miniStats.games + miniStats.darts + miniStats.avg3 + miniStats.bestVisit + miniStats.bestCheckout;
    if (quality <= 0) return false;
    const raw = localStorage.getItem(LINKED_PROFILE_STATS_OVERRIDE_KEY);
    const all = raw ? JSON.parse(raw) : {};
    const signature = JSON.stringify(miniStats);
    if (JSON.stringify(all?.[key]?.miniStats || {}) === signature) return false;
    all[key] = { miniStats, updatedAt: new Date().toISOString(), source: "profile_friend_link" };
    localStorage.setItem(LINKED_PROFILE_STATS_OVERRIDE_KEY, JSON.stringify(all));
    deleteProfileMiniStatsCache(key);
    try { window.dispatchEvent(new CustomEvent("dc-stats-index-updated", { detail: { reason: "profile-friend-link-stats" } })); } catch {}
    try { window.dispatchEvent(new CustomEvent("dc-linked-profile-stats-updated", { detail: { playerId: key, miniStats } })); } catch {}
    return true;
  } catch {
    return false;
  }
}

function buildProfileLinkStatsMeta(profile: any, miniStats: ProfileMiniStats) {
  return {
    source: "profiles-local-card",
    syncedAt: new Date().toISOString(),
    localProfileId: String(profile?.id || ""),
    localProfileName: String(profile?.name || profile?.displayName || "Profil local"),
    localProfileAvatarUrl: String(profile?.avatarUrl || profile?.avatar || profile?.avatarDataUrl || "") || null,
    miniStats,
    stats: miniStats,
  };
}

function isBabyFootSportKey(value: any): boolean {
  const key = String(value ?? "").toLowerCase();
  return key.includes("babyfoot") || key.includes("baby-foot") || key.includes("baby_foot");
}

function isFitSportKey(value: any): boolean {
  const key = String(value ?? "").toLowerCase();
  return key === "fit" || key.includes("fitperf") || key.includes("fit_perf") || key === "fitness";
}

function profileMiniStatsCacheKey(playerId: string | undefined | null, sportKey?: string | null): string {
  const sportPart = isPrecisionSport(sportKey) ? sportKey : isBabyFootSportKey(sportKey) ? "babyfoot" : isFitSportKey(sportKey) ? "fit" : "darts";
  return `${sportPart}:${String(playerId || "")}`;
}

function deleteProfileMiniStatsCache(playerId: string | undefined | null) {
  const raw = String(playerId || "").trim();
  if (!raw) return;
  profileMiniStatsCache.delete(raw);
  profileMiniStatsCache.delete(profileMiniStatsCacheKey(raw, "darts"));
  profileMiniStatsCache.delete(profileMiniStatsCacheKey(raw, "babyfoot"));
  profileMiniStatsCache.delete(profileMiniStatsCacheKey(raw, "fit"));
}

function getFitProfileMiniStats(playerId: string): ProfileMiniStats {
  const pid = String(playerId || "").trim();
  if (!pid) return EMPTY_PROFILE_MINI_STATS;
  try {
    const sessions = loadFitSessions();
    const scoped = fitSessionsForProfile(sessions, pid);
    const summary = buildFitProfileSummary(sessions, pid);
    return normalizeProfileMiniStats({
      avg3: summary.score,
      bestVisit: summary.sessions,
      bestCheckout: summary.records,
      wins: summary.weekSessions,
      games: summary.sessions,
      winRate: summary.score,
      darts: summary.sets,
      fit: summary,
    });
  } catch {
    return EMPTY_PROFILE_MINI_STATS;
  }
}

async function getBabyFootProfileMiniStats(playerId: string): Promise<ProfileMiniStats> {
  const pid = String(playerId || "").trim();
  if (!pid) return EMPTY_PROFILE_MINI_STATS;

  try {
    const rows = typeof (History as any).getAll === "function"
      ? await (History as any).getAll()
      : await (History as any).list?.();
    const storeProfiles = Array.isArray((window as any)?.__appStore?.store?.profiles)
      ? (window as any).__appStore.store.profiles
      : [];
    const matches = normalizeBabyFootMatches(Array.isArray(rows) ? rows : [], { mode: "all", period: "ARV" });
    const agg = computeBabyFootProfileAggregate(matches, storeProfiles, pid);
    const rating = babyFootRating(agg);
    return normalizeProfileMiniStats({
      avg3: babyFootLevelScoreFromAggregate(agg),
      bestVisit: agg.avgGoalsFor,
      bestCheckout: agg.avgGoalsAgainst,
      wins: agg.wins,
      games: agg.matches,
      winRate: agg.winRate * 100,
      darts: agg.cleanSheets,
      babyfoot: {
        ratio: agg.ratio,
        matches: agg.matches,
        wins: agg.wins,
        winRate: agg.winRate,
        avgGF: agg.avgGoalsFor,
        avgGA: agg.avgGoalsAgainst,
        currentWinStreak: agg.currentWinStreak,
        bestWinStreak: agg.bestWinStreak,
        cleanSheets: agg.cleanSheets,
        rating,
      },
    });
  } catch {
    return EMPTY_PROFILE_MINI_STATS;
  }
}

// ---------------------------------------------------------------------------
// PERF PROFILS : une seule hydratation X01 complète partagée par toutes les cartes.
// Avant : 9 profils pouvaient chacun déclencher jusqu'à 600 History.get() en parallèle.
// ---------------------------------------------------------------------------
let profilesX01RowsCache: any[] | null = null;
let profilesX01RowsCacheAt = 0;
let profilesX01RowsPending: Promise<any[]> | null = null;
const PROFILES_X01_ROWS_CACHE_MS = 8_000;

function invalidateProfilesHeavyStatsCache(): void {
  profilesX01RowsCache = null;
  profilesX01RowsCacheAt = 0;
}

try {
  if (typeof window !== "undefined") {
    window.addEventListener("dc-history-updated", invalidateProfilesHeavyStatsCache as EventListener);
    window.addEventListener("dc-stats-index-updated", invalidateProfilesHeavyStatsCache as EventListener);
  }
} catch {}

type ProfileDeepStatsJob = {
  key: string;
  run: () => Promise<ProfileMiniStats>;
  resolve: (value: ProfileMiniStats) => void;
  reject: (reason?: any) => void;
};
const profileDeepStatsQueue: ProfileDeepStatsJob[] = [];
const profileDeepStatsPending = new Map<string, Promise<ProfileMiniStats>>();
let profileDeepStatsRunning = false;

function pumpProfileDeepStatsQueue(): void {
  if (profileDeepStatsRunning) return;
  const job = profileDeepStatsQueue.shift();
  if (!job) return;
  profileDeepStatsRunning = true;
  scheduleRuntimeIdle(() => {
    void job.run()
      .then(job.resolve, job.reject)
      .finally(() => {
        profileDeepStatsPending.delete(job.key);
        profileDeepStatsRunning = false;
        pumpProfileDeepStatsQueue();
      });
  }, { timeoutMs: 5_000, fallbackDelayMs: 500 });
}

function queueProfileDeepStats(key: string, run: () => Promise<ProfileMiniStats>): Promise<ProfileMiniStats> {
  const existing = profileDeepStatsPending.get(key);
  if (existing) return existing;
  const promise = new Promise<ProfileMiniStats>((resolve, reject) => {
    profileDeepStatsQueue.push({ key, run, resolve, reject });
    pumpProfileDeepStatsQueue();
  });
  profileDeepStatsPending.set(key, promise);
  return promise;
}

async function loadProfilesX01FullRows(): Promise<any[]> {
  const now = Date.now();
  if (profilesX01RowsCache && now - profilesX01RowsCacheAt < PROFILES_X01_ROWS_CACHE_MS) return profilesX01RowsCache;
  if (profilesX01RowsPending) return profilesX01RowsPending;

  profilesX01RowsPending = (async () => {
    const lightRows = ((await (History as any).listFinished?.()) ?? (await (History as any).list?.()) ?? []) as any[];
    const ids = Array.from(new Set((Array.isArray(lightRows) ? lightRows : [])
      .map((r: any) => String(r?.matchId ?? r?.id ?? "").trim())
      .filter(Boolean))) as string[];
    const limited = ids.slice(0, 600);
    const rows: any[] = [];
    const yieldIfNeeded = createCooperativeYielder(8);
    let cursor = 0;
    const workers = Array.from({ length: Math.min(4, Math.max(1, limited.length)) }, async () => {
      while (cursor < limited.length) {
        const index = cursor++;
        const id = limited[index];
        const full = await (History as any).get(id).catch(() => null);
        if (full) rows[index] = full;
        await yieldIfNeeded();
      }
    });
    await Promise.all(workers);
    const compact = rows.filter(Boolean);
    profilesX01RowsCache = compact;
    profilesX01RowsCacheAt = Date.now();
    return compact;
  })().finally(() => {
    profilesX01RowsPending = null;
  });

  return profilesX01RowsPending;
}

async function getStatsHubAlignedProfileMiniStats(
  playerId: string,
  playerName?: string | null,
  sportKey?: string | null
): Promise<ProfileMiniStats> {
  if (isPrecisionSport(sportKey)) return EMPTY_PROFILE_MINI_STATS;
  if (isFitSportKey(sportKey)) return getFitProfileMiniStats(playerId);
  const override = readLinkedProfileStatsOverride(playerId);
  if (override && !isBabyFootSportKey(sportKey)) return override;
  if (isBabyFootSportKey(sportKey)) return getBabyFootProfileMiniStats(playerId);

  // V130 — Darts/X01 profile cards consume only the canonical lightweight projection.
  // No loadNormalizedHistory(), no History.get(), no per-card background scan.
  const pname = String(playerName || "Joueur");
  const c = computeCanonicalX01ProfileStats(playerId, pname);
  const canonicalLevel = {
    lifetimeAvg3D: c.lifetime501DOAvg3D,
    currentAvg3D: c.current501DOAvg3D,
    lifetimeMatches: c.reference501DOMatches,
    currentMatches: c.current501DOMatches,
    currentLimit: 10,
  };
  persistCanonicalX01501DOLevel({ id: playerId, name: pname }, canonicalLevel);
  return normalizeProfileMiniStats({
    avg3: c.lifetime501DOAvg3D,
    currentAvg3: c.current501DOAvg3D,
    currentMatches: c.current501DOMatches,
    bestVisit: c.bestVisit501DO,
    bestCheckout: c.bestCheckout501DO,
    wins: c.wins501DO,
    games: c.reference501DOMatches,
    winRate: c.reference501DOMatches > 0 ? (c.wins501DO / c.reference501DOMatches) * 100 : 0,
    darts: c.darts501DO,
  });
}

function readProfileMiniStatsSync(playerId: string | undefined | null, sportKey?: string | null): ProfileMiniStats {
  if (!playerId || isPrecisionSport(sportKey)) return EMPTY_PROFILE_MINI_STATS;
  const key = String(playerId);
  const cacheKey = profileMiniStatsCacheKey(key, sportKey);
  if (!isBabyFootSportKey(sportKey) && !isFitSportKey(sportKey)) {
    try {
      const c = computeCanonicalX01ProfileStats(key, null);
      if (c.reference501DOMatches > 0) {
        return normalizeProfileMiniStats({
          avg3: c.lifetime501DOAvg3D, currentAvg3: c.current501DOAvg3D, currentMatches: c.current501DOMatches,
          bestVisit: c.bestVisit501DO, bestCheckout: c.bestCheckout501DO, wins: c.wins501DO, games: c.reference501DOMatches,
          winRate: (c.wins501DO / c.reference501DOMatches) * 100, darts: c.darts501DO,
        });
      }
    } catch {}
  }
  const cached = profileMiniStatsCache.get(cacheKey);
  if (cached) return cached;
  const stable = stableProfileMiniStatsCache.get(cacheKey) || readSessionStableProfileMiniStats(cacheKey) || undefined;

  if (isFitSportKey(sportKey)) {
    const fitStats = getFitProfileMiniStats(key);
    profileMiniStatsCache.set(cacheKey, fitStats);
    return fitStats;
  }

  if (isBabyFootSportKey(sportKey)) return EMPTY_PROFILE_MINI_STATS;

  let canonicalId = "";
  try { canonicalId = getCanonicalAccountProfileId((window as any)?.__appStore?.store); } catch {}
  const linkedOverride = canonicalId && canonicalId === key ? null : readLinkedProfileStatsOverride(key);
  if (linkedOverride) {
    profileMiniStatsCache.set(cacheKey, linkedOverride);
    return linkedOverride;
  }

  try {
    const syncStats = normalizeProfileMiniStats(getBasicProfileStats(key));
    if (profileMiniStatsHasData(syncStats)) {
      profileMiniStatsCache.set(cacheKey, syncStats);
      return rememberStableProfileMiniStats(cacheKey, syncStats);
    }
    // Le bridge sync peut être vide pendant quelques centaines de ms après un
    // invalidate/rebuild. Ne jamais remplacer une valeur déjà confirmée par ce 0 transitoire.
    return stable || syncStats;
  } catch {
    return stable || EMPTY_PROFILE_MINI_STATS;
  }
}

function useBasicStats(
  playerId: string | undefined | null,
  enabled: boolean = true,
  playerName?: string | null,
  sportKey?: string | null,
  deepPriority: "idle" | "immediate" = "idle",
) {
  const key = playerId ? String(playerId) : "";
  const cacheKey = profileMiniStatsCacheKey(key, sportKey);
  const [stats, setStats] = React.useState<ProfileMiniStats>(() =>
    enabled && key
      ? readProfileMiniStatsSync(key, sportKey)
      : (stableProfileMiniStatsCache.get(cacheKey) || readSessionStableProfileMiniStats(cacheKey) || EMPTY_PROFILE_MINI_STATS)
  );
  const renderedKeyRef = React.useRef(cacheKey);

  React.useEffect(() => {
    if (isPrecisionSport(sportKey)) { setStats(EMPTY_PROFILE_MINI_STATS); return; }
    // Si on change réellement de joueur/sport, on repart de SA dernière valeur connue.
    if (renderedKeyRef.current !== cacheKey) {
      renderedKeyRef.current = cacheKey;
      const initial = key ? readProfileMiniStatsSync(key, sportKey) : EMPTY_PROFILE_MINI_STATS;
      setStats(initial);
    }

    if (!key) {
      setStats(EMPTY_PROFILE_MINI_STATS);
      return;
    }
    // `enabled` est volontairement ignoré pour l'affichage courant : il sert
    // seulement à suspendre les recalculs lourds. Un changement de vue/defer ne
    // doit plus faire tomber la carte à zéro.
    if (!enabled) return;

    let cancelled = false;
    let cancelDeepStats: (() => void) | null = null;

    const commit = (next: ProfileMiniStats) => {
      if (cancelled) return;
      setStats((previous) => {
        if (profileMiniStatsHasData(next)) {
          rememberStableProfileMiniStats(cacheKey, next);
          return next;
        }
        const stable = stableProfileMiniStatsCache.get(cacheKey);
        if (profileMiniStatsHasData(previous)) return previous;
        if (stable) return stable;
        return next;
      });
    };

    const refresh = () => {
      const syncStats = readProfileMiniStatsSync(key, sportKey);
      commit(syncStats);

      cancelDeepStats?.();
      const runDeepStats = () => {
        void queueProfileDeepStats(`${cacheKey}:${String(playerName || "")}`, () =>
          getStatsHubAlignedProfileMiniStats(key, playerName, sportKey)
        )
          .then((asyncStats) => {
            if (profileMiniStatsHasData(asyncStats)) {
              profileMiniStatsCache.set(cacheKey, asyncStats);
              rememberStableProfileMiniStats(cacheKey, asyncStats);
            }
            commit(asyncStats);
          })
          .catch((err) => console.warn("[Profiles] stats profil centralisées indisponibles", err));
      };

      // MON PROFIL ne doit plus peindre 0 puis se corriger plusieurs secondes après.
      // Seule la fiche active lance l'agrégation History/StatsHub immédiatement ;
      // les grilles de profils locaux restent différées pour préserver la fluidité.
      if (deepPriority === "immediate") {
        runDeepStats();
      } else {
        cancelDeepStats = scheduleRuntimeIdle(runDeepStats, { timeoutMs: 5_000, fallbackDelayMs: 650 });
      }
    };

    refresh();

    // Plusieurs événements peuvent être émis pour une même sauvegarde ou
    // restauration. Un seul recalcul par rafale et par carte suffit.
    let refreshTimer: number | null = null;
    const onStatsUpdated = () => {
      deleteProfileMiniStatsCache(key);
      cancelDeepStats?.();
      if (refreshTimer != null) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        refreshTimer = null;
        if (!cancelled) refresh();
      }, 220);
    };
    window.addEventListener("dc-stats-index-updated", onStatsUpdated as EventListener);
    window.addEventListener("dc-history-updated", onStatsUpdated as EventListener);
    window.addEventListener("dc:fit-session-saved", onStatsUpdated as EventListener);
    window.addEventListener("storage", onStatsUpdated as EventListener);

    return () => {
      cancelled = true;
      if (refreshTimer != null) window.clearTimeout(refreshTimer);
      cancelDeepStats?.();
      window.removeEventListener("dc-stats-index-updated", onStatsUpdated as EventListener);
      window.removeEventListener("dc-history-updated", onStatsUpdated as EventListener);
      window.removeEventListener("dc:fit-session-saved", onStatsUpdated as EventListener);
      window.removeEventListener("storage", onStatsUpdated as EventListener);
    };
  }, [key, cacheKey, enabled, playerName, sportKey, deepPriority]);

  return isPrecisionSport(sportKey) ? EMPTY_PROFILE_MINI_STATS : stats;
}

function useDeferredSectionReady(active: boolean, delay = 420) {
  const [ready, setReady] = React.useState(active);

  React.useEffect(() => {
    if (!active) {
      setReady(false);
      return;
    }

    let cancelled = false;
    let timeoutId: number | null = null;
    const rafId = typeof window !== "undefined" && typeof window.requestAnimationFrame === "function"
      ? window.requestAnimationFrame(() => {
          timeoutId = window.setTimeout(() => {
            if (!cancelled) setReady(true);
          }, delay);
        })
      : null;

    return () => {
      cancelled = true;
      if (rafId != null && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
        window.cancelAnimationFrame(rafId);
      }
      if (timeoutId != null && typeof window !== "undefined") {
        window.clearTimeout(timeoutId);
      }
    };
  }, [active, delay]);

  return ready;
}

function HeavySectionPlaceholder({ minHeight = 180 }: { minHeight?: number }) {
  const { theme } = useTheme();
  return (
    <div
      style={{
        minHeight,
        borderRadius: 12,
        border: `1px solid ${theme.borderSoft}`,
        background: `linear-gradient(180deg, ${theme.bgSoft || theme.bg} 0%, ${theme.bg} 100%)`,
        opacity: 0.9,
      }}
    />
  );
}


/* ----------------- Types Friends ----------------- */

type FriendLike = {
  id: string;
  userId?: string;
  name?: string;
  displayName?: string;
  nickname?: string;
  avatarUrl?: string | null;
  avatarDataUrl?: string | null;
  status?: "online" | "away" | "offline" | string;
  stats?: {
    avg3?: number;
    bestVisit?: number;
    bestCheckout?: number;
    winRate?: number;
    wins?: number;
    games?: number;
    legs?: number;
  };
};


// ============================================
// ✅ PROFILES CACHE (anti wipe store)
// - sauve la liste de profils en localStorage
// - réhydrate si un "loadStore" écrase profiles=[]
// ============================================
const profilesCacheKey = () => `mss_profiles_display_v2:${encodeURIComponent(getStorageUser() || "guest")}`;

function readProfilesCache(): Profile[] {
  try {
    const raw = localStorage.getItem(profilesCacheKey());
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? filterDeletedProfiles(arr as Profile[], readProfileDeletions(getStorageUser())) : [];
  } catch {
    return [];
  }
}

type LightweightCachedProfile = Partial<Profile> & { id: string; name?: string };

let __profilesCacheWriteTimer: number | null = null;

function toLightweightCachedProfiles(profiles: Profile[]): LightweightCachedProfile[] {
  return (Array.isArray(profiles) ? profiles : []).map((p: any) => ({
    id: String(p?.id || ""),
    name: typeof p?.name === "string" ? p.name : "",
    avatarUpdatedAt: Number(p?.avatarUpdatedAt || 0) || undefined,
    avatarUrl: typeof p?.avatarUrl === "string" && !String(p.avatarUrl).startsWith("data:image/") && !String(p.avatarUrl).startsWith("blob:") ? p.avatarUrl : undefined,
    avatarPath: typeof p?.avatarPath === "string" && !String(p.avatarPath).startsWith("blob:") ? p.avatarPath : undefined,
    country: typeof p?.country === "string" ? p.country : undefined,
    lastPlayedAt: Number(p?.lastPlayedAt || 0) || undefined,
    createdAt: Number(p?.createdAt || 0) || undefined,
    updatedAt: Number(p?.updatedAt || 0) || undefined,
    isBot: !!p?.isBot,
    isLocal: p?.isLocal !== false,
  })).filter((p) => p.id);
}

function writeProfilesCache(profiles: Profile[]) {
  try {
    const lightweight = toLightweightCachedProfiles(profiles || []);
    const cacheKey = profilesCacheKey();
    if (__profilesCacheWriteTimer != null && typeof window !== "undefined") {
      window.clearTimeout(__profilesCacheWriteTimer);
    }
    if (typeof window === "undefined") return;
    __profilesCacheWriteTimer = window.setTimeout(() => {
      try {
        localStorage.setItem(cacheKey, JSON.stringify(lightweight));
      } catch {
        // ignore
      }
      __profilesCacheWriteTimer = null;
    }, 180);
  } catch {
    // ignore
  }
}


// ============================================
// ✅ AVATAR CACHE (anti overwrite store)
// - sauve avatarDataUrl / avatarUrl / avatarPath / avatarUpdatedAt
// - réhydrate si le store revient avec avatar vide
// ============================================
type AvatarCacheEntry = {
  avatarDataUrl?: string | null;
  avatarThumbDataUrl?: string | null;
  avatarFullDataUrl?: string | null;
  avatarCastDataUrl?: string | null;
  avatarUrl?: string | null;
  avatarPath?: string | null;
  avatarUpdatedAt?: number | null;
};

function writeAvatarCache(
  profileId: string,
  patch: AvatarCacheEntry
) {
  try {
    const current = getAvatarCacheLib(profileId) || {};
    const next = { ...current, ...patch } as any;
    const durableUrl = typeof next.avatarUrl === "string" && !next.avatarUrl.startsWith("blob:")
      ? next.avatarUrl
      : null;
    setAvatarCacheLib({
      profileId,
      avatarDataUrl: next.avatarDataUrl ?? null,
      avatarThumbDataUrl: next.avatarThumbDataUrl ?? next.avatarDataUrl ?? null,
      avatarFullDataUrl: next.avatarFullDataUrl ?? next.avatarDataUrl ?? null,
      avatarCastDataUrl: next.avatarCastDataUrl ?? next.avatarFullDataUrl ?? next.avatarDataUrl ?? null,
      avatarUrl: durableUrl,
      avatarUpdatedAt: Number(next.avatarUpdatedAt || Date.now()),
    });
  } catch {
    // ignore
  }
}

function getAvatarCache(profileId: string | null | undefined): AvatarCacheEntry | null {
  if (!profileId) return null;
  const shared = getAvatarCacheLib(profileId);
  if (!shared) return null;
  return {
    ...(shared || {}),
  };
}

// ============================================
// ✅ MERGE SAFE PROFILES (anti overwrite + anti "wipe")
// - protège avatarUrl/avatarDataUrl/avatarPath/avatarUpdatedAt
// - empêche qu’un store "partiel" (ex: []) wipe les profils
// - MAIS permet la suppression quand allowRemoval=true
// ============================================
function mergeProfilesSafe(
  prev: Profile[],
  next: Profile[],
  opts?: { allowRemoval?: boolean }
): Profile[] {
  const allowRemoval = !!opts?.allowRemoval;

  const prevById = new Map(prev.map((p) => [p.id, p] as const));
  const nextById = new Map(next.map((p) => [p.id, p] as const));

  // 1) On part de NEXT (ordre conservé)
  const merged: Profile[] = next.map((p) => {
    const old = prevById.get(p.id);
    if (!old) return p;

    // Un bridge / rehydrate peut arriver avec quelques secondes de retard.
    // Pour l'avatar, le timestamp est la seule autorité : une révision plus
    // ancienne (ou sans timestamp alors qu'une révision existe déjà) ne doit
    // JAMAIS réinjecter l'ancienne photo sur MON PROFIL.
    const oldAvatarRevision = Number((old as any)?.avatarUpdatedAt || 0) || 0;
    const nextAvatarRevision = Number((p as any)?.avatarUpdatedAt || 0) || 0;
    const incomingAvatarIsStale = oldAvatarRevision > 0 && nextAvatarRevision < oldAvatarRevision;
    const pickAvatarField = (key: string) => {
      if (incomingAvatarIsStale) return (old as any)?.[key];
      return Object.prototype.hasOwnProperty.call((p as any), key)
        ? (p as any)[key]
        : (old as any)?.[key];
    };

    return {
      ...old,
      ...p,
      avatarUrl: pickAvatarField("avatarUrl"),
      avatarDataUrl: pickAvatarField("avatarDataUrl"),
      avatarPath: pickAvatarField("avatarPath"),
      avatarUpdatedAt: incomingAvatarIsStale
        ? oldAvatarRevision
        : pickAvatarField("avatarUpdatedAt"),
    };
  });

  // 2) Anti-wipe : si NEXT oublie des profils (réhydratation partielle)
  //    on les conserve depuis PREV (sauf si suppression volontaire)
  if (!allowRemoval) {
    for (const p of prev) {
      if (!nextById.has(p.id)) {
        merged.push(p);
      }
    }
  }

  // 3) Petit garde-fou : si next est vide mais prev non vide, on garde prev
  //    (ça évite le cas "flash puis disparition" à cause d’un reset)
  if (!allowRemoval && next.length === 0 && prev.length > 0) {
    return prev;
  }

  // 4) ✅ Anti-doublons (hémorragie) :
  // Certains flows (rehydrate/ensure mirror) peuvent pousser plusieurs fois
  // le même profil dans le store. On déduplique par id (et online:*).
  const seen = new Map<string, number>();
  const out: Profile[] = [];
  for (const p of merged) {
    const key = p?.id?.startsWith("online:") ? `online:${p.id.slice(7)}` : p.id;
    if (!key) continue;
    const idx = seen.get(key);
    if (idx === undefined) {
      seen.set(key, out.length);
      out.push(p);
    } else {
      // last-wins (on garde les infos les plus fraîches)
      out[idx] = p;
    }

  }

  return out;
}

// ============================================
// ✅ Helper : construit un src d'avatar fiable
// priorité : preview > avatarDataUrl > avatarUrl
// + cache-bust si URL http(s) et avatarUpdatedAt connu
// ============================================
function buildAvatarSrc(opts: {
  preview?: string | null;
  avatarUrl?: string | null;
  avatarDataUrl?: string | null;
  avatarFullDataUrl?: string | null;
  avatarUpdatedAt?: number | null;
}) {
  const cacheBust =
    typeof opts.avatarUpdatedAt === "number" ? opts.avatarUpdatedAt : 0;

  const safePreview =
    typeof opts.preview === "string" && opts.preview.startsWith("data:image/")
      ? sanitizeAvatarDataUrl(opts.preview)
      : opts.preview && opts.preview.trim();
  const safeFullDataUrl = sanitizeAvatarDataUrl(opts.avatarFullDataUrl ?? null, 280_000);
  const safeDataUrl = sanitizeAvatarDataUrl(opts.avatarDataUrl);

  const safeUrlRaw = opts.avatarUrl && String(opts.avatarUrl).trim();
  const safeUrl = safeUrlRaw && !safeUrlRaw.startsWith("blob:") ? safeUrlRaw : "";

  // Après restauration NAS, l'URL/asset NAS doit gagner contre une ancienne dataUrl
  // encore présente dans le cache local du navigateur. Sinon deux appareils peuvent
  // afficher deux images différentes pour le même profil.
  const baseSrc =
    safePreview ||
    safeFullDataUrl ||
    safeDataUrl ||
    safeUrl ||
    "";

  if (!baseSrc) return "";

  // ✅ si URL http(s) => on ajoute ?v=... (seulement si on a avatarUpdatedAt)
  if (/^https?:\/\//.test(baseSrc) && cacheBust) {
    return baseSrc + (baseSrc.includes("?") ? "&" : "?") + "v=" + cacheBust;
  }
  
// ============================================
// ✅ MIRROR DETECTOR (anti profils "online" dans Profils locaux)
// - filtre online:*
// - filtre objets marqués online
// - filtre profils qui portent un uid supabase/user_id/etc.
// ============================================
return baseSrc;
}


function isMirrorProfile(p: any): boolean {
  if (!p) return true;
  // Le seul marqueur fiable d'un ancien miroir est son identifiant online:.
  // source/origin/isOnlineMirror ont parfois été copiés sur de vrais profils
  // locaux et les masquaient tous après une restauration Android.
  return String(p.id ?? "").startsWith("online:");
}


// ============================================
// ✅ isOnlineMirrorProfile (SAFE LOCAL)
// - évite les crash "ReferenceError: isOnlineMirrorProfile is not defined"
// - règle les doublons : ne considère PAS un profil local comme online
//   sauf s'il est explicitement marqué, ou si son id commence par "online:"
// ============================================
function isOnlineMirrorProfile(p: any): boolean {
  return String(p?.id || "").startsWith("online:");
}

/* ================================
   Page — Profils (router interne)
================================ */

// --------------------------------------------
// Cloud helpers (Profiles page)
// - Persist local profile avatars to Supabase Storage when signed-in
// - Push store snapshot so deletions/avatars survive "Clear site data"
// --------------------------------------------

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return await res.blob();
}

async function uploadLocalProfileAvatarToSupabase(
  uid: string,
  pid: string,
  dataUrl: string
): Promise<string> {
  return "";
}

async function flushCloud(reason: string, seedOverride?: any) {
  const fn = (window as any).__flushCloudNow;
  if (typeof fn === "function") {
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    try {
      profilesDiagLog("profiles-flushCloud-start", { reason, hasSeedOverride: !!seedOverride });
      await fn(reason, seedOverride);
      const dt = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
      profilesDiagLog("profiles-flushCloud-done", { reason, durationMs: Math.round(dt * 10) / 10 });
    } catch (e) {
      const dt = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
      profilesDiagLog("profiles-flushCloud-error", { reason, durationMs: Math.round(dt * 10) / 10, error: String((e as any)?.message || e) });
      console.warn("[cloud] flush failed", reason, e);
    }
  }
}

export default function Profiles({
  store,
  update,
  setProfiles,
  autoCreate = false,
  go,
  params,
}: {
  store: Store;
  update: (mut: (s: Store) => Store) => void;
  setProfiles: (fn: (p: Profile[]) => Profile[]) => void;
  autoCreate?: boolean;
  go?: (tab: any, params?: any) => void;
  params?: any;
}) {

  const [toast, setToast] = React.useState<null | { type: "success" | "error"; message: string }>(null);
  const backgroundRestoreState = useBackgroundRestoreState();
  const restoreBusy = backgroundRestoreState.status === "running";

  // 🔥 injection du CSS shimmer une seule fois
  useInjectStatsNameCss();

  const {
    profiles = [],
    activeProfileId = null,
    selfStatus = "online",
  } = store;

  // La vue est résolue avant les loaders lourds : cela permet d'éviter de
  // démarrer projections NAS/historiques quand l'utilisateur ouvre simplement
  // le menu ou la liste locale.
  const [view, setView] = React.useState<View>(
    params?.view === "me"
      ? "me"
      : params?.view === "locals"
      ? "locals"
      : params?.view === "friends"
      ? "friends"
      : params?.view === "dartsets"
      ? "dartsets"
      : params?.view === "avatarGallery"
      ? "avatarGallery"
      : "menu"
  );

  const [mePanel, setMePanel] = React.useState<{ kind: "identities" | "matchConnect"; scope: string } | null>(null);
  const [localsSectionLandscape, setLocalsSectionLandscape] = React.useState<LocalProfilesSection>(
    params?.view === "locals" ? "list" : "list"
  );
  const [localFiltersHost, setLocalFiltersHost] = React.useState<HTMLDivElement | null>(null);
  const avatarGalleryEntryRef = React.useRef<View>("menu");
  const avatarGallerySectionRef = React.useRef<"cards" | "avatars">("cards");

  React.useEffect(() => {
    if (view === "locals") {
      setLocalsSectionLandscape((current) => current || "list");
    }
  }, [view]);

  const stableProfilesBase = useStableProfiles(profiles as any);
  const [linkedProfileProjection, setLinkedProfileProjection] = React.useState<any>(() => ({ profiles: [], history: [], byLocalProfileId: {}, snapshots: [] }));

  React.useEffect(() => {
    // La projection liée peut faire réseau + projection + matérialisation History.
    // Elle n'a aucune raison de concurrencer l'ouverture de MON PROFIL / PROFILS LOCAUX.
    if (view !== "friends") return;

    let mounted = true;
    const cancelIdle = scheduleRuntimeIdle(() => {
      void (async () => {
        try {
          const projection = await loadLinkedProfileProjection(stableProfilesBase as any[]);
          if (!mounted) return;
          setLinkedProfileProjection(projection);
        } catch {
          if (!mounted) return;
          setLinkedProfileProjection({ profiles: [], history: [], normalizedHint: [], byLocalProfileId: {}, snapshots: [] });
        }
      })();
    }, { timeoutMs: 6_000, fallbackDelayMs: 900 });
    return () => { mounted = false; cancelIdle(); };
  }, [view, stableProfilesBase.length]);

  const stableProfiles = React.useMemo(
    () => view === "friends"
      ? mergeLinkedProfiles(stableProfilesBase as any[], linkedProfileProjection?.profiles || []) as any[]
      : stableProfilesBase as any[],
    [view, stableProfilesBase, linkedProfileProjection?.profiles]
  );

  // Migration anti-blob : d'anciennes previews URL.createObjectURL ont pu être
  // persistées comme avatarUrl. Une URL blob n'est valable que dans le document
  // qui l'a créée ; après navigation/reload elle génère ERR_FILE_NOT_FOUND en boucle.
  // On la retire du profil canonique sans toucher à avatarDataUrl / aux médias IDB.
  React.useEffect(() => {
    const hasTransientAvatar = (profiles as any[]).some((profile: any) =>
      String(profile?.avatarUrl || "").startsWith("blob:") ||
      String(profile?.avatarPath || "").startsWith("blob:")
    );
    if (!hasTransientAvatar) return;
    update((state: any) => ({
      ...(state || {}),
      profiles: (Array.isArray(state?.profiles) ? state.profiles : []).map((profile: any) => ({
        ...(profile || {}),
        ...(String(profile?.avatarUrl || "").startsWith("blob:") ? { avatarUrl: undefined } : {}),
        ...(String(profile?.avatarPath || "").startsWith("blob:") ? { avatarPath: undefined } : {}),
      })),
    }));
  }, [profiles, update]);

  const persistTimerRef = React.useRef<number | null>(null);
  const pendingPersistRef = React.useRef<{ reason: string; snapshot: any; cloud: boolean } | null>(null);
  const persistInFlightRef = React.useRef(false);

  const scheduleProfilesPersist = React.useCallback((reason: string, snapshot: any, options?: { cloud?: boolean; delayMs?: number }) => {
    if (!snapshot) return;
    pendingPersistRef.current = {
      reason,
      snapshot,
      cloud: options?.cloud !== false,
    };
    const delayMs = Number(options?.delayMs ?? 1400);
    profilesDiagLog("profiles-persist-scheduled", { reason, cloud: options?.cloud !== false, delayMs, mode: "dirty-only" });
    if (persistTimerRef.current != null && typeof window !== "undefined") {
      window.clearTimeout(persistTimerRef.current);
    }
    if (typeof window === "undefined") return;
    persistTimerRef.current = window.setTimeout(async () => {
      if (persistInFlightRef.current) return;
      const job = pendingPersistRef.current;
      pendingPersistRef.current = null;
      if (!job?.snapshot) return;
      persistInFlightRef.current = true;
      const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
      try {
        await markNasDirtySafe(job.reason || "profiles_change");
      } catch (e) {
        console.warn("[Profiles] deferred dirty mark failed", job.reason, e);
      } finally {
        persistInFlightRef.current = false;
        const dt = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
        profilesDiagLog("profiles-persist-done", { reason: job.reason, cloud: job.cloud, durationMs: Math.round(dt * 10) / 10, mode: "dirty-only" });
      }
    }, delayMs);
  }, []);

  React.useEffect(() => {
    return () => {
      if (persistTimerRef.current != null && typeof window !== "undefined") {
        window.clearTimeout(persistTimerRef.current);
      }
    };
  }, []);

    // ✅ Anti-wipe global : si un rehydrate remet profiles=[] après ajout,
  // on restaure depuis un cache local.
  React.useEffect(() => {
    if (stableProfiles.length > 0) {
      writeProfilesCache(stableProfiles);
      return;
    }

    const cached = readProfilesCache();
    if (!cached || cached.length === 0) return;

    profilesDiagLog("profiles-restore-cache", {
      cachedLen: cached.length,
      cachedIds: cached.map((p) => p.id),
    });

    // restaure uniquement si store est vide
    setProfiles((prev) => {
      if (prev && prev.length > 0) return prev;
      return cached;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stableProfiles.length]);

  // ✅ STOP HÉMORRAGIE : dé-duplique réellement le store si le même profil
  // est injecté plusieurs fois (souvent après refresh / rehydrate / mirror).
  React.useEffect(() => {
    if (!stableProfiles || stableProfiles.length < 2) return;

    // mergeProfilesSafe fait maintenant un anti-doublons en sortie
    const deduped = mergeProfilesSafe([], stableProfiles as any, { allowRemoval: true });

    // compare rapide (longueur + ids)
    if (deduped.length === stableProfiles.length) {
      let same = true;
      for (let i = 0; i < deduped.length; i++) {
        if (deduped[i]?.id !== (stableProfiles as any)[i]?.id) {
          same = false;
          break;
        }
      }
      if (same) return;
    }

    profilesDiagLog("profiles-dedupe", {
      before: stableProfiles.length,
      after: deduped.length,
    });

    setProfiles(() => deduped);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stableProfiles]);

  // ============================================
  // ✅ WRAPPERS SAFE (ANTI-WIPE)
  // - setProfilesSafe : empêche qu’un “profiles=[]” écrase tout
  // - la suppression volontaire passe par delProfile et son marqueur explicite
  // ============================================
  const setProfilesSafe = React.useCallback(
    (buildNext: (prev: Profile[]) => Profile[]) => {
      setProfiles((prev) => {
        const next = buildNext(prev);
        const merged = mergeProfilesSafe(prev, next);
  
        profilesDiagLog("profiles-setProfilesSafe", {
          prevLen: prev.length,
          nextLen: next.length,
          mergedLen: merged.length,
          changedIds: merged.filter((p, i) => p?.id !== prev?.[i]?.id).map((p) => p.id).slice(0, 12),
        });

        // ✅ keep cache in sync (anti flash)
        writeProfilesCache(merged);
  
        return merged;
      });
    },
    [setProfiles]
  );



  const localFriends: FriendLike[] = React.useMemo(
    () => (Array.isArray((store as any).friends) ? ((store as any).friends as FriendLike[]) : []),
    [store]
  );
  const [onlineProfileFriends, setOnlineProfileFriends] = React.useState<FriendLike[]>([]);
  const [onlineProfileFriendsLoading, setOnlineProfileFriendsLoading] = React.useState(false);
  const [onlineProfileFriendsError, setOnlineProfileFriendsError] = React.useState<string | null>(null);
  const [profileFriendLinks, setProfileFriendLinks] = React.useState<ProfileFriendLink[]>(() => readProfileFriendLinksCache());
  const [profileFriendLinksLoading, setProfileFriendLinksLoading] = React.useState(false);
  const [profileFriendLinksError, setProfileFriendLinksError] = React.useState<string | null>(null);
  const profileFriendStatsSyncRef = React.useRef<Record<string, string>>({});

  const friends: FriendLike[] = React.useMemo(() => {
    const map = new Map<string, FriendLike>();
    for (const f of localFriends) {
      const id = String((f as any)?.id || (f as any)?.userId || "").trim();
      if (id) map.set(id, f);
    }
    for (const f of onlineProfileFriends) {
      const id = String((f as any)?.id || (f as any)?.userId || "").trim();
      if (id) map.set(id, { ...(map.get(id) || {}), ...f });
    }
    return Array.from(map.values());
  }, [localFriends, onlineProfileFriends]);

  // ✅ Source de vérité: SportContext
 const { sport } = useSport();

  // ✅ Sport courant (priorité SportContext)
  const sportResolved: "darts" | "petanque" | string =
    (sport as any) ||
    (store as any)?.sport ||
    (store as any)?.activeSport ||
    (store as any)?.sportId ||
    (store as any)?.currentSport ||
    (store as any)?.settings?.sport ||
    (store as any)?.prefs?.sport ||
    (params as any)?.sport ||
    (typeof localStorage !== "undefined"
      ? localStorage.getItem("dc-start-game") ||
        localStorage.getItem("dc-sport") ||
        localStorage.getItem("barSports-sport") ||
        localStorage.getItem("bar-sports-sport")
      : null) ||
    "darts";

  React.useEffect(() => { if ((sportResolved === "bowling" && view === "friends") || (sportResolved !== "darts" && view === "dartsets")) setView("menu"); }, [sportResolved,view]);
  const { theme, themeId, setThemeId } = useTheme() as any;
  const { t, setLang, lang } = useLang();
  const auth = useAuthOnline();


  // ✅ Cohérence globale : si l'utilisateur est authentifié Supabase,
  // on ne laisse pas l'UI afficher "Hors ligne" par défaut.
  React.useEffect(() => {
    if (auth?.status === "signed_in" && selfStatus === "offline") {
      update({ selfStatus: "online" } as any);
    }
  }, [auth?.status, selfStatus, update]);

  const profilesPageRef = React.useRef<HTMLDivElement | null>(null);
  const profilesDiagPrevRef = React.useRef<any>(null);

  const refreshProfileOnlineFriends = React.useCallback(async () => {
    setOnlineProfileFriendsLoading(true);
    setOnlineProfileFriendsError(null);
    try {
      const apiFriends = await withProfileAssociationUiTimeout(
        listFriends(),
        PROFILE_ASSOCIATION_UI_TIMEOUT_MS,
        "Le serveur des amis met trop de temps à répondre"
      );
      const mapped: FriendLike[] = (Array.isArray(apiFriends) ? apiFriends : []).map((f: OnlineFriendUser) => ({
        id: String(f.id || f.userId || ""),
        userId: String(f.userId || f.id || ""),
        name: String(f.displayName || f.nickname || "Ami"),
        displayName: f.displayName,
        nickname: f.nickname,
        avatarUrl: f.avatarUrl || null,
        avatarDataUrl: null,
        status: f.status || "offline",
        stats: (f as any).stats || {},
      })).filter((f) => !!f.id);
      setOnlineProfileFriends(mapped);
    } catch (error: any) {
      setOnlineProfileFriendsError(error?.message || "Impossible de charger les amis online");
      // On conserve la dernière liste connue au lieu de vider le sélecteur pendant
      // un simple réveil NAS / timeout réseau.
    } finally {
      setOnlineProfileFriendsLoading(false);
    }
  }, []);

  const refreshProfileFriendLinks = React.useCallback(async () => {
    if (auth.status !== "signed_in") {
      setProfileFriendLinksLoading(false);
      setProfileFriendLinksError(null);
      return;
    }

    let baseLinksLoaded = false;
    setProfileFriendLinksLoading(true);
    setProfileFriendLinksError(null);

    try {
      const links = await withProfileAssociationUiTimeout(
        listProfileFriendLinks(),
        PROFILE_ASSOCIATION_UI_TIMEOUT_MS,
        "Le serveur des associations met trop de temps à répondre"
      );
      const safeLinks = Array.isArray(links) ? links : [];
      baseLinksLoaded = true;
      setProfileFriendLinks(safeLinks);
      writeProfileFriendLinksCache(safeLinks);

      // IMPORTANT : l'écran ne doit pas attendre la fusion des snapshots NAS ni
      // le recalcul des statistiques. Les liens sont déjà disponibles : on libère
      // immédiatement l'interface, puis la synchronisation lourde continue derrière.
      setProfileFriendLinksLoading(false);

      // Synchronise le statut accepté/refusé dans les profils locaux.
      // Objectif : l’écran Profils affiche immédiatement "Validé", et les exports/partages
      // embarquent uniquement les liens validés pour fusionner proprement stats + avatars.
      const localProfiles = Array.isArray((store as any)?.profiles) ? (store as any).profiles : [];

      // Réception côté compte ami : quand une association est acceptée, on ne lit plus
      // uniquement stats_meta du lien. On recharge aussi /linked-snapshots, qui extrait
      // les stats + l'historique du profil local distant depuis le snapshot NAS du propriétaire.
      const authUserId = String((auth as any)?.user?.id || "").trim();
      if (authUserId) {
        let wroteIncomingOverride = false;

        try { invalidateLinkedProfileProjectionCache(); } catch {}
        let linkedProjection: any = null;
        try {
          linkedProjection = await loadLinkedProfileProjection(localProfiles as any[]);
          if (linkedProjection) setLinkedProfileProjection(linkedProjection);
        } catch {
          linkedProjection = null;
        }

        const incomingSnapshots = Array.isArray(linkedProjection?.snapshots) ? linkedProjection.snapshots : [];
        for (const snap of incomingSnapshots as any[]) {
          const link = snap?.link || {};
          const isIncomingAccepted = (
            (link?.direction === "incoming" || snap?.direction === "incoming-linked-account") &&
            String(link?.status || "").toLowerCase() === "accepted"
          );
          if (!isIncomingAccepted) continue;

          const remoteStats =
            snap?.filtered?.stats ||
            snap?.localProfileStats ||
            snap?.linkedLocalProfile?.stats ||
            snap?.statsMeta ||
            link?.statsMeta ||
            null;

          if (remoteStats) {
            // 1) fusion sur le compte utilisateur online associé
            wroteIncomingOverride = writeLinkedProfileStatsOverride(authUserId, remoteStats) || wroteIncomingOverride;

            // 2) fusion aussi sur le profil local actif du compte associé quand il existe
            const activeLocalId = String((store as any)?.activeProfileId || (store as any)?.active_profile_id || "").trim();
            if (activeLocalId) {
              wroteIncomingOverride = writeLinkedProfileStatsOverride(activeLocalId, remoteStats) || wroteIncomingOverride;
            }
          }
        }

        // Fallback compat : si l'API snapshots ne donne rien, on garde l'ancien statsMeta du lien.
        if (!wroteIncomingOverride) {
          for (const link of safeLinks as any[]) {
            const isIncomingAccepted = link?.direction === "incoming" && String(link?.status || "").toLowerCase() === "accepted";
            const meta = link?.statsMeta || {};
            const miniStats = meta?.miniStats || meta?.stats || null;
            if (isIncomingAccepted && miniStats) {
              wroteIncomingOverride = writeLinkedProfileStatsOverride(authUserId, miniStats) || wroteIncomingOverride;
            }
          }
        }

        if (wroteIncomingOverride) {
          deleteProfileMiniStatsCache(authUserId);
          try { window.dispatchEvent(new CustomEvent("dc-profile-links-updated", { detail: { reason: "incoming-linked-stats-fusion" } })); } catch {}
        }
      }

      // Émission côté propriétaire du profil local : une fois le lien accepté, on pousse
      // régulièrement les stats consolidées du profil local dans stats_meta.
      // Le compte ami les lit ensuite sans devoir importer tout l'historique local.
      for (const link of safeLinks as any[]) {
        const isOutgoingAccepted = link?.direction === "outgoing" && String(link?.status || "").toLowerCase() === "accepted";
        const profileId = String(link?.localProfileId || "").trim();
        if (!isOutgoingAccepted || !profileId) continue;
        const localProfile = localProfiles.find((p: any) => String(p?.id || "") === profileId);
        if (!localProfile) continue;
        try {
          const miniStats = await getStatsHubAlignedProfileMiniStats(profileId, localProfile?.name);
          const meta = buildProfileLinkStatsMeta(localProfile, miniStats);
          const signature = JSON.stringify({ id: link?.id, miniStats });
          if (profileFriendStatsSyncRef.current[String(link?.id || profileId)] !== signature) {
            profileFriendStatsSyncRef.current[String(link?.id || profileId)] = signature;
            // CRITIQUE : en manuel on attend vraiment l’écriture serveur.
            // Avant, cette promesse était lancée en fire-and-forget : le push NAS pouvait partir
            // avant que stats_meta soit mis à jour, donc le compte ami voyait encore les anciennes stats.
            await updateProfileFriendLinkStats(String(link?.id || ""), meta);
          }
        } catch (err) {
          console.warn("[Profiles] profile link stats sync ignored", err);
        }
      }

      if (localProfiles.length) {
        let changed = false;
        const nextProfiles = localProfiles.map((p: any) => {
          const pid = String(p?.id || "").trim();
          if (!pid) return p;
          const pi = p?.privateInfo || p?.private_info || {};
          const storedLinkId = String(pi?.profileFriendLinkId || "").trim();
          const storedFriendId = String(pi?.linkedFriendUserId || pi?.linkedUserId || p?.linkedFriendUserId || p?.linkedUserId || "").trim();
          const localName = normalizeProfileLinkText(p?.name || p?.displayName || p?.nickname);

          const link: any = safeLinks.find((row: any) => {
            if (row?.direction !== "outgoing") return false;
            const sameLink = storedLinkId && String(row?.id || "") === storedLinkId;
            const sameProfile = String(row?.localProfileId || "") === pid;
            const targetId = String(row?.targetUser?.userId || row?.targetUser?.id || row?.friendUserId || "").trim();
            const sameFriend = storedFriendId && targetId === storedFriendId;
            const sameName = localName && normalizeProfileLinkText(row?.localProfileName || row?.profileName) === localName;
            return sameLink || (sameProfile && (!storedFriendId || sameFriend)) || (sameFriend && sameName);
          });
          if (!link) return p;

          const status = String(link?.status || "pending").toLowerCase();
          const target = link?.targetUser || link?.friend || {};
          const friendUserId = String(target?.userId || target?.id || link?.friendUserId || storedFriendId || "").trim();
          const friendName = String(target?.displayName || target?.nickname || link?.friendDisplayName || pi?.linkedFriendName || "").trim();
          const friendAvatarUrl = String(target?.avatarUrl || link?.friendAvatarUrl || pi?.linkedFriendAvatarUrl || "").trim();

          const nextInfo = {
            ...pi,
            linkedFriendUserId: friendUserId || pi?.linkedFriendUserId,
            linkedUserId: friendUserId || pi?.linkedUserId,
            linkedFriendName: friendName || pi?.linkedFriendName,
            linkedFriendAvatarUrl: friendAvatarUrl || pi?.linkedFriendAvatarUrl || null,
            profileFriendLinkId: String(link?.id || storedLinkId || ""),
            profileFriendLinkStatus: status,
            profileFriendLinkUpdatedAt: String(link?.updatedAt || new Date().toISOString()),
            profileFriendStatsShared: status === "accepted",
          };

          const prevStatus = String(pi?.profileFriendLinkStatus || "").toLowerCase();
          if (
            prevStatus !== status ||
            String(pi?.linkedFriendUserId || pi?.linkedUserId || "") !== String(nextInfo.linkedFriendUserId || nextInfo.linkedUserId || "") ||
            String(pi?.linkedFriendAvatarUrl || "") !== String(nextInfo.linkedFriendAvatarUrl || "")
          ) {
            changed = true;
            return {
              ...p,
              linkedFriendUserId: nextInfo.linkedFriendUserId,
              linkedUserId: nextInfo.linkedUserId,
              linkedFriendName: nextInfo.linkedFriendName,
              linkedFriendAvatarUrl: nextInfo.linkedFriendAvatarUrl,
              privateInfo: nextInfo,
              updatedAt: Date.now(),
            };
          }
          return p;
        });

        if (changed) {
          update((prev: any) => ({ ...(prev || {}), profiles: nextProfiles }));
          writeProfilesCache(nextProfiles as any);
          scheduleProfilesPersist("profiles_friend_link_status_sync", { ...(store as any), profiles: nextProfiles }, { cloud: false, delayMs: 2500 });
        }
      }
    } catch (error: any) {
      console.warn("[Profiles] profile associations refresh error", error);
      if (!baseLinksLoaded) {
        setProfileFriendLinksError(
          error?.message ||
          "Impossible d'actualiser les associations. Les données locales restent affichées."
        );
      }
      // Ne jamais vider les associations déjà connues en cas de NAS lent ou hors ligne.
    } finally {
      setProfileFriendLinksLoading(false);
    }
  }, [auth.status, store, update, scheduleProfilesPersist]);
  const handleManualLinkedProfileStatsSync = React.useCallback(async (profileId?: string) => {
    if (auth.status !== "signed_in") {
      setToast({ type: "error", message: "Connexion requise pour synchroniser les stats liées" });
      return;
    }

    const pid = String(profileId || "").trim();
    if (!pid) {
      setToast({ type: "error", message: "Profil local introuvable pour la synchronisation" });
      return;
    }

    const localProfiles = Array.isArray((store as any)?.profiles) ? ((store as any).profiles as any[]) : [];
    const localProfile = localProfiles.find((p: any) => String(p?.id || p?.profileId || p?.playerId || "") === pid) || null;
    if (!localProfile) {
      setToast({ type: "error", message: "Profil local introuvable dans le store" });
      return;
    }

    let acceptedLink: any = findOutgoingAcceptedProfileLink(profileFriendLinks as any[], localProfile, pid);

    if (!acceptedLink?.id) {
      // Le cache local peut encore afficher "validé" alors que la liste des liens
      // n'a pas été rechargée après réveil NAS / reconnexion. Avant de déclarer
      // le lien introuvable, on tente une relecture serveur courte et robuste.
      try {
        const freshLinks = await listProfileFriendLinks();
        const safeFreshLinks = Array.isArray(freshLinks) ? freshLinks : [];
        setProfileFriendLinks(safeFreshLinks);
        acceptedLink = findOutgoingAcceptedProfileLink(safeFreshLinks as any[], localProfile, pid);
      } catch (error: any) {
        console.warn("[Profiles] profile link server refresh failed before manual sync", error);
        setToast({
          type: "error",
          message: "Serveur online/NAS inaccessible : impossible de vérifier l’association validée pour le moment.",
        });
        return;
      }
    }

    if (!acceptedLink?.id) {
      setToast({
        type: "error",
        message: "Association validée absente côté serveur. Dissocie puis recrée l’association si le serveur est bien en ligne.",
      });
      return;
    }

    setToast({ type: "success", message: "Synchronisation des stats associées en cours…" });

    let statsWriteOk = false;
    let snapshotPushOk = false;
    let lastError: any = null;

    try {
      try { invalidateLinkedProfileProjectionCache(); } catch {}

      // 1) On calcule uniquement les stats du profil local demandé.
      // IMPORTANT : on ne relance plus refreshProfileFriendLinks() ici.
      // Cette fonction faisait un GET /online/profile-links avant/après la synchro et pouvait bloquer
      // tout le flux sur NAS lent, alors que le lien est déjà connu dans profileFriendLinks.
      const miniStats = await getStatsHubAlignedProfileMiniStats(pid, localProfile?.name || localProfile?.displayName);
      const meta = {
        syncedAt: new Date().toISOString(),
        manual: true,
        ...buildProfileLinkStatsMeta(localProfile, miniStats),
      };

      // 2) Mise à jour courte du lien accepté côté NAS.
      // Si Cloudflare/NAS répond trop lentement, on continue quand même le push snapshot :
      // le serveur peut terminer l'UPDATE après l'abort client, et le snapshot reste la source complète.
      try {
        await updateProfileFriendLinkStats(String(acceptedLink.id || ""), meta);
        statsWriteOk = true;
      } catch (error) {
        lastError = error;
        console.warn("[Profiles] linked stats_meta update failed, continuing with NAS snapshot push", error);
      }

      // 3) Push immédiat du snapshot du compte propriétaire du profil local.
      try {
        const nas = await import("../lib/manualNasSync");
        if (typeof nas.pushNasAccountSnapshot === "function") {
          await nas.pushNasAccountSnapshot();
          snapshotPushOk = true;
        } else {
          if (typeof nas.markNasSyncDirty === "function") nas.markNasSyncDirty("manual_linked_profile_stats_sync");
          if (typeof nas.pushNasSyncDirtyReason === "function") nas.pushNasSyncDirtyReason("manual_linked_profile_stats_sync");
          snapshotPushOk = true;
        }
      } catch (error) {
        lastError = error;
        console.warn("[Profiles] linked stats NAS snapshot push failed", error);
      }

      try { invalidateLinkedProfileProjectionCache(); } catch {}
      try {
        window.dispatchEvent(new CustomEvent("dc-linked-profile-stats-updated", { detail: { reason: "manual-linked-profile-sync", profileId: pid, statsWriteOk, snapshotPushOk } }));
        window.dispatchEvent(new CustomEvent("dc-profile-links-updated", { detail: { reason: "manual-linked-profile-sync", profileId: pid, statsWriteOk, snapshotPushOk } }));
        window.dispatchEvent(new Event("dc-store-updated"));
      } catch {}

      if (statsWriteOk && snapshotPushOk) {
        setToast({ type: "success", message: "Stats associées synchronisées" });
      } else if (snapshotPushOk) {
        setToast({ type: "success", message: "Snapshot NAS envoyé. Stats du lien en attente côté serveur." });
      } else if (statsWriteOk) {
        setToast({ type: "success", message: "Stats du lien enregistrées. Snapshot NAS à relancer." });
      } else {
        throw lastError || new Error("Synchronisation impossible : NAS indisponible");
      }
    } catch (error: any) {
      console.warn("[Profiles] manual linked profile stats sync failed", error);
      setToast({ type: "error", message: error?.message || "Erreur synchronisation stats associées" });
    }
  }, [auth.status, store, profileFriendLinks]);


  React.useEffect(() => {
    if (view !== "friends") return;
    void refreshProfileOnlineFriends();
  }, [view, refreshProfileOnlineFriends]);

  // Les associations ne sont plus chargées dès l'ouverture de PROFILS LOCAUX.
  // Elles sont demandées uniquement quand l'utilisateur ouvre l'onglet ASSOCIER.
  // Cela évite le réveil NAS et les calculs lourds quand il consulte CRÉER ou LISTE.
  React.useEffect(() => {
    if (view !== "friends") return;
    void refreshProfileFriendLinks();
    // refreshProfileFriendLinks dépend volontairement du store pour la synchro de fond ;
    // on ne veut pas relancer ce GET à chaque mutation locale du store.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, auth.status]);

  const openLocalAssociations = React.useCallback(() => {
    void refreshProfileOnlineFriends();
    void refreshProfileFriendLinks();
  }, [refreshProfileOnlineFriends, refreshProfileFriendLinks]);


  const linkLocalProfileToFriend = React.useCallback(async (profileId: string, friend: FriendLike | null) => {
    const currentProfile = (Array.isArray((store as any)?.profiles) ? (store as any).profiles : []).find((p: any) => String(p?.id || "") === String(profileId || ""));
    const previousInfo = currentProfile?.privateInfo || currentProfile?.private_info || {};
    const previousLinkId = String(previousInfo?.profileFriendLinkId || previousInfo?.linkedFriendRequestId || "").trim();
    const friendUserId = friend ? String((friend as any)?.userId || (friend as any)?.id || "").trim() : "";
    const friendName = friend ? String((friend as any)?.displayName || (friend as any)?.nickname || (friend as any)?.name || "").trim() : "";
    const friendAvatarUrl = friend ? String((friend as any)?.avatarUrl || "").trim() : "";

    let serverLink: any = null;
    if (friend && friendUserId) {
      try {
        const miniStats = await getStatsHubAlignedProfileMiniStats(String(profileId || ""), currentProfile?.name);
        serverLink = await requestProfileFriendLink({
          targetUserId: friendUserId,
          localProfileId: String(profileId || ""),
          localProfileName: String(currentProfile?.name || currentProfile?.displayName || "Profil local"),
          localProfileAvatarUrl: String((currentProfile as any)?.avatarUrl || (currentProfile as any)?.avatar || "") || null,
          statsMeta: {
            requestedAt: new Date().toISOString(),
            ...buildProfileLinkStatsMeta(currentProfile, miniStats),
          },
        });
      } catch (error: any) {
        setToast({ type: "error", message: error?.message || "Impossible d’envoyer la demande d’association" });
        return;
      }
    } else if (previousLinkId) {
      try { await deleteProfileFriendLink(previousLinkId); } catch (error) { console.warn("[Profiles] deleteProfileFriendLink ignored", error); }
    }

    const linkStatus = friend && friendUserId ? String(serverLink?.status || "pending") : "";
    const linkId = friend && friendUserId ? String(serverLink?.id || previousLinkId || "") : "";

    const nextProfiles = (Array.isArray((store as any)?.profiles) ? (store as any).profiles : []).map((p: any) => {
      if (String(p?.id || "") !== String(profileId || "")) return p;
      const prevInfo = p?.privateInfo || p?.private_info || {};
      const nextInfo = { ...prevInfo };
      if (friend && friendUserId) {
        nextInfo.linkedFriendUserId = friendUserId;
        nextInfo.linkedUserId = friendUserId;
        nextInfo.linkedFriendName = friendName;
        nextInfo.linkedFriendAvatarUrl = friendAvatarUrl || null;
        nextInfo.profileFriendLinkId = linkId || undefined;
        nextInfo.profileFriendLinkStatus = linkStatus;
        nextInfo.profileFriendLinkUpdatedAt = new Date().toISOString();
      } else {
        delete nextInfo.linkedFriendUserId;
        delete nextInfo.linkedUserId;
        delete nextInfo.linkedFriendName;
        delete nextInfo.linkedFriendAvatarUrl;
        delete nextInfo.profileFriendLinkId;
        delete nextInfo.profileFriendLinkStatus;
        delete nextInfo.profileFriendLinkUpdatedAt;
      }
      return {
        ...p,
        linkedFriendUserId: friend && friendUserId ? friendUserId : undefined,
        linkedUserId: friend && friendUserId ? friendUserId : undefined,
        linkedFriendName: friend && friendUserId ? friendName : undefined,
        privateInfo: nextInfo,
        updatedAt: Date.now(),
      };
    });
    update((prev: any) => ({ ...(prev || {}), profiles: nextProfiles }));
    writeProfilesCache(nextProfiles as any);
    scheduleProfilesPersist(friend ? "profiles_request_friend_link" : "profiles_unlink_friend", { ...(store as any), profiles: nextProfiles }, { cloud: false, delayMs: 2500 });
    await refreshProfileFriendLinks();
    setToast({ type: "success", message: friend ? "Demande envoyée à l’ami : attente de validation" : "Association supprimée" });
  }, [store, update, scheduleProfilesPersist, refreshProfileFriendLinks]);

  const recoverLocalProfileFriendLink = React.useCallback(async (profileId: string) => {
    if (auth.status !== "signed_in") {
      setToast({ type: "error", message: "Connexion requise pour récupérer l’association" });
      return;
    }

    const pid = String(profileId || "").trim();
    const localProfiles = Array.isArray((store as any)?.profiles) ? ((store as any).profiles as any[]) : [];
    const localProfile = localProfiles.find((p: any) => String(p?.id || p?.profileId || p?.playerId || "") === pid) || null;
    if (!pid || !localProfile) {
      setToast({ type: "error", message: "Profil local introuvable pour récupérer l’association" });
      return;
    }

    const info = localProfile?.privateInfo || localProfile?.private_info || {};
    const storedFriendId = String(info?.linkedFriendUserId || info?.linkedUserId || localProfile?.linkedFriendUserId || localProfile?.linkedUserId || "").trim();
    const storedFriendName = String(info?.linkedFriendName || localProfile?.linkedFriendName || "").trim();
    if (!storedFriendId) {
      setToast({ type: "error", message: "Aucun ami mémorisé pour ce profil. Choisis un ami dans la liste pour envoyer une demande." });
      return;
    }

    try {
      const freshLinks = await listProfileFriendLinks();
      const safeFreshLinks = Array.isArray(freshLinks) ? freshLinks : [];
      setProfileFriendLinks(safeFreshLinks);

      const foundLink = findOutgoingProfileLink(safeFreshLinks as any[], localProfile, pid);
      const foundStatus = String(foundLink?.status || "").toLowerCase();

      if (foundLink?.id && (foundStatus === "accepted" || foundStatus === "pending")) {
        const target = foundLink?.targetUser || foundLink?.friend || {};
        const friendUserId = String(target?.userId || target?.id || foundLink?.friendUserId || storedFriendId || "").trim();
        const friendName = String(target?.displayName || target?.nickname || foundLink?.friendDisplayName || storedFriendName || "").trim();
        const friendAvatarUrl = String(target?.avatarUrl || foundLink?.friendAvatarUrl || info?.linkedFriendAvatarUrl || "").trim();

        const nextProfiles = localProfiles.map((p: any) => {
          if (String(p?.id || p?.profileId || p?.playerId || "") !== pid) return p;
          const prevInfo = p?.privateInfo || p?.private_info || {};
          const nextInfo = {
            ...prevInfo,
            linkedFriendUserId: friendUserId || storedFriendId,
            linkedUserId: friendUserId || storedFriendId,
            linkedFriendName: friendName || storedFriendName,
            linkedFriendAvatarUrl: friendAvatarUrl || null,
            profileFriendLinkId: String(foundLink.id || ""),
            profileFriendLinkStatus: foundStatus,
            profileFriendLinkUpdatedAt: String(foundLink?.updatedAt || new Date().toISOString()),
            profileFriendStatsShared: foundStatus === "accepted",
          };
          return {
            ...p,
            linkedFriendUserId: nextInfo.linkedFriendUserId,
            linkedUserId: nextInfo.linkedUserId,
            linkedFriendName: nextInfo.linkedFriendName,
            linkedFriendAvatarUrl: nextInfo.linkedFriendAvatarUrl,
            privateInfo: nextInfo,
            updatedAt: Date.now(),
          };
        });

        update((prev: any) => ({ ...(prev || {}), profiles: nextProfiles }));
        writeProfilesCache(nextProfiles as any);
        scheduleProfilesPersist("profiles_recover_friend_link", { ...(store as any), profiles: nextProfiles }, { cloud: false, delayMs: 1200 });
        setToast({
          type: "success",
          message: foundStatus === "accepted"
            ? "Association récupérée. Tu peux synchroniser les stats."
            : "Demande d’association retrouvée : attente de validation de l’ami.",
        });
        return;
      }

      const friend = (friends || []).find((row: any) => String(row?.userId || row?.id || "") === storedFriendId) || {
        id: storedFriendId,
        userId: storedFriendId,
        name: storedFriendName || "Ami",
        displayName: storedFriendName || "Ami",
      };
      await linkLocalProfileToFriend(pid, friend as any);
      setToast({ type: "success", message: "Association serveur absente : nouvelle demande envoyée à l’ami." });
    } catch (error: any) {
      console.warn("[Profiles] recover profile friend link failed", error);
      setToast({ type: "error", message: error?.message || "Serveur online/NAS inaccessible : récupération impossible pour le moment." });
    }
  }, [auth.status, store, friends, update, scheduleProfilesPersist, linkLocalProfileToFriend]);

  const respondToProfileFriendLink = React.useCallback(async (linkId: string, status: "accepted" | "refused") => {
    try {
      await respondProfileFriendLink(linkId, status);
      await refreshProfileFriendLinks();
      setToast({ type: "success", message: status === "accepted" ? "Association acceptée" : "Association refusée" });
    } catch (error: any) {
      setToast({ type: "error", message: error?.message || "Impossible de répondre à la demande" });
    }
  }, [refreshProfileFriendLinks]);

  // 🔥 Shimmer du nom "NINJA" (copie du Home)
  const primary = theme.primary ?? "#F6C256";
  const profileHeaderCss = `
    @keyframes profileNamePulse {
      0%,100% { transform: scale(1); text-shadow: 0 0 8px ${primary}55; }
      50% { transform: scale(1.03); text-shadow: 0 0 18px ${primary}AA; }
    }
    @keyframes profileNameShimmer {
      0% { background-position: 0% 50%; }
      100% { background-position: 200% 50%; }
    }
  `;

  const sportKey = String(sportResolved ?? "").toLowerCase();
  const isPetanque = sportKey.includes("petanque");
  const isBabyFoot = sportKey.includes("babyfoot") || sportKey.includes("baby-foot") || sportKey.includes("baby_foot");
  const isFit = isFitSportKey(sportKey);
  const isDarts = sportKey.includes("darts");


  const openView = React.useCallback((next: View) => {
    // Le changement visuel passe avant toute instrumentation. Même si le mode
    // diagnostic est activé, il ne doit jamais retarder l'ouverture d'un menu.
    const fromView = view;
    if (next === "locals") setLocalsSectionLandscape("list");
    setView(next);
    if (typeof window !== "undefined") {
      window.setTimeout(() => {
        profilesDiagMark(`profiles-open:${next}`);
        profilesDiagLog("profiles-open-request", { fromView, toView: next });
      }, 0);
    }
  }, [view]);

  // La vue PROFILS LOCAUX doit toujours s'ouvrir en haut, même lorsque le
  // conteneur principal (ou un parent applicatif) conserve son ancien scroll.
  React.useEffect(() => {
    if (view !== "locals" || typeof window === "undefined") return;

    // PERF V71 : le reset scroll ne doit jamais bloquer le premier paint.
    // L'ancienne version le faisait synchroniquement en useLayoutEffect puis le
    // répétait encore en RAF + timer 180 ms en écrivant scrollTop sur tous les parents.
    const raf = window.requestAnimationFrame(() => {
      try { window.scrollTo({ top: 0, left: 0, behavior: "auto" }); } catch { window.scrollTo(0, 0); }
      try { document.scrollingElement?.scrollTo({ top: 0, left: 0, behavior: "auto" }); } catch {}
      const ownScroller = profilesPageRef.current;
      if (ownScroller) {
        ownScroller.scrollTop = 0;
        ownScroller.scrollLeft = 0;
      }
    });

    return () => window.cancelAnimationFrame(raf);
  }, [view]);

  React.useEffect(() => {
    if (view === "menu") return;
    const ms = profilesDiagMeasure(`profiles-open:${view}`);
    profilesDiagLog("profiles-open-painted", { view, sinceRequestMs: ms });
  }, [view]);
  const meHeavyReady = useDeferredSectionReady(view === "me", 320);
  const localsHeavyReady = useDeferredSectionReady(view === "locals", 420);
  const dartsetsHeavyReady = useDeferredSectionReady(view === "dartsets", 80);
  const avatarGalleryHeavyReady = useDeferredSectionReady(view === "avatarGallery", 60);
  const dartSetOwners = React.useMemo(() => {
    const list = (stableProfiles as any[] || []).filter((p: any) => !!p && !isMirrorProfile(p));
    const activeOne = list.find((p: any) => String(p?.id || "") === String(activeProfileId || ""));
    const locals = list.filter((p: any) => String(p?.id || "") !== String(activeProfileId || ""));
    return activeOne ? [activeOne, ...locals] : locals;
  }, [stableProfiles, activeProfileId]);
  const [dartsetsOwnerId, setDartsetsOwnerId] = React.useState<string>(() => String(activeProfileId || ""));
  React.useEffect(() => {
    if (!dartSetOwners.length) return;
    const exists = dartSetOwners.some((p: any) => String(p?.id || "") === String(dartsetsOwnerId || ""));
    if (!exists) setDartsetsOwnerId(String((dartSetOwners[0] as any)?.id || ""));
  }, [dartSetOwners, dartsetsOwnerId]);
  const selectedDartsetsProfile = React.useMemo(() => {
    return (dartSetOwners as any[]).find((p: any) => String(p?.id || "") === String(dartsetsOwnerId || "")) || (dartSetOwners[0] as any) || null;
  }, [dartSetOwners, dartsetsOwnerId]);

  const avatarGalleryAccountId = React.useMemo(() => {
    return String(auth?.user?.id || activeProfileId || "local_device").trim() || "local_device";
  }, [auth?.user?.id, activeProfileId]);
  const [avatarGalleryItems, setAvatarGalleryItems] = React.useState<AvatarGalleryItem[]>(() => readAvatarGallery("local_device"));

  const refreshAvatarGallery = React.useCallback(() => {
    try {
      const next = syncAvatarGalleryFromSources({
        accountId: avatarGalleryAccountId,
        activeProfileId: String(activeProfileId || ""),
        profiles: stableProfiles as any[],
        bots: loadBots(),
        teams: loadTeams(),
        includeLegacyAiGallery: true,
      });
      setAvatarGalleryItems(next);
    } catch (error) {
      console.warn("[Profiles] avatar gallery sync failed", error);
      setAvatarGalleryItems(readAvatarGallery(avatarGalleryAccountId));
    }
  }, [avatarGalleryAccountId, activeProfileId, stableProfiles]);

  React.useEffect(() => {
    if (view !== "avatarGallery" || !avatarGalleryHeavyReady || restoreBusy) return;
    return scheduleRuntimeIdle(refreshAvatarGallery, { timeoutMs: 3_000, fallbackDelayMs: 120 });
  }, [view, avatarGalleryHeavyReady, restoreBusy, refreshAvatarGallery]);

  React.useEffect(() => {
    if (typeof window === "undefined" || view !== "avatarGallery" || !avatarGalleryHeavyReady || restoreBusy) return;
    let cancelRefresh: (() => void) | null = null;
    const handler = () => {
      cancelRefresh?.();
      cancelRefresh = scheduleRuntimeIdle(refreshAvatarGallery, { timeoutMs: 3_000, fallbackDelayMs: 160 });
    };
    window.addEventListener(AVATAR_GALLERY_EVENT, handler as EventListener);
    window.addEventListener("dc:bots-changed", handler as EventListener);
    window.addEventListener("storage", handler as EventListener);
    return () => {
      cancelRefresh?.();
      window.removeEventListener(AVATAR_GALLERY_EVENT, handler as EventListener);
      window.removeEventListener("dc:bots-changed", handler as EventListener);
      window.removeEventListener("storage", handler as EventListener);
    };
  }, [view, avatarGalleryHeavyReady, restoreBusy, refreshAvatarGallery]);

  const applyGalleryAvatarToProfile = React.useCallback(async (targetProfileId: string, item: AvatarGalleryItem) => {
    const src = String(item?.src || "").trim();
    const id = String(targetProfileId || "").trim();
    if (!src || !id) return;
    if (src.startsWith("blob:")) {
      setToast({ type: "error", message: "Avatar temporaire expiré : importe ou resélectionne cette image." });
      return;
    }

    // Pour le PROFIL ACTIF, la galerie emprunte exactement le même pipeline que
    // l'appareil photo/import : compression -> store canonique immédiat -> cache ->
    // éventuel upload compte. Plus aucun second chemin susceptible de diverger.
    if (String(id) === String(activeProfileId || "")) {
      try {
        const file = await avatarUrlToFile(src);
        await changeAvatar(id, file);
        setToast({ type: "success", message: "Avatar du profil actif mis à jour." });
        return;
      } catch (error) {
        console.warn("[Profiles] gallery -> active avatar canonical pipeline failed", error);
      }
    }

    const nowTs = Date.now();
    const isData = src.startsWith("data:image/");
    const targetProfile = (stableProfiles as any[]).find((p: any) => String(p?.id || "") === id) || null;
    const targetName = String(targetProfile?.name || targetProfile?.displayName || (id === activeProfileId ? "Profil actif" : "Profil local"));

    writeAvatarCache(id, {
      avatarUrl: isData ? undefined : src,
      avatarDataUrl: isData ? src : undefined,
      avatarThumbDataUrl: isData ? src : undefined,
      avatarFullDataUrl: isData ? src : undefined,
      avatarCastDataUrl: isData ? src : undefined,
      avatarUpdatedAt: nowTs,
    });

    try {
      const saved = await captureUserMediaFallback(profileAvatarMediaKey(id), src, { kind: "profile_avatar", updatedAt: nowTs, mirrorR2: false, mirrorAccount: false });
      if (!saved) throw new Error("avatar_not_saved");
    } catch { setToast({ type: "error", message: "Avatar non enregistré dans le coffre local. Réessaie avant de quitter." }); return; }
    void mirrorAvatarFallbackToR2(id, src, { avatarUpdatedAt: nowTs })
      .catch((error) => console.warn("[Profiles] gallery avatar R2 mirror skipped", error));

    let nextStoreSnapshot: any = null;
    update((s: any) => {
      const prevProfiles = Array.isArray(s?.profiles) ? s.profiles : [];
      const nextProfiles = prevProfiles.map((p0: any) => String(p0?.id || "") === id ? {
        ...(p0 || {}),
        avatarUrl: isData ? undefined : src,
        avatarPath: undefined,
        avatarDataUrl: isData ? src : undefined,
        avatarUpdatedAt: nowTs,
      } : p0);
      nextStoreSnapshot = { ...(s || {}), profiles: nextProfiles };
      return nextStoreSnapshot;
    });

    setProfilesSafe((arr) => arr.map((p0: any) => String(p0?.id || "") === id ? {
      ...(p0 || {}),
      avatarUrl: isData ? undefined : src,
      avatarPath: undefined,
      avatarDataUrl: isData ? src : undefined,
      avatarUpdatedAt: nowTs,
    } : p0));

    try {
      window.dispatchEvent(new CustomEvent("dc:profile-avatar-updated", { detail: { profileId: id, avatarUpdatedAt: nowTs } }));
    } catch {}

    if (nextStoreSnapshot) {
      await saveStore(nextStoreSnapshot, { skipMediaCapture: true });
      scheduleProfilesPersist("profiles_avatar_gallery_apply", nextStoreSnapshot, { cloud: false, delayMs: 2500 });
    }

    const isAccount = String(id) === String(activeProfileId || avatarGalleryAccountId || "");
    const nextGallery = upsertAvatarGalleryItem(avatarGalleryAccountId, {
      category: isAccount ? "account" : "local",
      ownerId: id,
      ownerName: targetName,
      name: isAccount ? `Profil actif · ${targetName}` : targetName,
      src,
      createdAt: nowTs,
      updatedAt: nowTs,
      source: isAccount ? "gallery_apply_active" : "gallery_apply_local",
    });
    setAvatarGalleryItems(nextGallery);
    setToast({ type: "success", message: isAccount ? "Avatar appliqué au profil actif" : `Avatar appliqué à ${targetName}` });
  }, [activeProfileId, avatarGalleryAccountId, scheduleProfilesPersist, setProfilesSafe, stableProfiles, update]);

  const applyGalleryAvatarToBot = React.useCallback(async (targetBotId: string, item: AvatarGalleryItem) => {
    const src = String(item?.src || "").trim();
    const id = String(targetBotId || "").trim();
    if (!src || !id) return;

    const nowTs = Date.now();
    const bots = loadBots();
    const targetBot = bots.find((bot: any) => String(bot?.id || "") === id) || null;
    const targetName = String(targetBot?.name || targetBot?.displayName || "Bot CPU");
    const nextBots = bots.map((bot: any) => String(bot?.id || "") === id ? {
      ...(bot || {}),
      avatarUrl: src.startsWith("data:image/") ? null : src,
      avatarDataUrl: src.startsWith("data:image/") ? src : bot?.avatarDataUrl || null,
      avatarUpdatedAt: nowTs,
    } : bot);
    saveBots(nextBots);

    const nextGallery = upsertAvatarGalleryItem(avatarGalleryAccountId, {
      category: "bot",
      ownerId: id,
      ownerName: targetName,
      name: targetName,
      src,
      createdAt: nowTs,
      updatedAt: nowTs,
      source: "gallery_apply_bot",
    });
    setAvatarGalleryItems(nextGallery);
    setToast({ type: "success", message: `Avatar appliqué au bot ${targetName}` });
  }, [avatarGalleryAccountId]);

  const deleteGalleryItem = React.useCallback((item: AvatarGalleryItem) => {
    const ok = window.confirm("Supprimer cette image de la galerie ? Cela ne supprime pas le profil/bot d’origine.");
    if (!ok) return;
    const next = deleteAvatarGalleryItem(avatarGalleryAccountId, item.id);
    setAvatarGalleryItems(next);
    setToast({ type: "success", message: "Image supprimée de la galerie" });
  }, [avatarGalleryAccountId]);

  const persistCollectibleUnlocks = React.useCallback((profileIdInput: string, unlocks: CollectibleUnlockMap) => {
    const profileId = String(profileIdInput || "").trim();
    if (!profileId) return;
    const nowTs = Date.now();
    let nextStoreSnapshot: any = null;
    update((s: any) => {
      const prevProfiles = Array.isArray(s?.profiles) ? s.profiles : [];
      const nextProfiles = prevProfiles.map((profile: any) => String(profile?.id || "") === profileId ? {
        ...(profile || {}),
        collectibleCards: { version: 1, unlocks: { ...(unlocks || {}) }, updatedAt: nowTs },
      } : profile);
      nextStoreSnapshot = { ...(s || {}), profiles: nextProfiles };
      return nextStoreSnapshot;
    });
    setProfilesSafe((arr) => arr.map((profile: any) => String(profile?.id || "") === profileId ? {
      ...(profile || {}),
      collectibleCards: { version: 1, unlocks: { ...(unlocks || {}) }, updatedAt: nowTs },
    } : profile));
    if (nextStoreSnapshot) scheduleProfilesPersist("profiles_collectible_cards", nextStoreSnapshot, { cloud: false, delayMs: 1800 });
    try { window.dispatchEvent(new CustomEvent("dc:collectible-cards-updated", { detail: { profileId } })); } catch {}
  }, [scheduleProfilesPersist, setProfilesSafe, update]);

    // ✅ FORCE auth UI (quand on vient de ONLINE / AuthStart / Account)
    // - params.forceAuth : explicite
    // - params.mode: signin/signup (compat)
    const mode = String(params?.mode || "").toLowerCase();
    const forceAuth = !!params?.forceAuth || mode === "signin" || mode === "signup";

    // ✅ Auto-focus create
    const autoCreateFlag = !!autoCreate || !!params?.autoCreate || mode === "signup";

    // ✅ Retour automatique après login (ex: revenir à ONLINE)
    const returnTo =
      (params?.returnTo as { tab?: any; params?: any } | undefined) ?? undefined;

    const nasProfileOnboarding = !!params?.nasProfileOnboarding;

  React.useEffect(() => {
    if (params?.view === "create_bot" && go) {
      go("profiles_bots");
    }
  }, [params?.view, go]);

  const [statsMap, setStatsMap] = React.useState<
    Record<string, BasicProfileStats | undefined>
  >({});

  function setActiveProfile(id: string | null) {
    // 1) on met à jour le store
    update((s) => ({ ...s, activeProfileId: id }));

    // 2) si un profil est sélectionné → on applique son thème, jamais son ancienne langue
    if (!id) return;
    const p = profiles.find((p) => p.id === id);
    if (!p) return;

    const pi = ((p as any).privateInfo || {}) as {
      appLang?: Lang;
      appTheme?: ThemeId;
    };

    // La langue choisie dans SETTINGS reste la source de vérité globale.
    // Ouvrir ou sélectionner un profil ne doit pas réappliquer pi.appLang.
    // Cela évite le retour automatique au français depuis une préférence obsolète.
    // Le useEffect de synchronisation plus bas aligne ensuite MON PROFIL
    // sur la langue globale actuellement active dans l'application.
    // Le thème reste volontairement appliqué depuis le profil sélectionné.
    // Aucun autre comportement de sélection de profil n'est modifié ici.
    if (pi.appTheme) {
      try {
        setThemeId(pi.appTheme);
      } catch {
        /* ignore */
      }
    }
  }

  async function renameProfile(id: string, name: string) {
    let nextStoreSnapshot: any = null;
    update((s: any) => {
      const nextProfiles = (Array.isArray(s?.profiles) ? s.profiles : []).map((p: any) => (p.id === id ? { ...p, name } : p));
      nextStoreSnapshot = { ...s, profiles: nextProfiles };
      return nextStoreSnapshot;
    });
    setProfilesSafe((arr) => arr.map((p) => (p.id === id ? { ...p, name } : p)));
    if (nextStoreSnapshot) scheduleProfilesPersist("profiles_rename", nextStoreSnapshot, { cloud: false, delayMs: 5000 });
  }

  function clearNasProfileOnboardingFlag(expectedUid?: string | null) {
    try {
      const current = String(localStorage.getItem("dc_nas_profile_onboarding_uid") || "").trim();
      const wanted = String(expectedUid || "").trim();
      if (!current) return;
      if (!wanted || current === wanted) localStorage.removeItem("dc_nas_profile_onboarding_uid");
    } catch {}
  }

  function readPendingOnboardingUserId(): string {
    try {
      return String(localStorage.getItem("dc_nas_profile_onboarding_uid") || "").trim();
    } catch {
      return "";
    }
  }

  function readCachedAuthUser(): { id: string; email: string } {
    try {
      const raw = localStorage.getItem("dc_online_auth_supabase_v1");
      const parsed = raw ? JSON.parse(raw) : null;
      return {
        id: String(
          parsed?.supabaseUserId ||
          parsed?.user?.user_metadata?.supabase_user_id ||
          parsed?.session?.user?.id ||
          parsed?.user?.id ||
          parsed?.userId ||
          ""
        ).trim(),
        email: String(parsed?.user?.email || "").trim(),
      };
    } catch {
      return { id: "", email: "" };
    }
  }

  function currentAuthUserId(): string {
    return String((auth?.user as any)?.id || readCachedAuthUser().id || "").trim();
  }

  function currentAuthIdentityIds(): string[] {
    const out = new Set<string>();
    const add = (value: any) => {
      const id = String(value || "").trim();
      if (id) out.add(id);
    };
    const liveUser: any = auth?.user || null;
    add(liveUser?.id);
    add(liveUser?.user_metadata?.supabase_user_id);
    add(liveUser?.user_metadata?.canonical_user_id);
    add(liveUser?.user_metadata?.nas_user_id);
    try {
      const raw = localStorage.getItem("dc_online_auth_supabase_v1");
      const parsed = raw ? JSON.parse(raw) : null;
      add(parsed?.supabaseUserId);
      add(parsed?.user?.id);
      add(parsed?.userId);
      add(parsed?.canonicalUserId);
      add(parsed?.user?.user_metadata?.supabase_user_id);
      add(parsed?.user?.user_metadata?.canonical_user_id);
    } catch {}
    return Array.from(out);
  }

  function isLinkedOnlineProfile(profile: any): boolean {
    if (!profile) return false;
    const stableUid = currentAuthUserId();
    const boundProfileId = getBoundAccountProfileId(stableUid);
    // Dès que le mapping COMPTE -> MON PROFIL existe, aucun ancien doublon
    // portant encore un onlineUserId historique ne peut uploader l'avatar du compte.
    if (boundProfileId) {
      return String(profile?.id || "").trim() === boundProfileId;
    }

    const authIds = new Set(currentAuthIdentityIds());
    if (authIds.size === 0) return false;
    const pid = String(profile?.id || "").trim();
    const pi = ((profile as any)?.privateInfo || {}) as any;
    const candidates = [
      pid,
      pi?.onlineUserId,
      pi?.online_user_id,
      pi?.accountUserId,
      ...(Array.isArray(pi?.linkedAccountIds) ? pi.linkedAccountIds : []),
      (profile as any)?.onlineUserId,
      (profile as any)?.accountUserId,
    ];
    return candidates.some((value) => authIds.has(String(value || "").trim()));
  }

  async function changeAvatar(id: string, file: File) {
    const now = Date.now() + Math.floor(Math.random() * 1000);

    // IMPORTANT PERF :
    // Ne jamais injecter l'URL blob / l'image pleine taille directement dans la liste des profils.
    // Sinon chaque avatar déclenche un re-render massif + une persistance localStorage lourde.
    // On garde la preview dans le state local du composant, et on stocke seulement une vignette légère.
    const variants = await fileToAvatarVariants(file);
    const thumbDataUrl = variants.thumbDataUrl;
    const fullDataUrl = variants.fullDataUrl;
    const castDataUrl = variants.castDataUrl;
    let finalAvatarUrl: string | undefined = undefined;
    let finalAvatarPath: string | undefined = undefined;
    let finalAvatarUpdatedAt = now;
    const targetProfile = (stableProfiles as any[] || []).find((p: any) => String(p?.id || "") === String(id || "")) || null;
    const isOnlineLinked = isLinkedOnlineProfile(targetProfile);
    logProfileStabilityAudit("avatar-change-start", store, {
      source: "profiles.changeAvatar",
      profileId: id,
      onlineLinked: isOnlineLinked,
      before: profileStabilityFingerprint(targetProfile),
      fileType: String(file?.type || ""),
      fileSize: Number(file?.size || 0),
    });

    writeAvatarCache(id, {
      avatarUrl: undefined,
      avatarPath: undefined,
      avatarDataUrl: thumbDataUrl,
      avatarThumbDataUrl: thumbDataUrl,
      avatarFullDataUrl: fullDataUrl,
      avatarCastDataUrl: castDataUrl,
      avatarUpdatedAt: now,
    });

    // Le miroir R2 est optionnel : un changement d'avatar local ne doit jamais
    // sembler échouer simplement parce que R2 n'est pas la destination active.
    try {
      const saved = await captureUserMediaFallback(profileAvatarMediaKey(id), thumbDataUrl, { kind: "profile_avatar", updatedAt: now, mirrorR2: false, mirrorAccount: false });
      if (!saved) throw new Error("avatar_not_saved");
    } catch { setToast({ type: "error", message: "Avatar non enregistré dans le coffre local. Réessaie avant de quitter." }); return; }
    void mirrorAvatarFallbackToR2(id, thumbDataUrl, { avatarUpdatedAt: now })
      .catch(() => undefined);

    // Commit LOCAL IMMÉDIAT dans le store canonique avant tout upload réseau.
    // Home / Stats / sélecteurs lisent ce store : ils doivent voir la nouvelle
    // image dès que l'utilisateur l'a choisie, même si Supabase/R2 est lent ou indisponible.
    let immediateStoreSnapshot: any = null;
    update((s: any) => {
      const nextProfiles = (Array.isArray(s?.profiles) ? s.profiles : []).map((p: any) =>
        String(p?.id || "") === String(id || "")
          ? {
              ...(p || {}),
              avatarUrl: undefined,
              avatarPath: undefined,
              avatarDataUrl: thumbDataUrl,
              avatarGeneratedFallback: false,
              avatarUpdatedAt: now,
            }
          : p
      );
      immediateStoreSnapshot = { ...(s || {}), profiles: nextProfiles };
      return immediateStoreSnapshot;
    });

    setProfilesSafe((arr) =>
      arr.map((p) =>
        p.id === id
          ? {
              ...p,
              avatarUrl: undefined,
              avatarPath: undefined,
              avatarDataUrl: thumbDataUrl,
              avatarGeneratedFallback: false,
              avatarUpdatedAt: now,
            }
          : p
      )
    );

    if (immediateStoreSnapshot) {
      scheduleProfilesPersist("profiles_avatar_local_commit", immediateStoreSnapshot, { cloud: false, delayMs: 250 });
    }
    try {
      window.dispatchEvent(new CustomEvent("dc:profile-avatar-updated", { detail: { profileId: id, avatarUpdatedAt: now, phase: "local" } }));
    } catch {}
    logProfileStabilityAudit("avatar-local-commit", immediateStoreSnapshot || store, {
      source: "profiles.changeAvatar",
      profileId: id,
      avatarUpdatedAt: now,
      thumbChars: thumbDataUrl.length,
    });

    // L'avatar est une donnée d'identité : on ne laisse plus son commit attendre
    // le save idle de 1,8 s. Un reload/navigation juste après la sélection ne doit
    // jamais pouvoir relire l'ancienne photo depuis IndexedDB.
    try {
      const flush = (window as any)?.__flushLocalStoreNow;
      if (typeof flush === "function") await flush("profile-avatar-local-commit");
    } catch (error) {
      console.warn("[Profiles] avatar local flush skipped", error);
    }

    if (isOnlineLinked && auth.status === "signed_in") {
      try {
        const uploaded = await (await getOnlineApi()).uploadAvatarImage({
          dataUrl: fullDataUrl,
          folder: String(auth.user?.id || id),
          updateProfile: true,
        });

        const publicUrl = String(uploaded?.publicUrl || "").trim();
        const remoteAvatarUpdatedAt = Number((uploaded as any)?.avatarUpdatedAt || 0) || 0;
        finalAvatarUpdatedAt = Math.max(finalAvatarUpdatedAt, remoteAvatarUpdatedAt);
        if (publicUrl) {
          finalAvatarUrl = publicUrl;
          finalAvatarPath = String(uploaded?.path || "") || undefined;
          setProfilesSafe((arr) =>
            arr.map((p) =>
              p.id === id
                ? {
                    ...p,
                    avatarUrl: publicUrl,
                    avatarPath: String(uploaded?.path || "") || undefined,
                    avatarDataUrl: thumbDataUrl,
                    avatarUpdatedAt: finalAvatarUpdatedAt,
                  }
                : p
            )
          );

          writeAvatarCache(id, {
            avatarUrl: publicUrl,
            avatarDataUrl: thumbDataUrl,
            avatarThumbDataUrl: thumbDataUrl,
            avatarFullDataUrl: fullDataUrl,
            avatarCastDataUrl: castDataUrl,
            avatarPath: String(uploaded?.path || "") || undefined,
            avatarUpdatedAt: finalAvatarUpdatedAt,
          });
          logProfileStabilityAudit("avatar-online-upload-ok", undefined, {
            source: "profiles.changeAvatar",
            profileId: id,
            avatarUpdatedAt: finalAvatarUpdatedAt,
            hasPublicUrl: true,
          });
        }

        // NE PAS rafraîchir toute l'authentification après un changement
        // d'avatar. Le profil local vient d'être validé et l'upload distant a
        // déjà mis à jour le compte. Un auth.refresh() relançait le bridge
        // Supabase/NAS, pouvait changer user.id quelques secondes plus tard et
        // provoquer un reload de namespace IndexedDB — exactement le symptôme
        // "nouvel avatar puis retour à l'ancien + stats à zéro".
        logProfileStabilityAudit("avatar-auth-refresh-skipped-local-authority", undefined, {
          source: "profiles.changeAvatar",
          profileId: id,
          avatarUpdatedAt: now,
        });
      } catch (e) {
        const uploadError = String((e as any)?.message || e);
        logProfileStabilityAudit("avatar-online-upload-error", undefined, { source: "profiles.changeAvatar", profileId: id, error: uploadError });
        console.warn("[avatars] upload active profile failed", e);

        // V19 — secours multi-appareils : si l'infrastructure Storage n'est pas
        // encore provisionnée (ex. bucket `avatars` absent), on ne laisse pas
        // l'identité distante sur l'ancienne photo. La miniature légère est
        // enregistrée dans profiles.avatar_url et sa révision dans private_info.
        // Dès que le bucket existe, les prochains changements repasseront
        // automatiquement sur une URL publique Storage classique.
        try {
          const api = await getOnlineApi();
          const onlineProfile: any = (auth as any)?.profile || (auth as any)?.onlineProfile || null;
          const remotePrivate = { ...(onlineProfile?.privateInfo || onlineProfile?.private_info || {}) };
          await api.updateProfile({
            avatarUrl: thumbDataUrl,
            privateInfo: {
              ...remotePrivate,
              avatarUpdatedAt: now,
              canonicalLocalProfileId: String(id || ""),
              onlineUserId: String(auth.user?.id || ""),
              accountUserId: String(auth.user?.id || ""),
            },
          });
          finalAvatarUpdatedAt = Math.max(finalAvatarUpdatedAt, now);
          logProfileStabilityAudit("avatar-online-inline-fallback-ok", undefined, {
            source: "profiles.changeAvatar",
            profileId: id,
            avatarUpdatedAt: finalAvatarUpdatedAt,
            uploadError,
          });
        } catch (fallbackError) {
          logProfileStabilityAudit("avatar-online-inline-fallback-error", undefined, {
            source: "profiles.changeAvatar",
            profileId: id,
            uploadError,
            error: String((fallbackError as any)?.message || fallbackError),
          });
          console.warn("[avatars] inline account fallback failed", fallbackError);
        }
      }
    }

    try {
      const targetName = String(targetProfile?.name || targetProfile?.displayName || "Profil");
      const isAccount = String(id || "") === String(activeProfileId || avatarGalleryAccountId || "");
      const nextGallery = upsertAvatarGalleryItem(avatarGalleryAccountId, {
        category: isAccount ? "account" : "local",
        ownerId: id,
        ownerName: targetName,
        name: isAccount ? `Profil actif · ${targetName}` : targetName,
        src: thumbDataUrl,
        updatedAt: now,
        createdAt: now,
        source: isAccount ? "active_profile_upload" : "local_profile_upload",
      });
      setAvatarGalleryItems(nextGallery);
    } catch {}

    let nextStoreSnapshot: any = null;
    update((s: any) => {
      const prevProfiles = Array.isArray(s?.profiles) ? s.profiles : [];
      const nextProfiles = prevProfiles.map((p: any) =>
        String(p?.id || "") === String(id || "")
          ? {
              ...(p || {}),
              avatarUrl: finalAvatarUrl,
              avatarPath: finalAvatarPath,
              avatarDataUrl: thumbDataUrl,
              avatarGeneratedFallback: false,
              avatarUpdatedAt: finalAvatarUpdatedAt,
            }
          : p
      );
      nextStoreSnapshot = { ...(s || {}), profiles: nextProfiles };
      return nextStoreSnapshot;
    });

    setProfilesSafe((arr) =>
      arr.map((p: any) =>
        String(p?.id || "") === String(id || "")
          ? {
              ...(p || {}),
              avatarUrl: finalAvatarUrl,
              avatarPath: finalAvatarPath,
              avatarDataUrl: thumbDataUrl,
              avatarGeneratedFallback: false,
              avatarUpdatedAt: finalAvatarUpdatedAt,
            }
          : p
      )
    );

    if (nextStoreSnapshot) {
      scheduleProfilesPersist("profiles_avatar", nextStoreSnapshot, { cloud: false, delayMs: 6000 });
    }
    try {
      const flush = (window as any)?.__flushLocalStoreNow;
      if (typeof flush === "function") await flush("profile-avatar-final-commit");
    } catch (error) {
      console.warn("[Profiles] avatar final flush skipped", error);
    }
    try {
      window.dispatchEvent(new CustomEvent("dc:profile-avatar-updated", { detail: { profileId: id, avatarUpdatedAt: finalAvatarUpdatedAt } }));
    } catch {}
    logProfileStabilityAudit("avatar-change-finished", nextStoreSnapshot || store, {
      source: "profiles.changeAvatar",
      profileId: id,
      avatarUpdatedAt: finalAvatarUpdatedAt,
      finalHasRemoteUrl: !!finalAvatarUrl,
    });
  }

  async function delProfile(id: string) {
    const cleanId = String(id || "").trim();
    if (!cleanId) return;

    rememberProfileDeletions(getStorageUser(), { [cleanId]: Date.now() });
    // La suppression retire uniquement la fiche locale. Les parties et statistiques
    // restent intactes et continuent d'être rattachées à l'identifiant historique.
    let nextStoreSnapshot: any = null;
    let deletedProfileSnapshot: Profile | null = (
      (Array.isArray(stableProfiles) ? stableProfiles : []).find(
        (profile: any) => String(profile?.id || "") === cleanId
      ) || null
    ) as Profile | null;

    flushSync(() => update((s: any) => {
      const prevProfiles = Array.isArray(s?.profiles) ? s.profiles : [];
      const profileFromStore = prevProfiles.find(
        (profile: any) => String(profile?.id || "") === cleanId
      ) as Profile | undefined;
      if (profileFromStore) deletedProfileSnapshot = profileFromStore;
      const nextProfiles = prevProfiles.filter((profile: any) => String(profile?.id || "") !== cleanId);

      const nextActive =
        String(s?.activeProfileId || "") === cleanId
          ? (nextProfiles[0]?.id ?? null)
          : (s?.activeProfileId ?? null);

      const nextStore = {
        ...s,
        profiles: nextProfiles,
        activeProfileId: nextActive,
      };

      nextStoreSnapshot = nextStore;
      return nextStore;
    }));

    if (deletedProfileSnapshot) {
      archiveDeletedLocalProfile(deletedProfileSnapshot);
    }

    if (nextStoreSnapshot) {
      scheduleProfilesPersist("profiles_delete", nextStoreSnapshot, { cloud: false, delayMs: 5000 });
    }

    if (nextStoreSnapshot) {
      writeProfilesCache(nextStoreSnapshot.profiles);
      await saveStore(nextStoreSnapshot);
    }

    // Cache d'affichage uniquement : aucune statistique persistée n'est supprimée.
    setStatsMap((map) => {
      const next = { ...map };
      delete next[cleanId];
      return next;
    });

    console.log("[Profiles] ✅ Fiche locale supprimée, historique et stats conservés", cleanId);
  }

  async function addProfile(
    name: string,
    file?: File | null,
    privateInfo?: Partial<PrivateInfo>
  ): Promise<Profile | undefined> {
    const cleanName = (name || "").trim();
    if (!cleanName) return;

    const archivedMatch = findDeletedLocalProfileByName(cleanName);
    const archivedIdAlreadyUsed = archivedMatch
      ? (Array.isArray(stableProfiles) ? stableProfiles : []).some(
          (row: any) => String(row?.id || "") === String(archivedMatch.id || "")
        )
      : false;
    const restoreArchived = !!archivedMatch && !archivedIdAlreadyUsed && window.confirm(
      `Un ancien profil nommé « ${archivedMatch.name || cleanName} » a été supprimé.

OK : restaurer ce profil et rattacher automatiquement ses anciennes parties et statistiques.
ANNULER : créer un nouveau profil distinct portant le même nom.`
    );
    const archivedProfile = restoreArchived ? archivedMatch?.profile || null : null;

    const now = Date.now();
    const avatarVariants = file ? await fileToAvatarVariants(file) : null;
    const avatarDataUrl = avatarVariants?.thumbDataUrl || null;
    const generatedId =
      globalThis.crypto && "randomUUID" in globalThis.crypto
        ? globalThis.crypto.randomUUID()
        : `${now}-${Math.random().toString(16).slice(2)}`;
    const restoredPrivateInfo = ((archivedProfile as any)?.privateInfo || {}) as Record<string, any>;
    const mergedPrivateInfo = {
      ...restoredPrivateInfo,
      ...(privateInfo || {}),
    };

    const p: Profile = {
      ...((archivedProfile as any) || {}),
      id: String((archivedProfile as any)?.id || generatedId),
      name: cleanName,
      createdAt: (archivedProfile as any)?.createdAt || now,
      updatedAt: now,
      avatarDataUrl: avatarDataUrl || (archivedProfile as any)?.avatarDataUrl || null,
      avatarUpdatedAt: avatarDataUrl
        ? now
        : (Number((archivedProfile as any)?.avatarUpdatedAt || 0) || now),
      privateInfo: Object.keys(mergedPrivateInfo).length ? mergedPrivateInfo : undefined,
      country: String((mergedPrivateInfo as any)?.country || (archivedProfile as any)?.country || "").trim() || undefined,
    } as Profile;

    if (avatarDataUrl) {
      (p as any).avatarUrl = null;
      (p as any).avatarPath = null;
    }

    if (avatarDataUrl) {
      writeAvatarCache(p.id, {
        avatarDataUrl: avatarDataUrl,
        avatarThumbDataUrl: avatarVariants?.thumbDataUrl || avatarDataUrl,
        avatarFullDataUrl: avatarVariants?.fullDataUrl || avatarDataUrl,
        avatarCastDataUrl: avatarVariants?.castDataUrl || avatarDataUrl,
        avatarUpdatedAt: now,
      });
      try {
        const saved = await captureUserMediaFallback(profileAvatarMediaKey(p.id), avatarDataUrl, { kind: "profile_avatar", updatedAt: now, mirrorR2: false, mirrorAccount: false });
        if (!saved) throw new Error("avatar_not_saved");
      } catch { setToast({ type: "error", message: "Avatar non enregistré dans le coffre local. Réessaie avant de quitter." }); return undefined; }
      void mirrorAvatarFallbackToR2(p.id, avatarVariants?.thumbDataUrl || avatarDataUrl, { avatarUpdatedAt: now })
        .catch((error) => console.warn("[Profiles] new profile avatar R2 mirror skipped", error));
      try {
        const nextGallery = upsertAvatarGalleryItem(avatarGalleryAccountId, {
          category: (privateInfo as any)?.onlineUserId ? "account" : "local",
          ownerId: p.id,
          ownerName: cleanName,
          name: (privateInfo as any)?.onlineUserId ? `Profil actif · ${cleanName}` : cleanName,
          src: avatarDataUrl,
          createdAt: now,
          updatedAt: now,
          source: (privateInfo as any)?.onlineUserId ? "active_profile_create" : "local_profile_create",
        });
        setAvatarGalleryItems(nextGallery);
      } catch {}
    }
  
    // ✅ 1) Calcule un nextStore depuis la vraie source (s), PAS depuis "store" capturé
    let nextStoreSnapshot: any = null;
  
    flushSync(() => update((s: any) => {
      const prevProfiles = Array.isArray(s?.profiles) ? s.profiles : [];
      const nextProfiles = [
        ...prevProfiles.filter((row: any) => String(row?.id || "") !== String(p.id || "")),
        p,
      ];
  
      const shouldMakeActive = !!(privateInfo as any)?.onlineUserId;
      // OFFLINE-FIRST WAVE 2 : sur une installation neuve sans compte, le
      // premier profil local doit immédiatement devenir le profil actif.
      // Pour un store qui possède déjà un actif, on conserve strictement celui-ci.
      const fallbackActiveId =
        s?.activeProfileId ??
        (Array.isArray(s?.profiles) ? s.profiles[0]?.id ?? null : null) ??
        p.id;
      const nextStore = {
        ...s,
        profiles: nextProfiles,
        activeProfileId: shouldMakeActive ? p.id : fallbackActiveId,
      };
  
      nextStoreSnapshot = nextStore;
      return nextStore;
    }));
  
    // ✅ 2) Persistance différée
    if (nextStoreSnapshot) {
      scheduleProfilesPersist("profiles_add", nextStoreSnapshot, { cloud: false, delayMs: 5000 });
    }
  
    // One committed mutation only; do not enqueue a second, competing snapshot.
    if (nextStoreSnapshot) writeProfilesCache(nextStoreSnapshot.profiles);

    if (nextStoreSnapshot) {
      try {
        await saveStore(nextStoreSnapshot, { skipMediaCapture: true });
        await markNasDirtySafe("profiles_add");
      } catch (error) {
        console.error("[Profiles] création profil : commit local immédiat échoué", error);
        setToast({ type: "error", message: "Le profil n'a pas pu être enregistré localement. Réessaie avant de quitter cette page." });
        return undefined;
      }
    }

    if (restoreArchived) {
      consumeDeletedLocalProfileArchive(String(p.id || ""));
    }

    console.log(
      restoreArchived
        ? "[Profiles] ✅ Profil historique restauré avec son identifiant et ses stats"
        : "[Profiles] ✅ Nouveau profil local créé + persisté",
      p.id
    );


    if ((privateInfo as any)?.onlineUserId) {
      const linkedUid = String((privateInfo as any)?.onlineUserId || "").trim();
      bindCanonicalAccountProfileId(currentAuthUserId() || linkedUid, p.id);
      clearNasProfileOnboardingFlag(linkedUid);
      try { localStorage.setItem("dc_user_id", currentAuthUserId() || linkedUid); } catch {}
      try {
        window.dispatchEvent(new CustomEvent("dc-auth-changed", { detail: { reason: "profile_onboarding_complete", userId: linkedUid } }));
      } catch {}
      setView("me");
      setToast({ type: "success", message: "Profil actif créé. Tu peux compléter Mon profil." });
      if (returnTo?.tab && go) {
        go(returnTo.tab, returnTo.params || { view: "me" });
      } else if (go) {
        go("profiles", { view: "me" });
      }
    }

    return p;
  }
  
  const rawActive = (stableProfiles as any[]).find((p: any) => p.id === activeProfileId) || null;
  const active = React.useMemo(() => {
    // V17 — MON PROFIL doit afficher exactement le profil actif du Store, comme
    // Home et les écrans de jeu. Le binding compte reste un filet de récupération
    // uniquement si le Store n'a momentanément plus de profil actif.
    // Avant, un ancien binding encore pointé vers "Perrin" pouvait remplacer
    // `rawActive = Ninja` uniquement dans cette page, d'où les écrans contradictoires.
    if (rawActive) return rawActive;
    if (auth.status !== "signed_in") return null;
    return getCanonicalAccountProfileFromStore(
      { ...(store as any), profiles: stableProfiles },
      currentAuthUserId(),
    ) as any || null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawActive, stableProfiles, activeProfileId, auth.status, (auth.user as any)?.id]);

  // AUTO-RÉPARATION V16 : une fois le mapping COMPTE -> MON PROFIL établi par
  // App/accountBridge, Profiles l'applique strictement. Si aucun mapping n'existe
  // encore, on ne choisit PLUS arbitrairement le premier profil portant le même
  // email/ancien alias ; ce comportement était la source des bascules Ninja/Perrin.
  React.useEffect(() => {
    if (auth.status !== "signed_in") return;
    const list = (Array.isArray(stableProfiles) ? stableProfiles : []).filter((profile: any) => profile && !profile?.isBot);
    if (!list.length) return;

    const authUid = currentAuthUserId();
    if (!authUid) return;
    const remotePrivate: any = (auth as any)?.profile?.privateInfo || (auth as any)?.profile?.private_info || {};
    const remoteCanonicalId = String(remotePrivate?.canonicalLocalProfileId || remotePrivate?.canonicalProfileId || "").trim();
    if (remoteCanonicalId) bindCanonicalAccountProfileId(authUid, remoteCanonicalId);

    const effectiveBoundId = remoteCanonicalId || getBoundAccountProfileId(authUid);
    const bound = effectiveBoundId ? list.find((profile: any) => String(profile?.id || "").trim() === effectiveBoundId) : null;

    // Un canonicalLocalProfileId déjà publié dans Supabase gagne sur le profil
    // actif local d'un ancien téléphone. Sans ce garde, ouvrir MON PROFIL sur ce
    // téléphone pouvait réécrire le binding vers "Perrin" et relancer la divergence.
    let target: any = bound || rawActive || null;
    let reason = bound ? (remoteCanonicalId ? "remote_canonical" : "account_binding") : (rawActive ? "store_active" : "");
    if (!remoteCanonicalId && rawActive?.id && String(effectiveBoundId || "") !== String(rawActive.id)) {
      bindCanonicalAccountProfileId(authUid, rawActive.id);
    }

    if (!target) {
      const exactLinked = list.filter((profile: any) => {
        const pi: any = profile?.privateInfo || {};
        return [
          profile?.onlineUserId,
          profile?.accountUserId,
          pi?.onlineUserId,
          pi?.online_user_id,
          pi?.accountUserId,
        ].some((value) => String(value || "").trim() === authUid);
      });
      if (exactLinked.length === 1) {
        target = exactLinked[0];
        reason = "unique_supabase_binding";
        bindCanonicalAccountProfileId(authUid, target?.id);
      } else if (list.length === 1) {
        target = list[0];
        reason = "single_local_profile";
        bindCanonicalAccountProfileId(authUid, target?.id);
      }
    }

    const targetId = String(target?.id || "").trim();
    if (!targetId || String(activeProfileId || "").trim() === targetId) return;

    setActiveProfile(targetId);
    try {
      window.dispatchEvent(new CustomEvent("dc-profile-active-repaired", {
        detail: { profileId: targetId, reason },
      }));
    } catch {}
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    auth.status,
    (auth.user as any)?.id,
    (auth as any)?.profile?.privateInfo?.canonicalLocalProfileId,
    (auth as any)?.profile?.private_info?.canonicalLocalProfileId,
    activeProfileId,
    rawActive?.id,
    (stableProfiles as any[])?.length,
  ]);

  // Rattrapage onboarding : si le compte vient d'être créé et que le hook auth
  // n'était pas encore prêt au moment du clic, on lie quand même le profil local
  // fraîchement créé au compte connecté, puis on ouvre Mon profil.
  React.useEffect(() => {
    if (!nasProfileOnboarding) return;
    const uid = readPendingOnboardingUserId();
    if (!uid) return;
    const list = Array.isArray(stableProfiles) ? (stableProfiles as any[]) : [];
    if (!list.length) return;
    const alreadyLinked = list.find((p: any) => String((p?.privateInfo || {})?.onlineUserId || "") === uid);
    const target = alreadyLinked || active || list[list.length - 1];
    if (!target?.id) return;

    if (!alreadyLinked) {
      const cachedAuth = readCachedAuthUser();
      patchProfilePrivateInfo(String(target.id), {
        ...((target as any)?.privateInfo || {}),
        onlineUserId: uid,
        onlineEmail: String((auth.user as any)?.email || cachedAuth.email || "").trim(),
        accountProvider: "public_or_invite_bridge",
      } as any);
    }

    setActiveProfile(String(target.id));
    bindCanonicalAccountProfileId(currentAuthUserId() || uid, target.id);
    clearNasProfileOnboardingFlag(uid);
    setView("me");
    try { localStorage.setItem("dc_user_id", currentAuthUserId() || uid); } catch {}
    try { window.dispatchEvent(new CustomEvent("dc-auth-changed", { detail: { reason: "profile_onboarding_repaired", userId: uid } })); } catch {}
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nasProfileOnboarding, active?.id, (stableProfiles as any[])?.length]);

  // ------------------------------------------------------------
  // Online "Me" helpers (ne touche pas activeProfileId)
  // - Permet d'afficher DartSets/Avatar ONLINE dans "Mon profil"
  // - Sans dépendre des profils locaux ni des mirrors instables
  // ------------------------------------------------------------
  const meProfileForDarts = React.useMemo(() => {
    if (auth.status !== "signed_in") return null;
    const uid = auth.user?.id;
    if (!uid) return null;

    const op: any = (auth as any).profile || (auth as any).onlineProfile || null;
    const onlineName =
      op?.display_name ||
      op?.displayName ||
      op?.nickname ||
      op?.username ||
      "Moi";

    const onlineAvatarUrl =
      op?.avatar_url || op?.avatarUrl || op?.avatar || op?.photo_url || "";

    // ✅ UNIQUE ACCOUNT: pas de profil "mirror" online:<uid>
    // On réutilise le profil local lié à ce user_id (ou à défaut le profil actif).
    const owner =
      active ||
      ((stableProfiles as any[]) || []).find((p: any) => {
        const pi = (p as any)?.privateInfo || {};
        const legacyUserId = String((pi as any)?.userId || "");
        const onlineUserId = String((pi as any)?.onlineUserId || "");
        return (onlineUserId && onlineUserId === String(uid)) || (legacyUserId && legacyUserId === String(uid));
      }) ||
      null;

    if (!owner) return null;

    return {
      ...(owner as any),
      // garde le nom local en priorité (modifiable offline), sinon fallback online
      name: (owner as any)?.name || onlineName,
      // MON PROFIL est la source canonique : online/cache ne sont que des fallbacks.
      avatarUrl: (owner as any)?.avatarUrl || (owner as any)?.avatarDataUrl || onlineAvatarUrl || (getAvatarCacheLib(String((owner as any)?.id || ""))?.avatarUrl || getAvatarCacheLib(String((owner as any)?.id || ""))?.avatarDataUrl || ""),
      source: "online",
      isOnlineMirror: false,
    } as any;
  }, [stableProfiles, auth.status, auth.user?.id, (auth as any)?.profile, (auth as any)?.onlineProfile, active?.id, active?.name]);

  // Dans "Mon profil", on affiche STRICTEMENT le profil actif local.
  const activeForMeUi = React.useMemo(() => active || null, [active]);

  // Anti-reupload (session) pour les avatars locaux envoyés online
  const avatarUploadDoneRef = React.useRef<Set<string>>(new Set());

// ✅ AUTO-UPLOAD AVATAR (SAFE) : si connecté online,
// on pousse aussi les AVATARS DES PROFILS LOCAUX vers Supabase Storage.
// Objectif : après clear-site-data + pull snapshot, on garde des URL (pas du base64).
React.useEffect(() => {
  let cancelled = false;

  (async () => {
    if (auth.status !== "signed_in") return;
    const uid = auth.user?.id;
    if (!uid) return;

    // ✅ PATCH: on désactive l’auto-upload des profils locaux.
    // Les avatars locaux restent strictement locaux pour éviter
    // toute pollution du profil actif / du compte connecté.
    const locals: any[] = [];

    for (const p of locals as any[]) {
      if (cancelled) return;
      const pid = String(p?.id || "");
      if (!pid) continue;

      // déjà traité cette session
      if (avatarUploadDoneRef.current.has(pid)) continue;

      const hasUrl = !!String(p?.avatarUrl || p?.avatar_url || "").trim();
      const dataUrl = String(p?.avatarDataUrl || p?.avatar_data_url || "").trim();

      if (hasUrl || !dataUrl.startsWith("data:image/")) {
        // rien à faire (ou rien à upload) => on marque OK
        avatarUploadDoneRef.current.add(pid);
        continue;
      }

      try {
        // IMPORTANT:
        // - un avatar de profil local ne doit JAMAIS appeler l'endpoint avatar du compte NAS
        // - sinon l'avatar du profil actif / du compte connecté se fait écraser
        // - on passe donc toujours par un upload de stockage public dédié au profil local
        avatarUploadDoneRef.current.add(pid);
      } catch (e) {
        console.warn("[Profiles] auto-upload local avatar failed", pid, e);
        // on retentera plus tard
      }
    }
  })();

  return () => {
    cancelled = true;
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [auth.status, auth.user?.id, profiles]);

  
  // ✅ Réhydratation anti-écrasement : si active revient sans avatar -> on remet depuis cache
  React.useEffect(() => {
    if (!active?.id) return;
  
    const hasAny =
      !!String((active as any)?.avatarUrl || "").trim() ||
      !!String((active as any)?.avatarDataUrl || "").trim();
  
    if (hasAny) return;
  
    const cached = getAvatarCacheLib(active.id);
    if (!cached) return;
  
    const rawCachedUrl = String(cached.avatarUrl || "").trim();
    const cUrl = rawCachedUrl.startsWith("blob:") ? "" : rawCachedUrl;
    const cData = String(cached.avatarDataUrl || "").trim();
    const cUpdated =
      typeof cached.avatarUpdatedAt === "number" ? cached.avatarUpdatedAt : undefined;
  
    if (!cUrl && !cData) return;
  
    console.warn("[Profiles] 🔁 rehydrate avatar from cache for", active.id, {
      avatarUrl: !!cUrl,
      avatarDataUrl: !!cData,
      avatarUpdatedAt: cUpdated,
    });
  
    setProfilesSafe((arr) =>
      arr.map((p) =>
        p.id === active.id
          ? {
              ...p,
              // on ne force que ce qui manque
              avatarUrl: (p as any).avatarUrl || (cUrl || undefined),
              avatarDataUrl: (p as any).avatarDataUrl || (cData || undefined),
              avatarPath: (p as any).avatarPath || (cached.avatarPath || undefined),
              avatarUpdatedAt: (p as any).avatarUpdatedAt || cUpdated || Date.now(),
            }
          : p
      )
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    active?.id,
    (active as any)?.avatarUrl,
    (active as any)?.avatarDataUrl,
  ]);  

  // ✅ Réhydratation multi-profils depuis le cache avatar unifié
  // PERF V71 : maintenance différée. La grille locale lit directement ses miniatures ;
  // réécrire tout le store au moment où l'utilisateur ouvre LISTE provoquait un gros
  // pic JSON/cache inutile avec plusieurs dizaines de profils.
  React.useEffect(() => {
    if (view === "locals") return;
    if (!(stableProfiles as any[]) || (stableProfiles as any[]).length === 0) return;
    return scheduleRuntimeIdle(() => {
      const needsRestore = ((stableProfiles as any[]) || []).some((p: any) => {
        const hasAny =
          !!String((p as any)?.avatarUrl || "").trim() ||
          !!String((p as any)?.avatarDataUrl || "").trim();
        if (hasAny) return false;
        const cached = getAvatarCacheLib(String((p as any)?.id || ""));
        return !!String((cached as any)?.avatarUrl || (cached as any)?.avatarDataUrl || "").trim();
      });

      if (!needsRestore) return;
      setProfilesSafe((arr) => {
        let changed = false;
        const next = (arr || []).map((p: any) => {
          const hasAny =
            !!String((p as any)?.avatarUrl || "").trim() ||
            !!String((p as any)?.avatarDataUrl || "").trim();
          if (hasAny) return p;

          const cached = getAvatarCacheLib(String((p as any)?.id || ""));
          const rawCachedUrl = String((cached as any)?.avatarUrl || "").trim();
          const cUrl = rawCachedUrl.startsWith("blob:") ? "" : rawCachedUrl;
          const cData = String((cached as any)?.avatarDataUrl || "").trim();
          if (!cUrl && !cData) return p;

          changed = true;
          return {
            ...(p || {}),
            avatarUrl: cUrl || undefined,
            avatarDataUrl: cData || undefined,
            avatarUpdatedAt:
              typeof (cached as any)?.avatarUpdatedAt === "number"
                ? (cached as any).avatarUpdatedAt
                : Date.now(),
          };
        });
        return changed ? next : arr;
      });
    }, { timeoutMs: 8_000, fallbackDelayMs: 2_000 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, stableProfiles]);

  async function resetActiveStats() {
    if (!active?.id) return;

    const ok = window.confirm(
      "Réinitialiser TOUTES les statistiques locales de ce profil ? (X01, Training, etc.)"
    );
    if (!ok) return;

    try {
      // 1) Purge StatsLite / caches internes pour ce profil
      await purgeAllStatsForProfile(active.id);
      console.log("[Profiles] StatsLite purgées pour", active.id);
    } catch (e) {
      console.warn("[Profiles] purgeAllStatsForProfile error", e);
    }

    try {
      // 2) Purge entrée quick-stats locale (dc-quick-stats)
      const QUICK_KEY = "dc-quick-stats";
      const raw = localStorage.getItem(QUICK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          delete parsed[active.id];
          localStorage.setItem(QUICK_KEY, JSON.stringify(parsed));
        }
      }
    } catch (e) {
      console.warn("[Profiles] quick-stats reset error", e);
    }

    // 3) On force aussi le mini-cache UI à se vider pour ce profil
    setStatsMap((m) => {
      const copy = { ...m };
      delete copy[active.id];
      return copy;
    });

    alert("Statistiques locales de ce profil réinitialisées.");
  }

    // 🔁 Initialisation compte -> MON PROFIL (champs manquants uniquement).
    // Une fois renseigné dans MON PROFIL, aucun refresh auth / projection online
    // n'a le droit de remplacer identité, avatar ou préférences du joueur.
    React.useEffect(() => {
      if (!active || auth.status !== "signed_in") return;

      const pi = ((active as any).privateInfo || {}) as PrivateInfo;
      const patch: Partial<PrivateInfo> = {};
      const emailOnline = auth.user?.email?.trim().toLowerCase();
      if (emailOnline && !String(pi.email || "").trim()) patch.email = emailOnline;

      const remote: any = auth.profile || {};
      const fillIfMissing = (key: keyof PrivateInfo, value: any) => {
        if (value === undefined || value === null || String(value).trim() === "") return;
        const current = (pi as any)?.[key];
        if (current === undefined || current === null || String(current).trim() === "") {
          (patch as any)[key] = value;
        }
      };

      // Le pseudo public Supabase est `nickname/displayName`. `surname` est le
      // nom de famille et ne doit jamais redevenir le surnom du profil actif.
      fillIfMissing("nickname", remote?.nickname || remote?.displayName || remote?.display_name);
      fillIfMissing("country", remote?.country);
      fillIfMissing("firstName", remote?.firstName || remote?.first_name);
      fillIfMissing("lastName", remote?.lastName || remote?.last_name);
      fillIfMissing("birthDate", remote?.birthDate || remote?.birth_date);
      fillIfMissing("city", remote?.city);
      fillIfMissing("phone", remote?.phone);

      if (Object.keys(patch).length > 0) {
        patchActivePrivateInfo(patch);
      }
    }, [active?.id, auth.status, auth.user?.id, auth.user?.email]);

  // La langue/le thème déjà actifs dans l'application sont la source de vérité
  // pendant la session. Ouvrir simplement l'onglet PROFILS ne doit jamais faire
  // revenir l'application vers une vieille préférence stockée dans le profil.
  // Au contraire, on reflète ici le choix courant dans MON PROFIL.
  React.useEffect(() => {
    const activeId = String((active as any)?.id || "").trim();
    if (!activeId) return;

    const pi = ((active as any)?.privateInfo || {}) as PrivateInfo;
    const prefs = (((active as any)?.preferences || {}) as Partial<PrivateInfo>);
    const needsLangSync = pi.appLang !== lang || (prefs as any).appLang !== lang;
    const needsThemeSync = pi.appTheme !== themeId || (prefs as any).appTheme !== themeId;
    if (!needsLangSync && !needsThemeSync) return;

    update((state: any) => ({
      ...(state || {}),
      profiles: (Array.isArray(state?.profiles) ? state.profiles : []).map((profile: any) =>
        String(profile?.id || "") === activeId
          ? {
              ...(profile || {}),
              privateInfo: {
                ...((profile as any)?.privateInfo || {}),
                ...(needsLangSync ? { appLang: lang } : {}),
                ...(needsThemeSync ? { appTheme: themeId } : {}),
              },
              preferences: {
                ...((profile as any)?.preferences || {}),
                ...(needsLangSync ? { appLang: lang } : {}),
                ...(needsThemeSync ? { appTheme: themeId } : {}),
              },
            }
          : profile
      ),
    }));
  }, [active?.id, (active as any)?.privateInfo?.appLang, (active as any)?.privateInfo?.appTheme, (active as any)?.preferences?.appLang, (active as any)?.preferences?.appTheme, lang, themeId, update]);

  // Source unique pour la carte du profil actif : le StarRing et les mini-stats
  // doivent lire la même agrégation que la page Profils / StatsHub.
  // Avant, la couronne utilisait getBasicProfileStats() en lecture sync
  // alors que le bloc AVG3D utilisait useBasicStats() puis l'agrégat async :
  // résultat possible = mini-stats à 38.8 mais StarRing bloqué sur une vieille valeur
  // de cache (~5/6), donc une seule demi-étoile.
  const activeMiniStats = useBasicStats(
    active?.id ? String(active.id) : null,
    // MON PROFIL est une surface de premier niveau : on lance immédiatement la
    // même agrégation History/StatsHub que Home au lieu d'attendre le defer de
    // la section lourde. Le calcul profond reste lui-même planifié en idle.
    view === "me" && !!active?.id,
    active?.name,
    sportResolved,
    "immediate"
  );

  const activeAvg3D = React.useMemo<number | null>(() => {
    if (!active?.id) return null;
    const avg = Number(activeMiniStats?.avg3 ?? 0);
    return Number.isFinite(avg) ? Math.max(0, avg) : 0;
  }, [active?.id, activeMiniStats?.avg3]);

  const openAvatarCreator = React.useCallback(() => {
    go?.("avatar");
  }, [go]);

  // ✅ helper générique : patcher privateInfo de n’importe quel profil
  async function patchProfilePrivateInfo(id: string, patch: Partial<PrivateInfo>) {
    let nextStoreSnapshot: any = null;
    update((s: any) => {
      const nextProfiles = (Array.isArray(s?.profiles) ? s.profiles : []).map((p: any) =>
        p.id === id
          ? {
              ...(p || {}),
              ...(Object.prototype.hasOwnProperty.call(patch, "country") ? { country: String((patch as any).country || "").trim() || undefined } : {}),
              privateInfo: { ...((p as any)?.privateInfo || {}), ...patch },
            }
          : p
      );
      nextStoreSnapshot = { ...s, profiles: nextProfiles };
      return nextStoreSnapshot;
    });
    setProfilesSafe((arr) =>
      arr.map((p) =>
        p.id === id
          ? {
              ...(p as any),
              ...(Object.prototype.hasOwnProperty.call(patch, "country") ? { country: String((patch as any).country || "").trim() || undefined } : {}),
              privateInfo: {
                ...(p as any).privateInfo,
                ...patch,
              },
            }
          : p
      )
    );
    if (nextStoreSnapshot) scheduleProfilesPersist("profiles_privateInfo", nextStoreSnapshot, { cloud: false, delayMs: 5000 });
  }

  function patchActivePrivateInfo(patch: Record<string, any>) {
    if (!active) return;
    patchProfilePrivateInfo(active.id, patch as any);
  }

  // V17 — Répare une fois les anciens profils où `name` et
  // `privateInfo.nickname` ont divergé à cause des projections compte/NAS.
  // L'utilisateur continue d'éditer le surnom normalement : handlePrivateInfoSave
  // aligne déjà `name` et `nickname` lors d'une modification volontaire.
  React.useEffect(() => {
    if (auth.status !== "signed_in" || !active?.id) return;
    const canonicalName = String((active as any)?.name || "").trim();
    const privateNickname = String((active as any)?.privateInfo?.nickname || "").trim();
    if (!canonicalName || canonicalName === privateNickname) return;
    patchProfilePrivateInfo(String(active.id), { nickname: canonicalName } as any);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.status, (auth.user as any)?.id, active?.id, (active as any)?.name, (active as any)?.privateInfo?.nickname]);

  function patchActivePrefs(patch: Record<string, any>) {
    if (!active) return;
    const prefKeys = ["appLang", "appTheme", "favX01", "favDoubleOut", "ttsVoice", "sfxVolume"] as const;
    const prefsPatch: Record<string, any> = {};
    for (const key of prefKeys) {
      if (Object.prototype.hasOwnProperty.call(patch, key) && (patch as any)[key] !== undefined) {
        prefsPatch[key] = (patch as any)[key];
      }
    }
    if (!Object.keys(prefsPatch).length) return;

    let nextStoreSnapshot: any = null;
    update((s: any) => {
      const nextProfiles = (Array.isArray(s?.profiles) ? s.profiles : []).map((p: any) =>
        p?.id === active.id
          ? {
              ...(p || {}),
              preferences: {
                ...((p as any)?.preferences || {}),
                ...prefsPatch,
              },
            }
          : p
      );
      nextStoreSnapshot = { ...s, profiles: nextProfiles };
      return nextStoreSnapshot;
    });

    setProfilesSafe((arr) =>
      arr.map((p: any) =>
        p?.id === active.id
          ? {
              ...(p || {}),
              preferences: {
                ...((p as any)?.preferences || {}),
                ...prefsPatch,
              },
            }
          : p
      )
    );

    if (nextStoreSnapshot) {
      scheduleProfilesPersist("profiles_prefs", nextStoreSnapshot, { cloud: false, delayMs: 5000 });
    }
  }

  async function handlePrivateInfoSave(patch: PrivateInfo) {
    if (!active) return;

    // V134 — révision explicite de l'identité choisie par l'utilisateur. Elle
    // est écrite LOCAL-FIRST avant tout appel réseau, afin qu'une panne Supabase
    // ne puisse plus faire repasser un ancien nickname distant devant MON PROFIL.
    const identityUpdatedAt = Date.now();
    const localPatch = {
      ...(patch as any),
      identityUpdatedAt,
      password: "",
    } as PrivateInfo;

    // ✅ IMPORTANT: on persiste AUSSI en local, immédiatement, avec un snapshot complet
    // + on prépare un seed complet pour le snapshot cloud (évite de flusher un store "ancien")
    const nextProfiles = (profiles || []).map((p: any) =>
      p?.id === active.id
        ? {
            ...(p || {}),
            privateInfo: {
              ...((p as any)?.privateInfo || {}),
              ...(localPatch as any),
            },
            preferences: {
              ...((p as any)?.preferences || {}),
              appLang: (localPatch as any).appLang ?? (p as any)?.preferences?.appLang,
              appTheme: (localPatch as any).appTheme ?? (p as any)?.preferences?.appTheme,
              favX01: (localPatch as any).favX01 ?? (p as any)?.preferences?.favX01,
              favDoubleOut: (localPatch as any).favDoubleOut ?? (p as any)?.preferences?.favDoubleOut,
              ttsVoice: (localPatch as any).ttsVoice ?? (p as any)?.preferences?.ttsVoice,
              sfxVolume: (localPatch as any).sfxVolume ?? (p as any)?.preferences?.sfxVolume,
            },
            // si nickname changé, on aligne aussi name (UI)
            name:
              patch.nickname && String(patch.nickname).trim()
                ? String(patch.nickname).trim()
                : (p as any).name,
          }
        : p
    );

    const nextStoreLocal = { ...(store as any), profiles: nextProfiles };
    update(() => nextStoreLocal);
    setProfilesSafe(() => nextProfiles as any);
    scheduleProfilesPersist("profile_save_local", nextStoreLocal as any, { cloud: false, delayMs: 5000 });

    // La préférence "Langue préférée" du profil doit piloter la même source
    // que Réglages > Langues. Avant ce patch, elle était seulement stockée
    // dans le profil : l'UI restait donc en français alors que le sélecteur
    // affichait EN/ES.
    const requestedLang = String((localPatch as any).appLang || "").trim().toLowerCase() as Lang;
    if (requestedLang && requestedLang !== lang) {
      setLang(requestedLang);
    }

    // Même cohérence pour le thème préféré : on applique la préférence globale
    // au moment où l'utilisateur valide le formulaire.
    const requestedTheme = String((localPatch as any).appTheme || "").trim() as ThemeId;
    if (requestedTheme && requestedTheme !== themeId && THEMES.some((th) => th.id === requestedTheme)) {
      setThemeId(requestedTheme);
    }

    if (patch.nickname && patch.nickname.trim() && patch.nickname !== active.name) {
      renameProfile(active.id, patch.nickname.trim());
    }

    if (auth.status === "signed_in") {
      try {
        const remotePrivateInfo = {
          ...(((auth as any)?.profile?.privateInfo || (auth as any)?.profile?.private_info || {}) as Record<string, any>),
        };
        const remotePreferences = {
          ...(((auth as any)?.profile?.preferences || {}) as Record<string, any>),
        };
        const accountUid = currentAuthUserId();
        const canonicalLocalProfileId = String(
          remotePrivateInfo?.canonicalLocalProfileId ||
          remotePrivateInfo?.canonicalProfileId ||
          active?.id ||
          ""
        ).trim();
        const savedProfile = await (await getOnlineApi()).updateProfile({
          nickname: patch.nickname?.trim() || undefined,
          displayName: patch.nickname?.trim() || active.name || undefined,
          // `surname` est un champ nom de famille legacy. Il ne doit surtout
          // pas recevoir le pseudo public : cette confusion pouvait recréer
          // Perrin/Ninja différemment suivant l'appareil.
          surname: patch.lastName?.trim() || undefined,
          country: patch.country?.trim() || undefined,
          city: patch.city?.trim() || undefined,
          firstName: patch.firstName?.trim() || undefined,
          lastName: patch.lastName?.trim() || undefined,
          birthDate: patch.birthDate?.trim() || undefined,
          email: patch.email?.trim() || undefined,
          phone: patch.phone?.trim() || undefined,
          preferences: {
            ...remotePreferences,
            appLang: patch.appLang,
            appTheme: patch.appTheme,
            favX01: patch.favX01,
            favDoubleOut: patch.favDoubleOut,
            ttsVoice: patch.ttsVoice,
            sfxVolume: patch.sfxVolume,
          },
          privateInfo: {
            // Ne jamais détruire les métadonnées techniques du compte lorsqu'on
            // enregistre simplement le formulaire MON PROFIL.
            ...remotePrivateInfo,
            nickname: patch.nickname?.trim() || undefined,
            firstName: patch.firstName?.trim() || undefined,
            lastName: patch.lastName?.trim() || undefined,
            birthDate: patch.birthDate?.trim() || undefined,
            country: patch.country?.trim() || undefined,
            city: patch.city?.trim() || undefined,
            email: patch.email?.trim() || undefined,
            phone: patch.phone?.trim() || undefined,
            appLang: patch.appLang,
            appTheme: patch.appTheme,
            favX01: patch.favX01,
            favDoubleOut: patch.favDoubleOut,
            ttsVoice: patch.ttsVoice,
            sfxVolume: patch.sfxVolume,
            identityUpdatedAt,
            canonicalLocalProfileId: canonicalLocalProfileId || undefined,
            onlineUserId: accountUid || remotePrivateInfo?.onlineUserId || undefined,
            accountUserId: accountUid || remotePrivateInfo?.accountUserId || undefined,
          },
        });

        if (patch.password && String(patch.password).trim()) {
          await (await getOnlineApi()).changePassword(String(patch.password));
        }

        try {
          const prefsSaved = ((savedProfile as any)?.preferences || {}) as Partial<PrivateInfo>;
          const privateInfoSaved = ((savedProfile as any)?.privateInfo || {}) as Partial<PrivateInfo>;
          const syncPatch: Partial<PrivateInfo> = {};
          for (const key of ["appLang","appTheme","favX01","favDoubleOut","ttsVoice","sfxVolume"] as const) {
            const nextVal = (privateInfoSaved as any)?.[key] ?? (prefsSaved as any)?.[key];
            if (nextVal !== undefined) (syncPatch as any)[key] = nextVal;
          }
          if (Object.keys(syncPatch).length) {
            patchActivePrivateInfo(syncPatch as any);
            patchActivePrefs(syncPatch as any);
          }
        } catch {}

        setToast({
          type: "success",
          message: patch.password
            ? pickLegacyLocalizedText(requestedLang, "Données et mot de passe sauvegardés", "Data and password saved", "Datos y contraseña guardados")
            : pickLegacyLocalizedText(requestedLang, "Données sauvegardées", "Data saved", "Datos guardados"),
        });

        try {
          await (auth as any)?.refresh?.();
        } catch {}

        const nextProfilesNoPassword = nextProfiles.map((p: any) => ({
          ...(p || {}),
          privateInfo: {
            ...((p as any)?.privateInfo || {}),
            ...(p?.id === active.id ? { ...patch, password: "" } : {}),
          },
          preferences: {
            ...((p as any)?.preferences || {}),
            ...(p?.id === active.id
              ? {
                  appLang: patch.appLang,
                  appTheme: patch.appTheme,
                  favX01: patch.favX01,
                  favDoubleOut: patch.favDoubleOut,
                  ttsVoice: patch.ttsVoice,
                  sfxVolume: patch.sfxVolume,
                }
              : {}),
          },
        }));
        scheduleProfilesPersist("profile_save", { ...(store as any), profiles: nextProfilesNoPassword }, { cloud: false, delayMs: 6000 });
      } catch (err) {
        console.warn("[profiles] updateProfile online error:", err);
        const message = err instanceof Error ? err.message : "Erreur de sauvegarde";
        const authBridgeMismatch = /non authentifi|reconnecte|not authenticated|auth session/i.test(message);

        // Le formulaire est déjà sauvegardé localement avant la synchro distante.
        // Une session NAS / bridge peut être affichée "connectée" par useAuthOnline
        // alors que le SDK Supabase n'a pas encore sa session navigateur. Dans ce
        // cas on ne bloque plus les préférences (langue/thème) avec un faux échec.
        if (authBridgeMismatch) {
          try { await (auth as any)?.refresh?.(); } catch {}
          setToast({
            type: "success",
            message: pickLegacyLocalizedText(
              requestedLang,
              "Préférences enregistrées sur cet appareil. La synchro compte sera retentée après actualisation de la session.",
              "Preferences saved on this device. Account sync will retry after session refresh.",
              "Preferencias guardadas en este dispositivo. La sincronización de la cuenta se reintentará tras actualizar la sesión.",
            ),
          });
        } else {
          setToast({
            type: "error",
            message,
          });
        }
      }
    }
  }

  const onlineStatusForUi: "online" | "away" | "offline" =
    auth.status === "signed_in"
      ? (selfStatus as "online" | "away" | "offline")
      : "offline";

  const mePanelScope = JSON.stringify([view, active?.id, auth.status, auth.user?.id, forceAuth]);
  const openMePanel = React.useCallback((kind: "identities" | "matchConnect") => setMePanel({ kind, scope: mePanelScope }), [mePanelScope]);
  const visibleMePanel = mePanel?.scope === mePanelScope ? mePanel.kind : null;

  // Close the floating account panel when leaving MON PROFIL or changing account/profile.
  React.useEffect(() => {
    setMePanel(null);
  }, [view, active?.id, auth.status, auth.user?.id, forceAuth]);

  async function handleQuit() {
    setActiveProfile(null);
    try {
      await auth.logout();
    } catch (err) {
      console.warn("[profiles] online logout error:", err);
    }
  }

  return (
    <>
      {/* Shimmer du nom de profil (utilise profileHeaderCss) */}
      <style
        dangerouslySetInnerHTML={{
          __html: profileHeaderCss,
        }}
      />

      {/* CSS layout apb + boutons actions */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
          .apb { display:flex; gap:14px; align-items:center; flex-wrap:wrap; }
          .apb__info { display:flex; flex-direction:column; align-items:flex-start; text-align:left; flex:1 1 200px; min-width:0; max-width:100%; }

          /* Barre locale MON PROFIL : six icônes BottomNav sur toute la carte. */
          .apb__actions {
            display:grid;
            grid-template-columns:repeat(6,minmax(0,1fr));
            align-items:stretch;
            flex:0 0 100%;
            width:100%;
            min-width:0;
            gap:3px;
            box-sizing:border-box;
            padding:5px 2px;
            border-radius:14px;
          }
          .apb__action:focus-visible { outline:2px solid currentColor; outline-offset:1px; }
          .apb__action:disabled { opacity:.45; cursor:not-allowed; }

          /* Boutons actions profils locaux : une seule ligne centrée */
          .local-actions {
            display:flex;
            justify-content:center;
            align-items:center;
            width:100%;
            gap:12px;
            margin-top:10px;
            margin-bottom:10px;
            flex-wrap:nowrap;
          }

          @media (max-width: 600px){
            .apb { flex-direction:column; align-items:center; }
            .apb__info { flex:0 0 auto; width:100%; align-items:center !important; text-align:center !important; }
            .apb__actions { flex:0 0 auto; }
            .local-actions {
              justify-content:center !important;
              flex-wrap:wrap;
            }
          }
        `,
        }}
      />

      <div
        ref={profilesPageRef}
        className={`container msc-profiles-page${view === "menu" ? " msc-profiles-page--menu" : " msc-profiles-page--subview msc-landscape-page-shell msc-profiles-subview-layout"}`}
        style={{
          width: "100%",
          maxWidth: 760,
          boxSizing: "border-box",
          background: theme.pageBackground || theme.bg,
          backgroundAttachment: theme.pageBackground ? "fixed" : undefined,
          backgroundPosition: "center top",
          backgroundSize: "cover",
          color: theme.text,
          overflowX: "hidden",
        }}
      >
        {view === "menu" ? (
  <>
  <ProfilesMenuView
    go={go}
    sport={sportResolved}
    onSelectMe={() => openView("me")}
    onSelectLocals={() => openView("locals")}
    onSelectFriends={() => openView("friends")}
    onSelectAvatarGallery={() => {
      avatarGalleryEntryRef.current = "menu";
      avatarGallerySectionRef.current = sportResolved === "darts" ? "cards" : "avatars";
      openView("avatarGallery");
    }}
            onSelectDartSets={() => openView("dartsets")}
            onSelectKids={sportResolved === "darts" && go ? () => go("kids", { origin: "profiles" }) : undefined}
          />
          </>
        ) : (
          <>
            {view === "friends" || view === "me" || view === "avatarGallery" ? (
              <div
                className="msc-landscape-header msc-profiles-subview-header"
                style={{
                  width: "calc(100% + 32px)",
                  maxWidth: "calc(100% + 32px)",
                  marginInline: -16,
                  marginBottom: 10,
                  boxSizing: "border-box",
                }}
              >
                <TopTicker
                  src={view === "friends"
                    ? (lang === "fr" ? tickerAmis : tickerFriends)
                    : view === "me"
                      ? (lang === "fr" ? tickerMonProfil : tickerMyProfile)
                      : (lang === "fr" ? tickerGalerie : tickerGallery)}
                  alt={view === "friends"
                    ? (pickLegacyLocalizedText(lang, "Amis", "Friends", "Amigos"))
                    : view === "me"
                      ? (pickLegacyLocalizedText(lang, "Mon profil", "My profile", "Mi perfil"))
                      : (pickLegacyLocalizedText(lang, "Galerie", "Gallery", "Galería"))}
                  maxWidth="100%"
                  marginBottom={0}
                  startSlot={
                    <BackDot
                      size={42}
                      title={pickLegacyLocalizedText(lang, "Retour à la page précédente", "Back to the previous page", "Volver a la página anterior")}
                      onClick={() => {
                        if (returnTo?.tab && go) {
                          go(returnTo.tab, returnTo.params);
                          return;
                        }
                        if (view === "avatarGallery" && avatarGalleryEntryRef.current === "me") {
                          openView("me");
                          return;
                        }
                        openView("menu");
                      }}
                    />
                  }
                  endSlot={
                    <InfoDot
                      size={42}
                      title={view === "friends"
                        ? (pickLegacyLocalizedText(lang, "Informations sur la page Amis", "Friends page information", "Información sobre la página Amigos"))
                        : view === "me"
                          ? (pickLegacyLocalizedText(lang, "Informations sur la page Mon profil", "My profile page information", "Información sobre la página Mi perfil"))
                          : (pickLegacyLocalizedText(lang, "Informations sur la page Galerie", "Gallery page information", "Información sobre la página Galería"))}
                      content={
                        view === "friends"
                          ? (pickLegacyLocalizedText(lang, "Cette page affiche les amis synchronisés avec ton compte Online.\n\n• Consulte leur statut de présence.\n• Retrouve leurs principales statistiques de jeu.\n• Utilise « Recharger » pour actualiser la liste et les informations.", "This page shows the friends synchronized with your Online account.\n\n• Check their current presence status.\n• View their main game statistics.\n• Use “Reload” to refresh the list and its information.", "Esta página muestra los amigos sincronizados con tu cuenta Online.\n\n• Consulta su estado de presencia.\n• Revisa sus principales estadísticas de juego.\n• Usa «Recargar» para actualizar la lista y la información."))
                          : view === "me"
                            ? (pickLegacyLocalizedText(lang, "Cette page affiche ton profil actif synchronisé avec ton compte.\n\n• Consulte ton avatar, ton statut et tes statistiques principales.\n• Modifie tes informations personnelles.\n• Accède rapidement à l'édition, aux statistiques et aux réglages liés à ton profil.", "This page shows your active profile synchronized with your account.\n\n• View your avatar, status and key statistics.\n• Edit your personal information.\n• Quickly access editing, statistics and profile-related settings.", "Esta página muestra tu perfil activo sincronizado con tu cuenta.\n\n• Consulta tu avatar, estado y estadísticas principales.\n• Modifica tu información personal.\n• Accede rápidamente a la edición, las estadísticas y los ajustes del perfil."))
                            : sportResolved !== "darts" ? pickLegacyLocalizedText(lang,"Retrouve les avatars et logos enregistrés pour ce compte.","See the avatars and logos saved for this account.","Consulta los avatares y logotipos guardados para esta cuenta.") : (pickLegacyLocalizedText(lang, "Cette page regroupe deux espaces : la collection de cartes à débloquer du profil actif et la galerie médias du compte.\n\n• CARTES : relève les défis AWENA et Darts Firefighter, suis chaque jauge et débloque définitivement les cartes pour le profil actif.\n• AVATARS & LOGOS : retrouve les avatars IA, profils locaux, bots CPU, teams et l’avatar du profil actif.\n• Les cartes déjà obtenues restent débloquées même si les statistiques évoluent ensuite.", "This page contains two spaces: the active profile’s unlockable card collection and the account media gallery.\n\n• CARDS: complete AWENA and Darts Firefighter challenges, track each progress bar and permanently unlock cards for the active profile.\n• AVATARS & LOGOS: browse AI avatars, local profiles, CPU bots, teams and the active profile avatar.\n• Cards already earned stay unlocked even if statistics change later.", "Esta página reúne dos espacios: la colección de cartas desbloqueables del perfil activo y la galería multimedia de la cuenta.\n\n• CARTAS: completa desafíos de AWENA y Darts Firefighter, sigue cada progreso y desbloquea las cartas de forma permanente para el perfil activo.\n• AVATARES Y LOGOS: encuentra avatares IA, perfiles locales, bots CPU, equipos y el avatar del perfil activo.\n• Las cartas obtenidas permanecen desbloqueadas aunque las estadísticas cambien después."))
                      }
                    />
                  }
                />
              </div>
            ) : (
              <div
                className="msc-landscape-header msc-profiles-subview-header"
                style={{
                  width: "100%",
                  maxWidth: "100%",
                  boxSizing: "border-box",
                  marginBottom: view === "locals" ? 2 : 10,
                  position: "relative",
                  minHeight: view === "dartsets" || view === "locals" ? 92 : 40,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: view === "dartsets" || view === "locals" ? "center" : "flex-start",
                  overflow: view === "dartsets" || view === "locals" ? "visible" : undefined,
                }}
              >
                <div
                  style={{
                    position: view === "dartsets" || view === "locals" ? "absolute" : "relative",
                    left: view === "dartsets" || view === "locals" ? 0 : undefined,
                    top: view === "dartsets" || view === "locals" ? "50%" : undefined,
                    transform: view === "dartsets" || view === "locals" ? "translateY(-50%)" : undefined,
                    zIndex: 3,
                  }}
                >
                  <BackDot
                    size={36}
                    title={t("profiles.menu.back", "Retour au menu Profils")}
                    onClick={() => openView("menu")}
                  />
                </div>

                {sportResolved === "darts" && view === "dartsets" && (
                  <div
                    style={{
                      width: "min(100%, calc(100vw - 72px), 560px)",
                      height: "clamp(40px, 11vw, 48px)",
                      borderRadius: 16,
                      border: `1px solid ${primary}88`,
                      background:
                        "linear-gradient(90deg, rgba(4,6,14,.96), rgba(18,22,36,.92), rgba(4,6,14,.96))",
                      boxShadow: `0 0 18px ${primary}44, inset 0 0 18px rgba(255,255,255,.035)`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      overflow: "hidden",
                      padding: 0,
                      marginInline: "auto",
                    }}
                  >
                    <img
                      src={tickerDartsets}
                      alt="Set of darts"
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        display: "block",
                      }}
                    />
                  </div>
                )}

                {view === "locals" && (
                  <TopTicker
                    src={lang === "fr" ? tickerProfilesLocaux : tickerLocalProfiles}
                    alt={t("profiles.locals.title", "Profils locaux")}
                    maxWidth="min(100%, calc(100vw - 72px), 560px)"
                    marginBottom={0}
                  />
                )}
              </div>
            )}

            <section className="msc-landscape-primary msc-profiles-subview-primary">
            <PageAdBanner
              placement="profiles"
              // Même surface native pour tous les sous-menus Profils : changer
              // la clé à chaque clic démontait/recréait l'AdView Android et pouvait
              // provoquer un pic de layout/réseau pendant la navigation.
              slotKey="page-profiles-under-header"
            />

            {view === "locals" && (
              <Card compact>
                <div className="msc-profiles-locals-side-tabs" style={{ display: "grid", gap: 10 }}>
                  <LocalSectionTab
                    active={localsSectionLandscape === "create"}
                    label="Créer"
                    accent={primary}
                    onClick={() => setLocalsSectionLandscape("create")}
                  />
                  <LocalSectionTab
                    active={localsSectionLandscape === "list"}
                    label="Liste"
                    accent={primary}
                    onClick={() => setLocalsSectionLandscape("list")}
                  />
                  <LocalSectionTab
                    active={localsSectionLandscape === "associate"}
                    label="Associer"
                    accent={primary}
                    onClick={() => {
                      setLocalsSectionLandscape("associate");
                      void openLocalAssociations();
                    }}
                  />
                </div>
                {localsSectionLandscape === "list" && <div ref={setLocalFiltersHost} />}
              </Card>
            )}

            {view === "me" && (
              <>
                <Card>
  {active && !forceAuth ? (
    <MemoActiveProfileBlock
      key={`${(active as any)?.id || "active"}-${(active as any)?.avatarUpdatedAt || 0}-${firstStringChunk((active as any)?.avatarUrl, 48)}-${firstStringChunk((active as any)?.avatarDataUrl, 48)}`}
      selfStatus={onlineStatusForUi}
      active={active}
      activeAvg3D={activeAvg3D}
      activeStats={activeMiniStats}
      onToggleAway={() => {
        if (auth.status !== "signed_in") return;
        update((s) => ({
          ...s,
          selfStatus:
            s.selfStatus === "away"
              ? ("online" as const)
              : ("away" as const),
        }));
      }}
      onQuit={handleQuit}
      onEdit={async (n, f) => {
        if (n && n !== active.name) await renameProfile(active.id, n);
      
        if (f) {
          // ✅ C’EST LA SEULE SOURCE : changeAvatar gère preview locale + upload online + URL publique
          await changeAvatar(active.id, f);
        }
      }}
      onOpenAvatarGallery={() => {
        avatarGalleryEntryRef.current = "me";
        avatarGallerySectionRef.current = "avatars";
        openView("avatarGallery");
      }}
      onOpenStats={() => {
        if (!active?.id) return;
        go?.("statsHub", {
          tab: "stats",
          mode: "active",
          initialPlayerId: active.id,
          playerId: active.id,
          initialStatsSubTab: "dashboard",
        });
      }}
      onOpenPerfectSegments={sportResolved === "darts" && go ? ()=>go("perfect_segments",{profileId:active.id,returnTo:"profile"}) : undefined}
      onResetStats={resetActiveStats}
      onOpenPanel={openMePanel}
      canOpenIdentities={auth.status === "signed_in"}
      canChangeStatus={auth.status === "signed_in"}
      onSyncProfile={async () => {
        try {
          await markNasDirtySafe("profiles_manual_sync_from_card");
          setToast({ type: "success", message: "Synchronisation demandée" });
        } catch {
          setToast({ type: "error", message: "Erreur de synchronisation" });
        }
      }}
      onPullProfile={async () => {
        setToast({ type: "success", message: "Profil local déjà chargé" });
      }}
    />
  ) : auth.status === "signed_in" && !forceAuth ? (
    <div style={{ display: "grid", gap: 10, padding: 14 }}>
      <div style={{ fontWeight: 900, color: theme.primary, fontSize: 16 }}>
        {t("profiles.account.recovering.title", "Récupération de ton profil connecté")}
      </div>
      <div className="subtitle" style={{ color: theme.textSoft, lineHeight: 1.45 }}>
        {t(
          "profiles.account.recovering.subtitle",
          "Ton compte est bien connecté. MULTISPORTS SCORING rattache automatiquement le bon profil joueur et ses données locales."
        )}
      </div>
      <button type="button" className="btn sm" onClick={() => openMePanel("identities")}>
        {t("profiles.officialIdentities.title", "Identités sportives officielles")}
      </button>
    </div>
  ) : (
    <UnifiedAuthBlock
      profiles={stableProfiles as any}
      onConnect={(id) => {
        setActiveProfile(id);
        if (returnTo?.tab && go) go(returnTo.tab, returnTo.params);
      }}
      onCreate={addProfile}
      onHydrateProfile={(id, patch) => patchProfilePrivateInfo(id, patch)}
      autoFocusCreate={autoCreateFlag}
    />
  )}
</Card>

              </>
            )}
            </section>

            <aside className="msc-landscape-secondary msc-profiles-subview-secondary">
            {view === "me" && (
                <Card
                  title={t(
                    "profiles.private.title",
                    "Informations personnelles"
                  )}
                >
                  {meHeavyReady ? (
                    <MemoPrivateInfoBlock
                      active={active}
                      onPatch={patchActivePrivateInfo}
                      onSave={handlePrivateInfoSave}
                      onSync={async (full) => {
                        try {
                          await handlePrivateInfoSave(full);
                          setToast({ type: "success", message: "Synchronisation envoyée" });
                        } catch {
                          setToast({ type: "error", message: "Erreur de synchronisation" });
                        }
                      }}
                      onPull={async () => {
                        setToast({ type: "success", message: "Les données locales sont déjà actives sur cet écran" });
                      }}
                    />
                  ) : (
                    <HeavySectionPlaceholder minHeight={540} />
                  )}

                </Card>
            )}

            {view === "locals" && (
              <Card compact>
                <LocalProfilesRefonte
                  profiles={stableProfiles as any}
                  activeProfileId={activeProfileId}
                  accountUserId={currentAuthUserId()}
                  onCreate={(name, file, privateInfo) => {
                    const cachedAuth = readCachedAuthUser();
                    const onboardingUid = readPendingOnboardingUserId();
                    const onlineUid = String(auth.user?.id || onboardingUid || cachedAuth.id || "").trim();
                    const onlineEmail = String((auth.user as any)?.email || cachedAuth.email || "").trim();
                    const shouldLinkOnline = !!(nasProfileOnboarding && onlineUid);
                    return addProfile(
                      name,
                      file,
                      shouldLinkOnline
                        ? {
                            ...(privateInfo || {}),
                            onlineUserId: onlineUid,
                            onlineEmail,
                            accountProvider: "public_or_invite_bridge",
                          }
                        : privateInfo
                    );
                  }}
                  onRename={renameProfile}
                  onPatchPrivateInfo={patchProfilePrivateInfo}
                  onAvatar={changeAvatar}
                  onDelete={delProfile}
                  onOpenAvatarCreator={openAvatarCreator}
                  onlineFriends={friends}
                  profileFriendLinks={profileFriendLinks}
                  profileFriendLinksLoading={profileFriendLinksLoading}
                  profileFriendLinksError={profileFriendLinksError}
                  onOpenAssociations={openLocalAssociations}
                  onRefreshAssociations={openLocalAssociations}
                  onRespondProfileFriendLink={respondToProfileFriendLink}
                  onLinkFriend={linkLocalProfileToFriend}
                  onRecoverFriendLink={recoverLocalProfileFriendLink}
                  onSyncLinkedStats={handleManualLinkedProfileStatsSync}
                  onOpenPerfectSegments={sportResolved === "darts" && go ? (profileId:string)=>go("perfect_segments",{profileId,returnTo:"localProfile"}) : undefined}
                  onboardingMode={nasProfileOnboarding}
                  autoFocusCreate={nasProfileOnboarding || autoCreateFlag}
                  deferHeavy={!localsHeavyReady || restoreBusy}
                  section={localsSectionLandscape}
                  onSectionChange={setLocalsSectionLandscape}
                  hideSectionTabs
                  filtersHost={localFiltersHost}
                />
              </Card>
            )}

            {view === "avatarGallery" && (
              <Card title={t("profiles.avatarGallery.title", "GALERIE")}>
                {avatarGalleryHeavyReady && !restoreBusy ? (
                  <GalleryHubPanel
                    items={avatarGalleryItems}
                    profiles={(stableProfiles as any[]).filter((p: any) => !!p && !isMirrorProfile(p))}
                    bots={loadBots() as any[]}
                    activeProfileId={String(activeProfileId || "")}
                    onRefresh={refreshAvatarGallery}
                    onApplyToActive={(item) => applyGalleryAvatarToProfile(String(activeProfileId || ""), item)}
                    onApplyToProfile={applyGalleryAvatarToProfile}
                    onApplyToBot={applyGalleryAvatarToBot}
                    onDeleteItem={deleteGalleryItem}
                    onPersistCollectibleUnlocks={persistCollectibleUnlocks}
                    initialSection={avatarGallerySectionRef.current}
                  />
                ) : (
                  <HeavySectionPlaceholder minHeight={360} />
                )}
              </Card>
            )}

            {sportResolved === "darts" && view === "dartsets" && (
              <Card>
                <div style={{ width: "100%", maxWidth: "100%", boxSizing: "border-box", display: "grid", gap: 10, overflow: "hidden" }}>
                  {dartsetsHeavyReady && !restoreBusy && selectedDartsetsProfile ? (
                    <DartSetsPanel
                      profile={selectedDartsetsProfile as any}
                      availableProfiles={dartSetOwners as any}
                      showAllOwners
                    />
                  ) : (
                    <HeavySectionPlaceholder minHeight={260} />
                  )}
                </div>
              </Card>
            )}

            {sportResolved !== "bowling" && view === "friends" && (
              <Card>
                <FriendsMergedBlock friends={friends} loading={onlineProfileFriendsLoading} error={onlineProfileFriendsError} onRefresh={refreshProfileOnlineFriends} />
              </Card>
            )}
            </aside>
          </>
        )}
      </div>

      {view === "me" && !forceAuth && visibleMePanel === "identities" && auth.status === "signed_in" && (
        <FloatingProfileChoices title={t("profiles.officialIdentities.title", "Identités sportives officielles")} accent={primary} onClose={() => setMePanel(null)}>
          <SportIdentityPanel embedded />
        </FloatingProfileChoices>
      )}
      {view === "me" && !forceAuth && visibleMePanel === "matchConnect" && active && (
        <FloatingProfileChoices title="MSS MATCH CONNECT" accent={primary} onClose={() => setMePanel(null)}>
          <ExternalAccountsPanel
            embedded
            key={String(active.id)}
            profileId={String(active.id)}
            bridgeOwnerId={auth.status === "signed_in" ? String(auth.user?.id || "") : undefined}
            onRestore={go ? ()=>{setMePanel(null);go("storage_vault");} : undefined}
            profiles={(stableProfilesBase as any[]).filter(p=>p?.id&&!p.isBot&&!isMirrorProfile(p)).map(p=>({id:String(p.id),name:String(p.name||p.displayName||p.id)}))}
            ownerId={auth.status === "signed_in" && isLinkedOnlineProfile(active) ? String((auth.user as any)?.id || "") : undefined}
            accounts={(active as any)?.privateInfo?.matchConnectAccounts}
            onSave={async accounts => { await patchProfilePrivateInfo(String(active.id), { matchConnectAccounts: accounts }); }}
          />
        </FloatingProfileChoices>
      )}

      {toast && (
        <SaveToast type={toast.type} message={toast.message} onClose={() => setToast(null)} />
      )}
    </>
  );
}

/* ================================
   Vue MENU PROFILS
================================ */

function ProfilesMenuView({
  go,
  sport,
  onSelectMe,
  onSelectLocals,
  onSelectFriends,
  onSelectDartSets,
  onSelectAvatarGallery,
  onSelectKids,
  avatarGalleryCount = 0,
}: {
  go?: (tab: any, params?: any) => void;
  sport?: "darts" | "petanque" | string;
  onSelectMe: () => void;
  onSelectLocals: () => void;
  onSelectFriends: () => void;
  onSelectDartSets: () => void;
  onSelectAvatarGallery: () => void;
  onSelectKids?: () => void;
  avatarGalleryCount?: number;
}) {
  const kidsVisible = useKidsVisible();
  const { theme } = useTheme();

  // ✅ FIX build: évite le conflit "Identifier 'sport' has already been declared"
  // (prop `sport` + hook `useSport()`)
  const { sport: sportCtx } = useSport();
  const sportResolved = (sportCtx as any) || sport;
  const sportKey = String(sportResolved || "").toLowerCase();
  const isBabyFoot = sportKey.includes("babyfoot") || sportKey.includes("baby-foot") || sportKey.includes("baby_foot");
  const isDarts = sportKey.includes("darts");
  const isOutdoorPerf = ["running", "trail", "walking", "hiking", "cycling", "mtb", "bmx", "roller"].some((key) => sportKey.includes(key));
  const isFitPerf = sportKey.includes("fit");
  const supportsTeams = isDarts || isBabyFoot || sportKey.includes("petanque") || sportKey.includes("football") || sportKey === "foot" || sportKey.includes("pingpong");
  const { t, lang } = useLang();
  const primary = theme.primary;
  const outdoorProfileLabel = sportKey.includes("trail") ? "TRAIL" : sportKey.includes("walking") ? pickLegacyLocalizedText(lang, "MARCHE", "WALKING", "MARCHA") : sportKey.includes("hiking") ? pickLegacyLocalizedText(lang, "RANDONNÉE", "HIKING", "SENDERISMO") : sportKey.includes("cycling") ? pickLegacyLocalizedText(lang, "VÉLO", "CYCLING", "CICLISMO") : sportKey.includes("mtb") ? "VTT" : sportKey.includes("bmx") ? "BMX" : sportKey.includes("roller") ? "ROLLER" : "RUNNING PERF";
  const contextualProfileTitle = isOutdoorPerf
    ? `${outdoorProfileLabel} · ${pickLegacyLocalizedText(lang, "PROFIL", "PROFILE", "PERFIL")}`
    : isFitPerf
      ? `FIT PERF · ${pickLegacyLocalizedText(lang, "PROFIL", "PROFILE", "PERFIL")}`
      : t("profiles.menu.title", "PROFILS");
  const contextualProfileSubtitle = isOutdoorPerf
    ? pickLegacyLocalizedText(lang, "Tes sorties, tes parcours et tes partenaires d'abord. Le compte et l'avatar restent accessibles plus bas.", "Your activities, routes and partners first. Account and avatar tools remain available below.", "Tus salidas, rutas y compañeros primero. La cuenta y el avatar siguen disponibles más abajo.")
    : isFitPerf
      ? pickLegacyLocalizedText(lang, "Tes séances, ta progression et ton programme FIT PERF d'abord.", "Your workouts, progress and FIT PERF program first.", "Tus sesiones, progreso y programa FIT PERF primero.")
      : t("profiles.menu.subtitle", "Gère ton avatar, ton profil connecté, tes amis, les profils locaux et tes BOTS.");

  const CardBtn: React.FC<{
    title: string;
    subtitle: string;
    onClick?: () => void;
    badge?: string;
    disabled?: boolean;
  }> = ({ title, subtitle, onClick, badge, disabled }) => (
    <button
      className="card dc-postapoc-menu-card"
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      style={{
        width: "100%",
        textAlign: "left",
        borderRadius: 18,
        padding: 14,
        marginBottom: 10,
        border: `1px solid ${theme.borderSoft}`,
        background: (theme as any).cardBackground || theme.card,
        boxShadow: "0 16px 32px rgba(0,0,0,.40)",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        opacity: disabled ? 0.6 : 1,
        cursor: disabled ? "default" : "pointer",
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontWeight: 800,
            letterSpacing: 0.6,
            fontSize: 14,
            color: primary,
          }}
        >
          {title}
        </div>
        <div
          className="subtitle"
          style={{
            fontSize: 12,
            marginTop: 4,
            color: theme.textSoft,
          }}
        >
          {subtitle}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          gap: 6,
          marginLeft: 12,
        }}
      >
        {badge && (
          <span
            style={{
              fontSize: 10,
              padding: "3px 8px",
              borderRadius: 999,
              background: `${primary}22`,
              border: `1px solid ${primary}88`,
              color: primary,
              fontWeight: 700,
            }}
          >
            {badge}
          </span>
        )}
        <span
          aria-hidden
          style={{
            fontSize: 18,
            lineHeight: 1,
            opacity: 0.7,
          }}
        >
          ▸
        </span>
      </div>
    </button>
  );

  return (
    <div className="msc-landscape-page-shell msc-profiles-menu-layout" style={{ paddingTop: 8, paddingBottom: 8 }}>
      <div className="msc-landscape-header msc-games-header msc-profiles-hub-header" style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 14, minHeight: 0, width: "calc(100% + 32px)", marginLeft: -16, marginRight: -16 }}>
        <img
          src={lang === "fr" ? "/images/profiles/ticker-profils-fr.webp" : "/images/profiles/ticker-profiles-en.webp"}
          alt={lang === "fr" ? "PROFILS" : "PROFILES"}
          decoding="async"
          draggable={false}
          style={{ width: "100%", height: "auto", maxWidth: "none", objectFit: "contain", display: "block", position: "relative", zIndex: 1, filter: `drop-shadow(0 0 12px ${primary}55)` }}
        />
      </div>

      <section className="msc-landscape-primary msc-profiles-menu-primary">
        <PageAdBanner placement="profiles" slotKey="page-profiles-under-header" />


        <CardBtn
          title={t("profiles.menu.avatar.title", "CREER AVATAR")}
          subtitle={t(
            "profiles.menu.avatar.subtitle",
            "Personnalise ton médaillon avec le créateur d’avatar."
          )}
          onClick={() => go?.("avatar")}
        />

        <CardBtn
          title={t("profiles.menu.avatarGallery.title", "GALERIE")}
          subtitle={t(
            "profiles.menu.avatarGallery.subtitle",
            "Tous les avatars et logos enregistrés pour ce compte, classés par source."
          )}
          badge={avatarGalleryCount > 0 ? String(avatarGalleryCount) : undefined}
          onClick={onSelectAvatarGallery}
        />

        <CardBtn
          title={t("profiles.menu.me.title", "MON PROFIL")}
          subtitle={t(
            "profiles.menu.me.subtitle",
            "Profil connecté, statut, mini-stats et informations personnelles."
          )}
          onClick={onSelectMe}
        />

        <CardBtn
          title={t("profiles.menu.locals.title", "PROFILS LOCAUX")}
          subtitle={t(
            "profiles.menu.locals.subtitle",
            "Profils enregistrés sur cet appareil avec leurs statistiques."
          )}
          onClick={onSelectLocals}
        />

        {kidsVisible && isDarts && onSelectKids ? (
          <div style={{ marginBottom: 10 }}>
            <KidsEntry profiles variant="profiles" lang={lang} onClick={onSelectKids} />
          </div>
        ) : null}

        {STORE_PACKS.length > 1 && (
          <aside className="msc-profiles-menu-house-promo msc-profiles-menu-house-promo--bottom-left" aria-label={pickLegacyLocalizedText(lang, "Promotion MULTISPORTS SCORING", "MULTISPORTS SCORING promotion", "Promoción MULTISPORTS SCORING")}>
            <div className="msc-profiles-menu-house-promo__content">
              <div className="msc-profiles-menu-house-promo__eyebrow">MULTISPORTS SCORING · PUB</div>
              <div className="msc-profiles-menu-house-promo__title">{monetizationUiText(lang, STORE_PACKS[1].title)}</div>
              <div className="msc-profiles-menu-house-promo__subtitle">{monetizationUiText(lang, STORE_PACKS[1].subtitle)}</div>
            </div>
            <span className="msc-profiles-menu-house-promo__badge">{pickLegacyLocalizedText(lang, "BIENTÔT", "SOON", "PRÓXIMAMENTE")}</span>
          </aside>
        )}

      </section>

      <aside className="msc-landscape-secondary msc-profiles-menu-secondary">
        {STORE_PACKS.length > 2 && (
          <aside className="msc-profiles-menu-house-promo msc-profiles-menu-house-promo--top-right" aria-label={pickLegacyLocalizedText(lang, "Promotion MULTISPORTS SCORING", "MULTISPORTS SCORING promotion", "Promoción MULTISPORTS SCORING")}>
            <div className="msc-profiles-menu-house-promo__content">
              <div className="msc-profiles-menu-house-promo__eyebrow">MULTISPORTS SCORING · PUB</div>
              <div className="msc-profiles-menu-house-promo__title">{monetizationUiText(lang, STORE_PACKS[sportKey === "bowling" ? 0 : 2].title)}</div>
              <div className="msc-profiles-menu-house-promo__subtitle">{monetizationUiText(lang, STORE_PACKS[sportKey === "bowling" ? 0 : 2].subtitle)}</div>
            </div>
            <span className="msc-profiles-menu-house-promo__badge">{pickLegacyLocalizedText(lang, "BIENTÔT", "SOON", "PRÓXIMAMENTE")}</span>
          </aside>
        )}
        {(isOutdoorPerf || isFitPerf) ? <div style={{ margin: "12px 2px 9px", color: primary, fontSize: 9, fontWeight: 1000, letterSpacing: 1.1 }}>{pickLegacyLocalizedText(lang, "MON SPORT", "MY SPORT", "MI DEPORTE")}</div> : null}
        {isOutdoorPerf ? <>
          <CardBtn
            title={pickLegacyLocalizedText(lang, "MES SORTIES", "MY ACTIVITIES", "MIS SALIDAS")}
            subtitle={pickLegacyLocalizedText(lang, "Historique, cartes GPS, photos et statistiques du sport actif.", "History, GPS maps, photos and stats for the active sport.", "Historial, mapas GPS, fotos y estadísticas del deporte activo.")}
            onClick={() => go?.("stats", { runningStatsTab: "history" })}
          />
          <CardBtn
            title={pickLegacyLocalizedText(lang, "MES PARCOURS", "MY ROUTES", "MIS RUTAS")}
            subtitle={pickLegacyLocalizedText(lang, "Parcours sauvegardés, Explorer et bibliothèque communautaire.", "Saved routes, Explore and community library.", "Rutas guardadas, Explorar y biblioteca comunitaria.")}
            onClick={() => go?.("games", { runningOpenRoutes: true })}
          />
          <CardBtn
            title={pickLegacyLocalizedText(lang, "AMIS", "FRIENDS", "AMIGOS")}
            subtitle={pickLegacyLocalizedText(lang, "Liste d'amis et partenaires de sortie à proximité.", "Friends list and nearby activity partners.", "Lista de amigos y compañeros de salida cercanos.")}
            onClick={() => go?.("online", { tab: "nearby" })}
          />
        </> : null}

        {isFitPerf ? <>
          <CardBtn
            title={pickLegacyLocalizedText(lang, "MES SÉANCES FIT PERF", "MY FIT PERF WORKOUTS", "MIS SESIONES FIT PERF")}
            subtitle={pickLegacyLocalizedText(lang, "Séries, répétitions, charges, records et progression.", "Sets, reps, loads, records and progress.", "Series, repeticiones, cargas, récords y progreso.")}
            onClick={() => go?.("stats")}
          />
          <CardBtn
            title={pickLegacyLocalizedText(lang, "MON PROGRAMME", "MY PROGRAM", "MI PROGRAMA")}
            subtitle={pickLegacyLocalizedText(lang, "Retrouve ton plan d'entraînement FIT PERF.", "Open your FIT PERF training plan.", "Abre tu plan de entrenamiento FIT PERF.")}
            onClick={() => go?.("fit_plan")}
          />
        </> : null}

        {(isOutdoorPerf || isFitPerf) ? <div style={{ margin: "16px 2px 9px", color: theme.textSoft, fontSize: 8.5, fontWeight: 1000, letterSpacing: 1.1 }}>{pickLegacyLocalizedText(lang, "COMPTE & SOCIAL", "ACCOUNT & SOCIAL", "CUENTA Y SOCIAL")}</div> : null}

        {!isBabyFoot && sportKey !== "bowling" && (
          <CardBtn
            title={t("profiles.menu.friends.title", "AMIS")}
            subtitle={t("profiles.menu.friends.subtitle", "Amis en ligne et absents.")}
            onClick={onSelectFriends}
          />
        )}

        {isDarts && (
          <CardBtn
            title={t("profiles.menu.dartsets.title", "SETS DE FLÉCHETTES")}
            subtitle={t("profiles.menu.dartsets.subtitle", "Gère tous les jeux de fléchettes dans une vue dédiée plus fluide.")}
            onClick={onSelectDartSets}
          />
        )}

        {isDarts ? (
          <CardBtn
            title={t("profiles.menu.boat.title", "BOTS (CPU)")}
            subtitle={t(
              "profiles.menu.boat.subtitle",
              "Crée et gère tes joueurs virtuels contrôlés par l’IA."
            )}
            badge={t("profiles.menu.boat.badge", "NEW")}
            onClick={() => go?.("profiles_bots")}
          />
        ) : null}

        {supportsTeams ? <CardBtn
          title={t("profiles.menu.teams.title", pickLegacyLocalizedText(lang, `ÉQUIPES (${String(sportResolved || "SPORT").toUpperCase()})`, `TEAMS (${String(sportResolved || "SPORT").toUpperCase()})`, `EQUIPOS (${String(sportResolved || "SPORT").toUpperCase()})`))}
          subtitle={t(
            "profiles.menu.teams.subtitle",
            "Crée et gère tes équipes pour le sport actif."
          )}
          badge={t("profiles.menu.teams.badge", "NEW")}
          onClick={() => go?.("petanque_teams", { sport: sportResolved || "darts", returnTo: "profiles" })}
        /> : null}
        {STORE_PACKS.length > 3 && (
          <aside className="msc-profiles-menu-house-promo msc-profiles-menu-house-promo--bottom-right" aria-label={pickLegacyLocalizedText(lang, "Promotion MULTISPORTS SCORING", "MULTISPORTS SCORING promotion", "Promoción MULTISPORTS SCORING")}>
            <div className="msc-profiles-menu-house-promo__content">
              <div className="msc-profiles-menu-house-promo__eyebrow">MULTISPORTS SCORING · PUB</div>
              <div className="msc-profiles-menu-house-promo__title">{monetizationUiText(lang, STORE_PACKS[3].title)}</div>
              <div className="msc-profiles-menu-house-promo__subtitle">{monetizationUiText(lang, STORE_PACKS[3].subtitle)}</div>
            </div>
            <span className="msc-profiles-menu-house-promo__badge">{pickLegacyLocalizedText(lang, "BIENTÔT", "SOON", "PRÓXIMAMENTE")}</span>
          </aside>
        )}
      </aside>
    </div>
  );
}


/* ================================
   Galerie centrale Avatars / Logos
================================ */

const AVATAR_GALLERY_TABS: Array<{ id: "all" | AvatarGalleryCategory; label: string }> = [
  { id: "all", label: "TOUS" },
  { id: "account", label: "PROFIL ACTIF" },
  { id: "local", label: "PROFILS LOCAUX" },
  { id: "bot", label: "BOTS CPU" },
  { id: "team", label: "TEAMS" },
  { id: "ia", label: "AVATAR IA" },
];

function GalleryHubPanel({ items, profiles, bots, activeProfileId, onRefresh, onApplyToActive, onApplyToProfile, onApplyToBot, onDeleteItem, onPersistCollectibleUnlocks, initialSection = "cards" }: {
  items: AvatarGalleryItem[]; profiles: any[]; bots: any[]; activeProfileId?: string;
  onRefresh: () => void;
  onApplyToActive: (item: AvatarGalleryItem) => void | Promise<void>;
  onApplyToProfile: (profileId: string, item: AvatarGalleryItem) => void | Promise<void>;
  onApplyToBot: (botId: string, item: AvatarGalleryItem) => void | Promise<void>;
  onDeleteItem: (item: AvatarGalleryItem) => void;
  onPersistCollectibleUnlocks?: (profileId: string, unlocks: CollectibleUnlockMap) => void | Promise<void>;
  initialSection?: "cards" | "avatars";
}) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const { sport } = useSport();
  const cardsAllowed = sport === "darts";
  const [section, setSection] = React.useState<"cards" | "avatars">(cardsAllowed ? initialSection : "avatars");
  React.useEffect(() => setSection(cardsAllowed ? initialSection : "avatars"), [initialSection,cardsAllowed]);
  const activeProfile = React.useMemo(() => (profiles || []).find((profile: any) => String(profile?.id || "") === String(activeProfileId || "")) || null, [profiles, activeProfileId]);
  const unlocks = ((activeProfile as any)?.collectibleCards?.unlocks || {}) as CollectibleUnlockMap;
  const labels = pickLegacyLocalizedValue(
    lang,
    { cards: "CARTES", avatars: "AVATARS & LOGOS", cardsHint: "Collections et défis", avatarsHint: "Galerie médias du compte" },
    { cards: "CARDS", avatars: "AVATARS & LOGOS", cardsHint: "Collections and challenges", avatarsHint: "Account media gallery" },
    { cards: "CARTAS", avatars: "AVATARES Y LOGOS", cardsHint: "Colecciones y desafíos", avatarsHint: "Galería multimedia de la cuenta" },
  );
  return <div style={{ display: "grid", gap: 12 }}>
    {cardsAllowed&&<div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8, padding: 6, borderRadius: 18, background: "rgba(0,0,0,.22)", border: `1px solid ${theme.borderSoft}` }}>
      {([["cards", labels.cards, labels.cardsHint, "🃏"], ["avatars", labels.avatars, labels.avatarsHint, "🖼️"]] as const).map(([id,label,hint,icon]) => {
        const active = section === id;
        return <button key={id} type="button" onClick={() => setSection(id)} style={{ minWidth:0, border:`1px solid ${active ? theme.primary : "transparent"}`, background:active ? `${theme.primary}20` : "rgba(255,255,255,.025)", color:active ? theme.primary : theme.textSoft, borderRadius:14, padding:"10px 9px", cursor:"pointer", textAlign:"left", boxShadow:active ? `0 0 18px ${theme.primary}22` : "none" }}><div style={{ fontSize:10.5, fontWeight:1000, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{icon} {label}</div><div style={{ fontSize:8.5, opacity:.7, marginTop:2, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{hint}</div></button>;
      })}
    </div>}
    {cardsAllowed&&section === "cards" ? <CollectibleCardsPanel profileId={String(activeProfileId || "")} profileName={String(activeProfile?.name || activeProfile?.displayName || "")} persistedUnlocks={unlocks} onPersistUnlocks={onPersistCollectibleUnlocks} /> : <AvatarGalleryPanel items={items} profiles={profiles} bots={bots} activeProfileId={activeProfileId} onRefresh={onRefresh} onApplyToActive={onApplyToActive} onApplyToProfile={onApplyToProfile} onApplyToBot={onApplyToBot} onDeleteItem={onDeleteItem} />}
  </div>;
}

function AvatarGalleryPanel({
  items,
  profiles,
  bots,
  activeProfileId,
  onRefresh,
  onApplyToActive,
  onApplyToProfile,
  onApplyToBot,
  onDeleteItem,
}: {
  items: AvatarGalleryItem[];
  profiles: any[];
  bots: any[];
  activeProfileId?: string;
  onRefresh: () => void;
  onApplyToActive: (item: AvatarGalleryItem) => void | Promise<void>;
  onApplyToProfile: (profileId: string, item: AvatarGalleryItem) => void | Promise<void>;
  onApplyToBot: (botId: string, item: AvatarGalleryItem) => void | Promise<void>;
  onDeleteItem: (item: AvatarGalleryItem) => void;
}) {
  const { theme } = useTheme();
  const [tab, setTab] = React.useState<"all" | AvatarGalleryCategory>("all");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [targetKind, setTargetKind] = React.useState<"active" | "profile" | "bot">("active");
  const [targetProfileId, setTargetProfileId] = React.useState<string>("");
  const [targetBotId, setTargetBotId] = React.useState<string>("");

  const currentTabIndex = Math.max(0, AVATAR_GALLERY_TABS.findIndex((entry) => entry.id === tab));
  const activeTabEntry = AVATAR_GALLERY_TABS[currentTabIndex] || AVATAR_GALLERY_TABS[0];
  const moveTab = React.useCallback((direction: -1 | 1) => {
    const currentIndex = Math.max(0, AVATAR_GALLERY_TABS.findIndex((entry) => entry.id === tab));
    const nextIndex = (currentIndex + direction + AVATAR_GALLERY_TABS.length) % AVATAR_GALLERY_TABS.length;
    setTab(AVATAR_GALLERY_TABS[nextIndex].id);
  }, [tab]);

  const counts = React.useMemo(() => {
    const base: Record<string, number> = { all: items.length, account: 0, local: 0, bot: 0, team: 0, ia: 0 };
    for (const item of items) base[item.category] = (base[item.category] || 0) + 1;
    return base;
  }, [items]);

  const filtered = React.useMemo(() => {
    const arr = tab === "all" ? items : items.filter((item) => item.category === tab);
    return arr.slice(0, 240);
  }, [items, tab]);

  const selected = React.useMemo(() => {
    return filtered.find((item) => item.id === selectedId) || filtered[0] || null;
  }, [filtered, selectedId]);

  React.useEffect(() => {
    if (!selectedId && filtered[0]?.id) setSelectedId(filtered[0].id);
    if (selectedId && !filtered.some((item) => item.id === selectedId)) setSelectedId(filtered[0]?.id || null);
  }, [filtered, selectedId]);

  React.useEffect(() => {
    if (!targetProfileId && profiles[0]?.id) setTargetProfileId(String(profiles[0].id));
  }, [profiles, targetProfileId]);

  React.useEffect(() => {
    if (!targetBotId && bots[0]?.id) setTargetBotId(String(bots[0].id));
  }, [bots, targetBotId]);

  const applySelected = React.useCallback(() => {
    if (!selected) return;
    if (targetKind === "bot") return onApplyToBot(targetBotId, selected);
    if (targetKind === "profile") return onApplyToProfile(targetProfileId, selected);
    return onApplyToActive(selected);
  }, [onApplyToActive, onApplyToBot, onApplyToProfile, selected, targetBotId, targetKind, targetProfileId]);

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div
        style={{
          padding: 12,
          borderRadius: 18,
          border: `1px solid ${theme.borderSoft}`,
          background: "rgba(0,0,0,.20)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10 }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 900, color: theme.primary, letterSpacing: 0.8 }}>GALERIE DU COMPTE</div>
            <div style={{ fontSize: 11, color: theme.textSoft, marginTop: 3 }}>
              Auto-remplie avec les avatars IA, profils locaux, bots CPU, teams et avatar du profil actif.
            </div>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            style={{
              border: `1px solid ${theme.primary}77`,
              background: `${theme.primary}18`,
              color: theme.primary,
              borderRadius: 999,
              padding: "8px 10px",
              fontWeight: 900,
              fontSize: 11,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            ↻ SCAN
          </button>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "34px minmax(0, 1fr) 34px",
            alignItems: "center",
            gap: 8,
            width: "100%",
            maxWidth: "100%",
            overflow: "hidden",
          }}
        >
          <button
            type="button"
            onClick={() => moveTab(-1)}
            aria-label="Catégorie précédente"
            style={{
              width: 38,
              height: 38,
              borderRadius: 999,
              border: `1px solid ${theme.borderSoft}`,
              background: "rgba(255,255,255,.05)",
              color: theme.text,
              fontWeight: 950,
              cursor: "pointer",
            }}
          >
            ‹
          </button>

          <button
            type="button"
            onClick={() => moveTab(1)}
            title="Appuie pour passer à la catégorie suivante"
            style={{
              minWidth: 0,
              width: "100%",
              maxWidth: "100%",
              border: `1px solid ${theme.primary}`,
              background: `${theme.primary}24`,
              color: theme.primary,
              borderRadius: 999,
              padding: "9px 12px",
              fontSize: 11,
              fontWeight: 950,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              cursor: "pointer",
              boxShadow: `0 0 16px ${theme.primary}22`,
            }}
          >
            {activeTabEntry.label} · {counts[activeTabEntry.id] || 0}
          </button>

          <button
            type="button"
            onClick={() => moveTab(1)}
            aria-label="Catégorie suivante"
            style={{
              width: 34,
              height: 34,
              borderRadius: 999,
              border: `1px solid ${theme.borderSoft}`,
              background: "rgba(255,255,255,.05)",
              color: theme.text,
              fontWeight: 950,
              cursor: "pointer",
            }}
          >
            ›
          </button>
        </div>

        <div style={{ display: "flex", justifyContent: "center", gap: 5, marginTop: 8, maxWidth: "100%", overflow: "hidden" }}>
          {AVATAR_GALLERY_TABS.map((entry) => {
            const active = tab === entry.id;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => setTab(entry.id)}
                aria-label={entry.label}
                style={{
                  width: active ? 18 : 7,
                  height: 7,
                  borderRadius: 999,
                  border: "none",
                  padding: 0,
                  background: active ? theme.primary : "rgba(255,255,255,.25)",
                  cursor: "pointer",
                  transition: "width .15s ease, background .15s ease",
                }}
              />
            );
          })}
        </div>
      </div>

      {selected && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "96px 1fr",
            gap: 12,
            alignItems: "center",
            padding: 12,
            borderRadius: 18,
            border: `1px solid ${theme.primary}55`,
            background: `linear-gradient(135deg, ${theme.primary}18, rgba(0,0,0,.26))`,
          }}
        >
          <div
            style={{
              width: 88,
              height: 88,
              borderRadius: 24,
              overflow: "hidden",
              border: `2px solid ${theme.primary}`,
              boxShadow: `0 0 20px ${theme.primary}44`,
              background: "#050505",
            }}
          >
            <img src={selected.src} alt={selected.name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 900, color: theme.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{selected.name}</div>
            <div style={{ marginTop: 4, fontSize: 11, color: theme.textSoft, textTransform: "uppercase", fontWeight: 800 }}>
              {selected.category === "account" ? "Profil actif" : selected.category === "local" ? "Profil local" : selected.category === "bot" ? "Bot CPU" : selected.category === "team" ? "Team" : "Avatar IA"}
            </div>
            <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
                {([
                  ["active", "ACTIF"],
                  ["profile", "PROFIL"],
                  ["bot", "BOT"],
                ] as const).map(([id, label]) => {
                  const active = targetKind === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTargetKind(id)}
                      style={{
                        border: `1px solid ${active ? theme.primary : theme.borderSoft}`,
                        background: active ? `${theme.primary}22` : "rgba(255,255,255,.04)",
                        color: active ? theme.primary : theme.textSoft,
                        borderRadius: 999,
                        padding: "7px 6px",
                        fontWeight: 950,
                        fontSize: 10,
                        cursor: "pointer",
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {targetKind === "profile" && (
                <select
                  value={targetProfileId}
                  onChange={(event) => setTargetProfileId(event.target.value)}
                  style={{
                    width: "100%",
                    minWidth: 0,
                    border: `1px solid ${theme.borderSoft}`,
                    background: "rgba(0,0,0,.35)",
                    color: theme.text,
                    borderRadius: 12,
                    padding: "8px 10px",
                    fontWeight: 800,
                    fontSize: 11,
                  }}
                >
                  {profiles.map((profile: any) => (
                    <option key={String(profile?.id || "")} value={String(profile?.id || "")}>{String(profile?.name || profile?.displayName || "Profil")}</option>
                  ))}
                </select>
              )}

              {targetKind === "bot" && (
                <select
                  value={targetBotId}
                  onChange={(event) => setTargetBotId(event.target.value)}
                  style={{
                    width: "100%",
                    minWidth: 0,
                    border: `1px solid ${theme.borderSoft}`,
                    background: "rgba(0,0,0,.35)",
                    color: theme.text,
                    borderRadius: 12,
                    padding: "8px 10px",
                    fontWeight: 800,
                    fontSize: 11,
                  }}
                >
                  {bots.map((bot: any) => (
                    <option key={String(bot?.id || "")} value={String(bot?.id || "")}>{String(bot?.name || bot?.displayName || "Bot CPU")}</option>
                  ))}
                </select>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: 8 }}>
                <button
                  type="button"
                  onClick={applySelected}
                  disabled={(targetKind === "profile" && !targetProfileId) || (targetKind === "bot" && !targetBotId) || (targetKind === "active" && !activeProfileId)}
                  style={{
                    minWidth: 0,
                    border: `1px solid ${theme.primary}`,
                    background: theme.primary,
                    color: "#050505",
                    borderRadius: 999,
                    padding: "8px 12px",
                    fontWeight: 950,
                    fontSize: 11,
                    cursor: "pointer",
                    opacity: ((targetKind === "profile" && !targetProfileId) || (targetKind === "bot" && !targetBotId) || (targetKind === "active" && !activeProfileId)) ? 0.45 : 1,
                  }}
                >
                  ATTRIBUER
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteItem(selected)}
                  title="Supprimer de la galerie"
                  style={{
                    border: `1px solid rgba(255,90,90,.65)`,
                    background: "rgba(255,80,80,.14)",
                    color: "#ff8f8f",
                    borderRadius: 999,
                    padding: "8px 10px",
                    fontWeight: 950,
                    fontSize: 12,
                    cursor: "pointer",
                  }}
                >
                  🗑
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div style={{ padding: 18, borderRadius: 18, border: `1px dashed ${theme.borderSoft}`, color: theme.textSoft, textAlign: "center", fontSize: 12 }}>
          Aucun avatar dans cette catégorie pour l’instant. Le bouton SCAN relit les profils, bots, teams et l’ancienne galerie Avatar IA.
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(74px, 1fr))",
            gap: 10,
          }}
        >
          {filtered.map((item) => {
            const active = selected?.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                title={item.name}
                style={{
                  border: `1px solid ${active ? theme.primary : theme.borderSoft}`,
                  background: active ? `${theme.primary}20` : "rgba(255,255,255,.035)",
                  borderRadius: 18,
                  padding: 6,
                  cursor: "pointer",
                  boxShadow: active ? `0 0 18px ${theme.primary}44` : "none",
                }}
              >
                <div style={{ aspectRatio: "1 / 1", borderRadius: 14, overflow: "hidden", background: "#050505" }}>
                  <img src={item.src} alt={item.name} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                </div>
                <div style={{ marginTop: 5, fontSize: 9, color: active ? theme.primary : theme.textSoft, fontWeight: 800, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {item.ownerName || item.name}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ================================
   Sous-composants communs
================================ */

/* ================================
   Icônes inline thème profil
================================ */
function NeonCameraIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false" style={{ display: "block" }}>
      <path d="M8.2 7.2 9.4 5.4c.25-.38.67-.6 1.13-.6h2.94c.46 0 .88.22 1.13.6l1.2 1.8h2.05c1.05 0 1.9.85 1.9 1.9v8.05c0 1.05-.85 1.9-1.9 1.9H6.15c-1.05 0-1.9-.85-1.9-1.9V9.1c0-1.05.85-1.9 1.9-1.9H8.2Z" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M12 16.25a3.15 3.15 0 1 0 0-6.3 3.15 3.15 0 0 0 0 6.3Z" stroke="currentColor" strokeWidth="1.9"/>
      <path d="M17.55 9.85h.01" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
    </svg>
  );
}

type MyProfileActionIcon = "edit" | "avatar" | "status" | "delete" | "identities" | "matchConnect";

function MyProfileAction({ icon, label, title, accent, active = false, disabled = false, onClick }: {
  icon: MyProfileActionIcon; label: string; title: string; accent: string;
  active?: boolean; disabled?: boolean; onClick: () => void;
}) {
  const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  const glyph = icon === "status" || icon === "identities" || icon === "matchConnect" ? (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      {icon === "status" ? <><circle {...stroke} cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/></> : icon === "identities" ? <><path {...stroke} d="M12 3 4 6v5c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V6l-8-3Z"/><path {...stroke} d="m8.5 12 2.4 2.4 4.6-5"/></> : <><path {...stroke} d="M10 13a4 4 0 0 0 5.7 0l3.6-3.6a4 4 0 0 0-5.7-5.7l-2 2M14 11a4 4 0 0 0-5.7 0l-3.6 3.6a4 4 0 0 0 5.7 5.7l2-2"/></>}
    </svg>
  ) : <LocalProfileActionGlyph name={icon} size={22} />;
  return (
    <button className="apb__action" type="button" title={title} aria-label={`${label} — ${title}`} aria-pressed={icon === "edit" ? active : undefined} aria-haspopup={icon === "avatar" || icon === "identities" || icon === "matchConnect" ? "dialog" : undefined} disabled={disabled} onClick={onClick}
      style={{ minWidth: 0, minHeight: 53, padding: "4px 1px", borderRadius: 12, border: `1px solid ${active ? accent : "transparent"}`, background: active ? `${accent}18` : "transparent", color: accent, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-start", gap: 4, cursor: "pointer", boxShadow: active ? `0 0 10px ${accent}55` : "none" }}>
      <span style={{ display: "grid", placeItems: "center", height: 24, filter: `drop-shadow(0 0 4px ${accent}88)` }}>{glyph}</span>
      <span style={{ color: "inherit", fontSize: "clamp(7px, 1.65vw, 9px)", lineHeight: 1.1, fontWeight: 800, textAlign: "center", overflowWrap: "anywhere", maxWidth: "100%" }}>{label}</span>
    </button>
  );
}

function firstStringChunk(value: any, len = 80): string {
  return typeof value === "string" ? value.slice(0, len) : "";
}

function Card({
  title,
  children,
  compact = false,
}: {
  title?: string;
  children: React.ReactNode;
  compact?: boolean;
}) {
  const { theme } = useTheme();

  const { sport } = useSport();
  const sportResolved = sport;
  return (
    <section
      className="card"
      style={{
        width: "100%",
        maxWidth: "100%",
        boxSizing: "border-box",
        padding: compact ? "6px" : "clamp(8px, 3vw, 16px)",
        marginTop: compact ? -4 : 0,
        marginBottom: 14,
        borderRadius: 18,
        overflow: "hidden",
        background: theme.card,
        border: `1px solid ${theme.borderSoft}`,
        boxShadow: "0 18px 36px rgba(0,0,0,.35)",
      }}
    >
      {title && (
        <div className="row-between" style={{ marginBottom: 10 }}>
          <h2
            style={{
              fontSize: 16,
              fontWeight: 800,
              color: theme.primary,
            }}
          >
            {title}
          </h2>
        </div>
      )}
      {children}
    </section>
  );
}

function ActiveProfileBlock({
  active,
  activeAvg3D,
  activeStats,
  selfStatus,
  onToggleAway,
  onQuit, // gardé pour compat mais pas utilisé ici
  onEdit,
  onOpenAvatarGallery,
  onOpenStats,
  onOpenPerfectSegments,
  onResetStats,
  onOpenPanel,
  canOpenIdentities,
  canChangeStatus,
  onSyncProfile,
  onPullProfile,
}: {
  active: Profile;
  activeAvg3D: number | null;
  activeStats?: ProfileMiniStats | null;
  selfStatus: "online" | "away" | "offline";
  onToggleAway: () => void;
  onQuit: () => void;
  onEdit: (name: string, avatar?: File | null) => void | Promise<void>;
  onOpenAvatarGallery?: () => void;
  onOpenStats?: () => void;
  onOpenPerfectSegments?: () => void;
  onResetStats?: () => void;
  onOpenPanel: (panel: "identities" | "matchConnect") => void;
  canOpenIdentities: boolean;
  canChangeStatus: boolean;
  onSyncProfile?: () => void | Promise<void>;
  onPullProfile?: () => void | Promise<void>;
}) {
  const { theme } = useTheme();

  const { sport } = useSport();
  const sportResolved = sport;
  const { t } = useLang();
  const primary = theme.primary;

  const AVATAR = 96;
  const BORDER = 8;
  const MEDALLION = AVATAR + BORDER;
  const STAR = 14;

  const statusLabelKey =
    selfStatus === "away"
      ? "profiles.status.away"
      : selfStatus === "offline"
      ? "profiles.status.offline"
      : "profiles.status.online";

  const statusLabel = t(
    statusLabelKey,
    selfStatus === "away"
      ? "Absent"
      : selfStatus === "offline"
      ? "Hors ligne"
      : "En ligne"
  );

  const statusColor =
    selfStatus === "away"
      ? "#F6C256"
      : selfStatus === "offline"
      ? "#9AA0AA"
      : "#1FB46A";

  // V17 — Le nom racine du profil actif est l'identité joueur canonique.
  // `privateInfo.nickname` est un champ éditable/synchronisé qui a pu garder une
  // ancienne valeur (ex. Perrin) après les anciens bridges. Il ne doit plus
  // remplacer visuellement `active.name` (ex. Ninja).
  const displayName = React.useMemo(() => {
    const n = String((active as any)?.name || "").trim();
    if (n) return n;
    const pi = ((active as any)?.privateInfo || {}) as any;
    const nick = String(pi?.nickname || "").trim();
    return nick || "—";
  }, [active]);

  // =========================
  // ÉTAT ÉDITION
  // =========================
  const [isEditing, setIsEditing] = React.useState(false);
  const [editName, setEditName] = React.useState(active?.name || "");
  const [editFile, setEditFile] = React.useState<File | null>(null);
  const [editPreview, setEditPreview] = React.useState<string | null>(null);
  const [avatarPickerOpen, setAvatarPickerOpen] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [avatarRefreshKey, setAvatarRefreshKey] = React.useState(0);
  const [actionBusy, setActionBusy] = React.useState<null | "save" | "sync" | "pull">(null);

  React.useEffect(() => {
    setEditName(active?.name || "");
    setEditFile(null);
    setEditPreview(null);
    setIsEditing(false);
  }, [active?.id]);
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<any>)?.detail || {};
      if (String(detail?.profileId || "") === String((active as any)?.id || "")) {
        setAvatarRefreshKey(Number(detail?.avatarUpdatedAt || Date.now()));
      }
    };
    window.addEventListener("dc:profile-avatar-updated", handler as EventListener);
    return () => window.removeEventListener("dc:profile-avatar-updated", handler as EventListener);
  }, [(active as any)?.id]);


  React.useEffect(() => {
    if (!editFile) {
      setEditPreview(null);
      return;
    }
    const objectUrl = URL.createObjectURL(editFile);
    setEditPreview(objectUrl);
    return () => {
      try { URL.revokeObjectURL(objectUrl); } catch {}
    };
  }, [editFile]);

  function handleAvatarClick() {
    setAvatarPickerOpen(true);
  }

  function handleCancelEdit() {
    setIsEditing(false);
    setEditFile(null);
    setEditPreview(null);
    setEditName(active?.name || "");
  }

  async function handleSaveEdit() {
    const trimmed = editName.trim() || active?.name || "";
    setActionBusy("save");
    try {
      await onEdit(trimmed, editFile || undefined);
      setAvatarRefreshKey(Date.now());
      setIsEditing(false);
      setEditFile(null);
      setEditPreview(null);
    } finally {
      setActionBusy(null);
    }
  }

  // =========================
  // ✅ SOURCE UNIQUE AVATAR (via helper)
  // priorité : preview > avatarDataUrl > avatarUrl
  // + cache-bust anti Supabase / SW / navigateur
  // =========================
  const activeAvatarCache = getAvatarCacheLib(String((active as any)?.id || ""));
  const activeAvatarUrl = String((active as any)?.avatarUrl || "");
  const activeAvatarRevision = Number((active as any)?.avatarUpdatedAt || 0) || 0;
  const cachedAvatarRevision = Number((activeAvatarCache as any)?.avatarUpdatedAt || 0) || 0;
  const cachedAvatarDataUrl = String(
    (activeAvatarCache as any)?.avatarThumbDataUrl ||
    (activeAvatarCache as any)?.avatarDataUrl ||
    (activeAvatarCache as any)?.avatarFullDataUrl ||
    ""
  );
  // L'utilisateur vient de valider une nouvelle photo : writeAvatarCache() est
  // volontairement le premier commit effectué par changeAvatar(). Le composant
  // doit donc afficher ce cache récent immédiatement, sans attendre que le parent
  // ait propagé le nouvel objet `active` au render suivant.
  const cachedAvatarIsAtLeastAsFresh = !!cachedAvatarDataUrl &&
    cachedAvatarRevision > 0 &&
    cachedAvatarRevision >= activeAvatarRevision;
  const avatarRenderProfile = React.useMemo(() => {
    const cacheWins = cachedAvatarIsAtLeastAsFresh;
    return {
      ...(active as any),
      avatarDataUrl: editPreview || (cacheWins ? cachedAvatarDataUrl : (active as any)?.avatarDataUrl),
      avatarUrl: cacheWins
        ? String((activeAvatarCache as any)?.avatarUrl || activeAvatarUrl || "")
        : activeAvatarUrl,
      avatarPath: cacheWins
        ? String((activeAvatarCache as any)?.avatarPath || (active as any)?.avatarPath || "") || undefined
        : (active as any)?.avatarPath,
      avatarUpdatedAt: Math.max(activeAvatarRevision, cachedAvatarRevision) || (active as any)?.avatarUpdatedAt,
    };
  }, [
    active,
    editPreview,
    cachedAvatarIsAtLeastAsFresh,
    cachedAvatarDataUrl,
    activeAvatarUrl,
    activeAvatarRevision,
    cachedAvatarRevision,
    (activeAvatarCache as any)?.avatarUrl,
    (activeAvatarCache as any)?.avatarPath,
  ]);

  return (
    <div className="apb">
      <AvatarChoiceModal
        open={avatarPickerOpen}
        title={t("profiles.avatarPicker.title", "Choisir un avatar")}
        onClose={() => setAvatarPickerOpen(false)}
        onOpenGallery={() => {
          setAvatarPickerOpen(false);
          onOpenAvatarGallery?.();
        }}
        onSelectFile={async (file) => {
          const localPreview = URL.createObjectURL(file);
          setEditPreview(localPreview);
          setAvatarRefreshKey(Date.now());
          try {
            await onEdit(editName.trim() || active?.name || "", file);
          } finally {
            setEditFile(null);
            setEditPreview(null);
            setIsEditing(false);
            setAvatarRefreshKey(Date.now());
            try { URL.revokeObjectURL(localPreview); } catch {}
          }
        }}
      />
      {/* input fichier caché */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.png,.jpg,.jpeg,.jfif,.webp,.gif,.avif,.bmp,.heic,.heif"
        style={{ display: "none" }}
        onChange={(e) => {
          const file = e.target.files?.[0] ?? null;
          setEditFile(file);
          if (file) setAvatarRefreshKey(Date.now());
        }}
      />

      {/* MÉDAILLON + AVATAR */}
      <div
        style={{
          width: MEDALLION,
          height: MEDALLION,
          borderRadius: "50%",
          position: "relative",
          cursor: "pointer",
          margin: "0 auto",
        }}
        onClick={handleAvatarClick}
      >
        <div
          aria-hidden
          style={{
            position: "absolute",
            left: -(STAR / 2),
            top: -(STAR / 2),
            width: MEDALLION + STAR,
            height: MEDALLION + STAR,
            pointerEvents: "none",
          }}
        >
          <ProfileStarRing
            anchorSize={MEDALLION}
            gapPx={-2}
            starSize={STAR}
            stepDeg={10}
            avg3d={Number(activeStats?.currentAvg3 ?? activeStats?.avg3 ?? activeAvg3D ?? 0) || 0}
          />
        </div>

        {isEditing && (
          <button
            type="button"
            aria-label={t("profiles.edit.avatarHint", "Modifier l’avatar")}
            onClick={(e) => {
              e.stopPropagation();
              setAvatarPickerOpen(true);
            }}
            style={{
              position: "absolute",
              bottom: 0,
              right: 0,
              zIndex: 3,
              width: 34,
              height: 34,
              borderRadius: 999,
              padding: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: primary,
              background: "rgba(0,0,0,.72)",
              border: `2px solid ${primary}`,
              boxShadow: `0 0 0 2px rgba(0,0,0,.28), 0 0 18px ${primary}99, 0 0 34px ${primary}55`,
              filter: `drop-shadow(0 0 10px ${primary}AA)`,
              cursor: "pointer",
            }}
          >
            <NeonCameraIcon size={20} />
          </button>
        )}

        {/* Avatar centré dans le médaillon : les étoiles sont calculées sur MEDALLION,
            donc l'image doit partager exactement le même centre. */}
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            width: AVATAR,
            height: AVATAR,
            transform: "translate(-50%, -50%)",
            borderRadius: "50%",
            overflow: "visible",
          }}
        >
          <ProfileAvatar
            key={`${active?.id || "profile"}-${avatarRefreshKey}-${(avatarRenderProfile as any)?.avatarUpdatedAt || ""}`}
            size={AVATAR}
            profile={avatarRenderProfile as any}
            profileId={String((active as any)?.id || "")}
            fallbackDataUrl={String(
              (activeAvatarCache as any)?.avatarThumbDataUrl ||
              (activeAvatarCache as any)?.avatarDataUrl ||
              (activeAvatarCache as any)?.avatarFullDataUrl ||
              ""
            )}
            loading="eager"
            showStars={false}
          />
        </div>
      </div>

      {/* TEXTE + ACTIONS */}
      <div className="apb__info">
        <div style={{ marginBottom: 6, textAlign: "center" }}>
          <button
            type="button"
            onClick={() => onOpenStats?.()}
            style={{ background: "transparent", border: "none" }}
          >
            <span
              className="dc-stats-name-wrapper"
              style={{
                fontSize: 32,
                fontWeight: 900,
                letterSpacing: 1.6,
                textTransform: "uppercase",
                // @ts-ignore
                "--dc-accent": primary,
              }}
            >
              <span className="dc-stats-name-base">{displayName}</span>
              <span className="dc-stats-name-shimmer">
                {displayName}
              </span>
            </span>
          </button>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "center",
            gap: 6,
            fontSize: 11,
            fontWeight: 700,
          }}
        >
          <StatusDot kind={selfStatus} />
          <span style={{ color: statusColor }}>{statusLabel}</span>
        </div>

        {active?.id && (
          <div style={{ marginTop: 8 }}>
            <GoldMiniStats profileId={active.id} profileName={active.name} seed={activeStats} />
            {sportResolved === "darts" && onOpenPerfectSegments && <PerfectSegmentsLink onClick={onOpenPerfectSegments}/>}
          </div>
        )}

      </div>

      <div className="apb__actions" role="group" aria-label={t("profiles.actions.title", "Actions de mon profil")} style={{ background: "rgba(0,0,0,.18)", border: `1px solid ${theme.borderSoft}` }}>
        <MyProfileAction icon="edit" label={t("profiles.locals.actions.edit", "ÉDITER")} title={t("profiles.btn.edit.tooltip", "Éditer le profil")} accent={primary} active={isEditing} onClick={() => { if (isEditing) handleCancelEdit(); else { setEditName(active.name || ""); setIsEditing(true); } }} />
        <MyProfileAction icon="avatar" label={t("profiles.locals.actions.avatar", "AVATAR")} title={t("profiles.avatarPicker.title", "Choisir un avatar")} accent={primary} onClick={() => setAvatarPickerOpen(true)} />
        <MyProfileAction icon="status" label={t("profiles.actions.status", "STATUT")} title={canChangeStatus ? statusLabel : t("profiles.actions.loginRequired", "Connexion au compte MSS requise")} accent={statusColor} disabled={!canChangeStatus} onClick={onToggleAway} />
        <MyProfileAction icon="delete" label={t("profiles.actions.resetStatsShort", "SUPPR. STATS")} title={t("profiles.actions.resetStats", "Supprimer les statistiques locales du profil")} accent="#ff687e" disabled={!onResetStats} onClick={() => onResetStats?.()} />
        <MyProfileAction icon="identities" label={t("profiles.actions.identitiesShort", "IDENTITÉS")} title={canOpenIdentities ? t("profiles.officialIdentities.title", "Identités sportives officielles") : t("profiles.actions.loginRequired", "Connexion au compte MSS requise")} accent={primary} disabled={!canOpenIdentities} onClick={() => onOpenPanel("identities")} />
        <MyProfileAction icon="matchConnect" label="MSS MATCH CONNECT" title="MSS Match Connect" accent={primary} onClick={() => onOpenPanel("matchConnect")} />
      </div>

        {isEditing && (
          <div className="row" style={{ width: "100%", gap: 8, flexWrap: "wrap" }}>
            <input aria-label={t("profiles.edit.name", "Nom du profil")} value={editName} onChange={(e) => setEditName(e.target.value)} disabled={!!actionBusy} style={{ flex: "1 0 100%", minWidth: 0, boxSizing: "border-box", padding: 8, borderRadius: 9, background: theme.card, color: theme.text, border: `1px solid ${theme.borderSoft}` }} />
            <button className="btn sm" onClick={handleCancelEdit} disabled={!!actionBusy}>
              Annuler
            </button>
            <button className="btn ok sm" onClick={handleSaveEdit} disabled={!!actionBusy}>
              {actionBusy === "save" ? "Enregistrement..." : "Enregistrer"}
            </button>
            <button
              className="btn sm"
              disabled={!!actionBusy || !onSyncProfile}
              onClick={async () => {
                if (!onSyncProfile) return;
                setActionBusy("sync");
                try { await onSyncProfile(); } finally { setActionBusy(null); }
              }}
            >
              {actionBusy === "sync" ? "Synchronisation..." : "Synchroniser"}
            </button>
            <button
              className="btn sm"
              disabled={!!actionBusy || !onPullProfile}
              onClick={async () => {
                if (!onPullProfile) return;
                setActionBusy("pull");
                try { await onPullProfile(); } finally { setActionBusy(null); }
              }}
            >
              {actionBusy === "pull" ? "Récupération..." : "Récupérer"}
            </button>
          </div>
        )}
    </div>
  );
}

/* ------ Bloc INFOS PERSONNELLES + SÉCURITÉ ------ */

function PrivateInfoBlock({
  active,
  onPatch,
  onSave,
  onSync,
  onPull,
}: {
  active: Profile | null;
  onPatch: (patch: Partial<PrivateInfo>) => void;
  onSave?: (full: PrivateInfo) => void;
  onSync?: (full: PrivateInfo) => void;
  onPull?: () => void;
}) {
  const { theme } = useTheme();

  const { sport } = useSport();
  const sportResolved = sport;
  const { t } = useLang();

  // ✅ initial stable : dépend de l'id + des champs sources (évite reset à chaque render)
  const initial: PrivateInfo = React.useMemo(() => {
    const pi = ((active as any)?.privateInfo || {}) as PrivateInfo;
    const prefs = (((active as any)?.preferences || {}) as Partial<PrivateInfo>);
    return {
      // Le nom du profil actif est la source de vérité du surnom affiché.
      // Un ancien privateInfo.nickname ne doit plus faire apparaître une autre
      // identité uniquement dans MON PROFIL.
      nickname: String((active as any)?.name || pi.nickname || ""),
      lastName: String(pi.lastName || ""),
      firstName: String(pi.firstName || ""),
      birthDate: String(pi.birthDate || ""),
      country: String(pi.country || ""),
      city: String(pi.city || ""),
      email: String(pi.email || ""),
      phone: String(pi.phone || ""),
      password: String(pi.password || ""),
      onlineUserId: String((pi as any).onlineUserId || ""),
      onlineEmail: String((pi as any).onlineEmail || ""),
      onlineKey: pi.onlineKey, // 👈 legacy
      appLang: (pi as any).appLang ?? (prefs as any).appLang,
      appTheme: (pi as any).appTheme ?? (prefs as any).appTheme,
      favX01: (pi as any).favX01 ?? (prefs as any).favX01,
      favDoubleOut: (pi as any).favDoubleOut ?? (prefs as any).favDoubleOut,
      ttsVoice: (pi as any).ttsVoice ?? (prefs as any).ttsVoice,
      sfxVolume: (pi as any).sfxVolume ?? (prefs as any).sfxVolume,
    };
  }, [
    (active as any)?.id,
    (active as any)?.name,
    (active as any)?.privateInfo?.nickname,
    (active as any)?.privateInfo?.lastName,
    (active as any)?.privateInfo?.firstName,
    (active as any)?.privateInfo?.birthDate,
    (active as any)?.privateInfo?.country,
    (active as any)?.privateInfo?.city,
    (active as any)?.privateInfo?.email,
    (active as any)?.privateInfo?.phone,
    (active as any)?.privateInfo?.password,
    (active as any)?.privateInfo?.onlineUserId,
    (active as any)?.privateInfo?.onlineEmail,
    (active as any)?.privateInfo?.onlineKey,
    (active as any)?.privateInfo?.appLang,
    (active as any)?.privateInfo?.appTheme,
    (active as any)?.privateInfo?.favX01,
    (active as any)?.privateInfo?.favDoubleOut,
    (active as any)?.privateInfo?.ttsVoice,
    (active as any)?.privateInfo?.sfxVolume,
    (active as any)?.preferences?.appLang,
    (active as any)?.preferences?.appTheme,
    (active as any)?.preferences?.favX01,
    (active as any)?.preferences?.favDoubleOut,
    (active as any)?.preferences?.ttsVoice,
    (active as any)?.preferences?.sfxVolume,
  ]);

  const [fields, setFields] = React.useState<PrivateInfo>(initial);

  // sécurité
  const [newPass, setNewPass] = React.useState("");
  const [newPass2, setNewPass2] = React.useState("");
  const [passError, setPassError] = React.useState<string | null>(null);

  // ✅ resynchronise le formulaire quand la source active change
  // (important pour appareil B : les données online arrivent parfois APRES le premier render)
  const initialSig = React.useMemo(() => JSON.stringify({ ...initial, password: "" }), [initial]);

  React.useEffect(() => {
    setFields(initial);
    setNewPass("");
    setNewPass2("");
    setPassError(null);
  }, [initialSig]);
function handleChange<K extends keyof PrivateInfo>(key: K, value: string) {
    setFields((f) => ({ ...f, [key]: value }));
  }

  function handleCancel() {
    setFields(initial);
    setNewPass("");
    setNewPass2("");
    setPassError(null);
  }

  function handleSubmit() {
    const patch: PrivateInfo = { ...fields };

    // === Nouveau mot de passe ?
    if (newPass || newPass2) {
      if (newPass !== newPass2) {
        setPassError(
          t(
            "profiles.private.passMismatch",
            "Les mots de passe ne correspondent pas."
          )
        );
        return;
      }
      if (newPass.length < 6) {
        setPassError(
          t(
            "profiles.private.passTooShort",
            "Mot de passe trop court (min. 6 caractères)."
          )
        );
        return;
      }

      patch.password = newPass;
    }

    setPassError(null);

    onPatch(patch);
    onSave?.(patch);

    setNewPass("");
    setNewPass2("");
  }

  if (!active) {
    return (
      <div className="subtitle">
        {t(
          "profiles.private.noActive",
          "Aucun profil n’est actuellement sélectionné."
        )}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* ====== INFOS PERSONNELLES ====== */}
      <div
        className="subtitle"
        style={{ fontSize: 12, color: theme.textSoft }}
      >
        {t(
          "profiles.private.hint",
          "Ces informations sont synchronisées avec ton compte. Le mot de passe actuel n'est jamais relu ni affiché."
        )}
      </div>

      <div style={{ display: "grid", gap: 10 }}>
        <PrivateField
          label={t("profiles.private.nickname", "Surnom")}
          value={fields.nickname || ""}
          onChange={(v) => handleChange("nickname", v)}
        />
        <PrivateField
          label={t("profiles.private.firstName", "Prénom")}
          value={fields.firstName || ""}
          onChange={(v) => handleChange("firstName", v)}
        />
        <PrivateField
          label={t("profiles.private.lastName", "Nom")}
          value={fields.lastName || ""}
          onChange={(v) => handleChange("lastName", v)}
        />
        <PrivateField
          label={t("profiles.private.birthDate", "Date de naissance")}
          type="date"
          value={fields.birthDate || ""}
          onChange={(v) => handleChange("birthDate", v)}
        />
        <PrivateField
          label={t("profiles.private.country", "Pays")}
          value={fields.country || ""}
          onChange={(v) => handleChange("country", v)}
        />
        <PrivateField
          label={t("profiles.private.city", "Ville")}
          value={fields.city || ""}
          onChange={(v) => handleChange("city", v)}
        />
        <PrivateField
          label={t("profiles.private.email", "Email")}
          type="email"
          value={fields.email || ""}
          onChange={(v) => handleChange("email", v)}
        />
        <PrivateField
          label={t("profiles.private.phone", "Téléphone")}
          type="tel"
          value={fields.phone || ""}
          onChange={(v) => handleChange("phone", v)}
        />
      </div>

      {/* ====== SÉCURITÉ ====== */}
      <div
        style={{
          marginTop: 6,
          fontWeight: 800,
          fontSize: 13,
          color: theme.primary,
        }}
      >
        {t("profiles.private.security", "Sécurité")}
      </div>

      <div style={{ display: "grid", gap: 10 }}>
        <PrivateField
          label={t(
            "profiles.private.newPassword",
            "Nouveau mot de passe"
          )}
          type="password"
          value={newPass}
          onChange={(v) => setNewPass(v)}
        />
        <PrivateField
          label={t(
            "profiles.private.newPasswordConfirm",
            "Confirmer nouveau mot de passe"
          )}
          type="password"
          value={newPass2}
          onChange={(v) => setNewPass2(v)}
        />

        {passError && (
          <div style={{ fontSize: 11, color: "#ff6666" }}>{passError}</div>
        )}
      </div>

      <PlayerPrefsBlock
        active={active as any}
        value={fields as any}
        onPatch={(patch: Partial<PlayerPrefs>) =>
          setFields((prev) => ({ ...prev, ...(patch as any) }))
        }
        compact
      />

      {/* BOUTONS */}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        <button className="btn sm" onClick={handleCancel}>
          {t("common.cancel", "Annuler")}
        </button>
        <button className="btn ok sm" onClick={handleSubmit}>
          {t("common.save", "Enregistrer")}
        </button>
      </div>
    </div>
  );
}

function PrivateField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
}) {
  const { theme } = useTheme();
  const isPassword = type === "password";
  const [showPassword, setShowPassword] = React.useState(false);
  const inputType = isPassword && showPassword ? "text" : type;

  return (
    <label
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 4,
        fontSize: 12,
      }}
    >
      <span style={{ color: theme.textSoft }}>{label}</span>
      <span style={{ position: "relative", display: "block" }}>
        <input
          type={inputType}
          className="input"
          value={value}
          placeholder={placeholder ?? (isPassword ? "••••••••" : undefined)}
          autoComplete={isPassword ? "new-password" : undefined}
          onChange={(e) => onChange(e.target.value)}
          style={{
            fontSize: 13,
            width: "100%",
            paddingRight: isPassword ? 44 : undefined,
            boxSizing: "border-box",
          }}
        />
        {isPassword ? (
          <button
            type="button"
            onClick={() => setShowPassword((visible) => !visible)}
            aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            title={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            style={{
              position: "absolute",
              right: 7,
              top: "50%",
              transform: "translateY(-50%)",
              width: 32,
              height: 32,
              border: 0,
              borderRadius: 10,
              background: "transparent",
              color: theme.textSoft,
              display: "grid",
              placeItems: "center",
              cursor: "pointer",
              padding: 0,
            }}
          >
            {showPassword ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M3 3l18 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
                <path d="M10.6 10.7a2 2 0 0 0 2.7 2.7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
                <path d="M9.9 4.4A10.8 10.8 0 0 1 12 4.2c5.2 0 8.7 4.7 9.5 6.1a3.4 3.4 0 0 1 0 3.4 15.8 15.8 0 0 1-2.4 3.1M6.3 6.3A16.7 16.7 0 0 0 2.5 10.3a3.4 3.4 0 0 0 0 3.4c.8 1.4 4.3 6.1 9.5 6.1 1.5 0 2.8-.4 4-.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M2.5 10.3a3.4 3.4 0 0 0 0 3.4c.8 1.4 4.3 6.1 9.5 6.1s8.7-4.7 9.5-6.1a3.4 3.4 0 0 0 0-3.4C20.7 8.9 17.2 4.2 12 4.2S3.3 8.9 2.5 10.3Z" stroke="currentColor" strokeWidth="1.8"/>
                <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8"/>
              </svg>
            )}
          </button>
        ) : null}
      </span>
    </label>
  );
}

/* ------ Bloc AMIS FUSIONNÉ ------ */

function FriendsMergedBlock({ friends, loading = false, error = null, onRefresh }: { friends: FriendLike[]; loading?: boolean; error?: string | null; onRefresh?: () => void }) {
  const { theme } = useTheme();

  const { sport } = useSport();
  const sportResolved = sport;
  const { t } = useLang();

  const [open, setOpen] = React.useState(true);

  const order: Record<string, number> = { online: 0, away: 1, offline: 2 };

  const merged = [...friends]
    .filter((f) => !!String((f as any)?.id || (f as any)?.userId || "").trim())
    .sort((a, b) => {
      const sa = order[(a.status as string) ?? "offline"] ?? 2;
      const sb = order[(b.status as string) ?? "offline"] ?? 2;
      if (sa !== sb) return sa - sb;
      return (a.name || "").localeCompare(b.name || "");
    });

  return (
    <div>
      <button
        className="row-between"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        style={{
          width: "100%",
          background: "transparent",
          color: theme.text,
          border: 0,
          padding: "4px 0",
          cursor: "pointer",
          fontWeight: 700,
          fontSize: 14,
        }}
      >
        <span>
          {t("profiles.friends.header", "Amis ({count})").replace(
            "{count}",
            String(merged.length)
          )}
        </span>
        <span
          className="subtitle"
          aria-hidden
          style={{
            display: "inline-block",
            transform: `rotate(${open ? 0 : -90}deg)`,
            transition: "transform .15s ease",
          }}
        >
          ▾
        </span>
      </button>

      {open && (
        <div className="list" style={{ marginTop: 6 }}>
          <div className="row-between" style={{ gap: 8, marginBottom: 6 }}>
            <span className="subtitle" style={{ fontSize: 11 }}>
              {loading ? "Synchronisation NAS…" : "Liste synchronisée avec l’onglet Online"}
            </span>
            {onRefresh ? (
              <button
                type="button"
                onClick={onRefresh}
                className="btn small"
                style={{ fontSize: 11, padding: "5px 9px" }}
              >
                Recharger
              </button>
            ) : null}
          </div>
          {error ? <div style={{ color: "#ff8a8a", fontSize: 12, fontWeight: 800, marginBottom: 6 }}>{error}</div> : null}
          {merged.length === 0 ? (
            <div className="subtitle">
              {t("profiles.friends.empty", "Aucun ami pour l’instant")}
            </div>
          ) : (
            merged.map((f) => {
              const AVA = 44;
              const MEDALLION = AVA;
              const STAR = 8;

              const stats: any = f.stats || {};
              const avg = Number(stats.currentAvg3 ?? stats.currentAvg3D ?? stats.x01CurrentAvg3D ?? stats.avg3 ?? 0);
              const best = Number(stats.bestVisit ?? 0);
              const winRate = (() => {
                if (Number.isFinite(stats.winRate)) return Math.round(stats.winRate);
                const wins = Number(stats.wins ?? 0);
                const games = Number(stats.games ?? 0);
                if (games > 0) return Math.round((wins / games) * 100);
                return 0;
              })();

              return (
                <div
                  className="item"
                  key={f.id}
                  style={{
                    background: theme.bg,
                    alignItems: "center",
                    gap: 10,
                    flexWrap: "wrap",
                  }}
                >
                  <div
                    className="row"
                    style={{ gap: 10, minWidth: 0, flex: 1 }}
                  >
                    <div
                      style={{
                        position: "relative",
                        width: AVA,
                        height: AVA,
                        flex: "0 0 auto",
                      }}
                    >
                      <div
                        aria-hidden
                        style={{
                          position: "absolute",
                          left: -(STAR / 2),
                          top: -(STAR / 2),
                          width: MEDALLION + STAR,
                          height: MEDALLION + STAR,
                          pointerEvents: "none",
                        }}
                      >
                        <ProfileStarRing
                          anchorSize={MEDALLION}
                          gapPx={2}
                          starSize={STAR}
                          stepDeg={10}
                          avg3d={avg}
                        />
                      </div>

                      <AvatarLite
                        size={AVA}
                        profileId={String((f as any)?.id || "")}
                        src={buildAvatarSrc({
                          avatarUrl: (f as any)?.avatarUrl || null,
                          avatarDataUrl: (f as any)?.avatarDataUrl || null,
                          avatarUpdatedAt: (f as any)?.avatarUpdatedAt ?? null,
                        })}
                        label={f.name?.[0]?.toUpperCase() || "?"}
                      />
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 700,
                          whiteSpace: "nowrap",
                          textAlign: "left",
                        }}
                      >
                        {f.name || "—"}
                      </div>
                      <div
                        className="subtitle"
                        style={{ fontSize: 11, whiteSpace: "nowrap" }}
                      >
                        {t(
                          "profiles.friends.stats",
                          "AVG3D : {avg} · Best : {best} · Win : {win}%"
                        )
                          .replace(
                            "{avg}",
                            (Math.round(avg * 10) / 10).toFixed(1)
                          )
                          .replace("{best}", String(best))
                          .replace("{win}", String(winRate))}
                      </div>
                    </div>
                  </div>

                  <span
                    className="subtitle"
                    style={{ whiteSpace: "nowrap", fontSize: 11 }}
                  >
                    {f.status === "online"
                      ? t("status.online", "En ligne")
                      : f.status === "away"
                      ? t("status.away", "Absent")
                      : t("status.offline", "Hors ligne")}
                  </span>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

/* ------ Bloc connexion + création de compte ------ */

function UnifiedAuthBlock({
  profiles,
  onConnect,
  onCreate,
  onHydrateProfile,
  autoFocus = false,
  autoFocusCreate = false,
}: {
  profiles: Profile[];
  onConnect: (id: string) => void;
  onCreate: (
    name: string,
    file?: File | null,
    privateInfo?: Partial<{
      nickname?: string;
      lastName?: string;
      firstName?: string;
      birthDate?: string;
      country?: string;
      city?: string;
      email?: string;
      phone?: string;
      password?: string;
      onlineUserId?: string;
      onlineEmail?: string;
      onlineKey?: string;
      appLang?: Lang;
      appTheme?: ThemeId;
    }>
  ) => void;
  onHydrateProfile?: (
    id: string,
    patch: Partial<{
      nickname?: string;
      lastName?: string;
      firstName?: string;
      birthDate?: string;
      country?: string;
      city?: string;
      email?: string;
      phone?: string;
      password?: string;
      onlineUserId?: string;
      onlineEmail?: string;
      onlineKey?: string;
      appLang?: Lang;
      appTheme?: ThemeId;
    }>
  ) => void;
  autoFocus?: boolean;
  autoFocusCreate?: boolean;
}) {
  const { t, setLang, lang } = useLang();
  const { theme, themeId, setThemeId } = useTheme() as any;
  const { signup: onlineSignup, login: onlineLogin } = useAuthOnline();

  const primary = theme.primary as string;

  type PrivateInfo = {
    nickname?: string;
    lastName?: string;
    firstName?: string;
    birthDate?: string;
    country?: string;
    city?: string;
    email?: string;
    phone?: string;
    password?: string;
    onlineUserId?: string;
    onlineEmail?: string;
    onlineKey?: string;
    appLang?: Lang;
    appTheme?: ThemeId;
  };

  // Connexion
  const [loginEmail, setLoginEmail] = React.useState("");
  const [loginPassword, setLoginPassword] = React.useState("");
  const [loginError, setLoginError] = React.useState<string | null>(null);

  // Création
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [password2, setPassword2] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [birthDate, setBirthDate] = React.useState("");
  const [country, setCountry] = React.useState("");
  const [file, setFile] = React.useState<File | null>(null);
  const [preview, setPreview] = React.useState<string | null>(null);
  // thème + langue appliqués à l’app
  const [uiTheme, setUiTheme] = React.useState<ThemeId>(
    (themeId as ThemeId) || "gold"
  );
  const [uiLang, setUiLangState] = React.useState<Lang>(lang);

  const createRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (autoFocusCreate) createRef.current?.focus();
  }, [autoFocusCreate]);

  React.useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const r = new FileReader();
    r.onload = () => setPreview(String(r.result));
    r.readAsDataURL(file);
  }, [file]);

  // listes thèmes et langues (mêmes que Settings.tsx)
  const themeOptions: { id: ThemeId; label: string }[] = React.useMemo(
    () => [
      { id: "gold", label: t("settings.theme.gold.label", "Or néon") },
      { id: "pink", label: t("settings.theme.pink.label", "Rose fluo") },
      {
        id: "petrol",
        label: t("settings.theme.petrol.label", "Bleu pétrole"),
      },
      { id: "green", label: t("settings.theme.green.label", "Vert néon") },
      { id: "magenta", label: t("settings.theme.magenta.label", "Magenta") },
      { id: "red", label: t("settings.theme.red.label", "Rouge") },
      { id: "orange", label: t("settings.theme.orange.label", "Orange") },
      { id: "white", label: t("settings.theme.white.label", "Blanc") },
      {
        id: "blueNight",
        label: t("settings.theme.blueNight.label", "Bleu nuit"),
      },
      {
        id: "blueOcean",
        label: t("settings.theme.blueOcean.label", "Bleu océan"),
      },
      {
        id: "limeYellow",
        label: t("settings.theme.limeYellow.label", "Vert jaune"),
      },
      { id: "sage", label: t("settings.theme.sage.label", "Vert sauge") },
      { id: "skyBlue", label: t("settings.theme.skyBlue.label", "Bleu pastel") },
      {
        id: "darkTitanium",
        label: t("settings.theme.darkTitanium.label", "Titane sombre"),
      },
      {
        id: "darkCarbon",
        label: t("settings.theme.darkCarbon.label", "Carbone"),
      },
      {
        id: "darkFrost",
        label: t("settings.theme.darkFrost.label", "Givre sombre"),
      },
      {
        id: "darkObsidian",
        label: t("settings.theme.darkObsidian.label", "Obsidienne"),
      },
    ],
    [t]
  );

  const langOptions: { id: Lang; label: string }[] = React.useMemo(
    () => [
      { id: "fr", label: t("lang.fr", "Français") },
      { id: "en", label: t("lang.en", "English") },
      { id: "es", label: t("lang.es", "Español") },
      { id: "de", label: t("lang.de", "Deutsch") },
      { id: "it", label: t("lang.it", "Italiano") },
      { id: "pt", label: t("lang.pt", "Português") },
      { id: "nl", label: t("lang.nl", "Nederlands") },
      { id: "ru", label: t("lang.ru", "Русский") },
      { id: "zh", label: t("lang.zh", "中文") },
      { id: "ja", label: t("lang.ja", "日本語") },
      { id: "ar", label: t("lang.ar", "العربية") },
      { id: "hi", label: t("lang.hi", "हिन्दी") },
      { id: "tr", label: t("lang.tr", "Türkçe") },
      { id: "da", label: t("lang.da", "Dansk") },
      { id: "no", label: t("lang.no", "Norsk") },
      { id: "sv", label: t("lang.sv", "Svenska") },
      { id: "is", label: t("lang.is", "Íslenska") },
      { id: "pl", label: t("lang.pl", "Polski") },
      { id: "ro", label: t("lang.ro", "Română") },
      { id: "sr", label: t("lang.sr", "Српски") },
      { id: "hr", label: t("lang.hr", "Hrvatski") },
      { id: "cs", label: t("lang.cs", "Čeština") },
    ],
    [t]
  );

  // LOGIN
  async function submitLogin() {
    const emailNorm = loginEmail.trim().toLowerCase();
    const pass = loginPassword;

    if (!emailNorm || !pass) {
      setLoginError(
        t("profiles.auth.login.missing", "Merci de renseigner l’email et le mot de passe.")
      );
      return;
    }

    setLoginError(null);

    // 1) Connexion online
    try {
      await onlineLogin({ email: emailNorm, password: pass, nickname: undefined });
    } catch (err) {
      console.warn("[profiles] online login error:", err);
      setLoginError(
        t("profiles.auth.login.error", "Email ou mot de passe incorrect, ou compte inexistant.")
      );
      return;
    }

    // 2) UID Supabase (source de vérité)
    let uid: string | null = null;
    try {
      const sessionAny = await (await getOnlineApi()).getCurrentSession();
      uid = String(sessionAny?.user?.id || "").trim() || null;
    } catch (err) {
      console.warn("[profiles] getCurrentSession after login error:", err);
    }

    if (!uid) {
      setLoginError(
        t(
          "profiles.auth.login.uidMissing",
          "Connexion réussie mais UID introuvable. Rafraîchis puis réessaie."
        )
      );
      return;
    }

    // 3) Profil local déjà lié à cet UID
    let match: Profile | null =
      profiles.find((p) => {
        const pi = ((p as any).privateInfo || {}) as PrivateInfo;
        return String((pi as any).onlineUserId || "") === uid;
      }) || null;

    // 4) Fallback legacy: email
    if (!match) {
      match =
        profiles.find((p) => {
          const pi = ((p as any).privateInfo || {}) as PrivateInfo;
          const pe = String(pi.email || "").trim().toLowerCase();
          return !!pe && pe === emailNorm;
        }) || null;
    }

    // 5) Aucun profil local déjà lié -> on crée TOUJOURS un profil compte dédié.
    // On ne détourne plus le premier profil local existant, sinon on mélange avatars,
    // préférences et données entre profil actif et profils locaux.
    if (!match) {
      let displayName = (emailNorm ? emailNorm.split("@")[0] : "Joueur");
      try {
        const session = await (await getOnlineApi()).getCurrentSession();
        displayName = session?.user.user_metadata?.full_name || session?.user.user_metadata?.name || session?.user.user_metadata?.nickname || session?.user.nickname || (session?.user.email ? String(session.user.email).split("@")[0] : "Joueur");
      } catch (err) {
        console.warn("[profiles] getCurrentSession after login error:", err);
      }

      const privateInfo: Partial<PrivateInfo> = {
        email: emailNorm,
        // ⚠️ on ne stocke PAS le mot de passe en local (sécurité)
        password: "",
        onlineUserId: uid,
        onlineEmail: emailNorm,
      };

      onCreate(displayName, null, privateInfo);
      return;
    }

    // 6) Patch liaison UID (et on nettoie le mot de passe local)
    const pi = ((match as any).privateInfo || {}) as PrivateInfo;
    const patched: Partial<PrivateInfo> = {
      ...pi,
      email: emailNorm,
      password: "",
      onlineUserId: uid,
      onlineEmail: emailNorm,
    };

    onHydrateProfile?.((match as any).id, patched);
    onConnect((match as any).id);
  }

  async function submitCreate() {
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedPass = password;
    const trimmedPass2 = password2;

    if (!trimmedName || !trimmedEmail || !trimmedPass) {
      alert(
        t(
          "profiles.auth.create.missing",
          "Merci de renseigner au minimum le nom du profil, l’email et le mot de passe."
        )
      );
      return;
    }

    if (trimmedPass !== trimmedPass2) {
      alert(t("profiles.auth.create.passwordMismatch", "Les mots de passe ne correspondent pas."));
      return;
    }

    if (!country.trim()) {
      alert(t("profiles.auth.create.countryMissing", "Merci de renseigner ton pays."));
      return;
    }

    // legacy : clé online stable (hash d’email) si tu l’utilises encore ailleurs
    let onlineKey: string | null = null;
    try {
      onlineKey = await sha256(trimmedEmail);
    } catch (err) {
      console.warn("[profiles] sha256 error (create):", err);
    }

    // On évite les doublons (par email + onlineKey legacy)
    const already = profiles.find((p) => {
      const pi = ((p as any).privateInfo || {}) as PrivateInfo;
      const pe = String(pi.email || "").trim().toLowerCase();
      const ok = (pi as any).onlineKey || null;
      if (onlineKey && ok === onlineKey) return true;
      if (pe && pe === trimmedEmail) return true;
      return false;
    });

    if (already) {
      alert(t("profiles.auth.create.emailExists", "Un compte existe déjà avec cet email."));
      return;
    }

    // 1) Création du compte online (pour récupérer l’UID)
    let uid: string | null = null;
    try {
      await onlineSignup({ email: trimmedEmail, nickname: trimmedName, password: trimmedPass });
      const sessionAny = await (await getOnlineApi()).getCurrentSession();
      uid = String(sessionAny?.user?.id || "").trim() || null;
    } catch (err) {
      console.warn("[profiles] online signup error:", err);
      uid = null;
    }

    const privateInfo: Partial<PrivateInfo> = {
      email: trimmedEmail,
      // ⚠️ on ne stocke PAS le mot de passe en local (sécurité)
      password: "",
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      birthDate: birthDate || "",
      country: country || "",
      appLang: uiLang,
      appTheme: uiTheme,
      ...(uid ? { onlineUserId: uid, onlineEmail: trimmedEmail } : {}),
      onlineKey: onlineKey || undefined,
    };

    onCreate(trimmedName, file, privateInfo);

    // Applique immédiatement thème + langue à l’app
    try {
      setLang(uiLang);
    } catch {}
    try {
      setThemeId(uiTheme);
    } catch {}

    setName("");
    setEmail("");
    setPassword("");
    setPassword2("");
    setFirstName("");
    setLastName("");
    setBirthDate("");
    setCountry("");
    setFile(null);
    setPreview(null);
  }

  return (
    <div style={{ display: "grid", gap: 14 }}>
      {/* Connexion */}
      <div
        style={{
          padding: 12,
          borderRadius: 14,
          border: `1px solid ${theme.borderSoft}`,
          background: theme.card,
        }}
      >
        <div
          style={{
            fontWeight: 800,
            fontSize: 14,
            marginBottom: 6,
            color: primary,
          }}
        >
          {t("profiles.auth.login.title", "Se connecter")}
        </div>
        <div
          className="subtitle"
          style={{ fontSize: 12, color: theme.textSoft, marginBottom: 8 }}
        >
          {t(
            "profiles.auth.login.subtitle",
            "Entre l’email et le mot de passe de ton compte existant."
          )}
        </div>

        <div style={{ display: "grid", gap: 8 }}>
          <input
            className="input"
            type="email"
            placeholder={t(
              "profiles.private.email",
              "Adresse mail"
            )}
            value={loginEmail}
            onChange={(e) => setLoginEmail(e.target.value)}
          />
          <input
            className="input"
            type="password"
            placeholder={t(
              "profiles.private.password",
              "Mot de passe"
            )}
            value={loginPassword}
            onChange={(e) => setLoginPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submitLogin()}
          />
          {loginError && (
            <div
              className="subtitle"
              style={{ color: "#ff6666", fontSize: 11 }}
            >
              {loginError}
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button
              className="btn primary sm"
              onClick={submitLogin}
              style={{
                background: `linear-gradient(180deg, ${primary}, ${primary}AA)`,
                color: "#000",
                fontWeight: 700,
              }}
            >
              {t("profiles.auth.login.btn", "Connexion")}
            </button>
          </div>
        </div>
      </div>

      {/* Création */}
      <div
        style={{
          padding: 12,
          borderRadius: 14,
          border: `1px solid ${theme.borderSoft}`,
          background: theme.card,
        }}
      >
        <div
          style={{
            fontWeight: 800,
            fontSize: 14,
            marginBottom: 6,
            color: primary,
          }}
        >
          {t("profiles.auth.create.title", "Créer un compte")}
        </div>
        <div
          className="subtitle"
          style={{ fontSize: 12, color: theme.textSoft, marginBottom: 8 }}
        >
          {t(
            "profiles.auth.create.subtitle",
            "Un compte est lié à un profil local et à toutes ses statistiques."
          )}
        </div>

        <div
          className="row"
          style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}
        >
          <label
            title={t("profiles.locals.add.avatar", "Avatar")}
            style={{
              width: 44,
              height: 44,
              borderRadius: "50%",
              overflow: "hidden",
              border: `1px solid ${theme.borderSoft}`,
              display: "grid",
              placeItems: "center",
              background: theme.card,
              cursor: "pointer",
              flex: "0 0 auto",
            }}
          >
            <input
              type="file"
              accept="image/*,.png,.jpg,.jpeg,.jfif,.webp,.gif,.avif,.bmp,.heic,.heif"
              style={{ display: "none" }}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            {preview ? (
              <img
                src={preview}
                alt=""
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                }}
              />
            ) : (
              <span className="subtitle" style={{ fontSize: 11 }}>
                {t("profiles.locals.add.avatar", "Avatar")}
              </span>
            )}
          </label>

          <input
            ref={createRef}
            className="input"
            placeholder={t(
              "profiles.auth.create.placeholderName",
              "Nom du profil (pseudo affiché)"
            )}
            value={name}
            onChange={(e) => setName(e.target.value)}
            style={{ flex: 1, minWidth: 140 }}
          />
        </div>

        <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
          <input
            className="input"
            type="email"
            placeholder={t(
              "profiles.private.email",
              "Adresse mail"
            )}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <div className="row" style={{ gap: 8 }}>
            <input
              className="input"
              type="password"
              placeholder={t(
                "profiles.private.password",
                "Mot de passe"
              )}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <input
              className="input"
              type="password"
              placeholder={t(
                "profiles.auth.create.passwordConfirm",
                "Confirmer"
              )}
              value={password2}
              onChange={(e) => setPassword2(e.target.value)}
            />
          </div>

          <div className="row" style={{ gap: 8 }}>
            <input
              className="input"
              placeholder={t(
                "profiles.private.firstName",
                "Prénom"
              )}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
            />
            <input
              className="input"
              placeholder={t("profiles.private.lastName", "Nom")}
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />
          </div>

          <input
            className="input"
            type="date"
            placeholder={t(
              "profiles.private.birthDate",
              "Date de naissance"
            )}
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
          />

          <input
            className="input"
            placeholder={t("profiles.private.country", "Pays")}
            value={country}
            onChange={(e) => setCountry(e.target.value)}
          />

          {/* Choix thème visuel */}
          <div>
            <div
              className="subtitle"
              style={{ fontSize: 11, color: theme.textSoft, marginBottom: 2 }}
            >
              {t(
                "profiles.auth.create.themeLabel",
                "Thème visuel"
              )}
            </div>
            <select
              className="input"
              value={uiTheme}
              onChange={(e) => setUiTheme(e.target.value as ThemeId)}
            >
              {themeOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Choix langue app */}
          <div>
            <div
              className="subtitle"
              style={{ fontSize: 11, color: theme.textSoft, marginBottom: 2 }}
            >
              {t(
                "profiles.auth.create.langLabel",
                "Langue de l’application"
              )}
            </div>
            <select
              className="input"
              value={uiLang}
              onChange={(e) => setUiLangState(e.target.value as Lang)}
            >
              {langOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div
            className="subtitle"
            style={{ fontSize: 11, color: theme.textSoft }}
          >
            {t(
              "profiles.auth.create.langHint",
              "Le pays, la langue et le thème pourront être modifiés ensuite dans les réglages."
            )}
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button
              className="btn primary sm"
              onClick={submitCreate}
              style={{
                background: `linear-gradient(180deg, ${primary}, ${primary}AA)`,
                color: "#000",
                fontWeight: 700,
              }}
            >
              {t("profiles.auth.create.btn", "Créer le compte")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ----- NOUVELLE refonte Profils locaux : création + carrousel ----- */

type LocalProfilesSection = "create" | "list" | "associate";
type LocalAssociationSection = "linked" | "unlinked";

function LocalSectionTab({
  active,
  label,
  onClick,
  accent,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  accent: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        minWidth: 0,
        minHeight: 46,
        borderRadius: 15,
        border: `1px solid ${active ? accent : `${accent}55`}`,
        background: active
          ? `linear-gradient(180deg, ${accent}44, ${accent}16)`
          : "linear-gradient(180deg, rgba(255,255,255,.045), rgba(0,0,0,.18))",
        color: active ? "#fff" : "rgba(255,255,255,.72)",
        fontSize: 12,
        fontWeight: 950,
        letterSpacing: 1.05,
        textTransform: "uppercase",
        boxShadow: active ? `0 0 18px ${accent}55, inset 0 1px 0 rgba(255,255,255,.14)` : "none",
        cursor: "pointer",
        padding: "8px 5px",
      }}
    >
      {label}
    </button>
  );
}

type LocalProfileActionIconName = "edit" | "avatar" | "dartset" | "purge" | "delete";

function LocalProfileActionGlyph({
  name,
  size = 23,
}: {
  name: LocalProfileActionIconName;
  size?: number;
}) {
  const strokeProps = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;

  if (name === "edit") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <path {...strokeProps} d="m4 16-.8 4 4-.8L18.5 7.9l-3.2-3.2L4 16Z" />
        <path {...strokeProps} d="m13.8 6.2 3.2 3.2" />
        <path {...strokeProps} d="M3 21h18" />
      </svg>
    );
  }

  if (name === "avatar") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <circle {...strokeProps} cx="12" cy="8" r="3.3" />
        <path {...strokeProps} d="M5 20a7 7 0 0 1 14 0" />
        <path {...strokeProps} d="M18.5 3.5v4" />
        <path {...strokeProps} d="M16.5 5.5h4" />
      </svg>
    );
  }

  if (name === "dartset") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <circle {...strokeProps} cx="10" cy="12" r="6.5" />
        <circle {...strokeProps} cx="10" cy="12" r="2.5" />
        <path {...strokeProps} d="m14.5 7.5 5-5" />
        <path {...strokeProps} d="m16.5 2.5 3 0 0 3" />
        <path {...strokeProps} d="m12.2 9.8 5.2-5.2" />
      </svg>
    );
  }

  if (name === "purge") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
        <path {...strokeProps} d="M4 20V9" />
        <path {...strokeProps} d="M9 20V5" />
        <path {...strokeProps} d="M14 20v-7" />
        <path {...strokeProps} d="M19 20v-4" />
        <path {...strokeProps} d="M17.5 5.5a4 4 0 1 0 1.2 3" />
        <path {...strokeProps} d="M18.7 3v5h-5" />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path {...strokeProps} d="M4 7h16" />
      <path {...strokeProps} d="M9 3h6l1 4H8l1-4Z" />
      <path {...strokeProps} d="m6 7 1 14h10l1-14" />
      <path {...strokeProps} d="M10 11v6" />
      <path {...strokeProps} d="M14 11v6" />
    </svg>
  );
}

function LocalProfileActionButton({
  icon,
  label,
  title,
  accent,
  active = false,
  danger = false,
  onClick,
}: {
  icon: LocalProfileActionIconName;
  label: string;
  title: string;
  accent: string;
  active?: boolean;
  danger?: boolean;
  onClick: () => void;
}) {
  const tone = danger ? "#ff5f72" : accent;
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      style={{
        minWidth: 0,
        minHeight: 66,
        padding: "8px 4px 7px",
        borderRadius: 16,
        border: `1px solid ${active || danger ? tone : `${accent}66`}`,
        background: active
          ? `linear-gradient(180deg, ${accent}42, ${accent}16)`
          : danger
            ? "linear-gradient(180deg, rgba(255,95,114,.17), rgba(255,95,114,.055))"
            : "linear-gradient(180deg, rgba(255,255,255,.055), rgba(0,0,0,.2))",
        color: danger ? "#ff8795" : "#fff",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
        boxShadow: active
          ? `0 0 0 1px ${accent}44 inset, 0 0 16px ${accent}77`
          : danger
            ? "0 0 12px rgba(255,95,114,.18), inset 0 1px 0 rgba(255,255,255,.08)"
            : "inset 0 1px 0 rgba(255,255,255,.08), 0 5px 12px rgba(0,0,0,.28)",
        cursor: "pointer",
        transition: "transform .12s ease, border-color .16s ease, box-shadow .16s ease",
      }}
    >
      <span
        style={{
          lineHeight: 0,
          filter: `drop-shadow(0 0 5px ${tone}99)`,
        }}
      >
        <LocalProfileActionGlyph name={icon} />
      </span>
      <span
        style={{
          maxWidth: "100%",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          fontSize: 9.5,
          lineHeight: 1,
          fontWeight: 950,
          letterSpacing: .45,
          textTransform: "uppercase",
        }}
      >
        {label}
      </span>
    </button>
  );
}

function FavoriteDartSetBadge({
  profileId,
  accent,
  size = 32,
  style,
}: {
  profileId?: string | null;
  accent: string;
  size?: number;
  style?: React.CSSProperties;
}) {
  const readFavorite = React.useCallback((): DartSet | null => {
    try {
      return profileId ? (getFavoriteDartSetForProfile(String(profileId)) || null) : null;
    } catch {
      return null;
    }
  }, [profileId]);
  const [favorite, setFavorite] = React.useState<DartSet | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    let cancelIdle: (() => void) | null = null;
    const refresh = () => {
      cancelIdle?.();
      cancelIdle = scheduleRuntimeIdle(() => {
        if (!cancelled) setFavorite(readFavorite());
      }, { timeoutMs: 2_500, fallbackDelayMs: 300 });
    };
    refresh();
    if (typeof window === "undefined") return () => { cancelled = true; cancelIdle?.(); };
    const events = ["dc-dartsets-updated", "dc-user-media-restored", "dc-background-restore-finished", "storage"];
    for (const eventName of events) window.addEventListener(eventName, refresh as EventListener);
    return () => {
      cancelled = true;
      cancelIdle?.();
      for (const eventName of events) window.removeEventListener(eventName, refresh as EventListener);
    };
  }, [readFavorite]);

  if (!favorite) return null;

  return (
    <span
      title={`Set préféré : ${favorite.name || "Set de fléchettes"}`}
      aria-label={`Set préféré ${favorite.name || ""}`}
      style={{
        position: "absolute",
        left: 2,
        bottom: 2,
        zIndex: 12,
        width: size,
        height: size,
        borderRadius: "50%",
        display: "grid",
        placeItems: "center",
        overflow: "hidden",
        background: "rgba(3,8,18,.97)",
        border: `1px solid ${accent}`,
        boxShadow: `0 0 11px ${accent}66, 0 7px 16px rgba(0,0,0,.55)`,
        color: "#fff",
        fontSize: Math.max(13, Math.round(size * 0.48)),
        lineHeight: 1,
        ...style,
      }}
    >
      <DartSetImage
        set={favorite}
        preferThumb
        alt=""
        loading="lazy"
        recovery="local"
        fallback={<span aria-hidden>🎯</span>}
        style={{
          width: "100%",
          height: "100%",
          objectFit: (favorite as any)?.kind === "photo" ? "cover" : "contain",
        }}
      />
    </span>
  );
}

function LocalGridFavoriteDartSetBadge({
  set,
  accent,
  size = 29,
  style,
}: {
  set?: DartSet | null;
  accent: string;
  size?: number;
  style?: React.CSSProperties;
}) {
  if (!set) return null;
  return (
    <span
      title={`Set préféré : ${set.name || "Set de fléchettes"}`}
      aria-label={`Set préféré ${set.name || ""}`}
      style={{
        position: "absolute",
        left: 2,
        bottom: 2,
        zIndex: 12,
        width: size,
        height: size,
        borderRadius: "50%",
        display: "grid",
        placeItems: "center",
        overflow: "hidden",
        background: "rgba(3,8,18,.97)",
        border: `1px solid ${accent}`,
        boxShadow: `0 0 9px ${accent}55, 0 5px 12px rgba(0,0,0,.45)`,
        ...style,
      }}
    >
      <DartSetImage
        set={set}
        preferThumb
        alt=""
        loading="lazy"
        recovery="local"
        fallback={<span aria-hidden>🎯</span>}
        style={{
          width: "100%",
          height: "100%",
          objectFit: (set as any)?.kind === "photo" ? "cover" : "contain",
        }}
      />
    </span>
  );
}

function LocalCountryFlagBadge({
  profile,
  accent,
  size = 32,
  style,
}: {
  profile: any;
  accent: string;
  size?: number;
  style?: React.CSSProperties;
}) {
  const country = String(profile?.privateInfo?.country || profile?.private_info?.country || profile?.country || "").trim();
  const flag = getCountryFlag(country);
  if (!flag) return null;
  return (
    <span
      title={country || undefined}
      aria-label={country ? `Pays : ${country}` : "Pays"}
      style={{
        position: "absolute",
        right: 2,
        bottom: 2,
        zIndex: 12,
        width: size,
        height: size,
        borderRadius: "50%",
        display: "grid",
        placeItems: "center",
        overflow: "hidden",
        background: "rgba(3,8,18,.97)",
        border: `1px solid ${accent}`,
        boxShadow: `0 0 11px ${accent}66, 0 7px 16px rgba(0,0,0,.55)`,
        fontSize: Math.max(14, Math.round(size * 0.55)),
        lineHeight: 1,
        ...style,
      }}
    >
      <span style={{ transform: "translateY(-1px)" }}>{flag}</span>
    </span>
  );
}


// ---------------------------------------------------------------------------
// PERF V73 — chemin ultra-léger réservé à la grille PROFILS LOCAUX.
// Point chaud réel constaté sur Android : 9 cartes pouvaient décoder simultanément
// 9 grosses data:image pleine résolution. Même avec decoding="async", la WebView
// saturait le thread de rendu et la navigation devenait inutilisable.
//
// Règle V73 :
// 1) premier paint = cache miniature / URL légère / initiales ;
// 2) fallback IndexedDB chargé dans une petite file (2 jobs max) ;
// 3) grosse data:image du profil uniquement en DERNIER recours et donc étalée.
// Aucun NAS/R2 et aucun scan global du store sur cette grille.
// ---------------------------------------------------------------------------
const localGridAvatarResolved = new Map<string, { revision: number; src: string }>();
const localGridAvatarPending = new Map<string, Promise<string>>();
const localGridAvatarFailed = new Map<string, Set<string>>();

function localGridAvatarWasFailed(profileId: string, src: string): boolean {
  if (!profileId || !src) return false;
  return localGridAvatarFailed.get(profileId)?.has(src) === true;
}

function markLocalGridAvatarFailed(profileId: string, src: string): void {
  if (!profileId || !src) return;
  const set = localGridAvatarFailed.get(profileId) || new Set<string>();
  set.add(src);
  localGridAvatarFailed.set(profileId, set);
  localGridAvatarResolved.delete(profileId);
}
type LocalGridAvatarJob = { profile: any; resolve: (src: string) => void };
const localGridAvatarQueue: LocalGridAvatarJob[] = [];
let localGridAvatarWorkers = 0;
const LOCAL_GRID_AVATAR_MAX_WORKERS = 2;
const LOCAL_GRID_INLINE_FAST_MAX_CHARS = 280_000;

function normalizeLocalGridAvatarSrc(value: unknown): string {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw || raw.startsWith("data:image/svg+xml")) return "";
  if (/^data:image\//i.test(raw) || /^blob:/i.test(raw)) return raw;
  if (/^https?:\/\//i.test(raw) || raw.startsWith("/media/")) return resolveRuntimeMediaUrl(raw).replace(/ /g, "%20");
  if (raw.startsWith("/assets/") || raw.startsWith("/images/") || raw.startsWith("./") || raw.startsWith("../")) return raw.replace(/ /g, "%20");
  if (/\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i.test(raw)) return raw.replace(/ /g, "%20");
  return "";
}

function isLocalGridFastInline(src: string): boolean {
  return /^data:image\//i.test(src) && src.length <= LOCAL_GRID_INLINE_FAST_MAX_CHARS;
}

function getLocalGridAvatarImmediate(profile: any): string {
  const id = String(profile?.id || "").trim();
  const revision = Number(profile?.avatarUpdatedAt || 0) || 0;
  const cachedResolved = id ? localGridAvatarResolved.get(id) : null;
  if (
    cachedResolved &&
    (!revision || cachedResolved.revision >= revision) &&
    !localGridAvatarWasFailed(id, cachedResolved.src)
  ) return cachedResolved.src;

  const fast: any = id ? getAvatarCacheFast(id) : null;
  const fastCandidates = Number(fast?.avatarUpdatedAt || 0) >= revision ? [fast?.avatarThumbDataUrl, fast?.avatarDataUrl, fast?.avatarUrl] : [];
  for (const candidate of fastCandidates) {
    const src = normalizeLocalGridAvatarSrc(candidate);
    if (!src || localGridAvatarWasFailed(id, src)) continue;
    if (!/^data:image\//i.test(src) || isLocalGridFastInline(src)) return src;
  }

  // IMPORTANT : ne jamais envoyer immédiatement une photo base64 pleine résolution
  // aux 9 <img> de la grille. Les URLs/asset légers restent autorisés au premier paint.
  const directLight = [profile?.avatarThumbDataUrl, profile?.avatarDataUrl, profile?.avatarUrl, profile?.avatarPath, profile?.photoUrl, profile?.avatar];
  for (const candidate of directLight) {
    const src = normalizeLocalGridAvatarSrc(candidate);
    if (!src || localGridAvatarWasFailed(id, src)) continue;
    if (!/^data:image\//i.test(src) || isLocalGridFastInline(src)) return src;
  }
  return "";
}

async function loadLocalGridAvatarNow(profile: any): Promise<string> {
  const id = String(profile?.id || "").trim();
  if (!id) return "";
  const revision = Number(profile?.avatarUpdatedAt || 0) || 0;

  const immediate = getLocalGridAvatarImmediate(profile);
  if (immediate) {
    localGridAvatarResolved.set(id, { revision, src: immediate });
    return immediate;
  }

  // Le coffre avatar contient normalement une miniature compactée (~320px).
  const local = await readLocalUserMediaFallback(profileAvatarMediaKey(id)).catch(() => "");
  const localSrc = normalizeLocalGridAvatarSrc(local);
  if (localSrc && !localGridAvatarWasFailed(id, localSrc)) {
    localGridAvatarResolved.set(id, { revision, src: localSrc });
    return localSrc;
  }

  // Compatibilité anciens profils : si aucune miniature n'a jamais été capturée,
  // on garde la grosse data:image comme fallback, mais la file garantit
  // qu'elle ne sera pas décodée pour 9 joueurs simultanément.
  const heavyCandidates = [profile?.avatarDataUrl, profile?.photoDataUrl];
  for (const candidate of heavyCandidates) {
    const src = normalizeLocalGridAvatarSrc(candidate);
    if (src && !localGridAvatarWasFailed(id, src)) {
      localGridAvatarResolved.set(id, { revision, src });
      return src;
    }
  }

  // FIX V74 : la fiche détaillée utilisait le resolver complet ProfileAvatar alors
  // que la grille V73 s'arrêtait ici. D'où le bug exact observé : avatar visible
  // après clic sur la fiche, mais uniquement les initiales dans la liste.
  //
  // On autorise désormais la même récupération robuste EN ARRIÈRE-PLAN, toujours
  // derrière la file limitée à 2 workers : aucun burst de 9 appels R2/NAS au paint.
  const primaryHint = normalizeLocalGridAvatarSrc(
    profile?.avatarUrl || profile?.avatarPath || profile?.photoUrl || profile?.avatar || ""
  );
  const mediaKey = profileAvatarMediaKey(id);
  let recovered = await resolveUserMediaFallback(mediaKey, primaryHint, {
    kind: "profile_avatar",
    allowR2: true,
    mirrorRecoveredToR2: false,
  }).catch(() => "");
  if (!recovered) {
    recovered = await resolveAvatarFallback(id).catch(() => "");
  }
  const recoveredSrc = normalizeLocalGridAvatarSrc(recovered);
  if (recoveredSrc && !localGridAvatarWasFailed(id, recoveredSrc)) {
    localGridAvatarResolved.set(id, { revision, src: recoveredSrc });
    return recoveredSrc;
  }

  return "";
}

function pumpLocalGridAvatarQueue(): void {
  while (localGridAvatarWorkers < LOCAL_GRID_AVATAR_MAX_WORKERS && localGridAvatarQueue.length > 0) {
    const job = localGridAvatarQueue.shift();
    if (!job) return;
    localGridAvatarWorkers += 1;
    void loadLocalGridAvatarNow(job.profile)
      .then(job.resolve, () => job.resolve(""))
      .finally(() => {
        localGridAvatarWorkers = Math.max(0, localGridAvatarWorkers - 1);
        // Rend la main entre deux vagues de décodage pour garder le scroll/clic fluide.
        if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
          window.requestAnimationFrame(() => pumpLocalGridAvatarQueue());
        } else {
          pumpLocalGridAvatarQueue();
        }
      });
  }
}

function loadLocalGridAvatar(profile: any): Promise<string> {
  const id = String(profile?.id || "").trim();
  if (!id) return Promise.resolve("");
  const revision = Number(profile?.avatarUpdatedAt || 0) || 0;
  const cached = localGridAvatarResolved.get(id);
  if (cached && (!revision || cached.revision >= revision)) return Promise.resolve(cached.src);
  const pending = localGridAvatarPending.get(id);
  if (pending) return pending;

  const promise = new Promise<string>((resolve) => {
    localGridAvatarQueue.push({ profile, resolve });
    pumpLocalGridAvatarQueue();
  }).finally(() => localGridAvatarPending.delete(id));
  localGridAvatarPending.set(id, promise);
  return promise;
}

function LocalProfileGridAvatar({ profile, size = 76 }: { profile: any; size?: number }) {
  const id = String(profile?.id || "").trim();
  const revision = Number(profile?.avatarUpdatedAt || 0) || 0;
  const immediate = React.useMemo(
    () => getLocalGridAvatarImmediate(profile),
    [id, revision, profile?.avatarUrl, profile?.avatarPath],
  );
  const [src, setSrc] = React.useState(immediate);
  const [loaded, setLoaded] = React.useState(false);
  const [broken, setBroken] = React.useState(false);

  const mediaSig = localGridMediaSig(profile);

  React.useEffect(() => {
    let cancelled = false;
    const nextImmediate = getLocalGridAvatarImmediate(profile);
    if (nextImmediate && nextImmediate !== src) { setSrc(nextImmediate); setLoaded(false); setBroken(false); }
    // A compacted/old profile may still expose a valid but obsolete image.
    // Check the durable vault even when an immediate thumbnail exists.
    void readLocalUserMediaFallback(profileAvatarMediaKey(id)).then(async (durable) => {
      if (durable && !localGridAvatarWasFailed(id, durable)) return durable;
      return nextImmediate || await loadLocalGridAvatar(profile);
    }).catch(() => nextImmediate).then((next) => {
      if (!cancelled && next) setSrc(next);
    });
    return () => { cancelled = true; };
  }, [id, revision, mediaSig]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;
    const refresh = (event: Event) => {
      const target = String((event as CustomEvent).detail?.profileId || "");
      if (target && target !== id) return;
      localGridAvatarResolved.delete(id);
      localGridAvatarFailed.delete(id);
      void loadLocalGridAvatar(profile).then((next) => {
        if (!cancelled && next) {
          setSrc(previous => previous === next ? previous : next);
          setBroken(false);
        }
      });
    };
    window.addEventListener("dc:profile-avatar-updated", refresh as EventListener);
    window.addEventListener("dc-user-media-restored", refresh as EventListener);
    return () => {
      cancelled = true;
      window.removeEventListener("dc:profile-avatar-updated", refresh as EventListener);
      window.removeEventListener("dc-user-media-restored", refresh as EventListener);
    };
  }, [id, revision, mediaSig]);

  const initials = String(profile?.name || "P").trim().slice(0, 2).toUpperCase() || "P";
  return (
    <span style={{ width: size, height: size, position: "relative", display: "grid", placeItems: "center", overflow: "hidden", borderRadius: "50%", contain: "paint" }}>
      {(!src || !loaded || broken) ? (
        <span aria-hidden style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontSize: Math.max(18, Math.round(size * .28)), fontWeight: 950, color: "rgba(255,255,255,.8)", background: "radial-gradient(circle at 35% 30%, rgba(255,255,255,.10), rgba(0,0,0,.18))" }}>
          {initials}
        </span>
      ) : null}
      {src && !broken ? (
        <img
          src={src}
          alt=""
          loading="eager"
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(true)}
          onError={() => {
            setBroken(true);
            markLocalGridAvatarFailed(id, src);
            void loadLocalGridAvatar(profile).then((next) => {
              if (next && next !== src) {
                setBroken(false);
                setLoaded(false);
                setSrc(next);
              }
            }).catch(() => undefined);
          }}
          style={{ width: "100%", height: "100%", objectFit: "cover", opacity: loaded ? 1 : 0, visibility: loaded ? "visible" : "hidden", display: "block" }}
        />
      ) : null}
    </span>
  );
}

function LocalProfileTeamBadges({ profileId, accent }: { profileId: string; accent: string }) {
  const [revision, setRevision] = React.useState(0);
  React.useEffect(() => {
    const refresh = () => setRevision((v) => v + 1);
    window.addEventListener("dc-teams-updated", refresh);
    window.addEventListener("dc:teams-changed", refresh);
    return () => { window.removeEventListener("dc-teams-updated", refresh); window.removeEventListener("dc:teams-changed", refresh); };
  }, []);
  const assigned = React.useMemo(() => loadTeams().filter((team) => (team.playerIds || []).map(String).includes(String(profileId))), [profileId, revision]);
  if (!assigned.length) return null;
  return (
    <div title={assigned.map((team) => team.name).join(" · ")} style={{ minHeight: 24, display: "flex", justifyContent: "center", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
      {assigned.slice(0, 4).map((team) => {
        return <span key={team.id} style={{ width: 23, height: 23, borderRadius: "50%", overflow: "hidden", border: `1px solid ${accent}88`, background: "rgba(0,0,0,.45)", display: "grid", placeItems: "center", fontSize: 8, fontWeight: 950 }}><DurableTeamLogo team={team} /></span>;
      })}
      {assigned.length > 4 ? <span style={{ fontSize: 9, fontWeight: 900 }}>+{assigned.length - 4}</span> : null}
    </div>
  );
}

function LocalProfileGridCard({
  profile,
  accent,
  sportKey,
  showStars,
  disabledStats,
  level,
  favoriteDartSet,
  onClick,
}: {
  profile: any;
  accent: string;
  sportKey: string;
  showStars: boolean;
  disabledStats: boolean;
  level: number;
  favoriteDartSet?: DartSet | null;
  onClick: () => void;
}) {
  // La grille doit être instantanée : aucun scan History/StatsHub par carte.
  // Les stats détaillées restent calculées dans la fiche du profil ; ici on lit
  // uniquement une valeur déjà en mémoire / déjà embarquée dans le profil.
  const avg3 = level;


  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        minWidth: 0,
        borderRadius: 18,
        padding: "10px 5px 9px",
        background: "linear-gradient(180deg, rgba(255,255,255,.055), rgba(0,0,0,.18))",
        border: `1px solid ${accent}44`,
        boxShadow: "inset 0 0 18px rgba(255,255,255,.025), 0 9px 20px rgba(0,0,0,.28)",
        cursor: "pointer",
        color: "inherit",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 6,
        overflow: "visible",
        contentVisibility: "auto",
        containIntrinsicSize: "140px 130px",
      }}
    >
      <div style={{ position: "relative", width: 98, height: 98, display: "grid", placeItems: "center", overflow: "visible" }}>
        {showStars ? (
          <ProfileStarRing avg3d={avg3} anchorSize={88} starSize={12} gapPx={1} stepDeg={10} animateGlow={false} />
        ) : null}
        <div
          style={{
            width: 82,
            height: 82,
            borderRadius: "50%",
            overflow: "hidden",
            border: `2px solid ${accent}88`,
            boxShadow: `0 0 16px ${accent}44`,
            background: "rgba(0,0,0,.5)",
            display: "grid",
            placeItems: "center",
          }}
        >
          <LocalProfileGridAvatar profile={profile} size={76} />
        </div>
        {showStars && !disabledStats ? (
          <LocalGridFavoriteDartSetBadge set={favoriteDartSet || null} accent={accent} size={29} style={{ left: 2, bottom: 4 }} />
        ) : null}
        <LocalCountryFlagBadge profile={profile} accent={accent} size={29} style={{ right: 2, bottom: 4 }} />
      </div>
      <div
        style={{
          width: "100%",
          color: "#fff",
          fontSize: 12,
          fontWeight: 950,
          textAlign: "center",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
          textTransform: "uppercase",
        }}
      >
        {profile?.name || "Profil"}
      </div>
      <LocalProfileTeamBadges profileId={String(profile?.id || "")} accent={accent} />
    </button>
  );
}

function localGridMediaSig(profile: any): string {
  const compact = (value: any) => {
    const raw = typeof value === "string" ? value : "";
    if (!raw) return "0";
    return `${raw.length}:${raw.slice(0, 18)}:${raw.slice(-18)}`;
  };
  return [
    Number(profile?.avatarUpdatedAt || 0),
    compact(profile?.avatarUrl),
    compact(profile?.avatarDataUrl),
    compact(profile?.photoDataUrl),
    String(profile?.avatarAssetId || profile?.avatarThumbAssetId || ""),
  ].join("|");
}

const MemoLocalProfileGridCard = React.memo(LocalProfileGridCard, (prev, next) => {
  const a: any = prev.profile || {};
  const b: any = next.profile || {};
  return (
    String(a.id || "") === String(b.id || "") &&
    String(a.name || "") === String(b.name || "") &&
    localGridMediaSig(a) === localGridMediaSig(b) &&
    String(a.privateInfo?.country || a.country || "") === String(b.privateInfo?.country || b.country || "") &&
    prev.accent === next.accent &&
    prev.sportKey === next.sportKey &&
    prev.showStars === next.showStars &&
    prev.disabledStats === next.disabledStats &&
    prev.level === next.level &&
    prev.onClick === next.onClick &&
    String((prev.favoriteDartSet as any)?.id || "") === String((next.favoriteDartSet as any)?.id || "") &&
    Number((prev.favoriteDartSet as any)?.mediaUpdatedAt || (prev.favoriteDartSet as any)?.updatedAt || 0) === Number((next.favoriteDartSet as any)?.mediaUpdatedAt || (next.favoriteDartSet as any)?.updatedAt || 0)
  );
});

function LocalAssociationsPanel({
  locals,
  onlineFriends,
  profileFriendLinks,
  loading,
  error,
  onRetry,
  onRespond,
  onLinkFriend,
  onRecover,
  onSync,
}: {
  locals: Profile[];
  onlineFriends: FriendLike[];
  profileFriendLinks: ProfileFriendLink[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void | Promise<void>;
  onRespond?: (linkId: string, status: "accepted" | "refused") => void;
  onLinkFriend?: (profileId: string, friend: FriendLike | null) => void | Promise<void>;
  onRecover?: (profileId: string) => void | Promise<void>;
  onSync?: (profileId?: string) => void | Promise<void>;
}) {
  const { theme } = useTheme();
  const accent = theme.primary;
  const [section, setSection] = React.useState<LocalAssociationSection>("linked");
  const [busyId, setBusyId] = React.useState("");

  const incoming = React.useMemo(
    () => (profileFriendLinks || []).filter((link: any) => link?.direction === "incoming" && String(link?.status || "").toLowerCase() === "pending"),
    [profileFriendLinks]
  );

  const rows = React.useMemo(() => (locals || []).map((profile: any) => {
    const pid = String(profile?.id || "");
    const link = findOutgoingProfileLink(profileFriendLinks as any[], profile, pid) as any;
    const linkedFriendUserId = String(
      profile?.linkedFriendUserId ||
      profile?.linkedUserId ||
      profile?.privateInfo?.linkedFriendUserId ||
      profile?.privateInfo?.linkedUserId ||
      profileLinkTargetUserId(link) ||
      ""
    ).trim();
    const friend = linkedFriendUserId
      ? (onlineFriends || []).find((f: any) => String(f?.userId || f?.id || "") === linkedFriendUserId) || null
      : null;
    const status = String(link?.status || profile?.privateInfo?.profileFriendLinkStatus || (linkedFriendUserId ? "pending" : "none")).toLowerCase();
    const accepted = !!linkedFriendUserId && status === "accepted";
    return { profile, pid, link, friend, linkedFriendUserId, status, accepted };
  }), [locals, onlineFriends, profileFriendLinks]);

  const linkedRows = rows.filter((row) => row.accepted);
  const unlinkedRows = rows.filter((row) => !row.accepted);
  const visibleRows = section === "linked" ? linkedRows : unlinkedRows;

  const runBusy = React.useCallback(async (id: string, task: () => void | Promise<void>) => {
    setBusyId(id);
    try { await task(); } finally { setBusyId(""); }
  }, []);

  const subTab = (id: LocalAssociationSection, label: string, count: number) => (
    <button
      type="button"
      onClick={() => setSection(id)}
      style={{
        flex: 1,
        minWidth: 0,
        minHeight: 38,
        borderRadius: 999,
        border: `1px solid ${section === id ? accent : `${accent}55`}`,
        background: section === id ? `${accent}22` : "rgba(255,255,255,.035)",
        color: section === id ? accent : "rgba(255,255,255,.7)",
        fontWeight: 950,
        fontSize: 10.5,
        letterSpacing: .7,
        textTransform: "uppercase",
        cursor: "pointer",
      }}
    >
      {label} ({count})
    </button>
  );

  return (
    <div style={{ display: "grid", gap: 12 }}>
      {incoming.length > 0 ? (
        <div style={{ borderRadius: 16, border: `1px solid ${accent}88`, background: `${accent}12`, padding: 10 }}>
          <div style={{ color: accent, fontWeight: 950, fontSize: 12, marginBottom: 8 }}>Demandes reçues</div>
          <div style={{ display: "grid", gap: 8 }}>
            {incoming.map((link: any, incomingIndex: number) => (
              <div key={String(link?.id || `incoming-${incomingIndex}`)} style={{ borderRadius: 13, border: "1px solid rgba(255,255,255,.1)", background: "rgba(0,0,0,.22)", padding: 9 }}>
                <div style={{ fontSize: 12, fontWeight: 900 }}>
                  {link?.requesterUser?.displayName || link?.requesterUser?.nickname || "Un ami"}
                </div>
                <div className="subtitle" style={{ fontSize: 10.5, marginTop: 2 }}>
                  souhaite associer le profil <b>{link?.localProfileName || "Profil local"}</b>
                </div>
                <div style={{ display: "flex", gap: 7, marginTop: 8 }}>
                  <button type="button" className="btn sm" onClick={() => onRespond?.(String(link.id), "accepted")} style={{ flex: 1 }}>ACCEPTER</button>
                  <button type="button" className="btn sm" onClick={() => onRespond?.(String(link.id), "refused")} style={{ flex: 1 }}>REFUSER</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div style={{ display: "flex", gap: 8 }}>
        {subTab("linked", "Associés", linkedRows.length)}
        {subTab("unlinked", "À associer", unlinkedRows.length)}
      </div>

      {loading ? (
        <div className="subtitle" style={{ textAlign: "center", fontSize: 10.5, padding: "4px 8px" }}>
          Actualisation des associations…
        </div>
      ) : null}

      {error ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            borderRadius: 12,
            border: `1px solid ${accent}55`,
            background: "rgba(255,255,255,.035)",
            padding: "8px 10px",
          }}
        >
          <div className="subtitle" style={{ minWidth: 0, fontSize: 10.5 }}>
            {error} Les associations enregistrées localement restent accessibles.
          </div>
          <button type="button" className="btn sm" onClick={() => void onRetry?.()} disabled={loading || !onRetry}>
            RÉESSAYER
          </button>
        </div>
      ) : null}

      {visibleRows.length === 0 ? (
        <div className="subtitle" style={{ textAlign: "center", fontSize: 11, padding: 16 }}>
          {loading
            ? "Chargement des associations…"
            : section === "linked"
            ? "Aucun profil associé pour le moment."
            : "Tous les profils locaux sont déjà associés."}
        </div>
      ) : (
        <div style={{ display: "grid", gap: 9 }}>
          {visibleRows.map(({ profile, pid, friend, linkedFriendUserId, status, accepted, link }) => {
            const friendName = String((friend as any)?.displayName || (friend as any)?.nickname || (friend as any)?.name || profile?.privateInfo?.linkedFriendName || "Ami");
            const isBusy = busyId === pid;
            const statusLabel = accepted ? "ASSOCIÉ" : status === "pending" ? "EN ATTENTE" : status === "refused" ? "REFUSÉ" : "NON ASSOCIÉ";
            return (
              <div
                key={pid}
                style={{
                  borderRadius: 16,
                  border: `1px solid ${accepted ? "#38ff8a77" : `${accent}55`}`,
                  background: accepted ? "rgba(20,90,58,.12)" : "rgba(255,255,255,.035)",
                  padding: 10,
                }}
              >
                <div style={{ display: "grid", gridTemplateColumns: "54px minmax(0,1fr)", gap: 10, alignItems: "center" }}>
                  <div style={{ position: "relative", width: 54, height: 54 }}>
                    <ProfileAvatar profile={profile as any} size={54} showStars={false} />
                    <LocalCountryFlagBadge profile={profile} accent={accent} size={23} style={{ right: -4, bottom: -3 }} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap" }}>
                      <span style={{ fontWeight: 950, fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{profile?.name || "Profil"}</span>
                      <span style={{ borderRadius: 999, padding: "3px 7px", border: `1px solid ${accepted ? "#38ff8a88" : `${accent}88`}`, color: accepted ? "#38ff8a" : accent, fontSize: 9, fontWeight: 950 }}>{statusLabel}</span>
                    </div>
                    <div className="subtitle" style={{ fontSize: 10.5, marginTop: 3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {linkedFriendUserId ? `Compte ami : ${friendName}` : "Aucun compte ami sélectionné"}
                    </div>
                  </div>
                </div>

                {accepted ? (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7, marginTop: 10 }}>
                    <button
                      type="button"
                      className="btn sm"
                      disabled={isBusy || !onSync}
                      onClick={() => runBusy(pid, () => onSync?.(pid))}
                    >
                      {isBusy ? "SYNCHRO…" : "SYNCHRONISER"}
                    </button>
                    <button
                      type="button"
                      className="btn sm"
                      disabled={isBusy || !onLinkFriend}
                      onClick={() => runBusy(pid, () => onLinkFriend?.(pid, null))}
                    >
                      DISSOCIER
                    </button>
                  </div>
                ) : (
                  <div style={{ marginTop: 10, display: "grid", gap: 7 }}>
                    <select
                      value={linkedFriendUserId}
                      disabled={isBusy || !onLinkFriend}
                      onChange={(e) => {
                        const id = e.target.value;
                        const selectedFriend = (onlineFriends || []).find((row: any) => String(row?.userId || row?.id || "") === id) || null;
                        runBusy(pid, () => onLinkFriend?.(pid, selectedFriend as any));
                      }}
                      style={{
                        width: "100%",
                        borderRadius: 12,
                        padding: "9px 10px",
                        border: `1px solid ${accent}66`,
                        background: "rgba(0,0,0,.34)",
                        color: "inherit",
                        fontWeight: 800,
                      }}
                    >
                      <option value="">— Choisir un ami —</option>
                      {(onlineFriends || []).map((friendRow: any) => {
                        const id = String(friendRow?.userId || friendRow?.id || "");
                        const name = friendRow?.displayName || friendRow?.nickname || friendRow?.name || "Ami";
                        return <option key={id} value={id}>{name}</option>;
                      })}
                    </select>
                    {(linkedFriendUserId || status === "refused") ? (
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7 }}>
                        <button
                          type="button"
                          className="btn sm"
                          disabled={isBusy || !onRecover}
                          onClick={() => runBusy(pid, () => onRecover?.(pid))}
                        >
                          {status === "refused" ? "RELANCER" : "RÉCUPÉRER"}
                        </button>
                        <button
                          type="button"
                          className="btn sm"
                          disabled={isBusy || !onLinkFriend}
                          onClick={() => runBusy(pid, () => onLinkFriend?.(pid, null))}
                        >
                          ANNULER
                        </button>
                      </div>
                    ) : null}
                    {(link as any)?.updatedAt ? (
                      <div className="subtitle" style={{ fontSize: 9.5, textAlign: "right" }}>
                        Mise à jour : {new Date(String((link as any).updatedAt)).toLocaleString()}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function LocalProfilesRefonte({
  profiles,
  activeProfileId,
  accountUserId,
  onCreate,
  onRename,
  onPatchPrivateInfo,
  onAvatar,
  onDelete,
  onOpenAvatarCreator,
  onlineFriends = [],
  profileFriendLinks = [],
  profileFriendLinksLoading = false,
  profileFriendLinksError = null,
  onOpenAssociations,
  onRefreshAssociations,
  onRespondProfileFriendLink,
  onLinkFriend,
  onRecoverFriendLink,
  onSyncLinkedStats,
  onOpenPerfectSegments,
  onboardingMode = false,
  autoFocusCreate = false,
  deferHeavy = false,
  section,
  onSectionChange,
  hideSectionTabs = false,
  filtersHost = null,
}: {
  profiles: Profile[];
  activeProfileId: string | null;
  accountUserId?: string | null;
  onCreate: (
    name: string,
    file?: File | null,
    privateInfo?: Partial<{ country?: string; teamIds?: string[] }>
  ) => Profile | void | Promise<Profile | void>;
  onRename: (id: string, name: string) => void;
  onPatchPrivateInfo: (id: string, patch: Partial<{ country?: string; teamIds?: string[] }>) => void;
  onAvatar: (id: string, file: File) => void;
  onDelete: (id: string) => void | Promise<void>;
  onOpenAvatarCreator?: () => void;
  onlineFriends?: FriendLike[];
  profileFriendLinks?: ProfileFriendLink[];
  profileFriendLinksLoading?: boolean;
  profileFriendLinksError?: string | null;
  onOpenAssociations?: () => void | Promise<void>;
  onRefreshAssociations?: () => void | Promise<void>;
  onRespondProfileFriendLink?: (linkId: string, status: "accepted" | "refused") => void;
  onLinkFriend?: (profileId: string, friend: FriendLike | null) => void | Promise<void>;
  onRecoverFriendLink?: (profileId: string) => void | Promise<void>;
  onSyncLinkedStats?: (profileId?: string) => void | Promise<void>;
  onOpenPerfectSegments?: (profileId:string)=>void;
  onboardingMode?: boolean;
  autoFocusCreate?: boolean;
  deferHeavy?: boolean;
  section?: LocalProfilesSection;
  onSectionChange?: (section: LocalProfilesSection) => void;
  hideSectionTabs?: boolean;
  filtersHost?: HTMLDivElement | null;
}) {
  const { theme } = useTheme();

  const { sport } = useSport();
  const sportResolved = sport;
  const isDarts = sportResolved === "darts";
  const isBabyFoot = isBabyFootSportKey(sportResolved);
  const isFit = isFitSportKey(sportResolved);
  const { t, lang } = useLang();
  const primary = theme.primary;
  const [localSectionState, setLocalSectionState] = React.useState<LocalProfilesSection>(onboardingMode ? "create" : "list");
  const localSection = section ?? localSectionState;
  const setLocalSection = React.useCallback((next: LocalProfilesSection) => {
    setLocalSectionState(next);
    onSectionChange?.(next);
  }, [onSectionChange]);
  const [listDetailOpen, setListDetailOpen] = React.useState(false);
  const [gridPage, setGridPage] = React.useState(0);
  const [pendingCreatedProfileId, setPendingCreatedProfileId] = React.useState<string | null>(null);
  const [teamsRevision, setTeamsRevision] = React.useState(0);
  const teams = React.useMemo(() => loadTeams(), [teamsRevision]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const refreshTeams = () => setTeamsRevision((v) => v + 1);
    window.addEventListener("dc-teams-updated", refreshTeams);
    window.addEventListener("dc:teams-changed", refreshTeams);
    return () => {
      window.removeEventListener("dc-teams-updated", refreshTeams);
      window.removeEventListener("dc:teams-changed", refreshTeams);
    };
  }, []);

  const assignProfileTeams = React.useCallback((profileId: string, selectedTeamIds: string[]) => {
    const pid = String(profileId || "").trim();
    if (!pid) return;
    const selected = new Set((selectedTeamIds || []).map(String));
    const now = Date.now();
    const next = loadTeams().map((team) => {
      const members = new Set((team.playerIds || []).map(String));
      const had = members.has(pid);
      const wants = selected.has(String(team.id));
      if (wants) members.add(pid); else members.delete(pid);
      if (had === wants) return team;
      return { ...team, playerIds: Array.from(members), updatedAt: now };
    });
    saveTeams(next);
  }, []);

  React.useEffect(() => {
    if (onboardingMode) {
      setLocalSection("create");
      setListDetailOpen(false);
    }
  }, [onboardingMode]);

  const [profileUsageRevision, setProfileUsageRevision] = React.useState(0);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const refreshUsageOrder = () => setProfileUsageRevision((value) => value + 1);
    window.addEventListener("storage", refreshUsageOrder);
    window.addEventListener(PROFILE_USAGE_UPDATED_EVENT, refreshUsageOrder as EventListener);
    window.addEventListener("dc-x01-player-usage-updated", refreshUsageOrder);
    window.addEventListener("dc-history-updated", refreshUsageOrder);
    return () => {
      window.removeEventListener("storage", refreshUsageOrder);
      window.removeEventListener(PROFILE_USAGE_UPDATED_EVENT, refreshUsageOrder as EventListener);
      window.removeEventListener("dc-x01-player-usage-updated", refreshUsageOrder);
      window.removeEventListener("dc-history-updated", refreshUsageOrder);
    };
  }, []);

  // PERF/FIX V72 : le classement par fréquence n'a pas le droit de retarder
  // le premier affichage de la grille. On affiche immédiatement les profils puis
  // on calcule le classement d'usage pendant un temps mort du navigateur.
  const [allModesUsageCounts, setAllModesUsageCounts] = React.useState<ProfileUsageCounts>({});
  React.useEffect(() => {
    let cancelled = false;
    const cancelIdle = scheduleRuntimeIdle(() => {
      if (cancelled) return;
      const next = readAllModesProfileUsageCounts();
      if (!cancelled) React.startTransition(() => setAllModesUsageCounts(next));
    }, { timeoutMs: 4_000, fallbackDelayMs: 700 });
    return () => { cancelled = true; cancelIdle(); };
  }, [profileUsageRevision]);

  // ✅ Profils locaux :
  // - on enlève le profil actif
  // - on exclut TOUS les mirrors "online:*"
  // - on classe d'abord par nombre total d'utilisations, puis par nom
  //
  // FIX V72 anti-écran vide : certaines réhydratations Android commencent par
  // profiles=[] puis remplissent le même tableau. On garde immédiatement la
  // dernière copie locale sûre au lieu d'afficher « Aucun profil » pendant/à cause
  // d'une réhydratation transitoire. Aucun réseau n'est utilisé ici.
  const fallbackProfilesRef = React.useRef<Profile[] | null>(null);
  if ((profiles || []).length > 0) {
    fallbackProfilesRef.current = profiles;
  } else if (fallbackProfilesRef.current == null) {
    fallbackProfilesRef.current = readProfilesCache();
  }
  const localProfilesSource = (profiles || []).length > 0
    ? profiles
    : (fallbackProfilesRef.current || []);

  const locals = React.useMemo(() => {
    if (onboardingMode) return [];

    const activeId = String(activeProfileId || "").trim();
    const activeCanonicalId = activeId
      ? (resolveCanonicalProfileIdFromAlias(activeId, accountUserId) || activeId)
      : "";
    const filtered = localProfilesSource.filter((p: any) => {
      const pid = String(p?.id || "").trim();
      if (!pid || isMirrorProfile(p)) return false;
      if (pid === activeId) return false;
      // WAVE 2 : masquer uniquement les alias explicitement prouvés du profil
      // actif. Jamais de rapprochement par nom (Perrin/Ninja restent distincts
      // sans preuve d'identité).
      const canonicalId = resolveCanonicalProfileIdFromAlias(pid, accountUserId) || pid;
      return !activeCanonicalId || canonicalId !== activeCanonicalId;
    });

    const collator = new Intl.Collator("fr", {
      sensitivity: "base",
      numeric: true,
      ignorePunctuation: true,
    });

    return [...filtered].sort((a: any, b: any) => {
      const usageA = profileUsageScore(a, allModesUsageCounts, "global");
      const usageB = profileUsageScore(b, allModesUsageCounts, "global");
      if (usageA !== usageB) return usageB - usageA;

      const nameA = String(a?.name || a?.displayName || "").trim();
      const nameB = String(b?.name || b?.displayName || "").trim();
      const byName = collator.compare(nameA || "~~~", nameB || "~~~");
      if (byName !== 0) return byName;
      return collator.compare(String(a?.id || ""), String(b?.id || ""));
    });
  }, [localProfilesSource, activeProfileId, accountUserId, onboardingMode, allModesUsageCounts]);

  const handleCreateLocal = React.useCallback(
    async (
      name: string,
      file?: File | null,
      privateInfo?: Partial<{ country?: string }>
    ) => {
      const teamIds = Array.isArray((privateInfo as any)?.teamIds) ? (privateInfo as any).teamIds.map(String) : [];
      const preferredDartSetId = String((privateInfo as any)?.preferredDartSetId || "").trim();
      const cleanPrivateInfo = { ...(privateInfo || {}) } as any;
      delete cleanPrivateInfo.teamIds;
      delete cleanPrivateInfo.preferredDartSetId;
      const created = await Promise.resolve(onCreate(name, file, cleanPrivateInfo));
      const createdId = String((created as Profile | undefined)?.id || "").trim();
      if (createdId) assignProfileTeams(createdId, teamIds);
      if (createdId && preferredDartSetId && isDarts) {
        const assigned = assignPreferredDartSetToProfile(createdId, preferredDartSetId);
        if (!assigned) window.alert(t("profiles.dartset.assignFailed", "Le profil a été créé, mais le DartSet choisi n’a pas pu être attribué."));
        setGridDartSetRevision((value) => value + 1);
      }

      if (!onboardingMode && createdId) {
        setPendingCreatedProfileId(createdId);
        setListDetailOpen(false);
        setLocalSection("list");
      }

      return created;
    },
    [onCreate, onboardingMode, assignProfileTeams, isDarts, t]
  );

  const [filterMode, setFilterMode] = React.useState("usage");
  const [filterPanel, setFilterPanel] = React.useState("");
  const [filterQuery, setFilterQuery] = React.useState("");
  const [filterLetter, setFilterLetter] = React.useState("");
  const [levelRevision, setLevelRevision] = React.useState(0);
  React.useEffect(() => {
    const refresh = () => setLevelRevision(v => v + 1);
    const events = ["dc-stats-index-updated", "dc-history-updated", "dc-user-media-restored", "storage"];
    events.forEach(e => window.addEventListener(e, refresh));
    return () => events.forEach(e => window.removeEventListener(e, refresh));
  }, []);
  const normalizeName = (value: any) => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const levels = React.useMemo(() => {
    const result: Record<string, number> = {};
    if (isDarts) for (const p of locals) {
      try { result[p.id] = computeCanonicalX01ProfileStats(p.id, p.name).current501DOAvg3D || 0; } catch {}
    }
    return result;
  }, [locals, isDarts, levelRevision]);
  const filteredLocals = React.useMemo(() => {
    let rows = [...locals];
    if (filterMode === "search") rows = rows.filter(p => normalizeName(p.name).includes(normalizeName(filterQuery)));
    if (filterMode === "alphabet" && filterLetter) rows = rows.filter(p => normalizeName(p.name).startsWith(filterLetter.toLowerCase()));
    if (filterMode !== "usage") rows.sort((a,b) => (filterMode === "level" ? (levels[b.id] || 0) - (levels[a.id] || 0) : 0) || String(a.name || "").localeCompare(String(b.name || ""), "fr", { sensitivity: "base", numeric: true }));
    return rows;
  }, [locals, filterMode, filterQuery, filterLetter, levels]);
  const gridPageSize = 9;
  const gridPages = Math.max(1, Math.ceil(filteredLocals.length / gridPageSize));
  const safeGridPage = Math.min(Math.max(gridPage, 0), gridPages - 1);
  const gridProfiles = React.useMemo(
    () => filteredLocals.slice(safeGridPage * gridPageSize, safeGridPage * gridPageSize + gridPageSize),
    [filteredLocals, safeGridPage]
  );

  // PERF V73 : l'ancien FavoriteDartSetBadge montait 9 effets séparés et chacun
  // recalculait son sélecteur de dartsets. On charge les favoris de la page visible
  // dans UNE seule tâche coopérative après le premier paint.
  const [gridDartSetRevision, setGridDartSetRevision] = React.useState(0);
  const [gridFavoriteByProfile, setGridFavoriteByProfile] = React.useState<Record<string, DartSet | null>>({});
  const gridProfileIdsSig = React.useMemo(
    () => gridProfiles.map((p: any) => String(p?.id || "")).filter(Boolean).join("|"),
    [gridProfiles]
  );

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const onDartSetsUpdated = () => setGridDartSetRevision((value) => value + 1);
    window.addEventListener("dc-dartsets-updated", onDartSetsUpdated as EventListener);
    window.addEventListener("dc-user-media-restored", onDartSetsUpdated as EventListener);
    return () => {
      window.removeEventListener("dc-dartsets-updated", onDartSetsUpdated as EventListener);
      window.removeEventListener("dc-user-media-restored", onDartSetsUpdated as EventListener);
    };
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    if (!isDarts || listDetailOpen || localSection !== "list" || !gridProfiles.length) {
      if (!listDetailOpen && !isDarts) setGridFavoriteByProfile({});
      return () => { cancelled = true; };
    }

    const cancelIdle = scheduleRuntimeIdle(() => {
      void (async () => {
        const next: Record<string, DartSet | null> = {};
        const yieldIfNeeded = createCooperativeYielder(5);
        for (const profile of gridProfiles) {
          if (cancelled) return;
          const pid = String((profile as any)?.id || "").trim();
          if (!pid) continue;
          try { next[pid] = getFavoriteDartSetForProfile(pid) || null; }
          catch { next[pid] = null; }
          await yieldIfNeeded();
        }
        if (cancelled) return;
        React.startTransition(() => setGridFavoriteByProfile(next));
      })();
    }, { timeoutMs: 3_500, fallbackDelayMs: 900 });

    return () => { cancelled = true; cancelIdle(); };
  }, [isDarts, listDetailOpen, localSection, gridProfileIdsSig, gridDartSetRevision]);

  // PERF V74 : précharge silencieusement la page voisine APRÈS le paint courant.
  // Le clic "page suivante" ne doit pas déclencher à ce moment-là les résolutions
  // IndexedDB/R2 et les décodages des 9 avatars.
  React.useEffect(() => {
    if (typeof window === "undefined" || localSection !== "list" || listDetailOpen || !locals.length) return;
    let cancelled = false;
    const cancelIdle = scheduleRuntimeIdle(() => {
      void (async () => {
        const nextPage = safeGridPage + 1 < gridPages ? safeGridPage + 1 : (safeGridPage > 0 ? safeGridPage - 1 : -1);
        if (nextPage < 0) return;
        const start = nextPage * gridPageSize;
        const targets = filteredLocals.slice(start, start + gridPageSize);
        const yieldIfNeeded = createCooperativeYielder(6);
        for (const profile of targets) {
          if (cancelled) return;
          void loadLocalGridAvatar(profile).catch(() => "");
          await yieldIfNeeded();
        }
      })();
    }, { timeoutMs: 6_000, fallbackDelayMs: 1_200 });
    return () => {
      cancelled = true;
      cancelIdle();
    };
  }, [localSection, listDetailOpen, safeGridPage, gridPages, filteredLocals, gridPageSize]);

  React.useEffect(() => {
    if (gridPage > gridPages - 1) setGridPage(Math.max(0, gridPages - 1));
  }, [gridPage, gridPages]);

  const [index, setIndex] = React.useState(0);
  const navTimerRef = React.useRef<number | null>(null);
  const [localNavBusy, setLocalNavBusy] = React.useState(false);
  const goToLocalIndex = React.useCallback((next: number | ((current: number) => number)) => {
    setLocalNavBusy(true);
    setIndex((currentIndex) => {
      const raw = typeof next === "function" ? (next as any)(currentIndex) : next;
      const max = Math.max(0, locals.length - 1);
      const n = Number(raw);
      if (!Number.isFinite(n)) return currentIndex;
      return Math.max(0, Math.min(max, Math.round(n)));
    });
    if (typeof window !== "undefined") {
      if (navTimerRef.current != null) window.clearTimeout(navTimerRef.current);
      navTimerRef.current = window.setTimeout(() => {
        setLocalNavBusy(false);
        navTimerRef.current = null;
      }, 180);
    }
  }, [locals.length]);

  React.useEffect(() => {
    if (!pendingCreatedProfileId || onboardingMode) return;

    const createdIndex = locals.findIndex(
      (profile: any) => String(profile?.id || "") === pendingCreatedProfileId
    );
    if (createdIndex < 0) return;

    setFilterMode("usage");
    setGridPage(Math.floor(createdIndex / gridPageSize));
    goToLocalIndex(createdIndex);
    setListDetailOpen(true);
    setPendingCreatedProfileId(null);
  }, [
    pendingCreatedProfileId,
    onboardingMode,
    locals,
    gridPageSize,
    goToLocalIndex,
  ]);

  React.useEffect(() => {
    return () => {
      if (navTimerRef.current != null && typeof window !== "undefined") {
        window.clearTimeout(navTimerRef.current);
      }
    };
  }, []);

  const prevLocalsIdsRef = React.useRef<string[]>([]);
  const prevLocalsCountRef = React.useRef(0);
  const [isEditing, setIsEditing] = React.useState(false);
  const [editName, setEditName] = React.useState("");
  const [editCountry, setEditCountry] = React.useState("");
  const [editTeamIds, setEditTeamIds] = React.useState<string[]>([]);
  const [editFile, setEditFile] = React.useState<File | null>(null);
  const [editPreview, setEditPreview] = React.useState<string | null>(null);
  // Cache-bust local pour éviter qu'un ancien avatar reste affiché après remplacement.
  const [avatarRefreshKey, setAvatarRefreshKey] = React.useState(0);
  const [avatarPickerOpen, setAvatarPickerOpen] = React.useState(false);
  const [dartSetPickerOpen, setDartSetPickerOpen] = React.useState(false);
  const [editDartSetId, setEditDartSetId] = React.useState("");

  React.useEffect(() => {
    if (index >= locals.length && locals.length > 0) {
      setIndex(locals.length - 1);
    }
    if (locals.length === 0) {
      setIndex(0);
    }
  }, [locals.length, index]);


  React.useEffect(() => {
    if (!Array.isArray(locals)) return;

    const prevIds = prevLocalsIdsRef.current;
    const nextIds = locals.map((p: any) => String(p?.id || ""));
    const addedId = nextIds.find((id) => id && !prevIds.includes(id));

    if (addedId) {
      const addedIndex = nextIds.indexOf(addedId);
      setIndex(Math.max(0, addedIndex));
    } else if (locals.length === 0) {
      setIndex(0);
    } else if (index >= locals.length) {
      setIndex(Math.max(0, locals.length - 1));
    }

    prevLocalsIdsRef.current = nextIds;
    prevLocalsCountRef.current = locals.length;
  }, [locals, locals.length, index]);
  const current = locals[index] || null;
  const renderedCurrent = current;
  // PERF V71: ne jamais parcourir/décompresser les caches avatar de TOUS les
  // profils pour ouvrir la grille. La fiche détaillée ne lit que son profil courant.
  const currentAvatarCache = React.useMemo(
    () => listDetailOpen && current?.id ? (getAvatarCacheLib(String((current as any).id || "")) || null) : null,
    [listDetailOpen, current?.id, (current as any)?.avatarUpdatedAt]
  );
  const linkedFriendUserId = String((current as any)?.linkedFriendUserId || (current as any)?.linkedUserId || (current as any)?.privateInfo?.linkedFriendUserId || (current as any)?.privateInfo?.linkedUserId || "").trim();
  const linkedFriend = linkedFriendUserId ? (onlineFriends || []).find((f: any) => String(f?.userId || f?.id || "") === linkedFriendUserId) : null;
  const linkedFriendName = String((linkedFriend as any)?.displayName || (linkedFriend as any)?.nickname || (current as any)?.privateInfo?.linkedFriendName || (current as any)?.linkedFriendName || "").trim();
  const currentProfileLink = React.useMemo(() => {
    if (!current) return null;
    const pid = String((current as any)?.id || "");
    const storedLinkId = String((current as any)?.privateInfo?.profileFriendLinkId || "").trim();
    const localName = normalizeProfileLinkText((current as any)?.name || (current as any)?.displayName || (current as any)?.nickname);
    return (profileFriendLinks || []).find((link: any) => {
      if (link?.direction !== "outgoing") return false;
      const sameProfile = String(link?.localProfileId || "") === pid;
      const sameLink = storedLinkId && String(link?.id || "") === storedLinkId;
      const sameFriend = linkedFriendUserId && profileLinkTargetUserId(link) === linkedFriendUserId;
      const sameName = localName && normalizeProfileLinkText(link?.localProfileName || link?.profileName) === localName;
      return sameLink || sameProfile || (sameFriend && sameName);
    }) || null;
  }, [current, profileFriendLinks, linkedFriendUserId]);
  const linkedFriendAvatarUrl = String(
    (linkedFriend as any)?.avatarUrl ||
    (linkedFriend as any)?.avatar ||
    (currentProfileLink as any)?.targetUser?.avatarUrl ||
    (currentProfileLink as any)?.targetUser?.avatar ||
    (currentProfileLink as any)?.friendAvatarUrl ||
    (current as any)?.privateInfo?.linkedFriendAvatarUrl ||
    (current as any)?.linkedFriendAvatarUrl ||
    ""
  ).trim();

  const currentDartSets = React.useMemo(
    () => current?.id && isDarts ? getDartSetsForProfile(String(current.id)) : [],
    [current?.id, isDarts, gridDartSetRevision]
  );
  const currentPreferredDartSet = React.useMemo(() => {
    if (!current?.id || !isDarts) return undefined;
    const pid = String(current.id);
    return getFavoriteDartSetForProfile(pid);
  }, [current?.id, isDarts, currentDartSets, gridDartSetRevision]);

  // stats du profil courant
  const bs = useBasicStats(
    listDetailOpen && !deferHeavy && !localNavBusy && current?.id ? current?.id : null,
    listDetailOpen && !deferHeavy && !localNavBusy && !!current?.id,
    current?.name,
    sportResolved
  );
  const avg3 = Number.isFinite(bs.avg3) ? Number(bs.avg3) : 0;
  const currentAvg3 = Number.isFinite(bs.currentAvg3) && Number(bs.currentAvg3) > 0
    ? Number(bs.currentAvg3)
    : avg3;
  const bestVisit = Number(bs.bestVisit ?? 0);
  const bestCheckout = Number(bs.bestCheckout ?? 0);
  const winPct = Math.round(Number(bs.winRate ?? 0));
  const babyStats = bs.babyfoot;
  const fitStats = bs.fit;
  const babyWinPct = Math.round((Number(babyStats?.winRate ?? 0) || 0) * 100);
  const babyAvgGF = Number(babyStats?.avgGF ?? 0) || 0;
  const babyAvgGA = Number(babyStats?.avgGA ?? 0) || 0;

  // reset édition quand on change de profil
  React.useEffect(() => {
    setIsEditing(false);
    setDartSetPickerOpen(false);
    setEditFile(null);
    setEditPreview(null);
    if (current) {
      const pi = ((current as any)?.privateInfo || {}) as { country?: string };
      setEditName(current.name || "");
      setEditCountry(pi.country || String((current as any)?.country || ""));
      setEditTeamIds(teams.filter((team) => (team.playerIds || []).map(String).includes(String(current.id))).map((team) => String(team.id)));
      const selectedSet = getFavoriteDartSetForProfile(String(current.id));
      setEditDartSetId(String(selectedSet?.id || ""));
    } else {
      setEditName("");
      setEditCountry("");
      setEditDartSetId("");
    }
  }, [current?.id, teamsRevision]);

  React.useEffect(() => {
    if (!editFile) {
      setEditPreview(null);
      return;
    }
    const objectUrl = URL.createObjectURL(editFile);
    setEditPreview(objectUrl);
    return () => {
      try { URL.revokeObjectURL(objectUrl); } catch {}
    };
  }, [editFile]);

  async function handleSaveEdit() {
    if (!current) return;
    const trimmedName = editName.trim();
    const trimmedCountry = editCountry.trim();

    if (isDarts) {
      const savedId = String(currentPreferredDartSet?.id || "");
      if (editDartSetId !== savedId) {
        const ok = assignPreferredDartSetToProfile(String(current.id), editDartSetId || null);
        if (!ok) {
          window.alert(t("profiles.dartset.assignFailed", "Impossible d’attribuer ce DartSet au profil."));
          return;
        }
        setGridDartSetRevision((value) => value + 1);
      }
    }
    if (trimmedName) await onRename(current.id, trimmedName);
    await onPatchPrivateInfo(current.id, { country: trimmedCountry || "" });
    assignProfileTeams(current.id, editTeamIds);
    if (editFile) {
      await onAvatar(current.id, editFile);
      setAvatarRefreshKey(Date.now());
    }

    setIsEditing(false);
    setEditFile(null);
    setEditPreview(null);
  }

  async function handlePurgeStats() {
    if (!current) return;
    const ok = window.confirm(
      t(
        "profiles.locals.actions.purgeConfirm",
        "Supprimer toutes les statistiques locales pour ce profil ? L’historique brut des parties restera conservé."
      )
    );
    if (!ok) return;

    try {
      await purgeAllStatsForProfile(current.id);
      alert(
        t(
          "profiles.locals.actions.purgeDone",
          "Statistiques locales supprimées pour ce profil. L’historique des matchs reste disponible."
        )
      );
    } catch (err) {
      console.warn("[Profiles] purgeAllStatsForProfile error:", err);
      alert(
        t(
          "profiles.locals.actions.purgeError",
          "Une erreur est survenue pendant la suppression des statistiques."
        )
      );
    }
  }

  function handleDeleteProfile() {
    if (!current) return;
    const profileId = String(current.id || "");
    const profileName = String(current.name || "ce profil");
    const activeId = String(activeProfileId || "").trim();
    const resolvedId = resolveCanonicalProfileIdFromAlias(profileId, accountUserId) || profileId;
    const resolvedActiveId = activeId ? (resolveCanonicalProfileIdFromAlias(activeId, accountUserId) || activeId) : "";
    if (activeId && (profileId === activeId || resolvedId === resolvedActiveId)) {
      alert("Ce profil est un alias technique du profil actif. Il est protégé et ne doit pas être supprimé.");
      return;
    }
    const ok = window.confirm(
      t(
        "profiles.locals.actions.deleteConfirm",
        pickLegacyLocalizedText(lang, `Supprimer uniquement la fiche locale « ${profileName} » ?

Ses parties et statistiques historiques resteront enregistrées. Si un profil du même nom est recréé plus tard, l’application proposera de les rétablir.`, `Delete only the local profile “${profileName}”?

Its historical matches and statistics will remain saved. If a profile with the same name is created later, the app will offer to restore them.`, `¿Eliminar únicamente la ficha local «${profileName}»?

Sus partidas y estadísticas históricas permanecerán guardadas. Si más adelante se vuelve a crear un perfil con el mismo nombre, la aplicación propondrá restaurarlas.`)
      )
    );
    if (!ok) return;

    setIsEditing(false);
    setListDetailOpen(false);
    void Promise.resolve(onDelete(profileId));
  }

  const localFilterControls = (<div aria-label="Tri et recherche des profils locaux" style={{marginTop: 10, padding: 10, borderRadius: 14, border: `1px solid ${primary}55`, background: "rgba(0,0,0,.24)"}}>
              <div style={{color:primary,fontSize:11,fontWeight:950,letterSpacing:1,marginBottom:10,textAlign:"center"}}>TRI ET RECHERCHE</div>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 8, marginBottom: 8 }}>
              {([ ["usage", "filter-usage", "Les plus utilisés"], ["az", "filter-az", "Ordre alphabétique"], ["search", "filter-search", "Recherche par nom"], ["dropdown", "filter-list", "Liste déroulante"], ["alphabet", "filter-alphabet", "Alphabet"], ["level", "filter-level", isDarts ? "Par niveau X01" : "Par niveau (fléchettes)"] ] as [string, MssSelectorIcon, string][]).map(([mode, icon, label]) => (
                <MssSelectorIconButton key={mode} icon={icon} label={label} accent={primary} disabled={mode === "level" && !isDarts} active={filterMode === mode} onClick={() => { setFilterMode(mode); setFilterPanel(["search","alphabet","dropdown"].includes(mode) ? mode : ""); setGridPage(0); setListDetailOpen(false); }} />
              ))}
            </div>
            {filterPanel === "search" && <FloatingProfileChoices title="RECHERCHE PAR NOM" accent={primary} onClose={()=>setFilterPanel("")}><input autoFocus aria-label="Recherche par nom" placeholder="Rechercher un profil…" value={filterQuery} onChange={e=>{setFilterQuery(e.target.value);setGridPage(0);setListDetailOpen(false);}} onKeyDown={e=>{if(e.key==="Enter")setFilterPanel("");}} style={{width:"100%",boxSizing:"border-box",padding:10,color:"#fff",background:"#15242c",border:`1px solid ${primary}`,borderRadius:10}}/><button type="button" className="btn" onClick={()=>setFilterPanel("")}>Afficher les résultats</button></FloatingProfileChoices>}
            {filterPanel === "alphabet" && <FloatingProfileChoices title="ALPHABET" accent={primary} onClose={()=>setFilterPanel("")}><div style={{display:"grid",gridTemplateColumns:"repeat(6,1fr)",gap:5}}>{["", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map(letter=><button key={letter} type="button" className="btn sm" aria-pressed={filterLetter===letter} style={{color:filterLetter===letter?primary:undefined}} onClick={()=>{setFilterLetter(letter);setGridPage(0);setListDetailOpen(false);setFilterPanel("");}}>{letter||"Tous"}</button>)}</div></FloatingProfileChoices>}


</div>);

  // tailles médaillon
  const AVATAR = 120;
  const BORDER = 10;
  const MEDALLION = AVATAR + BORDER;
  const STAR = 12;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
      <AvatarChoiceModal
        open={avatarPickerOpen}
        title={t("profiles.avatarPicker.title", "Choisir un avatar")}
        onClose={() => setAvatarPickerOpen(false)}
        onSelectFile={async (file) => {
          if (!current) return;
          await onAvatar(current.id, file);
        }}
      />

      {!onboardingMode && !hideSectionTabs ? (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            gap: 8,
            padding: 7,
            borderRadius: 18,
            border: `1px solid ${primary}55`,
            background: "rgba(0,0,0,.18)",
            boxShadow: "inset 0 0 20px rgba(255,255,255,.025)",
          }}
        >
          <LocalSectionTab
            active={localSection === "create"}
            label="Créer"
            accent={primary}
            onClick={() => {
              setLocalSection("create");
              setListDetailOpen(false);
            }}
          />
          <LocalSectionTab
            active={localSection === "list"}
            label="Liste"
            accent={primary}
            onClick={() => setLocalSection("list")}
          />
          <LocalSectionTab
            active={localSection === "associate"}
            label="Associer"
            accent={primary}
            onClick={() => {
              setLocalSection("associate");
              setListDetailOpen(false);
              void onOpenAssociations?.();
            }}
          />
        </div>
      ) : null}

      {localSection === "create" ? (
        <>
          <AddLocalProfile onCreate={handleCreateLocal} autoFocus={autoFocusCreate} onboardingMode={onboardingMode} />
          {onboardingMode ? (
            <div
              className="subtitle"
              style={{
                marginTop: 8,
                fontSize: 12,
                color: theme.textSoft,
                textAlign: "center",
              }}
            >
              {t(
                "profiles.locals.onboarding.subtitle",
                "Ton compte est créé. Maintenant, crée le profil actif qui lui sera lié."
              )}
            </div>
          ) : null}
        </>
      ) : null}

      {localSection === "associate" && !onboardingMode ? (
        <LocalAssociationsPanel
          locals={locals}
          onlineFriends={onlineFriends}
          profileFriendLinks={profileFriendLinks}
          loading={profileFriendLinksLoading}
          error={profileFriendLinksError}
          onRetry={onRefreshAssociations}
          onRespond={onRespondProfileFriendLink}
          onLinkFriend={onLinkFriend}
          onRecover={onRecoverFriendLink}
          onSync={onSyncLinkedStats}
        />
      ) : null}

      {localSection === "list" && !onboardingMode && (
        filtersHost ? createPortal(localFilterControls, filtersHost) : localFilterControls
      )}

      {localSection === "list" && !onboardingMode && filterMode === "dropdown" && (
        <div style={{padding:12,borderRadius:18,border:`1px solid ${theme.borderSoft}`,background:"rgba(0,0,0,.24)"}}>
          <div style={{color:primary,fontWeight:950,fontSize:12,marginBottom:10}}>CHOISIR UN PROFIL · {locals.length}</div>
          <button type="button" className="btn" style={{width:"100%"}} onClick={()=>setFilterPanel("dropdown")}>{listDetailOpen ? current?.name : "Choisir un profil…"}</button>
          {filterPanel === "dropdown" && <FloatingProfileChoices title="CHOISIR UN PROFIL" accent={primary} onClose={()=>setFilterPanel("")}>{filteredLocals.length ? filteredLocals.map(p=><button type="button" key={p.id} className="btn" style={{display:"block",width:"100%",marginBottom:5}} onClick={()=>{const i=locals.findIndex(x=>x.id===p.id);if(i>=0){goToLocalIndex(i);setListDetailOpen(true);}setFilterPanel("");}}>{p.name}</button>) : <div>Aucun profil disponible.</div>}</FloatingProfileChoices>}

        </div>
      )}

      {localSection === "list" && !onboardingMode && (
        locals.length === 0 ? (
          <div
            className="subtitle"
            style={{
              marginTop: 8,
              fontSize: 12,
              color: theme.textSoft,
              textAlign: "center",
            }}
          >
            {t(
              "profiles.locals.empty",
              "Aucun profil local pour l’instant. Utilise l’onglet CRÉER pour ajouter un joueur."
            )}
          </div>
        ) : !listDetailOpen && filterMode === "dropdown" ? null : !listDetailOpen ? (
          <div
            style={{
              marginTop: 0,
              padding: 10,
              borderRadius: 18,
              border: `1px solid ${theme.borderSoft}`,
              background: "radial-gradient(circle at top, rgba(255,255,255,.075), transparent 64%)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                marginBottom: 8,
              }}
            >
              <div style={{ minWidth: 0, display: "flex", alignItems: "center", gap: 8 }}>
                <div
                  style={{
                    color: primary,
                    fontWeight: 950,
                    fontSize: 11.5,
                    letterSpacing: .7,
                    whiteSpace: "nowrap",
                  }}
                >
                  {t("profiles.locals.countLabel", "Nombre de Profils")}
                </div>
                <div
                  aria-label={`${locals.length} profils locaux`}
                  style={{
                    minWidth: 36,
                    height: 27,
                    padding: "0 9px",
                    borderRadius: 10,
                    border: `1px solid ${primary}`,
                    background: `linear-gradient(180deg, ${primary}33, rgba(0,0,0,.28))`,
                    color: theme.textMain,
                    display: "grid",
                    placeItems: "center",
                    fontSize: 13,
                    fontWeight: 950,
                    lineHeight: 1,
                    boxShadow: `0 0 10px ${primary}55, inset 0 0 10px rgba(255,255,255,.04)`,
                  }}
                >
                  {locals.length}
                </div>
              </div>
              <div style={{ color: theme.textSoft, fontSize: 10.5, fontWeight: 900, whiteSpace: "nowrap" }}>
                {safeGridPage + 1}/{gridPages}
              </div>
            </div>

            {!filteredLocals.length && <div style={{textAlign:"center",padding:8}}>Aucun profil trouvé.</div>}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 10 }}>
              {gridProfiles.map((profile: any) => {
                const profileIndex = locals.findIndex((row: any) => String(row?.id || "") === String(profile?.id || ""));
                return (
                  <MemoLocalProfileGridCard
                    key={String(profile?.id || profileIndex)}
                    profile={profile}
                    accent={primary}
                    sportKey={sportResolved}
                    showStars={isDarts}
                    disabledStats={deferHeavy}
                    level={levels[profile.id] || 0}
                    favoriteDartSet={gridFavoriteByProfile[String(profile?.id || "")] || null}
                    onClick={() => {
                      goToLocalIndex(Math.max(0, profileIndex));
                      setListDetailOpen(true);
                    }}
                  />
                );
              })}
            </div>

            <div style={{ marginTop: 13, display: "grid", gridTemplateColumns: "76px 1fr 76px", gap: 9, alignItems: "center" }}>
              <button
                type="button"
                className="btn sm"
                disabled={safeGridPage <= 0}
                onClick={() => setGridPage((value) => Math.max(0, value - 1))}
                style={{ opacity: safeGridPage <= 0 ? .42 : 1 }}
              >
                ←
              </button>
              <div style={{ textAlign: "center", color: theme.textSoft, fontSize: 11, fontWeight: 900 }}>
                PAGE {safeGridPage + 1}/{gridPages}
              </div>
              <button
                type="button"
                className="btn sm"
                disabled={safeGridPage >= gridPages - 1}
                onClick={() => setGridPage((value) => Math.min(gridPages - 1, value + 1))}
                style={{ opacity: safeGridPage >= gridPages - 1 ? .42 : 1 }}
              >
                →
              </button>
            </div>
          </div>
        ) : (
          <div
            style={{
              marginTop: 2,
              padding: 12,
              borderRadius: 16,
              border: `1px solid ${theme.borderSoft}`,
              background: "radial-gradient(circle at top, rgba(255,255,255,.08), transparent 60%)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 10 }}>
              <BackDot
                size={34}
                title="Retour à la liste des profils locaux"
                onClick={() => {
                  setListDetailOpen(false);
                  setIsEditing(false);
                }}
              />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ color: primary, fontSize: 11, fontWeight: 950, textTransform: "uppercase", letterSpacing: .9 }}>
                  Fiche du profil local
                </div>
                <div className="subtitle" style={{ fontSize: 10.5, marginTop: 1 }}>
                  Retourne à la grille avec le bouton ci-contre
                </div>
              </div>
            </div>
          {/* Header carrousel */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 10,
              gap: 8,
            }}
          >
            <button
              className="btn sm"
              onClick={() =>
                goToLocalIndex((i) => (i <= 0 ? locals.length - 1 : i - 1))
              }
              disabled={locals.length <= 1}
              style={{ minWidth: 36, opacity: locals.length <= 1 ? 0.4 : 1 }}
            >
              ◂
            </button>

            <div
              className="subtitle"
              style={{
                fontSize: 11,
                textTransform: "uppercase",
                letterSpacing: 1,
                color: theme.textSoft,
                flex: 1,
                textAlign: "center",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {t("profiles.locals.carousel.label", "Profil local")}{" "}
              {locals.length > 1 ? `(${index + 1}/${locals.length})` : ""}
            </div>

            <button
              className="btn sm"
              onClick={() =>
                goToLocalIndex((i) => (i >= locals.length - 1 ? 0 : i + 1))
              }
              disabled={locals.length <= 1}
              style={{ minWidth: 36, opacity: locals.length <= 1 ? 0.4 : 1 }}
            >
              ▸
            </button>
          </div>

          {renderedCurrent && (
            <>
              {/* Médaillon central + StarRing alimenté par avg3 */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  marginBottom: 10,
                }}
              >
                <div
                  style={{
                    position: "relative",
                    width: MEDALLION,
                    height: MEDALLION,
                    borderRadius: "50%",
                    padding: 0,
                    background: "transparent",
                    boxShadow: "none",
                  }}
                >
                  <div
                    aria-hidden
                    style={{
                      position: "absolute",
                      left: -(STAR / 2),
                      top: -(STAR / 2),
                      width: MEDALLION + STAR,
                      height: MEDALLION + STAR,
                      pointerEvents: "none",
                    }}
                  >
                    <ProfileStarRing
                      anchorSize={MEDALLION}
                      avg3d={currentAvg3}
                      gapPx={-1}
                      starSize={STAR}
                      stepDeg={10}
                      rotationDeg={0}
                      animateGlow={false}
                    />
                  </div>

                  {/* Association acceptée : on affiche l’avatar du compte ami lié, sans écraser l’avatar local stocké.
                      Avatar centré comme dans le Centre de statistiques : le ring et l'image partagent le même axe. */}
                  <div
                    style={{
                      position: "absolute",
                      left: "50%",
                      top: "50%",
                      width: AVATAR,
                      height: AVATAR,
                      transform: "translate(-50%, -50%)",
                      borderRadius: "50%",
                      overflow: "visible",
                    }}
                  >
                    <AvatarLite
                      size={AVATAR}
                      profileId={String((renderedCurrent as any)?.id || "")}
                      src={(() => {
                        const localData = String(
                          (renderedCurrent as any)?.avatarDataUrl ||
                          (currentAvatarCache as any)?.avatarThumbDataUrl ||
                          (currentAvatarCache as any)?.avatarDataUrl ||
                          (currentAvatarCache as any)?.avatarFullDataUrl ||
                          ""
                        ).trim();
                        const localUrl = String((renderedCurrent as any)?.avatarUrl || "").trim();
                        const useLinkedFallback = !localData && !localUrl && !!linkedFriendAvatarUrl;
                        return buildAvatarSrc({
                          avatarUrl: localUrl || (useLinkedFallback ? linkedFriendAvatarUrl : null),
                          avatarDataUrl: localData || null,
                          avatarFullDataUrl: localData || null,
                          avatarUpdatedAt: useLinkedFallback
                            ? (Date.parse(String((currentProfileLink as any)?.updatedAt || "")) || null)
                            : ((renderedCurrent as any)?.avatarUpdatedAt ?? (currentAvatarCache as any)?.avatarUpdatedAt ?? null),
                        });
                      })()}
                      fallbackSrc={String(
                        (currentAvatarCache as any)?.avatarThumbDataUrl ||
                        (currentAvatarCache as any)?.avatarDataUrl ||
                        (currentAvatarCache as any)?.avatarFullDataUrl ||
                        linkedFriendAvatarUrl ||
                        ""
                      )}
                      label={(renderedCurrent.name || linkedFriendName)?.[0]?.toUpperCase() || "?"}
                    />
                  </div>
                  {isDarts ? (
                    <FavoriteDartSetBadge
                      profileId={renderedCurrent?.id}
                      accent={primary}
                      size={36}
                      style={{ left: -2, bottom: -2 }}
                    />
                  ) : null}
                  <LocalCountryFlagBadge
                    profile={renderedCurrent}
                    accent={primary}
                    size={36}
                    style={{ right: -2, bottom: -2 }}
                  />
                </div>
              </div>

              <div style={{ marginTop: 8, marginBottom: 6 }}>
                <LocalProfileTeamBadges profileId={String(renderedCurrent?.id || "")} accent={primary} />
              </div>

              {/* === NOM PROFIL LOCAL (SHIMMER PREMIUM) === */}
              <div style={{ textAlign: "center", marginBottom: 12 }}>
                <span
                  className="dc-stats-name-wrapper"
                  style={{
                    fontSize: 26,
                    textTransform: "uppercase",
                    letterSpacing: 1.4,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    fontWeight: 900,
                    lineHeight: 1.05,
                    display: "inline-block",
                    // @ts-ignore
                    "--dc-accent": primary,
                  }}
                >
                  <span className="dc-stats-name-base">{renderedCurrent.name || "—"}</span>
                  <span className="dc-stats-name-shimmer">{renderedCurrent.name || "—"}</span>
                </span>

              </div>

              {/* KPIs */}
              <div
                style={{
                  display: "flex",
                  flexWrap: "nowrap",
                  justifyContent: "space-between",
                  gap: 6,
                  marginBottom: 8,
                  overflowX: "auto",
                  paddingBottom: 2,
                }}
              >
                {isPrecisionSport(sportResolved) ? (
                  <KpiPill label={t("nav.stats", "Stats")} value="—" />
                ) : isFit ? (
                  <>
                    <KpiPill label="FIT" value={String(Math.round(Number(fitStats?.score ?? 0)))} />
                    <KpiPill label="Séances" value={String(Number(fitStats?.sessions ?? 0))} />
                    <KpiPill label="Volume" value={formatFitVolume(Number(fitStats?.volumeKg ?? 0))} />
                    <KpiPill label="PR" value={String(Number(fitStats?.records ?? 0))} />
                  </>
                ) : isBabyFoot ? (
                  <>
                    <KpiPill label="Ratio" value={formatBabyFootRatio(babyStats?.ratio ?? null)} />
                    <KpiPill label="Win %" value={`${babyWinPct}%`} />
                    <KpiPill label="BP/M" value={babyAvgGF.toFixed(1)} />
                    <KpiPill label="BC/M" value={babyAvgGA.toFixed(1)} />
                    <KpiPill label="Série" value={String(Number(babyStats?.currentWinStreak ?? 0) || 0)} />
                    <KpiPill label="Clean" value={String(Number(babyStats?.cleanSheets ?? 0) || 0)} />
                  </>
                ) : (
                  <>
                    <KpiPill label={t("home.stats.avg3", "AVG3D")} value={(Math.round(avg3 * 10) / 10).toFixed(1)} />
                    <KpiPill label={t("home.stats.best", "Best visit")} value={String(bestVisit)} />
                    <KpiPill label={t("home.stats.co", "Best CO")} value={String(bestCheckout)} />
                    <KpiPill label={t("home.stats.winPct", "Win %")} value={`${winPct}%`} />
                  </>
                )}
              </div>

              {isDarts && listDetailOpen && renderedCurrent?.id && <X01ProfileAchievementPanel profileId={renderedCurrent.id}/>}
              {isDarts && listDetailOpen && renderedCurrent?.id && <BridgeCombinedStats profileId={renderedCurrent.id} offlineProfileId={activeProfileId}/>}
              {isDarts && renderedCurrent?.id && onOpenPerfectSegments && <PerfectSegmentsLink onClick={()=>onOpenPerfectSegments(renderedCurrent.id)}/>}
              {/* Sets de fléchettes déplacés vers une vue dédiée dédiée du menu Profils */}

              {/* Actions directes, sans menu déroulant : même langage visuel que la BottomNav. */}
              <div
                aria-label="Actions du profil local"
                style={{
                  display: "grid",
                  gridTemplateColumns: isDarts ? "repeat(5, minmax(0, 1fr))" : "repeat(4, minmax(0, 1fr))",
                  gap: 7,
                  marginTop: 3,
                  marginBottom: 5,
                  width: "100%",
                }}
              >
                <LocalProfileActionButton
                  icon="edit"
                  label={t("profiles.locals.actions.edit", "ÉDITER")}
                  title="Modifier le nom et le pays"
                  accent={primary}
                  active={isEditing}
                  onClick={() => {
                    if (!isEditing && current?.id) {
                      const selected = getFavoriteDartSetForProfile(String(current.id));
                      setEditDartSetId(String(selected?.id || ""));
                    }
                    setIsEditing((value) => !value);
                  }}
                />
                <LocalProfileActionButton
                  icon="avatar"
                  label={t("profiles.locals.actions.avatar", "AVATAR")}
                  title="Changer l’avatar"
                  accent={primary}
                  onClick={() => setAvatarPickerOpen(true)}
                />
                {isDarts ? (
                  <LocalProfileActionButton
                    icon="dartset"
                    label="DARTSET"
                    title="Attribuer ou changer le DartSet préféré de ce profil"
                    accent={primary}
                    active={dartSetPickerOpen}
                    onClick={() => setDartSetPickerOpen((value) => !value)}
                  />
                ) : null}
                <LocalProfileActionButton
                  icon="purge"
                  label={t("profiles.locals.actions.purgeShort", "PURGER")}
                  title="Purger les statistiques calculées de ce profil"
                  accent={primary}
                  onClick={handlePurgeStats}
                />
                <LocalProfileActionButton
                  icon="delete"
                  label={t("profiles.locals.actions.deleteShort", "SUPPR.")}
                  title="Supprimer uniquement la fiche locale"
                  accent={primary}
                  danger
                  onClick={handleDeleteProfile}
                />
              </div>

              {isDarts && dartSetPickerOpen ? (
                <div
                  style={{
                    marginTop: 8,
                    marginBottom: 5,
                    padding: 10,
                    borderRadius: 14,
                    border: `1px solid ${primary}66`,
                    background: "rgba(0,0,0,.22)",
                  }}
                >
                  <div style={{ fontSize: 10.5, fontWeight: 950, color: primary, marginBottom: 7, letterSpacing: .6 }}>
                    DARTSET PRÉFÉRÉ DU PROFIL
                  </div>
                  <select
                    value={String(currentPreferredDartSet?.id || "")}
                    onChange={(event) => {
                      if (!current?.id) return;
                      const nextId = String(event.target.value || "").trim();
                      const ok = assignPreferredDartSetToProfile(String(current.id), nextId || null);
                      if (!ok) {
                        alert("Impossible d’attribuer ce DartSet à ce profil.");
                        return;
                      }
                      setGridDartSetRevision((value) => value + 1);
                    }}
                    style={{
                      width: "100%",
                      minHeight: 42,
                      borderRadius: 12,
                      border: `1px solid ${theme.borderSoft}`,
                      background: "rgba(4,12,20,.94)",
                      color: theme.textMain,
                      padding: "0 10px",
                      fontWeight: 850,
                    }}
                  >
                    <option value="">Aucun DartSet préféré</option>
                    {currentDartSets.map((set) => (
                      <option key={String(set.id)} value={String(set.id)}>
                        {String(set.name || "DartSet")}
                      </option>
                    ))}
                  </select>
                  {currentDartSets.length === 0 ? (
                    <div className="subtitle" style={{ marginTop: 7, fontSize: 10 }}>
                      Aucun DartSet disponible pour ce profil. Crée ou rends public un DartSet depuis la vue DARTSETS.
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* MODE EDITION (nom / pays / avatar) */}
              {isEditing && (
                <div
                  style={{
                    marginTop: 8,
                    paddingTop: 10,
                    borderTop: `1px dashed ${theme.borderSoft}`,
                    display: "grid",
                    gap: 8,
                  }}
                >
                  <div
                    className="row"
                    style={{
                      gap: 10,
                      alignItems: "center",
                      flexWrap: "wrap",
                    }}
                  >
                    <label
                      style={{
                        width: 52,
                        height: 52,
                        borderRadius: "50%",
                        overflow: "hidden",
                        border: `1px solid ${theme.borderSoft}`,
                        display: "grid",
                        placeItems: "center",
                        background: theme.card,
                        cursor: "pointer",
                        flex: "0 0 auto",
                      }}
                    >
                      <input
                        type="file"
                        accept="image/*,.png,.jpg,.jpeg,.jfif,.webp,.gif,.avif,.bmp,.heic,.heif"
                        style={{ display: "none" }}
                        onChange={(e) => {
          const file = e.target.files?.[0] ?? null;
          setEditFile(file);
          if (file) setAvatarRefreshKey(Date.now());
        }}
                      />
                      {editPreview ? (
                        <img
                          src={editPreview}
                          alt=""
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                          }}
                        />
                      ) : (
                        <span className="subtitle" style={{ fontSize: 11 }}>
                          {t("profiles.locals.add.avatar", "Avatar")}
                        </span>
                      )}
                    </label>
                    {teams.length > 0 ? (
                      <TeamPagedSelector
                        teams={teams}
                        selectedIds={editTeamIds}
                        onToggle={(teamId: string) => {
                          const id = String(teamId);
                          setEditTeamIds((prev) => prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id]);
                        }}
                        accent={primary}
                        pageSize={9}
                        modalTitle={t("profiles.locals.teams.choose", "Choisir les Teams")}
                        triggerOnly
                        triggerStyle={{ width: 52, height: 52, borderRadius: "50%", border: `1px solid ${primary}88`, background: editTeamIds.length ? `${primary}22` : theme.card, color: primary, fontSize: 10, fontWeight: 1000, letterSpacing: .6, cursor: "pointer", padding: 0, boxShadow: editTeamIds.length ? `0 0 14px ${primary}55` : "none" }}
                        triggerContent={<span>TEAM{editTeamIds.length ? <><br/><b>{editTeamIds.length}</b></> : null}</span>}
                      />
                    ) : null}

                    <div
                      style={{
                        flex: 1,
                        minWidth: 160,
                        display: "grid",
                        gap: 6,
                      }}
                    >
                      <input
                        className="input"
                        placeholder={t(
                          "profiles.locals.add.placeholder",
                          "Nom du profil"
                        )}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                      />
                      <input
                        className="input"
                        placeholder={t("profiles.private.country", "Pays")}
                        value={editCountry}
                        onChange={(e) => setEditCountry(e.target.value)}
                      />

                    </div>
                  </div>

                  {isDarts && (
                    <label style={{ display: "grid", gap: 6, color: primary, fontSize: 12, fontWeight: 800 }}>
                      {t("profiles.dartset.choose", "DARTSET DU PROFIL")}
                      <select
                        aria-label={t("profiles.dartset.choose", "DartSet du profil")}
                        value={editDartSetId}
                        onChange={(event) => setEditDartSetId(event.target.value)}
                        style={{ width: "100%", minHeight: 44, padding: "8px 10px", borderRadius: 12, border: `1px solid ${theme.borderSoft}`, background: "rgba(4,12,20,.94)", color: theme.textMain }}
                      >
                        <option value="">{t("profiles.dartset.none", "Aucun DartSet attribué")}</option>
                        {currentDartSets.map((set) => (
                          <option key={String(set.id)} value={String(set.id)}>{String(set.name || "DartSet")}</option>
                        ))}
                      </select>
                      {currentDartSets.length === 0 && <span className="subtitle">{t("profiles.dartset.empty", "Aucun DartSet public ou appartenant à ce profil n’est disponible.")}</span>}
                    </label>
                  )}
                  <div
                    className="row"
                    style={{
                      justifyContent: "flex-end",
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <button
                      className="btn sm"
                      type="button"
                      onClick={() => {
                        setIsEditing(false);
                        setEditFile(null);
                        setEditPreview(null);
                        if (current) {
                          const pi = ((renderedCurrent as any).privateInfo || {}) as {
                            country?: string;
                          };
                          setEditName(current.name || "");
                          setEditCountry(pi.country || "");
                        }
                      }}
                    >
                      {t("common.cancel", "Annuler")}
                    </button>
                    <button className="btn ok sm" type="button" onClick={handleSaveEdit}>
                      {t("common.save", "Enregistrer")}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      ))}
    </div>
  );
}



const DeferredLocalDartSets = React.memo(function DeferredLocalDartSets({ profile, busy = false }: { profile: any; busy?: boolean }) {
  const ready = useDeferredSectionReady(!!profile?.id && !busy, 120);
  if (!ready) return <HeavySectionPlaceholder minHeight={132} />;
  return <DartSetsPanel key={`local-dartsets-${String(profile?.id || "none")}`} profile={profile} />;
});


function AvatarChoiceModal({
  open,
  title,
  onClose,
  onOpenGallery,
  onSelectFile,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  onOpenGallery?: () => void;
  onSelectFile: (file: File) => void | Promise<void>;
}) {
  const { theme } = useTheme();
  const { t, lang } = useLang();
  const primary = theme.primary;
  const importRef = React.useRef<HTMLInputElement | null>(null);
  const [busyUrl, setBusyUrl] = React.useState<string | null>(null);
  const [page, setPage] = React.useState(0);

  const avatarUrls = React.useMemo(() => {
    return lang === "fr"
      ? [...PREBUILT_AVATAR_COMMON_URLS, ...PREBUILT_AVATAR_FR_URLS]
      : [...PREBUILT_AVATAR_COMMON_URLS, ...PREBUILT_AVATAR_EN_URLS];
  }, [lang]);

  const totalPages = Math.max(1, Math.ceil(avatarUrls.length / AVATAR_PICKER_PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageUrls = React.useMemo(() => {
    const start = safePage * AVATAR_PICKER_PAGE_SIZE;
    return avatarUrls.slice(start, start + AVATAR_PICKER_PAGE_SIZE);
  }, [avatarUrls, safePage]);

  React.useEffect(() => {
    if (open) setPage(0);
  }, [open, lang]);

  if (!open) return null;

  async function pickIntegrated(url: string) {
    try {
      setBusyUrl(url);
      const file = await avatarUrlToFile(url);
      await onSelectFile(file);
      onClose();
    } catch (err) {
      console.warn("[avatars] integrated avatar pick failed", err);
      alert(t("profiles.avatarPicker.error", "Impossible de charger cet avatar."));
    } finally {
      setBusyUrl(null);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(0,0,0,.72)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 14,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(520px, 96vw)",
          maxHeight: "84vh",
          borderRadius: 18,
          border: `1px solid ${primary}77`,
          background: `linear-gradient(180deg, ${theme.card}, ${theme.bg})`,
          boxShadow: `0 22px 70px rgba(0,0,0,.78), 0 0 28px ${primary}44`,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            padding: "12px 12px 10px",
            borderBottom: `1px solid ${theme.borderSoft}`,
            display: "grid",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <div
              style={{
                fontWeight: 900,
                color: primary,
                textTransform: "uppercase",
                letterSpacing: 1.2,
                fontSize: 13,
              }}
            >
              {title}
            </div>
            <button className="btn sm" type="button" onClick={onClose}>
              ✕
            </button>
          </div>

          <input
            ref={importRef}
            type="file"
            accept="image/*,.png,.jpg,.jpeg,.jfif,.webp,.gif,.avif,.bmp,.heic,.heif"
            style={{ display: "none" }}
            onChange={async (e) => {
              const file = e.target.files?.[0] || null;
              e.currentTarget.value = "";
              if (!file) return;
              await onSelectFile(file);
              onClose();
            }}
          />
          <div style={{ display: "grid", gridTemplateColumns: onOpenGallery ? "1fr 1fr" : "1fr", gap: 8 }}>
            <button
              type="button"
              className="btn primary sm"
              onClick={() => importRef.current?.click()}
              style={{
                width: "100%",
                justifyContent: "center",
                background: `linear-gradient(180deg, ${primary}, ${primary}AA)`,
                color: "#000",
                fontWeight: 900,
              }}
            >
              {t("profiles.avatarPicker.import", "Importer une image")}
            </button>
            {onOpenGallery ? (
              <button
                type="button"
                className="btn sm"
                onClick={onOpenGallery}
                style={{
                  width: "100%",
                  justifyContent: "center",
                  border: `1px solid ${primary}99`,
                  color: primary,
                  background: `${primary}14`,
                  fontWeight: 900,
                }}
              >
                {t("profiles.avatarPicker.gallery", "Galerie")}
              </button>
            ) : null}
          </div>
        </div>

        <div
          style={{
            padding: 12,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
              gap: 10,
            }}
          >
            {pageUrls.map((url, i) => {
              const absoluteIndex = safePage * AVATAR_PICKER_PAGE_SIZE + i + 1;
              return (
                <button
                  key={url}
                  type="button"
                  onClick={() => pickIntegrated(url)}
                  disabled={!!busyUrl}
                  title={`Avatar ${absoluteIndex}`}
                  style={{
                    aspectRatio: "1 / 1",
                    borderRadius: "50%",
                    overflow: "hidden",
                    border: `2px solid ${busyUrl === url ? primary : theme.borderSoft}`,
                    background: "#05050a",
                    padding: 0,
                    cursor: busyUrl ? "wait" : "pointer",
                    boxShadow: `0 8px 18px rgba(0,0,0,.45), inset 0 0 0 1px rgba(255,255,255,.08)`,
                  }}
                >
                  <img
                    src={url}
                    alt={`Avatar ${absoluteIndex}`}
                    loading="lazy"
                    decoding="async"
                    style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
                  />
                </button>
              );
            })}
          </div>

          <div
            style={{
              marginTop: 12,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <button
              type="button"
              className="btn sm"
              disabled={safePage <= 0 || !!busyUrl}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              style={{ minWidth: 74, justifyContent: "center" }}
            >
              ←
            </button>
            <div
              style={{
                flex: 1,
                textAlign: "center",
                fontSize: 12,
                fontWeight: 900,
                color: theme.textSoft,
                letterSpacing: 0.8,
                textTransform: "uppercase",
              }}
            >
              {t("profiles.avatarPicker.page", "Page")} {safePage + 1}/{totalPages}
            </div>
            <button
              type="button"
              className="btn sm"
              disabled={safePage >= totalPages - 1 || !!busyUrl}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              style={{ minWidth: 74, justifyContent: "center" }}
            >
              →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ----- Formulaire d’ajout local (refondu) ----- */

function AddLocalProfile({
  onCreate,
  autoFocus = false,
  onboardingMode = false,
}: {
  onCreate: (
    name: string,
    file?: File | null,
    privateInfo?: Partial<{
      country?: string;
      teamIds?: string[];
      preferredDartSetId?: string;
    }>
  ) => Profile | void | Promise<Profile | void>;
  autoFocus?: boolean;
  onboardingMode?: boolean;
}) {
  const [name, setName] = React.useState("");
  const [country, setCountry] = React.useState("");
  const [teamIds, setTeamIds] = React.useState<string[]>([]);
  const [preferredDartSetId, setPreferredDartSetId] = React.useState("");
  const [publicDartSets, setPublicDartSets] = React.useState<DartSet[]>(() => getPublicDartSetsForSelector());
  const [teamsRevision, setTeamsRevision] = React.useState(0);
  const teams = React.useMemo(() => loadTeams(), [teamsRevision]);
  const [file, setFile] = React.useState<File | null>(null);
  const [preview, setPreview] = React.useState<string | null>(null);
  const [avatarPickerOpen, setAvatarPickerOpen] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const nameInputRef = React.useRef<HTMLInputElement | null>(null);

  const { theme } = useTheme();

  const { sport } = useSport();
  const sportResolved = sport;
  const { t } = useLang();
  const primary = theme.primary;

  React.useEffect(() => {
    const refreshTeams = () => setTeamsRevision((v) => v + 1);
    window.addEventListener("dc-teams-updated", refreshTeams);
    window.addEventListener("dc:teams-changed", refreshTeams);
    return () => { window.removeEventListener("dc-teams-updated", refreshTeams); window.removeEventListener("dc:teams-changed", refreshTeams); };
  }, []);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const refresh = () => setPublicDartSets(getPublicDartSetsForSelector());
    const events = ["dc-dartsets-updated", "dc-user-media-restored", "dc-background-restore-finished", "focus"];
    events.forEach((name) => window.addEventListener(name, refresh));
    return () => events.forEach((name) => window.removeEventListener(name, refresh));
  }, []);

  React.useEffect(() => {
    if (autoFocus) {
      try { nameInputRef.current?.focus(); } catch {}
    }
  }, [autoFocus]);

  React.useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const r = new FileReader();
    r.onload = () => setPreview(String(r.result));
    r.readAsDataURL(file);
  }, [file]);

  function reset() {
    setName("");
    setCountry("");
    setTeamIds([]);
    setPreferredDartSetId("");
    setFile(null);
    setPreview(null);
  }

  async function submit() {
    if (creating) return;

    if ((window as any).__profilesDiag?.consoleEnabled) console.log("[AddLocalProfile] submit() click", {
      name,
      country,
      hasFile: !!file,
    });
  
    if (!name.trim()) {
      return;
    }
  
    const trimmedName = name.trim();
    const trimmedCountry = country.trim();
    const privateInfo: { country?: string; teamIds?: string[]; preferredDartSetId?: string } = {};
    if (trimmedCountry) privateInfo.country = trimmedCountry;
    if (teamIds.length) privateInfo.teamIds = teamIds;
    if (sportResolved === "darts" && preferredDartSetId) privateInfo.preferredDartSetId = preferredDartSetId;
  
    if ((window as any).__profilesDiag?.consoleEnabled) console.log("[AddLocalProfile] calling onCreate()", {
      trimmedName,
      privateInfo,
    });
  
    setCreating(true);
    try {
      const created = await Promise.resolve(onCreate(trimmedName, file, privateInfo));
      if (created) reset();
    } finally {
      setCreating(false);
    }
  }

  const hasSomething = name || country || file;

  return (
    <>
    <AvatarChoiceModal
      open={avatarPickerOpen}
      title={t("profiles.avatarPicker.title", "Choisir un avatar")}
      onClose={() => setAvatarPickerOpen(false)}
      onSelectFile={async (selectedFile) => {
        setFile(selectedFile);
      }}
    />
    <div
      style={{
        marginBottom: 10,
        padding: 10,
        borderRadius: 14,
        border: `1px solid ${theme.borderSoft}`,
        background: theme.bg,
        boxShadow: "0 10px 20px rgba(0,0,0,.35)",
      }}
    >
      <div
        className="subtitle"
        style={{
          fontSize: 11,
          color: theme.textSoft,
          marginBottom: 8,
          textTransform: "uppercase",
          letterSpacing: 1,
        }}
      >
        {onboardingMode
          ? t("profiles.locals.onboarding.formTitle", "Créer ton profil actif")
          : t(
              "profiles.locals.add.title",
              "Créer un profil local"
            )}
      </div>

      <div
        className="row"
        style={{ gap: 10, alignItems: "center", flexWrap: "wrap" }}
      >
        <button
          type="button"
          title={t("profiles.locals.add.avatar", "Avatar")}
          onClick={() => setAvatarPickerOpen(true)}
          style={{
            width: 52,
            height: 52,
            borderRadius: "50%",
            overflow: "hidden",
            border: `1px solid ${theme.borderSoft}`,
            display: "grid",
            placeItems: "center",
            background: theme.card,
            cursor: "pointer",
            flex: "0 0 auto",
            padding: 0,
          }}
        >
          {preview ? (
            <img
              src={preview}
              alt=""
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
              }}
            />
          ) : (
            <span className="subtitle" style={{ fontSize: 11 }}>
              {t("profiles.locals.add.avatar", "Avatar")}
            </span>
          )}
        </button>
        {teams.length > 0 ? (
          <TeamPagedSelector
            teams={teams}
            selectedIds={teamIds}
            onToggle={(teamId: string) => {
              const id = String(teamId);
              setTeamIds((prev) => prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id]);
            }}
            accent={primary}
            pageSize={9}
            modalTitle={t("profiles.locals.teams.choose", "Choisir les Teams")}
            triggerOnly
            triggerStyle={{ width: 52, height: 52, borderRadius: "50%", border: `1px solid ${primary}88`, background: teamIds.length ? `${primary}22` : theme.card, color: primary, fontSize: 10, fontWeight: 1000, letterSpacing: .6, cursor: "pointer", padding: 0, boxShadow: teamIds.length ? `0 0 14px ${primary}55` : "none" }}
            triggerContent={<span>TEAM{teamIds.length ? <><br/><b>{teamIds.length}</b></> : null}</span>}
          />
        ) : null}

        <div
          style={{
            flex: 1,
            minWidth: 160,
            display: "grid",
            gap: 6,
          }}
        >
          <input
            ref={nameInputRef}
            className="input"
            placeholder={t(
              "profiles.locals.add.placeholder",
              "Nom du profil"
            )}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") void submit(); }}
          />
          <input
            className="input"
            placeholder={t("profiles.private.country", "Pays")}
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") void submit(); }}
          />
          {sportResolved === "darts" && (
            <label style={{ display: "grid", gap: 5, minWidth: 0, color: primary, fontWeight: 800, fontSize: 11 }}>
              {t("profiles.dartset.choose", "DARTSET À ATTRIBUER")}
              <select
                aria-label={t("profiles.dartset.choose", "DartSet à attribuer au profil")}
                value={preferredDartSetId}
                onChange={(event) => setPreferredDartSetId(event.target.value)}
                style={{ minHeight: 44, width: "100%", borderRadius: 12, border: `1px solid ${theme.borderSoft}`, background: "rgba(4,12,20,.94)", color: theme.textMain, padding: "8px 10px" }}
              >
                <option value="">{t("profiles.dartset.none", "Aucun DartSet attribué")}</option>
                {publicDartSets.map((set) => (
                  <option key={String(set.id)} value={String(set.id)}>{String(set.name || "DartSet")}</option>
                ))}
              </select>
              {publicDartSets.length === 0 && <span className="subtitle">{t("profiles.dartset.createHint", "Aucun DartSet public disponible. Crée un DartSet public dans Sets de fléchettes.")}</span>}
            </label>
          )}

        </div>

        <div
          className="col"
          style={{
            gap: 6,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            minWidth: 62,
          }}
        >
          <button
            type="button"
            onClick={() => void submit()}
            disabled={creating}
            aria-label={t("profiles.locals.add.btnAdd", "Ajouter")}
            title={t("profiles.locals.add.btnAdd", "Ajouter")}
            style={{
              width: 54,
              height: 54,
              borderRadius: 18,
              border: `1px solid ${primary}`,
              background: "rgba(0,0,0,.22)",
              color: theme.textMain,
              display: "grid",
              placeItems: "center",
              padding: 0,
              cursor: creating ? "wait" : "pointer",
              opacity: creating ? 0.65 : 1,
              boxShadow: `0 0 0 1px ${primary}55, 0 0 12px ${primary}CC`,
              filter: `drop-shadow(0 0 5px ${primary})`,
              transition: "transform .16s ease, box-shadow .16s ease",
              flex: "0 0 auto",
            }}
            onPointerDown={(event) => { event.currentTarget.style.transform = "scale(.94)"; }}
            onPointerUp={(event) => { event.currentTarget.style.transform = "scale(1)"; }}
            onPointerCancel={(event) => { event.currentTarget.style.transform = "scale(1)"; }}
            onPointerLeave={(event) => { event.currentTarget.style.transform = "scale(1)"; }}
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              aria-hidden="true"
              style={{ display: "block" }}
            >
              <path
                d="M12 5v14M5 12h14"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          {hasSomething && (
            <button type="button" className="btn sm" onClick={reset}>
              {t("profiles.locals.add.btnCancel", "Annuler")}
            </button>
          )}
        </div>
      </div>
    </div>
    </>
  );
}

/* ----- Edition inline du profil actif ----- */

function EditInline({
  initialName,
  onSave,
  onDisconnect,
  compact = true,
}: {
  initialName: string;
  onSave: (name: string, avatar?: File | null) => void;
  onDisconnect?: () => void;
  compact?: boolean;
}) {
  const [edit, setEdit] = React.useState(false);
  const [name, setName] = React.useState(initialName);
  const [file, setFile] = React.useState<File | null>(null);
  const [avatarUrl, setAvatarUrl] = React.useState<string | null>(null);

  const { t } = useLang();
  const { theme } = useTheme();

  const { sport } = useSport();
  const sportResolved = sport;
  const primary = theme.primary;

  React.useEffect(() => {
    if (file) {
      const reader = new FileReader();
      reader.onload = () => setAvatarUrl(String(reader.result));
      reader.readAsDataURL(file);
    } else {
      setAvatarUrl(null);
    }
  }, [file]);

  if (!edit) {
    return (
      <button
        className="btn sm"
        onClick={() => setEdit(true)}
        title={t("profiles.btn.edit.tooltip", "Éditer le profil")}
      >
        {t("profiles.connected.btn.edit", "MODIFIER")}
      </button>
    );
  }

  return (
    <div
      className="row"
      style={{
        gap: 10,
        alignItems: "center",
        flexWrap: "wrap",
        justifyContent: "center",
      }}
    >
      <label
        style={{
          width: 56,
          height: 56,
          borderRadius: "50%",
          overflow: "hidden",
          border: `2px solid ${primary}66`,
          cursor: "pointer",
          display: "grid",
          placeItems: "center",
          background: "#111118",
          position: "relative",
        }}
      >
        <input
          type="file"
          accept="image/*,.png,.jpg,.jpeg,.jfif,.webp,.gif,.avif,.bmp,.heic,.heif"
          style={{ display: "none" }}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt="avatar"
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
          />
        ) : (
          <span style={{ color: "#999", fontSize: 12 }}>
            {t("profiles.edit.click", "Cliquer")}
          </span>
        )}
      </label>

      <input
        className="input"
        value={name}
        onChange={(e) => setName(e.target.value)}
        style={{ width: compact ? 160 : 200 }}
      />

      <button
        className="btn ok sm"
        onClick={() => {
          onSave(name, file);
          setEdit(false);
          setFile(null);
          setAvatarUrl(null);
        }}
      >
        {t("common.save", "Enregistrer")}
      </button>
      <button
        className="btn sm"
        onClick={() => {
          setEdit(false);
          setFile(null);
          setAvatarUrl(null);
        }}
      >
        {t("common.cancel", "Annuler")}
      </button>
      {onDisconnect && (
        <button className="btn danger sm" onClick={onDisconnect}>
          {t("profiles.btn.quit", "QUITTER")}
        </button>
      )}
    </div>
  );
}

/* ------ Gold mini-stats (lecture SYNC cache) ------ */

function GoldMiniStats({
  profileId,
  profileName,
  seed,
}: {
  profileId: string;
  profileName?: string;
  seed?: ProfileMiniStats | null;
}) {
  const { sport } = useSport();
  const sportResolved = sport;
  const hookStats = useBasicStats(profileId, !seed, profileName, sportResolved);
  const bs = seed || hookStats;
  const { theme } = useTheme();
  const { t } = useLang();

  const primary = theme.primary;
  const isBabyFoot = isBabyFootSportKey(sportResolved);
  const isFit = isFitSportKey(sportResolved);

  const avg3 = Number.isFinite(bs.avg3) ? bs.avg3 : 0;
  const best = Number(bs.bestVisit ?? 0);
  const co = Number(bs.bestCheckout ?? 0);
  const winPct = Math.round(Number(bs.winRate ?? 0));

  const baby = bs.babyfoot;
  const fit = bs.fit;
  const babyWinPct = Math.round((Number(baby?.winRate ?? 0) || 0) * 100);
  const babyAvgGF = Number(baby?.avgGF ?? 0) || 0;
  const babyAvgGA = Number(baby?.avgGA ?? 0) || 0;
  const pillW = isBabyFoot ? "clamp(48px, 14vw, 64px)" : isFit ? "clamp(58px, 17vw, 82px)" : "clamp(58px, 17vw, 78px)";

  const items = isPrecisionSport(sportResolved)
    ? [{ label: t("nav.stats", "Stats"), value: "—" }]
    : isFit
    ? [
        { label: "FIT", value: String(Math.round(Number(fit?.score ?? 0))) },
        { label: "Séances", value: String(Number(fit?.sessions ?? 0)) },
        { label: "Volume", value: formatFitVolume(Number(fit?.volumeKg ?? 0)) },
        { label: "PR", value: String(Number(fit?.records ?? 0)) },
      ]
    : isBabyFoot
    ? [
        { label: "Ratio", value: formatBabyFootRatio(baby?.ratio ?? null) },
        { label: "Win%", value: `${babyWinPct}%` },
        { label: "BP/M", value: babyAvgGF.toFixed(1) },
        { label: "BC/M", value: babyAvgGA.toFixed(1) },
        { label: "Série", value: String(Number(baby?.currentWinStreak ?? 0) || 0) },
        { label: "Clean", value: String(Number(baby?.cleanSheets ?? 0) || 0) },
      ]
    : [
        { label: t("home.stats.avg3", "AVG3D"), value: (Math.round(avg3 * 10) / 10).toFixed(1) },
        { label: t("home.stats.best", "Best"), value: String(best) },
        { label: t("home.stats.co", "CO"), value: String(co) },
        { label: t("home.stats.winPct", "Win%"), value: `${winPct}` },
      ];

  return (
    <div
      style={{
        borderRadius: 10,
        padding: "5px 6px",
        boxSizing: "border-box",
        background: `linear-gradient(180deg, ${primary}33, ${primary}11)`,
        border: `1px solid ${primary}55`,
        boxShadow:
          "0 6px 16px rgba(0,0,0,.35), inset 0 0 0 1px rgba(0,0,0,.35)",
        width: "100%",
        maxWidth: "100%",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "nowrap",
          alignItems: "stretch",
          gap: 0,
          width: "100%",
        }}
      >
        {items.map((item, idx) => (
          <React.Fragment key={`${item.label}-${idx}`}>
            {idx > 0 ? <GoldSep /> : null}
            <GoldStatItem label={item.label} value={item.value} width={pillW} />
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}
function GoldSep() {
  const { theme } = useTheme();

  const { sport } = useSport();
  const sportResolved = sport;
  const primary = theme.primary;
  return (
    <div
      aria-hidden
      style={{
        width: 4,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        style={{
          width: 1,
          height: "64%",
          background: `${primary}33`,
          borderRadius: 1,
        }}
      />
    </div>
  );
}

function GoldStatItem({
  label,
  value,
  width,
}: {
  label: string;
  value: string;
  width: string;
}) {
  const { theme } = useTheme();

  const { sport } = useSport();
  const sportResolved = sport;
  const primary = theme.primary;

  return (
    <div
      style={{
        width,
        minWidth: 0,
        display: "grid",
        gap: 1,
        textAlign: "center",
        paddingInline: 2,
        fontVariantNumeric: "tabular-nums",
      }}
    >
      <span
        style={{
          fontSize: "clamp(8px, 1.6vw, 9.5px)",
          color: "rgba(255,255,255,.66)",
          lineHeight: 1.05,
          whiteSpace: "nowrap",
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontWeight: 800,
          letterSpacing: 0.1,
          color: primary,
          textShadow: `0 0 4px ${primary}33`,
          fontSize: "clamp(9.5px, 2.4vw, 12px)",
          lineHeight: 1.05,
          whiteSpace: "nowrap",
        }}
      >
        {value}
      </span>
    </div>
  );
}

/* ------ Petit bouton KPI pour la refonte locals ------ */

function KpiPill({ label, value }: { label: string; value: string }) {
  const { theme } = useTheme();

  const { sport } = useSport();
  const sportResolved = sport;
  const primary = theme.primary;
  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        maxWidth: 110,
        borderRadius: 999,
        padding: "5px 8px",
        fontSize: 10,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        background: `linear-gradient(135deg, ${primary}22, ${primary}55)`,
        border: `1px solid ${primary}99`,
        boxShadow: "0 6px 14px rgba(0,0,0,.45)",
        fontVariantNumeric: "tabular-nums",
        whiteSpace: "nowrap",
      }}
    >
      <span
        style={{
          textTransform: "uppercase",
          letterSpacing: 0.7,
          color: "rgba(255,255,255,.7)",
        }}
      >
        {label}
      </span>
      <span
        style={{
          marginTop: 1,
          fontWeight: 800,
          fontSize: 13,
          color: "#000",
          textShadow: `0 0 6px ${primary}AA`,
        }}
      >
        {value}
      </span>
    </div>
  );
}

function StatusDot({ kind }: { kind: "online" | "away" | "offline" }) {
  const color =
    kind === "online"
      ? "#1fb46a"
      : kind === "away"
      ? "#f0b12a"
      : "#777";
  return (
    <span
      style={{
        width: 10,
        height: 10,
        borderRadius: 999,
        background: color,
        boxShadow: `0 0 10px ${color}`,
        display: "inline-block",
      }}
    />
  );
}

const MemoActiveProfileBlock = React.memo(ActiveProfileBlock, (prev, next) => {
  return (
    prev.active?.id === next.active?.id &&
    prev.active?.name === next.active?.name &&
    (prev.active as any)?.avatarUpdatedAt === (next.active as any)?.avatarUpdatedAt &&
    firstStringChunk((prev.active as any)?.avatarUrl, 80) === firstStringChunk((next.active as any)?.avatarUrl, 80) &&
    firstStringChunk((prev.active as any)?.avatarDataUrl, 80) === firstStringChunk((next.active as any)?.avatarDataUrl, 80) &&
    prev.selfStatus === next.selfStatus &&
    prev.onOpenPanel === next.onOpenPanel &&
    prev.onOpenPerfectSegments === next.onOpenPerfectSegments &&
    prev.canOpenIdentities === next.canOpenIdentities &&
    prev.canChangeStatus === next.canChangeStatus &&
    prev.activeAvg3D === next.activeAvg3D &&
    Number((prev.activeStats as any)?.avg3 ?? 0) === Number((next.activeStats as any)?.avg3 ?? 0) &&
    Number((prev.activeStats as any)?.bestVisit ?? 0) === Number((next.activeStats as any)?.bestVisit ?? 0) &&
    Number((prev.activeStats as any)?.bestCheckout ?? 0) === Number((next.activeStats as any)?.bestCheckout ?? 0) &&
    Number((prev.activeStats as any)?.winRate ?? 0) === Number((next.activeStats as any)?.winRate ?? 0) &&
    Number((prev.activeStats as any)?.games ?? 0) === Number((next.activeStats as any)?.games ?? 0)
  );
});

const MemoPrivateInfoBlock = React.memo(PrivateInfoBlock, (prev, next) => {
  return (
    prev.active?.id === next.active?.id &&
    JSON.stringify((prev.active as any)?.privateInfo || {}) === JSON.stringify((next.active as any)?.privateInfo || {}) &&
    JSON.stringify((prev.active as any)?.preferences || {}) === JSON.stringify((next.active as any)?.preferences || {})
  );
});

const MemoLocalProfilesRefonte = React.memo(LocalProfilesRefonte, (prev, next) => {
  const prevIds = (prev.profiles || []).map((p: any) => `${p?.id || ''}:${(p as any)?.avatarUpdatedAt || 0}:${p?.name || ''}:${(p as any)?.linkedFriendUserId || (p as any)?.privateInfo?.linkedFriendUserId || ''}`).join('|');
  const nextIds = (next.profiles || []).map((p: any) => `${p?.id || ''}:${(p as any)?.avatarUpdatedAt || 0}:${p?.name || ''}:${(p as any)?.linkedFriendUserId || (p as any)?.privateInfo?.linkedFriendUserId || ''}`).join('|');
  const prevFriends = (prev.onlineFriends || []).map((f: any) => `${f?.id || f?.userId || ''}:${f?.displayName || f?.nickname || f?.name || ''}`).join('|');
  const nextFriends = (next.onlineFriends || []).map((f: any) => `${f?.id || f?.userId || ''}:${f?.displayName || f?.nickname || f?.name || ''}`).join('|');
  const prevLinks = (prev.profileFriendLinks || []).map((link: any) => `${link?.id || ''}:${link?.status || ''}:${link?.updatedAt || ''}:${link?.direction || ''}:${profileLinkTargetUserId(link)}`).join('|');
  const nextLinks = (next.profileFriendLinks || []).map((link: any) => `${link?.id || ''}:${link?.status || ''}:${link?.updatedAt || ''}:${link?.direction || ''}:${profileLinkTargetUserId(link)}`).join('|');
  return (
    prevIds === nextIds &&
    prev.activeProfileId === next.activeProfileId &&
    prev.accountUserId === next.accountUserId &&
    prev.onboardingMode === next.onboardingMode &&
    prev.autoFocusCreate === next.autoFocusCreate &&
    prev.deferHeavy === next.deferHeavy &&
    prevFriends === nextFriends &&
    prevLinks === nextLinks &&
    prev.profileFriendLinksLoading === next.profileFriendLinksLoading &&
    prev.profileFriendLinksError === next.profileFriendLinksError
  );
});

/* ================================
   Utils
================================ */
async function read(f: File) {
  return await fileToSafeAvatarDataUrl(f);
}

function getCountryFlag(countryRaw?: string): string | null {
  if (!countryRaw) return null;
  const v = countryRaw.trim();
  if (!v) return null;

  // Si l'utilisateur a déjà mis un emoji drapeau → on le garde
  if (/\p{Extended_Pictographic}/u.test(v)) {
    return v;
  }

  // Si l'utilisateur a mis un code ISO directement (FR, US, GB...)
  const upper = v.toUpperCase();
  if (/^[A-Z]{2}$/.test(upper)) {
    return isoCodeToFlag(upper);
  }

  // Normalisation du nom
  const key = v
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[’'`´]/g, "")
    .replace(/[^a-z]/g, "");

  // Mapping noms → codes ISO (liste large)
  const nameToCode: Record<string, string> = {
    // FR + variantes FR/EN les plus courantes
    france: "FR",
    republiquefrancaise: "FR",
    frenchrepublic: "FR",
    etatsunis: "US",
    etatsunisdamérique: "US",
    etatsunisdamerique: "US",
    etatsunisamerique: "US",
    etatsunisdam: "US",
    usa: "US",
    unitedstates: "US",
    unitedstatesofamerica: "US",
    royaumeuni: "GB",
    royaumeuniangleterre: "GB",
    royaumeuniuk: "GB",
    uk: "GB",
    angleterre: "GB",
    england: "GB",
    ecosse: "GB",
    scotland: "GB",
    paysbas: "NL",
    paysbasnederland: "NL",
    belgique: "BE",
    suisse: "CH",
    espagne: "ES",
    allemagne: "DE",
    italie: "IT",
    portugal: "PT",

    // Liste ISO (noms anglais sans espaces / caractères spéciaux)
    afghanistan: "AF",
    albania: "AL",
    algeria: "DZ",
    andorra: "AD",
    angola: "AO",
    antiguaandbarbuda: "AG",
    argentina: "AR",
    armenia: "AM",
    australia: "AU",
    austria: "AT",
    azerbaijan: "AZ",
    bahamas: "BS",
    bahrain: "BH",
    bangladesh: "BD",
    barbados: "BB",
    belarus: "BY",
    belgium: "BE",
    belize: "BZ",
    benin: "BJ",
    bhutan: "BT",
    bolivia: "BO",
    bosniaandherzegovina: "BA",
    botswana: "BW",
    brazil: "BR",
    brunei: "BN",
    bulgaria: "BG",
    burkinafaso: "BF",
    burundi: "BI",
    caboverde: "CV",
    cambodia: "KH",
    cameroon: "CM",
    canada: "CA",
    centralafricanrepublic: "CF",
    chad: "TD",
    chile: "CL",
    china: "CN",
    colombia: "CO",
    comoros: "KM",
    congo: "CG",
    congodemocraticrepublic: "CD",
    costarica: "CR",
    croatia: "HR",
    cuba: "CU",
    cyprus: "CY",
    czechrepublic: "CZ",
    czechia: "CZ",
    denmark: "DK",
    djibouti: "DJ",
    dominica: "DM",
    dominicanrepublic: "DO",
    ecuador: "EC",
    egypt: "EG",
    elsalvador: "SV",
    equatorialguinea: "GQ",
    eritrea: "ER",
    estonia: "EE",
    eswatini: "SZ",
    ethiopia: "ET",
    fiji: "FJ",
    finland: "FI",
    gabon: "GA",
    gambia: "GM",
    georgia: "GE",
    germany: "DE",
    ghana: "GH",
    greece: "GR",
    grenada: "GD",
    guatemala: "GT",
    guinea: "GN",
    guineabissau: "GW",
    guyana: "GY",
    haiti: "HT",
    honduras: "HN",
    hungary: "HU",
    iceland: "IS",
    india: "IN",
    indonesia: "ID",
    iran: "IR",
    iraq: "IQ",
    ireland: "IE",
    israel: "IL",
    italy: "IT",
    jamaica: "JM",
    japan: "JP",
    jordan: "JO",
    kazakhstan: "KZ",
    kenya: "KE",
    kiribati: "KI",
    koreademocraticpeoplesrepublic: "KP",
    northkorea: "KP",
    korearepublicof: "KR",
    southkorea: "KR",
    kuwait: "KW",
    kyrgyzstan: "KG",
    laos: "LA",
    latvia: "LV",
    lebanon: "LB",
    lesotho: "LS",
    liberia: "LR",
    libya: "LY",
    liechtenstein: "LI",
    lithuania: "LT",
    luxembourg: "LU",
    madagascar: "MG",
    malawi: "MW",
    malaysia: "MY",
    maldives: "MV",
    mali: "ML",
    malta: "MT",
    marshallislands: "MH",
    mauritania: "MR",
    mauritius: "MU",
    mexico: "MX",
    micronesia: "FM",
    moldova: "MD",
    monaco: "MC",
    mongolia: "MN",
    montenegro: "ME",
    morocco: "MA",
    mozambique: "MZ",
    myanmar: "MM",
    namibia: "NA",
    nauru: "NR",
    nepal: "NP",
    netherlands: "NL",
    newzealand: "NZ",
    nicaragua: "NI",
    niger: "NE",
    nigeria: "NG",
    northmacedonia: "MK",
    norway: "NO",
    oman: "OM",
    pakistan: "PK",
    palau: "PW",
    panama: "PA",
    papuanewguinea: "PG",
    paraguay: "PY",
    peru: "PE",
    philippines: "PH",
    poland: "PL",
    qatar: "QA",
    romania: "RO",
    russia: "RU",
    russianfederation: "RU",
    rwanda: "RW",
    saintkittsandnevis: "KN",
    saintlucia: "LC",
    saintvincentandthegrenadines: "VC",
    samoa: "WS",
    sanmarino: "SM",
    saotomeandprincipe: "ST",
    saudiaarabia: "SA",
    saudiarabia: "SA",
    senegal: "SN",
    serbia: "RS",
    seychelles: "SC",
    sierraleone: "SL",
    singapore: "SG",
    slovakia: "SK",
    slovenia: "SI",
    solomonislands: "SB",
    somalia: "SO",
    southafrica: "ZA",
    southsudan: "SS",
    spain: "ES",
    srilanka: "LK",
    sudan: "SD",
    suriname: "SR",
    sweden: "SE",
    switzerland: "CH",
    syria: "SY",
    taiwan: "TW",
    tajikistan: "TJ",
    tanzania: "TZ",
    thailand: "TH",
    timorleste: "TL",
    togo: "TG",
    tonga: "TO",
    trinidadandtobago: "TT",
    tunisia: "TN",
    turkey: "TR",
    türkiye: "TR",
    turkmenistan: "TM",
    tuvalu: "TV",
    uganda: "UG",
    ukraine: "UA",
    unitedarabemirates: "AE",
    unitedkingdom: "GB",
    uruguay: "UY",
    uzbekistan: "UZ",
    vanuatu: "VU",
    venezuela: "VE",
    vietnam: "VN",
    yemen: "YE",
    zambia: "ZM",
    zimbabwe: "ZW",
  };

  const iso = nameToCode[key];
  if (!iso) {
    // fallback : on tente avec les 2 premières lettres du mot
    const guess = upper.slice(0, 2);
    if (/^[A-Z]{2}$/.test(guess)) {
      return isoCodeToFlag(guess);
    }
    return null;
  }

  return isoCodeToFlag(iso);
}

function isoCodeToFlag(code: string): string | null {
  if (!/^[A-Z]{2}$/.test(code)) return null;
  const first = code.codePointAt(0)! - 65 + 0x1f1e6;
  const second = code.codePointAt(1)! - 65 + 0x1f1e6;
  return String.fromCodePoint(first, second);
}
