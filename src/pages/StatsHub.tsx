import {isAxeRecord} from "../engine/axe/axeEngine";
import { isTenpinRecord } from "../engine/bowling/bowlingHistory";
import { X01ProfileAchievementPanel } from "../components/X01AchievementCards";
import {BridgeCombinedStats} from "../components/matchConnect/BridgeCombinedStats";
import {BridgeHistoryViews} from "../components/matchConnect/BridgeHistoryViews";
import ScoreRaceStatsPanel from "../components/ScoreRaceStatsPanel";
import SpiderHistoryPanel from '../components/SpiderHistoryPanel';
import TrainingX01Overview from "../components/stats/TrainingX01Overview";
import TrainingRankingsHub from "../components/stats/TrainingRankingsHub";
import { BottomNavIcon } from "../components/BottomNav";
import { TrainingProgressForProfile } from "../training/ui/TrainingProgressOverview";
import TrainingEquipmentReports from "../components/stats/TrainingEquipmentReports";
import tickerTrainingStatsFr from "../assets/tickers/ticker_menu_training_fr.png";
import { MssSectionTabs } from "../components/mss/MssSectionTabs";
// ============================================
// src/pages/StatsHub.tsx — Stats + Historique + Training (v2 complet)
// ============================================
import { isQuickPartyRecord } from "../lib/quickParty";
import { dartsFamilyStatsMode, shouldHydrateFamilyHistoryForStats } from "../lib/stats/dartsFamilyStatsSource";
import * as React from "react";
import PerfectSegmentsLink from "../components/PerfectSegmentsLink";
const STATS_HUB_DEBUG = false;
import { useSport } from "../contexts/SportContext";
import { History } from "../lib/history";
import { loadStore, getCachedLocalProfilesForSafety } from "../lib/storage";
import { loadBots } from "../lib/bots";
import { getAvatarCacheFast } from "../lib/avatarCache";
import { pushNasAccountSnapshot, pullNasAccountSnapshot, computeNasSyncSummary, getNasSyncState } from "../lib/manualNasSync";
import StatsPlayerDashboard, {
  type PlayerDashboardStats,
  GoldPill,
  ProfilePill,
} from "../components/StatsPlayerDashboard";
import { useQuickStats } from "../hooks/useQuickStats";
import { loadStatsIndex, scheduleStatsIndexRefresh } from "../lib/stats/rebuildStatsFromHistory";
import StatsCricketDashboard from "../components/StatsCricketDashboard";
import AttrapeMoiStatsTabFull from "../components/stats/AttrapeMoiStatsTabFull";
import CradosStatsTabFull from "../components/stats/CradosStatsTabFull";
import PartyModesStatsTabFull from "../components/stats/PartyModesStatsTabFull";
import HistoryPage from "./HistoryPage";
import MolkkyStatsHistoryPage from "./molkky/MolkkyStatsHistoryPage";

import SparklinePro from "../components/SparklinePro";
import ProfileAvatar from "../components/ProfileAvatar";
import ProfileStarRing from "../components/ProfileStarRing";
import { computeCanonicalX01501DOLevel, persistCanonicalX01501DOLevel } from "../lib/x01ProfileStarring";
import { computeCanonicalX01ProfileStats } from "../lib/x01CanonicalProjection";
import { ensureCanonicalX01IndexV2 } from "../lib/x01CanonicalIndexStoreV2";
import statsCenterTicker from "../assets/tickers/ticker_statistics_center_universal.webp";
import tickerHistoriqueFr from "../assets/tickers/ticker_historique.png";
import tickerHistoryEn from "../assets/tickers/ticker_history.png";
import BackDot from "../components/BackDot";
import InfoDot from "../components/InfoDot";
import PageHeader from "../components/PageHeader";
import { useLang } from "../contexts/LangContext";
import { PageAdBanner } from "../monetization/AdSlot";
import type { Dart as UIDart } from "../lib/types";
import {
  getCricketProfileStats,
  getX01MultiLegsSetsForProfile,
  getCachedCricketProfileStatsSync,
  getCachedX01MultiLegsSetsSync,
  getBatardProfileStats,
  clearStatsIndexCache,
  type X01MultiLegsSets,
  type BatardProfileStats,
} from "../lib/statsBridge";
import type { CricketProfileStats } from "../lib/cricketStats";
import { buildChallengeStatsProgression } from "../lib/challengeStatsProgression";
import { ChallengeTrainingCard } from "../components/challenge/ChallengeArchiveUI";

// ---- Utils ----
const STATSHUB_HISTORY_LIGHT_CAP = 5000;
const STATSHUB_HISTORY_HYDRATE_CAP = 900;
const STATSHUB_STORE_HISTORY_CAP = 200;

function isConstrainedStatsDevice(): boolean {
  try {
    const nav: any = typeof navigator !== "undefined" ? navigator : null;
    const cores = Number(nav?.hardwareConcurrency || 0);
    const memory = Number(nav?.deviceMemory || 0);
    const touch = Number(nav?.maxTouchPoints || 0) > 0;
    return touch || (cores > 0 && cores <= 4) || (memory > 0 && memory <= 4);
  } catch {
    return false;
  }
}

function yieldStatsFrame(delay = 0): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") { resolve(); return; }
    window.setTimeout(resolve, Math.max(0, delay));
  });
}

function takeRecent<T>(arr: T[], cap: number): T[] {
  if (!Array.isArray(arr)) return [];
  if (!Number.isFinite(cap) || cap <= 0) return arr.slice();
  return arr.length > cap ? arr.slice(-cap) : arr.slice();
}

// toArrLoc: normalise unknown "players/teams" shapes to array (prevents TDZ crash in hooks)
function toArrLoc<T,>(v: any): T[] {
  if (Array.isArray(v)) return v as T[];
  // Support object maps (id -> value)
  if (v && typeof v === "object") {
    try {
      return Object.entries(v).map(([key, raw]: [string, any]) => {
        if (raw && typeof raw === "object" && !Array.isArray(raw)) {
          const hasIdentity = raw.id != null || raw.playerId != null || raw.profileId != null;
          return (hasIdentity ? raw : { id: key, playerId: key, ...raw }) as T;
        }
        return raw as T;
      });
    } catch {
      return [];
    }
  }
  // Support JSON-encoded arrays (defensive for legacy/local storage)
  if (typeof v === "string") {
    try {
      const parsed = JSON.parse(v);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}


// ---- Sport adapters (minimal) ----
type DiceUnified = {
  sport?: string;
  mode?: string;
  players?: Array<{ id: string; name: string; win?: boolean; score?: number }>;
  global?: { diceCount?: number; targetScore?: number };
};

function buildDiceDashboardForPlayer(playerId: string, playerName: string, rows: any[]): PlayerDashboardStats {
  const mine = (rows || []).filter((r: any) =>
    toArrLoc<any>(r?.payload?.stats?.players).some((p: any) => p?.id === playerId)
  );

  const sessions = mine.length || 0;
  const wins = mine.filter((r: any) => toArrLoc<any>(r?.payload?.stats?.players).some((p: any) => p?.id === playerId && p?.win)).length;
  const winRatePct = sessions ? Math.round((wins / sessions) * 100) : 0;

  const scores = mine.map((r: any) => {
    const p = toArrLoc<any>(r?.payload?.stats?.players).find((x: any) => x?.id === playerId);
    return Number(p?.score ?? 0) || 0;
  });

  const bestVisit = scores.length ? Math.max(...scores) : 0;
  const avgScore = scores.length ? scores.reduce((a: number, b: number) => a + b, 0) / scores.length : 0;

  // On mappe "avg3Overall" vers une moyenne lisible (score moyen), on conserve le champ pour l'UI identique.
  const avg3Overall = Number.isFinite(avgScore) ? Math.round(avgScore * 10) / 10 : 0;

  const evolution = mine
    .slice(0, 30)
    .reverse()
    .map((r: any) => {
      const date = new Date(r?.createdAt || r?.updatedAt || Date.now());
      return { date: date.toISOString().slice(0, 10), avg3: avg3Overall };
    });

  // Distribution: on utilise avgScore pour ranger dans des buckets "darts-like" sans crasher l'UI.
  const dist: any = { "50+": 0, "80+": 0, "100+": 0, "120+": 0, "140+": 0 };
  mine.forEach((r: any) => {
    const p = toArrLoc<any>(r?.payload?.stats?.players).find((x: any) => x?.id === playerId);
    const sc = Number(p?.score ?? 0) || 0;
    if (sc >= 50) dist["50+"]++;
    if (sc >= 80) dist["80+"]++;
    if (sc >= 100) dist["100+"]++;
    if (sc >= 120) dist["120+"]++;
    if (sc >= 140) dist["140+"]++;
  });

  return {
    playerId,
    playerName,
    avg3Overall,
    bestVisit,
    winRatePct,
    evolution,
    distribution: dist,
    sessionsByMode: { "Dice Duel": sessions },
  };
}


function isMolkkyRecord(r: any) {
  const sport = lc(r?.sport ?? r?.payload?.stats?.sport ?? r?.payload?.sport ?? r?.kind ?? r?.summary?.sport);
  const mode = lc(r?.payload?.stats?.mode ?? r?.payload?.mode ?? r?.summary?.mode);
  return sport === "molkky" || mode === "molkky";
}

function molkkyPlayerInRecord(r: any, playerId: string, playerName: string) {
  const pid = String(playerId || "").trim();
  const pname = lc(playerName).trim();
  const pools = [
    ...(Array.isArray(r?.players) ? r.players : []),
    ...(Array.isArray(r?.payload?.stats?.players) ? r.payload.stats.players : []),
    ...(Array.isArray(r?.summary?.players) ? r.summary.players : []),
  ];
  return pools.some((p: any) => {
    const id = String(p?.id ?? p?.playerId ?? p?.profileId ?? "").trim();
    const name = lc(p?.name ?? p?.playerName ?? p?.label).trim();
    return (pid && id === pid) || (pname && name === pname);
  });
}

function molkkyPlayerScore(r: any, playerId: string, playerName: string) {
  const pid = String(playerId || "").trim();
  const pname = lc(playerName).trim();
  const pools = [
    ...(Array.isArray(r?.payload?.stats?.players) ? r.payload.stats.players : []),
    ...(Array.isArray(r?.players) ? r.players : []),
    ...(Array.isArray(r?.summary?.players) ? r.summary.players : []),
  ];
  const hit = pools.find((p: any) => {
    const id = String(p?.id ?? p?.playerId ?? p?.profileId ?? "").trim();
    const name = lc(p?.name ?? p?.playerName ?? p?.label).trim();
    return (pid && id === pid) || (pname && name === pname);
  });
  return Number(hit?.score ?? hit?.points ?? hit?.total ?? 0) || 0;
}

function buildMolkkyDashboardForPlayer(playerId: string, playerName: string, rows: any[]): PlayerDashboardStats {
  const molkkyRows = (rows || []).filter((r: any) => isMolkkyRecord(r));
  const mine = molkkyRows.filter((r: any) => molkkyPlayerInRecord(r, playerId, playerName));
  const agg = aggregateMolkkyPlayers(mine as any).find(
    (x: any) => lc(x?.name).trim() === lc(playerName).trim()
  );

  const sessions = mine.length || 0;
  const wins = Number(agg?.wins ?? 0) || 0;
  const winRatePct = sessions ? Math.round((wins / sessions) * 100) : 0;
  const avgPts = Number(agg?.avgPtsPerThrow ?? 0) || 0;
  const bestTurns = Number(agg?.bestTurns ?? 0) || 0;
  const avgTurns = Number(agg?.avgTurns ?? 0) || 0;
  const scores = mine.map((r: any) => molkkyPlayerScore(r, playerId, playerName)).filter((n: number) => Number.isFinite(n));
  const bestScore = scores.length ? Math.max(...scores) : 0;

  const evolution = mine
    .slice()
    .sort((a: any, b: any) => Number(a?.createdAt ?? a?.updatedAt ?? 0) - Number(b?.createdAt ?? b?.updatedAt ?? 0))
    .slice(-30)
    .map((r: any) => ({
      date: new Date(Number(r?.createdAt ?? r?.updatedAt ?? Date.now()) || Date.now()).toISOString().slice(0, 10),
      avg3: Number(molkkyPlayerScore(r, playerId, playerName) || avgPts || 0),
    }));

  const dist: any = { "50+": 0, "80+": 0, "100+": 0, "120+": 0, "140+": 0 };
  mine.forEach((r: any) => {
    const turns = Number(r?.summary?.turns ?? r?.summary?.rounds ?? 0) || 0;
    if (turns > 0 && turns <= 36) dist["50+"]++;
    if (turns > 0 && turns <= 24) dist["80+"]++;
    if (turns > 0 && turns <= 18) dist["100+"]++;
    if (turns > 0 && turns <= 15) dist["120+"]++;
    if (turns > 0 && turns <= 12) dist["140+"]++;
  });

  return {
    playerId,
    playerName,
    avg3Overall: Number.isFinite(avgPts) ? Math.round(avgPts * 10) / 10 : 0,
    bestVisit: bestTurns > 0 ? bestTurns : bestScore,
    bestCheckout: avgTurns > 0 ? Math.round(avgTurns * 10) / 10 : undefined,
    winRatePct,
    evolution,
    distribution: dist,
    sessionsByMode: { "Mölkky Classic": sessions },
  };
}
import StatsTrainingSummary from "../components/stats/StatsTrainingSummary";
import StatsTrainingModesLocal from "../components/stats/StatsTrainingModesLocal";
import { useCurrentProfile } from "../hooks/useCurrentProfile";
import { withoutCanonicalProfileProjection } from "../lib/canonicalAccountProfile";
import { useDevMode } from "../contexts/DevModeContext";
import { computeKillerAggForPlayer } from "../lib/statsKillerAgg";
import StatsClockDashboard from "../components/StatsClockDashboard";

// ✅ LAZY-LOAD des modules lourds (gros gain bundle + parse)

// ---- PATCH: React.lazy with retry (prod cache / chunk mismatch) ----
function lazyWithRetry<T extends React.ComponentType<any>>(loader: () => Promise<{ default: T }>) {
  return React.lazy(() =>
    loader().catch(async (err) => {
      // If a chunk failed to load (stale index.html / CDN cache), do a one-shot reload
      try {
        const msg = String((err as any)?.message || err || "");
        const isChunk =
          msg.includes("Failed to fetch dynamically imported module") ||
          msg.includes("Importing a module script failed") ||
          msg.includes("ChunkLoadError") ||
          msg.includes("dynamically imported module");
        if (isChunk) {
          const k = "dc_chunk_reload_once_v1";
          if (sessionStorage.getItem(k) !== "1") {
            sessionStorage.setItem(k, "1");
            const u = new URL(window.location.href);
            u.searchParams.set("cb", String(Date.now()));
            window.location.replace(u.toString());
          }
        }
      } catch {}
      throw err;
    })
  );
}
// ---- END PATCH ----


const TrainingRadar = React.lazy(() => import("../components/TrainingRadar"));
const StatsShanghaiDashboard = lazyWithRetry(() => import("../components/stats/StatsShanghaiDashboard"));
const StatsX01Compare = lazyWithRetry(() => import("./StatsX01Compare"));
const StatsDartSetsSection = lazyWithRetry(() => import("../components/StatsDartSetsSection"));
const X01MultiStatsTabFull = lazyWithRetry(() => import("../stats/X01MultiStatsTabFull"));
const Top10MorpionStatsTab = React.lazy(() => import("../stats/Top10MorpionStatsTab"));
const FiveLivesStatsTabFull = React.lazy(
  () => import("../stats/FiveLivesStatsTabFull")
);
const Gros6StatsTabFull = React.lazy(
  () => import("../stats/Gros6StatsTabFull")
);
const CapitalStatsTabFull = React.lazy(
  () => import("../components/stats/CapitalStatsTabFull")
);
const Bobs27StatsTabFull = React.lazy(
  () => import("../components/stats/Bobs27StatsTabFull")
);
const BowlingStatsTabFull = React.lazy(
  () => import("../components/stats/BowlingStatsTabFull")
);
const HalveItStatsTabFull = React.lazy(
  () => import("../components/stats/HalveItStatsTabFull")
);
const ShooterStatsTabFull = React.lazy(
  () => import("../components/stats/ShooterStatsTabFull")
);
const DartsRacerStatsTabFull = React.lazy(
  () => import("../components/stats/DartsRacerStatsTabFull")
);
const DartsPokerStatsTabFull = React.lazy(
  () => import("../components/stats/DartsPokerStatsTabFull")
);
const CargoStatsTabFull = React.lazy(
  () => import("../components/stats/CargoStatsTabFull")
);
const OceanControlStatsTabFull = React.lazy(
  () => import("../components/stats/OceanControlStatsTabFull")
);
const FootballStatsTabFull = React.lazy(
  () => import("../components/stats/FootballStatsTabFull")
);
const PrisonerStatsTabFull = React.lazy(
  () => import("../components/stats/PrisonerStatsTabFull")
);
const LoterieStatsTabFull = React.lazy(
  () => import("../components/stats/LoterieStatsTabFull")
);
const ScramStatsTabFull = React.lazy(
  () => import("../components/stats/ScramStatsTabFull")
);
const NewFourDartsStatsTabFull = React.lazy(
  () => import("../components/stats/NewFourDartsStatsTabFull")
);
const StatsLeaderboardsTab = React.lazy(
  () => import("../components/stats/StatsLeaderboardsTab")
);
const StatsKiller = React.lazy(() => import("./StatsKiller"));

// ✅ TERRITORIES (stats locales)
const StatsTerritoriesTab = React.lazy(() => import("./StatsTerritories"));
const StatsDartsFirefighterTab = React.lazy(() => import("./StatsDartsFirefighter"));

import {
  loadNormalizedHistory,
  normalizeMany,
  type NormalizedMatch,
} from "../lib/statsNormalized";
import { buildDashboardFromNormalized } from "../lib/statsUnifiedAgg";
import { loadLinkedProfileProjection, mergeLinkedProfiles } from "../lib/linkedProfileSync";
import { computeX01LevelSnapshot, computeX01MultiAgg } from "../lib/x01MultiAgg";
import { aggregatePlayers as aggregateMolkkyPlayers } from "../lib/molkkyStats";

// ============================================================
// 🧪 DEBUG RUNTIME (téléphone)
// Active un overlay dans StatsHub pour voir EXACTEMENT ce qui est chargé.
// Mets false une fois le diagnostic terminé.
// ============================================================



// ------------------------------------------------------------
// Helper: check if a pid exists in normalized matches players list.
// ------------------------------------------------------------
function historyHasPlayerId(nmEffective: any, pid: string) {
  const nm = Array.isArray(nmEffective) ? nmEffective : [];
  if (!pid) return false;
  return nm.some((m: any) => {
    const ps = Array.isArray(m?.players) ? m.players : [];
    return ps.some((p: any) => String(p?.playerId ?? p?.id ?? "") === String(pid));
  });
}

// Effet "shimmer" à l'intérieur des lettres du nom du joueur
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

  /* GRADIENT SANS OPACITÉS QUI DÉBORDENT */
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

/* animation du balayage gauche -> droite */
@keyframes dcStatsNameShimmer {
  0% {
    background-position: -80% 0%;
  }
  100% {
    background-position: 120% 0%;
  }
}
`;

// ============================================================
// ✅ FAST STATS CACHE (StatsHub)
// - Affiche instantanément un dashboard depuis un cache localStorage
// - Puis laisse ton calcul normal remplacer derrière
// - Tolérant: ne casse pas si cache absent/corrompu
// ============================================================

const STATS_RENDER_CACHE_KEY = "dc_stats_render_cache_v4";
const STATS_RENDER_CACHE_LEGACY_KEY = "dc_stats_render_cache_v4_legacy";
const STATS_RENDER_PROFILE_PREFIX = "dc_stats_render_profile_v4:";
const STATS_RENDER_CACHE_MAX_ENTRIES = 18;
const STATS_RENDER_CACHE_MAX_CHARS = 360_000;
const STATS_AVATAR_THUMB_MAX_CHARS = 48_000;
let __obsoleteStatsRenderCachesPurged = false;

function purgeObsoleteStatsRenderCachesOnce(): void {
  if (__obsoleteStatsRenderCachesPurged || typeof localStorage === "undefined") return;
  __obsoleteStatsRenderCachesPurged = true;
  try {
    localStorage.removeItem("dc_stats_render_cache_v1");
    localStorage.removeItem("dc_stats_render_cache_v2");
    const remove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = String(localStorage.key(i) || "");
      if (key.startsWith("dc_stats_render_profile_v3:")) remove.push(key);
    }
    for (const key of remove) localStorage.removeItem(key);
  } catch {}
}

const STATS_CACHE_KEYS = (profileId: string) => [
  `dc_stats_cache_v2:${profileId}`,
  `dc_stats_cache:${profileId}`,
  `dc-stats-cache:${profileId}`,
];

type StatsRenderIdentity = {
  id: string;
  name?: string;
  displayName?: string | null;
  nickname?: string | null;
  avatarThumbDataUrl?: string | null;
  avatarDataUrl?: string | null;
  avatarUrl?: string | null;
  avatar?: string | null;
  photoDataUrl?: string | null;
  photoUrl?: string | null;
  avatarUpdatedAt?: number | null;
  updatedAt: number;
};

function readStatsRenderCache(profileId: string): any | null {
  if (!profileId || typeof localStorage === "undefined") return null;
  purgeObsoleteStatsRenderCachesOnce();
  try {
    // Cache par profil : quelques ko seulement, donc lecture sûre pendant le
    // premier render même sur un téléphone modeste.
    const tinyRaw = localStorage.getItem(`${STATS_RENDER_PROFILE_PREFIX}${profileId}`);
    if (tinyRaw) {
      const tiny = JSON.parse(tinyRaw);
      if (tiny?.version === 4 && tiny?.source === "history-canonical" && tiny?.entry) return tiny.entry;
    }

    // Migration douce depuis le cache global historique.
    const raw = localStorage.getItem(STATS_RENDER_CACHE_KEY) || localStorage.getItem(STATS_RENDER_CACHE_LEGACY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || ![1, 2].includes(Number(parsed.version)) || typeof parsed.byProfile !== "object") return null;
    return parsed.byProfile?.[profileId] ?? null;
  } catch {
    return null;
  }
}

function safeStatsVisualString(value: any, maxChars = STATS_AVATAR_THUMB_MAX_CHARS): string | null {
  if (typeof value !== "string") return null;
  const src = value.trim();
  if (!src) return null;
  if (src.startsWith("data:image/")) return src.length <= maxChars ? src : null;
  if (/^(https?:|blob:|\/|\.\/|\.\.\/)/i.test(src) || /\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i.test(src)) return src;
  return null;
}

function buildStatsRenderIdentity(profileId: string, player: any, existing?: StatsRenderIdentity | null): StatsRenderIdentity {
  const avatarCache = getAvatarCacheFast(profileId);
  const tinyThumb = safeStatsVisualString(player?.__statsAvatarThumb, STATS_AVATAR_THUMB_MAX_CHARS);
  const directAvatar = safeStatsVisualString(player?.avatarDataUrl, 120_000);
  const cachedThumb = safeStatsVisualString(
    avatarCache?.avatarThumbDataUrl || avatarCache?.avatarDataUrl || avatarCache?.avatarCastDataUrl,
    STATS_AVATAR_THUMB_MAX_CHARS
  );
  const avatarUrl = safeStatsVisualString(player?.avatarUrl || player?.avatar_url || avatarCache?.avatarUrl, 240_000);
  const legacyAvatar = safeStatsVisualString(player?.avatar, 120_000);
  const photoDataUrl = safeStatsVisualString(player?.photoDataUrl, STATS_AVATAR_THUMB_MAX_CHARS);
  const photoUrl = safeStatsVisualString(player?.photoUrl, 240_000);
  return {
    id: String(player?.id || profileId),
    name: String(player?.name || existing?.name || ""),
    displayName: player?.displayName ?? existing?.displayName ?? null,
    nickname: player?.nickname ?? existing?.nickname ?? null,
    // Une vraie miniature locale gagne : elle permet un premier paint sans NAS/R2.
    avatarThumbDataUrl: tinyThumb || cachedThumb || directAvatar || photoDataUrl || existing?.avatarThumbDataUrl || null,
    avatarDataUrl: directAvatar || existing?.avatarDataUrl || null,
    avatarUrl: avatarUrl || existing?.avatarUrl || null,
    avatar: legacyAvatar || existing?.avatar || null,
    photoDataUrl: photoDataUrl || existing?.photoDataUrl || null,
    photoUrl: photoUrl || existing?.photoUrl || null,
    avatarUpdatedAt: Number(player?.avatarUpdatedAt || avatarCache?.avatarUpdatedAt || existing?.avatarUpdatedAt || 0) || null,
    updatedAt: Date.now(),
  };
}

const __statsAvatarThumbJobs = new Map<string, Promise<void>>();
const __statsAvatarThumbDone = new Set<string>();

function createTinyStatsAvatar(src: string): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      if (typeof document === "undefined" || !src.startsWith("data:image/")) {
        resolve(null);
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const maxEdge = 96;
          const ratio = Math.min(1, maxEdge / Math.max(1, img.naturalWidth || img.width), maxEdge / Math.max(1, img.naturalHeight || img.height));
          const w = Math.max(1, Math.round((img.naturalWidth || img.width) * ratio));
          const h = Math.max(1, Math.round((img.naturalHeight || img.height) * ratio));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (!ctx) { resolve(null); return; }
          ctx.drawImage(img, 0, 0, w, h);
          let out = "";
          try { out = canvas.toDataURL("image/webp", 0.72); } catch {}
          if (!out || !out.startsWith("data:image/") || out.length > STATS_AVATAR_THUMB_MAX_CHARS) {
            try { out = canvas.toDataURL("image/jpeg", 0.68); } catch {}
          }
          resolve(out && out.length <= STATS_AVATAR_THUMB_MAX_CHARS ? out : null);
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    } catch {
      resolve(null);
    }
  });
}

function queueTinyStatsAvatar(profileId: string, player: any): void {
  try {
    if (!profileId || !player) return;
    const avatarCache = getAvatarCacheFast(profileId);
    const src = String(
      avatarCache?.avatarThumbDataUrl ||
      avatarCache?.avatarDataUrl ||
      player?.avatarDataUrl ||
      player?.photoDataUrl ||
      ""
    ).trim();
    if (!src.startsWith("data:image/")) return;

    const signature = `${profileId}:${Number(player?.avatarUpdatedAt || avatarCache?.avatarUpdatedAt || 0)}:${src.length}:${src.slice(-24)}`;
    if (__statsAvatarThumbDone.has(signature) || __statsAvatarThumbJobs.has(signature)) return;

    const job = createTinyStatsAvatar(src).then((tiny) => {
      if (!tiny) return;
      writeStatsRenderCache(profileId, null, { ...player, __statsAvatarThumb: tiny });
      __statsAvatarThumbDone.add(signature);
    }).finally(() => {
      __statsAvatarThumbJobs.delete(signature);
    });
    __statsAvatarThumbJobs.set(signature, job);
  } catch {}
}

function compactStatsRenderCache(byProfile: Record<string, any>): Record<string, any> {
  const entries = Object.entries(byProfile)
    .sort((a: any, b: any) => Number(b?.[1]?.updatedAt || b?.[1]?.identity?.updatedAt || 0) - Number(a?.[1]?.updatedAt || a?.[1]?.identity?.updatedAt || 0))
    .slice(0, STATS_RENDER_CACHE_MAX_ENTRIES);
  const out: Record<string, any> = Object.fromEntries(entries);

  // Sécurité quota localStorage : on retire d'abord les miniatures les plus anciennes,
  // jamais les KPI. Les URLs/références restent disponibles.
  let serialized = JSON.stringify({ version: 2, updatedAt: Date.now(), byProfile: out });
  if (serialized.length > STATS_RENDER_CACHE_MAX_CHARS) {
    for (let i = entries.length - 1; i >= 0 && serialized.length > STATS_RENDER_CACHE_MAX_CHARS; i -= 1) {
      const key = entries[i][0];
      if (out[key]?.identity?.avatarThumbDataUrl?.startsWith?.("data:image/")) {
        out[key] = { ...out[key], identity: { ...out[key].identity, avatarThumbDataUrl: null, photoDataUrl: null } };
        serialized = JSON.stringify({ version: 2, updatedAt: Date.now(), byProfile: out });
      }
    }
  }
  return out;
}

function commitStatsRenderCache(profileId: string, dashboard?: any | null, player?: any | null): void {
  if (!profileId || typeof localStorage === "undefined") return;
  try {
    const raw = localStorage.getItem(STATS_RENDER_CACHE_KEY);
    let parsed: any = null;
    try { parsed = raw ? JSON.parse(raw) : null; } catch {}
    const byProfile = parsed?.version === 2 && parsed?.byProfile && typeof parsed.byProfile === "object"
      ? { ...parsed.byProfile }
      : {};
    const prev = byProfile[profileId] || {};

    const nextDashboard = dashboard && typeof dashboard === "object" ? {
      playerId: String(dashboard?.playerId || profileId),
      playerName: String(dashboard?.playerName || player?.name || prev?.dashboard?.playerName || ""),
      avg3Overall: Number(dashboard?.avg3Overall || 0) || 0,
      bestVisit: Number(dashboard?.bestVisit || 0) || 0,
      winRatePct: Number(dashboard?.winRatePct || 0) || 0,
      bestCheckout: Number(dashboard?.bestCheckout || 0) || 0,
      evolution: Array.isArray(dashboard?.evolution) ? dashboard.evolution.slice(-30) : [],
      distribution: dashboard?.distribution && typeof dashboard.distribution === "object" ? dashboard.distribution : {},
      sessionsByMode: dashboard?.sessionsByMode && typeof dashboard.sessionsByMode === "object" ? dashboard.sessionsByMode : {},
      updatedAt: Date.now(),
    } : prev?.dashboard || null;

    const nextIdentity = player
      ? buildStatsRenderIdentity(profileId, player, prev?.identity || null)
      : (prev?.identity || null);

    byProfile[profileId] = {
      dashboard: nextDashboard,
      identity: nextIdentity,
      updatedAt: Date.now(),
    };

    const compacted = compactStatsRenderCache(byProfile);
    const entry = compacted[profileId] || byProfile[profileId];
    try {
      localStorage.setItem(`${STATS_RENDER_PROFILE_PREFIX}${profileId}`, JSON.stringify({
        version: 4,
        source: "history-canonical",
        profileId,
        updatedAt: Date.now(),
        entry,
      }));
    } catch {}
    localStorage.setItem(STATS_RENDER_CACHE_KEY, JSON.stringify({ version: 2, updatedAt: Date.now(), byProfile: compacted }));
  } catch {
    // Le cache visuel/stats ne doit jamais casser la page.
  }
}

const __statsRenderPending = new Map<string, { dashboard?: any | null; player?: any | null }>();
let __statsRenderIdleId: any = null;
let __statsRenderTimer: number | null = null;

function flushStatsRenderCacheWrites(): void {
  __statsRenderIdleId = null;
  if (__statsRenderTimer != null) {
    clearTimeout(__statsRenderTimer);
    __statsRenderTimer = null;
  }
  const pending = Array.from(__statsRenderPending.entries());
  __statsRenderPending.clear();
  for (const [profileId, value] of pending) {
    commitStatsRenderCache(profileId, value.dashboard, value.player);
  }
}

function writeStatsRenderCache(profileId: string, dashboard?: any | null, player?: any | null): void {
  const pid = String(profileId || "").trim();
  if (!pid || typeof localStorage === "undefined") return;
  const prev = __statsRenderPending.get(pid) || {};
  __statsRenderPending.set(pid, {
    dashboard: dashboard && typeof dashboard === "object" ? dashboard : prev.dashboard,
    player: player && typeof player === "object" ? player : prev.player,
  });
  if (__statsRenderIdleId != null || __statsRenderTimer != null) return;

  try {
    const ric: any = (globalThis as any)?.requestIdleCallback;
    if (typeof ric === "function") {
      // Aucun timeout : Chrome Android ne peut pas forcer stringify/canvas
      // pendant un swipe ou le montage de la page.
      __statsRenderIdleId = ric(flushStatsRenderCacheWrites);
      return;
    }
  } catch {}
  __statsRenderTimer = window.setTimeout(
    flushStatsRenderCacheWrites,
    isConstrainedStatsDevice() ? 1800 : 350
  );
}

function safeJsonParseStatsHub<T = any>(raw: any): T | null {
  try {
    if (!raw) return null;
    if (typeof raw === "object") return raw as T;
    if (typeof raw === "string") return JSON.parse(raw) as T;
    return null;
  } catch {
    return null;
  }
}

// 🔒 Garde-fou : évite d’utiliser un cache vide / incomplet
function looksLikeDashboard(x: any): boolean {
  if (!x || typeof x !== "object") return false;

  return Boolean(
    x.playerId ||
    Number.isFinite(Number(x.avg3Overall)) ||
    x.distribution
  );
}

function readStatsCache(profileId: string): any | null {
  if (!profileId) return null;
  try {
    // Seuls les snapshots produits par le calcul canonique Historique sont admis.
    // Les anciens caches quick/index ont pu contenir des agrégats partiels et ne
    // doivent plus remplacer les statistiques réelles du Dashboard.
    const renderReady = readStatsRenderCache(profileId);
    if (renderReady?.dashboard) {
      return {
        dashboard: renderReady.dashboard,
        identity: renderReady.identity,
        updatedAt: renderReady?.updatedAt,
      };
    }
  } catch {}
  return null;
}

/**
 * Hook: renvoie un "dashboard" instantané depuis cache, puis laisse le calcul normal faire le reste.
 * Convention attendue du cache:
 * - soit { dashboard: <PlayerDashboardStats> }
 * - soit directement <PlayerDashboardStats>
 */

function useFastDashboardCache(profileId: string | null) {
  // Lecture PENDANT le premier render : KPI + identité visuelle sont disponibles
  // avant le premier paint, sans attendre IndexedDB/useEffect.
  const hit = React.useMemo(() => {
    const pid = String(profileId || "");
    return pid ? readStatsCache(pid) : null;
  }, [profileId]);

  const dash = hit?.dashboard ?? hit;
  return {
    cachedDashboard: looksLikeDashboard(dash) ? dash : null,
    cachedIdentity: hit?.identity ?? readStatsRenderCache(String(profileId || ""))?.identity ?? null,
    cacheLoaded: true,
  };
}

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

// ================== Modes principaux du centre de stats ==================
type StatsMainMode =
  | "dashboard"
  | "x01_multi"
  | "x01_compare"   // 👈 NOUVEAU
  | "cricket"
  | "battle_royale"
  | "history"
  | "leaderboards";

const STATS_MAIN_MODES: { id: StatsMainMode; label: string }[] = [
  { id: "dashboard", label: "Dashboard (vue globale)" },
  { id: "x01_multi", label: "X01 Multi" },
  { id: "cricket", label: "Cricket" },
  { id: "battle_royale", label: "Battle Royale" },
  { id: "history", label: "Historique" },
];

/* ---------- Thème ---------- */
const T = {
  gold: "#F6C256",
  text: "#FFFFFF",
  text70: "rgba(255,255,255,.70)",
  text30: "rgba(255,255,255,.30)",

  edge: "rgba(255,255,255,.10)",
  card: "linear-gradient(180deg,rgba(17,18,20,.94),rgba(13,14,17,.92))",

  // 🔥 Ajout des clés manquantes utilisées partout dans StatsHub
  accent: "#F6C256",
  accent20: "rgba(246,194,86,.20)",
  accent30: "rgba(246,194,86,.30)",
  accent40: "rgba(246,194,86,.40)",
  accent50: "rgba(246,194,86,.50)",
  accentGlow: "rgba(246,194,86,.60)",
};

const goldNeon = {
  fontSize: 14,
  fontWeight: 900,
  textTransform: "uppercase",
  color: "#F6C256",
  textShadow: "0 0 8px rgba(246,194,86,.9), 0 0 16px rgba(246,194,86,.45)",
  letterSpacing: 0.8,
};

/* ---------- Types ---------- */
type PlayerLite = {
  id: string;
  name?: string;
  displayName?: string | null;
  nickname?: string | null;
  avatarDataUrl?: string | null;
  avatarUrl?: string | null;
  avatar?: string | null;
  dartSetId?: string | null;
  isBot?: boolean;
};

type SavedMatch = {
  id: string;
  kind?: "x01" | "cricket" | string;
  status?: "in_progress" | "finished";
  players?: PlayerLite[];
  winnerId?: string | null;
  createdAt?: number;
  updatedAt?: number;
  summary?: any;
  payload?: any;

  // Champs libres tolérés (comme dans lib/history.ts)
  mode?: string;
  variant?: string;
  game?: string;
  [k: string]: any;
};

// Onglet principal demandé par le menu Stats
type StatsHubMainTab = "history" | "stats" | "training";

// ---------- Props ----------
type StatsMode = "active" | "locals";

type Props = {
  go?: (tab: string, params?: any) => void;
  tab?: StatsHubMainTab;

  memHistory?: SavedMatch[];

  // Navigation depuis History / X01PlayV3
  initialPlayerId?: string | null;
  initialStatsSubTab?:
    | "dashboard"
    | "dartsets"
    | "x01_multi"
    | "x01_compare"
    | "cricket"
    | "shanghai"
    | "killer"
    | "challenge"
    | "territories"
    | "darts_firefighter"
    | "spider"
    | "gros_6"
    | "darts_poker"
    | "castle"
    | "gotcha"
    | "hare_hounds"
    | "pendu"
    | "menteur"
    | "crados"
    | "fifty_one_by_five"
    | "looper"
    | "call_three"
    | "steeplechase"
    | "cargo"
    | "ocean_control"
    | "football"
    | "loterie"
    | "bowling"
    | "halve_it"
    | "split_score"
    | "darts_racer"
    | "leaderboards"
    | "history";

  // Nouveau : mode d’ouverture
  mode?: StatsMode; // "active" = joueur actif / "locals" = profils locaux
  playerId?: string | null; // compat : StatsShell envoie playerId pour le joueur actif
  sportOverride?: string | null;
};

/* ---------- Helpers génériques ---------- */
const toArr = <T,>(v: any): T[] => (Array.isArray(v) ? v : []);
const toObj = <T,>(v: any): T => (v && typeof v === "object" ? v : ({} as T));
const N = (x: any, d = 0) => (Number.isFinite(Number(x)) ? Number(x) : d);
const lc = (v: any): string => {
  try { return String(v ?? "").toLocaleLowerCase(); } catch { return ""; }
};
const fmtDate = (ts?: number) =>
  new Date(N(ts, Date.now())).toLocaleString();

const normPlayerName = (v: any) =>
  lc(v)
    .trim()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ");

function pickPlayerName(p: any): string {
  return String(p?.name ?? p?.displayName ?? p?.nickname ?? p?.surname ?? p?.firstName ?? "").trim();
}

function pickPlayerAvatar(p: any): string | null {
  return (
    p?.avatarDataUrl ??
    p?.avatarThumbDataUrl ??
    p?.photoDataUrl ??
    p?.avatarUrl ??
    p?.photoUrl ??
    p?.avatar_url ??
    p?.photo_url ??
    p?.avatar ??
    p?.photo ??
    p?.profile?.avatarDataUrl ??
    p?.profile?.avatarThumbDataUrl ??
    p?.profile?.photoDataUrl ??
    p?.profile?.avatarUrl ??
    p?.profile?.photoUrl ??
    null
  );
}

function findProfileByIdOrName(id: any, name: any, profiles: PlayerLite[]): PlayerLite | null {
  const pid = String(id ?? "").trim();
  const n = normPlayerName(name);
  const list = Array.isArray(profiles) ? profiles : [];
  if (pid) {
    const byId = list.find((p: any) => {
      const ids = [p?.id, p?.playerId, p?.profileId, p?.userId, p?.uid]
        .filter((v) => v !== undefined && v !== null)
        .map((v) => String(v).trim());
      return ids.some((x) => x === pid || (x.length >= 16 && pid.length >= 16 && (x.startsWith(pid) || pid.startsWith(x))));
    });
    if (byId) return byId;
  }
  if (n) {
    const byName = list.find((p: any) => normPlayerName(pickPlayerName(p)) === n);
    if (byName) return byName;
  }
  return null;
}

/* ---------- Normalise les joueurs (support X01 V3) ---------- */
function normalizeRecordPlayers(
  rec: SavedMatch,
  storeProfiles: PlayerLite[]
): SavedMatch {
  // ⚠️ Ne pas muter/écraser rec.game (objet dans le nouveau schéma).
  // On normalise uniquement les players et on laisse la détection du mode à getGameMode().
  const players = Array.isArray((rec as any)?.players) ? (rec as any).players : [];
  const withAvatars = players.map((p: any) => {
    const local = findProfileByIdOrName(p?.profileId ?? p?.id, pickPlayerName(p), storeProfiles);
    const avatar = pickPlayerAvatar(p) ?? pickPlayerAvatar(local);
    const name = pickPlayerName(p) || pickPlayerName(local);
    return {
      ...p,
      name: name || p?.name,
      displayName: p?.displayName ?? (local as any)?.displayName ?? null,
      avatar,
      avatarDataUrl: p?.avatarDataUrl ?? avatar,
      avatarUrl: p?.avatarUrl ?? (local as any)?.avatarUrl ?? null,
    };
  });

  return {
    ...rec,
    players: withAvatars,
    payload: {
      ...(rec.payload ?? {}),
      players: withAvatars,
    },
  };
}


// ---------------------------------------------------------------------------
// Stats détaillées : réconciliation d'identité joueur
// ---------------------------------------------------------------------------
// Le Dashboard sait déjà rattacher les anciennes parties par ID *ou par nom*.
// Les anciens onglets détaillés, eux, lisent souvent des maps indexées par l'ancien
// playerId. On crée ici une vue dérivée NON PERSISTÉE de l'historique où les alias
// historiques du joueur sélectionné pointent aussi vers son ID canonique actuel.
// Ainsi tous les onglets lisent exactement les mêmes parties que le Dashboard sans
// réécrire History/IndexedDB ni toucher aux sauvegardes.
function statsDetailNormName(value: any): string {
  return String(value ?? "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function statsDetailNormId(value: any): string {
  return String(value ?? "").replace(/^online:/, "").trim();
}

function statsDetailSameId(a: any, b: any): boolean {
  const aa = statsDetailNormId(a);
  const bb = statsDetailNormId(b);
  if (!aa || !bb) return false;
  if (aa === bb) return true;
  return aa.length >= 12 && bb.length >= 12 && (aa.startsWith(bb) || bb.startsWith(aa));
}

const STATS_DETAIL_PLAYER_ID_KEYS = [
  "id", "playerId", "profileId", "selectedPlayerId", "pid", "uid", "userId",
] as const;

function collectStatsDetailAliases(root: any, targetId: string, targetName: string): Set<string> {
  const aliases = new Set<string>();
  if (targetId) aliases.add(statsDetailNormId(targetId));
  const seen = new WeakSet<object>();

  const walk = (value: any, depth: number) => {
    if (!value || typeof value !== "object" || depth > 10) return;
    if (seen.has(value)) return;
    seen.add(value);

    if (Array.isArray(value)) {
      for (const item of value) walk(item, depth + 1);
      return;
    }

    const rowName = statsDetailNormName(
      value?.name ?? value?.playerName ?? value?.displayName ?? value?.nickname ?? value?.profileName
    );
    const rowIds = STATS_DETAIL_PLAYER_ID_KEYS
      .map((key) => value?.[key])
      .filter((v) => v !== undefined && v !== null && String(v).trim());

    // Un ID déjà canonique permet aussi de récupérer les autres alias présents
    // sur la même ligne. Sinon le nom affiché sert de pont pour les vieux matchs.
    const belongsToTarget =
      rowIds.some((v) => statsDetailSameId(v, targetId)) ||
      (!!targetName && !!rowName && rowName === targetName);
    if (belongsToTarget) {
      for (const id of rowIds) aliases.add(statsDetailNormId(id));
    }

    for (const child of Object.values(value)) walk(child, depth + 1);
  };

  walk(root, 0);
  return aliases;
}

function canonicalizeStatsDetailRecord(rec: any, target: any): any {
  if (!rec || !target) return rec;
  const targetId = statsDetailNormId(target?.id ?? target?.profileId ?? target?.playerId);
  const targetName = statsDetailNormName(
    target?.name ?? target?.displayName ?? target?.nickname ?? target?.playerName
  );
  if (!targetId) return rec;

  const aliases = collectStatsDetailAliases(rec, targetId, targetName);
  const aliasList = Array.from(aliases).filter(Boolean);
  const hasHistoricalAlias = aliasList.some((id) => !statsDetailSameId(id, targetId));

  // Si le record porte déjà l'identité canonique et aucun ancien alias, on évite
  // tout clone inutile (important sur mobile).
  if (!hasHistoricalAlias) return rec;

  const isAlias = (value: any) => aliasList.some((id) => statsDetailSameId(value, id));
  const seen = new WeakMap<object, any>();
  const idLikeKey = (key: string) =>
    /^(playerId|profileId|selectedPlayerId|pid|uid|userId|winnerId|winnerPlayerId|winnerProfileId)$/i.test(key);

  const clone = (value: any, depth: number, parentKey = ""): any => {
    if (value === null || value === undefined || typeof value !== "object") {
      if (idLikeKey(parentKey) && isAlias(value)) return targetId;
      return value;
    }
    if (depth > 14) return value;
    if (seen.has(value)) return seen.get(value);

    if (Array.isArray(value)) {
      const out: any[] = [];
      seen.set(value, out);
      for (let i = 0; i < value.length; i += 1) out.push(clone(value[i], depth + 1, parentKey));
      return out;
    }

    const out: any = {};
    seen.set(value, out);
    const rowName = statsDetailNormName(
      value?.name ?? value?.playerName ?? value?.displayName ?? value?.nickname ?? value?.profileName
    );
    const rowIds = STATS_DETAIL_PLAYER_ID_KEYS
      .map((key) => value?.[key])
      .filter((v) => v !== undefined && v !== null && String(v).trim());
    const playerLike =
      (!!targetName && !!rowName && rowName === targetName) ||
      rowIds.some((v) => isAlias(v)) ||
      ["playerId", "profileId", "selectedPlayerId", "pid"].some((key) => key in value);

    for (const [key, child] of Object.entries(value)) {
      if ((idLikeKey(key) || (key === "id" && playerLike)) && isAlias(child)) out[key] = targetId;
      else out[key] = clone(child, depth + 1, key);
    }

    // Les stats détaillées sont souvent des objets { oldPlayerId: stats }.
    // On conserve la clé historique ET on expose la même ligne sous l'ID actuel.
    // Cela rend les composants legacy exact-ID compatibles sans modifier History.
    for (const [key, child] of Object.entries(value)) {
      if (!isAlias(key) || statsDetailSameId(key, targetId)) continue;
      if (out[targetId] === undefined) out[targetId] = clone(child, depth + 1, targetId);
    }

    return out;
  };

  return clone(rec, 0);
}

function canonicalizeStatsDetailRecords(records: any[], target: any): any[] {
  const source = Array.isArray(records) ? records : [];
  if (!target) return source;
  return source.map((rec) => canonicalizeStatsDetailRecord(rec, target));
}


/* ========== TRAINING X01 : SESSIONS LOCALSTORAGE ========== */

type TimeRange = "all" | "day" | "week" | "month" | "year";

// ✅ on garde NOTRE type local, plus d’import en double
export type TrainingX01Session = {
  id: string;
  date: number;
  profileId: string;
  darts: number;
  avg3D: number;
  avg1D: number;
  bestVisit: number;
  bestCheckout: number | null;
  best9Score?: number | null;
  hitsS: number;
  hitsD: number;
  hitsT: number;
  miss: number;
  bull: number;
  dBull: number;
  bust: number;
  coAttempts?: number;
  coSuccess?: number;

  // ancien format global
  bySegment?: Record<string, number>;

  // nouveaux formats détaillés S / D / T
  bySegmentS?: Record<string, number>;
  bySegmentD?: Record<string, number>;
  bySegmentT?: Record<string, number>;

  // détail fléchette par fléchette
  dartsDetail?: UIDart[];
};

const TRAINING_X01_STATS_KEY = "dc_training_x01_stats_v1";

const SEGMENTS: number[] = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17,
  3, 19, 7, 16, 8, 11, 14, 9, 12, 5, 25, // +25 ajouté
];

/* ---------- Charge sessions ---------- */
function loadTrainingSessions(): TrainingX01Session[] {
  if (typeof window === "undefined") return [];
  try {
    const sources = [
      "dc_training_x01_full_v1",
      TRAINING_X01_STATS_KEY,
    ];

    const normalize = (row: any, idx: number): TrainingX01Session => {
      const darts = Number(row?.darts) || 0;
      const avg3D = Number(row?.avg3D) || 0;

      const avg1DExplicit =
        row?.avg1D !== undefined && row?.avg1D !== null
          ? Number(row.avg1D) || 0
          : null;
      const avg1D =
        avg1DExplicit !== null ? avg1DExplicit : darts > 0 ? avg3D / 3 : 0;

      const bestCheckoutRaw =
        row?.bestCheckout !== undefined && row?.bestCheckout !== null
          ? row.bestCheckout
          : row?.checkout;
      const bestCheckout =
        bestCheckoutRaw === null || bestCheckoutRaw === undefined
          ? null
          : Number(bestCheckoutRaw) || 0;

      const bySegmentRaw =
        row?.bySegment && typeof row.bySegment === "object"
          ? (row.bySegment as Record<string, any>)
          : undefined;

      const bySegmentSRaw =
        row?.bySegmentS && typeof row.bySegmentS === "object"
          ? (row.bySegmentS as Record<string, any>)
          : undefined;

      const bySegmentDRaw =
        row?.bySegmentD && typeof row.bySegmentD === "object"
          ? (row.bySegmentD as Record<string, any>)
          : undefined;

      const bySegmentTRaw =
        row?.bySegmentT && typeof row.bySegmentT === "object"
          ? (row.bySegmentT as Record<string, any>)
          : undefined;

      let dartsDetail: UIDart[] | undefined = undefined;

      if (Array.isArray(row?.dartsDetail)) {
        dartsDetail = row.dartsDetail;
      } else if (bySegmentSRaw || bySegmentDRaw || bySegmentTRaw) {
        const tmp: UIDart[] = [];
        const keys = new Set<string>([
          ...Object.keys(bySegmentSRaw || {}),
          ...Object.keys(bySegmentDRaw || {}),
          ...Object.keys(bySegmentTRaw || {}),
        ]);

        const cap = (n: number) => Math.min(200, Math.max(0, Math.round(n)));

        for (const segStr of keys) {
          const seg = Number(segStr);
          if (!Number.isFinite(seg) || seg <= 0) continue;

          const sCount = cap(Number(bySegmentSRaw?.[segStr] || 0));
          const dCount = cap(Number(bySegmentDRaw?.[segStr] || 0));
          const tCount = cap(Number(bySegmentTRaw?.[segStr] || 0));

          for (let i = 0; i < sCount; i++) tmp.push({ v: seg, mult: 1 } as UIDart);
          for (let i = 0; i < dCount; i++) tmp.push({ v: seg, mult: 2 } as UIDart);
          for (let i = 0; i < tCount; i++) tmp.push({ v: seg, mult: 3 } as UIDart);
        }

        dartsDetail = tmp;
      } else if (bySegmentRaw) {
        const tmp: UIDart[] = [];
        const cap = (n: number) => Math.min(200, Math.max(0, Math.round(n)));

        for (const [segStr, entry] of Object.entries(bySegmentRaw)) {
          const seg = Number(segStr);
          if (!Number.isFinite(seg) || seg <= 0) continue;

          let sCount = 0, dCount = 0, tCount = 0;
          if (typeof entry === "number") {
            sCount = cap(entry);
          } else if (entry && typeof entry === "object") {
            sCount = cap(Number((entry as any).S || 0));
            dCount = cap(Number((entry as any).D || 0));
            tCount = cap(Number((entry as any).T || 0));
          }

          for (let i = 0; i < sCount; i++) tmp.push({ v: seg, mult: 1 } as UIDart);
          for (let i = 0; i < dCount; i++) tmp.push({ v: seg, mult: 2 } as UIDart);
          for (let i = 0; i < tCount; i++) tmp.push({ v: seg, mult: 3 } as UIDart);
        }

        dartsDetail = tmp;
      }

      return {
        id: row?.id ?? String(idx),
        date: Number(row?.date) || Date.now(),
        profileId: String(row?.profileId ?? "unknown"),
        darts,
        avg3D,
        avg1D,
        bestVisit: Number(row?.bestVisit) || 0,
        bestCheckout,
        best9Score: Number(row?.best9Score) || 0,
        hitsS: Number(row?.hitsS) || 0,
        hitsD: Number(row?.hitsD) || 0,
        hitsT: Number(row?.hitsT) || 0,
        miss: Number(row?.miss) || 0,
        bull: Number(row?.bull) || 0,
        dBull: Number(row?.dBull) || 0,
        bust: Number(row?.bust) || 0,
        coAttempts: Number(row?.coAttempts) || 0,
        coSuccess: Number(row?.coSuccess) || 0,
        bySegment: bySegmentRaw,
        bySegmentS: bySegmentSRaw,
        bySegmentD: bySegmentDRaw,
        bySegmentT: bySegmentTRaw,
        dartsDetail,
      } as TrainingX01Session;
    };

    const dedup = new Map<string, TrainingX01Session>();
    for (const key of sources) {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) continue;
      parsed.forEach((row: any, idx: number) => {
        const normalized = normalize(row, idx);
        const dedupKey = String(normalized.id || `${normalized.profileId}-${normalized.date}-${normalized.darts}`);
        if (!dedup.has(dedupKey)) dedup.set(dedupKey, normalized);
      });
    }

    return Array.from(dedup.values()).sort((a, b) => b.date - a.date);
  } catch (e) {
    console.warn("[StatsHub] loadTrainingSessions failed", e);
    return [];
  }
}

function filterByRange(sessions: TrainingX01Session[], range: TimeRange) {
  if (range === "all") return sessions;
  const now = Date.now();
  const ONE_DAY = 24 * 60 * 60 * 1000;
  const delta =
    range === "day"
      ? ONE_DAY
      : range === "week"
      ? 7 * ONE_DAY
      : range === "month"
      ? 30 * ONE_DAY
      : 365 * ONE_DAY;
  const minDate = now - delta;
  return sessions.filter((s) => s.date >= minDate);
}

function formatShortDate(ts: number) {
  try {
    return new Date(ts).toLocaleDateString(undefined, {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function safePercent(num: number, den: number) {
  // Fonction mathématique PURE : aucun hook React ne doit être appelé ici.
  // L'ancienne version appelait React.useMemo seulement lorsque den != 0 ;
  // le nombre de hooks variait donc selon les données et déclenchait React #310.
  if (!den) return 0;
  return (num / den) * 100;
}

/* ---------- Hooks Historique ---------- */
function useHistoryAPI(enabled = true, focusMode?: string | null): SavedMatch[] {
  const [rows, setRows] = React.useState<SavedMatch[]>([]);

  React.useEffect(() => {
    if (!enabled) {
      setRows([]);
      return;
    }
    // ✅ Guard SSR / build (window undefined)
    if (typeof window === "undefined") return;

    let mounted = true;
    let latestReadToken = 0;

    // Hydrate payloads for modes that need deep stats (X01, etc.).
    // History.list() is intentionally "light" (no payload) for most games; the dashboard
    // needs the full payload for X01 KPIs.
    const hydrateMissingPayloads = async (list: any[]): Promise<SavedMatch[]> => {
      const arr = toArr<SavedMatch>(list);

      // Keep fast: only hydrate records likely used by the dashboard.
      const NEED = new Set(["x01", "cricket", "killer", "challenge", "super_bull", "game_170", "happy_mille", "jdc", "golf", "shanghai", "training", "batard", "scram", "baseball", "attrape_moi", "president", "bobs_27", "bowling", "halve_it", "split_score", "shooter", "darts_racer", "darts_poker", "castle", "gotcha", "hare_hounds", "pendu", "menteur", "crados", "fifty_one_by_five", "looper", "call_three", "steeplechase", "cargo", "ocean_control", "football", "prisoner", "loterie", "warfare", "tour", "clock", "battle_royale", "territories", "darts_firefighter", "spider", "five_lives", "top_10", "tic_tac_toe", "gros_6", "capital", "molkky", "dicegame", "babyfoot", "pingpong", "petanque"]);
      const focusedMode = (() => {
        const key = String(focusMode || "").trim();
        if (key === "x01_multi" || key === "x01_compare") return "x01";
        if (key === "tour_de_l_horloge") return "clock";
        return key;
      })();
      const toHydrate: string[] = [];
      for (const r of arr) {
        const mode = classifyRecordMode(r);
        if (!NEED.has(mode)) continue;
        const forceFullForFocusedMode = (!!focusedMode && focusedMode !== "dashboard" && mode === focusedMode)
          || shouldHydrateFamilyHistoryForStats(r, focusedMode);

        const payload: any = (r as any)?.payload;
        const asRows = (src: any): any[] => Array.isArray(src)
          ? src
          : src && typeof src === "object"
            ? Object.values(src)
            : [];
        const playerPools = [
          payload?.stats?.players,
          payload?.statsIndex?.players,
          payload?.finalPlayers,
          payload?.summary?.perPlayer,
          payload?.summary?.entities,
          payload?.summary?.standings,
          payload?.summary?.rankings,
          payload?.summary?.detailedByPlayer,
          payload?.players,
        ].flatMap(asRows);
        const hasAnyNumber = (row: any, keys: string[]) => keys.some((key) => {
          const value = row?.[key];
          return value !== undefined && value !== null && Number.isFinite(Number(value));
        });
        const compact = payload?.compact ?? (r as any)?.compact ?? null;
        const compactRows = Array.isArray(compact?.ps) ? compact.ps : [];
        const compactHasPrefix = (prefixes: string[]) => compactRows.some((row: any) => {
          const bags = [row?.n, row?.h];
          return bags.some((bag: any) => bag && typeof bag === "object" && Object.keys(bag).some((key) => prefixes.some((prefix) => String(key).startsWith(prefix))));
        });
        const hasEventArray = (candidates: any[]) => candidates.some((candidate) => Array.isArray(candidate) && candidate.length > 0);

        let hasDashboardPayload = !!payload;
        if (mode === "five_lives") {
          hasDashboardPayload =
            playerPools.some((row: any) => hasAnyNumber(row, [
              "visits", "targetsFaced", "successfulVisits", "failedVisits", "livesLost",
              "dartsThrown", "totalScore", "bestVisit", "bestMargin", "singles", "doubles", "triples",
            ])) ||
            hasEventArray([payload?.visitHistory, payload?.events]) ||
            compactHasPrefix(["fl_"]);
        } else if (mode === "loterie") {
          hasDashboardPayload =
            playerPools.some((row: any) => hasAnyNumber(row, [
              "cellsRevealed", "visits", "successfulVisits", "emptyVisits", "dartsThrown",
              "multiHits", "maxCellsInVisit", "bestStreak", "totalVolleyScore", "maxVolley",
              "cardsCompleted", "bestCardProgress", "singles", "doubles", "triples", "bulls", "dbulls",
            ])) ||
            compactHasPrefix(["lo_"]);
        } else if (mode === "cricket") {
          hasDashboardPayload =
            playerPools.some((row: any) => hasAnyNumber(row, [
              "marksTotal", "totalMarks", "dartsThrown", "hitCount", "score", "points",
            ]) || Array.isArray(row?.hits) || !!row?.hitSummary || !!row?.legStats || !!row?.cricketStats) ||
            hasEventArray([payload?.cricketEvents, payload?.cricketDartLog, payload?.dartLog]) ||
            compactHasPrefix(["cr_", "mk_"]);
        }
        // Les onglets détaillés ont besoin du payload COMPLET, pas seulement du
        // header suffisant pour le dashboard. Pour le mode actuellement ouvert,
        // on hydrate donc toujours History.get(id). C'est la source de vérité
        // qui contient les stats joueur détaillées.
        if (hasDashboardPayload && !forceFullForFocusedMode) continue;

        const id = (r as any)?.id;
        if (typeof id === "string" && id) toHydrate.push(id);
        // Safety cap: dashboard doesn’t need thousands of full payloads
        if (toHydrate.length >= STATSHUB_HISTORY_HYDRATE_CAP) break;
      }

      if (!toHydrate.length) return arr;

      const byId = new Map<string, SavedMatch>();
      arr.forEach((r: any) => {
        if (r?.id) byId.set(String(r.id), r);
      });

      // Chunk to avoid hammering IDB / blocking UI
      const constrained = isConstrainedStatsDevice();
      const CHUNK = constrained ? 2 : 10;
      for (let i = 0; i < toHydrate.length; i += CHUNK) {
        const slice = toHydrate.slice(i, i + CHUNK);
        const got = await Promise.all(
          slice.map(async (id) => {
            try {
              return (await History.get(id)) as any;
            } catch {
              return null;
            }
          })
        );

        for (const full of got) {
          if (!full?.id) continue;
          byId.set(String(full.id), full as any);
        }
        if (i + CHUNK < toHydrate.length) await yieldStatsFrame(constrained ? 16 : 0);
      }

      // Preserve original order
      return arr.map((r: any) => byId.get(String(r?.id ?? "")) ?? r);
    };

    const load = async () => {
      const readToken = ++latestReadToken;
      try {
        const list = await History.list();
        if (!mounted || readToken !== latestReadToken) return;
        const base = takeRecent(toArr<SavedMatch>(list).filter((row: any) => !isQuickPartyRecord(row)), STATSHUB_HISTORY_LIGHT_CAP);
        setRows(base);

        // Then hydrate in background and refresh once.
        // If hydration fails, we keep the light list.
        try {
          const hydrated = await hydrateMissingPayloads(base as any);
          if (!mounted || readToken !== latestReadToken) return;
          setRows(hydrated);
        } catch {
          // ignore
        }
      } catch (error) {
        // V123 SINGLE SOURCE: a transient canonical-history read failure must not
        // zero the UI. Keep the last rendered projection until History V4 is readable.
        if (!mounted || readToken !== latestReadToken) return;
        console.warn("[StatsHub] canonical History V4 read failed; keeping previous rows", error);
      }
    };

    load();

    const onUpd = () => load();

    window.addEventListener("dc-history-updated", onUpd as any);
    window.addEventListener("dc-storage-restored", onUpd as any);
    return () => {
      mounted = false;
      latestReadToken += 1;
      window.removeEventListener("dc-history-updated", onUpd as any);
      window.removeEventListener("dc-storage-restored", onUpd as any);
    };
  }, [enabled, focusMode]);

  return rows;
}

function useStoreHistory(enabled = true): SavedMatch[] {
  const [rows, setRows] = React.useState<SavedMatch[]>([]);

  React.useEffect(() => {
    if (!enabled) {
      setRows([]);
      return;
    }
    let mounted = true;

    (async () => {
      try {
        const store: any = await loadStore<any>();
        if (!mounted) return;
        setRows(takeRecent(toArr<SavedMatch>(store?.history), STATSHUB_STORE_HISTORY_CAP));
      } catch {
        setRows([]);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [enabled]);

  return rows;
}

/* ---------- Compte les "sessions" par mode pour un joueur ---------- */
type SessionsByMode = Record<string, number>;


function getGameMode(rec: any): string {
  // Normalise toutes les sources possibles, sans casser les anciens records
  try {
    const pick = (...vals: any[]) => {
      for (const v of vals) {
        if (typeof v === "string" && v.trim()) return v.trim();
      }
      return "";
    };

    const g = rec?.game;
    if (g && typeof g === "object") {
      const m = pick(g?.mode, g?.gameMode, g?.variant, g?.kind);
      if (m) return m;
    }

    const payload = rec?.payload ?? null;
    const nested = payload?.payload ?? null;
    const summary = rec?.summary ?? payload?.summary ?? nested?.summary ?? null;
    const cfg = payload?.config ?? payload?.cfg ?? nested?.config ?? nested?.cfg ?? null;
    const resume = rec?.resume ?? payload?.resume ?? nested?.resume ?? null;

    const direct = pick(
      rec?.game,
      rec?.mode,
      rec?.variant,
      rec?.kind,
      payload?.game,
      payload?.mode,
      payload?.gameMode,
      payload?.variant,
      payload?.kind,
      nested?.game,
      nested?.mode,
      nested?.gameMode,
      nested?.variant,
      nested?.kind,
      cfg?.mode,
      cfg?.gameMode,
      cfg?.variant,
      cfg?.kind,
      summary?.mode,
      summary?.gameMode,
      summary?.kind,
      summary?.game?.mode,
      summary?.game?.game,
      resume?.mode,
      resume?.gameMode,
      resume?.kind,
      resume?.game?.mode,
      resume?.game?.game,
    );
    if (direct) return direct;

    const isX01V3 = rec?.variant === "x01v3" || rec?.mode === "x01v3" || payload?.variant === "x01v3";
    if (isX01V3) return "x01";
  } catch {}
  return "";
}

function classifyRecordMode(rec: SavedMatch): string {
  if(isAxeRecord(rec))return "axe_throwing_local";
  if(isTenpinRecord(rec))return "bowling_tenpin";
  // Un moteur partagé n'implique pas une même famille statistique.
  // Priorité au variantId explicite de History V4 avant les libellés libres.
  const dartsFamilyMode = dartsFamilyStatsMode(rec);
  if (dartsFamilyMode) return dartsFamilyMode;
  // ⚠️ IMPORTANT: selon les générations de matches, kind/mode/variant peuvent être
  // au top-level, dans payload, payload.payload, summary ou config.
  const payload: any = (rec as any)?.payload ?? null;
  const nested: any = payload?.payload ?? null;
  const summary: any = (rec as any)?.summary ?? payload?.summary ?? nested?.summary ?? null;
  const cfg: any = payload?.config ?? payload?.cfg ?? nested?.config ?? nested?.cfg ?? null;
  const resume: any = (rec as any)?.resume ?? payload?.resume ?? nested?.resume ?? null;

  const parts = [
    (rec as any)?.kind,
    (rec as any)?.mode,
    (rec as any)?.variant,
    getGameMode(rec),
    (rec as any)?.sport,
    payload?.kind,
    payload?.mode,
    payload?.gameMode,
    payload?.variant,
    payload?.sport,
    payload?.game,
    payload?.stats?.kind,
    payload?.stats?.mode,
    payload?.stats?.gameMode,
    payload?.stats?.variant,
    payload?.stats?.sport,
    payload?.stats?.game,
    nested?.kind,
    nested?.mode,
    nested?.gameMode,
    nested?.variant,
    nested?.sport,
    nested?.game,
    cfg?.kind,
    cfg?.mode,
    cfg?.gameMode,
    cfg?.variant,
    summary?.kind,
    summary?.mode,
    summary?.gameMode,
    summary?.sport,
    summary?.game?.mode,
    summary?.game?.game,
    resume?.kind,
    resume?.mode,
    resume?.gameMode,
    resume?.game?.mode,
    resume?.game?.game,
  ];

  const tag = parts
    .filter((v) => v !== undefined && v !== null)
    .map((v) => lc(v))
    .join("|");

  if (!tag) return "other";

  if (tag.includes("molkky")) return "molkky";
  if (tag.includes("dice")) return "dice";
  if (tag.includes("babyfoot") || tag.includes("baby-foot") || tag.includes("baby_foot")) return "babyfoot";
  if (tag.includes("pingpong") || tag.includes("ping-pong") || tag.includes("ping_pong")) return "pingpong";
  if (tag.includes("petanque") || tag.includes("pétanque")) return "petanque";
  if (tag.includes("cut-throat") || tag.includes("cut_throat") || tag.includes("cut throat")) return "cricket";
  if (tag.includes("enculette") || tag.includes("vache")) return "cricket";
  if (tag.includes("cricket")) return "cricket";
  if (tag.includes("killer")) return "killer";
  if (tag.includes("challenge")) return "challenge";
  if (tag.includes("game_170") || tag.includes("game170") || tag.includes("v170")) return "game_170";
  if (tag.split(/[^a-z0-9_]+/).includes("jdc")) return "jdc";
  if (tag.includes("happy_mille") || tag.includes("happy mille") || tag.includes("happymille")) return "happy_mille";
  if (tag.includes("super_bull") || tag.includes("super bull") || tag.includes("superbull")) return "super_bull";
  if (tag.includes("shanghai")) return "shanghai";
  if (tag.includes("golf")) return "golf";
  if (tag.includes("spider")) return "spider";
  if (tag.includes("darts_firefighter") || tag.includes("darts firefighter") || tag.includes("firefighter")) return "darts_firefighter";
  if (tag.includes("territ") || tag.includes("departement")) return "territories";
  if (tag.includes("batard") || tag.includes("bastard")) return "batard";
  if (tag.includes("scram")) return "scram";
  if (tag.includes("baseball")) return "baseball";
  if (tag.includes("attrape_moi") || tag.includes("attrape moi") || tag.includes("attrape-moi") || tag.includes("attrapemoi") || tag.includes("catchme") || tag.includes("catch me")) return "attrape_moi";
  if (tag.includes("president") || tag.includes("président")) return "president";
  if (tag.includes("bobs_27") || tag.includes("bobs27") || tag.includes("bob's 27") || tag.includes("bob’s 27")) return "bobs_27";
  if (tag.includes("bowling")) return "bowling";
  if (tag.includes("split_score") || tag.includes("split score")) return "split_score";
  if (tag.includes("halve_it") || tag.includes("halve-it") || tag.includes("halve it") || tag.includes("half-it")) return "halve_it";
  if (tag.includes("darts_poker") || tag.includes("darts poker") || tag.includes("dartspoker")) return "darts_poker";
  if (tag.includes("castle")) return "castle";
  if (tag.includes("gotcha")) return "gotcha";
  if (tag.includes("hare_hounds") || tag.includes("hare hounds") || tag.includes("hare & hounds") || tag.includes("hare-hounds")) return "hare_hounds";
  if (tag.includes("pendu") || tag.includes("hangman")) return "pendu";
  if (tag.includes("menteur") || tag.includes("liar") || tag.includes("bluff")) return "menteur";
  if (tag.includes("crados") || tag.includes("crado") || tag.includes("slime")) return "crados";
  if (tag.includes("fifty_one_by_five") || tag.includes("51 by 5") || tag.includes("51_by_5") || tag.includes("51by5")) return "fifty_one_by_five";
  if (tag.includes("looper") || tag.includes("loopy") || tag.includes("loops")) return "looper";
  if (tag.includes("call_three") || tag.includes("call three") || tag.includes("callthree")) return "call_three";
  if (tag.includes("steeplechase") || tag.includes("steeple chase")) return "steeplechase";
  if (tag.includes("ocean_control") || tag.includes("ocean control")) return "ocean_control";
  if (tag.includes("football") && !tag.includes("babyfoot") && !tag.includes("baby-foot")) return "football";
  if (tag.includes("cargo")) return "cargo";
  if (tag.includes("darts_racer") || tag.includes("darts racer") || tag.includes("dartsracer") || tag.includes("mario_kart")) return "darts_racer";
  if (tag.includes("shooter")) return "shooter";
  if (tag.includes("prisoner")) return "prisoner";
  if (tag.includes("loterie")) return "loterie";
  if (tag.includes("warfare")) return "warfare";
  if (tag.includes("gros_6") || tag.includes("gros 6") || tag.includes("gros6") || tag.includes("big_6") || tag.includes("big 6") || tag.includes("big6")) return "gros_6";
  if (tag.includes("top_10") || tag.includes("top 10") || tag.includes("top10")) return "top_10";
  if (tag.includes("tic_tac_toe") || tag.includes("morpion") || tag.includes("tic tac toe")) return "tic_tac_toe";
  if (tag.includes("five_lives") || tag.includes("five lives") || tag.includes("5 vies") || tag.includes("cinq vies")) return "five_lives";
  if (tag.includes("clock") || tag.includes("horloge") || tag.includes("tour de")) return "clock";
  if (tag.includes("battle") || tag.includes("royale")) return "battle_royale";

  // X01 (inclut les variantes x01v3 / 301 / 501 / 701)
  if (tag.includes("x01") || tag.includes("301") || tag.includes("501") || tag.includes("701")) {
    return "x01";
  }

  // Dernière passe défensive : plusieurs anciennes sauvegardes n'ont pas de champ mode,
  // mais contiennent des stats X01 exploitables. On ne renvoie jamais UNKNOWN au dashboard.
  const statKeys = [
    summary?.avg3, summary?.bestVisit, summary?.bestCheckout, summary?.buckets,
    payload?.stats?.avg3, payload?.stats?.bestVisit, payload?.stats?.buckets,
    resume?.avg3, resume?.bestVisit, resume?.bestCheckout,
  ];
  if (statKeys.some((v) => v !== undefined && v !== null)) return "x01";

  return "other";
}

function recordMatchesEffectiveSport(rec: any, sportName: string): boolean {
  const sp = lc(sportName);
  if (!sp) return true;
  if(isAxeRecord(rec))return sp==="axethrowing";
  if(isTenpinRecord(rec))return sp==="bowling";
  if(sp==="bowling")return false;

  const mode = classifyRecordMode(rec as any);
  const payload = (rec as any)?.payload ?? {};
  const summary = (rec as any)?.summary ?? payload?.summary ?? {};
  const tag = [
    (rec as any)?.sport,
    (rec as any)?.kind,
    (rec as any)?.mode,
    (rec as any)?.variant,
    (rec as any)?.game,
    payload?.sport,
    payload?.kind,
    payload?.mode,
    payload?.variant,
    payload?.game,
    payload?.stats?.sport,
    payload?.stats?.mode,
    summary?.sport,
    summary?.kind,
    summary?.mode,
    summary?.game?.mode,
    summary?.game?.game,
  ]
    .filter((v) => v !== undefined && v !== null)
    .map((v) => lc(v))
    .join("|");

  if (sp.includes("dice")) return mode === "dice" || tag.includes("dice");
  if (sp === "molkky") return mode === "molkky" || tag.includes("molkky");
  if (sp === "babyfoot") return mode === "babyfoot" || tag.includes("babyfoot") || tag.includes("baby-foot") || tag.includes("baby_foot");
  if (sp === "pingpong") return mode === "pingpong" || tag.includes("pingpong") || tag.includes("ping-pong") || tag.includes("ping_pong");
  if (sp === "petanque" || sp === "pétanque") return mode === "petanque" || tag.includes("petanque") || tag.includes("pétanque");
  if (sp === "darts") {
    return !["molkky", "dice", "babyfoot", "pingpong", "petanque"].includes(mode)
      && !tag.includes("molkky")
      && !tag.includes("dice")
      && !tag.includes("babyfoot")
      && !tag.includes("baby-foot")
      && !tag.includes("baby_foot")
      && !tag.includes("pingpong")
      && !tag.includes("ping-pong")
      && !tag.includes("ping_pong")
      && !tag.includes("petanque")
      && !tag.includes("pétanque");
  }
  return tag.includes(sp) || mode === sp;
}

function normalizedMatchMatchesEffectiveSport(m: any, sportName: string): boolean {
  const sp = lc(sportName);
  if (!sp) return true;
  if(isAxeRecord(m)||isAxeRecord(m?.raw))return sp==="axethrowing";
  if(sp==="axethrowing")return false;
  if(isTenpinRecord(m)||isTenpinRecord(m?.raw)||m?.mode==="bowling_tenpin")return sp==="bowling";
  if(sp==="bowling")return false;

  const mode = lc(m?.mode ?? m?.kind);
  const rawTag = [
    m?.mode,
    m?.kind,
    m?.raw?.sport,
    m?.raw?.kind,
    m?.raw?.mode,
    m?.raw?.variant,
    m?.raw?.game,
    m?.raw?.payload?.sport,
    m?.raw?.payload?.kind,
    m?.raw?.payload?.mode,
    m?.raw?.payload?.variant,
    m?.raw?.payload?.game,
    m?.raw?.payload?.stats?.sport,
    m?.raw?.payload?.stats?.mode,
  ]
    .filter((v) => v !== undefined && v !== null)
    .map((v) => lc(v))
    .join("|");

  if (sp.includes("dice")) return mode.includes("dice") || rawTag.includes("dice");
  if (sp === "molkky") return mode === "molkky" || rawTag.includes("molkky");
  if (sp === "babyfoot") return mode === "babyfoot" || rawTag.includes("babyfoot") || rawTag.includes("baby-foot") || rawTag.includes("baby_foot");
  if (sp === "pingpong") return mode === "pingpong" || rawTag.includes("pingpong") || rawTag.includes("ping-pong") || rawTag.includes("ping_pong");
  if (sp === "petanque" || sp === "pétanque") return mode === "petanque" || rawTag.includes("petanque") || rawTag.includes("pétanque");
  if (sp === "darts") return !["molkky", "dicegame", "babyfoot", "pingpong", "petanque"].includes(mode);
  return mode === sp || rawTag.includes(sp);
}

// Dashboard: certains records n'ont pas `players` au niveau racine (ils sont dans payload).
// Si on ne détecte pas le joueur, tout le dashboard tombe à 0/UNKNOWN.
function statHubIdMatches(a: any, b: any): boolean {
  const aa = String(a ?? "").replace(/^online:/, "").trim();
  const bb = String(b ?? "").replace(/^online:/, "").trim();
  if (!aa || !bb) return false;
  if (aa === bb) return true;
  return aa.length >= 12 && bb.length >= 12 && (aa.startsWith(bb) || bb.startsWith(aa));
}

function statHubNormName(v: any): string {
  return lc(v)
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

function statHubPlayerIds(p: any): string[] {
  return [p?.id, p?.playerId, p?.profileId, p?.sourceId, p?.sourcePlayerId, p?.sourceProfileId, p?.userId, p?.uid, p?.pid, p?.key, ...(Array.isArray(p?.aliases) ? p.aliases : [])]
    .filter((v) => v !== undefined && v !== null)
    .map((v) => String(v).replace(/^online:/, "").trim())
    .filter(Boolean);
}

function statHubFirstFinite(...values: any[]): number | null {
  for (const v of values) {
    if (v === undefined || v === null || v === "") continue;
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function statHubMapValueForPlayer(map: any, pid: string, playerName?: string): any {
  if (!map || typeof map !== "object") return undefined;
  const targetName = statHubNormName(playerName);

  for (const [key, row] of Object.entries(map)) {
    if (statHubIdMatches(key, pid)) return row;
    if (row && typeof row === "object") {
      const ids = statHubPlayerIds(row);
      const nm = statHubNormName((row as any)?.name ?? (row as any)?.playerName ?? (row as any)?.displayName ?? (row as any)?.nickname ?? (row as any)?.surname);
      if (ids.some((id) => statHubIdMatches(id, pid)) || (!!targetName && !!nm && nm === targetName)) return row;
    }
  }

  return undefined;
}

function statHubSummaryPlayerRow(summary: any, pid: string, playerName?: string): any | null {
  const targetName = statHubNormName(playerName);
  let best: any | null = null;
  let bestRichness = -1;
  for (const key of ["ranking", "rankings", "finalRanking", "multiRanking", "classification", "standings", "leaderboard", "perPlayer", "players"]) {
    const rows = summary?.[key];
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      if (!row || typeof row !== "object") continue;
      const ids = statHubPlayerIds(row);
      const nm = statHubNormName(row?.name ?? row?.playerName ?? row?.displayName ?? row?.nickname ?? row?.surname);
      const matches = ids.some((id) => statHubIdMatches(id, pid)) || (!!targetName && !!nm && nm === targetName);
      if (!matches) continue;
      const richness = [
        row?.avg3, row?.avg3D, row?.avg3d, row?.darts, row?.score, row?.scored, row?.remaining,
        row?.finalScore, row?.rank, row?.place, row?.position, row?.bestVisit, row?.bestCheckout,
      ].filter((v) => v !== undefined && v !== null && String(v) !== "").length;
      if (richness > bestRichness) { best = row; bestRichness = richness; }
    }
  }
  return best;
}

function statHubNumericMapValue(map: any, pid: string, playerName?: string): number | null {
  if (!map || typeof map !== "object") return null;
  const direct = statHubMapValueForPlayer(map, pid, playerName);
  if (Number.isFinite(Number(direct))) return Number(direct);
  const targetName = statHubNormName(playerName);
  for (const [key, value] of Object.entries(map)) {
    if ((statHubIdMatches(key, pid) || (!!targetName && statHubNormName(key) === targetName)) && Number.isFinite(Number(value))) {
      return Number(value);
    }
  }
  return null;
}

function recordHasPlayer(r: any, pid: string, playerName?: string): boolean {
  if (!r || !pid) return false;

  const norm = (v: any) => String(v ?? "").replace(/^online:/, "");
  const target = norm(pid);
  const targetName = statHubNormName(playerName);

  const matchAny = (p: any) => {
    if (!p) return false;

    // Snapshot variants sometimes store ids as plain strings
    if (typeof p === "string" || typeof p === "number") return statHubIdMatches(norm(p), target);

    const candidates = statHubPlayerIds(p).map(norm);
    const nm = statHubNormName(p?.name ?? p?.displayName ?? p?.nickname ?? p?.surname);

    return candidates.some((x: string) => statHubIdMatches(x, target)) || (!!targetName && !!nm && nm === targetName);
  };

  const direct = toArrLoc<any>(r?.players);
  const payloadPlayers = [
    ...toArrLoc<any>(r?.payload?.players),
    ...toArrLoc<any>(r?.payload?.config?.players),
    ...toArrLoc<any>(r?.payload?.stats?.players),
    ...toArrLoc<any>(r?.summary?.players),
    ...toArrLoc<any>(r?.summary?.ranking),
    ...toArrLoc<any>(r?.summary?.rankings),
    ...toArrLoc<any>(r?.summary?.finalRanking),
    ...toArrLoc<any>(r?.summary?.multiRanking),
    ...toArrLoc<any>(r?.summary?.classification),
    ...toArrLoc<any>(r?.summary?.standings),
    ...toArrLoc<any>(r?.payload?.summary?.players),
    ...toArrLoc<any>(r?.payload?.summary?.ranking),
    ...toArrLoc<any>(r?.payload?.summary?.rankings),
    ...toArrLoc<any>(r?.payload?.summary?.finalRanking),
    ...toArrLoc<any>(r?.payload?.summary?.multiRanking),
    ...toArrLoc<any>(r?.payload?.summary?.classification),
    ...toArrLoc<any>(r?.payload?.summary?.standings),
  ];
  const all = [...direct, ...payloadPlayers];

  if (all.some(matchAny)) return true;

  const keyedMaps = [
    r?.payload?.state?.statsByPlayer,
    r?.payload?.state?.totalsByPlayer,
    r?.summary?.playerStats,
    r?.summary?.perPlayer,
    r?.summary?.totals,
    r?.payload?.playerStats,
    r?.payload?.perPlayer,
    r?.payload?.statsByPlayer,
    r?.payload?.summary?.totals,
  ];

  for (const map of keyedMaps) {
    if (map && typeof map === "object") {
      const keys = Object.keys(map).map(norm);
      if (keys.some((k) => statHubIdMatches(k, target))) return true;
    }
  }

  // Teams / rosters
  const teams = [...toArrLoc<any>(r?.teams), ...toArrLoc<any>(r?.payload?.teams), ...toArrLoc<any>(r?.payload?.config?.teams)];
  for (const t of teams) {
    const members = [
      ...toArrLoc<any>(t?.players),
      ...toArrLoc<any>(t?.members),
      ...toArrLoc<any>(t?.roster),
      ...toArrLoc<any>(t?.teamPlayers),
    ];

    if (members.some(matchAny)) return true;
  }

  return false;
}

/* ---------- Resolve active profile playerId (local-only) ---------- */
function resolveActivePlayerIdLocalOnly(opts: {
  activeId: string | null | undefined;
  activeName: string | null | undefined;
  allPlayers: PlayerLite[];
  records: any[];
}): string {
  const activeId = (opts.activeId ?? "").toString();
  const activeName = (opts.activeName ?? "").toString().trim();
  const allPlayers = opts.allPlayers ?? [];
  const records = opts.records ?? [];

  if (!activeId && !activeName) return activeId;

  // 1) If activeId already exists in detected players, keep it.
  if (activeId && allPlayers.some((p) => String(p?.id) === String(activeId))) return activeId;

  // 2) Try exact name match (common when history uses numeric ids).
  const nameLc = lc(activeName);
  const byName = nameLc
    ? allPlayers.filter((p) => lc(p?.name) === nameLc)
    : [];

  if (byName.length === 1) return String(byName[0].id);

  // 3) If multiple (or none), choose the id that appears most in history.
  const candidates = (byName.length > 0 ? byName : allPlayers)
    .map((p) => String(p?.id))
    .filter((id) => id.length > 0);

  if (candidates.length === 0) return activeId;

  const counts = new Map<string, number>();
  for (const r of records) {
    for (const cid of candidates) {
      if (recordHasPlayer(r, cid)) counts.set(cid, (counts.get(cid) ?? 0) + 1);
    }
  }

  let bestId = "";
  let best = 0;
  for (const [cid, c] of counts.entries()) {
    if (c > best) {
      best = c;
      bestId = cid;
    }
  }

  return bestId || activeId;
}

/* ---------- Adaptateur → PlayerDashboardStats ---------- */
function buildDashboardForPlayer(
  player: PlayerLite,
  records: SavedMatch[],
  quick: any
): PlayerDashboardStats | null {
  const pid = player?.id;
  if (!pid) return null;

  // --------- Accumulateurs fallback (si quick absent / incomplet)
  let fbAvg3 = 0;
  let fbBestVisit = 0;
  let fbBestCO = 0;
  let fbWins = 0;
  let fbMatches = 0;

  const fbBuckets: Record<string, number> = {
    "50+": 0,
    "80+": 0,
    "100+": 0,
    "120+": 0,
    "140+": 0,
  };

  const evo: Array<{ date: string; avg3: number }> = [];
  const byDate: Array<{ t: number; a3: number }> = [];

  // ✅ Compteur de sessions par mode
  const sessionsByMode: Record<string, number> = {};

  // --------- Helpers
  const Nloc = (x: any) => (Number.isFinite(Number(x)) ? Number(x) : 0);
  const normWinId = (v: any) => String(v ?? "").replace(/^online:/, "").trim();
  const playerWonRecord = (r: any, pstat: any): boolean => {
    const playerNameNorm = statHubNormName(player?.name);
    const valueMatchesPlayer = (v: any): boolean => {
      if (v === undefined || v === null) return false;
      if (typeof v === "object") {
        const ids = statHubPlayerIds(v);
        if (ids.some((id) => statHubIdMatches(normWinId(id), normWinId(pid)))) return true;
        const nm = statHubNormName(v?.name ?? v?.playerName ?? v?.displayName ?? v?.nickname ?? v?.surname ?? v?.winnerName);
        return !!playerNameNorm && !!nm && nm === playerNameNorm;
      }
      const raw = String(v ?? "").trim();
      if (statHubIdMatches(normWinId(raw), normWinId(pid))) return true;
      return !!playerNameNorm && statHubNormName(raw) === playerNameNorm;
    };

    const rawWinners = [
      r?.winnerId,
      r?.winner,
      r?.winnerName,
      r?.winnerPlayer,
      r?.summary?.winnerId,
      r?.summary?.winner,
      r?.summary?.winnerName,
      r?.summary?.result?.winnerId,
      r?.summary?.result?.winnerName,
      r?.payload?.winnerId,
      r?.payload?.winner,
      r?.payload?.winnerName,
      r?.payload?.result?.winnerId,
      r?.payload?.result?.winnerName,
      r?.payload?.summary?.winnerId,
      r?.payload?.summary?.winner,
      r?.payload?.summary?.winnerName,
      r?.payload?.summary?.result?.winnerId,
      r?.payload?.summary?.result?.winnerName,
      ...(Array.isArray(r?.winnerIds) ? r.winnerIds : []),
      ...(Array.isArray(r?.summary?.winnerIds) ? r.summary.winnerIds : []),
      ...(Array.isArray(r?.payload?.winnerIds) ? r.payload.winnerIds : []),
      ...(Array.isArray(r?.payload?.summary?.winnerIds) ? r.payload.summary.winnerIds : []),
    ].filter((v) => v !== undefined && v !== null);
    if (rawWinners.some(valueMatchesPlayer)) return true;

    const truthyWin = [pstat?.win, pstat?.won, pstat?.winner, pstat?.isWinner, pstat?.victory, pstat?.hasWon].some((v) => v === true || v === 1 || v === "1");
    if (truthyWin) return true;

    const resultText = lc(
      pstat?.result ??
      pstat?.outcome ??
      pstat?.status ??
      pstat?.matchResult ??
      pstat?.finalResult ??
      pstat?.label ??
      ""
    ).trim();
    if (["w", "win", "winner", "won", "victory", "victoire", "gagne", "gagné", "vainqueur", "1er", "1ere", "1ère"].includes(resultText)) return true;

    const place = Number(pstat?.place ?? pstat?.rank ?? pstat?.finalRank ?? pstat?.position ?? pstat?.standing ?? 0);
    if (Number.isFinite(place) && place === 1) return true;

    // Fallback DUO/X01 : si le record contient un tableau de joueurs avec un score de sets/legs,
    // on considère gagnant le joueur qui a le plus de sets, puis le plus de legs.
    const playersRows: any[] = [
      ...toArrLoc<any>(r?.players),
      ...toArrLoc<any>(r?.summary?.players),
      ...toArrLoc<any>(r?.summary?.perPlayer),
      ...toArrLoc<any>(r?.summary?.rankings),
      ...toArrLoc<any>(r?.payload?.players),
      ...toArrLoc<any>(r?.payload?.summary?.players),
      ...toArrLoc<any>(r?.payload?.summary?.perPlayer),
      ...toArrLoc<any>(r?.payload?.summary?.rankings),
    ];
    const scored = playersRows
      .map((x) => ({
        row: x,
        sets: Number(x?.setsWon ?? x?.setsWin ?? x?.sets ?? x?.setWins ?? x?.matchSetsWon ?? 0),
        legs: Number(x?.legsWon ?? x?.legsWin ?? x?.legs ?? x?.legWins ?? x?.matchLegsWon ?? 0),
      }))
      .filter((x) => Number.isFinite(x.sets) || Number.isFinite(x.legs));
    if (scored.length >= 2) {
      const mine = scored.find((x) => valueMatchesPlayer(x.row));
      if (mine) {
        const maxSets = Math.max(...scored.map((x) => Number.isFinite(x.sets) ? x.sets : 0));
        const maxLegs = Math.max(...scored.map((x) => Number.isFinite(x.legs) ? x.legs : 0));
        if ((mine.sets || 0) > 0 && mine.sets === maxSets && scored.filter((x) => x.sets === maxSets).length === 1) return true;
        if (maxSets <= 0 && (mine.legs || 0) > 0 && mine.legs === maxLegs && scored.filter((x) => x.legs === maxLegs).length === 1) return true;
      }
    }

    return false;
  };

  // ✅ Normalisation buckets (tolère variantes de clés / formats)
  const normalizeBuckets = (raw: any): Record<string, number> => {
    const out: Record<string, number> = {
      "50+": 0,
      "80+": 0,
      "100+": 0,
      "120+": 0,
      "140+": 0,
    };
    if (!raw || typeof raw !== "object") return out;

    const Nn = (v: any) => (Number.isFinite(Number(v)) ? Number(v) : 0);

    // cherche une clé dans plusieurs variantes possibles
    const pick = (k: string) => {
      const r: any = raw;

      // 1) clé exacte
      if (r[k] != null) return r[k];

      // 2) variantes simples
      const kUnd = k.replace("-", "_");
      if (r[kUnd] != null) return r[kUnd];

      // 3) variantes "+" -> "plus"
      const kPlusWord = k.replace("+", "plus"); // "100plus"
      if (r[kPlusWord] != null) return r[kPlusWord];

      // 4) variantes "+", "_" combinées
      const kPlusUnd = k.replace("+", "_plus"); // "100_plus"
      if (r[kPlusUnd] != null) return r[kPlusUnd];

      // 5) variantes "0_59"
      if (k.includes("-")) {
        const k0 = k.split("-").join("_");
        if (r[k0] != null) return r[k0];
      }

      return null;
    };

    out["50+"] = Nn(pick("50+") ?? pick("50plus") ?? pick("50_plus"));
    out["80+"] = Nn(pick("80+") ?? pick("80plus") ?? pick("80_plus"));
    out["100+"] = Nn(pick("100+") ?? pick("100plus") ?? pick("100_plus"));
    out["120+"] = Nn(pick("120+") ?? pick("120plus") ?? pick("120_plus"));
    out["140+"] = Nn(pick("140+") ?? pick("140plus") ?? pick("140_plus"));

    // Fallback ancien format : reconstruit les seuils cumulés quand seuls les anciens buckets existent.
    if (!out["50+"] && !out["80+"]) {
      const old60 = Nn(pick("60+") ?? pick("60-99") ?? pick("60_99"));
      const old100 = out["100+"];
      const old140 = out["140+"];
      const old180 = Nn(pick("180"));
      out["50+"] = old60 + old100 + old140 + old180;
      out["80+"] = old100 + old140 + old180;
      out["120+"] = old140 + old180;
      out["140+"] = old140 + old180;
    }

    return out;
  };

  // ✅ Ajoute un bucket normalisé dans fbBuckets (somme)
  const addBucketsToFb = (raw: any) => {
    const nb = normalizeBuckets(raw);
    fbBuckets["50+"] += Nloc(nb["50+"]);
    fbBuckets["80+"] += Nloc(nb["80+"]);
    fbBuckets["100+"] += Nloc(nb["100+"]);
    fbBuckets["120+"] += Nloc(nb["120+"]);
    fbBuckets["140+"] += Nloc(nb["140+"]);
  };

  // --------- Loop records
  for (const r of records || []) {
    const inMatch = recordHasPlayer(r as any, pid, player?.name);
    if (!inMatch) continue;

    fbMatches++;

    // ✅ Compte le mode (safe)
    try {
      const modeKey = classifyRecordMode(r);
      if (modeKey && modeKey !== "other") {
        sessionsByMode[modeKey] = (sessionsByMode[modeKey] || 0) + 1;
      }
    } catch {
      // pas de UNKNOWN/OTHER dans l'affichage utilisateur
    }

    const ss: any = (r as any)?.summary ?? (r as any)?.payload?.summary ?? {};
    const perSrc: any = ss.perPlayer ?? (r as any)?.payload?.summary?.perPlayer ?? [];
    const perArr: any[] = Array.isArray(perSrc) ? perSrc : [];

    const detailedPstat =
      statHubMapValueForPlayer(ss?.detailedByPlayer, pid, player?.name) ??
      statHubMapValueForPlayer(ss?.detailedbyplayer, pid, player?.name);
    const summaryRow = statHubSummaryPlayerRow(ss, pid, player?.name);

    const pstat =
      detailedPstat ??
      summaryRow ??
      (ss?.players && typeof ss.players === "object" && !Array.isArray(ss.players) ? statHubMapValueForPlayer(ss.players, pid, player?.name) : null) ??
      (perArr.find((x) => {
        const ids = statHubPlayerIds(x);
        const nm = statHubNormName(x?.name ?? x?.playerName ?? x?.displayName ?? x?.nickname ?? x?.surname);
        const targetNm = statHubNormName(player?.name);
        return ids.some((id) => statHubIdMatches(id, pid)) || (!!targetNm && !!nm && nm === targetNm);
      })) ??
      (perSrc && !Array.isArray(perSrc) && typeof perSrc === "object"
        ? statHubMapValueForPlayer(perSrc, pid, player?.name)
        : null) ??
      (ss?.[pid]) ??
      {};

    const a3Raw = statHubFirstFinite(
      pstat.avg3,
      pstat.avg3d,
      pstat.avg_3,
      pstat.avg3Darts,
      pstat.avg3D,
      pstat.average3,
      statHubNumericMapValue(ss?.avg3d, pid, player?.name),
      statHubNumericMapValue(ss?.avg3D, pid, player?.name),
      statHubNumericMapValue(ss?.avg3ByPlayer, pid, player?.name),
      statHubNumericMapValue(ss?.average3ByPlayer, pid, player?.name)
    );
    const a3 = a3Raw ?? 0;

    const bestVRaw = statHubFirstFinite(pstat.bestVisit, pstat.best_visit, pstat.bv);
    const bestCORaw = statHubFirstFinite(pstat.bestCheckout, pstat.bestCO, pstat.bestCo, pstat.best_co, pstat.bestFinish, pstat.bc);

    const bestV = bestVRaw ?? statHubNumericMapValue(ss?.bestVisitByPlayer, pid, player?.name) ?? 0;
    // Si detailedByPlayer dit 0 pour le joueur, on respecte 0 et on ignore la map héritée.
    const bestCO = bestCORaw ?? statHubNumericMapValue(ss?.bestCheckoutByPlayer, pid, player?.name) ?? 0;

    if (a3 > 0) {
      byDate.push({
        t: Nloc((r as any)?.updatedAt ?? (r as any)?.createdAt),
        a3,
      });
    }

    fbAvg3 += a3;
    fbBestVisit = Math.max(fbBestVisit, bestV);
    fbBestCO = Math.max(fbBestCO, bestCO);
    if (playerWonRecord(r as any, pstat)) fbWins++;

    // Buckets : on tente plusieurs sources
    const bucketsFromSummary = ss?.buckets?.[pid];
    const bucketsFromPstat = pstat?.buckets;
    const bucketsRaw = bucketsFromSummary ?? bucketsFromPstat ?? null;

    if (bucketsRaw) addBucketsToFb(bucketsRaw);
  }

  // --------- Evolution (20 derniers points)
  byDate.sort((a, b) => a.t - b.t);
  for (const it of byDate.slice(-20)) {
    evo.push({
      date: new Date(it.t).toLocaleDateString(),
      avg3: it.a3,
    });
  }

  // --------- Fallback stats
  const fbAvg3Mean = fbMatches > 0 ? fbAvg3 / fbMatches : 0;
  const fbWinPct = fbMatches > 0 ? Math.round((fbWins / fbMatches) * 1000) / 10 : 0;

  // Si aucun match et aucune quick-stat dispo → on laisse le composant gérer
  if (!fbMatches && !quick) return null;

  // ✅ Distribution finale : priorité aux données réellement remplies.
  // quick vient du dashboard unifié et expose souvent `distribution` (pas `buckets`).
  // Si le quick est présent mais vide, on bascule sur les buckets reconstruits depuis l'historique.
  const quickDistribution = normalizeBuckets(quick?.distribution ?? quick?.buckets ?? null);
  const quickDistributionTotal = Object.values(quickDistribution).reduce((a, b) => a + Number(b || 0), 0);
  const fbDistribution = normalizeBuckets(fbBuckets);
  const finalDistribution = quickDistributionTotal > 0 ? quickDistribution : fbDistribution;

  const quickEvolution = Array.isArray(quick?.evolution)
    ? quick.evolution
        .map((p: any) => ({ date: String(p?.date ?? ""), avg3: Nloc(p?.avg3) }))
        .filter((p: any) => p.avg3 > 0)
    : [];

  return {
    playerId: pid,
    playerName: player?.name || "Joueur",
    // L'historique visible est la source de vérité. Une quick-stat persistée à 0 ne doit
    // pas écraser une moyenne réellement reconstruite depuis les parties présentes.
    avg3Overall: fbMatches > 0 && fbAvg3Mean > 0
      ? fbAvg3Mean
      : (Number.isFinite(Number(quick?.avg3Overall ?? quick?.avg3)) ? Number(quick?.avg3Overall ?? quick?.avg3) : 0),
    bestVisit: fbBestVisit > 0 ? fbBestVisit : (Number.isFinite(Number(quick?.bestVisit)) ? Number(quick?.bestVisit) : 0),
    bestCheckout: fbBestCO > 0 ? fbBestCO : (Number.isFinite(Number(quick?.bestCheckout)) ? Number(quick?.bestCheckout) : 0),
    // ✅ Le taux de victoire du dashboard doit suivre l'historique visible.
    // Si des anciennes stats persistées existent encore dans profiles.stats / index, elles ne doivent
    // plus pouvoir afficher 0% ou une valeur fantôme après suppression de cartes.
    winRatePct: fbMatches > 0 ? fbWinPct : (Number.isFinite(Number(quick?.winRatePct)) ? Number(quick?.winRatePct) : 0),

    // ✅ IMPORTANT : normalisé pour éviter clés différentes / 0 fantômes
    distribution: finalDistribution,

    // ✅ Même logique que X01 multi : on affiche la progression match par match si elle existe.
    evolution: quickEvolution.length
      ? quickEvolution.slice(-30)
      : evo.length
      ? evo
      : [
          {
            date: new Date().toLocaleDateString(),
            avg3: Number.isFinite(Number(quick?.avg3Overall ?? quick?.avg3)) ? Number(quick?.avg3Overall ?? quick?.avg3) : fbAvg3Mean,
          },
        ],

    // ✅ sessionsByMode (pour "mode préféré" + ranking)
    sessionsByMode,
  };
}

/* ---------- Styles cartes/verre ---------- */
const card: React.CSSProperties = {
  background: T.card,
  border: `1px solid ${T.edge}`,
  borderRadius: 20,
  padding: 16,
  boxShadow: "0 10px 26px rgba(0,0,0,.35)",
  backdropFilter: "blur(10px)",
};

// ✅ Variante "soft" (sans padding par défaut) — utilisée par certains blocs (ex: GOLF)
// ⚠️ IMPORTANT: doit exister pour éviter ReferenceError: softCard is not defined
const softCard: React.CSSProperties = {
  background: "rgba(0,0,0,0.22)",
  border: `1px solid ${T.edge}`,
  borderRadius: 18,
  boxShadow: "0 8px 22px rgba(0,0,0,.28)",
  backdropFilter: "blur(10px)",
};

const row: React.CSSProperties = {
  ...card,
  display: "grid",
  gridTemplateColumns: "1fr auto",
  alignItems: "center",
  gap: 8,
};

const statsPageWrap: React.CSSProperties = {
  width: "100%",
  maxWidth: 640,
  margin: "0 auto",
  padding: "0 12px",
  boxSizing: "border-box",
  overflowX: "hidden",
};

const statsStack: React.CSSProperties = {
  width: "100%",
  display: "flex",
  flexDirection: "column",
  gap: 12,
  boxSizing: "border-box",
};

const LazyFallback = ({ label = "Chargement…" }: { label?: string }) => (
  <div
    style={{
      ...card,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      minHeight: 120,
      color: T.text70,
      fontSize: 12,
      textAlign: "center",
    }}
  >
    {label}
  </div>
);

/* ============================================================
   ONGLET TRAINING X01 — v2 complet
   ============================================================ */
   function TrainingX01StatsTab() {
    const [sessions, setSessions] = React.useState<TrainingX01Session[]>([]);
    const [detailView, setDetailView] = React.useState<"overview" | "details" | "progress" | "hits" | "sessions">("overview");
    const [range, setRange] = React.useState<TimeRange>("all");
    const [selected, setSelected] = React.useState<TrainingX01Session | null>(null);
  
    // Ordre de défilement des métriques de la sparkline
    const metricKeys: Array<
      "darts" | "avg3D" | "pctS" | "pctD" | "pctT" | "BV" | "CO"
    > = ["darts", "avg3D", "pctS", "pctD", "pctT", "BV", "CO"];
  
    const [metric, setMetric] = React.useState<
      "darts" | "avg3D" | "pctS" | "pctD" | "pctT" | "BV" | "CO"
    >("avg3D");
  
    // true = l’utilisateur a cliqué, on met l’auto défilement en pause
    const [metricLocked, setMetricLocked] = React.useState(false);
  
    const [page, setPage] = React.useState(1);
  
    React.useEffect(() => {
      setSessions(loadTrainingSessions());
    }, []);

    // Auto-défilement des métriques de la sparkline (toutes les 4s)
  React.useEffect(() => {
    if (!sessions.length) return; // rien à afficher
    if (metricLocked) return;     // l'utilisateur a cliqué, on laisse tranquille

    const id = window.setInterval(() => {
      setMetric((prev) => {
        const idx = metricKeys.indexOf(prev);
        const nextIdx =
          idx === -1 ? 0 : (idx + 1) % metricKeys.length;
        return metricKeys[nextIdx] ?? prev;
      });
    }, 4000);

    return () => window.clearInterval(id);
  }, [sessions.length, metricLocked]);

  // Quand l'utilisateur clique sur une métrique, on bloque l'auto-défilement 15s
  React.useEffect(() => {
    if (!metricLocked) return;
    const id = window.setTimeout(() => {
      setMetricLocked(false);
    }, 15000); // 15 secondes de « pause utilisateur »

    return () => window.clearTimeout(id);
  }, [metricLocked]);
  
    /* ---------- Sessions filtrées ---------- */
    const filtered = React.useMemo(
      () =>
        filterByRange(sessions, range).sort((a, b) => a.date - b.date),
      [sessions, range]
    );
  
    const totalSessions = filtered.length;
    const totalDarts = filtered.reduce((s, x) => s + x.darts, 0);
    const avgDarts = totalSessions > 0 ? totalDarts / totalSessions : 0;
  
    const bestVisit =
      totalSessions > 0
        ? Math.max(...filtered.map((x) => x.bestVisit))
        : 0;
  
    const bestCheckout =
      totalSessions > 0
        ? Math.max(...filtered.map((x) => x.bestCheckout || 0))
        : 0;
  
    const globalAvg3D =
      totalSessions > 0
        ? filtered.reduce((s, x) => s + x.avg3D, 0) / totalSessions
        : 0;
  
    const globalAvg1D =
      totalSessions > 0
        ? filtered.reduce((s, x) => s + x.avg1D, 0) / totalSessions
        : 0;
  
    /* ============================================================
       AGRÉGATION FLÉCHETTES GLOBALES (période)
       ============================================================ */
       let gHitsS = 0,
       gHitsD = 0,
       gHitsT = 0,
       gMiss = 0,
       gBull = 0,
       gDBull = 0,
       gBust = 0;
 
     // Min / Max par session
     let minDarts: number | null = null,
       maxDarts: number | null = null,
       minHits: number | null = null,
       maxHits: number | null = null,
       minS: number | null = null,
       maxS: number | null = null,
       minD: number | null = null,
       maxD: number | null = null,
       minT: number | null = null,
       maxT: number | null = null,
       minMiss: number | null = null,
       maxMiss: number | null = null,
       minBull: number | null = null,
       maxBull: number | null = null,
       minDBull: number | null = null,
       maxDBull: number | null = null,
       minBust: number | null = null,
       maxBust: number | null = null;
 
     for (const s of filtered) {
       const darts = s.darts || 0;
       const sS = s.hitsS ?? 0;
       const sD = s.hitsD ?? 0;
       const sT = s.hitsT ?? 0;
       const sMiss = s.miss ?? 0;
       const sBull = s.bull ?? 0;
       const sDBull = s.dBull ?? 0;
       const sBust = s.bust ?? 0;
       const sHits = sS + sD + sT;
 
       const hasCounters =
         sS + sD + sT + sMiss + sBull + sDBull + sBust > 0;
 
       if (hasCounters) {
         // Totaux globaux
         gHitsS += sS;
         gHitsD += sD;
         gHitsT += sT;
         gMiss += sMiss;
         gBull += sBull;
         gDBull += sDBull;
         gBust += sBust;
 
         if (darts > 0) {
           // Darts
           if (minDarts === null || darts < minDarts) minDarts = darts;
           if (maxDarts === null || darts > maxDarts) maxDarts = darts;
 
           // Hits
           if (minHits === null || sHits < minHits) minHits = sHits;
           if (maxHits === null || sHits > maxHits) maxHits = sHits;
 
           // S / D / T
           if (minS === null || sS < minS) minS = sS;
           if (maxS === null || sS > maxS) maxS = sS;
 
           if (minD === null || sD < minD) minD = sD;
           if (maxD === null || sD > maxD) maxD = sD;
 
           if (minT === null || sT < minT) minT = sT;
           if (maxT === null || sT > maxT) maxT = sT;
 
           // Miss / Bull / DBull / Bust
           if (minMiss === null || sMiss < minMiss) minMiss = sMiss;
           if (maxMiss === null || sMiss > maxMiss) maxMiss = sMiss;
 
           if (minBull === null || sBull < minBull) minBull = sBull;
           if (maxBull === null || sBull > maxBull) maxBull = sBull;
 
           if (minDBull === null || sDBull < minDBull) minDBull = sDBull;
           if (maxDBull === null || sDBull > maxDBull) maxDBull = sDBull;
 
           if (minBust === null || sBust < minBust) minBust = sBust;
           if (maxBust === null || sBust > maxBust) maxBust = sBust;
         }
 
         continue;
       }
 
       /* ---------- Fallback depuis dartsDetail (vieux enregistrements) ---------- */
       if (Array.isArray(s.dartsDetail)) {
         for (const d of s.dartsDetail) {
           const v = Number((d as any)?.v) || 0;
           const mult = Number((d as any)?.mult) || 0;
 
           if (v === 0 || mult === 0) {
             gMiss++;
             continue;
           }
 
           if (v === 25 && mult === 2) gDBull++;
           else if (v === 25) gBull++;
 
           if (mult === 1) gHitsS++;
           else if (mult === 2) gHitsD++;
           else if (mult === 3) gHitsT++;
         }
       }
     }
 
     const totalHits = gHitsS + gHitsD + gHitsT;
     const totalThrows = totalHits + gMiss;
 
     const hitsPercent = totalThrows > 0 ? (totalHits / totalThrows) * 100 : 0;
     const simplePercent = totalHits > 0 ? (gHitsS / totalHits) * 100 : 0;
     const doublePercent = totalHits > 0 ? (gHitsD / totalHits) * 100 : 0;
     const triplePercent = totalHits > 0 ? (gHitsT / totalHits) * 100 : 0;
 
  
    /* ---------- Dérivés session ---------- */
    const avgHitsSPerSession =
      totalSessions > 0 ? gHitsS / totalSessions : 0;
    const avgHitsDPerSession =
      totalSessions > 0 ? gHitsD / totalSessions : 0;
    const avgHitsTPerSession =
      totalSessions > 0 ? gHitsT / totalSessions : 0;
    const avgMissPerSession =
      totalSessions > 0 ? gMiss / totalSessions : 0;
    const avgBustPerSession =
      totalSessions > 0 ? gBust / totalSessions : 0;
    const avgBullPerSession =
      totalSessions > 0 ? gBull / totalSessions : 0;
    const avgDBullPerSession =
      totalSessions > 0 ? gDBull / totalSessions : 0;
    const bestAvg3DSession =
      totalSessions > 0 ? Math.max(...filtered.map((x) => x.avg3D || 0)) : 0;  
  
    const pctHitsGlobal = totalThrows > 0 ? hitsPercent : null;
    const pctMissGlobal =
      totalThrows > 0 ? (gMiss / totalThrows) * 100 : null;
    const pctSimpleGlobal =
      totalHits > 0 ? (gHitsS / totalHits) * 100 : null;
    const pctDoubleGlobal =
      totalHits > 0 ? (gHitsD / totalHits) * 100 : null;
    const pctTripleGlobal =
      totalHits > 0 ? (gHitsT / totalHits) * 100 : null;
  
    const totalBullHits = gBull + gDBull;
    // %Bull et %DBull calculés sur le total de darts
    const pctBullGlobal =
      totalDarts > 0 ? (gBull / totalDarts) * 100 : null;

    const pctDBullGlobal =
      totalDarts > 0 ? (gDBull / totalDarts) * 100 : null;
    const pctBustGlobal =
      totalThrows > 0 ? (gBust / totalThrows) * 100 : null;
  
    /* ---------- Normalisation d’une fléchette ---------- */
    function normalizeTrainingDart(raw: any): UIDart | null {
      if (!raw) return null;

      const rawV =
        (raw as any).v ??
        (raw as any).value ??
        (raw as any).segment ??
        (raw as any).s;

      const rawMult =
        (raw as any).mult ??
        (raw as any).m ??
        (raw as any).multiplier ??
        (raw as any).type;

      const vNum = Number(rawV) || 0;

      let mNum: number;
      if (rawMult === "S") mNum = 1;
      else if (rawMult === "D") mNum = 2;
      else if (rawMult === "T") mNum = 3;
      else mNum = Number(rawMult) || 0;

      if (!Number.isFinite(vNum)) return null;
      if (!Number.isFinite(mNum)) mNum = 0;

      return { v: vNum, mult: mNum as 0 | 1 | 2 | 3 };
    }

    /* ---------- Détails fléchettes pour graph + radar ---------- */
    const trainingDartsAll: UIDart[] = React.useMemo(() => {
      const out: UIDart[] = [];
    
      for (const s of filtered) {
        // 1) Cas idéal : on a le détail fléchette par fléchette
        if (Array.isArray(s.dartsDetail) && s.dartsDetail.length) {
          for (const raw of s.dartsDetail) {
            const nd = normalizeTrainingDart(raw);
            if (nd) out.push(nd);
          }
          continue;
        }
    
        // 2) Fallback : on reconstruit depuis bySegment (sessions plus anciennes)
        if (s.bySegment && typeof s.bySegment === "object") {
          for (const [segStr, entry] of Object.entries(s.bySegment)) {
            const seg = Number(segStr);
            if (!Number.isFinite(seg) || seg <= 0) continue;
    
            // entry peut être : nombre, ou {S,D,T}
            let S = 0, D = 0, T = 0;
    
            if (typeof entry === "number") {
              // vieux format = tout en simple
              S = Math.max(0, Math.round(entry));
            } else if (typeof entry === "object") {
              S = Number((entry as any).S) || 0;
              D = Number((entry as any).D) || 0;
              T = Number((entry as any).T) || 0;
            }
    
            // Simple
            for (let i = 0; i < S; i++) {
              out.push({ v: seg, mult: 1 });
            }
            // Double
            for (let i = 0; i < D; i++) {
              out.push({ v: seg, mult: 2 });
            }
            // Triple
            for (let i = 0; i < T; i++) {
              out.push({ v: seg, mult: 3 });
            }
          }
        }
      }

      return out;
    }, [filtered]);
  
    /* ============================================================
       HIT PRÉFÉRÉ (GLOBAL)
       ============================================================ */
       const segmentCount: Record<string, number> = {};
       for (const d of trainingDartsAll) {
      const v = Number((d as any)?.v) || 0;
      if (v <= 0) continue;
      const key = v === 25 ? "25" : String(v);
      segmentCount[key] = (segmentCount[key] || 0) + 1;
    }
  
    let favoriteSegmentKey: string | null = null;
    let favoriteSegmentCount = 0;
  
    for (const [k, c] of Object.entries(segmentCount)) {
      if (c > favoriteSegmentCount) {
        favoriteSegmentCount = c;
        favoriteSegmentKey = k;
      }
    }
  
    let favoriteHitDisplay: string | null = null;
    if (favoriteSegmentKey !== null) {
      favoriteHitDisplay =
        favoriteSegmentKey === "25"
          ? "25 (Bull)"
          : `${favoriteSegmentKey}`;
    }
  
   /* ============================================================
   STACK S/D/T PAR SEGMENT + MISS
   ============================================================ */
// S/D/T par valeur, construits à partir de trainingDartsAll (hits uniquement)
const segSDTMap: Record<string, { S: number; D: number; T: number }> = {};

// Miss = compteur global déjà calculé plus haut
let chartMissCount = gMiss;

for (const d of trainingDartsAll) {
  const v = Number((d as any)?.v) || 0;
  const mult = Number((d as any)?.mult) || 0;

  // On ignore les miss dans trainingDartsAll
  if (v === 0 || mult === 0) {
    continue;
  }

  const key = v === 25 ? "25" : String(v);
  if (!segSDTMap[key]) segSDTMap[key] = { S: 0, D: 0, T: 0 };

  if (mult === 1) segSDTMap[key].S++;
  else if (mult === 2) segSDTMap[key].D++;
  else if (mult === 3) segSDTMap[key].T++;
}

const HITS_SEGMENTS: (number | "MISS")[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
  11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
  25,
  "MISS",
];

const maxStackHits = HITS_SEGMENTS.reduce(
  (max, seg) => {
    if (seg === "MISS") {
      return chartMissCount > max ? chartMissCount : max;
    }
    const data = segSDTMap[String(seg)];
    const tot = data ? data.S + data.D + data.T : 0;
    return tot > max ? tot : max;
  },
  0
);

    // Préférences par type de hit (S / D / T) + segment le moins touché
    let favSimpleKey: string | null = null;
    let favSimpleCount = 0;
    let favDoubleKey: string | null = null;
    let favDoubleCount = 0;
    let favTripleKey: string | null = null;
    let favTripleCount = 0;

    for (const [key, val] of Object.entries(segSDTMap)) {
      if (val.S > favSimpleCount) {
        favSimpleCount = val.S;
        favSimpleKey = key;
      }
      if (val.D > favDoubleCount) {
        favDoubleCount = val.D;
        favDoubleKey = key;
      }
      if (val.T > favTripleCount) {
        favTripleCount = val.T;
        favTripleKey = key;
      }
    }

    let leastHitKey: string | null = null;
    let leastHitCount = Infinity;

    for (const [key, count] of Object.entries(segmentCount)) {
      if (count > 0 && count < leastHitCount) {
        leastHitCount = count;
        leastHitKey = key;
      }
    }

    const labelForSegment = (k: string | null) =>
      k === null ? null : k === "25" ? "25 (Bull)" : k;

    const favoriteSimpleDisplay = labelForSegment(favSimpleKey);
    const favoriteDoubleDisplay = labelForSegment(favDoubleKey);
    const favoriteTripleDisplay = labelForSegment(favTripleKey);
    const leastHitDisplay = labelForSegment(leastHitKey);
  
    /* ============================================================
       Sparkline
       ============================================================ */
    function valueForMetric(
      s: TrainingX01Session,
      m: "darts" | "avg3D" | "pctS" | "pctD" | "pctT" | "BV" | "CO"
    ): number {
      switch (m) {
        case "darts":
          return s.darts;
        case "avg3D":
          return s.avg3D;
        case "pctS": {
          const t = s.hitsS + s.hitsD + s.hitsT;
          return t > 0 ? (s.hitsS / t) * 100 : 0;
        }
        case "pctD": {
          const t = s.hitsS + s.hitsD + s.hitsT;
          return t > 0 ? (s.hitsD / t) * 100 : 0;
        }
        case "pctT": {
          const t = s.hitsS + s.hitsD + s.hitsT;
          return t > 0 ? (s.hitsT / t) * 100 : 0;
        }
        case "BV":
          return s.bestVisit;
        case "CO":
          return s.bestCheckout || 0;
        default:
          return 0;
      }
    }
  
    const sparkSeries = filtered.map((s) => ({
      x: s.date,
      y: valueForMetric(s, metric),
      session: s,
    }));
  
    /* ============================================================
       KPI CARROUSELS (5 BLOCS)
       ============================================================ */
  
    type RawKpiItem =
      | {
          kind: "num";
          label: string;
          raw: number | null;
          format?: (v: number) => string;
          allowZero?: boolean;
        }
      | {
          kind: "text";
          label: string;
          text: string | null;
        };
  
    type KpiDisplayItem = { label: string; value: string };
  
    function finalizeKpiItems(items: RawKpiItem[]): KpiDisplayItem[] {
      const out: KpiDisplayItem[] = [];
  
      for (const it of items) {
        if (it.kind === "num") {
          if (it.raw === null || Number.isNaN(it.raw)) continue;
          if (!it.allowZero && it.raw === 0) continue;
          const fmt = it.format ?? ((v: number) => `${v}`);
          out.push({ label: it.label, value: fmt(it.raw) });
        } else {
          if (!it.text) continue;
          out.push({ label: it.label, value: it.text });
        }
      }
      return out;
    }
  
    /* ---------- Bloc 1 — Doré (Cumul) ---------- */
    const goldItems = finalizeKpiItems([
      { kind: "num", label: "Darts totaux", raw: totalDarts, allowZero: true },
      { kind: "num", label: "Sessions", raw: totalSessions, allowZero: true },
      { kind: "num", label: "Hits S cumulés", raw: gHitsS },
      { kind: "num", label: "Hits D cumulés", raw: gHitsD },
      { kind: "num", label: "Hits T cumulés", raw: gHitsT },
      { kind: "num", label: "Miss cumulés", raw: gMiss },
      { kind: "num", label: "Bull cumulés", raw: gBull },
      { kind: "num", label: "DBull cumulés", raw: gDBull },
      { kind: "num", label: "Bust cumulés", raw: gBust },
    ]);
  
    /* ---------- Bloc 2 — Rose (Moyennes) ---------- */
    const pinkItems = finalizeKpiItems([
      {
        kind: "num",
        label: "AVG3D (période)",
        raw: totalSessions > 0 ? globalAvg3D : null,
        format: (v) => v.toFixed(1),
      },
      {
        kind: "num",
        label: "Moy.1D (période)",
        raw: totalSessions > 0 ? globalAvg1D : null,
        format: (v) => v.toFixed(2),
      },
      {
        kind: "num",
        label: "Darts / session",
        raw: totalSessions > 0 ? avgDarts : null,
        format: (v) => v.toFixed(1),
      },
      {
        kind: "num",
        label: "Hits S / session",
        raw: totalSessions > 0 ? avgHitsSPerSession : null,
        format: (v) => v.toFixed(1),
      },
      {
        kind: "num",
        label: "Hits D / session",
        raw: totalSessions > 0 ? avgHitsDPerSession : null,
        format: (v) => v.toFixed(1),
      },
      {
        kind: "num",
        label: "Hits T / session",
        raw: totalSessions > 0 ? avgHitsTPerSession : null,
        format: (v) => v.toFixed(1),
      },
      {
        kind: "num",
        label: "Miss / session",
        raw: totalSessions > 0 ? avgMissPerSession : null,
        format: (v) => v.toFixed(1),
      },
      {
        kind: "num",
        label: "Bust / session",
        raw: totalSessions > 0 ? avgBustPerSession : null,
        format: (v) => v.toFixed(1),
      },
      {
        kind: "num",
        label: "Bull / session",
        raw: totalSessions > 0 ? avgBullPerSession : null,
        format: (v) => v.toFixed(1),
      },
      {
        kind: "num",
        label: "DBull / session",
        raw: totalSessions > 0 ? avgDBullPerSession : null,
        format: (v) => v.toFixed(1),
      },
    ]);
  
    /* ---------- Bloc 3 — Bleu (Records + Hit préféré) ---------- */
    const blueItems = finalizeKpiItems([
      {
        kind: "text",
        label: "Hit préféré (global)",
        text: favoriteHitDisplay
          ? `${favoriteHitDisplay}`
          : null,
      },
      { kind: "num", label: "Best Visit (session)", raw: bestVisit },
      {
        kind: "num",
        label: "Best Checkout (session)",
        raw: bestCheckout > 0 ? bestCheckout : null,
      },
      {
        kind: "num",
        label: "Miss min / session",
        raw: minMiss,
        allowZero: true,
      },
      {
        kind: "num",
        label: "Miss max / session",
        raw: maxMiss,
      },
      {
        kind: "num",
        label: "Bust min / session",
        raw: minBust,
        allowZero: true,
      },
      {
        kind: "num",
        label: "Bust max / session",
        raw: maxBust,
      },
    ]);
  
    /* ---------- Bloc 4 — Vert clair (pourcentages généraux) ---------- */
    const green1Items = finalizeKpiItems([
      {
        kind: "num",
        label: "%Hits global",
        raw: pctHitsGlobal,
        format: (v) => `${v.toFixed(1)}%`,
      },
      {
        kind: "num",
        label: "%Miss",
        raw: pctMissGlobal,
        format: (v) => `${v.toFixed(1)}%`,
      },
      {
        kind: "num",
        label: "%S",
        raw: pctSimpleGlobal,
        format: (v) => `${v.toFixed(1)}%`,
      },
      {
        kind: "num",
        label: "%D",
        raw: pctDoubleGlobal,
        format: (v) => `${v.toFixed(1)}%`,
      },
      {
        kind: "num",
        label: "%T",
        raw: pctTripleGlobal,
        format: (v) => `${v.toFixed(1)}%`,
      },
      {
        kind: "num",
        label: "%Bull (Bull+DBull)",
        raw: pctBullGlobal,
        format: (v) => `${v.toFixed(1)}%`,
      },
      {
        kind: "num",
        label: "%DBull (Bull+DBull)",
        raw: pctDBullGlobal,
        format: (v) => `${v.toFixed(1)}%`,
      },
    ]);
  
    /* ---------- Bloc 5 — Vert clair (BV / CO + dérivés) ---------- */
    const green2Items = finalizeKpiItems([
      { kind: "num", label: "Best Visit", raw: bestVisit },
      {
        kind: "num",
        label: "Best Checkout",
        raw: bestCheckout > 0 ? bestCheckout : null,
      },
      {
        kind: "num",
        label: "AVG3D (période)",
        raw: totalSessions > 0 ? globalAvg3D : null,
        format: (v) => v.toFixed(1),
      },
      {
        kind: "num",
        label: "%Hits global",
        raw: pctHitsGlobal,
        format: (v) => `${v.toFixed(1)}%`,
      },
      {
        kind: "num",
        label: "%T (global)",
        raw: pctTripleGlobal,
        format: (v) => `${v.toFixed(1)}%`,
      },
    ]);
  
    const hasAnyKpi =
      goldItems.length ||
      pinkItems.length ||
      blueItems.length ||
      green1Items.length ||
      green2Items.length;
  
    /* ---------- Animation du carrousel ---------- */
    const [ticker, setTicker] = React.useState(0);
    React.useEffect(() => {
      if (!hasAnyKpi) return;
      const id = window.setInterval(() => {
        setTicker((t) => t + 1);
      }, 4000);
      return () => window.clearInterval(id);
    }, [hasAnyKpi, filtered.length]);
  
    const currentGold =
      goldItems.length > 0
        ? goldItems[ticker % goldItems.length]
        : null;
    const currentPink =
      pinkItems.length > 0
        ? pinkItems[ticker % pinkItems.length]
        : null;
    const currentBlue =
      blueItems.length > 0
        ? blueItems[ticker % blueItems.length]
        : null;
    const currentGreen1 =
      green1Items.length > 0
        ? green1Items[ticker % green1Items.length]
        : null;
    const currentGreen2 =
      green2Items.length > 0
        ? green2Items[ticker % green2Items.length]
        : null;
  
    /* ---------- Styles KPI ---------- */
    const baseKpiBox: React.CSSProperties = {
      borderRadius: 22,
      padding: 10,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",      // ← centrage horizontal
      justifyContent: "center",  // ← centrage vertical
      textAlign: "center",       // ← centrage du texte
      gap: 4,
      background: "linear-gradient(180deg,#15171B,#101115)",
      minHeight: 78,
    };
  
    const makeKpiBox = (accent: string): React.CSSProperties => ({
      ...baseKpiBox,
      border: `1px solid ${accent}`,
      boxShadow: `0 0 0 1px ${accent}33, 0 0 14px ${accent}88, 0 0 28px ${accent}55`,
      background:
        "radial-gradient(circle at 0% 0%, " +
        accent +
        "26 0, transparent 55%), linear-gradient(180deg,#15171B,#101115)",
    });
  
    const kpiLabel: React.CSSProperties = {
      fontSize: 10,
      color: T.text70,
      textTransform: "uppercase",
      letterSpacing: 0.6,
    };
  
    const kpiSub: React.CSSProperties = {
      fontSize: 11,
      color: T.text70,
    };
  
    const statRowBox: React.CSSProperties = {
      display: "flex",
      justifyContent: "space-between",
      fontSize: 13,
      padding: "6px 0",
      borderTop: `1px solid rgba(255,255,255,.06)`,
    };
  
    const metricPill: React.CSSProperties = {
      padding: "4px 10px",
      borderRadius: 999,
      fontSize: 11,
      border: "1px solid rgba(255,255,255,.18)",
      background: "rgba(0,0,0,.45)",
      cursor: "pointer",
    };
  
    /* ---------- Pagination sessions ---------- */
    React.useEffect(() => {
      setPage(1);
    }, [range, sessions.length]);
  
    const pageSize = 10;
    const totalPages =
      totalSessions > 0
        ? Math.max(1, Math.ceil(totalSessions / pageSize))
        : 1;
  
    const reversedSessions = filtered.slice().reverse();
  
    const pagedSessions = reversedSessions.slice(
      (page - 1) * pageSize,
      page * pageSize
    );

        /* ---------- Résumé période (profil joueur Training X01) ---------- */
        let summaryTitle = "Mots du Coach";
        const summaryLines: string[] = [];
    
        if (totalSessions === 0) {
          summaryLines.push("Aucune session sur la période sélectionnée.");
        } else {
          // 1) Scoring global (Moy.3D)
          if (globalAvg3D >= 70) {
            summaryLines.push(
              "Très gros scoring global, avec un AVG3D élevé sur la période."
            );
          } else if (globalAvg3D >= 60) {
            summaryLines.push(
              "Scoring solide avec un AVG3D correct et régulier."
            );
          } else if (globalAvg3D >= 50) {
            summaryLines.push(
              "Scoring en progression, objectif : stabiliser l’AVG3D au-dessus de 60."
            );
          } else {
            summaryLines.push(
              "Scoring encore irrégulier, l’objectif est de stabiliser les visites et les scores moyens."
            );
          }
    
          // 2) Profil S / D / T (agressivité)
          if (pctTripleGlobal !== null && pctTripleGlobal >= 20) {
            summaryLines.push(
              "Fort volume de triples, jeu très offensif sur les segments T."
            );
          } else if (pctTripleGlobal !== null && pctTripleGlobal >= 10) {
            summaryLines.push(
              "Les triples commencent à bien rentrer, volume intéressant sur les T."
            );
          } else {
            summaryLines.push(
              "Peu de triples sur la période, axe de travail possible sur les segments T."
            );
          }
    
          // 3) Sécurité : Miss
          if (pctMissGlobal !== null) {
            if (pctMissGlobal <= 20) {
              summaryLines.push(
                "Taux de miss maîtrisé, bonne sécurité générale au tir."
              );
            } else if (pctMissGlobal <= 35) {
              summaryLines.push(
                "Taux de miss moyen, encore perfectible pour gagner en régularité."
              );
            } else {
              summaryLines.push(
                "Taux de miss élevé, priorité à la régularité et au contrôle des lancers."
              );
            }
          }
    
          // 4) Busts : gestion des fins
          if (avgBustPerSession > 0) {
            if (avgBustPerSession <= 1) {
              summaryLines.push(
                "Les busts restent rares, gestion des fins de legs plutôt propre."
              );
            } else if (avgBustPerSession <= 3) {
              summaryLines.push(
                "Quelques busts par session, attention aux fins de legs et aux calculs de checkout."
              );
            } else {
              summaryLines.push(
                "Beaucoup de busts sur la période, le travail sur les fins de legs et les checkouts est prioritaire."
              );
            }
          }
    
          // 5) Zone centrale : Bull / DBull
          const totalBullHits = gBull + gDBull;
          if (totalBullHits > 0) {
            if (pctDBullGlobal !== null && pctDBullGlobal >= 40) {
              summaryLines.push(
                "Très bon ratio DBull dans la zone centrale, excellente précision au centre."
              );
            } else if (pctBullGlobal !== null) {
              summaryLines.push(
                "Zone Bull utilisée régulièrement, précision correcte dans l’axe central."
              );
            }
          }
        }    
  
    /* ============================================================
       RENDER
       ============================================================ */
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>

      {/* ============================================================
          FILTRES JOUR / SEMAINE / MOIS / ANNÉE / TOTAL
          ============================================================ */}
      {/* FILTRES J/S/M/A/ALL — TITRE CENTRÉ, BOUTONS SUR UNE LIGNE SÉPARÉE */}
<div style={{ ...card, padding: 14, textAlign: "center" }}>
  
  {/* Titre centré */}
  <div
  style={{
    ...goldNeon,
    fontSize: 18,
    marginBottom: 10,
    textAlign: "center",
  }}
>
  TRAINING X01
</div>

  {/* Ligne unique de boutons */}
  <div
    style={{
      display: "flex",
      flexDirection: "row",
      justifyContent: "center",
      gap: 6,
      flexWrap: "nowrap",        // ❗ force une seule ligne
      transform: "scale(0.92)",  // ❗ légèrement plus petit
      transformOrigin: "center",
    }}
  >
    {(["day", "week", "month", "year", "all"] as TimeRange[]).map(
      (r) => (
        <GoldPill
          key={r}
          active={range === r}
          onClick={() => setRange(r)}
          style={{
            padding: "4px 12px",
            fontSize: 11,
            minWidth: "unset",
            whiteSpace: "nowrap",
          }}
        >
          {r === "day" && "Jour"}
          {r === "week" && "Semaine"}
          {r === "month" && "Mois"}
          {r === "year" && "Année"}
          {r === "all" && "All"}
        </GoldPill>
      )
    )}
  </div>

</div>

<MssSectionTabs tabs={[{id:"overview",label:"Synthèse",icon:"stats"},{id:"details",label:"Détails",icon:"profiles"},{id:"progress",label:"Progrès",icon:"live"},{id:"hits",label:"Impacts",icon:"games"},{id:"sessions",label:"Séances",icon:"agenda"}]} active={detailView} onChange={setDetailView} ariaLabel="Statistiques X01" />
{detailView === "overview" && <>
{/* ZONE KPI — 5 BLOCS AVEC DÉFILEMENT AUTO (2 LIGNES) */}
{totalSessions > 0 && hasAnyKpi && (
  <div
    style={{
      display: "flex",
      flexDirection: "column",
      gap: 8,
    }}
  >
    {/* ---------- LIGNE 1 : CUMUL (BLEU) + MOYENNES (ROSE) ---------- */}
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: 10,
      }}
    >
      {/* 🔵 CUMUL */}
      <div style={makeKpiBox("#47B5FF")}>
        <div style={{ ...kpiLabel, color: "#47B5FF" }}>CUMUL</div>
        {currentGold ? (
          <>
            <div style={kpiSub}>{currentGold.label}</div>
            <div
              style={{
                fontSize: 18,
                fontWeight: 800,
                color: "#47B5FF",
              }}
            >
              {currentGold.value}
            </div>
          </>
        ) : (
          <div style={kpiSub}>Aucune donnée</div>
        )}
      </div>

      {/* 🌸 MOYENNES */}
      <div style={makeKpiBox("#FF6FB5")}>
        <div style={{ ...kpiLabel, color: "#FF6FB5" }}>MOYENNES</div>
        {currentPink ? (
          <>
            <div style={kpiSub}>{currentPink.label}</div>
            <div
              style={{
                fontSize: 18,
                fontWeight: 800,
                color: "#FFB8DE",
              }}
            >
              {currentPink.value}
            </div>
          </>
        ) : (
          <div style={kpiSub}>Aucune donnée</div>
        )}
      </div>
    </div>

    {/* ---------- LIGNE 2 : RECORDS (OR) + POURCENTAGES (VERT) + BV/CO (VERT) ---------- */}
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr 1fr",
        gap: 10,
      }}
    >
      {/* 🟡 RECORDS */}
      <div style={makeKpiBox(T.gold)}>
        <div style={{ ...kpiLabel, color: T.gold }}>RECORDS</div>
        {currentBlue ? (
          <>
            <div style={kpiSub}>{currentBlue.label}</div>
            <div
              style={{
                fontSize: 18,
                fontWeight: 800,
                color: T.gold,
              }}
            >
              {currentBlue.value}
            </div>
          </>
        ) : (
          <div style={kpiSub}>Aucune donnée</div>
        )}
      </div>

      {/* 🟩 POURCENTAGES */}
      <div style={makeKpiBox("#7CFF9A")}>
        <div style={{ ...kpiLabel, color: "#7CFF9A" }}>POURCENTAGES</div>
        {currentGreen1 ? (
          <>
            <div style={kpiSub}>{currentGreen1.label}</div>
            <div
              style={{
                fontSize: 18,
                fontWeight: 800,
                color: "#E5FFEF",
              }}
            >
              {currentGreen1.value}
            </div>
          </>
        ) : (
          <div style={kpiSub}>Aucune donnée</div>
        )}
      </div>

      {/* 🟩 BV / CO */}
      <div style={makeKpiBox("#7CFF9A")}>
        <div style={{ ...kpiLabel, color: "#7CFF9A" }}>% / BV / CO</div>
        {currentGreen2 ? (
          <>
            <div style={kpiSub}>{currentGreen2.label}</div>
            <div
              style={{
                fontSize: 18,
                fontWeight: 800,
                color: "#E5FFEF",
              }}
            >
              {currentGreen2.value}
            </div>
          </>
        ) : (
          <div style={kpiSub}>Aucune donnée</div>
        )}
      </div>
    </div>
  </div>
)}

{/* ============================================================
    RÉSUMÉ DE LA PÉRIODE — Sessions
   ============================================================ */}
<div
  style={{
    borderRadius: 20,
    padding: "12px 14px",
    marginBottom: 3,     // marge réduite vers Stats détaillées
    marginTop: 15,       // marge augmentée vers les KPI
    background: "linear-gradient(180deg,#18181A,#0F0F11)",
    border: "1px solid rgba(255,255,255,.12)",
    boxShadow: "0 6px 18px rgba(0,0,0,.55)",
  }}
>
  <div
    style={{
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      fontSize: 13,
      fontWeight: 700,
      color: T.gold,
    }}
  >
    <span>Session</span>

    <span
      style={{
        fontWeight: 900,
        fontSize: 15,
        color: T.gold,
        textShadow:
          "0 0 6px rgba(246,194,86,.9), 0 0 14px rgba(246,194,86,.55)",
      }}
    >
      {totalSessions}
    </span>
  </div>
</div>

</>}
{detailView === "details" && <>
      {/* ============================================================
          STATS DÉTAILLÉES — style bronze/doré (NOUVELLE VERSION)
          ============================================================ */}
      <div
        style={{
          borderRadius: 26,
          padding: 16,
          background: "linear-gradient(180deg,#141416,#0E0F12)",
          border: "1px solid rgba(255,255,255,.14)",
          boxShadow: "0 12px 26px rgba(0,0,0,.65)",
        }}
      >
        <div
  style={{
    fontSize: 14,
    fontWeight: 900,
    textTransform: "uppercase",
    color: T.gold,
    textShadow:
      "0 0 8px rgba(246,194,86,.9), 0 0 16px rgba(246,194,86,.45)",
    letterSpacing: 0.8,
    marginBottom: 10,
    textAlign: "center",
  }}
>
  Stats détaillées (période)
</div>

        {totalSessions === 0 ? (
          <div style={{ fontSize: 12, color: T.text70, textAlign: "center" }}>
            Aucune session de training enregistrée sur la période sélectionnée.
          </div>
        ) : (
          <>
            {/* Helpers locaux */}
            {(() => {
              const fmtRange = (min: number | null, max: number | null) => {
                if (min === null && max === null) return "—";
                if (min === null) return `— / ${max}`;
                if (max === null) return `${min} / —`;
                if (min === max) return `${min}`;
                return `${min} / ${max}`;
              };

              const fmtPercent = (v: number | null) =>
                v === null ? "—" : `${v.toFixed(1)}%`;

                            /* =======================
                 1) TABLEAU PRINCIPAL
                 ======================= */
                 const rows = [
                  {
                    label: "Darts",
                    range: fmtRange(minDarts, maxDarts),
                    total: totalDarts,
                    pct: "", // ✅ colonne % vide pour Darts
                  },
                  {
                    label: "Hits",
                    range: fmtRange(minHits, maxHits),
                    total: totalHits,
                    pct: fmtPercent(totalThrows > 0 ? hitsPercent : null),
                  },
                  {
                    label: "Miss",
                    range: fmtRange(minMiss, maxMiss),
                    total: gMiss,
                    pct: fmtPercent(pctMissGlobal),
                  },
                  {
                    label: "S",
                    range: fmtRange(minS, maxS),
                    total: gHitsS,
                    pct: fmtPercent(pctSimpleGlobal),
                  },
                  {
                    label: "D",
                    range: fmtRange(minD, maxD),
                    total: gHitsD,
                    pct: fmtPercent(pctDoubleGlobal),
                  },
                  {
                    label: "T",
                    range: fmtRange(minT, maxT),
                    total: gHitsT,
                    pct: fmtPercent(pctTripleGlobal),
                  },
                  {
                    label: "Bull",
                    range: fmtRange(minBull, maxBull),
                    total: gBull,
                    pct: fmtPercent(pctBullGlobal),
                  },
                  {
                    label: "DBull",
                    range: fmtRange(minDBull, maxDBull),
                    total: gDBull,
                    pct: fmtPercent(pctDBullGlobal),
                  },
                  {
                    label: "Bust",
                    range: fmtRange(minBust, maxBust),
                    total: gBust,
                    pct: fmtPercent(pctBustGlobal),
                  },
                ];
  
                return (
                  <>
                    {/* En-têtes des colonnes */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1.1fr 1.4fr 1.1fr 0.9fr",
                        fontSize: 11,
                        paddingBottom: 4,
                        borderBottom: "1px solid rgba(246,194,86,.45)",
                        marginBottom: 4,
                      }}
                    >
                      {/* Colonne label — sans texte "Intitulé" */}
                      <div />
  
                      {/* Colonne Session avec saut de ligne */}
                      <div
                        style={{
                          textAlign: "center",
                          color: T.text70,
                          display: "flex",
                          flexDirection: "column",
                          lineHeight: 1.1,
                        }}
                      >
                        <span>Session</span>
                        <span style={{ fontSize: 10 }}>min / max</span>
                      </div>
  
                      {/* Colonne Total */}
                      <div
                        style={{
                          textAlign: "center",
                          color: T.text70,
                        }}
                      >
                        Total
                      </div>
  
                      {/* Colonne % */}
                      <div
                        style={{
                          textAlign: "right",
                          color: T.text70,
                        }}
                      >
                        %
                      </div>
                    </div>
  
                    {/* Lignes */}
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 2,
                      }}
                    >
                      {rows.map((r) => (
                        <div
                          key={r.label}
                          style={{
                            display: "grid",
                            gridTemplateColumns: "1.1fr 1.4fr 1.1fr 0.9fr",
                            fontSize: 11,
                            padding: "4px 0",
                            borderBottom:
                              "1px solid rgba(246,194,86,.18)",
                          }}
                        >
                          <div style={{ color: T.text70 }}>{r.label}</div>
                          <div
                            style={{
                              textAlign: "center",
                              fontWeight: 600,
                            }}
                          >
                            {r.range}
                          </div>
                          <div
                            style={{
                              textAlign: "center",
                              fontWeight: 600,
                            }}
                          >
                            {r.total}
                          </div>
                          <div
                            style={{
                              textAlign: "right",
                              fontWeight: 600,
                            }}
                          >
                            {r.pct}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                );
            })()}

            {/* =======================
    2) MOYENNES — ROSE
   ======================= */}
<div
  style={{
    marginTop: 12,
    paddingTop: 10,
    borderTop: "1px solid rgba(246,194,86,.45)",
  }}
>
  <div
    style={{
      fontSize: 12,
      fontWeight: 800,
      color: "#FF6FB5", // ROSE
      textTransform: "uppercase",
      letterSpacing: 0.6,
      marginBottom: 6,
      textAlign: "center",
    }}
  >
    Moyennes
  </div>

  <div
    style={{
      display: "flex",
      justifyContent: "space-around",
      textAlign: "center",
      gap: 8,
    }}
  >
    <div>
      <div style={{ fontSize: 11, color: T.text70, marginBottom: 2 }}>
        Moy.1D
      </div>
      <div
        style={{
          fontWeight: 900,
          fontSize: 17,
          color: "#FFB8DE",
          textShadow:
            "0 0 10px rgba(255,135,200,.8), 0 0 20px rgba(255,135,200,.4)",
        }}
      >
        {globalAvg1D.toFixed(2)}
      </div>
    </div>

    <div>
      <div style={{ fontSize: 11, color: T.text70, marginBottom: 2 }}>
        AVG3D
      </div>
      <div
        style={{
          fontWeight: 900,
          fontSize: 17,
          color: "#FFB8DE",
          textShadow:
            "0 0 10px rgba(255,135,200,.8), 0 0 20px rgba(255,135,200,.4)",
        }}
      >
        {globalAvg3D.toFixed(1)}
      </div>
    </div>

    <div>
      <div style={{ fontSize: 11, color: T.text70, marginBottom: 2 }}>
        Best Moy./S
      </div>
      <div
        style={{
          fontWeight: 900,
          fontSize: 17,
          color: "#FFB8DE",
          textShadow:
            "0 0 10px rgba(255,135,200,.8), 0 0 20px rgba(255,135,200,.4)",
        }}
      >
        {bestAvg3DSession.toFixed(1)}
      </div>
    </div>
  </div>
</div>


  {/* =======================
    3) RECORDS — VERT
   ======================= */}
<div
  style={{
    marginTop: 12,
    paddingTop: 10,
    borderTop: "1px solid rgba(246,194,86,.45)",
  }}
>
  <div
    style={{
      fontSize: 12,
      fontWeight: 800,
      color: "#7CFF9A", // VERT
      textTransform: "uppercase",
      letterSpacing: 0.6,
      marginBottom: 6,
      textAlign: "center",
    }}
  >
    Records
  </div>

  <div
    style={{
      display: "flex",
      justifyContent: "space-around",
      textAlign: "center",
      gap: 8,
      paddingBottom: 6,
    }}
  >
    <div>
      <div style={{ color: T.text70, marginBottom: 2 }}>Best Visit</div>
      <div
        style={{
          fontWeight: 900,
          fontSize: 17,
          color: "#B2FFD0",
          textShadow:
            "0 0 10px rgba(100,255,180,.7), 0 0 20px rgba(100,255,180,.4)",
        }}
      >
        {bestVisit}
      </div>
    </div>

    <div>
      <div style={{ color: T.text70, marginBottom: 2 }}>Best CO</div>
      <div
        style={{
          fontWeight: 900,
          fontSize: 17,
          color: "#B2FFD0",
          textShadow:
            "0 0 10px rgba(100,255,180,.7), 0 0 20px rgba(100,255,180,.4)",
        }}
      >
        {bestCheckout || 0}
      </div>
    </div>
  </div>
</div>

{/* =======================
    FAVORIS — BLEU
   ======================= */}
<div
  style={{
    marginTop: 12,
    paddingTop: 10,
    borderTop: "1px solid rgba(246,194,86,.45)",
  }}
>
  <div
    style={{
      fontSize: 12,
      fontWeight: 800,
      color: "#47B5FF", // BLEU
      textTransform: "uppercase",
      letterSpacing: 0.6,
      marginBottom: 6,
      textAlign: "center",
    }}
  >
    Favoris
  </div>

  <div
    style={{
      display: "flex",
      justifyContent: "space-around",
      textAlign: "center",
      gap: 8,
      marginBottom: 2,
    }}
  >
    <div>
      <div style={{ color: T.text70, marginBottom: 2 }}>S</div>
      <div
        style={{
          fontWeight: 900,
          fontSize: 17,
          color: "#A6D4FF",
          textShadow:
            "0 0 10px rgba(100,160,255,.8), 0 0 20px rgba(100,160,255,.45)",
        }}
      >
        {favoriteSimpleDisplay ?? "—"}
      </div>
    </div>

    <div>
      <div style={{ color: T.text70, marginBottom: 2 }}>D</div>
      <div
        style={{
          fontWeight: 900,
          fontSize: 17,
          color: "#A6D4FF",
          textShadow:
            "0 0 10px rgba(100,160,255,.8), 0 0 20px rgba(100,160,255,.45)",
        }}
      >
        {favoriteDoubleDisplay ?? "—"}
      </div>
    </div>

    <div>
      <div style={{ color: T.text70, marginBottom: 2 }}>T</div>
      <div
        style={{
          fontWeight: 900,
          fontSize: 17,
          color: "#A6D4FF",
          textShadow:
            "0 0 10px rgba(100,160,255,.8), 0 0 20px rgba(100,160,255,.45)",
        }}
      >
        {favoriteTripleDisplay ?? "—"}
      </div>
    </div>
  </div>
</div>

          </>
        )}
      </div>

      {/* ------ 4) Résumé texte de la période ------ */}
      <div
          style={{
            marginTop: 12,
            paddingTop: 10,
            borderTop: "1px solid rgba(246,194,86,.35)",
            fontSize: 11,
            color: T.text70,
            lineHeight: 1.45,
          }}
        >
          <div
            style={{
              fontWeight: 700,
              marginBottom: 4,
              color: T.gold,
            }}
          >
            {summaryTitle}
          </div>

          {summaryLines.length ? (
            <ul
              style={{
                margin: 0,
                paddingLeft: 16,
                listStyleType: "disc",
              }}
            >
              {summaryLines.map((line, idx) => (
                <li key={idx} style={{ marginBottom: 2 }}>
                  {line}
                </li>
              ))}
            </ul>
          ) : (
            <div>
              Aucune donnée exploitable sur la période sélectionnée.
            </div>
          )}
        </div>

      </>}
{detailView === "progress" && <>
{/* ============================================================
    SPARKLINE + PANNEAU DÉROULANT
    ============================================================ */}
<div style={card}>
  {/* Titre */}
  <div
    style={{
      display: "flex",
      justifyContent: "space-between",
      gap: 8,
      alignItems: "center",
      marginBottom: 8,
    }}
  >
    <div
      style={{
        fontSize: 13,
        fontWeight: 800,
        textTransform: "uppercase",
        color: T.gold,
        textShadow:
          "0 0 6px rgba(246,194,86,.9), 0 0 14px rgba(246,194,86,.45)",
        letterSpacing: 0.8,
      }}
    >
      Progression
    </div>
  </div>

  {/* Layout Sparkline + liste */}
  <div
    style={{
      display: "grid",
      gridTemplateColumns: "2fr minmax(120px,1.1fr)",
      gap: 10,
      alignItems: "stretch",
    }}
  >
    {/* Sparkline */}
    <div style={{ display: "flex", alignItems: "center" }}>
      {sparkSeries.length ? (
        <SparklinePro
          points={sparkSeries.map((p) => ({ x: p.x, y: p.y }))}
          height={64}
        />
      ) : (
        <div style={{ fontSize: 12, color: T.text70 }}>
          Aucune session sur la période.
        </div>
      )}
    </div>

    {/* Liste déroulante des points */}
    <div
      style={{
        fontSize: 11,
        color: T.text70,
        maxHeight: 90,
        overflowY: "auto",
        paddingLeft: 4,
        borderLeft: "1px solid rgba(255,255,255,.12)",
      }}
    >
      {sparkSeries
        .slice()
        .reverse()
        .map((p, i) => (
          <div
            key={i}
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "2px 0",
              gap: 6,
            }}
          >
            <span style={{ whiteSpace: "nowrap" }}>
              {formatShortDate(p.session.date)}
            </span>
            <span style={{ fontWeight: 700, color: T.gold }}>
              {p.y.toFixed(1)}
            </span>
          </div>
        ))}
    </div>
  </div>

  {/* Sélecteur de métrique */}
  <div
    style={{
      marginTop: 8,
      display: "flex",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: 8,
    }}
  >
    <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
      {(
        [
          ["darts", "Darts"],
          ["avg3D", "3D"],
          ["pctS", "%S"],
          ["pctD", "%D"],
          ["pctT", "%T"],
          ["BV", "BV"],
          ["CO", "CO"],
        ] as const
      ).map(([k, lbl]) => (
        <button
          key={k}
          onClick={() => setMetric(k)}
          style={{
            ...metricPill,
            borderColor: metric === k ? T.gold : "rgba(255,255,255,.18)",
            color: metric === k ? T.gold : T.text70,
          }}
        >
          {lbl}
        </button>
      ))}
    </div>
  </div>
</div>

     </>}
{detailView === "hits" && <>
{/* ============================================================
    RADAR HITS
    ============================================================ */}
<div style={card}>
  <div
    style={{
      fontSize: 13,
      fontWeight: 800,
      textTransform: "uppercase",
      color: T.gold,
      textShadow:
        "0 0 6px rgba(246,194,86,.9), 0 0 14px rgba(246,194,86,.45)",
      letterSpacing: 0.8,
      marginBottom: 6,
    }}
  >
    RADAR HITS (TEST)
  </div>

  {trainingDartsAll.length ? (
  <React.Suspense fallback={<LazyFallback label="Chargement du radar…" />}>
    <TrainingRadar darts={trainingDartsAll} />
  </React.Suspense>
) : (
  <div style={{ fontSize: 12, color: T.text70 }}>
    Aucune fléchette enregistrée sur la période.
  </div>
  )}
</div>

{/* ============================================================
    GRAPHIQUE EN BÂTONS : HITS PAR SEGMENT (2 LIGNES CUSTOM ORDER)
    ============================================================ */}
<div style={card}>
  <div
    style={{
      fontSize: 13,
      fontWeight: 700,
      color: T.gold,
      marginBottom: 6,
      textTransform: "uppercase",
      letterSpacing: 0.6,
      textShadow: "0 0 6px rgba(246,194,86,.6)",
    }}
  >
    Hits par segment
  </div>

  {trainingDartsAll.length ? (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        background: "linear-gradient(180deg,#15171B,#0C0D10)",
        padding: "12px 6px",
        borderRadius: 12,
      }}
    >
      {/* ORDRE EXACT demandé */}
      {[
        ["MISS", 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], // Ligne 1
        [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 25], // Ligne 2
      ].map((rowSegs, rowIndex) => (
        <div
          key={rowIndex}
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            gap: 4,
            height: 120,
          }}
        >
          {rowSegs.map((seg) => {
            // MISS
            if (seg === "MISS") {
              const count = chartMissCount;
              const hPct =
                maxStackHits > 0 ? (count / maxStackHits) * 100 : 0;
              return (
                <div
                  key="MISS"
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "flex-end",
                    gap: 3,
                    height: "100%", // ✅ important
                  }}
                >
                  <div
                    style={{
                      width: 10,
                      borderRadius: 999,
                      background: "#FF4B4B",
                      boxShadow: count
                        ? "0 0 6px rgba(255,75,75,0.85)"
                        : "none",
                      height: count
                        ? `${Math.max(10, hPct)}%`
                        : 4,
                      opacity: count ? 1 : 0.18,
                    }}
                  />
                  <div
                    style={{
                      fontSize: 8,
                      color: T.text70,
                    }}
                  >
                    M
                  </div>
                </div>
              );
            }

            // SEGMENTS 1–20 + 25
            const key = String(seg);
            const data = segSDTMap[key] || { S: 0, D: 0, T: 0 };
            const total = data.S + data.D + data.T;

            const hPct =
              maxStackHits > 0 ? (total / maxStackHits) * 100 : 0;

            const baseHeight = total ? Math.max(10, hPct) : 4;

            const totalForRatio = total > 0 ? total : 1;

            const hS =
              total > 0
                ? Math.max(2, (data.S / totalForRatio) * baseHeight)
                : 0;

            const hD =
              total > 0
                ? Math.max(2, (data.D / totalForRatio) * baseHeight)
                : 0;

            const hT =
              total > 0
                ? Math.max(2, (data.T / totalForRatio) * baseHeight)
                : 0;

            return (
              <div
                key={seg}
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "flex-end",
                  gap: 3,
                  height: "100%", // ✅ important
                }}
              >
                <div
                  style={{
                    width: 12,
                    borderRadius: 999,
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column-reverse",
                    opacity: total ? 1 : 0.18,
                    boxShadow: total
                      ? "0 0 6px rgba(255,255,255,0.15)"
                      : "none",
                    height: total ? `${baseHeight}%` : 4,
                  }}
                >
                  {data.S > 0 && (
                    <div
                      style={{
                        height: `${hS}%`,
                        background: T.gold, // SIMPLE doré
                      }}
                    />
                  )}
                  {data.D > 0 && (
                    <div
                      style={{
                        height: `${hD}%`,
                        background: "#007A88", // DOUBLE bleu pétrole
                      }}
                    />
                  )}
                  {data.T > 0 && (
                    <div
                      style={{
                        height: `${hT}%`,
                        background: "#A259FF", // TRIPLE violet
                      }}
                    />
                  )}
                </div>

                {/* Label segment */}
                <div
                  style={{
                    fontSize: 8,
                    color: T.text70,
                  }}
                >
                  {seg === 25 ? "25" : seg}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  ) : (
    <div style={{ fontSize: 12, color: T.text70 }}>
      Aucune fléchette enregistrée sur la période.
    </div>
  )}
</div>

              </>}
{detailView === "sessions" && <>
{/* ============================================================
          LISTE DES DERNIÈRES SESSIONS + PAGINATION
          ============================================================ */}
      <div style={card}>
      <div
  style={{
    ...goldNeon,
    fontSize: 13,
    marginBottom: 6,
  }}
>
  DERNIÈRES SESSIONS
</div>

        {filtered.length === 0 && (
          <div style={{ fontSize: 12, color: T.text70 }}>
            Aucune session de training enregistrée pour l’instant.
          </div>
        )}

        {/* Sessions affichées 10 par page */}
        {pagedSessions.map((s) => (
          <div
            key={s.id}
            style={{
              marginTop: 6,
              padding: 8,
              borderRadius: 12,
              background: "rgba(0,0,0,.45)",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                color: T.text70,
                fontSize: 12,
              }}
            >
              <span>{formatShortDate(s.date)}</span>
              <span style={{ fontWeight: 700 }}>
                {s.avg3D.toFixed(1)} AVG3D
              </span>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 6,
                color: T.text70,
                fontSize: 12,
              }}
            >
              <div>
                <span>{s.darts} darts</span>
                <span>
                  {" "}
                  · BV {s.bestVisit}
                  {s.bestCheckout ? ` · CO ${s.bestCheckout}` : ""}
                </span>
              </div>

              {/* Petit bouton Détails à droite */}
              <button
                onClick={() => setSelected(s)}
                style={{
                  padding: "4px 10px",
                  borderRadius: 999,
                  border: "none",
                  fontSize: 11,
                  fontWeight: 600,
                  background:
                    "linear-gradient(135deg,#F6C256,#FBE29A)",
                  color: "#141416",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                Détails
              </button>
            </div>
          </div>
        ))}

        {/* Pagination 10 par page */}
        {totalPages > 1 && (
          <div
            style={{
              marginTop: 10,
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              gap: 6,
              flexWrap: "wrap",
            }}
          >
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              style={{
                padding: "4px 8px",
                borderRadius: 999,
                border: "none",
                background:
                  page === 1
                    ? "rgba(255,255,255,.05)"
                    : "rgba(255,255,255,.18)",
                color: "#fff",
                fontSize: 11,
                cursor: page === 1 ? "default" : "pointer",
              }}
            >
              ‹
            </button>

            {Array.from({ length: totalPages }).map((_, i) => {
              const p = i + 1;
              const active = p === page;
              return (
                <button
                  key={p}
                  onClick={() => setPage(p)}
                  style={{
                    padding: "4px 8px",
                    borderRadius: 999,
                    border: "none",
                    background: active
                      ? T.gold
                      : "rgba(255,255,255,.12)",
                    color: active ? "#000" : "#fff",
                    fontSize: 11,
                    cursor: "pointer",
                  }}
                >
                  {p}
                </button>
              );
            })}

            <button
              onClick={() =>
                setPage((p) => Math.min(totalPages, p + 1))
              }
              disabled={page === totalPages}
              style={{
                padding: "4px 8px",
                borderRadius: 999,
                border: "none",
                background:
                  page === totalPages
                    ? "rgba(255,255,255,.05)"
                    : "rgba(255,255,255,.18)",
                color: "#fff",
                fontSize: 11,
                cursor:
                  page === totalPages ? "default" : "pointer",
              }}
            >
              ›
            </button>
          </div>
        )}
      </div>

      </>}
{/* ============================================================
          MODAL DÉTAIL SESSION — avec radar + hits par segment
          ============================================================ */}
      {selected && (
        <div
          onClick={() => setSelected(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 999,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              ...card,
              maxWidth: 340,
              width: "92%",
              maxHeight: "90vh",
              overflowY: "auto",
            }}
          >
            {/* Header modal */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 6,
              }}
            >
              <div
                style={{
                  fontWeight: 800,
                  fontSize: 14,
                }}
              >
                Session du {formatShortDate(selected.date)}
              </div>
              <button
                onClick={() => setSelected(null)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: T.text70,
                  fontSize: 16,
                  cursor: "pointer",
                }}
              >
                ✕
              </button>
            </div>

            {/* Stats principales */}
            <div>
              <div style={statRowBox}>
                <span>AVG3D</span>
                <span>{selected.avg3D.toFixed(1)}</span>
              </div>
              <div style={statRowBox}>
                <span>Moy.1D</span>
                <span>{selected.avg1D.toFixed(2)}</span>
              </div>
              <div style={statRowBox}>
                <span>Darts</span>
                <span>{selected.darts}</span>
              </div>
              <div style={statRowBox}>
                <span>Best visit</span>
                <span>{selected.bestVisit}</span>
              </div>
              <div style={statRowBox}>
                <span>Best checkout</span>
                <span>{selected.bestCheckout ?? "—"}</span>
              </div>
              <div style={statRowBox}>
                <span>S / D / T</span>
                <span>
                  {(selected.hitsS ?? 0)} / {(selected.hitsD ?? 0)} /{" "}
                  {(selected.hitsT ?? 0)}
                </span>
              </div>
              <div style={statRowBox}>
                <span>Miss / Bust</span>
                <span>
                  {(selected.miss ?? 0)} / {(selected.bust ?? 0)}
                </span>
              </div>
              <div style={statRowBox}>
                <span>Bull / DBull</span>
                <span>
                  {(selected.bull ?? 0)} / {(selected.dBull ?? 0)}
                </span>
              </div>
            </div>

            {/* Radar de la session */}
            <div
              style={{
                marginTop: 12,
                paddingTop: 8,
                borderTop: "1px solid rgba(255,255,255,.12)",
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  color: T.text70,
                  marginBottom: 4,
                }}
              >
                Radar — session
              </div>
              {Array.isArray(selected.dartsDetail) && selected.dartsDetail.length ? (
  <React.Suspense fallback={<LazyFallback label="Chargement du radar session…" />}>
    <TrainingRadar darts={selected.dartsDetail} />
  </React.Suspense>
) : (
  <div style={{ fontSize: 11, color: T.text70 }}>
    Pas de détail flèche par fléchette pour cette session.
  </div>
              )}
            </div>

            {/* Hits par segment — session */}
            <div
              style={{
                marginTop: 12,
                paddingTop: 8,
                borderTop: "1px solid rgba(255,255,255,.12)",
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  color: T.text70,
                  marginBottom: 4,
                }}
              >
                Hits par segment (session)
              </div>

              {Array.isArray(selected.dartsDetail) &&
              selected.dartsDetail.length ? (() => {
                const localMap: Record<
                  string,
                  { S: number; D: number; T: number }
                > = {};
                let localMiss = 0;

                for (const d of selected.dartsDetail!) {
                  const v = Number((d as any)?.v) || 0;
                  const mult = Number((d as any)?.mult) || 0;

                  if (v === 0 || mult === 0) {
                    localMiss++;
                    continue;
                  }

                  const key = v === 25 ? "25" : String(v);
                  if (!localMap[key]) {
                    localMap[key] = { S: 0, D: 0, T: 0 };
                  }
                  if (mult === 1) localMap[key].S++;
                  else if (mult === 2) localMap[key].D++;
                  else if (mult === 3) localMap[key].T++;
                }

                const SESSION_SEGMENTS: (number | "MISS")[] = [
                  1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
                  11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
                  25,
                  "MISS",
                ];

                const maxLocal = SESSION_SEGMENTS.reduce((m, seg) => {
                  if (seg === "MISS") {
                    return localMiss > m ? localMiss : m;
                  }
                  const d = localMap[String(seg)];
                  const tot = d ? d.S + d.D + d.T : 0;
                  return tot > m ? tot : m;
                }, 0);

                if (maxLocal === 0) {
                  return (
                    <div
                      style={{ fontSize: 11, color: T.text70 }}
                    >
                      Aucun hit enregistré pour cette session.
                    </div>
                  );
                }

                return (
                  <div
                    style={{
                      height: 110,
                      display: "flex",
                      alignItems: "flex-end",
                      gap: 3,
                      padding: "6px 2px",
                      borderRadius: 14,
                      background:
                        "linear-gradient(180deg,#15171B,#0C0D10)",
                    }}
                  >
                    {SESSION_SEGMENTS.map((seg) => {
                      if (seg === "MISS") {
                        const count = localMiss;
                        const hPct =
                          maxLocal > 0
                            ? (count / maxLocal) * 100
                            : 0;
                        return (
                          <div
                            key="MISS"
                            style={{
                              flex: 1,
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                              justifyContent: "flex-end",
                              gap: 3,
                            }}
                          >
                            <div
                              style={{
                                width: 9,
                                borderRadius: 999,
                                background: "#FF4B4B",
                                boxShadow: count
                                  ? "0 0 6px rgba(255,75,75,0.85)"
                                  : "none",
                                height: count
                                  ? `${Math.max(10, hPct)}%`
                                  : 4,
                                opacity: count ? 1 : 0.25,
                              }}
                            />
                            <div
                              style={{
                                fontSize: 7,
                                color: T.text70,
                              }}
                            >
                              M
                            </div>
                          </div>
                        );
                      }

                      const key = String(seg);
                      const data =
                        localMap[key] || { S: 0, D: 0, T: 0 };
                      const total = data.S + data.D + data.T;
                      const hPct =
                        maxLocal > 0
                          ? (total / maxLocal) * 100
                          : 0;

                      const baseHeight = total
                        ? Math.max(12, hPct)
                        : 4;
                      const totalForRatio =
                        total > 0 ? total : 1;
                      const hS =
                        total > 0
                          ? Math.max(
                              3,
                              (data.S / totalForRatio) * baseHeight
                            )
                          : 0;
                      const hD =
                        total > 0
                          ? Math.max(
                              3,
                              (data.D / totalForRatio) * baseHeight
                            )
                          : 0;
                      const hT =
                        total > 0
                          ? Math.max(
                              3,
                              (data.T / totalForRatio) * baseHeight
                            )
                          : 0;

                      return (
                        <div
                          key={seg}
                          style={{
                            flex: 1,
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            justifyContent: "flex-end",
                            gap: 3,
                          }}
                        >
                          <div
                            style={{
                              width: 10,
                              borderRadius: 999,
                              overflow: "hidden",
                              display: "flex",
                              flexDirection: "column-reverse",
                              opacity: total ? 1 : 0.2,
                              boxShadow: total
                                ? "0 0 6px rgba(255,255,255,0.2)"
                                : "none",
                              height: total
                                ? `${baseHeight}%`
                                : 4,
                            }}
                          >
                            {data.S > 0 && (
                              <div
                                style={{
                                  height: `${hS}%`,
                                  background: T.gold, // S = doré
                                }}
                              />
                            )}
                            {data.D > 0 && (
                              <div
                                style={{
                                  height: `${hD}%`,
                                  background: "#007A88", // D = bleu pétrole
                                }}
                              />
                            )}
                            {data.T > 0 && (
                              <div
                                style={{
                                  height: `${hT}%`,
                                  background: "#A259FF", // T = violet
                                }}
                              />
                            )}
                          </div>
                          <div
                            style={{
                              fontSize: 7,
                              color: T.text70,
                            }}
                          >
                            {seg === 25 ? "25" : seg}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })() : (
                <div style={{ fontSize: 11, color: T.text70 }}>
                  Pas de détail flèche par flèche pour cette session.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// ============================================
// Sous-composant : TrainingHitsBySegment
// - utilise TrainingX01Session (TrainingStore)
// - ajoute un segment spécial "MISS"
// ============================================

const TRAINING_SEGMENTS: number[] = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17,
  3, 19, 7, 16, 8, 11, 14, 9, 12, 5, 25,
];

type SegmentBarAgg = {
  key: string;   // "1".."20","25","MISS"
  label: string; // texte affiché sous la barre
  s: number;
  d: number;
  t: number;
};

/**
 * Construit les données pour "Hits par segment" à partir des sessions X01.
 * - Empile S/D/T pour chaque valeur 1..20,25
 * - Ajoute un segment spécial "MISS" alimenté par session.miss
 */
function buildTrainingBarsFromSessions(
  sessions: TrainingX01Session[],
): SegmentBarAgg[] {
  const map: Record<string, SegmentBarAgg> = {};

  // initialise 1..20,25
  for (const v of TRAINING_SEGMENTS) {
    const k = String(v);
    map[k] = {
      key: k,
      label: k,
      s: 0,
      d: 0,
      t: 0,
    };
  }

  // initialise le segment spécial "MISS"
  map["MISS"] = {
    key: "MISS",
    label: "Miss",
    s: 0,
    d: 0,
    t: 0,
  };

  for (const s of sessions) {
    // agrégats détaillés par valeur
    if (s.bySegmentS) {
      for (const [k, val] of Object.entries(s.bySegmentS)) {
        if (!map[k]) continue;
        map[k].s += val || 0;
      }
    }
    if (s.bySegmentD) {
      for (const [k, val] of Object.entries(s.bySegmentD)) {
        if (!map[k]) continue;
        map[k].d += val || 0;
      }
    }
    if (s.bySegmentT) {
      for (const [k, val] of Object.entries(s.bySegmentT)) {
        if (!map[k]) continue;
        map[k].t += val || 0;
      }
    }

    // 👉 Miss : on utilise le compteur global s.miss
    const missCount = s.miss ?? 0;
    if (missCount > 0) {
      // on le met dans "s" (Simple) pour une seule couleur
      map["MISS"].s += missCount;
    }
  }

  // On renvoie les segments dans l'ordre radar + Miss en dernier
  const ordered: SegmentBarAgg[] = [];

  for (const v of TRAINING_SEGMENTS) {
    const k = String(v);
    if (map[k]) ordered.push(map[k]);
  }

  // segment Miss à la fin
  ordered.push(map["MISS"]);

  return ordered;
}

type TrainingHitsBySegmentProps = {
  sessions: TrainingX01Session[];
};

function TrainingHitsBySegment({ sessions }: TrainingHitsBySegmentProps) {
  const bars = buildTrainingBarsFromSessions(sessions);

  if (!bars.length) {
    return (
      <div className="panel-card training-card">
        <div className="panel-card-header">
          <span>Hits par segment</span>
        </div>
        <div className="panel-card-body text-muted">
          Aucune session Training X01 pour ce joueur.
        </div>
      </div>
    );
  }

  return (
    <div className="panel-card training-card">
      <div className="panel-card-header">
        <span>Hits par segment</span>
      </div>

      <div className="training-bars">
        {bars.map((b) => {
          const total = b.s + b.d + b.t;
          const sHeight = total ? (b.s / total) * 100 : 0;
          const dHeight = total ? (b.d / total) * 100 : 0;
          const tHeight = total ? (b.t / total) * 100 : 0;

          return (
            <div key={b.key} className="training-bar">
              <div className="training-bar-stack">
                {/* Simple = doré */}
                <div
                  className="training-bar-seg training-bar-seg-s"
                  style={{ height: `${sHeight}%` }}
                />
                {/* Double = bleu pétrole */}
                <div
                  className="training-bar-seg training-bar-seg-d"
                  style={{ height: `${dHeight}%` }}
                />
                {/* Triple = violet */}
                <div
                  className="training-bar-seg training-bar-seg-t"
                  style={{ height: `${tHeight}%` }}
                />
              </div>
              <div className="training-bar-label">{b.label}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}



function SuperBullStatsPanel({ records, playerId, playerName }: { records: any[]; playerId?: string | null; playerName?: string | null }) {
  const normId = (v: any) => String(v ?? "").replace(/^online:/, "");
  const pid = normId(playerId || "");
  const pname = normPlayerName(playerName || "");
  const isQuick = (row: any) => Boolean(
    row?.quickParty === true || row?.summary?.quickParty === true || row?.payload?.quickParty === true || row?.payload?.summary?.quickParty === true ||
    String(row?.entryMode ?? row?.summary?.entryMode ?? row?.payload?.entryMode ?? row?.payload?.config?.entryMode ?? "").toLowerCase() === "quick"
  );
  const finished = (row: any) => {
    const status = lc(row?.status ?? row?.summary?.status ?? row?.payload?.status ?? row?.payload?.summary?.status);
    return status === "finished" || status === "done" || status === "completed" || row?.summary?.finished === true || row?.payload?.summary?.finished === true;
  };
  const readPlayer = (row: any) => {
    const sources = [
      row?.summary?.perPlayer,
      row?.payload?.summary?.perPlayer,
      row?.payload?.stats?.players,
      row?.payload?.players,
      row?.players,
    ].filter(Array.isArray) as any[][];
    for (const arr of sources) {
      const hit = arr.find((entry: any) => {
        const id = normId(entry?.id ?? entry?.playerId ?? entry?.profileId);
        const name = normPlayerName(entry?.name ?? entry?.displayName ?? entry?.playerName ?? "");
        return (pid && id === pid) || (!!pname && name === pname);
      });
      if (hit) return hit;
    }
    return null;
  };
  const readWinnerId = (row: any) => normId(
    row?.winnerId ?? row?.summary?.winnerId ?? row?.payload?.winnerId ?? row?.payload?.summary?.winnerId ?? row?.summary?.superBullRanking?.[0]?.playerId ?? row?.payload?.summary?.superBullRanking?.[0]?.playerId ?? ""
  );
  const rows = (records || [])
    .filter((row: any) => classifyRecordMode(row as any) === "super_bull")
    .filter((row: any) => !isQuick(row) && finished(row))
    .map((row: any) => {
      const pl = readPlayer(row);
      if (!pl) return null;
      const summary = row?.summary ?? row?.payload?.summary ?? {};
      const id = normId(pl?.id ?? pl?.playerId ?? pl?.profileId);
      const score = N(pl?.score ?? pl?.points ?? summary?.finalScores?.[id] ?? 0);
      const darts = N(pl?.darts ?? pl?.dartsThrown ?? 0);
      const bulls = N(pl?.bulls ?? pl?.bull25 ?? pl?.superBullBulls ?? pl?.special?.bulls ?? 0);
      const dbulls = N(pl?.dbulls ?? pl?.bull50 ?? pl?.superBullDbulls ?? pl?.special?.dbulls ?? 0);
      const centres = N(pl?.centreHits ?? pl?.centres ?? pl?.superBullCentres ?? (bulls + dbulls));
      const misses = N(pl?.misses ?? Math.max(0, darts - centres));
      const precision = N(pl?.centreAccuracy ?? pl?.accuracy ?? (darts ? centres / darts * 100 : 0));
      const bestStreak = N(pl?.bestBullStreak ?? pl?.bestStreak ?? pl?.special?.bestStreak ?? 0);
      const perfectVisits = N(pl?.perfectBullVisits ?? pl?.perfectVisits ?? pl?.special?.perfectVisits ?? 0);
      const bestVisit = N(pl?.bestVisit ?? pl?.special?.bestVisit ?? 0);
      const visits = N(pl?.visits ?? pl?.turns ?? (darts ? Math.ceil(darts / 3) : 0));
      const pos = Array.isArray(pl?.positionStats) ? pl.positionStats : Array.isArray(pl?.special?.positionStats) ? pl.special.positionStats : [];
      const positionStats = [1,2,3].map((slot) => {
        const raw = pos.find((x: any) => N(x?.position) === slot) || {};
        const pdarts = N(raw?.darts ?? raw?.attempts ?? 0);
        const pbulls = N(raw?.bulls ?? raw?.bull25 ?? 0);
        const pdbulls = N(raw?.dbulls ?? raw?.bull50 ?? 0);
        const phits = N(raw?.hits ?? raw?.centres ?? (pbulls + pdbulls));
        const pmiss = N(raw?.misses ?? Math.max(0, pdarts - phits));
        const ppoints = N(raw?.points ?? (pbulls * 25 + pdbulls * 50));
        const pacc = N(raw?.accuracy ?? raw?.centreAccuracy ?? (pdarts ? phits / pdarts * 100 : 0));
        return { position: slot, darts: pdarts, bulls: pbulls, dbulls: pdbulls, hits: phits, misses: pmiss, points: ppoints, accuracy: pacc };
      });
      const at = N(row?.finishedAt ?? row?.updatedAt ?? row?.createdAt ?? row?.ts ?? row?.created_at, Date.now());
      const win = readWinnerId(row) ? readWinnerId(row) === id : Boolean(pl?.winner || pl?.isWinner || N(pl?.rank) === 1);
      return { score, darts, bulls, dbulls, centres, misses, precision, bestStreak, perfectVisits, bestVisit, visits, positionStats, at, win };
    })
    .filter(Boolean) as any[];

  const total = rows.length;
  const sum = (key: string) => rows.reduce((acc: number, row: any) => acc + N(row?.[key]), 0);
  const totalDarts = sum("darts");
  const totalBulls = sum("bulls");
  const totalDbulls = sum("dbulls");
  const totalCentres = sum("centres");
  const totalMisses = sum("misses");
  const totalScore = sum("score");
  const totalVisits = sum("visits");
  const wins = rows.filter((r: any) => r.win).length;
  const accuracy = totalDarts ? totalCentres / totalDarts * 100 : 0;
  const dbullRate = totalDarts ? totalDbulls / totalDarts * 100 : 0;
  const avgVisit = totalVisits ? totalScore / totalVisits : 0;
  const avgDart = totalDarts ? totalScore / totalDarts : 0;
  const bestScore = rows.reduce((m: number, r: any) => Math.max(m, N(r.score)), 0);
  const bestVisit = rows.reduce((m: number, r: any) => Math.max(m, N(r.bestVisit)), 0);
  const bestStreak = rows.reduce((m: number, r: any) => Math.max(m, N(r.bestStreak)), 0);
  const perfectVisits = rows.reduce((m: number, r: any) => m + N(r.perfectVisits), 0);
  const positions = [1,2,3].map((slot) => {
    const list = rows.map((r: any) => r.positionStats?.find?.((x: any) => N(x.position) === slot)).filter(Boolean);
    const darts = list.reduce((a: number, x: any) => a + N(x.darts), 0);
    const bulls = list.reduce((a: number, x: any) => a + N(x.bulls), 0);
    const dbulls = list.reduce((a: number, x: any) => a + N(x.dbulls), 0);
    const hits = list.reduce((a: number, x: any) => a + N(x.hits), 0);
    const misses = list.reduce((a: number, x: any) => a + N(x.misses), 0);
    const points = list.reduce((a: number, x: any) => a + N(x.points), 0);
    const acc = darts ? hits / darts * 100 : 0;
    return { slot, darts, bulls, dbulls, hits, misses, points, accuracy: acc };
  });
  const recent = rows.slice().sort((a:any,b:any)=>N(a.at)-N(b.at)).slice(-12);

  const panel: React.CSSProperties = { borderRadius: 18, border: "1px solid rgba(41,222,255,.18)", background: "linear-gradient(180deg,rgba(8,18,29,.92),rgba(5,11,18,.96))", padding: 12 };
  const kpi = (label: string, value: React.ReactNode, sub?: string, color = "#29deff") => <div style={{...panel,minHeight:78,display:"grid",alignContent:"center",textAlign:"center"}}><div style={{fontSize:8,color:"#8ea8ba",fontWeight:1000,letterSpacing:.7}}>{label}</div><div style={{fontSize:23,fontWeight:1000,color,marginTop:3}}>{value}</div>{sub?<div style={{fontSize:8,color:"#8293a3",marginTop:2}}>{sub}</div>:null}</div>;

  if (!total) return <div style={{...panel,padding:18,textAlign:"center"}}><div style={{fontWeight:1000,color:"#29deff"}}>SUPER BULL — Stats</div><div style={{marginTop:8,color:"#9aabba",fontSize:12}}>Aucune partie Arcade SUPER BULL terminée pour ce profil. Les Parties Rapides restent volontairement séparées.</div></div>;

  return <div style={{display:"grid",gap:10}}>
    <div style={{...panel,padding:14}}><div style={{fontWeight:1000,letterSpacing:1,color:"#29deff"}}>SUPER BULL — STATS LIFETIME</div><div style={{marginTop:5,fontSize:11,color:"#9eb1c0"}}>{total} partie{total>1?"s":""} Arcade · {wins} victoire{wins>1?"s":""} · les Parties Rapides ne sont pas mélangées aux profils.</div></div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(120px,1fr))",gap:8}}>
      {kpi("PARTIES", total, `${wins} victoire${wins>1?"s":""}`)}
      {kpi("WIN RATE", `${Math.round((wins/Math.max(1,total))*100)}%`)}
      {kpi("PRÉCISION CENTRE", `${accuracy.toFixed(1)}%`, `${totalCentres}/${totalDarts} fléchettes`, "#70efad")}
      {kpi("BULL25", totalBulls, undefined, "#70efad")}
      {kpi("BULL50", totalDbulls, `${dbullRate.toFixed(1)}% des darts`, "#ffd76a")}
      {kpi("MISS", totalMisses, undefined, "#ff8f9e")}
      {kpi("BEST SCORE", bestScore, undefined, "#ffd76a")}
      {kpi("BEST VOLÉE", `${bestVisit} pts`)}
      {kpi("BEST SÉRIE", bestStreak)}
      {kpi("VOLÉES 100%", perfectVisits)}
      {kpi("MOY. / VOLÉE", avgVisit.toFixed(1))}
      {kpi("MOY. / DART", avgDart.toFixed(1))}
    </div>
    <div style={panel}>
      <div style={{fontSize:10,fontWeight:1000,letterSpacing:.8,color:"#29deff",marginBottom:8}}>PRÉCISION PAR FLÉCHETTE</div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:8}}>{positions.map((p:any)=><div key={p.slot} style={{borderRadius:15,border:"1px solid rgba(255,255,255,.08)",background:"rgba(255,255,255,.035)",padding:10,textAlign:"center"}}><div style={{fontSize:10,fontWeight:1000,color:"#8fdcff"}}>D{p.slot}</div><div style={{fontSize:26,fontWeight:1000,marginTop:3}}>{p.accuracy.toFixed(1)}%</div><div style={{fontSize:8,color:"#92a3b0",lineHeight:1.5,marginTop:4}}>B25 {p.bulls} · B50 {p.dbulls}<br/>MISS {p.misses} · {p.points} pts</div></div>)}</div>
    </div>
    <div style={panel}>
      <div style={{fontSize:10,fontWeight:1000,letterSpacing:.8,color:"#29deff"}}>12 DERNIÈRES PARTIES</div>
      <div style={{display:"grid",gridTemplateColumns:`repeat(${Math.max(1,recent.length)},minmax(20px,1fr))`,gap:5,alignItems:"end",height:120,marginTop:10}}>{recent.map((r:any,i:number)=>{const max=Math.max(1,...recent.map((x:any)=>N(x.score)));const h=Math.max(8,(N(r.score)/max)*100);return <div key={`${r.at}-${i}`} style={{display:"grid",alignItems:"end",height:"100%",textAlign:"center"}}><div title={`${r.score} pts · ${r.precision.toFixed(1)}% centre`} style={{height:`${h}%`,minHeight:8,borderRadius:"7px 7px 2px 2px",background:"linear-gradient(180deg,#29deff,#137796)",boxShadow:"0 0 12px rgba(41,222,255,.14)"}}/><div style={{fontSize:7,color:"#8da0af",marginTop:3}}>{r.score}</div></div>})}</div>
    </div>
  </div>;
}

function ChallengeStatsPanel({ records, playerId, playerName }: { records: any[]; playerId?: string | null; playerName?: string | null }) {
  const normId = (v: any) => String(v ?? "").replace(/^online:/, "");
  const pid = normId(playerId || "");
  const pname = normPlayerName(playerName || "");
  const allRows = (records || [])
    .filter((row: any) => classifyRecordMode(row as any) === "challenge")
    .filter((row: any) => {
      const status = lc(row?.status ?? row?.summary?.status ?? row?.payload?.status);
      return status === "finished" || status === "done" || status === "completed" || row?.summary?.finished === true || row?.payload?.summary?.finished === true;
    })
    .map((row: any) => {
      const candidates = [
        row?.summary?.perPlayer,
        row?.payload?.summary?.perPlayer,
        row?.payload?.stats?.players,
        row?.payload?.players,
        row?.payload?.finalPlayers,
      ].filter(Array.isArray) as any[][];
      let pl: any = null;
      for (const arr of candidates) {
        pl = arr.find((entry: any) => {
          const id = normId(entry?.id ?? entry?.playerId ?? entry?.profileId);
          const name = normPlayerName(entry?.name ?? entry?.displayName ?? "");
          return (pid && id === pid) || (!pid && pname && name === pname) || (pid && pname && name === pname);
        });
        if (pl) break;
      }
      const finalScores = row?.summary?.finalScores ?? row?.payload?.summary?.finalScores ?? {};
      const score = N(pl?.score ?? pl?.points ?? pl?.stats?.score ?? pl?.special?.score ?? (pid ? finalScores?.[pid] : undefined));
      const darts = N(pl?.darts ?? pl?.dartsThrown ?? pl?.stats?.darts ?? pl?.stats?.dartsThrown);
      const hitSummary = pl?.hitSummary ?? pl?.stats?.hitSummary ?? {};
      const miss = N(hitSummary?.MISS ?? hitSummary?.miss ?? pl?.misses ?? pl?.stats?.misses);
      const hitsCount = N(pl?.hitCount ?? pl?.stats?.hitCount ?? hitSummary?.hits ?? (darts > 0 ? Math.max(0, darts - miss) : 0));
      const bestStreak = N(pl?.bestStreak ?? pl?.stats?.bestStreak ?? pl?.special?.bestStreak);
      const target = String(row?.game?.target ?? row?.summary?.target ?? row?.payload?.config?.target ?? "20");
      const rule = String(row?.game?.rule ?? row?.summary?.rule ?? row?.payload?.config?.rule ?? "all");
      const visits = N(row?.game?.visits ?? row?.summary?.visits ?? row?.payload?.config?.visits);
      const at = N(row?.finishedAt ?? row?.updatedAt ?? row?.createdAt ?? row?.ts ?? row?.created_at, Date.now());
      const positionStats = Array.isArray(pl?.positionStats) ? pl.positionStats : Array.isArray(pl?.stats?.positionStats) ? pl.stats.positionStats : Array.isArray(pl?.special?.positionStats) ? pl.special.positionStats : [];
      const rawConfig = row?.payload?.config ?? row?.resume?.config ?? {};
      const exerciseTypeRaw = String(rawConfig?.exerciseType ?? row?.game?.exerciseType ?? row?.summary?.exerciseType ?? 'classic').toLowerCase();
      const exerciseType = ['clock','half-it','sequence','grouping'].includes(exerciseTypeRaw) ? exerciseTypeRaw : 'classic';
      const leaderboardTarget = String(rawConfig?.leaderboardTarget ?? row?.game?.leaderboardTarget ?? row?.summary?.leaderboardTarget ?? target);
      const exerciseStats = pl?.exerciseStats ?? pl?.stats?.exerciseStats ?? pl?.special?.exerciseStats ?? null;
      return {
        id: String(row?.id || row?.matchId || `${at}`),
        at,
        score,
        darts,
        miss,
        hits: hitsCount,
        bestStreak,
        bestVisit: N(pl?.bestVisit ?? pl?.stats?.bestVisit ?? pl?.special?.bestVisit),
        avgVisit: N(pl?.avgVisit ?? pl?.stats?.avgVisit ?? pl?.special?.avgVisit),
        positionStats,
        target,
        rule,
        visits,
        leaderboardTarget,
        exerciseType,
        exerciseStats,
        S: N(hitSummary?.S ?? hitSummary?.single),
        D: N(hitSummary?.D ?? hitSummary?.double),
        T: N(hitSummary?.T ?? hitSummary?.triple),
        B25: N(hitSummary?.SBull ?? hitSummary?.["25"]),
        B50: N(hitSummary?.DBull ?? hitSummary?.["50"]),
      };
    })
    .filter((row: any) => row.score > 0 || row.darts > 0)
    .sort((a: any, b: any) => a.at - b.at);

  const configKeyOf = React.useCallback((row: any) => `${String(row?.leaderboardTarget || row?.target || "20")}|${String(row?.rule || "all")}|${Math.max(1, N(row?.visits, 1))}`, []);
  const configOptions = React.useMemo(() => {
    const byKey = new Map<string, { key: string; target: string; leaderboardTarget: string; exerciseType: string; rule: string; visits: number; count: number; lastAt: number }>();
    for (const row of allRows) {
      const key = configKeyOf(row);
      const prev = byKey.get(key);
      if (prev) {
        prev.count += 1;
        prev.lastAt = Math.max(prev.lastAt, N(row?.at, 0));
      } else {
        byKey.set(key, { key, target: String(row?.target || "20"), leaderboardTarget: String(row?.leaderboardTarget || row?.target || "20"), exerciseType: String(row?.exerciseType || "classic"), rule: String(row?.rule || "all"), visits: Math.max(1, N(row?.visits, 1)), count: 1, lastAt: N(row?.at, 0) });
      }
    }
    return [...byKey.values()].sort((a, b) => b.lastAt - a.lastAt || a.target.localeCompare(b.target) || a.visits - b.visits);
  }, [allRows, configKeyOf]);
  const [selectedConfigKey, setSelectedConfigKey] = React.useState("");
  const effectiveConfigKey = configOptions.some((option) => option.key === selectedConfigKey)
    ? selectedConfigKey
    : (configOptions[0]?.key || "");
  const rows = effectiveConfigKey ? allRows.filter((row: any) => configKeyOf(row) === effectiveConfigKey) : allRows;
  const activeConfig = configOptions.find((option) => option.key === effectiveConfigKey) || null;
  const challengeRuleLabel = (value: any) => String(value || "all") === "single" ? "S" : String(value || "all") === "double" ? "D" : String(value || "all") === "triple" ? "T" : String(value || "all").startsWith("bull") ? "BULL" : "TOUS";
  const challengeTargetLabel = (value: any) => String(value || "20").startsWith("bull") ? "BULL" : String(value || "20");
  const exerciseName = (type: any, leaderboardTarget?: any) => {
    const t = String(type || '').toLowerCase();
    const key = String(leaderboardTarget || '').toLowerCase();
    if (t === 'clock' || key.startsWith('clock-')) return 'HORLOGE';
    if (t === 'half-it' || key.startsWith('halfit-')) return 'HALF-IT';
    if (t === 'sequence' || key.startsWith('sequence-')) return 'SÉQUENCE';
    if (t === 'grouping' || key.startsWith('grouping-')) return 'GROUPEMENT';
    if (t === 'doubles8' || key.startsWith('doubles8-')) return key.startsWith('doubles8-custom-') ? 'DOUBLES PERSO' : '8 DOUBLES';
    return 'CIBLE FIXE';
  };
  const objectiveName = (value: any) => {
    const key = String(value || '');
    if (key.startsWith('bonus-double:')) return `BONUS D${Math.max(1, Math.min(20, N(key.split(':')[1], 20)))}`;
    if (key.startsWith('double:')) return `D${Math.max(1, Math.min(20, N(key.split(':')[1], 20)))}`;
    if (key === 'any-double') return 'DOUBLE LIBRE';
    if (key === 'any-triple') return 'TRIPLE LIBRE';
    if (key === 'bull' || key === 'bull25' || key === 'bull50') return 'BULL';
    if (key.startsWith('group:')) return 'ZONE DE GROUPEMENT';
    return key || '—';
  };
  const challengeConfigLabel = (option: any) => {
    const key = String(option?.leaderboardTarget || option?.target || '20');
    const type = String(option?.exerciseType || 'classic');
    if (type === 'grouping' || key.startsWith('grouping-')) {
      const hit = key.match(/^grouping-(\d+)-(\d+)-x([23])/i);
      return hit ? `GROUPEMENT ${hit[1]}–${hit[2]} · ×${hit[3]}` : 'GROUPEMENT';
    }
    if (type === 'clock' || key.startsWith('clock-')) {
      const real = key.includes('-real-');
      const bull = key.endsWith('-bull');
      return `HORLOGE · ${real ? 'VALEUR RÉELLE' : 'POINTS'}${bull ? ' · + BULL' : ''}`;
    }
    if (type === 'half-it' || key.startsWith('halfit-')) {
      const hit = key.match(/^halfit-(\d+)-/i);
      return `HALF-IT${hit ? ` · DÉPART ${hit[1]}` : ''}`;
    }
    if (type === 'sequence' || key.startsWith('sequence-')) {
      return `SÉQUENCE · ${key.includes('sequence-hits-') ? 'POINTS' : 'VALEUR RÉELLE'}`;
    }
    if (type === 'doubles8' || key.startsWith('doubles8-')) {
      const custom = key.match(/^doubles8-custom-([0-9.]+)-bonus-d(\d+)$/i);
      if (custom) return `DOUBLES PERSO · ${custom[1].split('.').filter(Boolean).map((value: string) => `D${value}`).join(' · ')} · BONUS D${custom[2]}`;
      const bonus = key.match(/bonus-d(\d+)$/i);
      return `8 DOUBLES${bonus ? ` · BONUS D${bonus[1]}` : ''}`;
    }
    return `CIBLE ${challengeTargetLabel(option?.target)} · ${challengeRuleLabel(option?.rule)}`;
  };

  if (!playerId && !playerName) {
    return <div style={{ color: T.text70, fontSize: 13 }}>Sélectionne un joueur pour afficher ses statistiques Challenge.</div>;
  }

  if (!rows.length) {
    return (
      <div style={{ padding: 14, borderRadius: 16, border: "1px solid rgba(255,65,72,.25)", background: "rgba(18,8,11,.5)" }}>
        <div style={{ color: "#ff555b", fontWeight: 1000, letterSpacing: 1 }}>CHALLENGE</div>
        <div style={{ marginTop: 6, color: T.text70, fontSize: 12 }}>Aucune partie Challenge terminée n’est encore enregistrée pour ce joueur.</div>
      </div>
    );
  }

  const sessions = rows.length;
  const totalScore = rows.reduce((acc: number, row: any) => acc + row.score, 0);
  const totalDarts = rows.reduce((acc: number, row: any) => acc + row.darts, 0);
  const totalHits = rows.reduce((acc: number, row: any) => acc + row.hits, 0);
  const totalMiss = rows.reduce((acc: number, row: any) => acc + row.miss, 0);
  const bestScore = Math.max(...rows.map((row: any) => row.score));
  const bestStreak = Math.max(...rows.map((row: any) => row.bestStreak));
  const avgScore = sessions ? totalScore / sessions : 0;
  const accuracy = totalDarts ? (totalHits / totalDarts) * 100 : (totalHits + totalMiss ? (totalHits / (totalHits + totalMiss)) * 100 : 0);
  const missPct = totalDarts ? (totalMiss / totalDarts) * 100 : 0;
  const ringTotals = rows.reduce((acc: any, row: any) => ({ S: acc.S + row.S, D: acc.D + row.D, T: acc.T + row.T, B25: acc.B25 + row.B25, B50: acc.B50 + row.B50, MISS: acc.MISS + row.miss }), { S: 0, D: 0, T: 0, B25: 0, B50: 0, MISS: 0 });
  const bestVisit = Math.max(0, ...rows.map((row: any) => Number(row.bestVisit || 0)));
  const avgVisit = sessions ? rows.reduce((acc: number, row: any) => acc + Number(row.avgVisit || 0), 0) / sessions : 0;
  const positionTotals = [0, 1, 2].map((index) => {
    const posRows = rows.map((row: any) => Array.isArray(row.positionStats) ? row.positionStats[index] : null).filter(Boolean);
    const attempts = posRows.reduce((a: number, p: any) => a + N(p?.attempts), 0);
    const successful = posRows.reduce((a: number, p: any) => a + N(p?.successful), 0);
    return { position: index + 1, attempts, successful, accuracy: attempts ? (successful / attempts) * 100 : 0, S: posRows.reduce((a: number,p:any)=>a+N(p?.S),0), D: posRows.reduce((a: number,p:any)=>a+N(p?.D),0), T: posRows.reduce((a: number,p:any)=>a+N(p?.T),0), B25: posRows.reduce((a: number,p:any)=>a+N(p?.B25),0), B50: posRows.reduce((a: number,p:any)=>a+N(p?.B50),0), MISS: posRows.reduce((a: number,p:any)=>a+N(p?.MISS),0) };
  });
  const bestPosition = positionTotals.slice().sort((a,b)=>b.accuracy-a.accuracy)[0];
  const evolution = rows.slice(-24);
  const chartW = 720;
  const chartH = 220;
  const px = 38;
  const py = 24;
  const maxScore = Math.max(1, ...evolution.map((row: any) => row.score));
  const minScore = Math.min(0, ...evolution.map((row: any) => row.score));
  const range = Math.max(1, maxScore - minScore);
  const chartPoints = evolution.map((row: any, index: number) => {
    const x = evolution.length <= 1 ? chartW / 2 : px + (index / (evolution.length - 1)) * (chartW - px * 2);
    const y = chartH - py - ((row.score - minScore) / range) * (chartH - py * 2);
    return { x, y, row };
  });
  const polyline = chartPoints.map((point: any) => `${point.x},${point.y}`).join(" ");
  const accuracyPoints = evolution.map((row: any, index: number) => {
    const rowAccuracy = row.darts > 0 ? (row.hits / row.darts) * 100 : 0;
    const x = evolution.length <= 1 ? chartW / 2 : px + (index / (evolution.length - 1)) * (chartW - px * 2);
    const y = chartH - py - (Math.max(0, Math.min(100, rowAccuracy)) / 100) * (chartH - py * 2);
    return { x, y, value: rowAccuracy, row };
  });
  const accuracyPolyline = accuracyPoints.map((point: any) => `${point.x},${point.y}`).join(" ");
  const hitBarRows = [
    { label: "S", value: ringTotals.S, tone: "#169cff" },
    { label: "D", value: ringTotals.D, tone: "#ff3b48" },
    { label: "T", value: ringTotals.T, tone: "#ffad19" },
    { label: "25", value: ringTotals.B25, tone: "#10d47b" },
    { label: "50", value: ringTotals.B50, tone: "#bc55ff" },
    { label: "MISS", value: ringTotals.MISS, tone: "#758196" },
  ];
  const maxHitBar = Math.max(1, ...hitBarRows.map((row) => Number(row.value || 0)));

  // V46 — fiche joueur Challenge : les nouveaux exercices remontent maintenant
  // leurs records persistants directement dans le Centre de statistiques.
  const exerciseRowsAll = allRows.filter((row: any) => row.exerciseType !== 'classic' && row.exerciseStats && typeof row.exerciseStats === 'object');
  const exercisePortfolio = (() => {
    const byType = new Map<string, any>();
    for (const row of exerciseRowsAll) {
      const type = String(row.exerciseType || 'classic');
      const stats = row.exerciseStats || {};
      const item = byType.get(type) || { type, matches: 0, configs: new Set<string>(), bestScore: 0, validationTotal: 0, bestValidation: 0, lastAt: 0 };
      item.matches += 1;
      item.configs.add(configKeyOf(row));
      item.bestScore = Math.max(item.bestScore, N(row.score));
      item.validationTotal += N(stats.validationRate);
      item.bestValidation = Math.max(item.bestValidation, N(stats.validationRate));
      item.lastAt = Math.max(item.lastAt, N(row.at));
      byType.set(type, item);
    }
    return [...byType.values()]
      .map((item: any) => ({ ...item, configs: item.configs.size, averageValidation: item.matches ? item.validationTotal / item.matches : 0 }))
      .sort((a: any, b: any) => b.lastAt - a.lastAt);
  })();

  const exerciseCareer = (() => {
    const exerciseRows = rows.filter((row: any) => row.exerciseType !== 'classic' && row.exerciseStats && typeof row.exerciseStats === 'object');
    if (!exerciseRows.length) return null;
    const objectiveMap = new Map<string, any>();
    const sectorHits = new Map<number, number>();
    let validationTotal = 0;
    let bestValidation = 0;
    let bestValidatedStreak = 0;
    let bestPerfectStreak = 0;
    let perfectVisits = 0;
    let halfItCuts = 0;
    let groupingDoublets = 0;
    let groupingTriplets = 0;
    let groupingPoints = 0;
    let doublesRegularHits = 0;
    let doublesRegularDarts = 0;
    let doublesRegularScore = 0;
    let doublesBonusHits = 0;
    let doublesBonusDarts = 0;
    let doublesBonusScore = 0;
    for (const row of exerciseRows) {
      const stats = row.exerciseStats || {};
      const validation = N(stats.validationRate);
      validationTotal += validation;
      bestValidation = Math.max(bestValidation, validation);
      bestValidatedStreak = Math.max(bestValidatedStreak, N(stats.bestValidatedVisitStreak));
      bestPerfectStreak = Math.max(bestPerfectStreak, N(stats.bestPerfectVisitStreak));
      perfectVisits += N(stats.perfectVisits);
      halfItCuts += N(stats.halfItCuts);
      groupingDoublets += N(stats.groupingDoublets);
      groupingTriplets += N(stats.groupingTriplets);
      groupingPoints += N(stats.groupingPoints);
      doublesRegularHits += N(stats.doublesRegularHits);
      doublesRegularDarts += N(stats.doublesRegularDarts);
      doublesRegularScore += N(stats.doublesRegularScore);
      doublesBonusHits += N(stats.doublesBonusHits);
      doublesBonusDarts += N(stats.doublesBonusDarts);
      doublesBonusScore += N(stats.doublesBonusScore);
      for (const [objective, raw] of Object.entries(stats.objectiveStats || {})) {
        const src: any = raw || {};
        const dst = objectiveMap.get(objective) || { objective, attempts: 0, validated: 0, perfect: 0, points: 0, cuts: 0 };
        dst.attempts += N(src.attempts);
        dst.validated += N(src.validated);
        dst.perfect += N(src.perfect);
        dst.points += N(src.points);
        objectiveMap.set(objective, dst);
      }
      for (const visit of Array.isArray(stats.visitStats) ? stats.visitStats : []) {
        if (!visit?.halfItCut) continue;
        const objective = String(visit?.objective || '');
        if (!objective) continue;
        const dst = objectiveMap.get(objective) || { objective, attempts: 0, validated: 0, perfect: 0, points: 0, cuts: 0 };
        dst.cuts += 1;
        objectiveMap.set(objective, dst);
      }
      for (const [sectorRaw, hitsRaw] of Object.entries(stats.groupingSectorHits || {})) {
        const sector = Number(sectorRaw);
        if (!Number.isFinite(sector) || sector < 1 || sector > 20) continue;
        sectorHits.set(sector, (sectorHits.get(sector) || 0) + N(hitsRaw));
      }
    }
    const objectives = [...objectiveMap.values()].map((item: any) => ({
      ...item,
      label: objectiveName(item.objective),
      validationRate: item.attempts ? (item.validated / item.attempts) * 100 : 0,
    })).filter((item: any) => item.attempts > 0);
    const objectiveCandidates = objectives.filter((item: any) => !String(item.objective || '').startsWith('bonus-double:'));
    const strongest = objectiveCandidates.slice().sort((a: any, b: any) => b.validationRate - a.validationRate || b.validated - a.validated || b.points - a.points)[0] || null;
    const weakest = objectiveCandidates.slice().sort((a: any, b: any) => a.validationRate - b.validationRate || b.attempts - a.attempts || a.points - b.points)[0] || null;
    const danger = objectiveCandidates.slice().sort((a: any, b: any) => b.cuts - a.cuts || a.validationRate - b.validationRate || b.attempts - a.attempts)[0] || null;
    const topSector = [...sectorHits.entries()].map(([sector, hits]) => ({ sector, hits })).sort((a, b) => b.hits - a.hits || b.sector - a.sector)[0] || null;
    const recent = exerciseRows.slice(-8).map((row: any) => ({ at: row.at, score: row.score, validationRate: N(row.exerciseStats?.validationRate) }));
    const trendDelta = recent.length >= 2 ? recent[recent.length - 1].validationRate - recent[recent.length - 2].validationRate : 0;
    return {
      type: String(exerciseRows[0]?.exerciseType || 'classic'),
      matches: exerciseRows.length,
      averageValidation: validationTotal / exerciseRows.length,
      bestValidation,
      bestValidatedStreak,
      bestPerfectStreak,
      perfectVisits,
      halfItCuts,
      groupingDoublets,
      groupingTriplets,
      groupingPoints,
      doublesRegularHits,
      doublesRegularDarts,
      doublesRegularScore,
      doublesBonusHits,
      doublesBonusDarts,
      doublesBonusScore,
      strongest,
      weakest,
      danger,
      topSector,
      recent,
      trendDelta,
    };
  })();

  const exerciseTone = (type: string) => type === 'clock' ? '#41b9ff' : type === 'half-it' ? '#ffb01c' : type === 'sequence' ? '#bc63ff' : type === 'grouping' ? '#20d995' : '#ff555b';

  const exerciseProgression = activeConfig && activeConfig.exerciseType !== 'classic'
    ? buildChallengeStatsProgression(rows as any)
    : null;
  const exerciseRecordLabel = (kind: string) => kind === 'score' ? 'SCORE' : kind === 'validation' ? 'VALIDATION' : kind === 'validated-streak' ? 'SÉRIE VALIDÉE' : 'SÉRIE PARFAITE';
  const exerciseRecordValue = (kind: string, value: number) => kind === 'validation' ? `${value.toFixed(1)}%` : kind === 'score' ? `${Math.round(value)} pts` : `${Math.round(value)}`;
  const exerciseRecordDate = (at: number) => {
    if (!at) return '—';
    try { return new Date(at).toLocaleDateString(undefined, { day: '2-digit', month: '2-digit' }); } catch { return '—'; }
  };

  const groupingCurrentForm = (() => {
    if (!exerciseProgression || !activeConfig || activeConfig.exerciseType !== 'grouping') return null;
    const hit = String(activeConfig.leaderboardTarget || '').match(/^grouping-(\d+)-(\d+)-x[23]/i);
    const min = hit ? Math.max(1, Math.min(20, Number(hit[1]))) : 1;
    const max = hit ? Math.max(min, Math.min(20, Number(hit[2]))) : 20;
    const recentCount = Math.max(1, exerciseProgression.windowSize || 1);
    const recentRows = rows.slice(-recentCount);
    const candidates = Array.from({ length: max - min + 1 }, (_, index) => min + index).map((sector) => {
      const hits = recentRows.reduce((sum: number, row: any) => sum + N(row?.exerciseStats?.groupingSectorHits?.[String(sector)]), 0);
      return { sector, average: recentRows.length ? hits / recentRows.length : 0 };
    });
    const strongest = candidates.slice().sort((a, b) => b.average - a.average || b.sector - a.sector)[0] || null;
    const weakest = candidates.slice().sort((a, b) => a.average - b.average || a.sector - b.sector)[0] || null;
    return { strongest, weakest };
  })();

  const box: React.CSSProperties = { minWidth: 0, overflow: "hidden", borderRadius: 14, border: "1px solid rgba(255,255,255,.09)", background: "rgba(0,0,0,.24)", padding: 10 };
  const statLabel: React.CSSProperties = { minWidth: 0, fontSize: "clamp(7px,1.8vw,8.5px)", opacity: .58, fontWeight: 950, letterSpacing: .35, lineHeight: 1.2, overflowWrap: "anywhere" };
  const statValue: React.CSSProperties = { minWidth: 0, marginTop: 3, fontSize: "clamp(14px,4vw,20px)", lineHeight: 1.05, fontWeight: 1000, color: "#ff555b", overflowWrap: "anywhere", wordBreak: "break-word" };

  return (
    <div style={{ padding: 4 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: 8, marginBottom: 10, minWidth: 0 }}>
        <div style={{ minWidth: 0, flex: "1 1 220px" }}>
          <div style={{ fontSize: "clamp(13px,3.8vw,16px)", fontWeight: 1000, color: "#ff555b", letterSpacing: .8, lineHeight: 1.15, overflowWrap: "anywhere" }}>CHALLENGE — STATS</div>
          <div style={{ fontSize: "clamp(8px,2.6vw,10.5px)", color: T.text70, marginTop: 3, lineHeight: 1.3, overflowWrap: "anywhere" }}>Chaque configuration reste séparée : type d’exercice, paramètres, tours et règle ne sont jamais mélangés.</div>
        </div>
        <div style={{ color: T.text70, fontSize: 9, fontWeight: 900, whiteSpace: "nowrap" }}>{sessions} partie{sessions > 1 ? "s" : ""}</div>
      </div>

      {configOptions.length > 0 && <div style={{ marginBottom: 10, minWidth: 0 }}>
        <div style={{ ...statLabel, marginBottom: 6 }}>CONFIGURATION</div>
        <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 3, scrollbarWidth: "thin" }}>
          {configOptions.map((option) => {
            const on = option.key === effectiveConfigKey;
            return <button
              key={option.key}
              type="button"
              onClick={() => setSelectedConfigKey(option.key)}
              style={{
                flex: "0 0 auto",
                minHeight: 38,
                borderRadius: 999,
                border: `1px solid ${on ? "#ff5159" : "rgba(255,255,255,.13)"}`,
                background: on ? "linear-gradient(180deg,#52131a,#1b090d)" : "rgba(0,0,0,.28)",
                color: "#fff",
                padding: "6px 10px",
                fontSize: "clamp(7.5px,2.4vw,9px)",
                fontWeight: 1000,
                whiteSpace: "nowrap",
                boxShadow: on ? "0 0 12px rgba(255,65,72,.24)" : "none",
              }}
            >{option.exerciseType === 'classic' ? '🎯' : '⚡'} {challengeConfigLabel(option)} · 🔁 {option.visits} <small style={{ opacity: .65 }}>({option.count})</small></button>;
          })}
        </div>
        {activeConfig && <div style={{ marginTop: 5, fontSize: 8, color: T.text70, lineHeight: 1.3 }}>Affichage actuel : {challengeConfigLabel(activeConfig)} · {activeConfig.visits} {activeConfig.exerciseType === 'doubles8' ? 'volées' : 'tours'}.</div>}
      </div>}

      {exercisePortfolio.length > 0 && <div style={{ ...box, marginBottom: 9, padding: 12, borderColor: 'rgba(255,255,255,.12)', background: 'linear-gradient(180deg,rgba(20,23,31,.84),rgba(5,8,13,.92))' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline', marginBottom: 9 }}>
          <div><div style={{ fontSize: 8, color: T.text70, fontWeight: 950, letterSpacing: .7 }}>FICHE JOUEUR · CHALLENGE</div><div style={{ fontSize: 12, fontWeight: 1000, marginTop: 2 }}>RECORDS DES EXERCICES</div></div>
          <div style={{ fontSize: 8, color: T.text70 }}>{exerciseRowsAll.length} partie{exerciseRowsAll.length > 1 ? 's' : ''}</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(145px,100%),1fr))', gap: 7 }}>
          {exercisePortfolio.map((item: any) => {
            const tone = exerciseTone(item.type);
            const targetConfig = configOptions.find((option: any) => option.exerciseType === item.type);
            return <button key={item.type} type="button" onClick={() => targetConfig && setSelectedConfigKey(targetConfig.key)} style={{ minWidth: 0, textAlign: 'left', borderRadius: 12, border: `1px solid ${tone}55`, background: `${tone}0d`, color: '#fff', padding: 9, cursor: targetConfig ? 'pointer' : 'default' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'center' }}><b style={{ color: tone, fontSize: 10, letterSpacing: .5 }}>{exerciseName(item.type)}</b><span style={{ fontSize: 8, opacity: .62 }}>{item.matches} partie{item.matches > 1 ? 's' : ''}</span></div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5, marginTop: 7 }}>
                <span style={{ fontSize: 8, opacity: .65 }}>VALIDATION<strong style={{ display: 'block', fontSize: 15, color: tone }}>{item.averageValidation.toFixed(1)}%</strong></span>
                <span style={{ fontSize: 8, opacity: .65 }}>BEST VALID.<strong style={{ display: 'block', fontSize: 15 }}>{item.bestValidation.toFixed(1)}%</strong></span>
              </div>
              <small style={{ display: 'block', marginTop: 5, opacity: .55, fontSize: 7.5 }}>{item.configs} configuration{item.configs > 1 ? 's' : ''} · meilleur score brut {item.bestScore}</small>
            </button>;
          })}
        </div>
      </div>}

      {exerciseCareer && activeConfig && activeConfig.exerciseType !== 'classic' && <div style={{ ...box, marginBottom: 9, padding: 12, borderColor: `${exerciseTone(exerciseCareer.type)}55`, background: `linear-gradient(180deg,${exerciseTone(exerciseCareer.type)}12,rgba(0,0,0,.24))` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 9 }}>
          <div><div style={{ fontSize: 8, color: T.text70, fontWeight: 950, letterSpacing: .7 }}>RECORDS PERSISTANTS</div><div style={{ fontSize: 12, fontWeight: 1000, color: exerciseTone(exerciseCareer.type), marginTop: 2 }}>{challengeConfigLabel(activeConfig)}</div></div>
          <b style={{ color: exerciseCareer.trendDelta > 0 ? '#20d995' : exerciseCareer.trendDelta < 0 ? '#ff6268' : T.text70, fontSize: 10 }}>{exerciseCareer.trendDelta > 0 ? '+' : ''}{exerciseCareer.trendDelta.toFixed(1)} pts</b>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(105px,100%),1fr))', gap: 6 }}>
          {[
            ['PARTIES', exerciseCareer.matches],
            ['VALIDATION MOY.', `${exerciseCareer.averageValidation.toFixed(1)}%`],
            ['RECORD VALID.', `${exerciseCareer.bestValidation.toFixed(1)}%`],
            ['BEST SÉRIE', exerciseCareer.bestValidatedStreak],
            ['SÉRIE PARFAITE', exerciseCareer.bestPerfectStreak],
          ].map(([label, value]) => <div key={String(label)} style={{ borderRadius: 10, background: 'rgba(255,255,255,.04)', padding: 8 }}><div style={statLabel}>{label}</div><div style={{ ...statValue, color: exerciseTone(exerciseCareer.type), fontSize: 17 }}>{value}</div></div>)}
        </div>

        {exerciseCareer.type === 'grouping' ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(125px,100%),1fr))', gap: 6, marginTop: 7 }}>
          <div style={{ borderRadius: 10, background: 'rgba(255,255,255,.035)', padding: 8 }}><div style={statLabel}>SECTEUR FORT</div><div style={{ ...statValue, color: '#20d995' }}>{exerciseCareer.topSector ? exerciseCareer.topSector.sector : '—'}</div><small style={{ opacity: .6 }}>{exerciseCareer.topSector ? `${exerciseCareer.topSector.hits} hits groupés` : 'Aucun groupement'}</small></div>
          <div style={{ borderRadius: 10, background: 'rgba(255,255,255,.035)', padding: 8 }}><div style={statLabel}>TRIPLETS CUMULÉS</div><div style={{ ...statValue, color: '#20d995' }}>{exerciseCareer.groupingTriplets}</div><small style={{ opacity: .6 }}>{exerciseCareer.groupingPoints} pts groupés</small></div>
          <div style={{ borderRadius: 10, background: 'rgba(255,255,255,.035)', padding: 8 }}><div style={statLabel}>DOUBLETS CUMULÉS</div><div style={{ ...statValue, color: '#20d995' }}>{exerciseCareer.groupingDoublets}</div></div>
        </div> : exerciseCareer.type === 'doubles8' ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(135px,100%),1fr))', gap: 6, marginTop: 7 }}>
          <div style={{ borderRadius: 10, background: 'rgba(32,217,149,.07)', border: '1px solid rgba(32,217,149,.16)', padding: 8 }}><div style={statLabel}>DOUBLE HISTORIQUE FORT</div><b style={{ display: 'block', marginTop: 3, color: '#20d995' }}>{exerciseCareer.strongest?.label || '—'}</b><small style={{ opacity: .62 }}>{exerciseCareer.strongest ? `${exerciseCareer.strongest.validationRate.toFixed(1)}% · ${exerciseCareer.strongest.validated}/${exerciseCareer.strongest.attempts} volées` : 'Aucune donnée'}</small></div>
          <div style={{ borderRadius: 10, background: 'rgba(255,98,104,.06)', border: '1px solid rgba(255,98,104,.15)', padding: 8 }}><div style={statLabel}>DOUBLE À TRAVAILLER</div><b style={{ display: 'block', marginTop: 3, color: '#ff7a80' }}>{exerciseCareer.weakest?.label || '—'}</b><small style={{ opacity: .62 }}>{exerciseCareer.weakest ? `${exerciseCareer.weakest.validationRate.toFixed(1)}% · ${exerciseCareer.weakest.validated}/${exerciseCareer.weakest.attempts} volées` : 'Aucune donnée'}</small></div>
          <div style={{ borderRadius: 10, background: 'rgba(65,185,255,.06)', border: '1px solid rgba(65,185,255,.14)', padding: 8 }}><div style={statLabel}>PHASE PRINCIPALE</div><b style={{ display: 'block', marginTop: 3, color: '#41b9ff' }}>{exerciseCareer.doublesRegularScore} pts</b><small style={{ opacity: .62 }}>{exerciseCareer.doublesRegularHits}/{exerciseCareer.doublesRegularDarts} touches · {exerciseCareer.doublesRegularDarts ? (exerciseCareer.doublesRegularHits / exerciseCareer.doublesRegularDarts * 100).toFixed(1) : '0.0'}%</small></div>
          <div style={{ borderRadius: 10, background: 'rgba(255,176,28,.06)', border: '1px solid rgba(255,176,28,.16)', padding: 8 }}><div style={statLabel}>BONUS CUMULÉ</div><b style={{ display: 'block', marginTop: 3, color: '#ffb01c' }}>{exerciseCareer.doublesBonusScore} pts</b><small style={{ opacity: .62 }}>{exerciseCareer.doublesBonusHits}/{exerciseCareer.doublesBonusDarts} touches bonus</small></div>
        </div> : <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(145px,100%),1fr))', gap: 6, marginTop: 7 }}>
          <div style={{ borderRadius: 10, background: 'rgba(32,217,149,.07)', border: '1px solid rgba(32,217,149,.16)', padding: 8 }}><div style={statLabel}>OBJECTIF HISTORIQUE FORT</div><b style={{ display: 'block', marginTop: 3, color: '#20d995' }}>{exerciseCareer.strongest?.label || '—'}</b><small style={{ opacity: .62 }}>{exerciseCareer.strongest ? `${exerciseCareer.strongest.validationRate.toFixed(1)}% · ${exerciseCareer.strongest.validated}/${exerciseCareer.strongest.attempts}` : 'Aucune donnée'}</small></div>
          <div style={{ borderRadius: 10, background: 'rgba(255,98,104,.06)', border: '1px solid rgba(255,98,104,.15)', padding: 8 }}><div style={statLabel}>{exerciseCareer.type === 'half-it' ? 'ZONE LA PLUS DANGEREUSE' : 'OBJECTIF À TRAVAILLER'}</div><b style={{ display: 'block', marginTop: 3, color: '#ff7a80' }}>{(exerciseCareer.type === 'half-it' ? exerciseCareer.danger : exerciseCareer.weakest)?.label || '—'}</b><small style={{ opacity: .62 }}>{exerciseCareer.type === 'half-it' && exerciseCareer.danger ? `${exerciseCareer.danger.cuts} × ÷2 · ${exerciseCareer.danger.validationRate.toFixed(1)}%` : exerciseCareer.weakest ? `${exerciseCareer.weakest.validationRate.toFixed(1)}% · ${exerciseCareer.weakest.validated}/${exerciseCareer.weakest.attempts}` : 'Aucune donnée'}</small></div>
          {exerciseCareer.type === 'half-it' && <div style={{ borderRadius: 10, background: 'rgba(255,176,28,.06)', border: '1px solid rgba(255,176,28,.16)', padding: 8 }}><div style={statLabel}>DIVISIONS ÷2 CUMULÉES</div><b style={{ display: 'block', marginTop: 3, fontSize: 20, color: '#ffb01c' }}>{exerciseCareer.halfItCuts}</b></div>}
        </div>}

        {exerciseCareer.recent.length > 0 && <div style={{ marginTop: 9 }}>
          <div style={{ ...statLabel, marginBottom: 5 }}>FORME RÉCENTE · VALIDATION</div>
          <div style={{ height: 58, display: 'flex', alignItems: 'flex-end', gap: 4, padding: '4px 2px 0' }}>
            {exerciseCareer.recent.map((row: any, index: number) => <i key={`${row.at}-${index}`} title={`${row.validationRate.toFixed(1)}% · ${row.score} pts`} style={{ flex: 1, minWidth: 7, maxWidth: 28, height: `${Math.max(5, Math.min(100, row.validationRate))}%`, borderRadius: '4px 4px 1px 1px', background: exerciseTone(exerciseCareer.type), opacity: .82 }} />)}
          </div>
        </div>}
      </div>}

      {exerciseProgression && exerciseCareer && activeConfig && activeConfig.exerciseType !== 'classic' && <div style={{ ...box, marginBottom: 9, padding: 12, borderColor: 'rgba(86,196,255,.22)', background: 'linear-gradient(180deg,rgba(20,38,52,.72),rgba(4,9,15,.94))' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 9 }}>
          <div><div style={{ fontSize: 8, color: T.text70, fontWeight: 950, letterSpacing: .7 }}>ANALYSE DE FORME · {challengeConfigLabel(activeConfig)}</div><div style={{ fontSize: 12, fontWeight: 1000, marginTop: 2 }}>PROGRESSION INTELLIGENTE</div></div>
          <b style={{ fontSize: 9, color: exerciseProgression.momentum === 'up' ? '#20d995' : exerciseProgression.momentum === 'down' ? '#ff6268' : T.text70 }}>{exerciseProgression.momentum === 'up' ? '↗ EN PROGRÈS' : exerciseProgression.momentum === 'down' ? '↘ À RELANCER' : exerciseProgression.momentum === 'steady' ? '→ STABLE' : 'PREMIÈRE BASE'}</b>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(132px,100%),1fr))', gap: 6 }}>
          <div style={{ borderRadius: 10, padding: 9, background: 'rgba(255,255,255,.035)' }}><div style={statLabel}>SCORE RÉCENT</div><b style={{ display: 'block', marginTop: 3, fontSize: 18 }}>{exerciseProgression.scoreTrend.current ?? '—'}</b><small style={{ color: exerciseProgression.scoreTrend.delta == null ? T.text70 : exerciseProgression.scoreTrend.delta > 0 ? '#20d995' : exerciseProgression.scoreTrend.delta < 0 ? '#ff7a80' : T.text70 }}>{exerciseProgression.scoreTrend.delta == null ? 'Référence en construction' : `${exerciseProgression.scoreTrend.delta > 0 ? '+' : ''}${exerciseProgression.scoreTrend.delta.toFixed(1)} pts vs période précédente`}</small></div>
          <div style={{ borderRadius: 10, padding: 9, background: 'rgba(255,255,255,.035)' }}><div style={statLabel}>VALIDATION RÉCENTE</div><b style={{ display: 'block', marginTop: 3, fontSize: 18, color: exerciseTone(exerciseCareer.type) }}>{exerciseProgression.validationTrend.current == null ? '—' : `${exerciseProgression.validationTrend.current.toFixed(1)}%`}</b><small style={{ color: exerciseProgression.validationTrend.delta == null ? T.text70 : exerciseProgression.validationTrend.delta > 0 ? '#20d995' : exerciseProgression.validationTrend.delta < 0 ? '#ff7a80' : T.text70 }}>{exerciseProgression.validationTrend.delta == null ? 'Référence en construction' : `${exerciseProgression.validationTrend.delta > 0 ? '+' : ''}${exerciseProgression.validationTrend.delta.toFixed(1)} pts vs période précédente`}</small></div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(150px,100%),1fr))', gap: 6, marginTop: 7 }}>
          {exerciseCareer.type === 'grouping' ? <>
            <div style={{ borderRadius: 10, padding: 9, background: 'rgba(32,217,149,.07)', border: '1px solid rgba(32,217,149,.15)' }}><div style={statLabel}>FORCE ACTUELLE</div><b style={{ display: 'block', marginTop: 3, color: '#20d995' }}>{groupingCurrentForm?.strongest ? `SECTEUR ${groupingCurrentForm.strongest.sector}` : '—'}</b><small style={{ opacity: .62 }}>{groupingCurrentForm?.strongest ? `${groupingCurrentForm.strongest.average.toFixed(1)} hit${groupingCurrentForm.strongest.average > 1 ? 's' : ''} groupé${groupingCurrentForm.strongest.average > 1 ? 's' : ''} / partie récente` : 'Pas encore assez de données'}</small></div>
            <div style={{ borderRadius: 10, padding: 9, background: 'rgba(255,98,104,.06)', border: '1px solid rgba(255,98,104,.14)' }}><div style={statLabel}>À TRAVAILLER</div><b style={{ display: 'block', marginTop: 3, color: '#ff7a80' }}>{groupingCurrentForm?.weakest ? `SECTEUR ${groupingCurrentForm.weakest.sector}` : '—'}</b><small style={{ opacity: .62 }}>{groupingCurrentForm?.weakest ? `${groupingCurrentForm.weakest.average.toFixed(1)} hit${groupingCurrentForm.weakest.average > 1 ? 's' : ''} groupé${groupingCurrentForm.weakest.average > 1 ? 's' : ''} / partie récente` : 'Pas encore assez de données'}</small></div>
          </> : <>
            <div style={{ borderRadius: 10, padding: 9, background: 'rgba(32,217,149,.07)', border: '1px solid rgba(32,217,149,.15)' }}><div style={statLabel}>FORCE ACTUELLE</div><b style={{ display: 'block', marginTop: 3, color: '#20d995' }}>{exerciseProgression.currentStrength ? objectiveName(exerciseProgression.currentStrength.key) : '—'}</b><small style={{ opacity: .62 }}>{exerciseProgression.currentStrength ? `${exerciseProgression.currentStrength.rate.toFixed(1)}% sur la période récente` : 'Pas encore assez de données'}</small></div>
            <div style={{ borderRadius: 10, padding: 9, background: 'rgba(255,98,104,.06)', border: '1px solid rgba(255,98,104,.14)' }}><div style={statLabel}>À TRAVAILLER</div><b style={{ display: 'block', marginTop: 3, color: '#ff7a80' }}>{exerciseProgression.currentWeakness ? objectiveName(exerciseProgression.currentWeakness.key) : '—'}</b><small style={{ opacity: .62 }}>{exerciseProgression.currentWeakness ? `${exerciseProgression.currentWeakness.rate.toFixed(1)}% sur la période récente` : 'Pas encore assez de données'}</small></div>
          </>}
          <div style={{ borderRadius: 10, padding: 9, background: 'rgba(65,185,255,.06)', border: '1px solid rgba(65,185,255,.14)' }}><div style={statLabel}>MEILLEURE PROGRESSION RÉCENTE</div>{exerciseCareer.type === 'grouping' ? <><b style={{ display: 'block', marginTop: 3, color: '#41b9ff' }}>{exerciseProgression.bestSectorProgress ? `SECTEUR ${exerciseProgression.bestSectorProgress.sector}` : '—'}</b><small style={{ opacity: .62 }}>{exerciseProgression.bestSectorProgress ? `+${exerciseProgression.bestSectorProgress.delta.toFixed(1)} hit${exerciseProgression.bestSectorProgress.delta > 1 ? 's' : ''} groupé${exerciseProgression.bestSectorProgress.delta > 1 ? 's' : ''} / partie` : 'Aucune hausse mesurable'}</small></> : <><b style={{ display: 'block', marginTop: 3, color: '#41b9ff' }}>{exerciseProgression.bestObjectiveProgress ? objectiveName(exerciseProgression.bestObjectiveProgress.objective) : '—'}</b><small style={{ opacity: .62 }}>{exerciseProgression.bestObjectiveProgress ? `+${exerciseProgression.bestObjectiveProgress.delta.toFixed(1)} pts de validation` : 'Aucune hausse mesurable'}</small></>}</div>
          <div style={{ borderRadius: 10, padding: 9, background: 'rgba(255,176,28,.05)', border: '1px solid rgba(255,176,28,.13)' }}><div style={statLabel}>{exerciseCareer.type === 'grouping' ? 'SECTEUR EN RECUL' : 'OBJECTIF EN RECUL'}</div>{exerciseCareer.type === 'grouping' ? <><b style={{ display: 'block', marginTop: 3, color: '#ffb01c' }}>{exerciseProgression.biggestSectorDrop ? `SECTEUR ${exerciseProgression.biggestSectorDrop.sector}` : '—'}</b><small style={{ opacity: .62 }}>{exerciseProgression.biggestSectorDrop ? `${exerciseProgression.biggestSectorDrop.delta.toFixed(1)} hit${Math.abs(exerciseProgression.biggestSectorDrop.delta) > 1 ? 's' : ''} groupé${Math.abs(exerciseProgression.biggestSectorDrop.delta) > 1 ? 's' : ''} / partie` : 'Aucun recul mesurable'}</small></> : <><b style={{ display: 'block', marginTop: 3, color: '#ffb01c' }}>{exerciseProgression.biggestObjectiveDrop ? objectiveName(exerciseProgression.biggestObjectiveDrop.objective) : '—'}</b><small style={{ opacity: .62 }}>{exerciseProgression.biggestObjectiveDrop ? `${exerciseProgression.biggestObjectiveDrop.delta.toFixed(1)} pts de validation` : 'Aucun recul mesurable'}</small></>}</div>
        </div>

        <div style={{ marginTop: 10, borderTop: '1px solid rgba(255,255,255,.08)', paddingTop: 9 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline', marginBottom: 6 }}><div style={{ ...statLabel, color: '#fff', opacity: .85 }}>HISTORIQUE DES RECORDS</div><small style={{ opacity: .5 }}>{exerciseProgression.recordEvents.length} record{exerciseProgression.recordEvents.length > 1 ? 's' : ''} battu{exerciseProgression.recordEvents.length > 1 ? 's' : ''}</small></div>
          {exerciseProgression.recentRecordEvents.length ? <div style={{ display: 'grid', gap: 5 }}>{exerciseProgression.recentRecordEvents.map((event: any) => <div key={event.id} style={{ display: 'grid', gridTemplateColumns: '54px minmax(0,1fr) auto', gap: 7, alignItems: 'center', borderRadius: 9, background: 'rgba(255,255,255,.035)', padding: '7px 8px' }}><span style={{ fontSize: 8, opacity: .55 }}>{exerciseRecordDate(event.at)}</span><span style={{ minWidth: 0 }}><b style={{ display: 'block', fontSize: 9 }}>{exerciseRecordLabel(event.kind)}</b><small style={{ opacity: .55 }}>ancien {exerciseRecordValue(event.kind, event.previous)}</small></span><strong style={{ color: '#20d995', fontSize: 11 }}>{exerciseRecordValue(event.kind, event.value)}</strong></div>)}</div> : <div style={{ fontSize: 9, color: T.text70, lineHeight: 1.35 }}>La première performance sert de référence. Les prochains records battus apparaîtront ici automatiquement.</div>}
        </div>
      </div>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(118px,100%),1fr))", gap: 7, minWidth: 0 }}>
        {[
          ["PARTIES", sessions],
          ["SCORE MOYEN", avgScore.toFixed(1)],
          ["BEST SCORE", bestScore],
          ["PRÉCISION", `${accuracy.toFixed(1)}%`],
          ["MISS", `${missPct.toFixed(1)}%`],
          ["BEST SUITE", bestStreak],
          ["BEST VOLÉE", bestVisit],
          ["MOY. / VOLÉE", avgVisit.toFixed(1)],
          ["MEILLEURE FLÉCHETTE", bestPosition?.attempts ? `#${bestPosition.position} · ${bestPosition.accuracy.toFixed(1)}%` : "—"],
          ["FLÉCHETTES", totalDarts],
        ].map(([label, value]) => <div key={String(label)} style={box}><div style={statLabel}>{label}</div><div style={statValue}>{value}</div></div>)}
      </div>

      <div style={{ ...box, marginTop: 9, padding: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 6 }}>
          <div style={{ fontWeight: 1000, fontSize: 11, color: "#ff6268", letterSpacing: .7 }}>ÉVOLUTION DU SCORE</div>
          <div style={{ fontSize: 9, color: T.text70 }}>24 dernières parties maximum</div>
        </div>
        <svg viewBox={`0 0 ${chartW} ${chartH}`} role="img" aria-label="Évolution du score Challenge" style={{ width: "100%", minHeight: 190, display: "block" }}>
          {[0, .25, .5, .75, 1].map((ratio) => {
            const y = py + ratio * (chartH - py * 2);
            const val = Math.round(maxScore - ratio * range);
            return <g key={ratio}><line x1={px} y1={y} x2={chartW-px} y2={y} stroke="rgba(255,255,255,.08)" strokeWidth="1"/><text x="4" y={y+4} fill="rgba(255,255,255,.45)" fontSize="10">{val}</text></g>;
          })}
          {polyline ? <polyline points={polyline} fill="none" stroke="#ff555b" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/> : null}
          {chartPoints.map((point: any, index: number) => <g key={`${point.row.id}-${index}`}><circle cx={point.x} cy={point.y} r="5" fill="#ff555b" stroke="#fff" strokeWidth="1.5"/><title>{`Partie ${rows.length-evolution.length+index+1} · ${point.row.score} pts · ${point.row.exerciseType === 'classic' ? `cible ${point.row.target}` : exerciseName(point.row.exerciseType, point.row.leaderboardTarget)}`}</title></g>)}
        </svg>
      </div>

      <div style={{ ...box, marginTop: 9, padding: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 6 }}>
          <div style={{ fontWeight: 1000, fontSize: 11, color: "#ff6268", letterSpacing: .7 }}>ÉVOLUTION DE LA PRÉCISION</div>
          <div style={{ fontSize: 9, color: T.text70 }}>même configuration uniquement</div>
        </div>
        <svg viewBox={`0 0 ${chartW} ${chartH}`} role="img" aria-label="Évolution de la précision Challenge" style={{ width: "100%", minHeight: 170, display: "block" }}>
          {[0,25,50,75,100].map((value) => {
            const y = chartH - py - (value / 100) * (chartH - py * 2);
            return <g key={value}><line x1={px} y1={y} x2={chartW-px} y2={y} stroke="rgba(255,255,255,.08)" strokeWidth="1"/><text x="3" y={y+4} fill="rgba(255,255,255,.45)" fontSize="10">{value}%</text></g>;
          })}
          {accuracyPolyline ? <polyline points={accuracyPolyline} fill="none" stroke="#ffb01c" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/> : null}
          {accuracyPoints.map((point: any, index: number) => <g key={`accuracy-${point.row.id}-${index}`}><circle cx={point.x} cy={point.y} r="5" fill="#ffb01c" stroke="#fff" strokeWidth="1.5"/><title>{`Partie ${rows.length-evolution.length+index+1} · ${point.value.toFixed(1)}%`}</title></g>)}
        </svg>
      </div>

      <div style={{ ...box, marginTop: 9, padding: 12 }}>
        <div style={{ ...statLabel, marginBottom: 10 }}>HITS PAR TYPE — BARRES</div>
        <div style={{ height: 176, display: "grid", gridTemplateColumns: "repeat(6,minmax(0,1fr))", gap: 7, alignItems: "end", minWidth: 0 }}>
          {hitBarRows.map((item) => {
            const height = Math.max(item.value > 0 ? 5 : 0, (Number(item.value || 0) / maxHitBar) * 128);
            return <div key={item.label} style={{ minWidth: 0, height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", gap: 4 }}>
              <b style={{ fontSize: "clamp(9px,2.5vw,12px)", color: item.tone }}>{item.value}</b>
              <div style={{ width: "min(34px,80%)", height, minHeight: item.value > 0 ? 5 : 1, borderRadius: "7px 7px 2px 2px", background: item.tone, boxShadow: `0 0 10px ${item.tone}55` }}/>
              <span style={{ fontSize: "clamp(7px,2vw,9px)", color: T.text70, fontWeight: 1000, whiteSpace: "nowrap" }}>{item.label}</span>
            </div>;
          })}
        </div>
      </div>

      <div style={{ ...box, marginTop: 9 }}>
        <div style={{ ...statLabel, marginBottom: 7 }}>RÉPARTITION DES IMPACTS</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(54px,1fr))", gap: 5, minWidth: 0 }}>
          {[["S",ringTotals.S],["D",ringTotals.D],["T",ringTotals.T],["25",ringTotals.B25],["50",ringTotals.B50],["MISS",ringTotals.MISS]].map(([label, value]) => <div key={String(label)} style={{ borderRadius: 10, background: "rgba(255,255,255,.045)", padding: "7px 4px", textAlign: "center" }}><div style={{ fontSize: 8, opacity: .58, fontWeight: 950 }}>{label}</div><div style={{ marginTop: 2, fontWeight: 1000, fontSize: 15 }}>{value}</div></div>)}
        </div>
      </div>

      <div style={{ ...box, marginTop: 9 }}>
        <div style={{ ...statLabel, marginBottom: 8 }}>PRÉCISION PAR FLÉCHETTE</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(180px,100%),1fr))", gap: 7, minWidth: 0 }}>
          {positionTotals.map((pos: any) => <div key={pos.position} style={{ borderRadius: 11, background: "rgba(255,255,255,.035)", border: "1px solid rgba(255,255,255,.07)", padding: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 5 }}><b style={{ fontSize: 9 }}>FLÉCHETTE {pos.position}</b><strong style={{ color: "#ff6268", fontSize: 16 }}>{pos.accuracy.toFixed(1)}%</strong></div>
            <div style={{ height: 6, borderRadius: 999, background: "rgba(255,255,255,.08)", overflow: "hidden", margin: "6px 0" }}><i style={{ display: "block", height: "100%", width: `${Math.min(100,pos.accuracy)}%`, borderRadius: 999, background: "linear-gradient(90deg,#ff4148,#ffb01c)" }}/></div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 4, fontSize: 8 }}>{[["S",pos.S],["D",pos.D],["T",pos.T],["25",pos.B25],["50",pos.B50],["MISS",pos.MISS]].map(([label,count]:any)=><span key={String(label)} style={{ padding: 4, borderRadius: 6, background: "rgba(0,0,0,.2)", textAlign: "center" }}>{label} <b>{pos.attempts ? ((Number(count)/pos.attempts)*100).toFixed(1) : "0.0"}%</b><small style={{ display: "block", opacity: .55 }}>{count}</small></span>)}</div>
          </div>)}
        </div>
      </div>

      <div style={{ ...box, marginTop: 9 }}>
        <div style={{ ...statLabel, marginBottom: 8 }}>CAMEMBERT DES IMPACTS</div>
        {(() => { const parts = [["S",ringTotals.S,"#169cff"],["D",ringTotals.D,"#ff3b48"],["T",ringTotals.T,"#ffad19"],["25",ringTotals.B25,"#10d47b"],["50",ringTotals.B50,"#bc55ff"],["MISS",ringTotals.MISS,"#758196"]] as any[]; const total=Math.max(1,parts.reduce((a,p)=>a+Number(p[1]||0),0)); let cursor=0; const stops=parts.filter(p=>p[1]>0).map(p=>{const start=cursor;cursor+=Number(p[1])/total*100;return `${p[2]} ${start}% ${cursor}%`}); return <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}><div style={{ width: 132, height: 132, borderRadius: "50%", background: stops.length ? `conic-gradient(${stops.join(",")})` : "#1a2330", display: "grid", placeItems: "center" }}><div style={{ width: 72, height: 72, borderRadius: "50%", background: "#0a1018", display: "grid", placeItems: "center", textAlign: "center", fontWeight: 1000 }}>{accuracy.toFixed(1)}%<small style={{ display: "block", fontSize: 7, opacity: .55 }}>PRÉCISION</small></div></div><div style={{ flex: 1, minWidth: 160, display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 5 }}>{parts.map(p=><div key={p[0]} style={{ display: "grid", gridTemplateColumns: "9px 1fr auto", gap: 5, alignItems: "center", fontSize: 9 }}><i style={{ width: 9, height: 9, borderRadius: "50%", background: p[2] }}/><b>{p[0]}</b><span>{p[1]}</span></div>)}</div></div>; })()}
      </div>

      <div style={{ ...box, marginTop: 9 }}>
        <div style={{ ...statLabel, marginBottom: 7 }}>DERNIÈRES PARTIES</div>
        <div style={{ display: "grid", gap: 5 }}>
          {[...rows].reverse().slice(0, 8).map((row: any) => <div key={row.id} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gridTemplateAreas: "'meta score' 'meta darts'", gap: "2px 8px", alignItems: "center", padding: "7px 8px", borderRadius: 10, background: "rgba(255,255,255,.035)", minWidth: 0 }}><span style={{ gridArea: "meta", minWidth: 0, fontSize: "clamp(8px,2.3vw,9.5px)", lineHeight: 1.25, color: T.text70, overflowWrap: "anywhere" }}>{new Date(row.at).toLocaleDateString()} · {row.exerciseType === 'classic' ? `cible ${row.target}` : exerciseName(row.exerciseType, row.leaderboardTarget)} · {row.visits || "—"} tours</span><b style={{ gridArea: "score", color: "#ff656b", whiteSpace: "nowrap", fontSize: "clamp(10px,2.8vw,13px)" }}>{row.score} pts</b><em style={{ gridArea: "darts", fontStyle: "normal", fontSize: 8, opacity: .65, whiteSpace: "nowrap", textAlign: "right" }}>{row.darts} fl.</em></div>)}
        </div>
      </div>
    </div>
  );
}

export default function StatsHub({

go,
  tab, // "stats" | "training" | "history"
  memHistory,
  initialPlayerId,
  initialStatsSubTab,
  mode = "active", // "active" = joueur actif, "locals" = profils locaux + bots
  playerId,
  sportOverride,
}: Props) {
  // CSS shimmer
  useInjectStatsNameCss();

  // ============================================================
  // ✅ store snapshot (required by some sport-specific pages)
  // StatsHub est historiquement appelé sans prop `store`, mais certaines pages
  // (ex: Mölkky stats pages) attendent {profiles, activeProfileId, history}.
  // On hydrate donc ici un snapshot léger depuis IDB.
  // ============================================================
  const initialProfileSafety = React.useMemo(() => {
    try { return getCachedLocalProfilesForSafety(); } catch { return null; }
  }, []);
  const [store, setStore] = React.useState<any>(() => ({
    profiles: initialProfileSafety?.profiles || [],
    activeProfileId: initialProfileSafety?.activeProfileId || null,
    // Ne jamais recopier store.history dans l'état de StatsHub : c'est le bloc
    // le plus volumineux et History/IndexedDB est déjà la source de vérité.
    history: [],
  }));

  React.useEffect(() => {
    let alive = true;
    let timer: number | null = null;
    let idleId: any = null;

    const refreshFromTinyProfileCache = () => {
      try {
        const cached = getCachedLocalProfilesForSafety();
        if (!alive || !cached?.profiles?.length) return false;
        React.startTransition(() => setStore((prev: any) => ({
          ...(prev || {}),
          profiles: cached.profiles,
          activeProfileId: cached.activeProfileId || prev?.activeProfileId || null,
          history: [],
        })));
        return true;
      } catch {
        return false;
      }
    };

    const loadFallbackOnlyWhenIdle = () => {
      if (refreshFromTinyProfileCache()) return;
      const run = async () => {
        try {
          const loaded: any = await loadStore<any>();
          if (!alive || !loaded) return;
          React.startTransition(() => setStore({
            profiles: Array.isArray(loaded?.profiles) ? loaded.profiles : [],
            activeProfileId: loaded?.activeProfileId ?? null,
            history: [],
          }));
        } catch {}
      };
      const ric: any = (window as any).requestIdleCallback;
      if (typeof ric === "function") idleId = ric(() => void run());
      else timer = window.setTimeout(() => void run(), isConstrainedStatsDevice() ? 4500 : 1200);
    };

    loadFallbackOnlyWhenIdle();
    const onUpd = () => refreshFromTinyProfileCache();
    window.addEventListener("dc-store-updated", onUpd as any);
    return () => {
      alive = false;
      if (timer != null) window.clearTimeout(timer);
      try { if (idleId != null) (window as any).cancelIdleCallback?.(idleId); } catch {}
      window.removeEventListener("dc-store-updated", onUpd as any);
    };
  }, []);

  const [nasBusy, setNasBusy] = React.useState<null | "backup" | "restore">(null);
  const [nasStatus, setNasStatus] = React.useState<string>("");

  async function handleStatsNasBackup() {
    if (nasBusy) return;
    setNasBusy("backup");
    setNasStatus("⏳ Synchronisation NAS en cours...");
    try {
      const res: any = await pushNasAccountSnapshot();
      const summary = await computeNasSyncSummary();
      const msg = `✅ Synchro NAS terminée — profils:${summary.profiles} bots:${summary.bots} dartsets:${summary.dartSets} historique:${summary.history}`;
      setNasStatus(msg);
      try { window.alert(msg); } catch {}
      return res;
    } catch (err: any) {
      const msg = `❌ Synchro NAS impossible : ${err?.message || err}`;
      setNasStatus(msg);
      try { window.alert(msg); } catch {}
    } finally {
      setNasBusy(null);
    }
  }

  async function handleStatsNasRestore() {
    if (nasBusy) return;
    const ok = window.confirm("Recharger la sauvegarde NAS sur cet appareil ?\n\nCela remplace les données locales par le snapshot NAS.");
    if (!ok) return;
    setNasBusy("restore");
    setNasStatus("⏳ Rechargement NAS en cours...");
    try {
      const res: any = await pullNasAccountSnapshot();
      const summary = await computeNasSyncSummary();
      const msg = `✅ Rechargement NAS terminé — profils:${summary.profiles} bots:${summary.bots} dartsets:${summary.dartSets} historique:${summary.history}`;
      setNasStatus(msg);
      try { window.alert(msg); } catch {}
      try { window.location.reload(); } catch {}
      return res;
    } catch (err: any) {
      const msg = `❌ Rechargement NAS impossible : ${err?.message || err}`;
      setNasStatus(msg);
      try { window.alert(msg); } catch {}
    } finally {
      setNasBusy(null);
    }
  }

  
  const { sport } = useSport();
  const { lang } = useLang();
  const effectiveSport = lc(sportOverride || sport);
  const isDiceSport = effectiveSport.includes("dice");
  const isMolkkySport = effectiveSport === "molkky";
  const isBabyFootSport = effectiveSport === "babyfoot";
  const isPingPongSport = effectiveSport === "pingpong";
const { enabled: devModeEnabled } = useDevMode();
  const [showRuntimeDebug, setShowRuntimeDebug] = React.useState(false);
  const STATS_DEBUG = devModeEnabled && showRuntimeDebug;
  const [dartSetDiagnostic, setDartSetDiagnostic] = React.useState<any>(null);

  React.useEffect(() => {
    const onDiag = (event: Event) => {
      const detail = (event as CustomEvent)?.detail || null;
      setDartSetDiagnostic(detail);
    };
    window.addEventListener("dc-stats-dartsets-diagnostic", onDiag as EventListener);
    return () => window.removeEventListener("dc-stats-dartsets-diagnostic", onDiag as EventListener);
  }, []);

  React.useEffect(() => {
    if (!devModeEnabled) {
      setShowRuntimeDebug(false);
      return;
    }
    try {
      const v = localStorage.getItem("dc_stats_runtime_debug");
      if (v === "1") setShowRuntimeDebug(true);
    } catch {}
  }, [devModeEnabled]);



  // Bootstrap non bloquant : la page Stats ne reconstruit JAMAIS l'index au montage.
  // Elle lit d'abord le snapshot existant. Une migration est seulement planifiée
  // si aucun index n'existe encore, après plusieurs frames et sans timeout idle forcé.
  React.useEffect(() => {
    let cancelled = false;
    let timer: number | null = null;
    let idleId: any = null;

    const check = async () => {
      try {
        const cached = await loadStatsIndex();
        if (cancelled || cached) return;
        const schedule = () => {
          if (cancelled) return;
          void scheduleStatsIndexRefresh({
            includeNonFinished: false,
            persist: true,
            debounceMs: 2500,
            reason: "stats-first-cache-migration",
          });
        };
        const ric: any = (window as any)?.requestIdleCallback;
        if (typeof ric === "function") idleId = ric(schedule);
        else timer = window.setTimeout(schedule, isConstrainedStatsDevice() ? 5000 : 2200);
      } catch {}
    };

    timer = window.setTimeout(() => { void check(); }, 650);
    return () => {
      cancelled = true;
      if (timer != null) window.clearTimeout(timer);
      try { if (idleId != null) (window as any)?.cancelIdleCallback?.(idleId); } catch {}
    };
  }, []);

// ============================================================
// 🔎 DEBUG TEMPORAIRE — vérifier IndexedDB (History)
// Désactivé par défaut sur mobile pour éviter de charger/logguer trop.
// Activer via localStorage.setItem("dc_stats_debug_probe","1")
// ============================================================
React.useEffect(() => {
  let enabled = false;
  try {
    enabled = localStorage.getItem("dc_stats_debug_probe") === "1";
  } catch {}
  if (!enabled) return;

  try {
    const anyIDB: any = indexedDB as any;
    if (typeof anyIDB !== "undefined" && typeof anyIDB.databases === "function") {
      anyIDB.databases().then((dbs: any[]) => {
        if (STATS_HUB_DEBUG) console.log("[IDB] databases =", dbs);
      });
    }
  } catch (e) {
    console.warn("[IDB] databases() failed", e);
  }

  History.list()
    .then((rows: any[]) => {
      if (STATS_HUB_DEBUG) console.log("[DEBUG] History.list count =", rows?.length || 0);
      if (STATS_HUB_DEBUG) console.log("[DEBUG] History.sample =", rows?.[0]);
    })
    .catch((e: any) => {
      console.warn("[DEBUG] History.list error =", e);
    });
}, []);

// -- 0) BOT helper --
function isBotPlayer(p: PlayerLite): boolean {
  const name = lc(p?.name);
  const id = lc(p?.id);
  return (
    id.startsWith("bot_") ||
    id.startsWith("bot:") ||
    name.includes("bot") ||
    name.includes("[bot]")
  );
}

// -- 0 bis) PROFIL ACTUEL (via hook, safe) --
const cp = useCurrentProfile();
const profile = cp ?? null;

// -- 1) Carrousel des modes --
const modeDefs = React.useMemo(
  () =>
    isDiceSport
      ? [{ key: "dashboard", label: "Dashboard global" }]
      : isMolkkySport
        ? [
            { key: "dashboard", label: "Dashboard global" },
            { key: "leaderboards", label: "Classements" },
            { key: "history", label: "Historique" },
          ]
        : (isBabyFootSport || isPingPongSport)
          ? [
              { key: "dashboard", label: "Dashboard global" },
              { key: "leaderboards", label: "Classements" },
            ]
          : [
              { key: "dashboard", label: "Dashboard global" },
              { key: "dartsets", label: "Mes fléchettes" },
              { key: "x01_multi", label: "X01 multi" },
              { key: "x01_compare", label: "Comparateur X01" },
              { key: "cricket", label: "Cricket" },
              { key: "shanghai", label: "Shanghai" },
              { key: "killer", label: "Killer" },
              { key: "challenge", label: "Challenge" },
              { key: "super_bull", label: "SUPER BULL" },
              { key: "game_170", label: "170" },
              { key: "jdc", label:"JDC" },
              { key: "happy_mille", label: "HAPPY MILLE" },
              { key: "golf", label: "Golf" },
              { key: "battle_royale", label: "Battle Royale" },
              { key: "warfare", label: "Warfare" },
              { key: "five_lives", label: "Les 5 vies" },
              { key: "top_10", label: "TOP 10" },
              { key: "tic_tac_toe", label: "MORPION" },
              { key: "gros_6", label: "GROS 6" },
              { key: "scram", label: "SCRAM" },
              { key: "baseball", label: "Baseball" },
              { key: "attrape_moi", label: "Attrape-moi" },
              { key: "president", label: "Président" },
              { key: "bobs_27", label: "Bob’s 27" },
              { key: "bowling", label: "Bowling" },
              { key: "halve_it", label: "HALVE-IT" },
              { key: "split_score", label: "SPLIT SCORE" },
              { key: "shooter", label: "SHOOTER" },
              { key: "darts_racer", label: "DARTS RACER" },
              { key: "darts_poker", label: "DARTS POKER" },
              { key: "castle", label: "CASTLE" },
              { key: "gotcha", label: "GOTCHA" },
              { key: "hare_hounds", label: "HARE & HOUNDS" },
              { key: "pendu", label: "PENDU" },
              { key: "menteur", label: "MENTEUR" },
              { key: "crados", label: "CRADOS" },
              { key: "fifty_one_by_five", label: "51 BY 5" },
              { key: "looper", label: "LOOPER" },
              { key: "call_three", label: "CALL THREE" },
              { key: "steeplechase", label: "STEEPLECHASE" },
              { key: "cargo", label: "CARGO" },
              { key: "ocean_control", label: "OCEAN CONTROL" },
              { key: "football", label: "DARTS FOOTBALL" },
              { key: "prisoner", label: "Prisoner" },
              { key: "capital", label: "Capital" },
              { key: "loterie", label: "LOTERIE" },
              { key: "batard", label: "BÂTARD" },
              { key: "territories", label: "Territories" },
              { key: "darts_firefighter", label: "DARTS FIREFIGHTER" },
              { key: "spider", label: "SPIDER" },
              { key: "tour_de_l_horloge", label: "Tour de l’Horloge" },
              { key: "leaderboards", label: "Classements" },
              { key: "history", label: "Historique" },
            ],
  [isDiceSport, isMolkkySport, isBabyFootSport, isPingPongSport]
);

const totalModes = modeDefs.length;

const initialModeIndex = React.useMemo(() => {
  if (!initialStatsSubTab) return 0;
  const idx = modeDefs.findIndex((m) => m.key === initialStatsSubTab);
  return idx >= 0 ? idx : 0;
}, [initialStatsSubTab, modeDefs]);

const [modeIndex, setModeIndex] = React.useState(initialModeIndex);
const currentMode = modeDefs[modeIndex]?.key ?? "dashboard";
const currentModeLabel = modeDefs[modeIndex]?.label ?? "Dashboard global";

const goPrevMode = React.useCallback(() => {
  if (totalModes <= 1) return;
  setModeIndex((i) => (i - 1 + totalModes) % totalModes);
}, [totalModes]);

const goNextMode = React.useCallback(() => {
  if (totalModes <= 1) return;
  setModeIndex((i) => (i + 1) % totalModes);
}, [totalModes]);

const canScrollModes = totalModes > 1;

// Premier paint prioritaire sur mobile : les lecteurs IndexedDB, décompressions et
// agrégateurs ne sont activés qu'après que la page et son snapshot aient été peints.
const [heavyStatsReady, setHeavyStatsReady] = React.useState(false);
React.useEffect(() => {
  setHeavyStatsReady(false);
  if (typeof window === "undefined") return;
  let raf1 = 0;
  let raf2 = 0;
  let timer: number | null = null;
  const constrained = isConstrainedStatsDevice();
  raf1 = window.requestAnimationFrame(() => {
    raf2 = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        React.startTransition(() => setHeavyStatsReady(true));
      }, constrained ? 420 : 90);
    });
  });
  return () => {
    if (raf1) window.cancelAnimationFrame(raf1);
    if (raf2) window.cancelAnimationFrame(raf2);
    if (timer != null) window.clearTimeout(timer);
  };
}, [currentMode]);

// The Dart dashboard also needs the normalized history for its player list and
// statistics. Excluding "dashboard" here left nmEffective empty, which made
// the active profile disappear despite History V4 being populated.
const needsStatsHistory = heavyStatsReady && (
  (isDiceSport || isMolkkySport || isBabyFootSport || isPingPongSport)
    ? currentMode === "dashboard"
    : !["x01_multi", "dartsets", "history", "leaderboards"].includes(currentMode)
);

// ==========================
// ✅ NEW — History normalisée (PHASE 2)
// ==========================
const [normalizedMatches, setNormalizedMatches] = React.useState<NormalizedMatch[]>(
  []
);
const [normalizedHistoryLoaded, setNormalizedHistoryLoaded] = React.useState(false);

// ✅ Charge l'historique normalisé (source unique pour stats, à terme)
React.useEffect(() => {
  if (!needsStatsHistory) {
    setNormalizedMatches([]);
    setNormalizedHistoryLoaded(false);
    return;
  }
  let mounted = true;

  const load = async () => {
    setNormalizedHistoryLoaded(false);
    try {
      const nm = await loadNormalizedHistory();
      if (!mounted) return;
      setNormalizedMatches(takeRecent(Array.isArray(nm) ? nm : [], STATSHUB_HISTORY_LIGHT_CAP));
    } catch {
      if (!mounted) return;
      setNormalizedMatches([]);
    } finally {
      if (mounted) setNormalizedHistoryLoaded(true);
    }
  };

  load();

  const onUpd = () => load();

  if (typeof window !== "undefined") {
    window.addEventListener("dc-history-updated", onUpd as any);
  }

  return () => {
    mounted = false;
    if (typeof window !== "undefined") {
      window.removeEventListener("dc-history-updated", onUpd as any);
    }
  };
}, [needsStatsHistory]);


// -- 2) Historiques (legacy + api + mem) --
// History/IndexedDB est désormais l'unique source lourde. On ne décompresse plus
// le store complet une seconde fois pour récupérer une copie legacy de history.
const storeHistory: SavedMatch[] = [];
const apiHistory = useHistoryAPI(needsStatsHistory, currentMode);

const [storeProfiles, setStoreProfiles] = React.useState<PlayerLite[]>(() => {
  const src = Array.isArray(initialProfileSafety?.profiles) ? initialProfileSafety!.profiles : [];
  return src.map((p: any) => ({
    ...p,
    id: String(p.id ?? p.profileId ?? p.playerId ?? p.userId ?? p.name),
    playerId: p.playerId ?? p.id ?? null,
    profileId: p.profileId ?? p.id ?? null,
    userId: p.userId ?? null,
    name: pickPlayerName(p),
    displayName: p.displayName ?? null,
    nickname: p.nickname ?? null,
    avatarDataUrl: pickPlayerAvatar(p),
    avatarUrl: p.avatarUrl ?? p.avatar_url ?? null,
    avatar: p.avatar ?? null,
    isBot: false,
  }));
});
const [linkedProfileProjection, setLinkedProfileProjection] = React.useState<any>(() => ({
  profiles: [],
  history: [],
  byLocalProfileId: {},
  snapshots: [],
}));

React.useEffect(() => {
  let mounted = true;

  const refresh = () => {
    try {
      const cached = getCachedLocalProfilesForSafety();
      const profileArr: PlayerLite[] = Array.isArray(cached?.profiles)
        ? cached!.profiles.map((p: any) => ({
            ...p,
            id: String(p.id ?? p.profileId ?? p.playerId ?? p.userId ?? p.name),
            playerId: p.playerId ?? p.id ?? null,
            profileId: p.profileId ?? p.id ?? null,
            userId: p.userId ?? null,
            name: pickPlayerName(p),
            displayName: p.displayName ?? null,
            nickname: p.nickname ?? null,
            avatarDataUrl: pickPlayerAvatar(p),
            avatarUrl: p.avatarUrl ?? p.avatar_url ?? null,
            avatar: p.avatar ?? null,
            isBot: false,
          }))
        : [];

      let botArr: PlayerLite[] = [];
      try {
        botArr = loadBots().map((b: any) => ({
          ...b,
          id: String(b.id ?? b.profileId ?? b.playerId ?? b.name),
          playerId: b.playerId ?? b.id ?? null,
          profileId: b.profileId ?? b.id ?? null,
          name: pickPlayerName(b),
          displayName: b.displayName ?? null,
          nickname: b.nickname ?? null,
          avatarDataUrl: pickPlayerAvatar(b),
          avatarUrl: b.avatarUrl ?? null,
          avatar: b.avatar ?? null,
          isBot: true,
        }));
      } catch {}

      if (mounted) React.startTransition(() => setStoreProfiles([...profileArr, ...botArr]));
    } catch {
      if (mounted) setStoreProfiles([]);
    }
  };

  // Le store peut notifier plusieurs fois pendant une restauration. Regrouper
  // ces rafales évite de relire et remapper les profils à chaque notification.
  let refreshTimer: number | null = null;
  const scheduleRefresh = () => {
    if (refreshTimer != null) window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(() => {
      refreshTimer = null;
      if (mounted) refresh();
    }, 160);
  };
  refresh();
  window.addEventListener("dc-store-updated", scheduleRefresh as any);
  window.addEventListener("dc-profiles-updated", scheduleRefresh as any);
  return () => {
    mounted = false;
    if (refreshTimer != null) window.clearTimeout(refreshTimer);
    window.removeEventListener("dc-store-updated", scheduleRefresh as any);
    window.removeEventListener("dc-profiles-updated", scheduleRefresh as any);
  };
}, []);

React.useEffect(() => {
  if (!needsStatsHistory) return;
  let mounted = true;
  const load = async () => {
    try {
      const localOnly = (Array.isArray(storeProfiles) ? storeProfiles : []).filter((p: any) => !p?.isBot);
      const projection = await loadLinkedProfileProjection(localOnly);
      if (!mounted) return;
      try { clearStatsIndexCache(); } catch {}
      setLinkedProfileProjection(projection);
    } catch {
      if (!mounted) return;
      setLinkedProfileProjection({ profiles: [], history: [], byLocalProfileId: {}, snapshots: [] });
    }
  };
  load();
  const onUpd = () => load();
  window.addEventListener("dc-profile-links-updated", onUpd as any);
  window.addEventListener("dc-store-updated", onUpd as any);
  return () => {
    mounted = false;
    window.removeEventListener("dc-profile-links-updated", onUpd as any);
    window.removeEventListener("dc-store-updated", onUpd as any);
  };
}, [storeProfiles.length, needsStatsHistory]);

const effectiveStoreProfiles = React.useMemo(() => {
  const linked = withoutCanonicalProfileProjection(
    linkedProfileProjection?.profiles || [],
    (profile as any)?.id || null
  );
  return mergeLinkedProfiles(storeProfiles as any[], linked) as any[];
}, [storeProfiles, linkedProfileProjection?.profiles, (profile as any)?.id]);

// Mini-store pour le comparateur X01 (StatsX01Compare)
const pseudoStoreForCompare = React.useMemo(
  () => ({ profiles: effectiveStoreProfiles }),
  [effectiveStoreProfiles]
);

// Fusion en éliminant doublons (mem + api + store)
const combinedHistory = React.useMemo(() => {
  if (!needsStatsHistory) return [] as SavedMatch[];
  const api = toArr<SavedMatch>(apiHistory);
  const mem = toArr<SavedMatch>(memHistory);
  const store = toArr<SavedMatch>(storeHistory);
  const linked = toArr<SavedMatch>(linkedProfileProjection?.history);

  // ✅ SOURCE DE VÉRITÉ : History/IndexedDB.
  // Quand une carte est supprimée de l'historique, elle disparaît de History.list().
  // Les anciens snapshots store.history / props memHistory peuvent encore contenir des
  // copies fantômes : on ne les laisse plus réinjecter des matchs supprimés dans les stats.
  const authoritativeIds = new Set(
    api.map((r: any) => String(r?.id ?? r?.matchId ?? r?.resumeId ?? "")).filter(Boolean)
  );
  const source = [
    ...api,
    ...mem.filter((r: any) => authoritativeIds.has(String(r?.id ?? r?.matchId ?? r?.resumeId ?? ""))),
    ...store.filter((r: any) => authoritativeIds.has(String(r?.id ?? r?.matchId ?? r?.resumeId ?? ""))),
  ];
  const sourceWithLinked = [...source, ...linked].filter((row: any) => !isQuickPartyRecord(row));

  const byId = new Map<string, SavedMatch>();
  for (const r of sourceWithLinked) {
    const id = String((r as any)?.id ?? (r as any)?.matchId ?? (r as any)?.resumeId ?? "");
    if (!id) continue;

    const existing = byId.get(id);
    if (!existing) {
      byId.set(id, r);
    } else {
      const hasPayloadNew = !!(r as any)?.payload;
      const hasPayloadOld = !!(existing as any)?.payload;
      const tNew = (r as any)?.updatedAt ?? (r as any)?.createdAt ?? 0;
      const tOld = (existing as any)?.updatedAt ?? (existing as any)?.createdAt ?? 0;
      // Garde la version la plus complète, puis la plus récente.
      if ((hasPayloadNew && !hasPayloadOld) || (hasPayloadNew === hasPayloadOld && tNew >= tOld)) byId.set(id, r);
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) =>
      ((b as any)?.updatedAt ?? (b as any)?.createdAt ?? 0) -
      ((a as any)?.updatedAt ?? (a as any)?.createdAt ?? 0)
  );
}, [needsStatsHistory, memHistory, apiHistory, storeHistory, linkedProfileProjection?.history]);

const scopedCombinedHistory = React.useMemo(() => {
  const arr = Array.isArray(combinedHistory) ? combinedHistory : [];
  return arr.filter((r: any) => recordMatchesEffectiveSport(r, effectiveSport));
}, [combinedHistory, effectiveSport]);

// ✅ IMPORTANT : records DOIT TOUJOURS EXISTER (sinon écran noir)
// Normalisation "records" pour les composants legacy qui attendent SavedMatch normalisé.
const records = React.useMemo(() => {
  try {
    const arr = Array.isArray(scopedCombinedHistory) ? scopedCombinedHistory : [];
    return arr.map((r) => normalizeRecordPlayers(r, effectiveStoreProfiles));
  } catch {
    return [];
  }
}, [scopedCombinedHistory, effectiveStoreProfiles]);

// ==========================
// ✅ DEBUG + SOURCE UNIQUE pour toutes les stats
// ==========================

// 1) Nettoie/force des ids string dans normalizedMatches + injecte noms/avatars depuis storeProfiles
const normalizedMatchesClean = React.useMemo(() => {
  const nm = Array.isArray(normalizedMatches) ? normalizedMatches : [];
  return nm.map((m: any) => {
    const players = Array.isArray(m?.players) ? m.players : [];
    const fixedPlayers = players.map((pp: any) => {
      const pid = String(pp?.id ?? pp?.playerId ?? pp?.profileId ?? "");
      const historicalName = pickPlayerName(pp);
      const currentProfileByName = profile && normPlayerName(pickPlayerName(profile)) === normPlayerName(historicalName)
        ? (profile as any)
        : null;
      // Le compte utilisateur courant est l'identité canonique de ses anciennes parties.
      // Important quand un ancien profil local homonyme (ex. "Ninja") existe encore :
      // on ne doit surtout pas rattacher l'historique au doublon local par simple .find(name).
      const sp = currentProfileByName ?? findProfileByIdOrName(pp?.profileId ?? pp?.playerId ?? pid, historicalName, effectiveStoreProfiles);
      const resolvedId = String((sp as any)?.id ?? (sp as any)?.profileId ?? pid);
      const name = pickPlayerName(sp) || pickPlayerName(pp) || "";
      const avatar = pickPlayerAvatar(sp) ?? pickPlayerAvatar(pp);
      return {
        ...pp,
        sourceId: pid,
        sourcePlayerId: pp?.playerId ?? null,
        sourceProfileId: pp?.profileId ?? null,
        // ✅ IMPORTANT: les agrégateurs unifiés attendent `playerId` égal au joueur sélectionné.
        // Quand un joueur historique correspond à un profil local par nom, on réécrit donc l'id canonique.
        id: resolvedId,
        playerId: resolvedId,
        profileId: resolvedId,
        aliases: Array.from(new Set([pid, pp?.playerId, pp?.profileId, (sp as any)?.id, (sp as any)?.profileId, (sp as any)?.playerId].filter(Boolean).map(String))),
        name,
        displayName: pp?.displayName ?? (sp as any)?.displayName ?? name,
        avatarDataUrl: avatar,
        avatarUrl: pp?.avatarUrl ?? (sp as any)?.avatarUrl ?? avatar ?? null,
        isBot: Boolean(pp?.isBot ?? (sp as any)?.isBot ?? false),
      };
    });

    return {
      ...m,
      id: String(m?.id ?? ""),
      kind: String(m?.kind ?? m?.mode ?? ""),
      status: String(m?.status ?? "finished"),
      players: fixedPlayers,
    };
  });
}, [normalizedMatches, effectiveStoreProfiles]);

// 2) Fallback best-effort : si normalizedMatches est vide, on fabrique une version "normalized" depuis records
function recordToNormalizedFallback(r: any): any | null {
  if (!r) return null;

  const id = String(r.id ?? "");
  const kind = String(r.kind ?? r.mode ?? r.game ?? "");
  const status = String(r.status ?? (r.winnerId ? "finished" : "finished"));

  const players = Array.isArray(r.players)
    ? r.players.map((p: any) => ({
        id: String(p?.id ?? ""),
        playerId: String(p?.playerId ?? p?.id ?? ""),
        name: pickPlayerName(p),
        avatarDataUrl: pickPlayerAvatar(p),
        avatarUrl: p?.avatarUrl ?? null,
        isBot: Boolean(p?.isBot ?? false),
      }))
    : [];

  const payload = (r.payload ?? r.payloadCompressed ?? r.data ?? null) as any;

  return {
    id,
    kind,
    status,
    players,
    payload,
    createdAt: r.createdAt ?? 0,
    updatedAt: r.updatedAt ?? 0,
  };
}


// ---- Dice rows (for DiceGame sport) ----
const diceRows = React.useMemo(() => {
  const arr = Array.isArray(records) ? records : [];
  return arr.filter((r: any) => {
    const k = lc(r?.kind ?? r?.payload?.kind ?? r?.summary?.kind);
    const sp = lc(r?.sport ?? r?.payload?.sport);
    return k.includes("dice") || sp.includes("dice");
  });
}, [records?.length]);

const linkedNormalizedMatches = React.useMemo(() => {
  try {
    const rows = Array.isArray(linkedProfileProjection?.history) ? linkedProfileProjection.history : [];
    return normalizeMany(rows as any[]).map((m: any) => ({
      ...m,
      __linkedRemote: true,
      players: Array.isArray(m?.players)
        ? m.players.map((p: any) => {
            const pid = String(p?.id ?? p?.playerId ?? p?.profileId ?? "");
            const historicalName = pickPlayerName(p);
            const currentProfileByName = profile && normPlayerName(pickPlayerName(profile)) === normPlayerName(historicalName)
              ? (profile as any)
              : null;
            const sp = currentProfileByName ?? findProfileByIdOrName(p?.profileId ?? p?.playerId ?? pid, historicalName, effectiveStoreProfiles);
            const resolvedId = String((sp as any)?.id ?? (sp as any)?.profileId ?? pid);
            const avatar = pickPlayerAvatar(sp) ?? pickPlayerAvatar(p);
            return {
              ...p,
              id: resolvedId,
              playerId: resolvedId,
              profileId: resolvedId,
              name: pickPlayerName(sp) || pickPlayerName(p),
              displayName: pickPlayerName(sp) || pickPlayerName(p),
              avatarDataUrl: avatar,
              avatarUrl: (sp as any)?.avatarUrl ?? p?.avatarUrl ?? avatar ?? null,
            };
          })
        : [],
    }));
  } catch {
    return [];
  }
}, [linkedProfileProjection?.history, effectiveStoreProfiles]);

const normalizedMatchesScoped = React.useMemo(() => {
  const arr = Array.isArray(normalizedMatchesClean) ? normalizedMatchesClean : [];
  const merged = [...arr, ...(Array.isArray(linkedNormalizedMatches) ? linkedNormalizedMatches : [])];
  return merged.filter((m: any) => normalizedMatchMatchesEffectiveSport(m, effectiveSport));
}, [normalizedMatchesClean, linkedNormalizedMatches, effectiveSport]);

const nmFromRecordsFallback = React.useMemo(() => {
  const arr = Array.isArray(records) ? records : [];
  return arr.map(recordToNormalizedFallback).filter(Boolean).map((m: any) => {
    const players = Array.isArray(m?.players) ? m.players : [];
    return {
      ...m,
      players: players.map((pp: any) => {
        const pid = String(pp?.id ?? pp?.playerId ?? pp?.profileId ?? "");
        const historicalName = pickPlayerName(pp);
        const currentProfileByName = profile && normPlayerName(pickPlayerName(profile)) === normPlayerName(historicalName)
          ? (profile as any)
          : null;
        const sp = currentProfileByName ?? findProfileByIdOrName(pp?.profileId ?? pp?.playerId ?? pid, historicalName, effectiveStoreProfiles);
        const resolvedId = String((sp as any)?.id ?? (sp as any)?.profileId ?? pid);
        const avatar = pickPlayerAvatar(sp) ?? pickPlayerAvatar(pp);
        return {
          ...pp,
          sourceId: pid,
          id: resolvedId,
          playerId: resolvedId,
          profileId: resolvedId,
          aliases: Array.from(new Set([pid, pp?.playerId, pp?.profileId, (sp as any)?.id, (sp as any)?.profileId, (sp as any)?.playerId].filter(Boolean).map(String))),
          name: pickPlayerName(sp) || pickPlayerName(pp),
          avatarDataUrl: avatar,
          avatarUrl: pp?.avatarUrl ?? (sp as any)?.avatarUrl ?? avatar ?? null,
          isBot: Boolean(pp?.isBot ?? (sp as any)?.isBot ?? false),
        };
      }),
    };
  });
}, [records?.length, effectiveStoreProfiles]);

// 3) ✅ SOURCE UNIQUE utilisée PARTOUT dans StatsHub
const nmEffective = React.useMemo(() => {
  return normalizedMatchesScoped.length ? normalizedMatchesScoped : nmFromRecordsFallback;
}, [normalizedMatchesScoped, nmFromRecordsFallback]);

// -- 3bis) Liste unique de tous les joueurs vus (SOURCE UNIQUE nmEffective)
// ✅ FIX CRITICAL : si l'historique normalisé ne remonte pas de players,
// on fallback sur storeProfiles, puis sur le profil actif (useCurrentProfile)
const allPlayers = React.useMemo(() => {
  const map = new Map<string, PlayerLite>();

  // 1) Essaye d'abord nmEffective, en enrichissant par profil local si possible
  const nm = Array.isArray(nmEffective) ? nmEffective : [];
  for (const m of nm) {
    const players = Array.isArray((m as any)?.players) ? (m as any).players : [];
    for (const p of players) {
      const rawId = String((p as any)?.id ?? (p as any)?.playerId ?? "");
      if (!rawId) continue;
      const local = findProfileByIdOrName((p as any)?.profileId ?? rawId, pickPlayerName(p), effectiveStoreProfiles);
      const displayId = String((local as any)?.id ?? rawId);
      const name = pickPlayerName(local) || pickPlayerName(p) || displayId;
      const avatar = pickPlayerAvatar(local) ?? pickPlayerAvatar(p);
      const existing = map.get(displayId);
      if (!existing) {
        map.set(displayId, {
          id: displayId,
          name,
          avatarDataUrl: avatar,
          avatarUrl: (local as any)?.avatarUrl ?? (p as any)?.avatarUrl ?? avatar ?? null,
          isBot: Boolean((local as any)?.isBot ?? (p as any)?.isBot ?? false),
        });
      } else if (!existing.avatarDataUrl && avatar) {
        map.set(displayId, { ...existing, avatarDataUrl: avatar, avatarUrl: existing.avatarUrl ?? avatar });
      }
    }
  }

  // 2) Ajoute les profils locaux/bots du store pour le mode Profils locaux, même sans match
  const sp = Array.isArray(effectiveStoreProfiles) ? effectiveStoreProfiles : [];
  for (const p of sp) {
    const pid = String((p as any)?.id ?? "");
    if (!pid || map.has(pid)) continue;
    map.set(pid, {
      id: pid,
      name: pickPlayerName(p) || pid,
      avatarDataUrl: pickPlayerAvatar(p),
      avatarUrl: (p as any)?.avatarUrl ?? null,
      isBot: Boolean((p as any)?.isBot ?? false),
    });
  }

  // An active account can exist before the lightweight profile cache has
  // hydrated (especially on Android after restoring History V4). Never render
  // "Aucun joueur trouvé" just because that cache has not arrived yet.
  const fallbackId = String((profile as any)?.id ?? playerId ?? initialPlayerId ?? store?.activeProfileId ?? "");
  if (fallbackId && !map.has(fallbackId)) {
    const local = (Array.isArray(store?.profiles) ? store.profiles : []).find((p: any) => String(p?.id ?? "") === fallbackId);
    const selected: any = profile ?? local;
    map.set(fallbackId, {
      id: fallbackId,
      name: pickPlayerName(selected) || "Joueur",
      avatarDataUrl: pickPlayerAvatar(selected),
      avatarUrl: selected?.avatarUrl ?? null,
      isBot: false,
    });
  }

  return Array.from(map.values());
}, [nmEffective, effectiveStoreProfiles, profile?.id, playerId, initialPlayerId, store?.activeProfileId, store?.profiles]);

// ---------- 4) Sélection joueur + option BOTS / mode actif vs locaux ----------

// Id du joueur actif transmis par StatsShell
const activePlayerIdRaw = (playerId ?? initialPlayerId ?? (profile as any)?.id ?? null) as
  | string
  | null;

const activeProfileName =
  ((profile as any)?.displayName ?? (profile as any)?.name ?? (profile as any)?.nickname ?? "") as string;

// Local-only resolution: if the active profile id is not present in history (typical when history uses legacy numeric ids),
// we fallback to the player id that matches by name / most frequent in history.
const activePlayerId = React.useMemo(() => {
  return resolveActivePlayerIdLocalOnly({
    activeId: activePlayerIdRaw,
    activeName: activeProfileName,
    allPlayers,
    records: normalizedMatchesClean,
  });
}, [activePlayerIdRaw, activeProfileName, allPlayers, normalizedMatchesClean]);

// Key id used for UI/cache (keeps the actual active profile id)
const activeKeyId = String((profile as any)?.id ?? activePlayerIdRaw ?? "");


  // ✅ DEBUG (à coller ICI, juste après activePlayerId)
React.useEffect(() => {
  // eslint-disable-next-line no-console
  if (STATS_HUB_DEBUG) console.log("[StatsHub] activePlayerId =", activePlayerId, "mode =", mode);
}, [activePlayerId, mode]);

// Liste de joueurs selon le mode : active / locals / all
const playersForMode = React.useMemo(() => {
  if (!allPlayers.length) return [];

  // ✅ FIX: si activePlayerId n’est pas trouvé dans l’historique,
  // on fallback sur allPlayers (sinon "Aucun joueur trouvé.")
  if (mode === "active") {
    if (activePlayerId) {
      const found = allPlayers.find((p) => p.id === String(activePlayerId));
      if (found) return [found];
    }
    const byRaw = activePlayerIdRaw ? allPlayers.find((p) => p.id === String(activePlayerIdRaw)) : null;
    // Keep the active profile selected during slow history/profile hydration.
    const fallback = allPlayers[0];
    return byRaw ? [byRaw] : fallback ? [fallback] : [];
  }

  if (mode === "locals") {
    const exclude = new Set<string>();
    if (activePlayerId) exclude.add(String(activePlayerId));
    if (activePlayerIdRaw) exclude.add(String(activePlayerIdRaw));
    if ((profile as any)?.id) exclude.add(String((profile as any).id));
    return allPlayers.filter((p) => !exclude.has(String(p.id)));
  }

  return allPlayers;
}, [allPlayers, mode, activePlayerId]);

// Toggle "Inclure les BOTS"
const [showBots, setShowBots] = React.useState(false);

// Liste finale visible dans le carrousel
const filteredPlayers = React.useMemo(() => {
  if (!playersForMode.length) return [];
  return playersForMode
    .slice()
    .sort((a, b) =>
      (a.name ?? "").localeCompare(b.name ?? "", "fr", { sensitivity: "base" })
    )
    .filter((p) => {
      if (mode === "active") return true;
      return showBots || !isBotPlayer(p);
    });
}, [playersForMode, showBots, mode]);

// Sélection courante
const [selectedPlayerId, setSelectedPlayerId] = React.useState<string | null>(
  activePlayerId ? String(activePlayerId) : null
);
const [trainingSubView, setTrainingSubView] = React.useState<"overview" | "stats" | "challenge" | "modes" | "leaderboards" | "equipment">("overview");

// Si le parent change initialPlayerId / playerId → on suit
  React.useEffect(() => {
    // Mode "profil actif" : on colle STRICTEMENT au profil actif (pas de fallback sur l'ancien choix).
    if (mode === "active") {
      setSelectedPlayerId(activePlayerId ? String(activePlayerId) : null);
      return;
    }

    // Autres modes : on conserve la sélection si elle existe encore dans la liste filtrée.
    const prev = selectedPlayerId;
    if (prev && filteredPlayers.some((p) => p.id === prev)) return;
    setSelectedPlayerId(filteredPlayers[0]?.id ?? null);
  }, [mode, activePlayerId, selectedPlayerId, filteredPlayers]);

// Si rien de sélectionné OU joueur filtré → 1er dispo
React.useEffect(() => {
  if (!filteredPlayers.length) {
    setSelectedPlayerId(null);
    return;
  }
  if (!selectedPlayerId) {
    setSelectedPlayerId(filteredPlayers[0]?.id ?? null);
    return;
  }
  const exists = filteredPlayers.some((p) => p.id === selectedPlayerId);
  if (!exists) setSelectedPlayerId(filteredPlayers[0]?.id ?? null);
}, [filteredPlayers, selectedPlayerId]);

const selectedPlayer = React.useMemo(
  () => filteredPlayers.find((p) => p.id === selectedPlayerId) ?? null,
  [filteredPlayers, selectedPlayerId]
);

// ✅ FAST: dashboard instantané depuis cache (localStorage)
// (le cache est optionnel : on affiche, mais on recalc derrière quoi qu’il arrive)
const effectiveProfileId = String(
  selectedPlayer?.id ??
    activePlayerId ??
    playerId ??
    initialPlayerId ??
    (profile as any)?.id ??
    ""
);

// Compat sécurité: plusieurs blocs historiques du StatsHub utilisent encore
// le nom `activeProfileId`. On aligne explicitement cet alias sur la source
// canonique pour éviter tout ReferenceError pendant le render.
const activeProfileId = effectiveProfileId || null;

// Vue canonique réservée aux onglets détaillés. Le Dashboard conserve son pipeline
// rapide actuel ; les détails reçoivent les mêmes matchs mais avec les anciens
// playerId du joueur sélectionné réconciliés vers son profil courant.
const detailRecords = React.useMemo(() => {
  if (!selectedPlayer) return records as any[];
  return canonicalizeStatsDetailRecords(records as any[], {
    ...selectedPlayer,
    id: effectiveProfileId || selectedPlayer.id,
  });
}, [records, selectedPlayer, effectiveProfileId]);

const { cachedDashboard, cachedIdentity } = useFastDashboardCache(effectiveProfileId || null);
const directAvatarCache = React.useMemo(() => {
  try { return effectiveProfileId ? (getAvatarCacheFast(effectiveProfileId) as any) : null; } catch { return null; }
}, [effectiveProfileId]);

// Identité visuelle instantanée : même si loadStore()/IndexedDB n'a pas encore fini,
// le nom et la miniature du médaillon peuvent être peints dès la première frame.
const selectedPlayerVisual = React.useMemo<PlayerLite | null>(() => {
  const live: any = selectedPlayer;
  const cached: any = cachedIdentity;
  const avatarCache: any = directAvatarCache;
  const current: any = String((profile as any)?.id || "") === String(effectiveProfileId || "")
    ? profile
    : null;
  if (!live && !cached?.id && !current?.id && !effectiveProfileId) return null;
  return {
    ...(avatarCache || {}),
    ...(cached || {}),
    ...(current || {}),
    ...(live || {}),
    id: String(live?.id || current?.id || cached?.id || effectiveProfileId),
    name: live?.name || current?.name || cached?.name || cached?.displayName || "Joueur",
    avatarDataUrl:
      pickPlayerAvatar(live) ||
      pickPlayerAvatar(current) ||
      pickPlayerAvatar(avatarCache) ||
      cached?.avatarThumbDataUrl ||
      cached?.avatarDataUrl ||
      cached?.photoDataUrl ||
      cached?.avatarUrl ||
      cached?.photoUrl ||
      null,
    avatarUrl: live?.avatarUrl || current?.avatarUrl || avatarCache?.avatarUrl || avatarCache?.photoUrl || cached?.avatarUrl || cached?.photoUrl || null,
    avatar: live?.avatar || current?.avatar || avatarCache?.avatar || cached?.avatar || null,
  } as PlayerLite;
}, [selectedPlayer, cachedIdentity, directAvatarCache, effectiveProfileId, profile]);

// Couronne de niveau : elle doit rester indépendante de l'onglet affiché.
// On récupère ici la même AVG3D canonique que la page Profils, indépendamment
// du pipeline utilisé par l'onglet détaillé actuellement affiché,
// avec réconciliation par nom si un ancien historique porte un autre playerId.
const [x01IndexRefresh, setX01IndexRefresh] = React.useState(0);
React.useEffect(() => {
  ensureCanonicalX01IndexV2('stats-dashboard-opened');
  const refresh = () => setX01IndexRefresh((v) => v + 1);
  window.addEventListener('dc-x01-canonical-index-ready', refresh);
  window.addEventListener('dc-storage-restored', refresh);
  return () => {
    window.removeEventListener('dc-x01-canonical-index-ready', refresh);
    window.removeEventListener('dc-storage-restored', refresh);
  };
}, []);
const canonicalStarLevel = React.useMemo(() => {
  const pid = String(effectiveProfileId || "").trim();
  const pname = String(selectedPlayerVisual?.name || selectedPlayer?.name || activeProfileName || "");
  if (!pid) return { lifetimeAvg3D: 0, currentAvg3D: 0, lifetimeMatches: 0, currentMatches: 0, currentLimit: 10 };
  try {
    const c = computeCanonicalX01ProfileStats(pid, pname);
    return { lifetimeAvg3D: c.lifetime501DOAvg3D, currentAvg3D: c.current501DOAvg3D, lifetimeMatches: c.reference501DOMatches, currentMatches: c.current501DOMatches, currentLimit: 10 };
  } catch { return { lifetimeAvg3D: 0, currentAvg3D: 0, lifetimeMatches: 0, currentMatches: 0, currentLimit: 10 }; }
}, [effectiveProfileId, selectedPlayerVisual?.name, selectedPlayer?.name, activeProfileName, x01IndexRefresh]);
const canonicalStarAvg3D = canonicalStarLevel.currentAvg3D;
React.useEffect(() => {
  const pid = String(effectiveProfileId || "").trim();
  if (!pid || !(canonicalStarLevel.currentAvg3D > 0)) return;
  persistCanonicalX01501DOLevel({ id: pid, name: selectedPlayerVisual?.name || selectedPlayer?.name || activeProfileName || "Joueur" }, canonicalStarLevel);
}, [effectiveProfileId, canonicalStarLevel.currentAvg3D, canonicalStarLevel.currentMatches, selectedPlayerVisual?.name, selectedPlayer?.name, activeProfileName]);

// ============================================================
// 🧪 RUNTIME DEBUG (visible sur téléphone)
// - Montre quel profileId StatsHub utilise réellement
// - Montre si le cache existe pour ce profileId
// - Montre si les matches normalisés portent id vs playerId vs profileId
// - Montre combien de matches matchent l'id sélectionné selon chaque mapping
// ============================================================
const dbg = React.useMemo(() => {
  if (!STATS_DEBUG) return null;

  const selectedId = String(effectiveProfileId || "");
  const keysAll = typeof window !== "undefined" ? STATS_CACHE_KEYS(selectedId) : [];
  const keysFound: string[] = [];
  try {
    for (const k of keysAll) {
      if (localStorage.getItem(k) != null) keysFound.push(k);
    }
  } catch {}

  const cache = selectedId ? readStatsCache(selectedId) : null;
  const updatedAt = (cache as any)?.updatedAt ?? (cache as any)?.meta?.updatedAt ?? null;

  const nm = Array.isArray(nmEffective) ? (nmEffective as any[]) : [];
  const sampleMatches = nm.slice(0, 30);
  const samplePlayers = sampleMatches
    .flatMap((m: any) => (Array.isArray(m?.players) ? m.players : []))
    .slice(0, 80);

  const fieldCounts = {
    id: samplePlayers.filter((p: any) => !!p?.id).length,
    playerId: samplePlayers.filter((p: any) => !!p?.playerId).length,
    profileId: samplePlayers.filter((p: any) => !!p?.profileId).length,
  };

  const matchCount = {
    by_id: nm.filter((m: any) => toArrLoc<any>(m?.players).some((p: any) => String(p?.id ?? "") === selectedId)).length,
    by_playerId: nm.filter((m: any) => toArrLoc<any>(m?.players).some((p: any) => String(p?.playerId ?? "") === selectedId)).length,
    by_profileId: nm.filter((m: any) => toArrLoc<any>(m?.players).some((p: any) => String(p?.profileId ?? "") === selectedId)).length,
  };

  return {
    selectedPlayerId: String(selectedPlayerId ?? ""),
    activePlayerId: String(activePlayerId ?? ""),
    effectiveProfileId: selectedId,
    cacheOk: !!cache,
    cacheUpdatedAt: updatedAt,
    keysFound,
    nmCount: nm.length,
    samplePlayersCount: samplePlayers.length,
    fieldCounts,
    matchCount,
  };
}, [effectiveProfileId, selectedPlayerId, activePlayerId, nmEffective]);

const statsDiagnostic = React.useMemo(() => {
  const avatarSrc = pickPlayerAvatar(selectedPlayerVisual);
  let localProfiles = 0;
  try { localProfiles = getCachedLocalProfilesForSafety()?.profiles?.length || 0; } catch {}
  const selectedDiagnosticName = statHubNormName(selectedPlayerVisual?.name || selectedPlayer?.name || activeProfileName || "");
  const selectedMatchCount = Array.isArray(nmEffective)
    ? nmEffective.filter((m: any) => toArrLoc<any>(m?.players).some((p: any) => {
        const ids = statHubPlayerIds(p);
        const byId = ids.some((id) => statHubIdMatches(id, effectiveProfileId));
        const byName = !!selectedDiagnosticName && statHubNormName(pickPlayerName(p)) === selectedDiagnosticName;
        return byId || byName;
      })).length
    : 0;

  // V127 diagnostic contract: expose the exact lifetime/current X01 semantics
  // that the visible Stats UI and avatar star ring are supposed to use.
  let x01LifetimeMatches = 0;
  let x01CurrentMatches = 0;
  let x01GlobalAvg3D = 0;
  let x01CurrentAvg3D = 0;
  try {
    const level = computeCanonicalX01ProfileStats(
      String(effectiveProfileId || ""),
      String(selectedPlayerVisual?.name || selectedPlayer?.name || activeProfileName || "")
    );
    x01LifetimeMatches = level.reference501DOMatches;
    x01CurrentMatches = level.current501DOMatches;
    x01GlobalAvg3D = level.lifetime501DOAvg3D;
    x01CurrentAvg3D = level.current501DOAvg3D;
  } catch {}

  const x01TabRuntime: any = (() => {
    try { return (globalThis as any).__dcX01StatsTabSnapshotV129 || null; } catch { return null; }
  })();

  return {
    profileId: String(effectiveProfileId || ""),
    profileName: String(selectedPlayerVisual?.name || selectedPlayer?.name || activeProfileName || ""),
    avatarOk: Boolean(avatarSrc),
    avatarSource: avatarSrc ? (String(avatarSrc).startsWith("data:image/") ? "data" : String(avatarSrc).startsWith("http") ? "remote" : "local") : "absent",
    localProfiles,
    playersFound: allPlayers.length,
    selectedPlayerOk: Boolean(selectedPlayer),
    normalizedLoaded: normalizedHistoryLoaded,
    normalizedMatches: nmEffective.length,
    selectedMatches: selectedMatchCount,
    cacheOk: Boolean(cachedDashboard),
    heavyStatsReady,
    currentMode,
    x01LevelSemantics: "global=all_x01,current=last_10_x01",
    x01LifetimeMatches,
    x01CurrentMatches,
    x01CurrentLimit: 10,
    x01GlobalAvg3D,
    x01CurrentAvg3D,
    x01TabLifetimeMatches: Number(x01TabRuntime?.lifetimeMatches ?? NaN),
    x01TabAnalysisMatches: Number(x01TabRuntime?.analysisMatches ?? NaN),
    x01TabCurrentMatches: Number(x01TabRuntime?.currentLevelMatches ?? NaN),
    x01TabRange: x01TabRuntime?.range ?? null,
    x01TabScoreFilter: x01TabRuntime?.scoreFilter ?? null,
    x01TabVariantFilter: x01TabRuntime?.variantFilter ?? null,
    dartSets: dartSetDiagnostic,
  };
}, [effectiveProfileId, selectedPlayerVisual, selectedPlayer, activeProfileName, allPlayers.length, normalizedHistoryLoaded, nmEffective, cachedDashboard, heavyStatsReady, currentMode, dartSetDiagnostic, detailRecords]);

React.useEffect(() => {
  const snapshot = { ...statsDiagnostic, capturedAt: Date.now() };
  try { (globalThis as any).__dcStatsUiDiagnosticSnapshot = snapshot; } catch {}
  try { sessionStorage.setItem("dc_stats_ui_diagnostic_snapshot_v124", JSON.stringify(snapshot)); } catch {}
}, [statsDiagnostic]);


// ============================================================
// ✅ PATCH: Dashboard "cache immédiat" + "recalc derrière"
// - On affiche cachedDashboard instantanément
// - Puis on calcule un dashboard live (nmEffective) en idle pour remplacer
// - Fix: évite dashboard bloqué à 0 / cache incomplet
// ============================================================
const [liveDashboard, setLiveDashboard] =
  React.useState<PlayerDashboardStats | null>(null);


  // V130 — Dashboard X01 reads the same compact canonical projection as Home/Profiles/X01Multi.
  // No History.get(), no IndexedDB hydration from the render path.
  const applyX01AggToDashboard = React.useCallback(
    (dash: any, pid: string, pname?: string) => {
      try {
        const c = computeCanonicalX01ProfileStats(pid, pname);
        const next = { ...(dash || {}) };
        if (c.reference501DOMatches > 0) {
          next.sessions = c.reference501DOMatches;
          next.avg3Overall = c.lifetime501DOAvg3D;
          next.avg3Global = c.lifetime501DOAvg3D;
          next.avg3Current = c.current501DOAvg3D;
          next.avg3CurrentMatches = c.current501DOMatches;
          next.avg3CurrentLimit = 10;
          next.bestVisit = c.bestVisit501DO;
          next.bestCheckout = c.bestCheckout501DO;
          next.totalDarts = c.darts501DO;
          next.wins = c.wins501DO;
          next.winRate = c.reference501DOMatches > 0 ? (c.wins501DO / c.reference501DOMatches) * 100 : 0;
          next.x01ByOut = c.byOut;
          next.x01TotalSessions = c.totalX01Matches;
        }
        return next;
      } catch { return dash; }
    }, [x01IndexRefresh]
  );

const quick = useQuickStats(selectedPlayer?.id ?? null);

React.useEffect(() => {
  let cancelled = false;

  const pid = String(selectedPlayer?.id ?? "");
  const pname = String(selectedPlayer?.name ?? "Joueur");

  // Le cache canonique reste visible pendant le recalcul. On ne construit jamais
  // un dashboard depuis le miroir quick tant que l'Historique réel est disponible.
  setLiveDashboard(null);
  if (!pid || currentMode !== "dashboard" || !heavyStatsReady) return;
  if (!isDiceSport && !isMolkkySport && !isBabyFootSport && !isPingPongSport && !normalizedHistoryLoaded) return;

  // Tant que l'Historique async n'est pas arrivé, conserver le snapshot correct
  // de la visite précédente plutôt que de fabriquer des zéros.
  if (!isDiceSport && !isMolkkySport && nmEffective.length === 0 && cachedDashboard) return;

  const compute = () => {
    try {
      if (isDiceSport) {
        const dashDice = buildDiceDashboardForPlayer(pid, pname, diceRows);
        if (!cancelled) React.startTransition(() => setLiveDashboard(dashDice as any));
        return;
      }

      if (isMolkkySport) {
        const dashMolkky = buildMolkkyDashboardForPlayer(pid, pname, records as any);
        if (!cancelled) React.startTransition(() => setLiveDashboard(dashMolkky as any));
        return;
      }

      const baseDash = buildDashboardFromNormalized(pid, pname, nmEffective);
      const dash = applyX01AggToDashboard(baseDash, pid, pname);
      if (!cancelled) React.startTransition(() => setLiveDashboard(dash as any));
    } catch {
      if (!cancelled) setLiveDashboard(null);
    }
  };

  const w: any = window;
  let idleId: any = null;
  let timerId: number | null = null;
  if (typeof w?.requestIdleCallback === "function") {
    // Pas de timeout sur mobile : le calcul ne doit jamais être forcé pendant
    // un swipe ou pendant le montage des graphiques.
    idleId = w.requestIdleCallback(compute);
  } else {
    timerId = window.setTimeout(compute, isConstrainedStatsDevice() ? 500 : 100);
  }

  return () => {
    cancelled = true;
    try { if (idleId != null) w?.cancelIdleCallback?.(idleId); } catch {}
    if (timerId != null) window.clearTimeout(timerId);
  };
}, [
  heavyStatsReady,
  currentMode,
  normalizedHistoryLoaded,
  selectedPlayer?.id,
  selectedPlayer?.name,
  nmEffective,
  applyX01AggToDashboard,
  isMolkkySport,
  records,
  cachedDashboard,
  isDiceSport,
  diceRows,
]);

// Calcul canonique identique à la version antérieure : History/NormalizedMatch
// reste la source de vérité. Le quick index n'est utilisé qu'en secours lorsqu'une
// restauration ne contient réellement aucun historique détaillé.
const computedDashboard = React.useMemo(() => {
  if (!selectedPlayer) return null;
  if (!isDiceSport && !isMolkkySport && !isBabyFootSport && !isPingPongSport && !normalizedHistoryLoaded) {
    return cachedDashboard || null;
  }
  try {
    if (isMolkkySport) {
      return buildMolkkyDashboardForPlayer(
        String(selectedPlayer.id),
        String(selectedPlayer.name || "Joueur"),
        records as any
      ) as any;
    }

    const pid = String(selectedPlayer.id);
    const pname = String(selectedPlayer.name || "Joueur");
    const base = applyX01AggToDashboard(
      buildDashboardFromNormalized(pid, pname, nmEffective),
      pid,
      pname
    );
    const hasBaseData =
      Number((base as any)?.sessions || 0) > 0 ||
      Number((base as any)?.avg3Overall || 0) > 0 ||
      Number((base as any)?.bestVisit || 0) > 0 ||
      Object.values((base as any)?.sessionsByMode || {}).some((v: any) => Number(v || 0) > 0);

    return base;
  } catch {
    return null;
  }
}, [
  selectedPlayer?.id,
  selectedPlayer?.name,
  normalizedHistoryLoaded,
  cachedDashboard,
  nmEffective,
  applyX01AggToDashboard,
  isDiceSport,
  isMolkkySport,
  isBabyFootSport,
  isPingPongSport,
  records,
  quick?.avg3,
  quick?.bestVisit,
  quick?.bestCheckout,
  quick?.winRatePct,
]);

const dashboardToShowBase = ((isDiceSport || isMolkkySport || isBabyFootSport || isPingPongSport)
  ? (liveDashboard ?? computedDashboard ?? cachedDashboard)
  : (liveDashboard ?? cachedDashboard ?? computedDashboard)) as PlayerDashboardStats | null;
const dashboardToShow = (!isDiceSport && !isMolkkySport && !isBabyFootSport && !isPingPongSport && effectiveProfileId)
  ? applyX01AggToDashboard(
      dashboardToShowBase ? { ...(dashboardToShowBase as any) } : {},
      String(effectiveProfileId),
      String(selectedPlayerVisual?.name || selectedPlayer?.name || activeProfileName || "Joueur")
    ) as PlayerDashboardStats
  : dashboardToShowBase;

// Le snapshot n'est écrit qu'à partir du calcul canonique. Un index rapide ou
// partiel ne peut donc plus contaminer les ouvertures suivantes.
React.useEffect(() => {
  const pid = String(effectiveProfileId || "");
  if (!pid) return;
  const specialSport = isDiceSport || isMolkkySport || isBabyFootSport || isPingPongSport;
  const canonicalReady = specialSport || currentMode === "dashboard" || normalizedHistoryLoaded;
  const fresh = canonicalReady ? (liveDashboard || (nmEffective.length > 0 ? computedDashboard : null)) : null;
  const visual = selectedPlayer || selectedPlayerVisual;
  if (!fresh && !visual) return;
  writeStatsRenderCache(pid, fresh, visual);
  if (visual) queueTinyStatsAvatar(pid, visual);
}, [
  effectiveProfileId,
  liveDashboard,
  computedDashboard,
  nmEffective.length,
  normalizedHistoryLoaded,
  isDiceSport,
  isMolkkySport,
  isBabyFootSport,
  isPingPongSport,
  selectedPlayer,
  selectedPlayerVisual,
]);

React.useEffect(() => {
  const pid = String(effectiveProfileId || "");
  if (!pid || !selectedPlayer) return;
  writeStatsRenderCache(pid, null, selectedPlayer);
  queueTinyStatsAvatar(pid, selectedPlayer);
}, [effectiveProfileId, selectedPlayer?.id, selectedPlayer?.avatarDataUrl, selectedPlayer?.avatarUrl, selectedPlayer?.avatar]);

const currentPlayerIndex = React.useMemo(() => {
  if (!selectedPlayer) return -1;
  return filteredPlayers.findIndex((p) => p.id === selectedPlayer.id);
}, [filteredPlayers, selectedPlayer]);

// 👉 IMPORTANT : en mode "active", on coupe le slide !
const canScrollPlayers = mode === "locals" && filteredPlayers.length > 1;

const goPrevPlayer = React.useCallback(() => {
  if (!canScrollPlayers || !filteredPlayers.length) return;
  const idx = currentPlayerIndex >= 0 ? currentPlayerIndex : 0;
  const nextIndex = (idx - 1 + filteredPlayers.length) % filteredPlayers.length;
  setSelectedPlayerId(filteredPlayers[nextIndex]?.id ?? null);
}, [canScrollPlayers, filteredPlayers, currentPlayerIndex]);

const goNextPlayer = React.useCallback(() => {
  if (!canScrollPlayers || !filteredPlayers.length) return;
  const idx = currentPlayerIndex >= 0 ? currentPlayerIndex : 0;
  const nextIndex = (idx + 1) % filteredPlayers.length;
  setSelectedPlayerId(filteredPlayers[nextIndex]?.id ?? null);
}, [canScrollPlayers, filteredPlayers, currentPlayerIndex]);

// ==========================
// ✅ Logs (safe) — ICI (après selectedPlayerId + selectedPlayer) => pas de TDZ
// ==========================
React.useEffect(() => {
  // eslint-disable-next-line no-console
  if (STATS_HUB_DEBUG) console.log("[StatsHub] sources:", {
    normalizedMatches: normalizedMatches?.length ?? 0,
    normalizedMatchesClean: normalizedMatchesClean.length,
    records: records?.length ?? 0,
    nmEffective: nmEffective.length,
    selectedPlayerId: selectedPlayerId ?? null,
    selectedPlayerName: selectedPlayer?.name ?? null,
  });

  if (nmEffective.length) {
    // eslint-disable-next-line no-console
    if (STATS_HUB_DEBUG) console.log("[StatsHub] nmEffective[0] =", nmEffective[0]);
  }
}, [
  normalizedMatches?.length,
  normalizedMatchesClean.length,
  records?.length,
  nmEffective.length,
  selectedPlayerId,
  selectedPlayer?.name,
]);

// ---------- 5) Quick-stats & Cricket + X01 multi ----------

// ============================================================
// ✅ BLOC 3 — KILLER (agrégat "résumé" pour le Dashboard)
// Conservé pour compatibilité/futur usage. Les collections legacy sont
// normalisées avant .find() afin d'éviter le crash StatsHub.
// ============================================================
type KillerAgg = {
  matches: number;
  wins: number;
  winRatePct: number;
  kills: number;
  totalHits: number;
  favNumber: string | null;
  favHits: number;
  autoHit: number;
  autoKill: number;
  resurrection: number;
  shield: number;
};

const killerAgg = React.useMemo<KillerAgg | null>(() => {
  if (currentMode !== "killer") return null;
  const pid = selectedPlayer?.id;
  if (!pid) return null;

  let matches = 0;
  let wins = 0;
  let kills = 0;
  let totalHits = 0;
  let autoHit = 0;
  let autoKill = 0;
  let resurrection = 0;
  let shield = 0;

  const hitsByNumber: Record<string, number> = {};

  const Nn = (x: any, d = 0) => (Number.isFinite(Number(x)) ? Number(x) : d);
  for (const r of detailRecords || []) {
    const modeKey = classifyRecordMode(r);
    if (modeKey !== "killer") continue;

    const inMatch = recordHasPlayer(r as any, pid);
    if (!inMatch) continue;

    matches++;
    if ((r as any)?.winnerId === pid) wins++;

    const ss: any = (r as any)?.summary ?? (r as any)?.payload?.summary ?? {};
    const perSource: any =
      ss?.perPlayer ??
      ss?.players ??
      (r as any)?.payload?.summary?.perPlayer ??
      [];
    // Legacy Killer snapshots may store perPlayer/players as an object map.
    // Normalise before .find() so both array and object shapes are accepted.
    const per: any[] = toArrLoc<any>(perSource);

    const pstat =
      per.find((x) => x?.playerId === pid || x?.profileId === pid || x?.id === pid) ??
      ss?.[pid] ??
      ss?.players?.[pid] ??
      ss?.perPlayer?.[pid] ??
      {};

    kills += Nn(pstat.kills ?? pstat.kill ?? pstat.kOs ?? 0);
    autoHit += Math.max(
      Nn(pstat.autoHit ?? pstat.autoHits ?? pstat.auto_hit ?? 0),
      Nn(pstat.selfPenaltyHits ?? pstat.self_penalty_hits ?? 0)
    );
    autoKill += Nn(pstat.autoKill ?? pstat.autoKills ?? pstat.auto_kills ?? 0);
    resurrection += Math.max(
      Nn(pstat.resurrection ?? pstat.resurrections ?? 0),
      Nn(pstat.resurrectionsGiven ?? pstat.resurrectionsReceived ?? 0)
    );
    shield += Nn(pstat.shield ?? pstat.shields ?? pstat.shieldHits ?? pstat.shieldBreaks ?? pstat.shieldHalfBreaks ?? 0);

    const th =
      Nn(pstat.totalHits ?? 0) ||
      Nn(pstat.hits ?? 0) ||
      Nn(pstat.total ?? 0) ||
      0;
    totalHits += th;

    const favMap =
      pstat.favNumberHits ??
      pstat.numberHits ??
      pstat.hitsByNumber ??
      null;

    if (favMap && typeof favMap === "object") {
      for (const [k, v] of Object.entries(favMap)) {
        const kk = String(k);
        hitsByNumber[kk] = (hitsByNumber[kk] || 0) + Nn(v, 0);
      }
    }
  }

  if (matches <= 0) return null;

  let favNumber: string | null = null;
  let favHits = 0;
  for (const [k, v] of Object.entries(hitsByNumber)) {
    if (v > favHits) {
      favHits = v;
      favNumber = k;
    }
  }

  const winRatePct = matches > 0 ? Math.round((wins / matches) * 1000) / 10 : 0;

  return {
    matches,
    wins,
    winRatePct,
    kills,
    totalHits,
    autoHit,
    autoKill,
    resurrection,
    shield,
    favNumber,
    favHits,
  };
}, [currentMode, selectedPlayer?.id, detailRecords]);

// ============================================================
// ✅ SHANGHAI — période + stats agrégées (pour StatsShanghaiDashboard v2)
// ============================================================
const [shPeriod, setShPeriod] = React.useState<TimeRange>("all");

// mini-agrégateur robuste (fallback depuis summary/payload)
function buildShanghaiStatsFromRecords(
  rows: SavedMatch[],
  playerId: string | null,
  range: TimeRange
) {
  const list = Array.isArray(rows) ? rows : [];
  const pid = playerId ? String(playerId) : null;
  if (!pid) {
    return {
      matches: 0,
      wins: 0,
      ties: 0,
      winRate: 0,
      winRatePct: 0,
      bestScore: 0,
      worstScore: 0,
      avgScore: 0,
      totalScore: 0,
      hits: 0,
      miss: 0,
      pointsCibles: 0,
      dartsTotal: 0,
      accuracy: 0,
      sessions: 0,
      byTarget: {},
      rows: [],
      topTargets: [],
    };
  }

  const now = Date.now();
  const ONE_DAY = 24 * 60 * 60 * 1000;
  const delta =
    range === "day"
      ? ONE_DAY
      : range === "week"
      ? 7 * ONE_DAY
      : range === "month"
      ? 30 * ONE_DAY
      : range === "year"
      ? 365 * ONE_DAY
      : Infinity;
  const minTs = delta === Infinity ? 0 : now - delta;

  let matches = 0;
  let wins = 0;
  let ties = 0;
  let totalScore = 0;
  let bestScore = 0;
  let worstScore = Infinity;
  let hits = 0;
  let miss = 0;
  let pointsCibles = 0;
  let dartsTotal = 0;

  const byTarget: Record<string, number> = {};
  const byTargetDetail: Record<string, { points: number; hitsS: number; hitsD: number; hitsT: number; miss: number; totalHits: number }> = {};

  const Nn = (x: any, d = 0) => (Number.isFinite(Number(x)) ? Number(x) : d);
  const ensureTarget = (key: string) => {
    if (!byTargetDetail[key]) {
      byTargetDetail[key] = { points: 0, hitsS: 0, hitsD: 0, hitsT: 0, miss: 0, totalHits: 0 };
    }
    return byTargetDetail[key];
  };

  for (const r of list) {
    const t = Nn((r as any)?.updatedAt ?? (r as any)?.createdAt, 0);
    if (t < minTs) continue;

    const tag = `${lc(r?.kind)}|${lc(r?.game)}|${lc(r?.mode)}|${lc(r?.variant)}`;
    if (!tag.includes("shanghai")) continue;
    if (!recordHasPlayer(r as any, pid)) continue;

    const ss: any = (r as any)?.summary ?? (r as any)?.payload?.summary ?? {};
    const payloadRoot: any = (r as any)?.payload ?? {};
    const payloadNested: any = payloadRoot?.payload ?? {};
    const packedStats: any =
      ss?.statsShanghai ??
      payloadRoot?.statsShanghai ??
      payloadNested?.statsShanghai ??
      null;
    const unified: any =
      payloadRoot?.stats ??
      payloadNested?.stats ??
      null;

    const scoresArr: any[] = Array.isArray(ss?.scores) ? ss.scores : [];
    const scoreEntry = scoresArr.find((x: any) => String(x?.id ?? x?.playerId ?? "") === pid) ?? null;
    const unifiedPlayers: any[] = Array.isArray(unified?.players) ? unified.players : [];
    const unifiedPlayer = unifiedPlayers.find((x: any) => String(x?.id ?? x?.playerId ?? "") === pid) ?? null;

    const score =
      Nn(scoreEntry?.score) ||
      Nn(unifiedPlayer?.score) ||
      0;

    matches++;
    if (String((r as any)?.winnerId ?? "") === pid) wins++;
    if (ss?.isTie === true || payloadRoot?.summary?.isTie === true || payloadNested?.summary?.isTie === true) ties++;

    totalScore += score;
    bestScore = Math.max(bestScore, score);
    worstScore = Math.min(worstScore, score);

    const hitMap =
      packedStats?.hitsCompact?.[pid] ??
      packedStats?.hitsById?.[pid] ??
      null;

    if (hitMap && typeof hitMap === 'object') {
      for (const [k, raw] of Object.entries(hitMap)) {
        const hc: any = raw || {};
        const key = String(k);
        const stat = ensureTarget(key);
        const s = Nn(hc?.S);
        const d = Nn(hc?.D);
        const tr = Nn(hc?.T);
        const m = Nn(hc?.MISS);
        const pts = Nn(hc?.points);
        stat.hitsS += s;
        stat.hitsD += d;
        stat.hitsT += tr;
        stat.miss += m;
        stat.points += pts;
        stat.totalHits += s + d + tr;
        byTarget[key] = (byTarget[key] || 0) + pts;
        hits += s + d + tr;
        miss += m;
        pointsCibles += pts;
        dartsTotal += s + d + tr + m;
      }
    } else {
      const uThrown = Nn(unifiedPlayer?.darts?.thrown);
      const uHits = Nn(unifiedPlayer?.darts?.hits);
      const uMiss = Nn(unifiedPlayer?.darts?.misses, Math.max(0, uThrown - uHits));
      hits += uHits;
      miss += uMiss;
      dartsTotal += uThrown || uHits + uMiss;
      pointsCibles += score;
    }
  }

  const avgScore = matches > 0 ? totalScore / matches : 0;
  const winRatePct = matches > 0 ? Math.round((wins / matches) * 1000) / 10 : 0;
  const accuracy = dartsTotal > 0 ? Math.round((hits / dartsTotal) * 1000) / 10 : 0;
  const topTargets = Object.entries(byTargetDetail)
    .map(([k, v]) => ({
      n: Number(k),
      points: v.points,
      hitsS: v.hitsS,
      hitsD: v.hitsD,
      hitsT: v.hitsT,
      miss: v.miss,
      totalHits: v.totalHits,
    }))
    .filter((x) => Number.isFinite(x.n) && x.n > 0)
    .sort((a, b) => (b.points || 0) - (a.points || 0) || (b.totalHits || 0) - (a.totalHits || 0))
    .slice(0, 8);

  return {
    matches,
    wins,
    ties,
    winRate: winRatePct,
    winRatePct,
    bestScore,
    worstScore: matches > 0 && Number.isFinite(worstScore) ? worstScore : 0,
    avgScore,
    totalScore,
    hits,
    miss,
    pointsCibles,
    dartsTotal,
    accuracy,
    sessions: matches,
    byTarget,
    rows: [
      { key: 'darts', label: 'Darts', min: 0, max: 0, total: dartsTotal, pct: undefined },
      { key: 'hits', label: 'Hits', min: 0, max: 0, total: hits, pct: accuracy },
      { key: 'miss', label: 'Miss', min: 0, max: 0, total: miss, pct: dartsTotal > 0 ? Math.round((miss / dartsTotal) * 1000) / 10 : undefined },
      { key: 'points', label: 'Points cibles', min: 0, max: bestScore, total: pointsCibles, pct: undefined },
      { key: 'winrate', label: 'WinRate', min: 0, max: 100, total: winRatePct, pct: winRatePct },
    ],
    topTargets,
  };
}

const shanghaiStats = React.useMemo(() => {
  if (currentMode !== "shanghai") return buildShanghaiStatsFromRecords([], null, shPeriod);
  return buildShanghaiStatsFromRecords(detailRecords, selectedPlayer?.id ?? null, shPeriod);
}, [currentMode, detailRecords, selectedPlayer?.id, shPeriod]);

const [cricketStats, setCricketStats] =
  React.useState<CricketProfileStats | null>(() =>
    selectedPlayer?.id ? getCachedCricketProfileStatsSync(String(selectedPlayer.id)) : null
  );

const [x01MultiLegsSets, setX01MultiLegsSets] =
  React.useState<X01MultiLegsSets | null>(() =>
    selectedPlayer?.id ? getCachedX01MultiLegsSetsSync(String(selectedPlayer.id)) : null
  );

const [batardStats, setBatardStats] =
  React.useState<BatardProfileStats | null>(null);

React.useEffect(() => {
  const pid = selectedPlayer?.id;
  setCricketStats(pid ? getCachedCricketProfileStatsSync(String(pid)) : null);
  setX01MultiLegsSets(pid ? getCachedX01MultiLegsSetsSync(String(pid)) : null);
  setBatardStats(null);
  if (!pid || !heavyStatsReady) return;

  const wantsCricket = currentMode === "cricket";
  const wantsX01 = currentMode === "x01_multi" || currentMode === "x01_compare";
  const wantsBatard = currentMode === "batard";
  if (!wantsCricket && !wantsX01 && !wantsBatard) return;

  let cancelled = false;
  const run = async () => {
    try {
      if (wantsCricket) {
        const value = await getCricketProfileStats(pid);
        if (!cancelled) React.startTransition(() => setCricketStats(value));
      } else if (wantsX01) {
        const value = await getX01MultiLegsSetsForProfile(pid);
        if (!cancelled) React.startTransition(() => setX01MultiLegsSets(value));
      } else if (wantsBatard) {
        const value = await getBatardProfileStats(pid);
        if (!cancelled) React.startTransition(() => setBatardStats(value));
      }
    } catch (err) {
      try { console.warn("[StatsHub] active mode stats load failed", err); } catch {}
    }
  };

  // Laisse le premier paint et la navigation terminer avant l'accès IndexedDB.
  let raf = window.requestAnimationFrame(() => void run());
  return () => {
    cancelled = true;
    if (raf) window.cancelAnimationFrame(raf);
  };
}, [currentMode, heavyStatsReady, selectedPlayer?.id, linkedProfileProjection?.history?.length]);


type ModeTickerStat = { label: string; value: string; tone?: "gold" | "red" | "green" | "blue" };
type ModeDashboardCard = {
  key: string;
  label: string;
  matches: number;
  wins: number;
  winRate: number;
  darts: number;
  hits: number;
  miss: number;
  accuracy: number;
  points: number;
  best: number;
  avg3: number;
  holes?: number;
  p1?: number;
  p2?: number;
  p3?: number;
  simpleHits?: number;
  doubleHits?: number;
  tripleHits?: number;
  bullHits?: number;
  dbullHits?: number;
  missHits?: number;
  bestHole?: number;
  bestRound?: number;
  closedSegments?: number;
  bullRate?: number;
  shanghais?: number;
  kills: number;
  damage: number;
  autoHit: number;
  resurrection: number;
  shield: number;
  favNumber: string | null;
  favHits: number;
  legsWin?: number;
  setsWin?: number;
  bestCheckout?: number;
  best9Score?: number;
  pctSimple?: number;
  pctDouble?: number;
  pctTriple?: number;
  bull?: number;
  dbull?: number;
  captures: number;
  extra: number;
  visits?: number;
  successfulVisits?: number;
  failedVisits?: number;
  targetsFaced?: number;
  livesLost?: number;
  bestMargin?: number;
  scoreOnlyVisits?: number;
  cardsPlayed?: number;
  cardsCompleted?: number;
  bestCardProgress?: number;
  cellsPerCard?: number;
  maxCellsInVisit?: number;
  bestStreak?: number;
  totalVolleyScore?: number;
  maxVolley?: number;
  statsRecordedMatches?: number;
  ringRecordedMatches?: number;
  clockCompleted?: number;
  clockTotalTimeMs?: number;
  clockBestTimeMs?: number;
  clockBestDarts?: number;
  clockBestStreak?: number;
  challengesSet?: number;
  challengesPassed?: number;
  challengesFailed?: number;
  errorsTaken?: number;
  eliminations?: number;
  castleBuilds?: number;
  castleDamage?: number;
  castleUsefulHits?: number;
  gotchas?: number;
  gotchaVictims?: number;
  gotchaBusts?: number;
  hareSteps?: number;
  hareCatches?: number;
  hareEscapes?: number;
  raises?: number;
  liarCalls?: number;
  contractsProven?: number;
  liesCaught?: number;
  layersPlaced?: number;
  sectorsClaimed?: number;
  sectorsStolen?: number;
  dirtTaken?: number;
  dirtWashed?: number;
  validVisits51?: number;
  invalidVisits51?: number;
  busts51?: number;
  rawPoints51?: number;
  quotientPoints51?: number;
  highestRaw51?: number;
  lifeLossesLooper?: number;
  shieldsUsedLooper?: number;
  shieldsEarnedLooper?: number;
  targetsSetLooper?: number;
  loopsSurvivedLooper?: number;
  perfectRoundsCallThree?: number;
  callsMadeCallThree?: number;
  fencesClearedSteeple?: number;
  bullFinishesSteeple?: number;
  stepsSteeple?: number;
  ticker: ModeTickerStat[];
};

function fmtStatValue(value: any, suffix = "") {
  const n = Number(value);
  if (!Number.isFinite(n)) return `—${suffix}`;
  const rounded = Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 10) / 10;
  return `${rounded}${suffix}`;
}

const modeThemeColor: Record<string, string> = {
  x01: "#e4c06b",
  cricket: "#4da84d",
  clock: "#ff40b4",
  training: "#71c9ff",
  killer: "#ff6a3c",
  shanghai: "#ffb000",
  super_bull: "#29deff",
  game_170: "#f6c256",
  jdc: "#54dfff",
  happy_mille: "#60e9a1",
  golf: "#f6c256",
  territories: "#4ac29a",
  darts_firefighter: "#ff6b27",
  spider: "#d95dfc",
  battle_royale: "#ff455c",
  warfare: "#ff7a2f",
  five_lives: "#ff4fb8",
  top_10: "#56d8ff",
  tic_tac_toe: "#ffd166",
  gros_6: "#ff9d25",
  scram: "#42d6ff",
  baseball: "#67d4ff",
  attrape_moi: "#ff5d9e",
  president: "#e9c56c",
  bobs_27: "#e4c06b",
  bowling: "#f6c256",
  halve_it: "#ffd76a",
  split_score: "#49d9d5",
  shooter: "#42d6ff",
  darts_racer: "#42d6ff",
  darts_poker: "#f6c256",
  castle: "#f6b84d",
  gotcha: "#ff5b57",
  hare_hounds: "#61d9ff",
  pendu: "#ffb33f",
  menteur: "#ffbf37",
  crados: "#b7f247",
  fifty_one_by_five: "#ffd34d",
  looper: "#8ff7ff",
  call_three: "#ffb13b",
  steeplechase: "#7dffbd",
  cargo: "#ff9b42",
  ocean_control: "#30b9ff",
  football: "#65e5aa",
  prisoner: "#e4c06b",
  capital: "#6ee36e",
  batard: "#9b5cff",
  default: "#888888",
};

function modeColor(key: string) {
  return modeThemeColor[key] || modeThemeColor.default;
}

function hexToRgba(hex: string, alpha: number) {
  const h = String(hex || "").replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  if (!Number.isFinite(n)) return `rgba(228,192,107,${alpha})`;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}


const globalModeDashboard = React.useMemo<ModeDashboardCard[]>(() => {
  const pid = selectedPlayer?.id ? String(selectedPlayer.id).replace(/^online:/, "") : "";
  const rows = Array.isArray(records) ? records : [];
  if (currentMode !== "dashboard" || !pid || rows.length === 0) return [];
  const modeLabels: Record<string, string> = {
    x01: "X01",
    cricket: "Cricket",
    killer: "Killer",
    challenge: "Challenge",
    super_bull: "SUPER BULL",
    game_170: "170",
    jdc:"JDC",
    happy_mille: "HAPPY MILLE",
    shanghai: "Shanghai",
    golf: "Golf",
    battle_royale: "Battle Royale",
    warfare: "Warfare",
    five_lives: "Les 5 vies",
    top_10: "TOP 10",
    tic_tac_toe: "MORPION",
    gros_6: "GROS 6",
    scram: "SCRAM",
    baseball: "Baseball",
    attrape_moi: "Attrape-moi",
    president: "Président",
    bobs_27: "Bob’s 27",
    bowling: "Bowling",
    halve_it: "HALVE-IT",
    split_score: "SPLIT SCORE",
    shooter: "SHOOTER",
    darts_racer: "DARTS RACER",
    darts_poker: "DARTS POKER",
    castle: "CASTLE",
    gotcha: "GOTCHA",
    hare_hounds: "HARE & HOUNDS",
    pendu: "PENDU",
    menteur: "MENTEUR",
    crados: "CRADOS",
    fifty_one_by_five: "51 BY 5",
    looper: "LOOPER",
    call_three: "CALL THREE",
    steeplechase: "STEEPLECHASE",
    cargo: "CARGO",
    ocean_control: "OCEAN CONTROL",
    football: "DARTS FOOTBALL",
    prisoner: "Prisoner",
    loterie: "LOTERIE",
    capital: "Capital",
    batard: "Bâtard",
    territories: "Territories",
    darts_firefighter: "DARTS FIREFIGHTER",
    spider: "SPIDER",
    clock: "Tour de l’horloge",
  };
  const order = ["x01", "killer", "challenge", "super_bull", "game_170", "happy_mille", "jdc", "cricket", "shanghai", "golf", "battle_royale", "warfare", "five_lives", "top_10", "tic_tac_toe", "gros_6", "scram", "baseball", "attrape_moi", "president", "bobs_27", "bowling", "halve_it", "split_score", "shooter", "darts_racer", "darts_poker", "castle", "gotcha", "hare_hounds", "pendu", "menteur", "crados", "fifty_one_by_five", "looper", "call_three", "steeplechase", "cargo", "ocean_control", "football", "prisoner", "loterie", "capital", "batard", "territories", "darts_firefighter", "spider", "clock"];
  const n = (v: any, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const sumNumericValues = (v: any): number => {
    if (!v || typeof v !== "object") return 0;
    try {
      return Object.values(v).reduce((acc: number, x: any) => {
        if (typeof x === "number" || typeof x === "string") return acc + n(x);
        if (x && typeof x === "object") return acc + sumNumericValues(x);
        return acc;
      }, 0);
    } catch {
      return 0;
    }
  };
  const pct = (num: number, den: number) => den > 0 ? Math.round((num / den) * 1000) / 10 : 0;
  const normId = (v: any) => String(v ?? "").replace(/^online:/, "");
  const getWinnerIds = (r: any): string[] => {
    const raw = [
      r?.winnerId,
      r?.winner,
      r?.winnerName,
      r?.winnerPlayer,
      r?.summary?.winnerId,
      r?.summary?.winner,
      r?.summary?.winnerName,
      r?.summary?.result?.winnerId,
      r?.summary?.result?.winnerName,
      r?.payload?.winnerId,
      r?.payload?.winner,
      r?.payload?.winnerName,
      r?.payload?.result?.winnerId,
      r?.payload?.result?.winnerName,
      r?.payload?.summary?.winnerId,
      r?.payload?.summary?.winner,
      r?.payload?.summary?.winnerName,
      r?.payload?.summary?.result?.winnerId,
      r?.payload?.summary?.result?.winnerName,
    ]
      .filter((v) => v !== undefined && v !== null)
      .map((v) => String(v));
    const arr = [r?.winnerIds, r?.summary?.winnerIds, r?.payload?.winnerIds, r?.payload?.summary?.winnerIds]
      .flatMap((x) => (Array.isArray(x) ? x : []))
      .map((v) => String(v));
    return [...raw, ...arr];
  };

  const isWinningPlayer = (r: any, pl: any): boolean => {
    const targetName = statHubNormName(selectedPlayer?.name);
    const valueMatchesPlayer = (v: any): boolean => {
      if (v === undefined || v === null) return false;
      if (typeof v === "object") {
        const ids = statHubPlayerIds(v).map(normId);
        if (ids.some((id) => statHubIdMatches(id, pid))) return true;
        const nm = statHubNormName(v?.name ?? v?.playerName ?? v?.displayName ?? v?.nickname ?? v?.surname ?? v?.winnerName);
        return !!targetName && !!nm && nm === targetName;
      }
      const raw = String(v ?? "").trim();
      if (statHubIdMatches(normId(raw), pid)) return true;
      return !!targetName && statHubNormName(raw) === targetName;
    };

    if (getWinnerIds(r).some(valueMatchesPlayer)) return true;

    const truthy = [pl?.win, pl?.won, pl?.winner, pl?.isWinner, pl?.victory, pl?.hasWon].some((v) => v === true || v === 1 || v === "1");
    if (truthy) return true;

    const resultText = lc(
      pl?.result ??
      pl?.outcome ??
      pl?.status ??
      pl?.matchResult ??
      pl?.finalResult ??
      pl?.label ??
      ""
    ).trim();
    if (["w", "win", "winner", "won", "victory", "victoire", "gagne", "gagné", "vainqueur", "1er", "1ere", "1ère"].includes(resultText)) return true;

    const place = Number(pl?.place ?? pl?.rank ?? pl?.finalRank ?? pl?.position ?? pl?.standing ?? 0);
    if (Number.isFinite(place) && place === 1) return true;

    // Fallback set/leg : si aucun winner explicite n'est exploitable, on déduit
    // le vainqueur au plus grand nombre de sets, puis de legs.
    const pools = [
      r?.payload?.stats?.players,
      r?.payload?.players,
      r?.payload?.summary?.players,
      r?.payload?.summary?.perPlayer,
      r?.payload?.summary?.rankings,
      r?.summary?.players,
      r?.summary?.perPlayer,
      r?.summary?.rankings,
      r?.players,
    ];
    const rows = pools.flatMap((src: any) => Array.isArray(src) ? src : src && typeof src === "object" ? Object.values(src) : []);
    const scored = rows.map((row: any) => ({
      row,
      sets: Number(row?.setsWon ?? row?.setsWin ?? row?.sets ?? row?.setWins ?? row?.matchSetsWon ?? 0),
      legs: Number(row?.legsWon ?? row?.legsWin ?? row?.legs ?? row?.legWins ?? row?.matchLegsWon ?? 0),
    })).filter((x: any) => Number.isFinite(x.sets) || Number.isFinite(x.legs));
    if (scored.length >= 2) {
      const mine = scored.find((x: any) => valueMatchesPlayer(x.row));
      if (mine) {
        const maxSets = Math.max(...scored.map((x: any) => Number.isFinite(x.sets) ? x.sets : 0));
        const maxLegs = Math.max(...scored.map((x: any) => Number.isFinite(x.legs) ? x.legs : 0));
        if ((mine.sets || 0) > 0 && mine.sets === maxSets && scored.filter((x: any) => x.sets === maxSets).length === 1) return true;
        if (maxSets <= 0 && (mine.legs || 0) > 0 && mine.legs === maxLegs && scored.filter((x: any) => x.legs === maxLegs).length === 1) return true;
      }
    }

    return false;
  };
  const findP = (r: any) => {
    const pools = [
      // Sources statistiques riches d'abord. Les tableaux `players` peuvent ne
      // contenir que id/nom/avatar alors que perPlayer/rankings porte tous les KPI.
      r?.payload?.stats?.players,
      r?.payload?.statsIndex?.players,
      r?.payload?.finalPlayers,
      r?.payload?.summary?.perPlayer,
      r?.payload?.summary?.entities,
      r?.payload?.summary?.standings,
      r?.payload?.summary?.rankings,
      r?.payload?.summary?.detailedByPlayer,
      r?.summary?.perPlayer,
      r?.summary?.entities,
      r?.summary?.standings,
      r?.summary?.rankings,
      r?.summary?.detailedByPlayer,
      r?.payload?.playerStats,
      r?.summary?.playerStats,
      r?.payload?.state?.statsByPlayer,
      r?.payload?.state?.statsByPlayerById,
      r?.payload?.players,
      r?.payload?.summary?.players,
      r?.summary?.players,
      r?.payload?.summary?.scores,
      r?.summary?.scores,
      r?.players,
    ];
    for (const src of pools) {
      const arr = Array.isArray(src)
        ? src
        : src && typeof src === "object"
        ? Object.entries(src).map(([key, value]: any) => (value && typeof value === "object" ? { id: key, profileId: key, ...value } : { id: key, profileId: key, value }))
        : [];
      const hit = (arr as any[]).find((pl: any) => {
        const ids = statHubPlayerIds(pl).map(normId);
        const nm = statHubNormName(pl?.name ?? pl?.playerName ?? pl?.displayName ?? pl?.nickname ?? pl?.surname);
        return ids.some((id) => statHubIdMatches(id, pid)) || (!!selectedPlayer?.name && nm === statHubNormName(selectedPlayer.name));
      });
      if (hit) return hit;
    }
    return null;
  };

  const findPlayerIn = (src: any): any | null => {
    const arr = Array.isArray(src)
      ? src
      : src && typeof src === "object"
      ? Object.entries(src).map(([key, value]: any) => (value && typeof value === "object" ? { id: key, profileId: key, ...value } : { id: key, profileId: key, value }))
      : [];
    return (arr as any[]).find((pl: any) => {
      const ids = statHubPlayerIds(pl).map(normId);
      const nm = statHubNormName(pl?.name ?? pl?.playerName ?? pl?.displayName ?? pl?.nickname ?? pl?.surname);
      return ids.some((id) => statHubIdMatches(id, pid)) || (!!selectedPlayer?.name && nm === statHubNormName(selectedPlayer.name));
    }) || null;
  };

  const pickNum = (...values: any[]) => {
    for (const v of values) {
      const num = Number(v);
      if (Number.isFinite(num) && num !== 0) return num;
    }
    return 0;
  };

  const readRingCounts = (...sources: any[]) => {
    const out = { s: 0, d: 0, t: 0, bull: 0, dbull: 0, miss: 0, darts: 0, score: 0, bestRound: 0, favMap: {} as Record<string, number> };
    const addFav = (seg: any, qty = 1) => {
      const key = String(seg ?? "").replace(/^S|^D|^T/i, "").trim();
      if (!key || key === "0" || lc(key) === "miss") return;
      out.favMap[key] = (out.favMap[key] || 0) + Math.max(0, Number(qty) || 0);
    };
    const visitScores: number[] = [];

    const walk = (src: any) => {
      if (!src) return;
      if (Array.isArray(src)) {
        let visitScore = 0;
        for (const h of src) {
          if (typeof h === "string") {
            const raw = h.trim().toUpperCase();
            out.darts += 1;
            if (!raw || raw === "0" || raw === "M" || raw === "MISS") { out.miss += 1; continue; }
            const bullLike = raw === "BULL" || raw === "SBULL" || raw === "SB" || raw === "S25";
            const dbullLike = raw === "DBULL" || raw === "DB" || raw === "D25";
            if (dbullLike) { out.dbull += 1; visitScore += 50; addFav("DBull"); continue; }
            if (bullLike) { out.bull += 1; visitScore += 25; addFav("Bull"); continue; }
            const m = raw.match(/^([SDT])\s*(\d{1,2})$/);
            if (m) {
              const ring = m[1];
              const seg = Number(m[2]);
              if (ring === "T") { out.t += 1; visitScore += seg * 3; addFav(seg); continue; }
              if (ring === "D") { out.d += 1; visitScore += seg * 2; addFav(seg); continue; }
              out.s += 1; visitScore += seg; addFav(seg); continue;
            }
            out.miss += 1;
            continue;
          }
          if (h && typeof h === "object") {
            if (h.S != null || h.D != null || h.T != null || h.MISS != null) {
              walk(h);
              continue;
            }
            const ringRaw = String(h.ring ?? h.r ?? h.multLabel ?? h.type ?? h.kind ?? h.mult ?? "").toUpperCase();
            const segRaw = h.segment ?? h.s ?? h.value ?? h.v ?? h.target ?? h.number;
            const segNum = Number(segRaw);
            const multNum = Number(h.mult ?? h.multiplier ?? h.multiplicateur ?? 0);
            const isMiss = ringRaw.includes("MISS") || String(segRaw).toUpperCase() === "MISS" || segNum === 0;
            out.darts += 1;
            if (isMiss) { out.miss += 1; continue; }
            if (segNum === 25 && (ringRaw === "DB" || ringRaw.includes("DBULL") || ringRaw.includes("DOUBLE") || multNum === 2)) { out.dbull += 1; visitScore += 50; addFav("DBull"); continue; }
            if (segNum === 25 || ringRaw === "SB" || ringRaw.includes("BULL")) { out.bull += 1; visitScore += 25; addFav("Bull"); continue; }
            if (ringRaw === "T" || ringRaw.includes("TRIPLE") || multNum === 3) { out.t += 1; visitScore += (segNum || 0) * 3; addFav(segNum); continue; }
            if (ringRaw === "D" || ringRaw.includes("DOUBLE") || multNum === 2) { out.d += 1; visitScore += (segNum || 0) * 2; addFav(segNum); continue; }
            out.s += 1; visitScore += segNum || 0; addFav(segNum);
          }
        }
        if (visitScore > 0) visitScores.push(visitScore);
        return;
      }
      if (typeof src !== "object") return;

      // Forme résumé Cricket/Golf : { S,D,T,BULL,DBULL,MISS,darts,score,byNumber }
      if (src.S != null || src.D != null || src.T != null || src.BULL != null || src.DBULL != null || src.MISS != null) {
        const ss = n(src.S); const dd = n(src.D); const tt = n(src.T); const bb = n(src.BULL); const dbb = n(src.DBULL); const mm = n(src.MISS);
        out.s += ss; out.d += dd; out.t += tt; out.bull += bb; out.dbull += dbb; out.miss += mm;
        out.darts += n(src.darts) || (ss + dd + tt + bb + dbb + mm);
        out.score += n(src.score ?? src.points ?? src.totalScore);
        out.bestRound = Math.max(out.bestRound, n(src.bestVisitMarks ?? src.bestRound ?? src.bestVisit));
        if (src.byNumber && typeof src.byNumber === "object") Object.entries(src.byNumber).forEach(([k, v]) => addFav(k, n(v)));
        return;
      }

      // Forme map par cible : { "20": { S, D, T, MISS, points }, ... }
      // Très utilisée par Shanghai/Cricket. Important : on conserve la clé cible
      // pour alimenter le numéro favori, au lieu de perdre l'info avec Object.values().
      const looksLikeTargetMap = !Array.isArray(src) && Object.values(src).some((v: any) =>
        v && typeof v === "object" && (v.S != null || v.D != null || v.T != null || v.MISS != null)
      );
      if (looksLikeTargetMap) {
        Object.entries(src).forEach(([target, row]: any) => {
          if (!row || typeof row !== "object") return;
          const ss = n(row.S); const dd = n(row.D); const tt = n(row.T); const mm = n(row.MISS);
          const totalHitsOnTarget = ss + dd + tt;
          out.s += ss; out.d += dd; out.t += tt; out.miss += mm;
          out.darts += ss + dd + tt + mm;
          out.score += n(row.points);
          if (totalHitsOnTarget > 0) addFav(target, totalHitsOnTarget);
        });
        return;
      }

      // Forme agrégée : { S, D, T, MISS, points }
      if (src.S != null || src.D != null || src.T != null || src.MISS != null) {
        const ss = n(src.S); const dd = n(src.D); const tt = n(src.T); const mm = n(src.MISS);
        out.s += ss; out.d += dd; out.t += tt; out.miss += mm; out.darts += ss + dd + tt + mm; out.score += n(src.points);
        return;
      }

      out.s += n(src.s ?? src.S ?? src.simple ?? src.singles ?? src.hit1 ?? src.p1);
      out.d += n(src.d ?? src.D ?? src.double ?? src.doubles ?? src.hit2 ?? src.p2);
      out.t += n(src.t ?? src.T ?? src.triple ?? src.triples ?? src.hit3 ?? src.p3);
      out.bull += n(src.b ?? src.bull ?? src.BULL ?? src.bulls);
      out.dbull += n(src.db ?? src.DB ?? src.dbull ?? src.DBULL ?? src.doubleBull ?? src.doubleBulls);
      out.miss += n(src.miss ?? src.MISS ?? src.misses);
      out.darts += n(src.darts ?? src.dartsThrown ?? src.thrown ?? src.totalDarts);
      out.score += n(src.score ?? src.points ?? src.total ?? src.totalScore);
      out.bestRound = Math.max(out.bestRound, n(src.bestRound ?? src.bestVisit ?? src.bestVolley ?? src.best));
      walk(src.hits);
      walk(src.throws);
      walk(src.dartsList);
      const map = src.favNumberHits ?? src.numberHits ?? src.hitsByNumber ?? src.byNumber;
      if (map && typeof map === "object") Object.entries(map).forEach(([k, v]) => addFav(k, n(v)));
    };
    sources.forEach(walk);
    out.bestRound = Math.max(out.bestRound, ...visitScores, 0);
    if (!out.darts) out.darts = out.s + out.d + out.t + out.bull + out.dbull + out.miss;
    return out;
  };

  const mergeFavMap = (target: Record<string, number>, src: Record<string, number>) => {
    Object.entries(src || {}).forEach(([k, v]) => {
      const val = Number(v) || 0;
      if (val > 0) target[k] = (target[k] || 0) + val;
    });
  };


  const readCompactStatsPlayer = (r: any, targetPid: string) => {
    const compact =
      r?.payload?.compact ??
      r?.payload?.payload?.compact ??
      r?.compact ??
      r?.summary?.compactData ??
      null;
    if (!compact || !Array.isArray(compact?.ps)) return null;
    const ids = Array.isArray(compact?.p) ? compact.p.map((x: any) => normId(x)) : [];
    let idx = ids.findIndex((id: string) => statHubIdMatches(id, targetPid));
    if (idx < 0) {
      const targetName = statHubNormName(selectedPlayer?.name);
      const pn = compact?.pn && typeof compact.pn === "object" ? compact.pn : {};
      const hit = Object.entries(pn).find(([k, v]: any) => {
        const name = statHubNormName(v);
        return !!targetName && name === targetName;
      });
      if (hit) idx = Number(hit[0]);
    }
    if (idx < 0) return null;
    const row = compact.ps.find((x: any) => Number(x?.i) === idx) || compact.ps[idx];
    if (!row) return null;
    const nrow = row?.n || {};
    const hrow = row?.h || {};
    const get = (...keys: string[]) => {
      for (const k of keys) {
        const value = nrow?.[k] ?? hrow?.[k];
        const num = Number(value);
        if (Number.isFinite(num)) return num;
      }
      return 0;
    };
    return { compact, idx, row, nrow, hrow, get };
  };

  // Cricket compact.v1 fallback:
  // anciens exports Cricket stockent les vraies stats dans payload.compact.ps[]
  // au lieu de payload.players[]. Sans cette lecture, la carte résumé reste vide.
  const readCompactCricketPlayer = (r: any, targetPid: string) => {
    const compact =
      r?.payload?.compact ??
      r?.payload?.payload?.compact ??
      r?.compact ??
      r?.summary?.compact ??
      null;
    if (!compact || !Array.isArray(compact?.ps)) return null;

    const ids = Array.isArray(compact?.p) ? compact.p.map((x: any) => normId(x)) : [];
    let idx = ids.findIndex((id: string) => statHubIdMatches(id, targetPid));
    if (idx < 0) {
      const targetName = statHubNormName(selectedPlayer?.name);
      const pn = compact?.pn && typeof compact.pn === "object" ? compact.pn : {};
      const hit = Object.entries(pn).find(([k, v]) => {
        const name = statHubNormName(v);
        return !!targetName && name === targetName;
      });
      if (hit) idx = Number(hit[0]);
    }
    if (idx < 0) return null;

    const row = compact.ps.find((x: any) => Number(x?.i) === idx) || compact.ps[idx];
    if (!row) return null;

    const nrow = row?.n || {};
    const hrow = row?.h || {};
    const cfg = row?.c || {};
    const get = (...keys: string[]) => {
      for (const k of keys) {
        const v = nrow?.[k] ?? hrow?.[k];
        const num = Number(v);
        if (Number.isFinite(num)) return num;
      }
      return 0;
    };

    const segs = [15, 16, 17, 18, 19, 20, 25];
    const marksBySegment: Record<string, number> = {};
    for (const seg of segs) marksBySegment[String(seg)] = get(`mk_${seg}`);
    const totalMarks = get("mk", "leg_totalmarks", "legstats_totalmark");
    const totalPoints = get("sc", "leg_totalpoints", "legstats_totalpoin");
    const darts = get("leg_darts", "legstats_darts", "dt");
    const visits = get("leg_visits", "legstats_visits");
    const hitRate = get("leg_hitrate", "legstats_hitrate");
    const mpr = get("leg_mpr", "legstats_mpr");
    const bestVisitMarks = get("leg_bestvisitmarks", "legstats_bestvisit");
    const totalInflicted = get("leg_totalinflicted", "legstats_totalinfl");
    // Depuis compact.v1 renforcé : compteurs de bagues Cricket garantis, même si
    // le journal fléchette par fléchette a été supprimé par un ancien snapshot.
    const simpleHits = get("cr_s", "hitsummary_s");
    const doubleHits = get("cr_d", "hitsummary_d");
    const tripleHits = get("cr_t", "hitsummary_t");
    const bullHits = get("cr_b", "hitsummary_bull");
    const dbullHits = get("cr_db", "hitsummary_dbull");
    const missHits = get("cr_mis", "hitsummary_miss");

    const favMap: Record<string, number> = {};
    Object.entries(marksBySegment).forEach(([k, v]) => {
      if (Number(v) > 0) favMap[k] = Number(v);
    });

    const closedSegments = segs.reduce((acc, seg) => {
      const direct = get(`leg_persegment_${seg}_closes`, `leg_persegment_${seg}_close`, `cl_${seg}`);
      if (direct > 0) return acc + 1;
      return acc + (Number(marksBySegment[String(seg)] || 0) >= 3 ? 1 : 0);
    }, 0);

    return {
      idx,
      totalMarks,
      totalPoints,
      totalInflicted,
      darts,
      visits,
      hitRate,
      mpr,
      bestVisitMarks,
      closedSegments,
      simpleHits,
      doubleHits,
      tripleHits,
      bullHits,
      dbullHits,
      missHits,
      marksBySegment,
      favMap,
      won: Boolean(cfg?.won) || Number(compact?.w) === idx || statHubIdMatches(normId(r?.winnerId ?? r?.payload?.winnerId), targetPid),
    };
  };

  const byMode: Record<string, ModeDashboardCard & { samples: number[]; favMap: Record<string, number> }> = {} as any;
  for (const r of rows) {
    if (!pid || !recordHasPlayer(r as any, pid, selectedPlayer?.name)) continue;
    const mode = classifyRecordMode(r as any);
    if (!mode || mode === "other") continue;
    if (mode === "super_bull" || mode === "game_170" || mode === "happy_mille" || mode==="jdc") {
      const quickParty = Boolean(
        (r as any)?.quickParty === true || (r as any)?.summary?.quickParty === true || (r as any)?.payload?.quickParty === true || (r as any)?.payload?.summary?.quickParty === true ||
        String((r as any)?.entryMode ?? (r as any)?.summary?.entryMode ?? (r as any)?.payload?.entryMode ?? (r as any)?.payload?.config?.entryMode ?? "").toLowerCase() === "quick"
      );
      if (quickParty) continue;
    }
    const a = byMode[mode] || (byMode[mode] = {
      key: mode,
      label: modeLabels[mode] || mode.toUpperCase(),
      matches: 0,
      wins: 0,
      winRate: 0,
      darts: 0,
      hits: 0,
      miss: 0,
      accuracy: 0,
      points: 0,
      best: 0,
      avg3: 0,
      holes: 0,
      p1: 0,
      p2: 0,
      p3: 0,
      simpleHits: 0,
      doubleHits: 0,
      tripleHits: 0,
      bullHits: 0,
      dbullHits: 0,
      missHits: 0,
      bestHole: 0,
      bestRound: 0,
      closedSegments: 0,
      bullRate: 0,
      shanghais: 0,
      kills: 0,
      damage: 0,
      autoHit: 0,
      resurrection: 0,
      shield: 0,
      favNumber: null,
      favHits: 0,
      captures: 0,
      extra: 0,
      visits: 0,
      successfulVisits: 0,
      failedVisits: 0,
      targetsFaced: 0,
      livesLost: 0,
      bestMargin: 0,
      scoreOnlyVisits: 0,
      cardsPlayed: 0,
      cardsCompleted: 0,
      bestCardProgress: 0,
      cellsPerCard: 0,
      maxCellsInVisit: 0,
      bestStreak: 0,
      totalVolleyScore: 0,
      maxVolley: 0,
      statsRecordedMatches: 0,
      ringRecordedMatches: 0,
      clockCompleted: 0,
      clockTotalTimeMs: 0,
      clockBestTimeMs: 0,
      clockBestDarts: 0,
      clockBestStreak: 0,
      challengesSet: 0,
      challengesPassed: 0,
      challengesFailed: 0,
      errorsTaken: 0,
      eliminations: 0,
      castleBuilds: 0,
      castleDamage: 0,
      castleUsefulHits: 0,
      gotchas: 0,
      gotchaVictims: 0,
      gotchaBusts: 0,
      hareSteps: 0,
      hareCatches: 0,
      hareEscapes: 0,
      raises: 0,
      liarCalls: 0,
      contractsProven: 0,
      liesCaught: 0,
      layersPlaced: 0,
      sectorsClaimed: 0,
      sectorsStolen: 0,
      dirtTaken: 0,
      dirtWashed: 0,
      validVisits51: 0,
      invalidVisits51: 0,
      busts51: 0,
      rawPoints51: 0,
      quotientPoints51: 0,
      highestRaw51: 0,
      lifeLossesLooper: 0,
      shieldsUsedLooper: 0,
      shieldsEarnedLooper: 0,
      targetsSetLooper: 0,
      loopsSurvivedLooper: 0,
      perfectRoundsCallThree: 0,
      callsMadeCallThree: 0,
      fencesClearedSteeple: 0,
      bullFinishesSteeple: 0,
      stepsSteeple: 0,
      ticker: [],
      samples: [],
      favMap: {},
    } as any);
    const pl: any = findP(r) || {};
    const stateStatsPool: any =
      r?.payload?.stateSnapshot?.statsByPlayer ||
      r?.resume?.state?.statsByPlayer ||
      r?.summary?.statsByPlayer ||
      r?.payload?.summary?.statsByPlayer ||
      {};
    const playerStatIds = [
      pid,
      String(pl?.id || ""),
      String(pl?.playerId || ""),
      String(pl?.profileId || ""),
    ].filter(Boolean);
    const stateStatsPlayer: any = playerStatIds.map((id) => stateStatsPool?.[id]).find(Boolean) || {};
    const stats: any = Object.keys(stateStatsPlayer || {}).length ? stateStatsPlayer : (pl?.special || pl?.stats || pl);
    const modeStatsPlayer: any =
      findPlayerIn(r?.payload?.stats?.players) ||
      findPlayerIn(r?.payload?.statsIndex?.players) ||
      {};
    const payloadPlayer: any =
      findPlayerIn(r?.payload?.summary?.perPlayer) ||
      findPlayerIn(r?.payload?.summary?.entities) ||
      findPlayerIn(r?.payload?.summary?.standings) ||
      findPlayerIn(r?.payload?.summary?.rankings) ||
      findPlayerIn(r?.payload?.summary?.detailedByPlayer) ||
      findPlayerIn(r?.payload?.finalPlayers) ||
      findPlayerIn(r?.payload?.players) ||
      findPlayerIn(r?.summary?.perPlayer) ||
      findPlayerIn(r?.summary?.entities) ||
      findPlayerIn(r?.summary?.standings) ||
      findPlayerIn(r?.summary?.rankings) ||
      {};
    const summaryScorePlayer: any = findPlayerIn(r?.summary?.scores) || findPlayerIn(r?.payload?.summary?.scores) || {};
    const summaryRankingPlayer: any = findPlayerIn(r?.summary?.rankings) || findPlayerIn(r?.payload?.summary?.rankings) || {};
    const golfPlayerStats: any = findPlayerIn(r?.summary?.playerStats) || findPlayerIn(r?.payload?.playerStats) || findPlayerIn(r?.payload?.state?.statsByPlayerById) || {};
    const rawDarts = pl?.darts && typeof pl.darts === "object" ? pl.darts : (modeStatsPlayer?.darts && typeof modeStatsPlayer.darts === "object" ? modeStatsPlayer.darts : {});
    let darts = n(rawDarts?.thrown) || n(rawDarts?.total) || n(pl?.dartsThrown) || n(modeStatsPlayer?.dartsThrown) || n(stats?.darts) || n(stats?.dartsThrown) || n(stats?.throws) || n(stats?.totalThrows);
    let hits = n(rawDarts?.hits) || n(pl?.hitCount) || n(modeStatsPlayer?.hitCount) || n(stats?.hits) || n(stats?.validHits) || n(stats?.totalHits) || n(stats?.hitsTotal);
    let miss = n(rawDarts?.misses) || n(stats?.misses) || n(stats?.miss) || (darts > 0 ? Math.max(0, darts - hits) : 0);
    let marksTotal =
      n(stats?.marksTotal) ||
      n(stats?.totalMarks) ||
      n(pl?.marksTotal) ||
      n(pl?.totalMarks) ||
      n(modeStatsPlayer?.special?.marksTotal) ||
      n(modeStatsPlayer?.marksTotal) ||
      n(payloadPlayer?.marksTotal) ||
      sumNumericValues(stats?.marks) ||
      sumNumericValues(pl?.marks) ||
      sumNumericValues(payloadPlayer?.marks);
    let score = pickNum(
      pl?.score,
      stats?.score,
      stats?.points,
      stats?.totalScore,
      stats?.scored,
      stats?.totalPoints,
      modeStatsPlayer?.score,
      modeStatsPlayer?.points,
      modeStatsPlayer?.total,
      summaryScorePlayer?.score,
      summaryScorePlayer?.points,
      summaryRankingPlayer?.total,
      golfPlayerStats?.total
    );

    if (mode === "shanghai") {
      const shHitsById = r?.payload?.statsShanghai?.hitsById ?? r?.summary?.statsShanghai?.hitsById ?? r?.payload?.summary?.statsShanghai?.hitsById;
      const shByTarget = shHitsById && typeof shHitsById === "object" ? shHitsById[pid] : null;
      const shCounts = readRingCounts(
        modeStatsPlayer,
        modeStatsPlayer?.special,
        payloadPlayer,
        payloadPlayer?.hits,
        shByTarget || null
      );
      score = pickNum(score, shCounts.score, summaryScorePlayer?.score, modeStatsPlayer?.score, payloadPlayer?.score);
      darts = pickNum(darts, shCounts.darts, modeStatsPlayer?.darts?.thrown, payloadPlayer?.darts, payloadPlayer?.hits?.length);
      hits = pickNum(hits, shCounts.s + shCounts.d + shCounts.t + shCounts.bull + shCounts.dbull, modeStatsPlayer?.darts?.hits, payloadPlayer?.hitCount);
      miss = pickNum(miss, shCounts.miss, modeStatsPlayer?.darts?.misses, darts > 0 ? Math.max(0, darts - hits) : 0);
      a.simpleHits = Number(a.simpleHits || 0) + shCounts.s;
      a.doubleHits = Number(a.doubleHits || 0) + shCounts.d;
      a.tripleHits = Number(a.tripleHits || 0) + shCounts.t;
      a.bullHits = Number(a.bullHits || 0) + shCounts.bull;
      a.dbullHits = Number(a.dbullHits || 0) + shCounts.dbull;
      a.missHits = Number(a.missHits || 0) + shCounts.miss;
      a.bestRound = Math.max(Number(a.bestRound || 0), shCounts.bestRound);
      mergeFavMap(a.favMap, shCounts.favMap);
    }

    if (mode === "cricket") {
      const compactCricket = readCompactCricketPlayer(r as any, pid);
      const compactCricketEvents = (() => {
        const detail =
          (r as any)?.payload?.compact?.d ??
          (r as any)?.payload?.payload?.compact?.d ??
          (r as any)?.compact?.d ??
          (r as any)?.summary?.compact?.d ??
          null;
        const compact =
          (r as any)?.payload?.compact ??
          (r as any)?.payload?.payload?.compact ??
          (r as any)?.compact ??
          (r as any)?.summary?.compact ??
          null;
        const ids = Array.isArray(compact?.p) ? compact.p.map((x: any) => normId(x)) : [];
        let idx = ids.findIndex((id: string) => statHubIdMatches(id, pid));
        if (idx < 0) return [];
        const ev = Array.isArray(detail?.ce) ? detail.ce : [];
        return ev
          .filter((e: any) => Number(e?.p) === idx)
          .map((e: any) => ({
            segment: e?.s,
            ring: e?.r,
            mult: e?.r === "T" ? 3 : e?.r === "D" || e?.r === "DB" ? 2 : 1,
            marks: e?.m,
            scoredPoints: e?.pts,
            inflictedPoints: e?.inf,
            visitIndex: e?.v,
            dartIndex: e?.d,
          }));
      })();
      const playerScopedHitSummary = (() => {
        const hs = payloadPlayer?.hitSummary;
        if (!hs || typeof hs !== "object") return null;
        const hsDarts = Number(hs?.darts || 0);
        const playerDarts = Number(compactCricket?.darts || payloadPlayer?.legStats?.darts || 0);
        // Recovery snapshots can contain one match-wide hitSummary copied to every
        // player (e.g. 114 summary darts vs 57 leg darts). Do not turn that into
        // fabricated per-player S/D/T statistics.
        if (hsDarts > 0 && playerDarts > 0 && Math.abs(hsDarts - playerDarts) > 1) return null;
        return hs;
      })();
      const compactRingCounts = compactCricket ? {
        s: compactCricket.simpleHits,
        d: compactCricket.doubleHits,
        t: compactCricket.tripleHits,
        bull: compactCricket.bullHits,
        dbull: compactCricket.dbullHits,
        miss: compactCricket.missHits,
      } : null;
      // Une seule source de détail à la fois : certains historiques répètent le même
      // hitSummary dans payload.players + payload.stats.players + special. Les additionner
      // gonflait artificiellement S/D/T. Priorité au journal, puis aux hits joueur.
      const cricketRingSource = compactCricketEvents.length
        ? compactCricketEvents
        : Array.isArray(payloadPlayer?.hits) && payloadPlayer.hits.length
          ? payloadPlayer.hits
          : Array.isArray((modeStatsPlayer as any)?.hits) && (modeStatsPlayer as any).hits.length
            ? (modeStatsPlayer as any).hits
            : playerScopedHitSummary
              ? playerScopedHitSummary
              : compactRingCounts && Object.values(compactRingCounts).some((v: any) => Number(v || 0) > 0)
                ? compactRingCounts
                : (modeStatsPlayer as any)?.hitSummary ?? (modeStatsPlayer as any)?.special?.hitSummary ?? stats;
      const crCounts = readRingCounts(cricketRingSource);

      marksTotal = pickNum(
        marksTotal,
        compactCricket?.totalMarks,
        modeStatsPlayer?.special?.marksTotal,
        (modeStatsPlayer as any)?.special?.cricketStats?.totalMarks,
        payloadPlayer?.marksTotal,
        payloadPlayer?.cricketStats?.totalMarks,
        sumNumericValues(payloadPlayer?.marks),
        sumNumericValues(pl?.marks),
        crCounts.s + crCounts.d * 2 + crCounts.t * 3 + crCounts.bull + crCounts.dbull * 2,
        score
      );
      score = pickNum(score, compactCricket?.totalPoints, payloadPlayer?.cricketStats?.totalPoints, payloadPlayer?.score, modeStatsPlayer?.score, marksTotal);
      darts = pickNum(darts, compactCricket?.darts, payloadPlayer?.cricketStats?.darts, crCounts.darts, payloadPlayer?.darts, payloadPlayer?.hits?.length, modeStatsPlayer?.darts?.thrown);
      const compactHitRate = Number(compactCricket?.hitRate || 0);
      hits = pickNum(
        hits,
        compactHitRate > 0 && darts > 0 ? Math.round(compactHitRate * darts) : 0,
        crCounts.s + crCounts.d + crCounts.t + crCounts.bull + crCounts.dbull,
        payloadPlayer?.cricketStats?.hitCount,
        payloadPlayer?.hitCount,
        modeStatsPlayer?.darts?.hits,
        marksTotal
      );
      miss = pickNum(miss, crCounts.miss, modeStatsPlayer?.darts?.misses, darts > 0 ? Math.max(0, darts - hits) : 0);

      a.simpleHits = Number(a.simpleHits || 0) + crCounts.s;
      a.doubleHits = Number(a.doubleHits || 0) + crCounts.d;
      a.tripleHits = Number(a.tripleHits || 0) + crCounts.t;
      a.bullHits = Number(a.bullHits || 0) + crCounts.bull;
      a.dbullHits = Number(a.dbullHits || 0) + crCounts.dbull;
      a.missHits = Number(a.missHits || 0) + crCounts.miss;

      // Compact Cricket ne conserve pas toujours le détail S/D/T, mais conserve
      // les marks par numéro. On les utilise pour numéro favori + best visit.
      if (compactCricket?.marksBySegment) mergeFavMap(a.favMap, compactCricket.marksBySegment);
      if (compactCricket?.marksBySegment) {
        const bullMarks = Number(compactCricket.marksBySegment["25"] || 0);
        // Ancien compact: impossible de distinguer SBull/DBull, on expose au moins le volume Bull utile.
        if (bullMarks > 0 && !Number(a.bullHits || 0) && !Number(a.dbullHits || 0)) a.bullHits = Number(a.bullHits || 0) + bullMarks;
      }
      a.captures = Number(a.captures || 0) + Number(compactCricket?.closedSegments || payloadPlayer?.cricketStats?.closedSegments || 0);
      a.damage = Number(a.damage || 0) + Number(compactCricket?.totalInflicted || payloadPlayer?.cricketStats?.cutThroatDamage || 0);
      a.bestRound = Math.max(
        Number(a.bestRound || 0),
        Number(compactCricket?.bestVisitMarks || 0),
        crCounts.bestRound,
        marksTotal > 0 ? Math.min(9, marksTotal) : 0
      );
      mergeFavMap(a.favMap, crCounts.favMap);
    }

    if (mode === "five_lives") {
      const fl =
        findPlayerIn(r?.payload?.summary?.perPlayer) ||
        findPlayerIn(r?.payload?.summary?.rankings) ||
        findPlayerIn(r?.payload?.summary?.detailedByPlayer) ||
        findPlayerIn(r?.payload?.finalPlayers) ||
        findPlayerIn(r?.payload?.stats?.players) ||
        findPlayerIn(r?.payload?.statsIndex?.players) ||
        (modeStatsPlayer && Object.keys(modeStatsPlayer).length ? modeStatsPlayer : null) ||
        (payloadPlayer && Object.keys(payloadPlayer).length ? payloadPlayer : null) ||
        (summaryRankingPlayer && Object.keys(summaryRankingPlayer).length ? summaryRankingPlayer : null) ||
        pl || {};
      const flCompact = readCompactStatsPlayer(r as any, pid);
      const cget = (...keys: string[]) => flCompact?.get?.(...keys) || 0;
      const compactFiveLivesEvents = (() => {
        const compact = (r as any)?.payload?.compact ?? (r as any)?.compact ?? null;
        const rows = Array.isArray(compact?.d?.fe) ? compact.d.fe : [];
        if (!rows.length || !Array.isArray(compact?.p)) return [];
        const ids = compact.p.map((x: any) => normId(x));
        const idx = ids.findIndex((id: string) => statHubIdMatches(id, pid));
        if (idx < 0) return [];
        return rows
          .filter((ev: any) => Number(ev?.p) === idx)
          .map((ev: any) => ({
            playerId: pid,
            score: n(ev?.sc),
            target: ev?.tar ?? null,
            required: ev?.req ?? null,
            margin: ev?.mar ?? null,
            success: ev?.ok === true,
            openingVisit: ev?.op === true,
            lifeLost: ev?.lost === true,
            livesBefore: ev?.lb,
            livesAfter: ev?.la,
            darts: Array.isArray(ev?.ds) ? ev.ds : [],
            inputMethod: ev?.im,
          }));
      })();
      const eventSource = [
        r?.payload?.visitHistory,
        r?.payload?.events,
        r?.resume?.visitHistory,
        r?.resume?.visitsHistory,
        r?.payload?.resume?.visitHistory,
        r?.payload?.resume?.visitsHistory,
        r?.summary?.visitHistory,
        r?.summary?.events,
        compactFiveLivesEvents,
      ].find((x: any) => Array.isArray(x) && x.length) as any[] | undefined;
      const mineEvents = (eventSource || []).filter((ev: any) => {
        const eventPid = normId(ev?.playerId ?? ev?.profileId ?? ev?.id);
        const eventName = statHubNormName(ev?.playerName ?? ev?.name);
        return statHubIdMatches(eventPid, pid) || (!!selectedPlayer?.name && eventName === statHubNormName(selectedPlayer.name));
      });
      const eventDarts = mineEvents.flatMap((ev: any) => Array.isArray(ev?.darts) ? ev.darts : []);
      const flCounts = readRingCounts(eventDarts.length ? eventDarts : null);
      const visits = pickNum(fl?.visits, fl?.turns, fl?.rounds, cget("fl_vis", "vis", "visits"), mineEvents.length);
      const targetsFaced = pickNum(fl?.targetsFaced, cget("fl_tar", "targetsfaced"), mineEvents.filter((ev: any) => !ev?.openingVisit).length);
      const successfulVisits = pickNum(fl?.successfulVisits, fl?.validHits, fl?.successes, cget("fl_suc", "successfulvisits"), mineEvents.filter((ev: any) => !ev?.openingVisit && ev?.success).length);
      const failedVisits = pickNum(fl?.failedVisits, fl?.fails, fl?.livesLost, cget("fl_fail", "failedvisits", "liveslost"), mineEvents.filter((ev: any) => ev?.lifeLost || (!ev?.openingVisit && ev?.success === false)).length);
      const scoreOnlyVisits = pickNum(fl?.scoreOnlyVisits, cget("fl_so", "scoreonlyvisits"), mineEvents.filter((ev: any) => String(ev?.inputMethod || "") === "visit_score").length);

      // Une saisie par score ne permet pas de connaître le nombre ni la bague des fléchettes.
      // On n'invente donc plus 3 darts par volée : les impacts restent explicitement indisponibles.
      darts = pickNum(darts, fl?.dartsThrown, fl?.darts, fl?.totalThrows, cget("fl_dt", "dt", "dartsthrown"), eventDarts.length);
      hits = pickNum(hits, fl?.hitsTotal, cget("fl_hit", "hit"), flCounts.s + flCounts.d + flCounts.t + flCounts.bull + flCounts.dbull);
      // Ne pas transformer les volées saisies directement en 3 MISS : dans ce cas
      // la bague exacte n'est simplement pas connue.
      miss = pickNum(fl?.misses, cget("fl_mis", "mis", "misses"), flCounts.miss, scoreOnlyVisits <= 0 && darts > 0 ? Math.max(0, darts - hits) : 0);
      score = pickNum(score, fl?.totalScore, fl?.score, fl?.points, cget("fl_pts", "sc", "pts", "totalscore"), mineEvents.reduce((sum: number, ev: any) => sum + n(ev?.score), 0));

      const hasFiveLivesStats = Boolean(
        mineEvents.length || visits || targetsFaced || successfulVisits || failedVisits || score || darts ||
        n(fl?.bestVisit) || n(fl?.bestMargin) || cget("fl_vis", "fl_pts", "fl_best", "fl_suc", "fl_fail")
      );
      if (hasFiveLivesStats) a.statsRecordedMatches = Number(a.statsRecordedMatches || 0) + 1;
      if (
        eventDarts.length || flCounts.darts || n(fl?.singles) || n(fl?.doubles) || n(fl?.triples) ||
        n(fl?.bulls) || n(fl?.dbulls) || n(fl?.misses) ||
        cget("fl_s", "fl_d", "fl_t", "fl_b", "fl_db", "fl_mis")
      ) a.ringRecordedMatches = Number(a.ringRecordedMatches || 0) + 1;

      a.visits = Number(a.visits || 0) + visits;
      a.targetsFaced = Number(a.targetsFaced || 0) + targetsFaced;
      a.successfulVisits = Number(a.successfulVisits || 0) + successfulVisits;
      a.failedVisits = Number(a.failedVisits || 0) + failedVisits;
      a.livesLost = Number(a.livesLost || 0) + pickNum(fl?.livesLost, fl?.lostLives, fl?.damageTaken, cget("fl_lost", "liveslost"), failedVisits);
      a.bestMargin = Math.max(Number(a.bestMargin || 0), n(fl?.bestMargin), cget("fl_mar", "bestmargin"), ...mineEvents.map((ev: any) => Math.max(0, n(ev?.margin))), 0);
      a.scoreOnlyVisits = Number(a.scoreOnlyVisits || 0) + scoreOnlyVisits;
      a.bestRound = Math.max(Number(a.bestRound || 0), n(fl?.bestVisit), cget("fl_best", "bv", "bestvisit"), ...mineEvents.map((ev: any) => n(ev?.score)), 0);

      a.simpleHits = Number(a.simpleHits || 0) + pickNum(fl?.singles, cget("fl_s", "singles"), flCounts.s);
      a.doubleHits = Number(a.doubleHits || 0) + pickNum(fl?.doubles, cget("fl_d", "doubles"), flCounts.d);
      a.tripleHits = Number(a.tripleHits || 0) + pickNum(fl?.triples, cget("fl_t", "triples"), flCounts.t);
      a.bullHits = Number(a.bullHits || 0) + pickNum(fl?.bulls, cget("fl_b", "bulls"), flCounts.bull);
      a.dbullHits = Number(a.dbullHits || 0) + pickNum(fl?.dbulls, cget("fl_db", "dbulls"), flCounts.dbull);
      a.missHits = Number(a.missHits || 0) + pickNum(fl?.misses, cget("fl_mis", "mis", "misses"), flCounts.miss);
      const flFav: Record<string, number> = {};
      if (fl?.hitsBySegment && typeof fl.hitsBySegment === "object") {
        Object.entries(fl.hitsBySegment).forEach(([rawKey, rawValue]: any) => {
          const keyUpper = String(rawKey || "").trim().toUpperCase();
          if (!keyUpper || keyUpper === "MISS" || keyUpper === "M" || keyUpper === "0") return;
          const key = keyUpper.includes("BULL") || keyUpper === "SB" || keyUpper === "DB"
            ? "25"
            : keyUpper.replace(/^[SDT]/, "");
          if (key) flFav[key] = (flFav[key] || 0) + n(rawValue);
        });
      } else if (flCompact?.hrow && typeof flCompact.hrow === "object") {
        Object.entries(flCompact.hrow).forEach(([rawKey, rawValue]: any) => {
          const keyUpper = String(rawKey || "").replace(/^hitsbysegment_?/i, "").trim().toUpperCase();
          if (!keyUpper || keyUpper === "MISS" || keyUpper === "M" || keyUpper === "0") return;
          const key = keyUpper.includes("BULL") || keyUpper === "SB" || keyUpper === "DB" ? "25" : keyUpper.replace(/^[SDT]/, "");
          if (key && /^\d{1,2}$/.test(key)) flFav[key] = (flFav[key] || 0) + n(rawValue);
        });
      } else {
        Object.assign(flFav, flCounts.favMap);
      }
      mergeFavMap(a.favMap, flFav);
    }

    if (mode === "gros_6") {
      const g6 =
        findPlayerIn(r?.payload?.stats?.players) ||
        findPlayerIn(r?.stats?.players) ||
        findPlayerIn(r?.payload?.summary?.perPlayer) ||
        findPlayerIn(r?.summary?.perPlayer) ||
        findPlayerIn(r?.summary?.rankings) ||
        (modeStatsPlayer && Object.keys(modeStatsPlayer).length ? modeStatsPlayer : null) ||
        (payloadPlayer && Object.keys(payloadPlayer).length ? payloadPlayer : null) ||
        pl || {};
      const dist = g6?.distribution || {};
      const faced = n(g6?.targetsFaced);
      const valid = n(g6?.validations);
      a.visits = Number(a.visits || 0) + faced;
      a.targetsFaced = Number(a.targetsFaced || 0) + faced;
      a.successfulVisits = Number(a.successfulVisits || 0) + valid;
      a.failedVisits = Number(a.failedVisits || 0) + Math.max(0, faced - valid);
      a.livesLost = Number(a.livesLost || 0) + n(g6?.livesLost);
      a.captures = Number(a.captures || 0) + n(g6?.targetsImposed);
      a.extra = Number(a.extra || 0) + n(g6?.selectionAttempts);
      a.autoHit = Number(a.autoHit || 0) + n(g6?.selectionSuccesses);
      darts = pickNum(darts, g6?.dartsThrown, g6?.attackDarts);
      hits = pickNum(hits, n(dist?.GROS) + n(dist?.PETIT) + n(dist?.DOUBLE) + n(dist?.TRIPLE) + n(dist?.BULL) + n(dist?.DBULL) + n(dist?.SPECIAL));
      miss = pickNum(miss, dist?.MISS);
      a.simpleHits = Number(a.simpleHits || 0) + n(dist?.GROS) + n(dist?.PETIT);
      a.doubleHits = Number(a.doubleHits || 0) + n(dist?.DOUBLE);
      a.tripleHits = Number(a.tripleHits || 0) + n(dist?.TRIPLE);
      a.bullHits = Number(a.bullHits || 0) + n(dist?.BULL);
      a.dbullHits = Number(a.dbullHits || 0) + n(dist?.DBULL);
      a.missHits = Number(a.missHits || 0) + n(dist?.MISS);
      a.bestRound = Math.max(Number(a.bestRound || 0), n(g6?.d1), n(g6?.d2), n(g6?.d3));
      mergeFavMap(a.favMap, g6?.validatedTargets || g6?.playedTargets || {});
      a.statsRecordedMatches = Number(a.statsRecordedMatches || 0) + 1;
    }

    if (mode === "loterie") {
      const lo =
        findPlayerIn(r?.payload?.summary?.perPlayer) ||
        findPlayerIn(r?.payload?.summary?.entities) ||
        findPlayerIn(r?.payload?.summary?.standings) ||
        findPlayerIn(r?.payload?.summary?.rankings) ||
        findPlayerIn(r?.payload?.stats?.players) ||
        findPlayerIn(r?.payload?.statsIndex?.players) ||
        (modeStatsPlayer && Object.keys(modeStatsPlayer).length ? modeStatsPlayer : null) ||
        (payloadPlayer && Object.keys(payloadPlayer).length ? payloadPlayer : null) ||
        pl || {};
      const loCompact = readCompactStatsPlayer(r as any, pid);
      const lget = (...keys: string[]) => loCompact?.get?.(...keys) || 0;
      const visits = pickNum(lo?.visits, lo?.turns, lo?.rounds, lget("lo_vis", "vis", "visits"));
      const successfulVisits = pickNum(lo?.successfulVisits, lo?.hitCount, lo?.hits, lget("lo_suc", "successfulvisits", "hit"));
      const emptyVisits = pickNum(lo?.emptyVisits, lo?.misses, lget("lo_emp", "emptyvisits", "mis"), visits > 0 ? Math.max(0, visits - successfulVisits) : 0);
      const cellsRevealed = pickNum(lo?.cellsRevealed, lo?.score, lo?.points, lget("lo_cells", "sc", "pts", "cellsrevealed"));
      const loCounts = readRingCounts({
        s: pickNum(lo?.singles, lget("lo_s", "singles")),
        d: pickNum(lo?.doubles, lget("lo_d", "doubles")),
        t: pickNum(lo?.triples, lget("lo_t", "triples")),
        bull: pickNum(lo?.bulls, lget("lo_b", "bulls")),
        dbull: pickNum(lo?.dbulls, lget("lo_db", "dbulls")),
        miss: pickNum(lo?.dartMisses, lget("lo_mis", "dartmisses", "mis")),
        darts: pickNum(lo?.dartsThrown, lget("lo_dt", "dt")),
      });

      darts = pickNum(darts, lo?.dartsThrown, lo?.darts, lget("lo_dt", "dt"), loCounts.darts);
      // Pour Loterie, hits/miss représentent ici les TOURS avec/sans découverte.
      // Les impacts S/D/T/MISS de fléchettes sont conservés séparément ci-dessous.
      hits = pickNum(successfulVisits, hits);
      miss = pickNum(emptyVisits, miss);
      score = pickNum(cellsRevealed, score, lo?.bestCardProgress);

      const hasLoterieStats = Boolean(
        visits || cellsRevealed || darts || n(lo?.bestCardProgress) || n(lo?.cardsCompleted) ||
        n(lo?.totalVolleyScore) || n(lo?.maxVolley) || lget("lo_vis", "lo_cells", "lo_bcp", "lo_done")
      );
      if (hasLoterieStats) a.statsRecordedMatches = Number(a.statsRecordedMatches || 0) + 1;
      if (loCounts.darts || loCounts.s || loCounts.d || loCounts.t || loCounts.bull || loCounts.dbull || loCounts.miss) {
        a.ringRecordedMatches = Number(a.ringRecordedMatches || 0) + 1;
      }

      a.visits = Number(a.visits || 0) + visits;
      a.successfulVisits = Number(a.successfulVisits || 0) + successfulVisits;
      a.failedVisits = Number(a.failedVisits || 0) + emptyVisits;
      a.captures = Number(a.captures || 0) + cellsRevealed;
      a.extra = Number(a.extra || 0) + pickNum(lo?.multiHits, lget("lo_multi", "multihits"));
      a.cardsPlayed = Number(a.cardsPlayed || 0) + pickNum(lo?.cardsCount, lo?.cardsPlayed, lget("lo_cards", "cardscount", "cardsplayed"), Array.isArray(lo?.cards) ? lo.cards.length : 0);
      a.cardsCompleted = Number(a.cardsCompleted || 0) + pickNum(lo?.cardsCompleted, lget("lo_done", "cardscompleted"));
      a.bestCardProgress = Math.max(Number(a.bestCardProgress || 0), n(lo?.bestCardProgress), lget("lo_bcp", "bestcardprogress"));
      a.cellsPerCard = Math.max(Number(a.cellsPerCard || 0), n(lo?.cellsPerCard), lget("lo_cpc", "cellspercard"));
      a.maxCellsInVisit = Math.max(Number(a.maxCellsInVisit || 0), n(lo?.maxCellsInVisit), lget("lo_maxc", "maxcellsinvisit"));
      a.bestStreak = Math.max(Number(a.bestStreak || 0), n(lo?.bestStreak), lget("lo_str", "beststreak"));
      a.totalVolleyScore = Number(a.totalVolleyScore || 0) + pickNum(lo?.totalVolleyScore, lget("lo_tv", "totalvolleyscore"), n(lo?.averageVolley) * visits);
      a.maxVolley = Math.max(Number(a.maxVolley || 0), n(lo?.maxVolley), lget("lo_maxv", "maxvolley"));
      a.bestRound = Math.max(Number(a.bestRound || 0), n(lo?.maxCellsInVisit), lget("lo_maxc", "maxcellsinvisit"));
      a.best = Math.max(Number(a.best || 0), n(lo?.bestCardProgress), lget("lo_bcp", "bestcardprogress"));

      a.simpleHits = Number(a.simpleHits || 0) + loCounts.s;
      a.doubleHits = Number(a.doubleHits || 0) + loCounts.d;
      a.tripleHits = Number(a.tripleHits || 0) + loCounts.t;
      a.bullHits = Number(a.bullHits || 0) + loCounts.bull;
      a.dbullHits = Number(a.dbullHits || 0) + loCounts.dbull;
      a.missHits = Number(a.missHits || 0) + loCounts.miss;
      if (lo?.segmentCounts && typeof lo.segmentCounts === "object") mergeFavMap(a.favMap, lo.segmentCounts);
      else if (loCompact?.hrow && typeof loCompact.hrow === "object") {
        const compactFav: Record<string, number> = {};
        Object.entries(loCompact.hrow).forEach(([rawKey, rawValue]: any) => {
          const key = String(rawKey || "").replace(/^segmentcounts_?/i, "").trim();
          if (/^\d{1,2}$/.test(key) && n(rawValue) > 0) compactFav[key] = (compactFav[key] || 0) + n(rawValue);
        });
        mergeFavMap(a.favMap, compactFav);
      } else mergeFavMap(a.favMap, loCounts.favMap);
    }

    if (mode === "golf") {
      const golfCounts = readRingCounts(golfPlayerStats, summaryRankingPlayer, modeStatsPlayer?.special, modeStatsPlayer, stats);
      score = pickNum(score, summaryRankingPlayer?.total, golfPlayerStats?.total, modeStatsPlayer?.score);
      darts = pickNum(darts, golfCounts.darts, summaryRankingPlayer?.darts, golfPlayerStats?.darts, modeStatsPlayer?.darts?.thrown);
      a.simpleHits = Number(a.simpleHits || 0) + golfCounts.s;
      a.doubleHits = Number(a.doubleHits || 0) + golfCounts.d;
      a.tripleHits = Number(a.tripleHits || 0) + golfCounts.t;
      a.bullHits = Number(a.bullHits || 0) + golfCounts.bull;
      a.dbullHits = Number(a.dbullHits || 0) + golfCounts.dbull;
      a.missHits = Number(a.missHits || 0) + golfCounts.miss;
      a.bestHole = a.bestHole && score > 0 ? Math.min(Number(a.bestHole), score) : Math.max(Number(a.bestHole || 0), Number(score || 0));
      mergeFavMap(a.favMap, golfCounts.favMap);
    }

    if (mode === "clock") {
      const session = r?.payload?.session ?? r?.summary?.session ?? r?.payload?.summary?.session ?? {};
      const special = pl?.special ?? modeStatsPlayer?.special ?? {};
      const clockTargets = pickNum(
        pl?.targetsCompleted,
        pl?.targetsHit,
        special?.targetsCompleted,
        session?.targetsCompleted,
        session?.targetsHit,
        score
      );
      const clockDarts = pickNum(
        pl?.dartsThrown,
        pl?.attempts,
        pl?.darts?.thrown,
        session?.dartsThrown,
        darts
      );
      const clockHits = pickNum(
        pl?.validHits,
        pl?.hits,
        pl?.darts?.hits,
        session?.validHits,
        session?.hits,
        hits
      );
      const clockElapsedMs = pickNum(
        pl?.elapsedMs,
        special?.elapsedMs,
        session?.elapsedMs,
        Number(pl?.totalTimeSec ?? session?.totalTimeSec ?? 0) * 1000
      );
      const clockCompleted = Boolean(pl?.completed ?? pl?.win ?? session?.completed ?? clockTargets >= 21);
      const clockStreak = pickNum(pl?.bestStreak, special?.bestStreak, session?.bestStreak);

      score = clockTargets;
      darts = clockDarts;
      hits = clockHits;
      miss = Math.max(0, clockDarts - clockHits);
      a.captures = Number(a.captures || 0) + clockTargets;
      a.clockCompleted = Number(a.clockCompleted || 0) + (clockCompleted ? 1 : 0);
      a.clockTotalTimeMs = Number(a.clockTotalTimeMs || 0) + clockElapsedMs;
      a.clockBestStreak = Math.max(Number(a.clockBestStreak || 0), clockStreak);
      if (clockCompleted && clockElapsedMs > 0) {
        a.clockBestTimeMs = Number(a.clockBestTimeMs || 0) > 0
          ? Math.min(Number(a.clockBestTimeMs || 0), clockElapsedMs)
          : clockElapsedMs;
      }
      if (clockCompleted && clockDarts > 0) {
        a.clockBestDarts = Number(a.clockBestDarts || 0) > 0
          ? Math.min(Number(a.clockBestDarts || 0), clockDarts)
          : clockDarts;
      }
    }

    const best = n(stats?.bestVisit) || n(stats?.bestAction) || n(stats?.bestScore) || n(stats?.best) || n(modeStatsPlayer?.best) || (mode === "cricket" ? Math.max(score, marksTotal) : score);
    a.matches += 1;
    if (isWinningPlayer(r, pl)) a.wins += 1;
    a.darts += darts;
    a.hits += hits;
    a.miss += miss;
    a.points += score;
    if (mode === "golf") {
      // Au Golf, le meilleur score est le total le plus BAS exploitable, pas le plus haut.
      if (score > 0) a.best = a.best > 0 ? Math.min(a.best, score) : score;
    } else {
      a.best = Math.max(a.best, best);
    }
    if (mode === "cricket") {
      a.extra += marksTotal;
      // Si les anciennes parties Cricket n'ont pas de hitCount précis, les marks donnent
      // quand même une métrique utile et évitent les cartes vides à 0.
      if (!hits && marksTotal > 0) a.hits += marksTotal;
    }
    if (mode === "shanghai") {
      const shanghaiDone = Boolean(stats?.shanghai || stats?.isShanghai || pl?.shanghai || pl?.isShanghai || modeStatsPlayer?.shanghai || modeStatsPlayer?.isShanghai);
      if (shanghaiDone) a.shanghais = Number(a.shanghais || 0) + 1;
    }
    if (mode === "golf") {
      const legacyGame: unknown = r?.game;
      a.holes = Number(a.holes || 0) + (n(r?.payload?.stats?.global?.holes) || n(r?.payload?.global?.holes) || n(r?.summary?.holes) || n(typeof legacyGame === 'object' && legacyGame !== null && 'holes' in legacyGame ? legacyGame.holes : undefined));
      // Compat ancien stockage : hit1/hit2/hit3 restent lus, mais ne sont plus affichés comme P1/P2/P3.
      a.p1 = Number(a.p1 || 0) + (n(stats?.p1) || n(summaryRankingPlayer?.p1) || n(modeStatsPlayer?.special?.p1) || n(golfPlayerStats?.hit1));
      a.p2 = Number(a.p2 || 0) + (n(stats?.p2) || n(summaryRankingPlayer?.p2) || n(modeStatsPlayer?.special?.p2) || n(golfPlayerStats?.hit2));
      a.p3 = Number(a.p3 || 0) + (n(stats?.p3) || n(summaryRankingPlayer?.p3) || n(modeStatsPlayer?.special?.p3) || n(golfPlayerStats?.hit3));
    }
    a.kills += n(stats?.kills) || n(stats?.kill) || n(stats?.eliminations);
    a.damage += n(stats?.damage) || n(stats?.damageDone) || n(stats?.totalDamage) || n(stats?.hitsDamage);
    a.autoHit += n(stats?.autoHit) || n(stats?.autoHits) || n(stats?.selfHits);
    a.resurrection += n(stats?.resurrection) || n(stats?.resurrections) || n(stats?.revives);
    a.shield += n(stats?.shield) || n(stats?.shields) || n(stats?.shieldHits) || n(stats?.bouclier);
    a.captures += n(stats?.captures) || n(stats?.territories) || n(stats?.owned) || n(stats?.steals);
    if (mode !== "cricket") {
      a.extra += n(stats?.marksTotal) || n(stats?.marks) || n(stats?.advances) || n(stats?.lostLives) || n(stats?.damageTaken);
    }
    if (mode === "castle") {
      const useful = n(stats?.usefulHits);
      const builds = n(stats?.builds);
      const damageDone = n(stats?.damage);
      a.castleUsefulHits = Number(a.castleUsefulHits || 0) + useful;
      a.castleBuilds = Number(a.castleBuilds || 0) + builds;
      a.castleDamage = Number(a.castleDamage || 0) + damageDone;
      if (!hits && useful > 0) a.hits += useful;
      a.best = Math.max(Number(a.best || 0), n(stats?.bestImpactVisit), n(stats?.bestBuildVisit), n(stats?.bestDamageVisit));
    }
    if (mode === "gotcha") {
      const gotchas = n(stats?.gotchas);
      const victims = n(stats?.victims);
      const busts = n(stats?.busts);
      a.gotchas = Number(a.gotchas || 0) + gotchas;
      a.gotchaVictims = Number(a.gotchaVictims || 0) + victims;
      a.gotchaBusts = Number(a.gotchaBusts || 0) + busts;
      a.points += n(stats?.points);
      if (!hits && darts > 0) a.hits += Math.max(0, darts - n(stats?.misses));
      a.best = Math.max(Number(a.best || 0), n(stats?.bestVisit), n(stats?.bestGotchaVisit), n(stats?.highestScore));
    }
    if (mode === "hare_hounds") {
      const valid = n(stats?.validHits);
      const steps = n(stats?.steps);
      const catches = n(stats?.catches);
      const escapes = n(stats?.escapes);
      a.hareSteps = Number(a.hareSteps || 0) + steps;
      a.hareCatches = Number(a.hareCatches || 0) + catches;
      a.hareEscapes = Number(a.hareEscapes || 0) + escapes;
      if (!hits && valid > 0) a.hits += valid;
      a.best = Math.max(Number(a.best || 0), n(stats?.bestVisitSteps), n(stats?.bestHitStreak));
    }
    if (mode === "pendu") {
      const set = n(stats?.challengesSet);
      const passed = n(stats?.challengesPassed);
      const failed = n(stats?.challengesFailed);
      const errors = n(stats?.errorsTaken) || n(stats?.errors);
      const eliminations = n(stats?.eliminations);
      a.challengesSet = Number(a.challengesSet || 0) + set;
      a.challengesPassed = Number(a.challengesPassed || 0) + passed;
      a.challengesFailed = Number(a.challengesFailed || 0) + failed;
      a.errorsTaken = Number(a.errorsTaken || 0) + errors;
      a.eliminations = Number(a.eliminations || 0) + eliminations;
      a.hits += passed;
      a.miss += failed;
    }
    if (mode === "menteur") {
      const raises = n(stats?.raises);
      const calls = n(stats?.liarCalls) || n(stats?.calls);
      const proven = n(stats?.contractsProven) || n(stats?.proofs);
      const caught = n(stats?.liesCaught);
      const lost = n(stats?.livesLost) || n(stats?.lostLives);
      a.raises = Number(a.raises || 0) + raises;
      a.liarCalls = Number(a.liarCalls || 0) + calls;
      a.contractsProven = Number(a.contractsProven || 0) + proven;
      a.liesCaught = Number(a.liesCaught || 0) + caught;
      a.livesLost = Number(a.livesLost || 0) + lost;
      a.hits += proven;
      a.captures += calls;
      a.extra += caught;
    }
    if (mode === "crados") {
      const layers = n(stats?.layersPlaced);
      const claimed = n(stats?.sectorsClaimed) || n(stats?.sectors);
      const stolen = n(stats?.sectorsStolen) || n(stats?.steals);
      const dirt = n(stats?.dirtTaken) || n(stats?.dirt);
      const washed = n(stats?.dirtWashed) || n(stats?.cleaned);
      a.layersPlaced = Number(a.layersPlaced || 0) + layers;
      a.sectorsClaimed = Number(a.sectorsClaimed || 0) + claimed;
      a.sectorsStolen = Number(a.sectorsStolen || 0) + stolen;
      a.dirtTaken = Number(a.dirtTaken || 0) + dirt;
      a.dirtWashed = Number(a.dirtWashed || 0) + washed;
      a.captures += claimed;
      a.extra += dirt;
    }
    if (mode === "fifty_one_by_five") {
      const src = modeStatsPlayer && Object.keys(modeStatsPlayer).length ? modeStatsPlayer : stats;
      const valid = n(src?.validVisits);
      const invalid = n(src?.invalidVisits);
      const rawPts = n(src?.rawPoints);
      const quotient = n(src?.quotientPoints);
      a.validVisits51 = Number(a.validVisits51 || 0) + valid;
      a.invalidVisits51 = Number(a.invalidVisits51 || 0) + invalid;
      a.busts51 = Number(a.busts51 || 0) + n(src?.busts);
      a.rawPoints51 = Number(a.rawPoints51 || 0) + rawPts;
      a.quotientPoints51 = Number(a.quotientPoints51 || 0) + quotient;
      a.highestRaw51 = Math.max(Number(a.highestRaw51 || 0), n(src?.highestRaw));
      a.visits = Number(a.visits || 0) + n(src?.visits);
      a.hits += valid;
      a.miss += invalid;
      a.points += quotient;
      a.best = Math.max(Number(a.best || 0), n(src?.highestRaw));
    }
    if (mode === "looper") {
      const src = modeStatsPlayer && Object.keys(modeStatsPlayer).length ? modeStatsPlayer : stats;
      a.visits = Number(a.visits || 0) + n(src?.visits);
      a.lifeLossesLooper = Number(a.lifeLossesLooper || 0) + n(src?.lifeLosses);
      a.shieldsUsedLooper = Number(a.shieldsUsedLooper || 0) + n(src?.shieldsUsed);
      a.shieldsEarnedLooper = Number(a.shieldsEarnedLooper || 0) + n(src?.shieldsEarned);
      a.targetsSetLooper = Number(a.targetsSetLooper || 0) + n(src?.targetsSet);
      a.loopsSurvivedLooper = Number(a.loopsSurvivedLooper || 0) + n(src?.loopsSurvived);
    }
    if (mode === "call_three") {
      const src = modeStatsPlayer && Object.keys(modeStatsPlayer).length ? modeStatsPlayer : stats;
      a.visits = Number(a.visits || 0) + n(src?.visits);
      a.perfectRoundsCallThree = Number(a.perfectRoundsCallThree || 0) + n(src?.perfectRounds);
      a.callsMadeCallThree = Number(a.callsMadeCallThree || 0) + n(src?.callsMade);
    }
    if (mode === "steeplechase") {
      const src = modeStatsPlayer && Object.keys(modeStatsPlayer).length ? modeStatsPlayer : stats;
      a.visits = Number(a.visits || 0) + n(src?.visits);
      a.fencesClearedSteeple = Number(a.fencesClearedSteeple || 0) + n(src?.fencesCleared);
      a.bullFinishesSteeple = Number(a.bullFinishesSteeple || 0) + n(src?.bullFinishes);
      a.stepsSteeple = Number(a.stepsSteeple || 0) + n(src?.steps);
    }
    const favMap = stats?.favNumberHits || stats?.numberHits || stats?.hitsByNumber || stats?.byNumber || null;
    if (favMap && typeof favMap === "object") {
      Object.entries(favMap).forEach(([k, v]) => {
        const key = String(k);
        const val = n(v);
        if (val > 0) a.favMap[key] = (a.favMap[key] || 0) + val;
      });
    }
    const avg = n(pl?.averages?.avg3d) || n(stats?.avg3) || n(stats?.avg3d) || (darts > 0 ? (score / darts) * 3 : 0);
    if (avg > 0) a.samples.push(avg);
  }
  return order.map((key) => byMode[key]).filter(Boolean).map((a: any) => {
    let favNumber: string | null = null;
    let favHits = 0;
    Object.entries(a.favMap || {}).forEach(([k, v]) => {
      const val = n(v);
      if (val > favHits) { favNumber = k; favHits = val; }
    });
    if (a.key === "x01") {
      // X01 est la source la plus riche : on réutilise le replay de X01Multi
      // pour éviter les tuiles à 0 alors que les valeurs existent dans l'historique.
      try {
        const agg: any = computeX01MultiAgg(rows as any[], pid, selectedPlayer?.name);
        if (Number(agg?.sessions || 0) > 0) {
          a.matches = Number(agg.sessions || a.matches || 0);
          a.darts = Number(agg.darts || a.darts || 0);
          a.best = Math.max(Number(a.best || 0), Number(agg.bestVisit || 0));
          a.legsWin = Number(agg.legsWin || 0);
          a.setsWin = Number(agg.setsWin || 0);
          a.bestCheckout = Number(agg.bestCheckout || 0);
          a.best9Score = Number(agg.best9Score || 0);
          a.bull = Number(agg.hitsBull || 0);
          a.dbull = Number(agg.hitsDBull || 0);
          const hitKinds = Number(agg.hitsSingle || 0) + Number(agg.hitsDouble || 0) + Number(agg.hitsTriple || 0) + Number(agg.hitsBull || 0) + Number(agg.hitsDBull || 0) + Number(agg.miss || 0);
          a.pctSimple = hitKinds ? Math.round((Number(agg.hitsSingle || 0) / hitKinds) * 1000) / 10 : 0;
          a.pctDouble = hitKinds ? Math.round((Number(agg.hitsDouble || 0) / hitKinds) * 1000) / 10 : 0;
          a.pctTriple = hitKinds ? Math.round((Number(agg.hitsTriple || 0) / hitKinds) * 1000) / 10 : 0;
          let favN = 0;
          let favC = 0;
          (agg.byNumber || []).forEach((c: any, idx: number) => {
            const val = Number(c || 0);
            if (idx > 0 && val > favC) { favN = idx; favC = val; }
          });
          if (favN > 0) { favNumber = String(favN); favHits = favC; }
          // Même règle que X01 Multi / Résumés essentiels : moyenne par session.
          // Le ratio scoreTotal/darts est volontairement en fallback seulement.
          if (Number(agg.sumAvg3D || 0) > 0) {
            a.samples = [{ avg3D: Number(agg.sumAvg3D || 0) / Math.max(1, Number(agg.sessions || 1)) }];
          } else if (Number(agg?.darts || 0) > 0 && Number(agg?.scoreTotal || 0) > 0) {
            a.samples = [{ avg3D: (Number(agg.scoreTotal) / Number(agg.darts)) * 3 }];
          }
        }
      } catch {
        // garde le fallback historique
      }
    }

    if (a.key === "killer") {
      try {
        const kAgg: any = computeKillerAggForPlayer(rows as any[], pid, storeProfiles as any, {});
        if (Number(kAgg?.matches || 0) > 0) {
          a.matches = Math.max(Number(a.matches || 0), Number(kAgg.matches || 0));
          a.wins = Math.max(Number(a.wins || 0), Number(kAgg.wins || 0));
          a.kills = Math.max(Number(a.kills || 0), Number(kAgg.kills || 0));
          a.hits = Math.max(Number(a.hits || 0), Number(kAgg.totalHits || 0));
          // Damage Killer = vies réellement retirées aux adversaires.
          // On ne remplace plus par totalHits : ça gonflait la valeur sur certains historiques.
          a.damage = Number(kAgg.damage || 0);
          a.autoHit = Math.max(Number(a.autoHit || 0), Number(kAgg.autoHits || 0));
          a.resurrection = Math.max(Number(a.resurrection || 0), Number(kAgg.resurrections || 0));
          a.shield = Math.max(Number(a.shield || 0), Number(kAgg.shield || 0));
          // autoKills existe dans l’agrégateur, mais le Dashboard compact affiche seulement Auto-hit.
          if (!favNumber && Number(kAgg.favNumber || 0) > 0) {
            favNumber = String(kAgg.favNumber);
            favHits = Number(kAgg.favNumberHits || 0);
          }
        }
      } catch {
        // garde le fallback déjà extrait
      }
    }

    if (a.key === "cricket" && cricketStats) {
      // Source de secours officielle Cricket : certaines anciennes cartes History
      // contiennent bien le match/winner, mais pas les flèches/marks dans payload.players.
      // Dans ce cas, on reprend l'agrégat Cricket profil déjà reconstruit par le module dédié.
      const cs: any = cricketStats as any;
      const csMatches = Number(cs.matchesTotal ?? cs.matches ?? 0) || 0;
      if (csMatches > 0) {
        a.matches = Math.max(Number(a.matches || 0), csMatches);
        a.wins = Math.max(Number(a.wins || 0), Number(cs.winsTotal ?? cs.wins ?? 0) || 0);
        a.extra = Math.max(Number(a.extra || 0), Number(cs.totalMarks ?? cs.marks ?? 0) || 0);
        a.points = Math.max(Number(a.points || 0), Number(cs.totalPointsFor ?? cs.totalPoints ?? 0) || 0);
        a.darts = Math.max(Number(a.darts || 0), Number(cs.totalDarts ?? cs.darts ?? 0) || 0);
        const csHitRate = Number(cs.globalHitRate ?? 0) || 0;
        if (!a.hits && csHitRate > 0 && Number(cs.totalDarts || 0) > 0) {
          a.hits = Math.round(csHitRate * Number(cs.totalDarts || 0));
          a.miss = Math.max(0, Number(cs.totalDarts || 0) - Number(a.hits || 0));
        }
        a.best = Math.max(Number(a.best || 0), Number(cs.bestPointsInMatch ?? cs.bestPoints ?? 0) || 0);
        a.bestRound = Math.max(Number(a.bestRound || 0), Number(cs.bestVisitMarks ?? cs.bestMarks ?? 0) || 0);
      }
    }

    // Sécurité : un taux de win ne peut jamais dépasser 100%, même si un
    // ancien résumé duplique winnerId/winnerIds.
    a.wins = Math.max(0, Math.min(Number(a.wins || 0), Number(a.matches || 0)));
    const winRate = a.matches ? Math.round((a.wins / a.matches) * 1000) / 10 : 0;
    const accuracy = (a.hits + a.miss) ? Math.round((a.hits / (a.hits + a.miss)) * 1000) / 10 : 0;
    const avg3 = a.samples.length ? Math.round((a.samples.reduce((x: number, y: any) => x + Number(y?.avg3D ?? y ?? 0), 0) / a.samples.length) * 10) / 10 : 0;
    const ringTotal = Number(a.simpleHits || 0) + Number(a.doubleHits || 0) + Number(a.tripleHits || 0) + Number(a.bullHits || 0) + Number(a.dbullHits || 0) + Number(a.missHits || 0);
    const ringLabel = (count: number, total = ringTotal) => {
      const safeCount = Math.max(0, Math.round(Number(count || 0)));
      const safeTotal = Math.max(0, Math.round(Number(total || 0)));
      return safeTotal > 0 ? `${fmtStatValue((safeCount / safeTotal) * 100, "%")} (${fmtStatValue(safeCount)})` : "—";
    };
    const scorePerHole = Number(a.holes || 0) > 0 ? Number(a.points || 0) / Number(a.holes || 1) : 0;
    const ticker: ModeTickerStat[] = a.key === "killer"
      ? [
          { label: "Matchs", value: fmtStatValue(a.matches), tone: "gold" },
          { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
          { label: "Kills", value: fmtStatValue(a.kills), tone: "red" },
          { label: "Damage", value: fmtStatValue(a.damage), tone: "red" },
          { label: "Auto-hit", value: fmtStatValue(a.autoHit), tone: "gold" },
          { label: "Résurrection", value: fmtStatValue(a.resurrection), tone: "blue" },
          { label: "Bouclier", value: fmtStatValue(a.shield), tone: "blue" },
          { label: "Numéro favori", value: favNumber ? `${favNumber} (${favHits})` : "—", tone: "gold" },
        ]
      : a.key === "x01"
      ? [
          // Ordre volontairement regroupé : volume/résultat → performance → checkout → précision → cible favorite.
          { label: "Sessions", value: fmtStatValue(a.matches), tone: "gold" },
          { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
          { label: "Legs win", value: fmtStatValue(a.legsWin || 0), tone: "gold" },
          { label: "Sets win", value: fmtStatValue(a.setsWin || 0), tone: "gold" },
          { label: "Avg3", value: fmtStatValue(avg3), tone: "green" },
          { label: "Best volée", value: fmtStatValue(a.best), tone: "gold" },
          { label: "Best CO", value: fmtStatValue(a.bestCheckout || 0), tone: "red" },
          { label: "Best9", value: fmtStatValue(a.best9Score || 0), tone: "blue" },
          { label: "% Simple", value: fmtStatValue(a.pctSimple || 0, "%"), tone: "green" },
          { label: "% Double", value: fmtStatValue(a.pctDouble || 0, "%"), tone: "green" },
          { label: "% Triple", value: fmtStatValue(a.pctTriple || 0, "%"), tone: "green" },
          { label: "Bull + DBull", value: fmtStatValue((a.bull || 0) + (a.dbull || 0)), tone: "blue" },
          { label: "Numéro favori", value: favNumber ? `${favNumber} (${favHits})` : "—", tone: "gold" },
        ]
      : a.key === "cricket"
      ? (() => {
          const totalMarks = Number(a.extra || a.hits || 0);
          const mprValue = cricketStats && Number((cricketStats as any).globalMpr || 0) > 0
            ? Number((cricketStats as any).globalMpr || 0)
            : (a.darts ? totalMarks / Math.max(1, Math.ceil(a.darts / 3)) : 0);
          const hitRateValue = cricketStats && Number((cricketStats as any).globalHitRate || 0) > 0
            ? fmtStatValue(Number((cricketStats as any).globalHitRate || 0) * 100, "%")
            : ((a.darts || a.hits) ? fmtStatValue(accuracy, "%") : "—");
          const ringSaved = Number(a.simpleHits || 0) + Number(a.doubleHits || 0) + Number(a.tripleHits || 0) + Number(a.bullHits || 0) + Number(a.dbullHits || 0) + Number(a.missHits || 0);
          return [
            { label: "Matchs", value: fmtStatValue(a.matches), tone: "gold" },
            { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
            { label: "Points", value: fmtStatValue(a.points), tone: "gold" },
            { label: "Points/match", value: fmtStatValue(a.matches ? a.points / a.matches : 0), tone: "gold" },
            { label: "Total marks", value: fmtStatValue(totalMarks), tone: "gold" },
            { label: "Marks/volée", value: fmtStatValue(mprValue), tone: "green" },
            { label: "Hit rate", value: hitRateValue, tone: "green" },
            { label: "S / D / T", value: ringSaved ? `${fmtStatValue(a.simpleHits || 0)} / ${fmtStatValue(a.doubleHits || 0)} / ${fmtStatValue(a.tripleHits || 0)}` : "non enregistré", tone: "blue" },
            { label: "Bull utile", value: fmtStatValue((a.bullHits || 0) + (a.dbullHits || 0)), tone: "blue" },
            { label: "Segments fermés", value: fmtStatValue(a.captures || 0), tone: "green" },
            { label: "Damage", value: fmtStatValue(a.damage || 0), tone: "red" },
            { label: "Best visit", value: fmtStatValue(a.bestRound || a.best), tone: "blue" },
            { label: "Numéro favori", value: favNumber ? `${favNumber} (${favHits})` : "—", tone: "gold" },
          ];
        })()
      : a.key === "shanghai"
      ? [
          { label: "Matchs", value: fmtStatValue(a.matches), tone: "gold" },
          { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
          { label: "Points", value: fmtStatValue(a.points), tone: "gold" },
          { label: "Pts/match", value: fmtStatValue(a.matches ? a.points / a.matches : 0), tone: "gold" },
          { label: "Best", value: fmtStatValue(a.best), tone: "blue" },
          { label: "Darts", value: fmtStatValue(a.darts), tone: "gold" },
          { label: "Hit rate", value: (a.darts || a.hits) ? fmtStatValue(accuracy, "%") : "—", tone: "green" },
          { label: "S / D / T", value: `${fmtStatValue(a.simpleHits || 0)} / ${fmtStatValue(a.doubleHits || 0)} / ${fmtStatValue(a.tripleHits || 0)}`, tone: "blue" },
          { label: "Shanghai", value: fmtStatValue(a.shanghais || 0), tone: "red" },
          { label: "Best volée", value: fmtStatValue(a.bestRound || a.best), tone: "blue" },
          { label: "Numéro favori", value: favNumber ? `${favNumber} (${favHits})` : "—", tone: "gold" },
        ]
      : a.key === "gros_6"
      ? (() => {
          const targets = Number(a.targetsFaced || 0);
          const success = Number(a.successfulVisits || 0);
          const attempts = Number(a.extra || 0);
          const selected = Number(a.autoHit || 0);
          return [
            { label: "Matchs", value: fmtStatValue(a.matches), tone: "gold" },
            { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
            { label: "Validation", value: targets ? fmtStatValue((success / targets) * 100, "%") : "—", tone: "green" },
            { label: "Cibles", value: fmtStatValue(targets), tone: "gold" },
            { label: "Vies perdues", value: fmtStatValue(a.livesLost || 0), tone: "red" },
            { label: "Cibles imposées", value: fmtStatValue(a.captures || 0), tone: "blue" },
            { label: "Sélection", value: attempts ? fmtStatValue((selected / attempts) * 100, "%") : "—", tone: "green" },
            { label: "GROS / PETIT", value: `${fmtStatValue(a.simpleHits || 0)} touches`, tone: "gold" },
            { label: "D / T", value: `${fmtStatValue(a.doubleHits || 0)} / ${fmtStatValue(a.tripleHits || 0)}`, tone: "blue" },
            { label: "Bull + DBull", value: fmtStatValue(Number(a.bullHits || 0) + Number(a.dbullHits || 0)), tone: "blue" },
          ];
        })()
      : a.key === "five_lives"
      ? (() => {
          const visits = Number(a.visits || 0);
          const targets = Number(a.targetsFaced || 0);
          const success = Number(a.successfulVisits || 0);
          const failed = Number(a.failedVisits || 0);
          const statsRecorded = Number(a.statsRecordedMatches || 0) > 0;
          const ringsRecorded = Number(a.ringRecordedMatches || 0) > 0;
          const ringSaved = Number(a.simpleHits || 0) + Number(a.doubleHits || 0) + Number(a.tripleHits || 0) + Number(a.bullHits || 0) + Number(a.dbullHits || 0) + Number(a.missHits || 0);
          const unavailable = "non enregistré";
          return [
            { label: "Matchs", value: fmtStatValue(a.matches), tone: "gold" },
            { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
            { label: "Points", value: statsRecorded ? fmtStatValue(a.points) : unavailable, tone: "gold" },
            { label: "Moy./volée", value: statsRecorded && visits ? fmtStatValue(a.points / visits) : unavailable, tone: "green" },
            { label: "Best volée", value: statsRecorded ? fmtStatValue(a.bestRound || a.best) : unavailable, tone: "blue" },
            { label: "Volées", value: statsRecorded ? fmtStatValue(visits) : unavailable, tone: "gold" },
            { label: "Réussite", value: statsRecorded && targets ? fmtStatValue((success / targets) * 100, "%") : unavailable, tone: "green" },
            { label: "Échecs", value: statsRecorded ? fmtStatValue(failed) : unavailable, tone: "red" },
            { label: "Vies perdues", value: statsRecorded ? fmtStatValue(a.livesLost || 0) : unavailable, tone: "red" },
            { label: "Hit rate", value: ringsRecorded && ringSaved ? fmtStatValue(((Number(a.simpleHits || 0) + Number(a.doubleHits || 0) + Number(a.tripleHits || 0) + Number(a.bullHits || 0) + Number(a.dbullHits || 0)) / Math.max(1, ringSaved)) * 100, "%") : unavailable, tone: "green" },
            { label: "S / D / T", value: ringsRecorded ? `${fmtStatValue(a.simpleHits || 0)} / ${fmtStatValue(a.doubleHits || 0)} / ${fmtStatValue(a.tripleHits || 0)}` : unavailable, tone: "blue" },
            { label: "Bull + DBull", value: ringsRecorded ? fmtStatValue(Number(a.bullHits || 0) + Number(a.dbullHits || 0)) : unavailable, tone: "blue" },
            { label: "Best marge", value: statsRecorded ? `+${fmtStatValue(a.bestMargin || 0)}` : unavailable, tone: "blue" },
            { label: "Numéro favori", value: ringsRecorded && favNumber ? `${favNumber} (${favHits})` : unavailable, tone: "gold" },
          ];
        })()
      : a.key === "loterie"
      ? (() => {
          const visits = Number(a.visits || 0);
          const success = Number(a.successfulVisits || 0);
          const failed = Number(a.failedVisits || 0);
          const ringSaved = Number(a.simpleHits || 0) + Number(a.doubleHits || 0) + Number(a.tripleHits || 0) + Number(a.bullHits || 0) + Number(a.dbullHits || 0) + Number(a.missHits || 0);
          const cardsPlayed = Number(a.cardsPlayed || 0);
          const bestProgress = Number(a.bestCardProgress || 0);
          const cellsPerCard = Number(a.cellsPerCard || 0);
          return [
            { label: "Matchs", value: fmtStatValue(a.matches), tone: "gold" },
            { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
            { label: "Cases révélées", value: fmtStatValue(a.points), tone: "gold" },
            { label: "Découverte", value: visits ? fmtStatValue((success / visits) * 100, "%") : "—", tone: "green" },
            { label: "Cases/tour", value: visits ? fmtStatValue(a.points / visits) : "—", tone: "green" },
            { label: "Tours à vide", value: fmtStatValue(failed), tone: "red" },
            { label: "Multi-hits", value: fmtStatValue(a.extra || 0), tone: "gold" },
            { label: "Record cases/tour", value: fmtStatValue(a.maxCellsInVisit || a.bestRound || 0), tone: "blue" },
            { label: "Best série", value: fmtStatValue(a.bestStreak || 0), tone: "blue" },
            { label: "Darts", value: fmtStatValue(a.darts), tone: "gold" },
            { label: "Volée moy.", value: visits ? fmtStatValue(Number(a.totalVolleyScore || 0) / visits) : "—", tone: "green" },
            { label: "Best volée", value: fmtStatValue(a.maxVolley || 0), tone: "blue" },
            { label: "Cartons finis", value: cardsPlayed ? `${fmtStatValue(a.cardsCompleted || 0)}/${fmtStatValue(cardsPlayed)}` : fmtStatValue(a.cardsCompleted || 0), tone: "green" },
            { label: "Best carton", value: cellsPerCard ? `${fmtStatValue(bestProgress)}/${fmtStatValue(cellsPerCard)}` : fmtStatValue(bestProgress), tone: "blue" },
            { label: "S / D / T", value: ringSaved ? `${fmtStatValue(a.simpleHits || 0)} / ${fmtStatValue(a.doubleHits || 0)} / ${fmtStatValue(a.tripleHits || 0)}` : "—", tone: "blue" },
            { label: "Bull + DBull", value: ringSaved ? fmtStatValue(Number(a.bullHits || 0) + Number(a.dbullHits || 0)) : "—", tone: "blue" },
            { label: "Numéro favori", value: favNumber ? `${favNumber} (${favHits})` : "—", tone: "gold" },
          ];
        })()
      : a.key === "fifty_one_by_five"
      ? [
          { label: "Matchs", value: fmtStatValue(a.matches), tone: "gold" },
          { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
          { label: "Points ÷5", value: fmtStatValue(a.quotientPoints51 || a.points || 0), tone: "gold" },
          { label: "Volées valides", value: fmtStatValue(a.validVisits51 || 0), tone: "green" },
          { label: "Volées nulles", value: fmtStatValue(a.invalidVisits51 || 0), tone: "red" },
          { label: "Busts", value: fmtStatValue(a.busts51 || 0), tone: "red" },
          { label: "Total brut", value: fmtStatValue(a.rawPoints51 || 0), tone: "blue" },
          { label: "Meilleure volée", value: fmtStatValue(a.highestRaw51 || a.best || 0), tone: "blue" },
        ]
      : a.key === "looper"
      ? [
          { label: "Matchs", value: fmtStatValue(a.matches), tone: "gold" },
          { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
          { label: "Boucles sauvées", value: fmtStatValue(a.loopsSurvivedLooper || 0), tone: "green" },
          { label: "Cibles posées", value: fmtStatValue(a.targetsSetLooper || 0), tone: "blue" },
          { label: "Vies perdues", value: fmtStatValue(a.lifeLossesLooper || 0), tone: "red" },
          { label: "Boucliers gagnés", value: fmtStatValue(a.shieldsEarnedLooper || 0), tone: "green" },
          { label: "Boucliers utilisés", value: fmtStatValue(a.shieldsUsedLooper || 0), tone: "gold" },
          { label: "Précision", value: (a.hits + a.miss) ? fmtStatValue(accuracy, "%") : "—", tone: "green" },
        ]
      : a.key === "call_three"
      ? [
          { label: "Matchs", value: fmtStatValue(a.matches), tone: "gold" },
          { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
          { label: "Points", value: fmtStatValue(a.points || 0), tone: "gold" },
          { label: "Hits", value: fmtStatValue(a.hits || 0), tone: "green" },
          { label: "Full calls", value: fmtStatValue(a.perfectRoundsCallThree || 0), tone: "blue" },
          { label: "Appels donnés", value: fmtStatValue(a.callsMadeCallThree || 0), tone: "gold" },
          { label: "Précision", value: (a.hits + a.miss) ? fmtStatValue(accuracy, "%") : "—", tone: "green" },
          { label: "Fléchettes", value: fmtStatValue(a.darts || 0), tone: "blue" },
        ]
      : a.key === "steeplechase"
      ? [
          { label: "Matchs", value: fmtStatValue(a.matches), tone: "gold" },
          { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
          { label: "Étapes franchies", value: fmtStatValue(a.stepsSteeple || 0), tone: "green" },
          { label: "Haies franchies", value: fmtStatValue(a.fencesClearedSteeple || 0), tone: "gold" },
          { label: "Arrivées Bull", value: fmtStatValue(a.bullFinishesSteeple || 0), tone: "blue" },
          { label: "Touches", value: fmtStatValue(a.hits || 0), tone: "green" },
          { label: "Précision", value: (a.hits + a.miss) ? fmtStatValue(accuracy, "%") : "—", tone: "green" },
          { label: "Fléchettes", value: fmtStatValue(a.darts || 0), tone: "blue" },
        ]
      : a.key === "castle"
      ? [
          { label: "Matchs", value: fmtStatValue(a.matches), tone: "gold" },
          { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
          { label: "Constructions", value: fmtStatValue(a.castleBuilds || 0), tone: "gold" },
          { label: "Dégâts", value: fmtStatValue(a.castleDamage || 0), tone: "red" },
          { label: "Touches utiles", value: fmtStatValue(a.castleUsefulHits || 0), tone: "green" },
          { label: "Best impact", value: fmtStatValue(a.best || 0), tone: "blue" },
        ]
      : a.key === "gotcha"
      ? [
          { label: "Matchs", value: fmtStatValue(a.matches), tone: "gold" },
          { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
          { label: "GOTCHA", value: fmtStatValue(a.gotchas || 0), tone: "red" },
          { label: "Victimes", value: fmtStatValue(a.gotchaVictims || 0), tone: "red" },
          { label: "BUST", value: fmtStatValue(a.gotchaBusts || 0), tone: "gold" },
          { label: "Best", value: fmtStatValue(a.best || 0), tone: "blue" },
        ]
      : a.key === "hare_hounds"
      ? [
          { label: "Matchs", value: fmtStatValue(a.matches), tone: "gold" },
          { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
          { label: "Étapes", value: fmtStatValue(a.hareSteps || 0), tone: "blue" },
          { label: "Captures", value: fmtStatValue(a.hareCatches || 0), tone: "red" },
          { label: "Évasions", value: fmtStatValue(a.hareEscapes || 0), tone: "green" },
          { label: "Best", value: fmtStatValue(a.best || 0), tone: "blue" },
        ]
      : a.key === "pendu"
      ? [
          { label: "Matchs", value: fmtStatValue(a.matches), tone: "gold" },
          { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
          { label: "Défis réussis", value: fmtStatValue(a.challengesPassed || 0), tone: "green" },
          { label: "Erreurs", value: fmtStatValue(a.errorsTaken || 0), tone: "red" },
          { label: "Éliminations", value: fmtStatValue(a.eliminations || 0), tone: "red" },
          { label: "Best volée", value: fmtStatValue(a.best), tone: "blue" },
        ]
      : a.key === "menteur"
      ? [
          { label: "Matchs", value: fmtStatValue(a.matches), tone: "gold" },
          { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
          { label: "Enchères", value: fmtStatValue(a.raises || 0), tone: "gold" },
          { label: "MENTEUR !", value: fmtStatValue(a.liarCalls || 0), tone: "red" },
          { label: "Contrats prouvés", value: fmtStatValue(a.contractsProven || 0), tone: "green" },
          { label: "Vies perdues", value: fmtStatValue(a.livesLost || 0), tone: "red" },
        ]
      : a.key === "crados"
      ? [
          { label: "Matchs", value: fmtStatValue(a.matches), tone: "gold" },
          { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
          { label: "Secteurs", value: fmtStatValue(a.sectorsClaimed || 0), tone: "green" },
          { label: "Vols", value: fmtStatValue(a.sectorsStolen || 0), tone: "blue" },
          { label: "Crasse reçue", value: fmtStatValue(a.dirtTaken || 0), tone: "red" },
          { label: "Crasse lavée", value: fmtStatValue(a.dirtWashed || 0), tone: "green" },
        ]
      : a.key === "challenge"
      ? [
          { label: "Parties", value: fmtStatValue(a.matches), tone: "gold" },
          { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
          { label: "Points", value: fmtStatValue(a.points || 0), tone: "gold" },
          { label: "Best score", value: fmtStatValue(a.best || 0), tone: "blue" },
          { label: "Précision", value: (a.hits + a.miss) ? fmtStatValue(accuracy, "%") : "—", tone: "green" },
        ]
      : a.key === "super_bull"
      ? [
          { label: "Parties", value: fmtStatValue(a.matches), tone: "gold" },
          { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
          { label: "Points", value: fmtStatValue(a.points || 0), tone: "gold" },
          { label: "Pts/match", value: fmtStatValue(a.matches ? a.points / a.matches : 0), tone: "gold" },
          { label: "Précision centre", value: (a.darts || a.hits) ? fmtStatValue(accuracy, "%") : "—", tone: "green" },
          { label: "BULL25", value: fmtStatValue(a.bullHits || 0), tone: "green" },
          { label: "BULL50", value: fmtStatValue(a.dbullHits || 0), tone: "red" },
          { label: "MISS", value: fmtStatValue(a.missHits || a.miss || 0), tone: "red" },
          { label: "Best volée", value: fmtStatValue(a.bestRound || a.best || 0), tone: "blue" },
          { label: "Best série", value: fmtStatValue(a.bestStreak || 0), tone: "blue" },
          { label: "Volées 100%", value: fmtStatValue(a.extra || 0), tone: "green" },
          { label: "Fléchettes", value: fmtStatValue(a.darts || 0), tone: "blue" },
        ]
      : a.key === "golf"
      ? [
          { label: "Matchs", value: fmtStatValue(a.matches), tone: "gold" },
          { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
          { label: "Score total", value: fmtStatValue(a.points), tone: "gold" },
          { label: "Score moy./trou", value: fmtStatValue(scorePerHole || (a.matches ? a.points / a.matches : 0)), tone: "gold" },
          { label: "Best parcours", value: a.best ? fmtStatValue(a.best) : "—", tone: "blue" },
          { label: "Trous joués", value: fmtStatValue(a.holes || 0), tone: "gold" },
          { label: "% Miss", value: ringLabel(Number(a.missHits || 0)), tone: "red" },
          { label: "% S (Par)", value: ringLabel(Number(a.simpleHits || 0)), tone: "green" },
          { label: "% D (Birdie)", value: ringLabel(Number(a.doubleHits || 0)), tone: "green" },
          { label: "% T (Eagle)", value: ringLabel(Number(a.tripleHits || 0)), tone: "green" },
          { label: "% Bull", value: ringLabel(Number(a.bullHits || 0)), tone: "blue" },
          { label: "% DBull", value: ringLabel(Number(a.dbullHits || 0)), tone: "blue" },
          { label: "Trou favori", value: favNumber ? `${favNumber} (${favHits})` : "—", tone: "gold" },
        ]
      : a.key === "clock"
      ? (() => {
          const completed = Number(a.clockCompleted || 0);
          const completionRate = a.matches ? (completed / a.matches) * 100 : 0;
          const avgTargets = a.matches ? Number(a.captures || 0) / a.matches : 0;
          const avgTimeMs = a.matches ? Number(a.clockTotalTimeMs || 0) / a.matches : 0;
          const fmtClockTime = (ms: number) => {
            if (!ms) return "—";
            const total = Math.max(0, Math.round(ms / 1000));
            return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
          };
          return [
            { label: "Sessions", value: fmtStatValue(a.matches), tone: "gold" },
            { label: "Terminées", value: `${completed}/${a.matches}`, tone: "green" },
            { label: "Réussite", value: fmtStatValue(completionRate, "%"), tone: "green" },
            { label: "Cibles", value: fmtStatValue(a.captures || 0), tone: "gold" },
            { label: "Cibles/session", value: fmtStatValue(avgTargets), tone: "gold" },
            { label: "Précision", value: a.darts || a.hits ? fmtStatValue(accuracy, "%") : "—", tone: "green" },
            { label: "Best temps", value: fmtClockTime(Number(a.clockBestTimeMs || 0)), tone: "blue" },
            { label: "Temps moyen", value: fmtClockTime(avgTimeMs), tone: "blue" },
            { label: "Min darts", value: Number(a.clockBestDarts || 0) > 0 ? fmtStatValue(a.clockBestDarts) : "—", tone: "gold" },
            { label: "Best série", value: fmtStatValue(a.clockBestStreak || 0), tone: "blue" },
          ];
        })()
      : [
          { label: "Matchs", value: fmtStatValue(a.matches), tone: "gold" },
          { label: "% win", value: fmtStatValue(winRate, "%"), tone: "green" },
          { label: "Points", value: fmtStatValue(a.points), tone: "gold" },
          { label: "Best", value: fmtStatValue(a.best), tone: "blue" },
          { label: "Hit rate", value: a.darts || a.hits ? fmtStatValue(accuracy, "%") : "—", tone: "green" },
        ];
    return { ...a, winRate, accuracy, avg3, favNumber, favHits, ticker } as ModeDashboardCard;
  }).sort((a: ModeDashboardCard, b: ModeDashboardCard) => {
    // Les blocs résumés et le carrousel suivent le classement réel des modes favoris.
    // Priorité : nombre de sessions, puis victoires, puis libellé pour un ordre stable.
    const byMatches = Number(b.matches || 0) - Number(a.matches || 0);
    if (byMatches !== 0) return byMatches;
    const byWins = Number(b.wins || 0) - Number(a.wins || 0);
    if (byWins !== 0) return byWins;
    return String(a.label || "").localeCompare(String(b.label || ""));
  });
}, [currentMode, records, selectedPlayer?.id, selectedPlayer?.name, storeProfiles, cricketStats]);

const dashboardToShowWithModes = React.useMemo(() => {
  if (!dashboardToShow) return dashboardToShow;
  if (!globalModeDashboard.length) return dashboardToShow;
  const sessionsByMode: Record<string, number> = {};
  let totalMatches = 0;
  let totalWins = 0;

  for (const m of globalModeDashboard) {
    const matches = Number(m.matches || 0);
    const wins = Number(m.wins || 0);
    if (matches > 0) {
      sessionsByMode[m.label] = matches;
      totalMatches += matches;
      totalWins += Math.max(0, Math.min(wins, matches));
    }
  }

  const totalWinRatePct = totalMatches > 0
    ? Math.round((totalWins / totalMatches) * 1000) / 10
    : Number(dashboardToShow.winRatePct || 0);

  return {
    ...dashboardToShow,
    sessionsByMode,
    // Source de vérité du dashboard : toutes les cartes visibles/valides de l'historique,
    // tous modes confondus. Ça évite l'ancien 0% issu du cache ou d'un agrégat X01 incomplet.
    winRatePct: totalWinRatePct,
  } as PlayerDashboardStats;
}, [dashboardToShow, globalModeDashboard]);

// Taille du nom en fonction de la longueur
const selectedName = selectedPlayerVisual?.name ?? selectedPlayer?.name ?? "";
const nameLen = selectedName.length;
let nameFontSize = 22;
if (nameLen > 12) nameFontSize = 20;
if (nameLen > 16) nameFontSize = 18;
if (nameLen > 22) nameFontSize = 16;
if (nameLen > 28) nameFontSize = 14;

const trainingModeOptions = [
  { id: "training_time_attack", name: "Time Attack" },
  { id: "training_ghost", name: "Ghost" },
  { id: "training_precision_gauntlet", name: "Precision" },
  { id: "training_doubleio", name: "Double In/Out" },
  { id: "training_super_bull", name: "Super Bull" },
  { id: "training_repeat_master", name: "Repeat Master" },
  { id: "training_challenges", name: "Challenges" },
  { id: "training_evolution", name: "Evolution" },
];

// ============================================================
//  ROUTAGE PRINCIPAL PAR "tab" (StatsShell)
// ============================================================
if (tab === "training") {
  return (
    <div className="msc-landscape-page-shell msc-statshub-training-layout" style={{ padding: 12, paddingBottom: 80, display: "flex", flexDirection: "column", gap: 8, ["--mss-ui-accent" as any]: "#8cffcb" }}>
      <div className="msc-landscape-header msc-games-header mss-stats-subheader"><PageHeader tickerSrc={tickerTrainingStatsFr} tickerAlt="TRAINING" tickerHeight={92} tickerFit="contain" tickerBottomGap={6} left={<BackDot onClick={() => go("training" as any)} color="#8cffcb" glow="rgba(140,255,203,.5)" />} /></div>
      <section className="msc-landscape-primary msc-statshub-training-primary">
        <div className="mssTrainingP17Profile"><BottomNavIcon name="profiles" size={24}/><div><small>{lang === "fr" ? "PROFIL ANALYSÉ" : "SELECTED PROFILE"}</small><strong>{effectiveProfileId ? (selectedPlayerVisual?.name || selectedPlayer?.name || activeProfileName || (lang === "fr" ? "Joueur" : "Player")) : (lang === "fr" ? "Aucun profil" : "No profile")}</strong></div></div>
        <MssSectionTabs tabs={[
          {id:"overview",label:lang === "fr" ? "Bilan" : "Overview",icon:"stats"},
          {id:"stats",label:"X01",icon:"stats"},
          {id:"challenge",label:"Challenge",icon:"tournaments"},
          {id:"modes",label:lang === "fr" ? "Exercices" : "Drills",icon:"games"},
          {id:"equipment",label:"Dartsets",icon:"profiles"},
          {id:"leaderboards",label:lang === "fr" ? "Classements" : "Rankings",icon:"online"}
        ]} active={trainingSubView} onChange={setTrainingSubView} ariaLabel="Training statistics" />
      </section>
      <aside className="msc-landscape-secondary msc-statshub-training-secondary" style={{minWidth:0}}>
        {trainingSubView === "leaderboards" && <TrainingRankingsHub modeOptions={trainingModeOptions} />}
        {trainingSubView === "challenge" && <ChallengeTrainingCard playerId={effectiveProfileId || null} playerName={selectedPlayerVisual?.name || selectedPlayer?.name || null} go={go} renderDetailedStats={()=> <ChallengeStatsPanel records={detailRecords as any[]} playerId={effectiveProfileId || null} playerName={selectedPlayer?.name || null}/>} />}
        {trainingSubView === "overview" && <TrainingProgressForProfile profileId={effectiveProfileId ? String(effectiveProfileId) : null} />}
        {trainingSubView === "stats" && <TrainingX01Overview key={String(effectiveProfileId||"none")} profileId={effectiveProfileId ? String(effectiveProfileId) : null} />}
        {trainingSubView === "modes" && <StatsTrainingModesLocal key={String(effectiveProfileId||"none")} profileId={effectiveProfileId ? String(effectiveProfileId) : null} />}
        {trainingSubView === "equipment" && <TrainingEquipmentReports profileId={effectiveProfileId} playerName={selectedPlayerVisual?.name || selectedPlayer?.name || null} avatarUrl={pickPlayerAvatar(selectedPlayerVisual || selectedPlayer)} />}
      </aside>
    </div>
  );
}

if (tab === "history") {
  const historyTickerSrc = lang === "fr" ? tickerHistoriqueFr : tickerHistoryEn;
  const historyInfoTitle = lang === "fr" ? "Historique" : "History";
  const historyInfoContent = (
    <div style={{ lineHeight: 1.55 }}>
      <b>{lang === "fr" ? "HISTORIQUE" : "HISTORY"}</b>
      <br /><br />
      {lang === "fr"
        ? "Retrouve ici toutes les parties enregistrées, les parties en cours, les parties rapides et les parties reçues."
        : "Find here all saved matches, in-progress matches, quick matches, and received matches."}
      <br /><br />
      {lang === "fr"
        ? "Tu peux aussi filtrer, exporter, importer, reprendre une partie et ouvrir ses statistiques détaillées."
        : "You can also filter, export, import, resume a match, and open its detailed statistics."}
    </div>
  );

  return (
    <div className="msc-landscape-page-shell msc-statshub-history-layout" style={{ padding: 16, paddingBottom: 80 }}>
      <div className="msc-landscape-header msc-games-header mss-stats-subheader"><PageHeader
        tickerSrc={historyTickerSrc}
        tickerAlt={historyInfoTitle}
        tickerHeight={92}
        tickerFit="contain"
        tickerEdgeFade="strong"
        tickerBottomGap={10}
        left={<div style={{ marginLeft: 6 }}><BackDot onClick={() => go("stats" as any)} color="#38d8ff" glow="rgba(56,216,255,.65)" /></div>}
        right={<div style={{ marginRight: 6 }}><InfoDot title={historyInfoTitle} color="#38d8ff" glow="rgba(56,216,255,.65)" content={historyInfoContent} /></div>}
      /></div>
      <section className="msc-landscape-primary msc-statshub-history-primary">
        <PageAdBanner placement="history" slotKey="page-history-stats-hub-under-header" style={{ marginBottom: 12 }} />
      </section>
      <aside className="msc-landscape-secondary msc-statshub-history-secondary">
      <div style={{ ...card, margin: 0 }}>
        {isMolkkySport ? (
          <MolkkyStatsHistoryPage store={store as any} go={go} />
        ) : (
          <HistoryPage store={store as any} go={go} showTopTicker={false} />
        )}
      </div>
      </aside>
    </div>
  );
}

// ============================================================
//  VUE PAR DÉFAUT : "STATS"
// ============================================================
return (
  <div className="msc-statshub-page" style={{ padding: 16, paddingBottom: 80 }}>
    <div className="msc-landscape-page-shell msc-statshub-layout" style={statsPageWrap}>
      <div className="msc-statshub-stack" style={statsStack}>
        {/* HEADER : titre centré + carrousel modes */}
        <div
          className="msc-landscape-header msc-statshub-header"
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 8,
            marginBottom: 12,
          }}
        >
          <div style={{ position: "relative", width: "100%", minWidth: 0 }}>
            <img
              src={statsCenterTicker}
              alt="Statistics Center"
              draggable={false}
              style={{
                width: "100%",
                maxWidth: "none",
                height: "auto",
                display: "block",
                filter: `drop-shadow(0 0 18px ${T.accent ?? T.gold}44)`,
              }}
            />
            <div style={{ position: "absolute", left: 6, top: "50%", transform: "translateY(-50%)", zIndex: 5 }}>
              <BackDot onClick={() => go("stats" as any)} />
            </div>
          </div>

          {/* Carrousel modes */}
          <div
            style={{
              marginTop: 2,
              padding: 8,
              borderRadius: 18,
              border: `1px solid ${T.accent30}`,
              background:
                "linear-gradient(180deg,rgba(18,18,22,.98),rgba(9,9,12,.96))",
              boxShadow: `
                0 0 0 1px ${T.accent20},
                0 8px 20px rgba(0,0,0,.55)
              `,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 6,
              width: "100%",
            }}
          >
            <button
              type="button"
              onClick={goPrevMode}
              disabled={!canScrollModes}
              style={{
                width: 26,
                height: 26,
                borderRadius: 999,
                border: `1px solid ${T.accent50}`,
                background: canScrollModes
                  ? `radial-gradient(circle at 30% 30%, ${T.accent40}, transparent 55%)`
                  : "rgba(0,0,0,.45)",
                color: T.accent,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: canScrollModes ? "pointer" : "default",
                fontSize: 13,
              }}
            >
              ◀
            </button>

            <div
              style={{
                flex: 1,
                padding: "7px 10px",
                borderRadius: 999,
                border: `1px solid ${T.accent}`,
                background: `radial-gradient(circle at 0% 0%, ${T.accent40}, transparent 65%)`,
                textAlign: "center",
                fontSize: 13,
                fontWeight: 900,
                textTransform: "uppercase",
                letterSpacing: 0.9,
                color: T.accent,
                textShadow: `
                  0 0 8px ${T.accent},
                  0 0 16px ${T.accentGlow ?? T.accent}
                `,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {currentModeLabel}
            </div>

            <button
              type="button"
              onClick={goNextMode}
              disabled={!canScrollModes}
              style={{
                width: 26,
                height: 26,
                borderRadius: 999,
                border: `1px solid ${T.accent50}`,
                background: canScrollModes
                  ? `radial-gradient(circle at 70% 30%, ${T.accent40}, transparent 55%)`
                  : "rgba(0,0,0,.45)",
                color: T.accent,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: canScrollModes ? "pointer" : "default",
                fontSize: 13,
              }}
            >
              ▶
            </button>
          </div>
        </div>

        {/* CONTENU PRINCIPAL */}
        <div className="msc-statshub-main" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <section className="msc-landscape-primary msc-statshub-primary">
          {/* --------- CARROUSEL PROFIL --------- */}
          <div style={card}>
            {filteredPlayers.length ? (
              <>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  {/* Flèche gauche — MASQUÉE UNIQUEMENT POUR PROFIL ACTIF */}
                  {mode === "active" ? (
                    <div style={{ width: 26, height: 26 }} />
                  ) : (
                    <button
                      type="button"
                      onClick={goPrevPlayer}
                      disabled={!canScrollPlayers}
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 999,
                        border: `1px solid ${T.text30}`,
                        background: canScrollPlayers
                          ? `radial-gradient(circle at 30% 30%, ${T.text30}, transparent 55%)`
                          : "rgba(0,0,0,.45)",
                        color: T.text,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: canScrollPlayers ? "pointer" : "default",
                        fontSize: 13,
                      }}
                    >
                      ◀
                    </button>
                  )}

                  {/* Avatar + StarRing + nom */}
                  <div
                    style={{
                      flex: 1,
                      display: "flex",
                      justifyContent: "center",
                      minWidth: 0,
                      overflow: "visible",
                    }}
                  >
                    {selectedPlayerVisual &&
                      (() => {
                        const pid = selectedPlayerVisual.id;
                        const q: any = quick as any;

                        // V127 — le médaillon représente le niveau ACTUEL (10 derniers X01).
                        // La moyenne lifetime reste visible dans les blocs statistiques mais
                        // ne doit jamais piloter la couronne d'étoiles.
                        const dashAvg3Current = Number((dashboardToShowWithModes as any)?.avg3Current);

                        const pickPositive = (...vals: any[]) => {
                          for (const v of vals) {
                            const n = Number(v);
                            if (Number.isFinite(n) && n > 0) return n;
                          }
                          return 0;
                        };

                        const avg3d = pickPositive(
                          dashAvg3Current,
                          canonicalStarAvg3D,
                          q?.byId?.[pid]?.avg3d,
                          q?.byId?.[pid]?.avg3,
                          q?.[pid]?.avg3d,
                          q?.[pid]?.avg3,
                          q?.avg3d,
                          q?.avg3
                        );

                        // ✅ IMPORTANT : même rendu que sur HOME.
                        // Pas de fallback arbitraire : si avg3=0, on affiche 0 étoile.
                        const avg3dForRing = Number.isFinite(avg3d) ? Math.max(0, avg3d) : 0;

                        const AVATAR = 110;
                        const BORDER = 10;
                        const MEDALLION = AVATAR + BORDER;
                        const STAR = 12;

                        return (
                          <div
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                              gap: 6,
                              overflow: "visible",
                            }}
                          >
                            <div
                              style={{
                                position: "relative",
                                width: MEDALLION,
                                height: MEDALLION,
                                borderRadius: "50%",
                                overflow: "visible",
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
                                  zIndex: 10,
                                  overflow: "visible",
                                }}
                              >
                                <ProfileStarRing
                                  anchorSize={MEDALLION}
                                  avg3d={avg3dForRing}
                                  profile={selectedPlayerVisual}
                                  gapPx={-1}
                                  starSize={STAR}
                                  stepDeg={10}
                                  rotationDeg={0}
                                  animateGlow={false}
                                />
                              </div>

                              <div
                                style={{
                                  position: "absolute",
                                  left: "50%",
                                  top: "50%",
                                  width: AVATAR,
                                  height: AVATAR,
                                  transform: "translate(-50%,-50%)",
                                  borderRadius: "50%",
                                  overflow: "hidden",
                                  boxShadow: `0 0 18px ${T.accent}`,
                                  zIndex: 2,
                                  background: "transparent",
                                }}
                              >
                                <ProfileAvatar
                                  size={AVATAR}
                                  dataUrl={pickPlayerAvatar(selectedPlayerVisual) ?? undefined}
                                  profileId={String(selectedPlayerVisual.id || effectiveProfileId)}
                                  fallbackDataUrl={cachedIdentity?.avatarThumbDataUrl ?? cachedIdentity?.photoDataUrl ?? undefined}
                                  label={selectedName?.[0]?.toUpperCase() || "?"}
                                  showStars={false}
                                />
                              </div>
                            </div>

                            <span
                              className="dc-stats-name-wrapper"
                              style={
                                {
                                  "--dc-accent": T.accent,
                                  "--dc-accent-soft": T.accent20,
                                  maxWidth: "80vw",
                                  display: "block",
                                } as React.CSSProperties
                              }
                            >
                              <span
                                className="dc-stats-name-base"
                                style={{
                                  fontSize: nameFontSize,
                                  fontWeight: 900,
                                  fontFamily:
                                    '"Luckiest Guy","Impact","system-ui",sans-serif',
                                  whiteSpace: "nowrap",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  display: "block",
                                  textAlign: "center",
                                }}
                              >
                                {selectedName}
                              </span>

                              <span
                                className="dc-stats-name-shimmer"
                                style={{
                                  fontSize: nameFontSize,
                                  fontWeight: 900,
                                  fontFamily:
                                    '"Luckiest Guy","Impact","system-ui",sans-serif',
                                  whiteSpace: "nowrap",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  display: "block",
                                  textAlign: "center",
                                }}
                              >
                                {selectedName}
                              </span>
                            </span>
                          </div>
                        );
                      })()}
                  </div>

                  {/* Flèche droite — MASQUÉE UNIQUEMENT POUR PROFIL ACTIF */}
                  {mode === "active" ? (
                    <div style={{ width: 26, height: 26 }} />
                  ) : (
                    <button
                      type="button"
                      onClick={goNextPlayer}
                      disabled={!canScrollPlayers}
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 999,
                        border: `1px solid ${T.text30}`,
                        background: canScrollPlayers
                          ? `radial-gradient(circle at 70% 30%, ${T.text30}, transparent 55%)`
                          : "rgba(0,0,0,.45)",
                        color: T.text,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: canScrollPlayers ? "pointer" : "default",
                        fontSize: 13,
                      }}
                    >
                      ▶
                    </button>
                  )}
                </div>

                {/* Option BOTS — UNIQUEMENT en mode "locals" */}
                {mode === "locals" && (
                  <div
                    style={{
                      marginTop: 6,
                      display: "flex",
                      justifyContent: "flex-end",
                    }}
                  >
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 4,
                        fontSize: 10,
                        color: T.text70,
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={showBots}
                        onChange={(e) => setShowBots(e.target.checked)}
                        style={{
                          width: 12,
                          height: 12,
                          accentColor: T.accent,
                        }}
                      />
                      <span>Inclure les BOTS</span>
                    </label>
                  </div>
                )}
              </>
            ) : (
              <span style={{ color: T.text70, fontSize: 13 }}>
                Aucun joueur trouvé.
              </span>
            )}
          </div>
          </section>

          <aside className="msc-landscape-secondary msc-statshub-secondary">
          {/* ========= CONTENU PILOTÉ PAR LE CARROUSEL DE MODES ========= */}
<React.Suspense fallback={<LazyFallback label="Chargement…" />}>
            {/* ✅ MÖLKKY: on garde EXACTEMENT la structure StatsHub, seul le contenu change */}

            {currentMode === "dashboard" && (
    <>
      {effectiveSport === "darts" && <X01ProfileAchievementPanel profileId={effectiveProfileId}/>}
      {effectiveSport === "darts" && <BridgeCombinedStats profileId={effectiveProfileId} offlineProfileId={store?.activeProfileId}/>}
      {effectiveSport === "darts" && <BridgeHistoryViews stats profileId={effectiveProfileId} offlineProfileId={store?.activeProfileId}/>}
      {effectiveSport === "darts" && selectedPlayer && go && <PerfectSegmentsLink onClick={()=>go("perfect_segments",{profileId:selectedPlayer.id,returnTo:"dashboard"})}/>}
      {selectedPlayer && !isMolkkySport && globalModeDashboard.length > 0 && (
        <div style={{ ...card, marginTop: 0, overflow: "hidden" }}>
          <style>{`
            @keyframes statshubModeTickerScroll {
              0% { transform: translate3d(0,0,0); }
              100% { transform: translate3d(-50%,0,0); }
            }
            @keyframes statshubModeCardsScroll {
              0% { transform: translate3d(0,0,0); }
              100% { transform: translate3d(-50%,0,0); }
            }
          `}</style>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              marginBottom: 10,
            }}
          >
            <div style={{ ...goldNeon, fontSize: 13, marginBottom: 0 }}>DASHBOARD MODES</div>
            <div style={{ fontSize: 10, color: T.text70, textAlign: "right" }}>
              Résumé global · historique uniquement
            </div>
          </div>

          <div
            style={{
              overflow: "hidden",
              paddingBottom: 2,
              WebkitMaskImage: globalModeDashboard.length > 1 ? "linear-gradient(90deg, transparent 0, #000 18px, #000 calc(100% - 18px), transparent 100%)" : "none",
              maskImage: globalModeDashboard.length > 1 ? "linear-gradient(90deg, transparent 0, #000 18px, #000 calc(100% - 18px), transparent 100%)" : "none",
            }}
          >
            <div
              style={{
                display: "flex",
                gap: 10,
                width: globalModeDashboard.length === 1 ? "100%" : "max-content",
                animation: globalModeDashboard.length > 1 ? `statshubModeCardsScroll ${Math.max(34, globalModeDashboard.length * 14)}s linear infinite` : "none",
              }}
            >
            {(globalModeDashboard.length > 1 ? [...globalModeDashboard, ...globalModeDashboard] : globalModeDashboard).map((m: ModeDashboardCard, idx: number) => {
              const goToMode = () => {
                const targetKey = m.key === "clock" ? "tour_de_l_horloge" : m.key;
                const found = modeDefs.findIndex((x) => x.key === targetKey || x.key === m.key);
                if (found >= 0) setModeIndex(found);
              };
              const tickerItems = m.ticker.length > 1 ? [...m.ticker, ...m.ticker] : m.ticker;
              const mainColor = modeColor(m.key);
              const mainGlow = hexToRgba(mainColor, 0.45);
              return (
                <button
                  key={`${m.key}-${idx}`}
                  type="button"
                  onClick={goToMode}
                  style={{
                    flex: globalModeDashboard.length === 1 ? "0 0 100%" : "0 0 205px",
                    minWidth: globalModeDashboard.length === 1 ? "100%" : 205,
                    textAlign: "left",
                    borderRadius: 19,
                    padding: 11,
                    border: `1px solid ${hexToRgba(mainColor, 0.62)}`,
                    background: `radial-gradient(circle at 0% 0%, ${hexToRgba(mainColor, 0.25)}, transparent 58%), linear-gradient(180deg,#17191F,#090A0D)`,
                    boxShadow: `0 0 0 1px ${hexToRgba(mainColor, 0.16)}, 0 0 18px ${hexToRgba(mainColor, 0.22)}, 0 10px 22px rgba(0,0,0,.38)`,
                    color: T.text,
                    cursor: "pointer",
                    minHeight: 106,
                    overflow: "hidden",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                    <div style={{ fontSize: 11, fontWeight: 1000, color: mainColor, textTransform: "uppercase", letterSpacing: .7, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", textShadow: `0 0 10px ${mainGlow}` }}>
                      {m.label}
                    </div>
                    <div style={{ fontSize: 10, borderRadius: 999, padding: "3px 7px", border: `1px solid ${hexToRgba(mainColor, 0.58)}`, color: mainColor, background: "rgba(0,0,0,.34)", whiteSpace: "nowrap", boxShadow: `0 0 10px ${hexToRgba(mainColor, 0.22)}` }}>
                      {m.matches} sess.
                    </div>
                  </div>

                  <div
                    style={{
                      marginTop: 9,
                      borderRadius: 15,
                      border: `1px solid rgba(255,255,255,.10)`,
                      background: "rgba(0,0,0,.28)",
                      overflow: "hidden",
                      height: 48,
                      display: "flex",
                      alignItems: "center",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        width: "max-content",
                        animation: m.ticker.length > 1 ? `statshubModeTickerScroll ${Math.max(18, m.ticker.length * 5 + idx)}s linear infinite` : "none",
                      }}
                    >
                      {tickerItems.map((it, i) => {
                        const color = it.tone === "red" ? "#FF5A5A" : it.tone === "blue" ? "#82D8FF" : it.tone === "green" ? mainColor : T.gold;
                        return (
                          <div
                            key={`${it.label}-${i}`}
                            style={{
                              minWidth: 96,
                              padding: "0 10px",
                              borderRight: "1px solid rgba(255,255,255,.08)",
                              whiteSpace: "nowrap",
                            }}
                          >
                            <div style={{ fontSize: 9, color: T.text60, textTransform: "uppercase", fontWeight: 800 }}>{it.label}</div>
                            <div style={{ marginTop: 2, fontSize: 17, lineHeight: 1, fontWeight: 1000, color, textShadow: `0 0 12px ${color}` }}>{it.value}</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div style={{ marginTop: 9, height: 5, borderRadius: 999, background: "rgba(255,255,255,.08)", overflow: "hidden" }}>
                    <div style={{ width: `${Math.max(5, Math.min(100, m.winRate || m.accuracy || 0))}%`, height: "100%", borderRadius: 999, background: `linear-gradient(90deg, ${hexToRgba(mainColor, 0.28)}, ${mainColor})`, boxShadow: `0 0 12px ${mainGlow}` }} />
                  </div>
                </button>
              );
            })}
            </div>
          </div>
        </div>
      )}

      {selectedPlayer && !isMolkkySport && globalModeDashboard.length === 0 && !quick && (
        <div style={{ ...card, marginTop: 0, padding: 14, color: T.text70, fontSize: 12 }}>
          Aucune statistique de mode exploitable dans l’historique pour ce joueur.
        </div>
      )}

      <div style={row}>
        {selectedPlayer ? (
          <StatsPlayerDashboard
            // ✅ IMPORTANT: on affiche le cache instantané, puis live recalcul, puis fallback memo
            data={selectedPlayer ? dashboardToShowWithModes : null}
            x01MultiLegsSets={x01MultiLegsSets}
            sport={effectiveSport}
          />
        ) : (
          <div style={{ color: T.text70, fontSize: 13 }}>
            Sélectionne un joueur pour afficher le dashboard.
          </div>
        )}
      </div>



                {selectedPlayer && !isMolkkySport && globalModeDashboard.length > 0 && (
                  <div style={{ ...card, marginTop: 8 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10 }}>
                      <div style={{ ...goldNeon, fontSize: 13, marginBottom: 0 }}>RÉSUMÉS ESSENTIELS</div>
                      <div style={{ fontSize: 10, color: T.text70 }}>Détails complets dans chaque onglet</div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {globalModeDashboard.map((m: ModeDashboardCard) => {
                        const mainColor = modeColor(m.key);
                        const mainGlow = hexToRgba(mainColor, 0.42);
                        return (
                        <button
                          key={`essential-${m.key}`}
                          type="button"
                          onClick={() => {
                            const targetKey = m.key === "clock" ? "tour_de_l_horloge" : m.key;
                            const idx = modeDefs.findIndex((x) => x.key === targetKey || x.key === m.key);
                            if (idx >= 0) setModeIndex(idx);
                          }}
                          style={{
                            borderRadius: 16,
                            padding: 10,
                            border: `1px solid ${hexToRgba(mainColor, 0.56)}`,
                            background: `radial-gradient(circle at 0% 0%, ${hexToRgba(mainColor, 0.18)}, transparent 58%), linear-gradient(180deg,#15171B,#0F1014)`,
                            boxShadow: `0 0 16px ${hexToRgba(mainColor, 0.13)}`,
                            color: T.text,
                            textAlign: "left",
                            cursor: "pointer",
                            minHeight: 112,
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 7 }}>
                            <div style={{ fontSize: 12, fontWeight: 1000, color: mainColor, textTransform: "uppercase", letterSpacing: .6, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textShadow: `0 0 10px ${mainGlow}` }}>{m.label}</div>
                            <div style={{ fontSize: 9, color: mainColor, border: `1px solid ${hexToRgba(mainColor, 0.55)}`, borderRadius: 999, padding: "2px 6px", whiteSpace: "nowrap" }}>{m.matches} sess.</div>
                          </div>
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                            {m.ticker.slice(0, m.key === "killer" ? 8 : m.key === "x01" ? 14 : m.key === "golf" ? 12 : m.key === "shanghai" ? 12 : m.key === "cricket" ? 13 : m.key === "five_lives" ? 14 : m.key === "gros_6" ? 10 : m.key === "loterie" ? 17 : 4).map((it) => {
                              const color = it.tone === "red" ? "#FF5A5A" : it.tone === "blue" ? "#82D8FF" : it.tone === "green" ? mainColor : T.gold;
                              return (
                                <div key={`${m.key}-${it.label}`} style={{ borderRadius: 11, padding: "6px 7px", background: "rgba(0,0,0,.25)", border: "1px solid rgba(255,255,255,.08)", minWidth: 0 }}>
                                  <div style={{ fontSize: 8.5, color: T.text60, textTransform: "uppercase", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{it.label}</div>
                                  <div style={{ fontSize: 13, fontWeight: 1000, color, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", textShadow: `0 0 10px ${color}` }}>{it.value}</div>
                                </div>
                              );
                            })}
                          </div>
                        </button>
                      );})}
                    </div>
                  </div>
                )}
              </>
            )}

            {currentMode === "dartsets" && (
              <div style={card}>
                {selectedPlayer ? (
                  <React.Suspense fallback={<LazyFallback label="Chargement des fléchettes…" />}>
                    <StatsDartSetsSection
                      activeProfileId={selectedPlayer.id}
                      activePlayerName={selectedPlayer.name || selectedPlayer.displayName || selectedPlayer.nickname || null}
                      title="MES FLÉCHETTES"
                      onOpenPerfectSegments={effectiveSport === "darts" && go ? (dartSetId:string)=>go("perfect_segments",{profileId:selectedPlayer.id,dartSetId,returnTo:"dartsets"}) : undefined}
                    />
                  </React.Suspense>
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>
                    Sélectionne un joueur pour afficher les fléchettes.
                  </div>
                )}
              </div>
            )}

            {currentMode === "x01_multi" && (
              <div style={card}>
                {selectedPlayer && <X01ProfileAchievementPanel profileId={effectiveProfileId||selectedPlayer.id}/>}
                {selectedPlayer && <BridgeCombinedStats profileId={selectedPlayer.id} offlineProfileId={store?.activeProfileId}/>}
                {selectedPlayer ? (
                  <React.Suspense fallback={<LazyFallback label="Chargement X01 multi…" />}>
                    <X01MultiStatsTabFull
                      offlineProfileId={store?.activeProfileId}
                      records={detailRecords}
                      playerId={selectedPlayer.id}
                      playerName={selectedPlayer.name || selectedPlayer.displayName || selectedPlayer.nickname || null}
                    />
                  </React.Suspense>
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>
                    Sélectionne un joueur pour afficher les stats X01 multi.
                  </div>
                )}
              </div>
            )}

            {currentMode === "x01_compare" && (
              <div style={card}>
                {selectedPlayer ? (
                  <React.Suspense fallback={<LazyFallback label="Chargement du comparateur X01…" />}>
                    <StatsX01Compare
                      store={pseudoStoreForCompare as any}
                      go={go}
                      accountProfileId={cp?.id || null}
                      profileId={selectedPlayer.id}
                      compact
                    />
                  </React.Suspense>
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>
                    Sélectionne un joueur pour afficher le comparateur X01.
                  </div>
                )}
              </div>
            )}

            {currentMode === "cricket" && (
              <div style={card}>
                <React.Suspense fallback={<LazyFallback label="Chargement Cricket…" />}>
                  {/*
                    IMPORTANT: on affiche TOUJOURS le dashboard.
                    Il gère déjà l'état "vide" (stats null/undefined => 0 partout).
                  */}
                  <StatsCricketDashboard stats={cricketStats} />
                </React.Suspense>
              </div>
            )}

{currentMode === "shanghai" && (
  <div style={card}>
    <React.Suspense fallback={<LazyFallback label="Chargement Shanghai…" />}>
      <StatsShanghaiDashboard
        playerName={selectedPlayer?.name}
        period={shPeriod}
        setPeriod={setShPeriod}
        stats={shanghaiStats}
      />
    </React.Suspense>
  </div>
)}

            {currentMode === "killer" && (
              <div style={card}>
                <React.Suspense fallback={<LazyFallback label="Chargement Killer…" />}>
                  <StatsKiller
                    profiles={effectiveStoreProfiles as any}
                    memHistory={detailRecords as any}
                    playerName={selectedPlayer?.name || selectedPlayer?.displayName || selectedPlayer?.nickname || null}
                    playerId={
                      mode === "active"
                        ? (activePlayerId ?? null)
                        : (selectedPlayerId ?? null)
                    }
                    title="KILLER"
                  />
                </React.Suspense>
              </div>
            )}

            
            {currentMode === "challenge" && (
              <div style={card}>
                <ChallengeStatsPanel
                  records={detailRecords as any[]}
                  playerId={selectedPlayer?.id || null}
                  playerName={selectedPlayer?.name || null}
                />
              </div>
            )}

            {currentMode === "super_bull" && (
              <div style={card}>
                <SuperBullStatsPanel
                  records={detailRecords as any[]}
                  playerId={selectedPlayer?.id || null}
                  playerName={selectedPlayer?.name || null}
                />
              </div>
            )}

            {(currentMode === "game_170" || currentMode === "happy_mille" || currentMode==="jdc") && (
              <div style={card}><ScoreRaceStatsPanel mode={currentMode} records={detailRecords as any[]} playerId={selectedPlayer?.id || null} go={go}/></div>
            )}

            {currentMode === "golf" && (
              <div style={card}>
                <div style={{ padding: 18 }}>
                  <div style={{ fontWeight: 1000, letterSpacing: 1, color: "#ffd56a", marginBottom: 10 }}>
                    GOLF — Stats
                  </div>

                  {(() => {
            const golfMatchesRaw = detailRecords.filter((r) => classifyRecordMode(r) === "golf");
            const golfMatches = Array.from(
              new Map(
                golfMatchesRaw.map((m: any) => {
                  const key = String(
                    m?.matchId ||
                      m?.id ||
                      m?.payload?.matchId ||
                      m?.payload?.state?.matchId ||
                      m?.summary?.matchId ||
                      `${m?.created_at || m?.createdAt || "golf"}`
                  );
                  return [key, m];
                })
              ).values()
            );
            const normId = (v: any) => String(v ?? "").replace(/^online:/, "");
            const currentPid = normId(effectiveProfileId ?? "");
            const isGolfFinished = (m: any) => {
              const statuses = [
                m?.status,
                m?.payload?.status,
                m?.payload?.state?.status,
                m?.summary?.status,
                m?.payload?.summary?.status,
              ]
                .map((v) => lc(v))
                .filter(Boolean);

              if (statuses.some((v) => ["finished", "done", "completed", "complete", "ended"].includes(v))) return true;
              if (Boolean(m?.summary?.finished ?? m?.payload?.summary?.finished ?? m?.payload?.state?.isFinished)) return true;
              return Boolean(m?.finished_at || m?.finishedAt || m?.payload?.finishedAt || m?.payload?.state?.finishedAt);
            };
            const finished = golfMatches.filter((m) => isGolfFinished(m));
            const inprog = golfMatches.filter((m) => !isGolfFinished(m));

            const box = { ...softCard, padding: 14 } as React.CSSProperties;
            const label = { opacity: 0.85, fontSize: 12 } as React.CSSProperties;
            const value = { fontSize: 20, fontWeight: 1000 } as React.CSSProperties;
            const sub = { marginTop: 2, fontSize: 11, opacity: 0.75 } as React.CSSProperties;

            const readNum = (v: any) => {
              if (typeof v === "number" && Number.isFinite(v)) return v;
              if (typeof v === "string") {
                const n = Number(String(v).replace(",", "."));
                return Number.isFinite(n) ? n : 0;
              }
              return 0;
            };

            const pick = (obj: any, keys: string[]) => {
              for (const k of keys) {
                if (obj && obj[k] != null) return readNum(obj[k]);
              }
              return 0;
            };

            const getByPid = (obj: any, pid: string) => {
              if (!obj || typeof obj !== "object" || !pid) return null;
              if (obj[pid] != null) return obj[pid];
              const foundKey = Object.keys(obj).find((k) => normId(k) === pid);
              return foundKey ? obj[foundKey] : null;
            };

            const findPlayerInArray = (arr: any, pid: string) => {
              const list = Array.isArray(arr) ? arr : [];
              return (
                list.find((pp: any) => {
                  const ids = [pp?.id, pp?.playerId, pp?.profileId, pp?.uid, pp?.userId, pp?.pid]
                    .filter((x: any) => x !== undefined && x !== null && String(x).length > 0)
                    .map(normId);
                  return ids.includes(pid);
                }) || null
              );
            };

            const getPlayerIndexInMatch = (m: any, pid: string) => {
              const arrays = [m?.players, m?.payload?.players, m?.summary?.players, m?.payload?.summary?.players];
              for (const arr of arrays) {
                if (!Array.isArray(arr)) continue;
                const idx = arr.findIndex((pp: any) => {
                  const ids = [pp?.id, pp?.playerId, pp?.profileId, pp?.uid, pp?.userId, pp?.pid]
                    .filter((x: any) => x !== undefined && x !== null && String(x).length > 0)
                    .map(normId);
                  return ids.includes(pid);
                });
                if (idx >= 0) return idx;
              }
              return -1;
            };

            const getByPidOrIndex = (obj: any, pid: string, idxHint: number) => {
              if (Array.isArray(obj)) {
                if (idxHint >= 0 && idxHint < obj.length) return obj[idxHint] || null;
                return findPlayerInArray(obj, pid);
              }
              return getByPid(obj, pid);
            };

            type GolfAgg = {
              s: number;
              d: number;
              t: number;
              miss: number;
              bull: number;
              dbull: number;
              turns: number;
              hit1: number;
              hit2: number;
              hit3: number;
              holesWon: number;
              holes2nd: number;
              holes3rd: number;
              holesPlayed: number;
              darts: number;
              total: number;
            };

            const zero: GolfAgg = {
              s: 0,
              d: 0,
              t: 0,
              miss: 0,
              bull: 0,
              dbull: 0,
              turns: 0,
              hit1: 0,
              hit2: 0,
              hit3: 0,
              holesWon: 0,
              holes2nd: 0,
              holes3rd: 0,
              holesPlayed: 0,
              darts: 0,
              total: 0,
            };

            const extractPlayerGolfStats = (m: any): GolfAgg => {
              const s = m?.summary ?? {};
              const p = m?.payload ?? {};
              const state = p?.state ?? {};
              const payloadSummary = p?.summary ?? {};

              const playerIdxInMatch = getPlayerIndexInMatch(m, currentPid);

              const byPlayer =
                getByPidOrIndex(state?.statsByPlayerById, currentPid, playerIdxInMatch) ||
                getByPidOrIndex(state?.statsByPlayer, currentPid, playerIdxInMatch) ||
                getByPidOrIndex(s?.playerStats, currentPid, playerIdxInMatch) ||
                getByPidOrIndex(s?.perPlayer, currentPid, playerIdxInMatch) ||
                getByPidOrIndex(p?.playerStats, currentPid, playerIdxInMatch) ||
                getByPidOrIndex(p?.perPlayer, currentPid, playerIdxInMatch) ||
                getByPidOrIndex(p?.statsByPlayer, currentPid, playerIdxInMatch);

              const rankingPlayer =
                findPlayerInArray(s?.rankings, currentPid) ||
                findPlayerInArray(payloadSummary?.rankings, currentPid) ||
                findPlayerInArray(s?.players, currentPid) ||
                findPlayerInArray(payloadSummary?.players, currentPid) ||
                findPlayerInArray(p?.stats?.players, currentPid);

              const src = byPlayer || rankingPlayer || state?.stats || s?.stats || p?.stats || payloadSummary?.stats || state || s || p || {};

              const total =
                pick(src, ["total", "score", "strokes", "points"]) ||
                pick(rankingPlayer, ["total", "score", "strokes", "points"]) ||
                readNum(getByPid(state?.totalsByPlayer, currentPid)) ||
                readNum(getByPid(s?.totals, currentPid)) ||
                readNum(getByPid(payloadSummary?.totals, currentPid));

              const darts =
                pick(src, ["darts", "thrown", "throws"]) ||
                readNum(src?.darts?.thrown) ||
                pick(rankingPlayer, ["darts", "thrown", "throws"]) ||
                readNum(rankingPlayer?.darts?.thrown);

              const rank =
                readNum(rankingPlayer?.rank) ||
                readNum(rankingPlayer?.place) ||
                readNum(rankingPlayer?.position) ||
                readNum(src?.rank) ||
                readNum(src?.place) ||
                readNum(src?.position);

              const holesWonRaw = pick(src, ["holesWon", "holes1st", "firsts", "p1"]);
              const holes2ndRaw = pick(src, ["holes2nd", "second", "p2"]);
              const holes3rdRaw = pick(src, ["holes3rd", "third", "p3"]);
              const holesPlayedRaw = pick(src, ["holesPlayed", "holes", "trous"]);

              const holesPlayedFinal = holesPlayedRaw || (rankingPlayer ? 1 : 0);
              const holesWonFinal = holesWonRaw || (rank === 1 ? 1 : 0);
              const holes2ndFinal = holes2ndRaw || (rank === 2 ? 1 : 0);
              const holes3rdFinal = holes3rdRaw || (rank === 3 ? 1 : 0);

              return {
                s: pick(src, ["s", "simple", "singles", "par"]) || pick(src?.special, ["s", "simple", "singles", "par"]),
                d: pick(src, ["d", "double", "doubles", "bogey"]) || pick(src?.special, ["d", "double", "doubles", "bogey"]),
                t: pick(src, ["t", "triple", "triples", "doubleBogey"]) || pick(src?.special, ["t", "triple", "triples", "doubleBogey"]),
                miss: pick(src, ["miss", "m", "misses"]) || pick(src?.special, ["miss", "m", "misses"]),
                bull: pick(src, ["bull", "b"]) || pick(src?.special, ["bull", "b"]),
                dbull: pick(src, ["dbull", "dBull", "doubleBull", "db"]) || pick(src?.special, ["dbull", "dBull", "doubleBull", "db"]),
                turns: pick(src, ["turns", "tours"]),
                hit1: pick(src, ["hit1", "hits1", "firstHits", "p1"]),
                hit2: pick(src, ["hit2", "hits2", "secondHits", "p2"]),
                hit3: pick(src, ["hit3", "hits3", "thirdHits", "p3"]),
                holesWon: holesWonFinal,
                holes2nd: holes2ndFinal,
                holes3rd: holes3rdFinal,
                holesPlayed: holesPlayedFinal,
                darts,
                total,
              };
            };

            const agg = finished.reduce((acc: GolfAgg, m: any) => {
              const st = extractPlayerGolfStats(m);
              (Object.keys(acc) as (keyof GolfAgg)[]).forEach((k) => {
                acc[k] += st[k] || 0;
              });
              return acc;
            }, { ...zero });

            const totalNums = finished
              .map((m: any) => extractPlayerGolfStats(m).total)
              .filter((n: number) => Number.isFinite(n) && n > 0);

            const bestTotal = totalNums.length ? Math.min(...totalNums) : null;
            const totalAvg = totalNums.length ? Math.round((totalNums.reduce((a, b) => a + b, 0) / totalNums.length) * 10) / 10 : null;

            const hitsTotal = agg.s + agg.d + agg.t + agg.bull + agg.dbull + agg.miss;
            const hitOnlyTotal = agg.s + agg.d + agg.t + agg.bull + agg.dbull;
            const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);
            return (
              <>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                    gap: 12,
                  }}
                >
                  <div style={box}>
                    <div style={label}>Parties terminées</div>
                    <div style={value}>{finished.length}</div>
                  </div>
                  <div style={box}>
                    <div style={label}>Parties en cours</div>
                    <div style={value}>{inprog.length}</div>
                  </div>
                  <div style={box}>
                    <div style={label}>Meilleur total</div>
                    <div style={value}>{bestTotal ?? "—"}</div>
                  </div>
                  <div style={box}>
                    <div style={label}>Total moyen</div>
                    <div style={value}>{totalAvg ?? "—"}</div>
                  </div>

                  <div style={box}>
                    <div style={label}>Simple</div>
                    <div style={value}>{agg.s}</div>
                    <div style={sub}>Par</div>
                  </div>
                  <div style={box}>
                    <div style={label}>Double</div>
                    <div style={value}>{agg.d}</div>
                    <div style={sub}>Bogey</div>
                  </div>
                  <div style={box}>
                    <div style={label}>Triple</div>
                    <div style={value}>{agg.t}</div>
                    <div style={sub}>Double Bogey</div>
                  </div>
                  <div style={box}>
                    <div style={label}>Miss</div>
                    <div style={value}>{agg.miss}</div>
                    <div style={sub}>{hitsTotal ? `${pct(agg.miss, hitsTotal)}%` : "—"}</div>
                  </div>

                  <div style={box}>
                    <div style={label}>BULL25</div>
                    <div style={value}>{agg.bull}</div>
                    <div style={sub}>Birdie</div>
                  </div>
                  <div style={box}>
                    <div style={label}>BULL50</div>
                    <div style={value}>{agg.dbull}</div>
                    <div style={sub}>Eagle</div>
                  </div>

                  <div style={box}>
                    <div style={label}>%1st</div>
                    <div style={value}>{agg.holesPlayed ? `${pct(agg.holesWon, agg.holesPlayed)}%` : "—"}</div>
                    <div style={sub}>Trous gagnés</div>
                  </div>
                  <div style={box}>
                    <div style={label}>%2nd</div>
                    <div style={value}>{agg.holesPlayed ? `${pct(agg.holes2nd, agg.holesPlayed)}%` : "—"}</div>
                    <div style={sub}>2e place</div>
                  </div>
                  <div style={box}>
                    <div style={label}>%3rd</div>
                    <div style={value}>{agg.holesPlayed ? `${pct(agg.holes3rd, agg.holesPlayed)}%` : "—"}</div>
                    <div style={sub}>3e place</div>
                  </div>
                  <div style={box}>
                    <div style={label}>Tours</div>
                    <div style={value}>{agg.turns}</div>
                    <div style={sub}>Volées</div>
                  </div>
                </div>

                <div
                  style={{
                    marginTop: 12,
                    padding: 12,
                    borderRadius: 14,
                    border: "1px solid rgba(255,255,255,0.10)",
                    background: "linear-gradient(180deg, rgba(255,255,255,0.05), rgba(0,0,0,0.18))",
                  }}
                >
                  <div style={{ fontSize: 12, opacity: 0.85, marginBottom: 8 }}>Répartition des hits</div>
                  {[
                    { k: "DBULL (Eagle)", v: agg.dbull },
                    { k: "BULL (Birdie)", v: agg.bull },
                    { k: "Triple (Double Bogey)", v: agg.t },
                    { k: "Double (Bogey)", v: agg.d },
                    { k: "Simple (Par)", v: agg.s },
                    { k: "Miss", v: agg.miss },
                  ].map((row) => {
                    const p = hitsTotal ? Math.round((row.v / hitsTotal) * 100) : 0;
                    return (
                      <div
                        key={row.k}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "140px 1fr 44px",
                          alignItems: "center",
                          gap: 10,
                          marginTop: 6,
                        }}
                      >
                        <div style={{ fontSize: 12, opacity: 0.8, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{row.k}</div>
                        <div
                          style={{
                            height: 10,
                            borderRadius: 999,
                            background: "rgba(255,255,255,0.10)",
                            overflow: "hidden",
                            border: "1px solid rgba(255,255,255,0.08)",
                          }}
                        >
                          <div
                            style={{
                              height: "100%",
                              width: hitsTotal ? `${p}%` : "0%",
                              background: "linear-gradient(90deg, rgba(120,255,230,0.55), rgba(255,180,80,0.55))",
                            }}
                          />
                        </div>
                        <div style={{ fontSize: 12, textAlign: "right", opacity: 0.85 }}>{hitsTotal ? `${p}%` : "—"}</div>
                      </div>
                    );
                  })}
                </div>
              </>
            );
          })()}
                </div>
              </div>
            )}


            {currentMode === "cargo" && selectedPlayer && (
              <div style={card}>
                <div style={{ padding: 12 }}>
                  <React.Suspense fallback={<div style={{ color: T.text70, padding: 18 }}>Chargement des statistiques CARGO…</div>}>
                    <CargoStatsTabFull records={detailRecords} playerId={selectedPlayer.id} playerName={selectedPlayer.name} />
                  </React.Suspense>
                </div>
              </div>
            )}

            {currentMode === "ocean_control" && (
              <div style={card}>
                {selectedPlayer ? (
                  <React.Suspense fallback={<LazyFallback label="Chargement OCEAN CONTROL…" />}>
                    <OceanControlStatsTabFull records={detailRecords as any[]} playerId={selectedPlayer.id} playerName={selectedPlayer.name} />
                  </React.Suspense>
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>Sélectionne un joueur pour afficher ses statistiques OCEAN CONTROL.</div>
                )}
              </div>
            )}

            {currentMode === "football" && (
              <div style={card}>
                {selectedPlayer ? (
                  <React.Suspense fallback={<LazyFallback label="Chargement DARTS FOOTBALL…" />}>
                    <FootballStatsTabFull records={detailRecords as any[]} playerId={selectedPlayer.id} playerName={selectedPlayer.name} />
                  </React.Suspense>
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>Sélectionne un joueur pour afficher ses statistiques DARTS FOOTBALL.</div>
                )}
              </div>
            )}

            {currentMode === "batard" && (
              <div style={card}>
                <div style={{ padding: 18 }}>
                  <div style={{ fontWeight: 1000, letterSpacing: 1, color: "#ffd56a", marginBottom: 10 }}>
                    BÂTARD — Stats
                  </div>

                  {!selectedPlayer ? (
                    <div style={{ color: T.text70, fontSize: 13 }}>
                      Sélectionne un joueur pour afficher les stats BÂTARD.
                    </div>
                  ) : !batardStats ? (
                    <div style={{ color: T.text70, fontSize: 13 }}>
                      Chargement des stats…
                    </div>
                  ) : (
                    (() => {
                      const s: any = batardStats;
                      const box = { ...softCard, padding: 14 } as React.CSSProperties;
                      const label = { opacity: 0.85, fontSize: 12 } as React.CSSProperties;
                      const value = { fontSize: 20, fontWeight: 1000 } as React.CSSProperties;

                      const games = N(s.games);
                      const wins = N(s.wins);
                      const winRate = N(s.winRate);
                      const darts = N(s.darts);
                      const avg3 = N(s.avg3);
                      const points = N((s as any).points);
                      const bestVisit = N(s.bestVisit);

                      const fails = N((s as any).fails);
                      const validHits = N((s as any).validHits);
                      const advances = N((s as any).advances);

                      const failsPerGame = games ? fails / games : 0;
                      const hitsPerDart = darts ? validHits / darts : 0;

                      return (
                        <>
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                            <div style={box}>
                              <div style={label}>Parties</div>
                              <div style={value}>{games}</div>
                            </div>
                            <div style={box}>
                              <div style={label}>Victoires</div>
                              <div style={value}>{wins}</div>
                            </div>

                            <div style={box}>
                              <div style={label}>WinRate</div>
                              <div style={value}>{games ? `${Math.round(winRate * 100)}%` : "—"}</div>
                            </div>
                            <div style={box}>
                              <div style={label}>AVG3D</div>
                              <div style={value}>{avg3 ? Math.round(avg3 * 10) / 10 : "—"}</div>
                            </div>

                            <div style={box}>
                              <div style={label}>Darts</div>
                              <div style={value}>{darts}</div>
                            </div>
                            <div style={box}>
                              <div style={label}>Points</div>
                              <div style={value}>{points}</div>
                            </div>

                            <div style={box}>
                              <div style={label}>Best Visit</div>
                              <div style={value}>{bestVisit || "—"}</div>
                            </div>
                            <div style={box}>
                              <div style={label}>Valid hits</div>
                              <div style={value}>{validHits}</div>
                              <div style={{ opacity: 0.75, fontSize: 11 }}>
                                {darts ? `${Math.round(hitsPerDart * 100)}% / dart` : "—"}
                              </div>
                            </div>

                            <div style={box}>
                              <div style={label}>Fails</div>
                              <div style={value}>{fails}</div>
                              <div style={{ opacity: 0.75, fontSize: 11 }}>
                                {games ? `${Math.round(failsPerGame * 10) / 10} / match` : "—"}
                              </div>
                            </div>
                            <div style={box}>
                              <div style={label}>Advances</div>
                              <div style={value}>{advances}</div>
                            </div>
                          </div>

                          <div style={{ marginTop: 10, color: T.text70, fontSize: 12, lineHeight: 1.35 }}>
                            Basé sur <b>BatardConfig</b> : progression via <b>valid hits</b> et pénalités via <b>failPolicy</b>.
                          </div>
                        </>
                      );
                    })()
                  )}
                </div>
              </div>
            )}


            {(currentMode === "top_10" || currentMode === "tic_tac_toe") && (
              <div style={card}>
                {selectedPlayer ? <React.Suspense fallback={<LazyFallback label="Chargement des statistiques…" />}>
                  <Top10MorpionStatsTab records={detailRecords as any[]} playerId={selectedPlayer.id} mode={currentMode} />
                </React.Suspense> : <div style={{ color: T.text70, fontSize: 13 }}>Sélectionne un joueur pour afficher ses statistiques.</div>}
              </div>
            )}

            {currentMode === "five_lives" && (
              <div style={card}>
                {selectedPlayer ? (
                  <React.Suspense fallback={<LazyFallback label="Chargement Les 5 vies…" />}>
                    <FiveLivesStatsTabFull
                      records={detailRecords as any[]}
                      playerId={selectedPlayer.id}
                      playerName={selectedPlayer.name || selectedPlayer.displayName || selectedPlayer.nickname || null}
                    />
                  </React.Suspense>
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>
                    Sélectionne un joueur pour afficher les statistiques Les 5 vies.
                  </div>
                )}
              </div>
            )}

            {currentMode === "gros_6" && (
              <div style={card}>
                {selectedPlayer ? (
                  <React.Suspense fallback={<LazyFallback label="Chargement GROS 6…" />}>
                    <Gros6StatsTabFull records={detailRecords as any[]} playerId={selectedPlayer.id} />
                  </React.Suspense>
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>Sélectionne un joueur pour afficher les statistiques GROS 6.</div>
                )}
              </div>
            )}

{currentMode === "bobs_27" && (
              <div style={card}>
                {selectedPlayer ? (
                  <React.Suspense fallback={<LazyFallback label="Chargement BOB’S 27…" />}>
                    <Bobs27StatsTabFull
                      records={detailRecords as any[]}
                      playerId={selectedPlayer.id}
                      playerName={selectedPlayer.name}
                    />
                  </React.Suspense>
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>
                    Sélectionne un joueur pour afficher ses statistiques BOB’S 27.
                  </div>
                )}
              </div>
            )}

{currentMode === "bowling" && (
              <div style={card}>
                {selectedPlayer ? (
                  <React.Suspense fallback={<LazyFallback label="Chargement BOWLING…" />}>
                    <BowlingStatsTabFull
                      records={detailRecords as any[]}
                      playerId={selectedPlayer.id}
                      playerName={selectedPlayer.name}
                    />
                  </React.Suspense>
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>
                    Sélectionne un joueur pour afficher ses statistiques BOWLING.
                  </div>
                )}
              </div>
            )}

{(currentMode === "halve_it" || currentMode === "split_score") && (
              <div style={card}>
                {selectedPlayer ? (
                  <React.Suspense fallback={<LazyFallback label={`Chargement ${currentModeLabel}…`} />}>
                    <HalveItStatsTabFull
                      mode={currentMode === "split_score" ? "split_score" : "halve_it"}
                      records={detailRecords as any[]}
                      playerId={selectedPlayer.id}
                      playerName={selectedPlayer.name}
                    />
                  </React.Suspense>
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>
                    Sélectionne un joueur pour afficher ses statistiques {currentModeLabel}.
                  </div>
                )}
              </div>
            )}

{currentMode === "shooter" && (
              <div style={card}>
                {selectedPlayer ? (
                  <React.Suspense fallback={<LazyFallback label="Chargement SHOOTER…" />}>
                    <ShooterStatsTabFull
                      records={detailRecords as any[]}
                      playerId={selectedPlayer.id}
                      playerName={selectedPlayer.name}
                    />
                  </React.Suspense>
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>
                    Sélectionne un joueur pour afficher ses statistiques SHOOTER.
                  </div>
                )}
              </div>
            )}

{currentMode === "darts_racer" && (
              <div style={card}>
                {selectedPlayer ? (
                  <React.Suspense fallback={<LazyFallback label="Chargement DARTS RACER…" />}>
                    <DartsRacerStatsTabFull
                      records={detailRecords as any[]}
                      playerId={selectedPlayer.id}
                      playerName={selectedPlayer.name}
                    />
                  </React.Suspense>
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>
                    Sélectionne un joueur pour afficher ses statistiques DARTS RACER.
                  </div>
                )}
              </div>
            )}

{currentMode === "darts_poker" && (
              <div style={card}>
                {selectedPlayer ? (
                  <React.Suspense fallback={<LazyFallback label="Chargement DARTS POKER…" />}>
                    <DartsPokerStatsTabFull
                      records={detailRecords as any[]}
                      playerId={selectedPlayer.id}
                      playerName={selectedPlayer.name}
                    />
                  </React.Suspense>
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>
                    Sélectionne un joueur pour afficher ses statistiques DARTS POKER.
                  </div>
                )}
              </div>
            )}

{currentMode === "prisoner" && (
              <div style={card}>
                {selectedPlayer ? (
                  <React.Suspense fallback={<LazyFallback label="Chargement PRISONER…" />}>
                    <PrisonerStatsTabFull
                      records={detailRecords as any[]}
                      playerId={selectedPlayer.id}
                      playerName={selectedPlayer.name}
                    />
                  </React.Suspense>
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>
                    Sélectionne un joueur pour afficher ses statistiques PRISONER.
                  </div>
                )}
              </div>
            )}

{currentMode === "loterie" && (
              <div style={card}>
                {selectedPlayer ? (
                  <React.Suspense fallback={<LazyFallback label="Chargement LOTERIE…" />}>
                    <LoterieStatsTabFull
                      records={detailRecords as any[]}
                      playerId={selectedPlayer.id}
                      playerName={selectedPlayer.name}
                    />
                  </React.Suspense>
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>
                    Sélectionne un joueur pour afficher ses statistiques LOTERIE.
                  </div>
                )}
              </div>
            )}

{currentMode === "capital" && (
              <div style={card}>
                {selectedPlayer ? (
                  <React.Suspense fallback={<LazyFallback label="Chargement CAPITAL…" />}>
                    <CapitalStatsTabFull
                      records={detailRecords as any[]}
                      playerId={selectedPlayer.id}
                      playerName={selectedPlayer.name}
                    />
                  </React.Suspense>
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>
                    Sélectionne un joueur pour afficher ses statistiques CAPITAL.
                  </div>
                )}
              </div>
            )}

{currentMode === "crados" && (
              <div style={card}>
                {selectedPlayer ? (
                  <CradosStatsTabFull
                    records={detailRecords as any[]}
                    playerId={selectedPlayer.id}
                    playerName={selectedPlayer.name}
                  />
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>
                    Sélectionne un joueur pour afficher ses statistiques CRADOS détaillées.
                  </div>
                )}
              </div>
            )}

{["fifty_one_by_five", "looper", "call_three", "steeplechase"].includes(String(currentMode)) && (
              <div style={card}>
                {selectedPlayer ? (
                  <React.Suspense fallback={<LazyFallback label={`Chargement ${currentModeLabel}…`} />}>
                    <NewFourDartsStatsTabFull
                      records={detailRecords as any[]}
                      playerId={selectedPlayer.id}
                      playerName={selectedPlayer.name}
                      mode={currentMode as any}
                    />
                  </React.Suspense>
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>
                    Sélectionne un joueur pour afficher les statistiques {currentModeLabel} détaillées.
                  </div>
                )}
              </div>
            )}

{["castle", "gotcha", "hare_hounds", "pendu", "menteur"].includes(String(currentMode)) && (
              <div style={card}>
                {selectedPlayer ? (
                  <PartyModesStatsTabFull
                    records={detailRecords as any[]}
                    playerId={selectedPlayer.id}
                    playerName={selectedPlayer.name}
                    mode={currentMode as any}
                  />
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>
                    Sélectionne un joueur pour afficher ses statistiques {currentModeLabel} détaillées.
                  </div>
                )}
              </div>
            )}

{currentMode === "scram" && (
              <div style={card}>
                {selectedPlayer ? (
                  <React.Suspense fallback={<LazyFallback label="Chargement SCRAM…" />}>
                    <ScramStatsTabFull
                      records={detailRecords as any[]}
                      playerId={selectedPlayer.id}
                    />
                  </React.Suspense>
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>
                    Sélectionne un joueur pour afficher ses statistiques SCRAM.
                  </div>
                )}
              </div>
            )}

{currentMode === "attrape_moi" && (
              <div style={card}>
                {selectedPlayer ? (
                  <React.Suspense fallback={<LazyFallback label="Chargement ATTRAPE-MOI…" />}>
                    <AttrapeMoiStatsTabFull
                      records={detailRecords as any[]}
                      playerId={selectedPlayer.id}
                    />
                  </React.Suspense>
                ) : (
                  <div style={{ color: T.text70, fontSize: 13 }}>
                    Sélectionne un joueur pour afficher les statistiques ATTRAPE-MOI.
                  </div>
                )}
              </div>
            )}

            {["battle_royale", "warfare", "baseball", "president"].includes(String(currentMode)) && (
              <div style={card}>
                <div style={{ padding: 18 }}>
                  <div style={{ fontWeight: 1000, letterSpacing: 1, color: "#ffd56a", marginBottom: 10 }}>
                    {currentModeLabel} — Stats
                  </div>
                  {!selectedPlayer ? (
                    <div style={{ color: T.text70, fontSize: 13 }}>Sélectionne un joueur pour afficher ces stats.</div>
                  ) : (() => {
                    const aliases: Record<string, string[]> = {
                      battle_royale: ["battle_royale", "battle royale", "battle", "royale"],
                      warfare: ["warfare"],
                      five_lives: ["five_lives", "five lives", "5 vies", "cinq vies"],
                      gros_6: ["gros_6", "gros 6", "gros6", "big_6", "big 6", "big6"],
                      scram: ["scram"],
                      baseball: ["baseball", "baseball darts"],
                      attrape_moi: ["attrape_moi", "attrape moi", "attrape-moi", "attrapemoi", "catch me", "catchme"],
                      president: ["president", "président"],
                      bobs_27: ["bobs_27", "bobs27", "bob's 27", "bob’s 27"],
                      bowling: ["bowling"],
                      halve_it: ["halve_it", "halve-it", "halve it", "half-it"],
                      split_score: ["split_score", "split score"],
                      shooter: ["shooter"],
                      darts_racer: ["darts_racer", "darts racer", "dartsracer", "mario_kart"],
                      darts_poker: ["darts_poker", "darts poker", "dartspoker"],
                      pendu: ["pendu", "hangman"],
                      menteur: ["menteur", "liar", "bluff"],
                      crados: ["crados", "crado", "slime"],
                      fifty_one_by_five: ["fifty_one_by_five", "51 by 5", "51_by_5", "51by5"],
                      looper: ["looper", "loopy", "loops"],
                      call_three: ["call_three", "call three", "callthree"],
                      steeplechase: ["steeplechase", "steeple chase"],
                      ocean_control: ["ocean_control", "ocean control"],
                      football: ["football", "darts football", "football_darts"],
                      prisoner: ["prisoner"],
                      capital: ["capital"],
                      batard: ["batard", "bâtard", "bastard"],
                      territories: ["territories", "territoires", "territory", "territ"],
                      darts_firefighter: ["darts_firefighter", "darts firefighter", "firefighter"],
                      spider: ["spider"],
                    };
                    const pid = String(selectedPlayer.id);
                    const modeAliases = aliases[String(currentMode)] || [String(currentMode)];
                    const rows = (detailRecords || []).filter((r: any) => {
                      const blob = [r?.kind, r?.mode, r?.game, r?.variantId, r?.summary?.mode, r?.payload?.kind, r?.payload?.mode, r?.payload?.originalMode, r?.payload?.variantId, r?.payload?.summary?.mode]
                        .filter(Boolean).map((x: any) => lc(x)).join(" ");
                      if (!modeAliases.some((a) => blob.includes(a))) return false;
                      const pools = [
                        r?.players, r?.summary?.players, r?.summary?.perPlayer,
                        r?.payload?.players, r?.payload?.stats?.players, r?.payload?.summary?.players, r?.payload?.summary?.perPlayer,
                        r?.payload?.stateSnapshot?.players, r?.payload?.stateSnapshot?.statsByPlayer,
                        r?.resume?.state?.players, r?.resume?.state?.statsByPlayer,
                      ];
                      return pools.some((src: any) => toArrLoc<any>(src).some((pl: any) => String(pl?.id || pl?.playerId || pl?.profileId || "") === pid));
                    });
                    const playerRows = rows.map((r: any) => {
                      const pools = [
                        r?.payload?.stats?.players, r?.summary?.perPlayer, r?.payload?.summary?.perPlayer,
                        r?.payload?.stateSnapshot?.statsByPlayer, r?.resume?.state?.statsByPlayer,
                        r?.payload?.players, r?.summary?.players, r?.players,
                      ];
                      for (const src of pools) {
                        const arr = toArrLoc<any>(src);
                        const hit = arr.find((pl: any) => String(pl?.id || pl?.playerId || pl?.profileId || "") === pid);
                        if (hit) return { rec: r, pl: hit };
                      }
                      return { rec: r, pl: null };
                    }).filter((x: any) => x.pl);
                    const games = rows.length;
                    const wins = playerRows.filter(({ rec, pl }: any) =>
                      pl?.win === true || pl?.winner === true ||
                      String(rec?.winnerId || rec?.summary?.winnerId || rec?.payload?.winnerId || rec?.payload?.stateSnapshot?.winnerId || rec?.resume?.state?.winnerId || "") === pid
                    ).length;
                    const sum = (key: string) => playerRows.reduce((a: number, x: any) => a + (Number(x.pl?.[key] ?? 0) || 0), 0);
                    const darts = sum("dartsThrown") || sum("darts") || sum("totalThrows");
                    const points = sum("points") || sum("score") || sum("totalScore");
                    const bestVisit = playerRows.reduce((a: number, x: any) => Math.max(a, Number(x.pl?.bestVisit ?? x.pl?.bestAction ?? x.pl?.validHits ?? x.pl?.captures ?? x.pl?.kills ?? 0) || 0), 0);
                    const validHits = sum("validHits") || sum("hitsTotal") || sum("success") || sum("successes");
                    const fails = sum("fails") || sum("misses") || sum("penalties");
                    const captures = sum("captures") || sum("territories") || sum("owned");
                    const steals = sum("steals") || sum("stolen");
                    const kills = sum("kills") || sum("eliminations");
                    const friendlyKills = sum("friendlyKills") || sum("friendlyFire") || sum("teamKills");
                    const livesLeft = sum("livesLeft") || sum("remainingLives") || sum("lives");
                    const lostLives = sum("lostLives") || sum("damageTaken") || sum("deaths");
                    const advances = sum("advances");
                    const visits = sum("visits") || sum("turns") || sum("rounds");
                    const targetsFaced = sum("targetsFaced");
                    const successfulVisits = sum("successfulVisits") || sum("successes");
                    const failedVisits = sum("failedVisits") || sum("fails");
                    const singles = sum("singles");
                    const doubles = sum("doubles");
                    const triples = sum("triples");
                    const bulls = sum("bulls");
                    const dbulls = sum("dbulls");
                    const misses = sum("misses");
                    // StatsHub mode detail: `hits` was referenced below (CALL THREE / STEEPLECHASE / LOOPER)
                    // without ever being declared in this render scope. Build a resilient aggregate from the
                    // per-mode counters already normalised above, with a fallback to S/D/T/Bull/DBull.
                    const hits = validHits || sum("hits") || sum("hitCount") || (singles + doubles + triples + bulls + dbulls);
                    const marks = sum("marks") || sum("totalMarks") || sum("marksTotal");
                    const closes = sum("closed") || sum("closes") || sum("closedNumbers");
                    const scoringHits = sum("scoringHits");
                    const blockedDarts = sum("blockedDarts");
                    const wastedDarts = sum("wastedDarts");
                    const stopperVisits = sum("stopperVisits");
                    const scorerVisits = sum("scorerVisits");
                    const marksPerRound = darts ? (marks / darts) * 3 : 0;
                    const bestMargin = playerRows.reduce((a: number, x: any) => Math.max(a, Number(x.pl?.bestMargin ?? 0) || 0), 0);
                    const setsWon = sum("setsWon") || sum("setWins");
                    const legsWon = sum("legsWon") || sum("manchesWon");
                    const runnerLegWins = sum("runnerLegWins");
                    const chaserLegWins = sum("chaserLegWins");
                    const captureCredits = sum("captureCredits");
                    const escapeCredits = sum("escapeCredits");
                    const runnerPoints = sum("runnerPoints");
                    const chaserPoints = sum("chaserPoints");
                    const runnerDarts = sum("runnerDarts");
                    const chaserDarts = sum("chaserDarts");
                    const runnerAvg3 = runnerDarts ? (runnerPoints / runnerDarts) * 3 : 0;
                    const chaserAvg3 = chaserDarts ? (chaserPoints / chaserDarts) * 3 : 0;
                    const fastestCaptureRound = playerRows.reduce((best: number | null, x: any) => { const n = Number(x.pl?.fastestCaptureRound); return Number.isFinite(n) && n > 0 ? (best == null ? n : Math.min(best, n)) : best; }, null);
                    const maxRunnerLead = playerRows.reduce((best: number, x: any) => Math.max(best, Number(x.pl?.maxRunnerLead ?? 0) || 0), 0);
                    const powerPoints = sum("powerPoints") || points;
                    const presidentCount = sum("president");
                    const vicePresidentCount = sum("vicePresident");
                    const citizenCount = sum("citizen");
                    const viceTrouDuCulCount = sum("viceTrouDuCul");
                    const trouDuCulCount = sum("trouDuCul");
                    const cardsPlayed = sum("cardsPlayed");
                    const successfulPlays = sum("successfulPlays");
                    const failedPlaysPresident = sum("failedPlays");
                    const pairsPlayed = sum("pairsPlayed");
                    const triplesPlayedPresident = sum("triplesPlayed");
                    const tricksWonPresident = sum("tricksWon");
                    const taxesGiven = sum("taxesGiven");
                    const taxesReceived = sum("taxesReceived");
                    const coupEtats = sum("coupEtats");
                    const revolutions = sum("revolutions");
                    const presidentAttempts = successfulPlays + failedPlaysPresident;
                    const presidentSuccessRate = presidentAttempts ? Math.round((successfulPlays / presidentAttempts) * 1000) / 10 : 0;
                    const avgRankPresident = playerRows.length ? playerRows.reduce((a: number, x: any) => a + (Number(x.pl?.avgRank ?? 0) || 0), 0) / playerRows.length : 0;
                    const averageVisit = visits ? points / visits : 0;
                    const objectiveRate = targetsFaced ? Math.round((successfulVisits / targetsFaced) * 1000) / 10 : 0;
                    const challengesSet = sum("challengesSet");
                    const challengesPassed = sum("challengesPassed");
                    const challengesFailed = sum("challengesFailed");
                    const errorsTaken = sum("errorsTaken") || sum("errors");
                    const eliminationsParty = sum("eliminations");
                    const raisesParty = sum("raises");
                    const liarCalls = sum("liarCalls") || sum("calls");
                    const contractsProven = sum("contractsProven") || sum("proofs");
                    const liesCaught = sum("liesCaught");
                    const livesLostParty = sum("livesLost") || sum("lostLives");
                    const layersPlaced = sum("layersPlaced");
                    const sectorsClaimed = sum("sectorsClaimed") || sum("sectors");
                    const sectorsStolen = sum("sectorsStolen") || sum("steals");
                    const dirtTaken = sum("dirtTaken") || sum("dirt");
                    const dirtWashed = sum("dirtWashed") || sum("cleaned");
                    const validVisits51 = sum("validVisits");
                    const invalidVisits51 = sum("invalidVisits");
                    const busts51 = sum("busts");
                    const rawPoints51 = sum("rawPoints");
                    const quotientPoints51 = sum("quotientPoints");
                    const highestRaw51 = playerRows.reduce((best: number, x: any) => Math.max(best, Number(x.pl?.highestRaw ?? 0) || 0), 0);
                    const looperLifeLosses = sum("lifeLosses");
                    const looperShieldsUsed = sum("shieldsUsed");
                    const looperShieldsEarned = sum("shieldsEarned");
                    const looperTargetsSet = sum("targetsSet");
                    const looperSurvived = sum("loopsSurvived");
                    const callThreePerfect = sum("perfectRounds");
                    const callThreeCallsMade = sum("callsMade");
                    const steepleFences = sum("fencesCleared");
                    const steepleBullFinishes = sum("bullFinishes");
                    const steepleSteps = sum("steps");
                    const partyLegsWon = sum("legsWon");
                    const penduSuccessRate = challengesSet ? Math.round((challengesPassed / challengesSet) * 1000) / 10 : 0;
                    const proofAttempts = visits;
                    const menteurProofRate = proofAttempts ? Math.round((contractsProven / proofAttempts) * 1000) / 10 : 0;
                    const fiftyOneVisitTotal = validVisits51 + invalidVisits51;
                    const fiftyOneValidRate = fiftyOneVisitTotal ? Math.round((validVisits51 / fiftyOneVisitTotal) * 1000) / 10 : 0;
                    const callThreeAccuracy = darts ? Math.round((hits / darts) * 1000) / 10 : 0;
                    const steepleAccuracy = darts ? Math.round((hits / darts) * 1000) / 10 : 0;
                    const looperAccuracy = darts ? Math.round((hits / darts) * 1000) / 10 : 0;
                    const statBox = { ...softCard, padding: 14 } as React.CSSProperties;
                    const label = { opacity: 0.85, fontSize: 12 } as React.CSSProperties;
                    const value = { fontSize: 20, fontWeight: 1000 } as React.CSSProperties;
                    return currentMode === "fifty_one_by_five" ? (
                      <>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                          <div style={statBox}><div style={label}>Parties</div><div style={value}>{games}</div></div>
                          <div style={statBox}><div style={label}>Victoires</div><div style={value}>{wins}</div><div style={{ opacity: .75, fontSize: 11 }}>{games ? `${Math.round((wins / games) * 100)}%` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Points ÷5</div><div style={{ ...value, color: "#ffd34d" }}>{quotientPoints51 || points}</div></div>
                          <div style={statBox}><div style={label}>Volées valides</div><div style={{ ...value, color: "#72efb1" }}>{validVisits51}</div><div style={{ opacity: .75, fontSize: 11 }}>{fiftyOneVisitTotal ? `${fiftyOneValidRate}%` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Volées nulles</div><div style={{ ...value, color: "#ff8a72" }}>{invalidVisits51}</div></div>
                          <div style={statBox}><div style={label}>Busts</div><div style={{ ...value, color: "#ff6b57" }}>{busts51}</div></div>
                          <div style={statBox}><div style={label}>Total brut valide</div><div style={value}>{rawPoints51}</div></div>
                          <div style={statBox}><div style={label}>Meilleure volée brute</div><div style={value}>{highestRaw51 || bestVisit || "—"}</div></div>
                          <div style={statBox}><div style={label}>Manches gagnées</div><div style={value}>{partyLegsWon}</div></div>
                          <div style={statBox}><div style={label}>Fléchettes</div><div style={value}>{darts}</div></div>
                        </div>
                        <div style={{ marginTop: 10, color: T.text70, fontSize: 12, lineHeight: 1.35 }}>Statistiques cumulées 51 BY 5 : qualité des volées divisibles par 5, busts, score brut et progression.</div>
                      </>
                    ) : currentMode === "looper" ? (
                      <>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                          <div style={statBox}><div style={label}>Parties</div><div style={value}>{games}</div></div>
                          <div style={statBox}><div style={label}>Victoires</div><div style={value}>{wins}</div><div style={{ opacity: .75, fontSize: 11 }}>{games ? `${Math.round((wins / games) * 100)}%` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Boucles sauvées</div><div style={{ ...value, color: "#8ff7ff" }}>{looperSurvived}</div></div>
                          <div style={statBox}><div style={label}>Cibles posées</div><div style={value}>{looperTargetsSet}</div></div>
                          <div style={statBox}><div style={label}>Vies perdues</div><div style={{ ...value, color: "#ff6b77" }}>{looperLifeLosses}</div></div>
                          <div style={statBox}><div style={label}>Boucliers gagnés</div><div style={{ ...value, color: "#72efb1" }}>{looperShieldsEarned}</div></div>
                          <div style={statBox}><div style={label}>Boucliers utilisés</div><div style={value}>{looperShieldsUsed}</div></div>
                          <div style={statBox}><div style={label}>Précision</div><div style={{ ...value, color: "#72efb1" }}>{darts ? `${looperAccuracy}%` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Manches gagnées</div><div style={value}>{partyLegsWon}</div></div>
                          <div style={statBox}><div style={label}>Fléchettes</div><div style={value}>{darts}</div></div>
                        </div>
                        <div style={{ marginTop: 10, color: T.text70, fontSize: 12, lineHeight: 1.35 }}>Statistiques cumulées LOOPER : survie, cibles imposées, pertes de vies et efficacité.</div>
                      </>
                    ) : currentMode === "call_three" ? (
                      <>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                          <div style={statBox}><div style={label}>Parties</div><div style={value}>{games}</div></div>
                          <div style={statBox}><div style={label}>Victoires</div><div style={value}>{wins}</div><div style={{ opacity: .75, fontSize: 11 }}>{games ? `${Math.round((wins / games) * 100)}%` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Points</div><div style={{ ...value, color: "#ffb13b" }}>{points}</div></div>
                          <div style={statBox}><div style={label}>Cibles réussies</div><div style={{ ...value, color: "#72efb1" }}>{hits}</div></div>
                          <div style={statBox}><div style={label}>Full calls</div><div style={value}>{callThreePerfect}</div></div>
                          <div style={statBox}><div style={label}>Appels donnés</div><div style={value}>{callThreeCallsMade}</div></div>
                          <div style={statBox}><div style={label}>Précision</div><div style={{ ...value, color: "#72efb1" }}>{darts ? `${callThreeAccuracy}%` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Volées</div><div style={value}>{visits}</div></div>
                          <div style={statBox}><div style={label}>Manches gagnées</div><div style={value}>{partyLegsWon}</div></div>
                          <div style={statBox}><div style={label}>Fléchettes</div><div style={value}>{darts}</div></div>
                        </div>
                        <div style={{ marginTop: 10, color: T.text70, fontSize: 12, lineHeight: 1.35 }}>Statistiques cumulées CALL THREE : points, cibles appelées réussies, full calls et précision.</div>
                      </>
                    ) : currentMode === "steeplechase" ? (
                      <>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                          <div style={statBox}><div style={label}>Parties</div><div style={value}>{games}</div></div>
                          <div style={statBox}><div style={label}>Victoires</div><div style={value}>{wins}</div><div style={{ opacity: .75, fontSize: 11 }}>{games ? `${Math.round((wins / games) * 100)}%` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Étapes franchies</div><div style={{ ...value, color: "#7dffbd" }}>{steepleSteps}</div></div>
                          <div style={statBox}><div style={label}>Haies franchies</div><div style={{ ...value, color: "#ffb13b" }}>{steepleFences}</div></div>
                          <div style={statBox}><div style={label}>Arrivées Bull</div><div style={value}>{steepleBullFinishes}</div></div>
                          <div style={statBox}><div style={label}>Touches</div><div style={{ ...value, color: "#72efb1" }}>{hits}</div></div>
                          <div style={statBox}><div style={label}>Précision</div><div style={{ ...value, color: "#72efb1" }}>{darts ? `${steepleAccuracy}%` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Volées</div><div style={value}>{visits}</div></div>
                          <div style={statBox}><div style={label}>Manches gagnées</div><div style={value}>{partyLegsWon}</div></div>
                          <div style={statBox}><div style={label}>Fléchettes</div><div style={value}>{darts}</div></div>
                        </div>
                        <div style={{ marginTop: 10, color: T.text70, fontSize: 12, lineHeight: 1.35 }}>Statistiques cumulées STEEPLECHASE : progression sur le parcours, haies, arrivée et précision.</div>
                      </>
                    ) : currentMode === "pendu" ? (
                      <>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                          <div style={statBox}><div style={label}>Parties</div><div style={value}>{games}</div></div>
                          <div style={statBox}><div style={label}>Victoires</div><div style={value}>{wins}</div><div style={{ opacity: .75, fontSize: 11 }}>{games ? `${Math.round((wins / games) * 100)}%` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Défis posés</div><div style={{ ...value, color: "#ffb33f" }}>{challengesSet}</div></div>
                          <div style={statBox}><div style={label}>Défis réussis</div><div style={{ ...value, color: "#72efb1" }}>{challengesPassed}</div><div style={{ opacity: .75, fontSize: 11 }}>{challengesSet ? `${penduSuccessRate}%` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Défis ratés</div><div style={{ ...value, color: "#ff8a72" }}>{challengesFailed}</div></div>
                          <div style={statBox}><div style={label}>Erreurs prises</div><div style={{ ...value, color: "#ff6b57" }}>{errorsTaken}</div></div>
                          <div style={statBox}><div style={label}>Éliminations</div><div style={value}>{eliminationsParty}</div></div>
                          <div style={statBox}><div style={label}>Manches gagnées</div><div style={value}>{partyLegsWon}</div></div>
                          <div style={statBox}><div style={label}>Meilleure volée</div><div style={value}>{bestVisit || "—"}</div></div>
                          <div style={statBox}><div style={label}>Fléchettes</div><div style={value}>{darts}</div></div>
                        </div>
                        <div style={{ marginTop: 10, color: T.text70, fontSize: 12, lineHeight: 1.35 }}>Statistiques cumulées PENDU : défis créés/reproduits, réussite, erreurs et éliminations.</div>
                      </>
                    ) : currentMode === "menteur" ? (
                      <>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                          <div style={statBox}><div style={label}>Parties</div><div style={value}>{games}</div></div>
                          <div style={statBox}><div style={label}>Victoires</div><div style={value}>{wins}</div><div style={{ opacity: .75, fontSize: 11 }}>{games ? `${Math.round((wins / games) * 100)}%` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Enchères</div><div style={{ ...value, color: "#ffbf37" }}>{raisesParty}</div></div>
                          <div style={statBox}><div style={label}>Appels MENTEUR !</div><div style={{ ...value, color: "#ff6b57" }}>{liarCalls}</div></div>
                          <div style={statBox}><div style={label}>Contrats prouvés</div><div style={{ ...value, color: "#72efb1" }}>{contractsProven}</div><div style={{ opacity: .75, fontSize: 11 }}>{proofAttempts ? `${menteurProofRate}% des preuves` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Mensonges démasqués</div><div style={value}>{liesCaught}</div></div>
                          <div style={statBox}><div style={label}>Vies perdues</div><div style={{ ...value, color: "#ff6b57" }}>{livesLostParty}</div></div>
                          <div style={statBox}><div style={label}>Manches gagnées</div><div style={value}>{partyLegsWon}</div></div>
                          <div style={statBox}><div style={label}>Meilleure preuve</div><div style={value}>{bestVisit || "—"}</div></div>
                          <div style={statBox}><div style={label}>Fléchettes de preuve</div><div style={value}>{darts}</div></div>
                        </div>
                        <div style={{ marginTop: 10, color: T.text70, fontSize: 12, lineHeight: 1.35 }}>Statistiques cumulées MENTEUR : pression aux enchères, appels, preuves réussies et mensonges démasqués.</div>
                      </>
                    ) : currentMode === "crados" ? (
                      <>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                          <div style={statBox}><div style={label}>Parties</div><div style={value}>{games}</div></div>
                          <div style={statBox}><div style={label}>Victoires</div><div style={value}>{wins}</div><div style={{ opacity: .75, fontSize: 11 }}>{games ? `${Math.round((wins / games) * 100)}%` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Couches posées</div><div style={{ ...value, color: "#b7f247" }}>{layersPlaced}</div></div>
                          <div style={statBox}><div style={label}>Secteurs contaminés</div><div style={{ ...value, color: "#b7f247" }}>{sectorsClaimed}</div></div>
                          <div style={statBox}><div style={label}>Secteurs volés</div><div style={value}>{sectorsStolen}</div></div>
                          <div style={statBox}><div style={label}>Crasse reçue</div><div style={{ ...value, color: "#c99558" }}>{dirtTaken}</div></div>
                          <div style={statBox}><div style={label}>Crasse lavée</div><div style={{ ...value, color: "#72efb1" }}>{dirtWashed}</div></div>
                          <div style={statBox}><div style={label}>Manches gagnées</div><div style={value}>{partyLegsWon}</div></div>
                          <div style={statBox}><div style={label}>Volées</div><div style={value}>{visits}</div></div>
                          <div style={statBox}><div style={label}>Fléchettes</div><div style={value}>{darts}</div></div>
                        </div>
                        <div style={{ marginTop: 10, color: T.text70, fontSize: 12, lineHeight: 1.35 }}>Statistiques cumulées CRADOS : contamination, vols de secteurs, crasse subie et nettoyage au Bull.</div>
                      </>
                    ) : currentMode === "president" ? (
                      <>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                          <div style={statBox}><div style={label}>Parties</div><div style={value}>{games}</div></div>
                          <div style={statBox}><div style={label}>Victoires</div><div style={value}>{wins}</div><div style={{ opacity: .75, fontSize: 11 }}>{games ? `${Math.round((wins / games) * 100)}%` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Points de pouvoir</div><div style={{ ...value, color: "#e9c56c" }}>{powerPoints}</div></div>
                          <div style={statBox}><div style={label}>Rang moyen</div><div style={value}>{avgRankPresident ? avgRankPresident.toFixed(2) : "—"}</div></div>
                          <div style={statBox}><div style={label}>👑 Président</div><div style={{ ...value, color: "#ffd76a" }}>{presidentCount}</div></div>
                          <div style={statBox}><div style={label}>💩 Trou du cul</div><div style={{ ...value, color: "#ff8b9e" }}>{trouDuCulCount}</div></div>
                          <div style={statBox}><div style={label}>Vice-Président</div><div style={value}>{vicePresidentCount}</div></div>
                          <div style={statBox}><div style={label}>Vice-Trou du cul</div><div style={value}>{viceTrouDuCulCount}</div></div>
                          <div style={statBox}><div style={label}>Cartes jouées</div><div style={value}>{cardsPlayed}</div></div>
                          <div style={statBox}><div style={label}>Réussite combinaisons</div><div style={value}>{presidentSuccessRate}%</div><div style={{ opacity: .75, fontSize: 11 }}>{successfulPlays} réussies · {failedPlaysPresident} ratées</div></div>
                          <div style={statBox}><div style={label}>Plis remportés</div><div style={value}>{tricksWonPresident}</div></div>
                          <div style={statBox}><div style={label}>Paires / Brelans</div><div style={value}>{pairsPlayed} / {triplesPlayedPresident}</div></div>
                          <div style={statBox}><div style={label}>Taxes données / reçues</div><div style={value}>{taxesGiven} / {taxesReceived}</div></div>
                          <div style={statBox}><div style={label}>Coups d’État / Révolutions</div><div style={value}>{coupEtats} / {revolutions}</div></div>
                        </div>
                        <div style={{ ...softCard, marginTop: 10, padding: 14 }}>
                          <div style={{ ...label, marginBottom: 9, fontWeight: 950 }}>Répartition des impacts</div>
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
                            {[["Simple", singles], ["Double", doubles], ["Triple", triples], ["Bull", bulls], ["DBull", dbulls], ["Miss", misses]].map(([name, n]: any) => <div key={name} style={{ padding: 9, borderRadius: 12, background: "rgba(255,255,255,.045)", textAlign: "center" }}><div style={{ fontSize: 10, opacity: .72 }}>{name}</div><div style={{ fontWeight: 1000, fontSize: 17 }}>{n}</div></div>)}
                          </div>
                        </div>
                        <div style={{ marginTop: 10, color: T.text70, fontSize: 12, lineHeight: 1.35 }}>Hiérarchie cumulée, précision des combinaisons, plis, taxes et événements du mode Président.</div>
                      </>
                    ) : currentMode === "attrape_moi" ? (
                      <>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                          <div style={statBox}><div style={label}>Parties</div><div style={value}>{games}</div></div>
                          <div style={statBox}><div style={label}>Victoires</div><div style={value}>{wins}</div><div style={{ opacity: .75, fontSize: 11 }}>{games ? `${Math.round((wins / games) * 100)}%` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Sets gagnés</div><div style={value}>{setsWon}</div></div>
                          <div style={statBox}><div style={label}>Manches gagnées</div><div style={value}>{legsWon}</div></div>
                          <div style={statBox}><div style={label}>Victoires comme Fuyard</div><div style={{ ...value, color: "#ff5d9e" }}>{runnerLegWins}</div></div>
                          <div style={statBox}><div style={label}>Victoires comme Chasseur</div><div style={{ ...value, color: "#42d6ff" }}>{chaserLegWins}</div></div>
                          <div style={statBox}><div style={label}>Captures décisives</div><div style={{ ...value, color: "#42d6ff" }}>{captureCredits}</div></div>
                          <div style={statBox}><div style={label}>Évasions</div><div style={{ ...value, color: "#ff5d9e" }}>{escapeCredits}</div></div>
                          <div style={statBox}><div style={label}>AVG/3 Fuyard</div><div style={{ ...value, color: "#ff5d9e" }}>{runnerAvg3.toFixed(1)}</div><div style={{ opacity: .75, fontSize: 11 }}>{runnerPoints} pts</div></div>
                          <div style={statBox}><div style={label}>AVG/3 Chasseur</div><div style={{ ...value, color: "#42d6ff" }}>{chaserAvg3.toFixed(1)}</div><div style={{ opacity: .75, fontSize: 11 }}>{chaserPoints} pts</div></div>
                          <div style={statBox}><div style={label}>Capture la plus rapide</div><div style={value}>{fastestCaptureRound ? `Round ${fastestCaptureRound}` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Distance max en fuite</div><div style={value}>{maxRunnerLead || "—"}</div></div>
                          <div style={statBox}><div style={label}>Meilleure volée</div><div style={value}>{bestVisit || "—"}</div></div>
                          <div style={statBox}><div style={label}>Fléchettes</div><div style={value}>{darts}</div></div>
                        </div>
                        <div style={{ ...softCard, marginTop: 10, padding: 14 }}>
                          <div style={{ ...label, marginBottom: 9, fontWeight: 950 }}>Répartition des impacts</div>
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
                            {[["Simple", singles], ["Double", doubles], ["Triple", triples], ["Bull", bulls], ["DBull", dbulls], ["Miss", misses]].map(([name, n]: any) => <div key={name} style={{ padding: 9, borderRadius: 12, background: "rgba(255,255,255,.045)", textAlign: "center" }}><div style={{ fontSize: 10, opacity: .72 }}>{name}</div><div style={{ fontWeight: 1000, fontSize: 17 }}>{n}</div></div>)}
                          </div>
                        </div>
                        <div style={{ marginTop: 10, color: T.text70, fontSize: 12, lineHeight: 1.35 }}>
                          Comparaison cumulée des performances dans les deux rôles : Fuyard et Chasseur.
                        </div>
                      </>
                    ) : currentMode === "five_lives" ? (
                      <>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                          <div style={statBox}><div style={label}>Parties</div><div style={value}>{games}</div></div>
                          <div style={statBox}><div style={label}>Victoires</div><div style={value}>{wins}</div><div style={{ opacity: .75, fontSize: 11 }}>{games ? `${Math.round((wins / games) * 100)}%` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Volées jouées</div><div style={value}>{visits}</div></div>
                          <div style={statBox}><div style={label}>Moyenne / volée</div><div style={value}>{averageVisit.toFixed(1)}</div></div>
                          <div style={statBox}><div style={label}>Meilleure volée</div><div style={value}>{bestVisit || "—"}</div></div>
                          <div style={statBox}><div style={label}>Objectifs réussis</div><div style={value}>{successfulVisits} / {targetsFaced}</div><div style={{ opacity: .75, fontSize: 11 }}>{objectiveRate}% de réussite</div></div>
                          <div style={statBox}><div style={label}>Échecs / vies perdues</div><div style={value}>{failedVisits} / {lostLives}</div></div>
                          <div style={statBox}><div style={label}>Meilleure marge</div><div style={value}>+{bestMargin}</div></div>
                          <div style={statBox}><div style={label}>Points marqués</div><div style={value}>{points}</div></div>
                          <div style={statBox}><div style={label}>Fléchettes</div><div style={value}>{darts}</div></div>
                        </div>
                        <div style={{ ...softCard, marginTop: 10, padding: 14 }}>
                          <div style={{ ...label, marginBottom: 9, fontWeight: 950 }}>Répartition des impacts</div>
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
                            {[['Simple', singles], ['Double', doubles], ['Triple', triples], ['Bull', bulls], ['DBull', dbulls], ['Miss', misses]].map(([name, n]: any) => <div key={name} style={{ padding: 9, borderRadius: 12, background: "rgba(255,255,255,.045)", textAlign: "center" }}><div style={{ fontSize: 10, opacity: .72 }}>{name}</div><div style={{ fontWeight: 1000, fontSize: 17 }}>{n}</div></div>)}
                          </div>
                        </div>
                        <div style={{ marginTop: 10, color: T.text70, fontSize: 12, lineHeight: 1.35 }}>
                          Données issues des volées Les 5 vies : objectifs affrontés et réussis, marges, vies perdues et zones touchées.
                        </div>
                      </>
                    ) : currentMode === "scram" ? (
                      <>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                          <div style={statBox}><div style={label}>Parties</div><div style={value}>{games}</div></div>
                          <div style={statBox}><div style={label}>Victoires</div><div style={value}>{wins}</div><div style={{ opacity: .75, fontSize: 11 }}>{games ? `${Math.round((wins / games) * 100)}%` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Points marqués</div><div style={value}>{points}</div></div>
                          <div style={statBox}><div style={label}>Marks posées</div><div style={value}>{marks}</div><div style={{ opacity: .75, fontSize: 11 }}>MPR {marksPerRound.toFixed(2)}</div></div>
                          <div style={statBox}><div style={label}>Cibles fermées</div><div style={value}>{closes}</div></div>
                          <div style={statBox}><div style={label}>Meilleure volée</div><div style={value}>{bestVisit || "—"}</div></div>
                          <div style={statBox}><div style={label}>Volées bloqueur</div><div style={value}>{stopperVisits}</div></div>
                          <div style={statBox}><div style={label}>Volées scoreur</div><div style={value}>{scorerVisits}</div></div>
                          <div style={statBox}><div style={label}>Impacts de score</div><div style={value}>{scoringHits}</div></div>
                          <div style={statBox}><div style={label}>Fléchettes bloquées</div><div style={value}>{blockedDarts}</div></div>
                          <div style={statBox}><div style={label}>Fléchettes jouées</div><div style={value}>{darts}</div></div>
                          <div style={statBox}><div style={label}>Hors cible / Miss</div><div style={value}>{wastedDarts} / {misses}</div></div>
                        </div>
                        <div style={{ ...softCard, marginTop: 10, padding: 14 }}>
                          <div style={{ ...label, marginBottom: 9, fontWeight: 950 }}>Répartition des impacts</div>
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
                            {[["Simple", singles], ["Double", doubles], ["Triple", triples], ["Bull", bulls], ["DBull", dbulls], ["Miss", misses]].map(([name, n]: any) => <div key={name} style={{ padding: 9, borderRadius: 12, background: "rgba(255,255,255,.045)", textAlign: "center" }}><div style={{ fontSize: 10, opacity: .72 }}>{name}</div><div style={{ fontWeight: 1000, fontSize: 17 }}>{n}</div></div>)}
                          </div>
                        </div>
                        <div style={{ marginTop: 10, color: T.text70, fontSize: 12, lineHeight: 1.35 }}>
                          Statistiques cumulées sur les deux phases du Scram, avec rôles Bloqueur et Scoreur séparés.
                        </div>
                      </>
                    ) : (
                      <>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                          <div style={statBox}><div style={label}>Parties</div><div style={value}>{games}</div></div>
                          <div style={statBox}><div style={label}>Victoires</div><div style={value}>{wins}</div><div style={{ opacity: .75, fontSize: 11 }}>{games ? `${Math.round((wins / games) * 100)}%` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Darts</div><div style={value}>{darts}</div></div>
                          <div style={statBox}><div style={label}>Points</div><div style={value}>{points}</div></div>
                          <div style={statBox}><div style={label}>Best visit / action</div><div style={value}>{bestVisit || "—"}</div></div>
                          <div style={statBox}><div style={label}>Hits valides</div><div style={value}>{validHits}</div></div>
                          <div style={statBox}><div style={label}>Fails / Miss</div><div style={value}>{fails}</div></div>
                          <div style={statBox}><div style={label}>Progression</div><div style={value}>{advances || captures || kills || validHits || "—"}</div><div style={{ opacity: .75, fontSize: 11 }}>captures/kills/avancées selon le mode</div></div>
                          <div style={statBox}><div style={label}>Captures / Steals</div><div style={value}>{captures || steals ? `${captures} / ${steals}` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Kills / FF</div><div style={value}>{kills || friendlyKills ? `${kills} / ${friendlyKills}` : "—"}</div></div>
                          <div style={statBox}><div style={label}>Vies / vies perdues</div><div style={value}>{livesLeft || lostLives ? `${livesLeft} / ${lostLives}` : "—"}</div></div>
                        </div>
                        <div style={{ marginTop: 10, color: T.text70, fontSize: 12, lineHeight: 1.35 }}>
                          Base commune créée pour ce mode. Les vraies pages détaillées pourront ensuite reprendre ces mêmes champs : players, summary, stats et payload.
                        </div>
                      </>
                    );
                  })()}
                </div>
              </div>
            )}

            {currentMode === "tour_de_l_horloge" && (
              <div style={card}>
                <StatsClockDashboard
                  records={detailRecords as any[]}
                  playerId={selectedPlayer?.id ?? null}
                  playerName={selectedPlayer?.name ?? null}
                />
              </div>
            )}

            {currentMode === "territories" && (
              <div style={card}>
                <React.Suspense fallback={<LazyFallback label="Chargement Territories…" />}>
                  <StatsTerritoriesTab embedded playerId={selectedPlayer?.id} playerName={selectedPlayer?.name} />
                </React.Suspense>
              </div>
            )}

            {currentMode === "darts_firefighter" && (
              <div style={card}>
                <React.Suspense fallback={<LazyFallback label="Chargement DARTS FIREFIGHTER…" />}>
                  <StatsDartsFirefighterTab embedded playerId={selectedPlayer?.id} playerName={selectedPlayer?.name} />
                </React.Suspense>
              </div>
            )}

            {currentMode === "spider" && (
              <div style={card}>
                <SpiderHistoryPanel records={detailRecords as any[]} playerId={String(effectiveProfileId || selectedPlayer?.id || "")} english={lang !== "fr"} />
              </div>
            )}

            {currentMode === "leaderboards" && (
              <div style={card}>
                <React.Suspense fallback={<LazyFallback label="Chargement Classements…" />}>
                  <StatsLeaderboardsTab
                    records={(isMolkkySport ? records.filter((r: any) => isMolkkyRecord(r)) : records) as any}
                    profiles={effectiveStoreProfiles as any}
                    sportOverride={effectiveSport}
                    go={go}
                  />
                </React.Suspense>
              </div>
            )}

            {currentMode === "history" && (
              <div style={card}>
                {isMolkkySport ? (
                  <MolkkyStatsHistoryPage store={store as any} go={go} />
                ) : (
                  <HistoryPage store={store as any} go={go} />
                )}
              </div>
            )}
          </React.Suspense>
          </aside>
        </div>
      </div>
    </div>
      {devModeEnabled && (
        <button
          type="button"
          onClick={() => {
            const next = !showRuntimeDebug;
            setShowRuntimeDebug(next);
            try { localStorage.setItem("dc_stats_runtime_debug", next ? "1" : "0"); } catch {}
          }}
          style={{
            position: "fixed",
            right: 14,
            bottom: 84,
            zIndex: 9999,
            padding: "10px 12px",
            borderRadius: 999,
            border: "1px solid rgba(255,255,255,0.18)",
            background: showRuntimeDebug ? "rgba(255,215,0,0.22)" : "rgba(0,0,0,0.32)",
            color: "#fff",
            backdropFilter: "blur(8px)",
            WebkitBackdropFilter: "blur(8px)",
            boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
          }}
          aria-label={showRuntimeDebug ? "Masquer le debug" : "Afficher le debug"}
          title={showRuntimeDebug ? "Masquer le debug" : "Afficher le debug"}
        >
          🧪
        </button>
      )}

{STATS_DEBUG && dbg && (
  <div
    style={{
      position: "fixed",
      left: 10,
      right: 10,
      bottom: 10,
      zIndex: 9999,
      background: "rgba(0,0,0,0.88)",
      border: `1px solid rgba(255,255,255,0.22)`,
      borderRadius: 14,
      padding: 10,
      fontSize: 12,
      color: "#fff",
      boxShadow: "0 10px 30px rgba(0,0,0,0.6)",
    }}
  >
    <div style={{ fontWeight: 900, marginBottom: 6 }}>🧪 StatsHub Runtime Debug</div>
    <div style={{ opacity: 0.9 }}>
      selectedPlayerId: <b>{dbg.selectedPlayerId || "EMPTY"}</b>
    </div>
    <div style={{ opacity: 0.9 }}>
      activePlayerId: <b>{dbg.activePlayerId || "EMPTY"}</b>
    </div>
    <div style={{ marginTop: 4 }}>
      effectiveProfileId: <b style={{ color: "#FFD36A" }}>{dbg.effectiveProfileId || "EMPTY"}</b>
    </div>
    <div style={{ marginTop: 4, opacity: 0.95 }}>
      cache:{" "}
      <b style={{ color: dbg.cacheOk ? "#7CFF7C" : "#FF6B6B" }}>{dbg.cacheOk ? "OK" : "NULL"}</b>
      {dbg.cacheUpdatedAt ? (
        <>
          {" "}
          • updatedAt <b>{new Date(dbg.cacheUpdatedAt).toLocaleString()}</b>
        </>
      ) : null}
    </div>
    <div style={{ marginTop: 4, opacity: 0.9 }}>
      nmEffective: <b>{dbg.nmCount}</b> matches • samplePlayers <b>{dbg.samplePlayersCount}</b>
    </div>
    <div style={{ marginTop: 4, opacity: 0.9 }}>
      player fields (sample): id=<b>{dbg.fieldCounts.id}</b> • playerId=<b>{dbg.fieldCounts.playerId}</b> • profileId=<b>{dbg.fieldCounts.profileId}</b>
    </div>
    <div style={{ marginTop: 4, opacity: 0.9 }}>
      matches for effectiveProfileId: by_id=<b>{dbg.matchCount.by_id}</b> • by_playerId=<b>{dbg.matchCount.by_playerId}</b> • by_profileId=<b>{dbg.matchCount.by_profileId}</b>
    </div>

    {dbg.keysFound?.length ? (
      <div style={{ marginTop: 6, opacity: 0.75, fontSize: 11, wordBreak: "break-word" }}>
        keys: {dbg.keysFound.join(", ")}
      </div>
    ) : null}

    <div style={{ marginTop: 8, opacity: 0.75, fontSize: 11 }}>
      Astuce: si by_id=0 mais by_playerId&gt;0 (ou by_profileId&gt;0), StatsHub mappe le mauvais champ → stats à 0.
    </div>
  </div>
)}

  </div>
);
}



export { StatsHub };
