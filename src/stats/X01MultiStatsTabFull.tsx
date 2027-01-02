// @ts-nocheck
// ============================================================
// src/components/stats/X01MultiStatsTabFull.tsx
// FULL X01 MULTI stats tab (mode "X01 V3" multi / tous matchs)
// - KPIs X01 multi (défilement)
// - Stats détaillées (global)
// - Sparkline multi-métriques (avg3 / BV / CO / %Hits / %S/D/T)
// - Radar précision (BV / BCO / AVG) via darts reconstruits
// - Hits par segment (S / D / T / MISS)
// - Historique des matchs + modal détail
// - Compatible avec summary.detailedByPlayer de X01PlayV3
// ============================================================

import * as React from "react";
import {BridgeImpactGraph} from "../components/matchConnect/BridgeImpactGraph";
import SparklinePro from "../components/SparklinePro";
import TrainingRadar from "../components/TrainingRadar";
import GoldPill from "../components/GoldPill";
import { History } from "../lib/history";
import { buildX01SamplesForProfileFromRecords, loadX01SamplesForProfile } from "../lib/x01StatsSource";
import { getX01StatsContext, type X01StartScoreKey, type X01VariantKey, type X01OutModeKey } from "../lib/x01StatsContext";
import type { Dart as UIDart } from "../lib/types";
import ProfileAvatar from "../components/ProfileAvatar";
import { idbGet, idbSet } from "../lib/indexedDb";
import { removeDerivedStatsCache, writeDerivedStatsCacheRaw } from "../lib/statsRenderCacheStorage";
import { useLang } from "../contexts/LangContext";
import { computeX01LevelSnapshot, computeX01MultiAgg } from "../lib/x01MultiAgg";
import { listCanonicalX01Sessions } from "../lib/x01CanonicalProjection";
import { resolveCanonicalX01ProfileId, readCanonicalX01IndexV2, ensureCanonicalX01IndexV2 } from "../lib/x01CanonicalIndexStoreV2";
import { selectCanonicalX01ProfileV3 } from "../lib/x01CanonicalSelectorsV3";

// ------ Helpers locaux : classement multi pour un joueur ------

type MultiRankStats = {
  first: number;
  second: number;
  third: number;
  place4: number;
  place5: number;
  place6: number;
  place7: number;
  place8: number;
  place9: number;
  place10plus: number;
};

function makeEmptyMultiRankStats(): MultiRankStats {
  return {
    first: 0,
    second: 0,
    third: 0,
    place4: 0,
    place5: 0,
    place6: 0,
    place7: 0,
    place8: 0,
    place9: 0,
    place10plus: 0,
  };
}

function asArray<T>(v: T | T[] | null | undefined): T[] {
  if (!v) return [];
  return Array.isArray(v) ? v : [v];
}

// Essaie de retrouver le rang du joueur dans un enregistrement de match
function getPlayerRankInRecord(rec: any, playerId: string | null): number | null {
  if (!playerId) return null;
  const pid = String(playerId);

  const candidates =
    asArray<any>(rec.ranks) ||
    asArray<any>(rec.standings) ||
    asArray<any>(rec.leaderboard) ||
    asArray<any>(rec.players);

  if (!candidates.length) return null;

  for (const p of candidates) {
    const idStr = String(
      p.id ?? p.playerId ?? p.profileId ?? p.pid ?? ""
    );
    if (!idStr || idStr !== pid) continue;

    const rawRank = p.rank ?? p.place ?? p.position ?? p.standing ?? null;
    if (rawRank == null) return null;

    const n =
      typeof rawRank === "number"
        ? rawRank
        : parseInt(String(rawRank), 10);

    if (!Number.isFinite(n) || n <= 0) return null;
    return n;
  }

  return null;
}

// Calcule les stats de classement multi (1er / 2e / 3e / 4e→10+)
function computeMultiRankStats(
  records: any[],
  playerId: string | null
): MultiRankStats {
  const stats = makeEmptyMultiRankStats();
  if (!playerId) return stats;

  for (const rec of records) {
    if (!rec) continue;

    // On ne garde que les matchs "multi" (≃ 3 joueurs ou plus)
    const players = asArray<any>(rec.players);
    if (players.length < 3) continue;

    const rank = getPlayerRankInRecord(rec, playerId);
    if (!rank || rank < 1) continue;

    if (rank === 1) stats.first += 1;
    else if (rank === 2) stats.second += 1;
    else if (rank === 3) stats.third += 1;
    else if (rank === 4) stats.place4 += 1;
    else if (rank === 5) stats.place5 += 1;
    else if (rank === 6) stats.place6 += 1;
    else if (rank === 7) stats.place7 += 1;
    else if (rank === 8) stats.place8 += 1;
    else if (rank === 9) stats.place9 += 1;
    else stats.place10plus += 1; // 10e et plus
  }

  return stats;
}

// ---------- Thème local ----------
const T = {
  gold: "#F6C256",
  text: "#FFFFFF",
  text70: "rgba(255,255,255,.70)",
  edge: "rgba(255,255,255,.10)",
  card: "linear-gradient(180deg,rgba(17,18,20,.94),rgba(13,14,17,.92))",
};

const goldNeon: React.CSSProperties = {
  fontSize: 14,
  fontWeight: 900,
  textTransform: "uppercase",
  color: "#F6C256",
  textShadow: "0 0 8px rgba(246,194,86,.9), 0 0 16px rgba(246,194,86,.45)",
  letterSpacing: 0.8,
};

const card: React.CSSProperties = {
  background: T.card,
  border: `1px solid ${T.edge}`,
  borderRadius: 20,
  padding: 16,
  boxShadow: "0 10px 26px rgba(0,0,0,.35)",
  backdropFilter: "blur(10px)",
};

// ---------- Types / helpers ----------

type TimeRange = "all" | "day" | "week" | "month" | "year";
type X01ScoreFilterKey = "all" | X01StartScoreKey;
type X01VariantFilterKey = "all" | Extract<X01VariantKey, "duo" | "multi" | "team">;
type X01OutFilterKey = "all" | Extract<X01OutModeKey, "simple" | "double" | "master">;

/**
 * Ligne de stats = 1 joueur sur 1 match X01
 */
export type X01MultiSession = {
  id: string; // matchId + selectedPlayerId
  matchId: string;
  date: number;
  selectedPlayerId: string;
  playerName: string;
  // 🔥 AJOUT
  profileId?: string | null;

  // 🔥 pour les stats TEAM
  teamId?: string | null;

  darts: number;
  avg3D: number;
  avg1D: number;
  bestVisit: number;
  bestCheckout: number | null;

  hitsS: number;
  hitsD: number;
  hitsT: number;
  miss: number;
  bull: number;
  dBull: number;
  bust: number;

  bySegmentS?: Record<string, number>;
  bySegmentD?: Record<string, number>;
  bySegmentT?: Record<string, number>;

  // ➕ nouveaux champs pour les stats match
  isWin?: boolean;
  legsPlayed?: number;
  legsWon?: number;
  setsPlayed?: number;
  setsWon?: number;
  finishes?: number;
  isTeam?: boolean;

  // ➕ rang du joueur sur le match (multi)
  rank?: number | null;
  scoreLabel?: string | null;
  scoreUnit?: "sets" | "legs" | "match" | null;
  finalScore?: number | null;
  remaining?: number | null;

  // ➕ avatar compressé (si dispo dans History.players)
  avatarDataUrl?: string | null;

  // Contexte X01 : score de départ + variante, pour ne pas fusionner 301/501/701/901 ni Duo/Multi/Team.
  x01StartScore?: X01StartScoreKey | null;
  x01Variant?: X01VariantKey;
  matchVictoryMode?: "best_of" | "first_to";
  x01OutMode?: X01OutModeKey;
};


const X01_MULTI_CACHE_VERSION = 6;
const X01_MULTI_CACHE_PREFIX = "dc_x01_multi_sessions_v6:";
const X01_MULTI_QUICK_CACHE_PREFIX = "dc_x01_multi_quick_v6:";
const X01_MULTI_CACHE_MAX_SYNC_CHARS = 1_250_000;
const X01_MULTI_QUICK_MAX_SYNC_CHARS = 360_000;
const __x01MultiMemoryCache = new Map<string, X01MultiSessionsCache>();

type X01MultiSessionsCache = {
  version: 6;
  profileId: string;
  fingerprint: string;
  updatedAt: number;
  sessions?: X01MultiSession[];
  rows?: any[][];
  avatars?: Record<string, string>;
  quick?: boolean;
};

function x01MultiCacheProfileKey(profileId?: string | null): string {
  return String(profileId || "__all__").trim() || "__all__";
}

function x01MultiCacheKey(profileId?: string | null): string {
  return `${X01_MULTI_CACHE_PREFIX}${x01MultiCacheProfileKey(profileId)}`;
}

function x01MultiQuickCacheKey(profileId?: string | null): string {
  return `${X01_MULTI_QUICK_CACHE_PREFIX}${x01MultiCacheProfileKey(profileId)}`;
}

function safeCachedX01Avatar(value: any): string | null {
  const src = String(value || "").trim();
  if (!src) return null;
  if (src.startsWith("data:image/")) return src.length <= 70_000 ? src : null;
  return src.length <= 4096 ? src : null;
}

function decodeX01QuickRow(row: any[]): X01MultiSession {
  return {
    id: String(row?.[0] || ""),
    matchId: String(row?.[1] || row?.[0] || ""),
    date: Number(row?.[2] || 0) || 0,
    selectedPlayerId: String(row?.[3] || ""),
    playerName: String(row?.[4] || "Joueur"),
    profileId: row?.[5] == null ? undefined : String(row[5]),
    x01StartScore: row?.[6] ?? null,
    x01Variant: row?.[7] ?? "unknown",
    matchVictoryMode: row?.[8] ?? "best_of",
    darts: Number(row?.[9] || 0) || 0,
    avg3D: Number(row?.[10] || 0) || 0,
    avg1D: Number(row?.[11] || 0) || 0,
    bestVisit: Number(row?.[12] || 0) || 0,
    bestCheckout: row?.[13] == null ? null : Number(row[13] || 0),
    hitsS: Number(row?.[14] || 0) || 0,
    hitsD: Number(row?.[15] || 0) || 0,
    hitsT: Number(row?.[16] || 0) || 0,
    miss: Number(row?.[17] || 0) || 0,
    bull: Number(row?.[18] || 0) || 0,
    dBull: Number(row?.[19] || 0) || 0,
    bust: Number(row?.[20] || 0) || 0,
    isWin: row?.[21] === 1,
    legsPlayed: Number(row?.[22] || 0) || 0,
    legsWon: Number(row?.[23] || 0) || 0,
    setsPlayed: Number(row?.[24] || 0) || 0,
    setsWon: Number(row?.[25] || 0) || 0,
    finishes: Number(row?.[26] || 0) || 0,
    isTeam: row?.[27] === 1,
    rank: row?.[28] == null ? null : Number(row[28] || 0) || null,
    scoreLabel: row?.[29] == null ? null : String(row[29]),
    scoreUnit: row?.[30] ?? null,
    finalScore: row?.[31] == null ? null : Number(row[31]),
    remaining: row?.[32] == null ? null : Number(row[32]),
    avatarDataUrl: null,
    x01OutMode: row?.[33] ?? "unknown",
  } as X01MultiSession;
}

function encodeX01QuickRow(row: any): any[] {
  return [
    String(row?.id || ""), String(row?.matchId || row?.id || ""), Number(row?.date || 0) || 0,
    String(row?.selectedPlayerId || row?.profileId || row?.playerId || ""), String(row?.playerName || "Joueur"),
    row?.profileId == null ? null : String(row.profileId), row?.x01StartScore ?? null, row?.x01Variant ?? "unknown",
    row?.matchVictoryMode ?? "best_of", Number(row?.darts || 0) || 0, Number(row?.avg3D || 0) || 0,
    Number(row?.avg1D || 0) || 0, Number(row?.bestVisit || 0) || 0, row?.bestCheckout == null ? null : Number(row.bestCheckout || 0),
    Number(row?.hitsS || 0) || 0, Number(row?.hitsD || 0) || 0, Number(row?.hitsT || 0) || 0, Number(row?.miss || 0) || 0,
    Number(row?.bull || 0) || 0, Number(row?.dBull || 0) || 0, Number(row?.bust || 0) || 0, row?.isWin ? 1 : 0,
    Number(row?.legsPlayed || 0) || 0, Number(row?.legsWon || 0) || 0, Number(row?.setsPlayed || 0) || 0,
    Number(row?.setsWon || 0) || 0, Number(row?.finishes || 0) || 0, row?.isTeam ? 1 : 0,
    row?.rank == null ? null : Number(row.rank || 0) || null, row?.scoreLabel == null ? null : String(row.scoreLabel),
    row?.scoreUnit ?? null, row?.finalScore == null ? null : Number(row.finalScore), row?.remaining == null ? null : Number(row.remaining),
    row?.x01OutMode ?? "unknown",
  ];
}

function restoreCachedX01Sessions(cache: X01MultiSessionsCache | null): X01MultiSessionsCache | null {
  if (!cache || Number(cache.version) !== X01_MULTI_CACHE_VERSION) return null;
  const rawSessions = Array.isArray(cache.sessions)
    ? cache.sessions
    : (Array.isArray(cache.rows) ? cache.rows.map(decodeX01QuickRow) : null);
  if (!Array.isArray(rawSessions)) return null;
  const avatars = cache.avatars && typeof cache.avatars === "object" ? cache.avatars : {};
  return {
    ...cache,
    sessions: rawSessions.map((row: any) => ({
      ...row,
      avatarDataUrl: safeCachedX01Avatar(row?.avatarDataUrl) || safeCachedX01Avatar(avatars[String(row?.selectedPlayerId || row?.profileId || "")]) || null,
    })),
  };
}

function readLocalX01Cache(key: string): X01MultiSessionsCache | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return restoreCachedX01Sessions(JSON.parse(raw));
  } catch {
    return null;
  }
}

function readX01MultiSessionsCacheSync(profileId?: string | null): X01MultiSessionsCache | null {
  const memoryKey = x01MultiCacheKey(profileId);
  const memory = restoreCachedX01Sessions(__x01MultiMemoryCache.get(memoryKey) || null);
  if (memory) return memory;

  const full = readLocalX01Cache(x01MultiCacheKey(profileId));
  const quick = full || readLocalX01Cache(x01MultiQuickCacheKey(profileId));
  if (quick) __x01MultiMemoryCache.set(memoryKey, quick);
  return quick;
}

async function readX01MultiSessionsCache(
  profileId: string | null | undefined,
  fingerprint?: string | null
): Promise<X01MultiSessionsCache | null> {
  const key = x01MultiCacheKey(profileId);
  const syncCache = readX01MultiSessionsCacheSync(profileId);
  if (syncCache && (!fingerprint || syncCache.fingerprint === fingerprint)) return syncCache;

  // Le cache complet IndexedDB reste prioritaire si le miroir rapide est ancien.
  try {
    const idbCache = restoreCachedX01Sessions(await idbGet<X01MultiSessionsCache>(key));
    if (idbCache && (!fingerprint || idbCache.fingerprint === fingerprint)) {
      __x01MultiMemoryCache.set(key, idbCache);
      return idbCache;
    }
  } catch {}

  return null;
}

function compactX01SessionsForCache(sessions: X01MultiSession[]): { sessions: X01MultiSession[]; avatars: Record<string, string> } {
  const avatars: Record<string, string> = {};
  const compact = (sessions || []).map((row: any) => {
    const playerKey = String(row?.selectedPlayerId || row?.profileId || "");
    const avatar = safeCachedX01Avatar(row?.avatarDataUrl);
    if (playerKey && avatar && !avatars[playerKey]) avatars[playerKey] = avatar;
    return { ...row, avatarDataUrl: null };
  });
  return { sessions: compact as X01MultiSession[], avatars };
}

function compactX01SessionForQuickCache(row: any): X01MultiSession {
  // Snapshot synchrone : uniquement les champs nécessaires aux KPI, filtres,
  // courbes et classement. Les maps par segment restent dans IndexedDB et sont
  // réinjectées silencieusement après le premier paint.
  return {
    id: String(row?.id || ""),
    matchId: String(row?.matchId || row?.id || ""),
    date: Number(row?.date || 0) || 0,
    selectedPlayerId: String(row?.selectedPlayerId || row?.profileId || row?.playerId || ""),
    playerName: String(row?.playerName || "Joueur"),
    profileId: row?.profileId == null ? undefined : String(row.profileId),
    x01StartScore: row?.x01StartScore ?? null,
    x01Variant: row?.x01Variant ?? "unknown",
    matchVictoryMode: row?.matchVictoryMode ?? "best_of",
    x01OutMode: row?.x01OutMode ?? "unknown",
    darts: Number(row?.darts || 0) || 0,
    avg3D: Number(row?.avg3D || 0) || 0,
    avg1D: Number(row?.avg1D || 0) || 0,
    bestVisit: Number(row?.bestVisit || 0) || 0,
    bestCheckout: row?.bestCheckout == null ? null : Number(row.bestCheckout || 0),
    hitsS: Number(row?.hitsS || 0) || 0,
    hitsD: Number(row?.hitsD || 0) || 0,
    hitsT: Number(row?.hitsT || 0) || 0,
    miss: Number(row?.miss || 0) || 0,
    bull: Number(row?.bull || 0) || 0,
    dBull: Number(row?.dBull || 0) || 0,
    bust: Number(row?.bust || 0) || 0,
    isWin: !!row?.isWin,
    legsPlayed: Number(row?.legsPlayed || 0) || 0,
    legsWon: Number(row?.legsWon || 0) || 0,
    setsPlayed: Number(row?.setsPlayed || 0) || 0,
    setsWon: Number(row?.setsWon || 0) || 0,
    finishes: Number(row?.finishes || 0) || 0,
    isTeam: !!row?.isTeam,
    rank: row?.rank == null ? null : Number(row.rank || 0) || null,
    scoreLabel: row?.scoreLabel == null ? null : String(row.scoreLabel),
    scoreUnit: row?.scoreUnit ?? null,
    finalScore: row?.finalScore == null ? null : Number(row.finalScore),
    remaining: row?.remaining == null ? null : Number(row.remaining),
    avatarDataUrl: null,
  } as X01MultiSession;
}

async function writeX01MultiSessionsCache(
  profileId: string | null | undefined,
  fingerprint: string,
  sessions: X01MultiSession[]
): Promise<void> {
  const key = x01MultiCacheKey(profileId);
  const compact = compactX01SessionsForCache(sessions);
  const payload: X01MultiSessionsCache = {
    version: X01_MULTI_CACHE_VERSION,
    profileId: x01MultiCacheProfileKey(profileId),
    fingerprint,
    updatedAt: Date.now(),
    sessions: compact.sessions,
    avatars: compact.avatars,
  };
  __x01MultiMemoryCache.set(key, restoreCachedX01Sessions(payload) || payload);

  try { await idbSet(key, payload); } catch {}
  try {
    if (typeof localStorage === "undefined") return;
    // La copie complète reste dans IndexedDB. La dupliquer dans localStorage
    // saturait le quota Android et empêchait précisément les petits snapshots
    // synchrones de Mes fléchettes / Cricket / Comparateur de s'écrire.
    removeDerivedStatsCache(key);

    const quickPayload: X01MultiSessionsCache = {
      version: X01_MULTI_CACHE_VERSION,
      profileId: payload.profileId,
      fingerprint,
      updatedAt: payload.updatedAt,
      rows: compact.sessions.map(compactX01SessionForQuickCache).map(encodeX01QuickRow),
      avatars: compact.avatars,
      quick: true,
    };
    const quickSerialized = JSON.stringify(quickPayload);
    if (quickSerialized.length <= X01_MULTI_QUICK_MAX_SYNC_CHARS) {
      writeDerivedStatsCacheRaw(x01MultiQuickCacheKey(profileId), quickSerialized, X01_MULTI_QUICK_MAX_SYNC_CHARS);
    }
  } catch {}
}

function historyFingerprint(rows: any[]): string {
  let hash = 2166136261 >>> 0;
  let latest = 0;
  const list = Array.isArray(rows) ? rows : [];
  for (let i = 0; i < list.length; i += 1) {
    const row = list[i] || {};
    const id = String(row?.id ?? row?.matchId ?? i);
    const stamp = Number(row?.updatedAt ?? row?.endedAt ?? row?.finishedAt ?? row?.createdAt ?? 0) || 0;
    latest = Math.max(latest, stamp);
    const token = `${id}|${stamp}|${String(row?.status || "")}`;
    for (let j = 0; j < token.length; j += 1) {
      hash ^= token.charCodeAt(j);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
  }
  return `${list.length}:${latest}:${hash.toString(36)}`;
}

function isLikelyX01HistoryRow(row: any): boolean {
  const markers = [
    row?.kind,
    row?.game,
    row?.mode,
    row?.variant,
    row?.type,
    row?.gameMode,
    row?.summary?.game?.mode,
    row?.summary?.mode,
    row?.payload?.kind,
    row?.payload?.game,
    row?.payload?.mode,
    row?.payload?.variant,
    row?.payload?.gameMode,
    row?.payload?.summary?.game?.mode,
    row?.payload?.config?.mode,
    row?.payload?.config?.gameMode,
  ].filter((value) => value != null && String(value).trim() !== "");
  if (markers.some((value) => String(value).toLowerCase().includes("x01"))) return true;

  const startScore = Number(
    row?.summary?.game?.startScore ??
    row?.game?.startScore ??
    row?.payload?.summary?.game?.startScore ??
    row?.payload?.game?.startScore ??
    row?.payload?.config?.startScore ??
    row?.payload?.config?.start
  );
  if ([301, 501, 701, 901, 1001].includes(startScore)) return true;

  // Si le header léger ne sait vraiment pas identifier le mode, on conserve
  // la ligne en fallback pour ne pas perdre de très vieux X01. En revanche,
  // tous les matchs explicitement identifiés comme un autre mode sont ignorés
  // AVANT History.get(), ce qui évite d'hydrater tout l'historique.
  return markers.length === 0;
}

function isConstrainedX01MultiDevice(): boolean {
  try {
    const nav: any = navigator;
    return Boolean(
      /Android|iPhone|iPad|iPod|Mobile/i.test(nav?.userAgent || "") ||
      (Number(nav?.deviceMemory || 8) > 0 && Number(nav?.deviceMemory || 8) <= 4) ||
      (Number(nav?.hardwareConcurrency || 8) > 0 && Number(nav?.hardwareConcurrency || 8) <= 4)
    );
  } catch {
    return false;
  }
}

async function yieldX01MultiWork(): Promise<void> {
  await new Promise<void>((resolve) => {
    if (typeof window !== "undefined" && isConstrainedX01MultiDevice() && typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(() => setTimeout(resolve, 0));
    } else {
      setTimeout(resolve, 0);
    }
  });
}

type Props = {
  /** Optionnel : ne garder que ce profil */
  profileId?: string | null;
};

// Ordre plateau + Bull + MISS (comme le Training X01)
const HITS_SEGMENTS: (number | "MISS")[] = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17,
  3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
  25,
  "MISS",
];

function filterByRange(
  sessions: X01MultiSession[],
  range: TimeRange
): X01MultiSession[] {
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

function filterByX01Context(
  sessions: X01MultiSession[],
  scoreFilter: X01ScoreFilterKey,
  variantFilter: X01VariantFilterKey,
  outFilter: X01OutFilterKey
): X01MultiSession[] {
  return sessions.filter((s) => {
    if (scoreFilter !== "all" && s.x01StartScore !== scoreFilter) return false;
    if (variantFilter !== "all" && s.x01Variant !== variantFilter) return false;
    if (outFilter !== "all" && s.x01OutMode !== outFilter) return false;
    return true;
  });
}


function sameId(a: any, b: any): boolean {
  if (a == null || b == null) return false;
  const aa = String(a).replace(/^online:/, "").trim();
  const bb = String(b).replace(/^online:/, "").trim();
  if (!aa || !bb) return false;
  if (aa === bb) return true;
  if (aa.length >= 12 && bb.length >= 12 && (aa.startsWith(bb) || bb.startsWith(aa))) return true;
  return false;
}

function normalizedX01PlayerName(value: any): string {
  return String(value ?? "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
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

function cap(n: number) {
  return Math.min(200, Math.max(0, Math.round(n)));
}

function numOr0(...values: any[]): number {
  for (const v of values) {
    if (v === undefined || v === null) continue;
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

function inferDartsFromScoredAvg(scored: number, avg3D: number): number {
  if (!(scored > 0) || !(avg3D > 0)) return 0;
  const raw = (scored * 3) / avg3D;
  const rounded = Math.round(raw);
  if (rounded <= 0 || rounded > 300) return 0;
  return Math.abs(raw - rounded) <= 0.05 ? rounded : 0;
}

function collectX01RankingRows(match: any): any[] {
  const rows: any[] = [];
  const keys = new Set(["rankings", "ranking", "standings", "classification", "multiRanking", "leaderboard", "playersRanking", "finalRanking", "players", "perPlayer"]);

  const rowIdentity = (row: any) => String(
    row?.id ??
      row?.playerId ??
      row?.profileId ??
      row?.selectedPlayerId ??
      row?.pid ??
      row?.uid ??
      row?.name ??
      row?.playerName ??
      JSON.stringify(row)
  );

  // Les anciennes versions de l'écran Stats prenaient parfois le premier
  // tableau `players` rencontré. Or ce tableau est souvent juste la config
  // des joueurs et ne contient ni sets/legs ni rang final. On collecte donc
  // tout, puis on garde pour chaque joueur la ligne la plus riche.
  const richness = (row: any): number => {
    if (!row || typeof row !== "object") return 0;
    let score = 0;
    for (const k of [
      "setsWon", "setWon", "sets", "matchSets", "wonSets", "sw",
      "legsWon", "legWon", "legs", "matchLegs", "wonLegs", "lw",
      "rank", "finalRank", "place", "position", "standing",
      "score", "points", "total", "remaining", "finalScore"
    ]) {
      const v = row[k];
      if (v !== undefined && v !== null && String(v) !== "") score += 3;
    }
    // Les lignes rankings/standings ont souvent name + valeurs, les lignes config
    // seulement name/avatar/id. On pénalise les lignes sans aucune stat chiffrée.
    const numericValues = Object.values(row).filter((v: any) => Number.isFinite(Number(v))).length;
    score += numericValues;
    return score;
  };

  for (const root of deepX01Objects(match, 7)) {
    for (const [key, arr] of Object.entries(root)) {
      if (!keys.has(String(key)) || !Array.isArray(arr)) continue;
      for (const row of arr as any[]) {
        if (!row || typeof row !== "object") continue;
        rows.push(row);
      }
    }
  }

  const best = new Map<string, any>();
  for (const row of rows) {
    const id = rowIdentity(row);
    const prev = best.get(id);
    if (!prev || richness(row) > richness(prev)) best.set(id, row);
  }

  return Array.from(best.values());
}

function x01RowMatchesPid(row: any, pid: string, name?: any): boolean {
  const ids = [row?.id, row?.playerId, row?.profileId, row?.selectedPlayerId, row?.pid, row?.uid]
    .filter((v) => v !== undefined && v !== null)
    .map((v) => String(v));
  if (ids.some((id) => sameId(id, pid) || id === pid)) return true;
  const n1 = String(row?.name ?? row?.playerName ?? row?.displayName ?? "").trim().toLowerCase();
  const n2 = String(name ?? "").trim().toLowerCase();
  return !!n1 && !!n2 && n1 === n2;
}

function getLooseMapValue(map: any, keys: any[]): number {
  if (!map || typeof map !== "object") return 0;
  const wanted = keys.filter((v) => v !== undefined && v !== null && String(v).trim()).map((v) => String(v));
  for (const key of wanted) {
    if (Object.prototype.hasOwnProperty.call(map, key)) {
      const n = Number(map[key]);
      if (Number.isFinite(n)) return n;
    }
  }
  for (const [k, v] of Object.entries(map)) {
    if (wanted.some((id) => sameId(k, id) || k === id)) {
      const n = Number(v);
      if (Number.isFinite(n)) return n;
    }
  }
  return 0;
}

function getLooseObjectValue(map: any, keys: any[]): any {
  if (!map || typeof map !== "object") return undefined;
  const wanted = keys.filter((v) => v !== undefined && v !== null && String(v).trim()).map((v) => String(v));
  for (const key of wanted) if (Object.prototype.hasOwnProperty.call(map, key)) return map[key];
  for (const [k, v] of Object.entries(map)) if (wanted.some((id) => sameId(k, id) || k === id)) return v;
  return undefined;
}

function getRankFromRows(match: any, pid: string, playerName?: any): number | null {
  const roots = [
    match, match?.summary, match?.summary?.result,
    match?.payload, match?.payload?.summary, match?.payload?.summary?.result,
    match?.payload?.payload, match?.payload?.payload?.summary,
    match?.resume, match?.resume?.summary, match?.resume?.state, match?.resume?.state?.summary,
  ];

  // 1) Vraies tables de classement : l'ordre peut être utilisé en fallback.
  for (const root of roots) {
    if (!root || typeof root !== "object") continue;
    for (const key of ["rankings", "ranking", "standings", "classification", "multiRanking", "leaderboard", "playersRanking", "finalRanking"]) {
      const rows = root[key];
      if (!Array.isArray(rows)) continue;
      for (let i = 0; i < rows.length; i += 1) {
        const r = rows[i];
        if (!x01RowMatchesPid(r, pid, playerName)) continue;
        const raw = r?.rank ?? r?.finalRank ?? r?.place ?? r?.position ?? r?.standing;
        const n = Number(raw);
        if (Number.isFinite(n) && n > 0) return n;
        return i + 1;
      }
    }
  }

  // 2) Tableau players : on lit seulement un rang explicite.
  // Ne JAMAIS déduire le rang depuis l'ordre de players, car l'historique
  // remet souvent le profil courant en premier -> faux "1er" partout.
  for (const root of roots) {
    if (!root || typeof root !== "object" || !Array.isArray(root.players)) continue;
    for (const r of root.players) {
      if (!x01RowMatchesPid(r, pid, playerName)) continue;
      const raw = r?.rank ?? r?.finalRank ?? r?.place ?? r?.position ?? r?.standing;
      const n = Number(raw);
      if (Number.isFinite(n) && n > 0) return n;
    }
  }
  return null;
}



function deepX01Objects(root: any, maxDepth = 7): any[] {
  const out: any[] = [];
  const seen = new WeakSet<object>();
  const walk = (x: any, depth: number) => {
    if (!x || typeof x !== "object" || depth > maxDepth) return;
    if (seen.has(x)) return;
    seen.add(x);
    if (!Array.isArray(x)) out.push(x);
    if (Array.isArray(x)) {
      for (const it of x) walk(it, depth + 1);
      return;
    }
    for (const v of Object.values(x)) {
      if (v && typeof v === "object") walk(v, depth + 1);
    }
  };
  walk(root, 0);
  return out;
}

function normalizeScoreMapCandidate(v: any): any | null {
  if (!v || typeof v !== "object") return null;
  if (Array.isArray(v)) {
    const map: Record<string, number> = {};
    for (const row of v) {
      if (!row || typeof row !== "object") continue;
      const id = row.id ?? row.playerId ?? row.profileId ?? row.selectedPlayerId ?? row.pid ?? row.uid;
      const val = row.setsWon ?? row.sets ?? row.scoreSets ?? row.matchSets ?? row.wonSets ?? row.score ?? row.value ?? row.points;
      const n = Number(val);
      if (id != null && Number.isFinite(n)) map[String(id)] = n;
    }
    return Object.keys(map).length ? map : null;
  }
  const vals = Object.values(v);
  if (!vals.length) return null;
  const primitiveNumeric = vals.every((x: any) => x == null || typeof x === "number" || typeof x === "string");
  if (primitiveNumeric) {
    const map: Record<string, number> = {};
    for (const [k, val] of Object.entries(v)) {
      const n = Number(val);
      if (Number.isFinite(n)) map[String(k)] = n;
    }
    return Object.keys(map).length ? map : null;
  }

  // Forme fréquente : { playerId: { setsWon: 2, ... }, otherId: { setsWon: 1, ... } }
  // Les anciens patchs perdaient la clé joueur ici et retombaient ensuite sur 1-0.
  const keyedRows: Record<string, number> = {};
  for (const [k, row] of Object.entries(v)) {
    if (!row || typeof row !== "object" || Array.isArray(row)) continue;
    const val = (row as any).setsWon ?? (row as any).sets ?? (row as any).scoreSets ?? (row as any).matchSets ??
      (row as any).wonSets ?? (row as any).score ?? (row as any).value ?? (row as any).points;
    const n = Number(val);
    if (Number.isFinite(n)) keyedRows[String(k)] = n;
  }
  if (Object.keys(keyedRows).length) return keyedRows;

  return normalizeScoreMapCandidate(vals);
}

function collectScoreMaps(match: any, keys: string[]): any[] {
  const want = new Set(keys.map((k) => String(k).toLowerCase()));
  const out: any[] = [];
  const seen = new Set<string>();
  for (const root of deepX01Objects(match, 7)) {
    for (const [key, value] of Object.entries(root)) {
      if (!want.has(String(key).toLowerCase())) continue;
      const normalized = normalizeScoreMapCandidate(value);
      if (!normalized) continue;
      const sig = JSON.stringify(normalized);
      if (seen.has(sig)) continue;
      seen.add(sig);
      out.push(normalized);
    }
  }
  return out;
}

function playerKeysFromLike(player: any, fallbackPid?: any): string[] {
  return [
    fallbackPid,
    player?.id,
    player?.playerId,
    player?.profileId,
    player?.selectedPlayerId,
    player?.pid,
    player?.uid,
  ]
    .filter((v) => v !== undefined && v !== null && String(v).trim())
    .map((v) => String(v));
}

function playerNameFromLike(player: any): string {
  return String(player?.name ?? player?.playerName ?? player?.displayName ?? player?.nickname ?? player?.label ?? "").trim();
}

function getRobustRankForPlayer(match: any, player: any, fallbackPid?: any): number | null {
  const keys = playerKeysFromLike(player, fallbackPid);
  const name = playerNameFromLike(player);
  for (const k of keys) {
    const r = getRankFromRows(match, k, name);
    if (r && r > 0) return r;
  }

  // Fallback X01 FFA : si le moteur a sauvegardé les scores/restants par joueur
  // mais pas de rang explicite, on classe au score restant (0 en premier, puis plus petit reste).
  const scoreMaps = collectScoreMaps(match, [
    "finalScores",
    "remainingScores",
    "remainingByPlayer",
    "scoreRemainingByPlayer",
    "scoreAfterByPlayer",
    "scores",
  ]);
  const firstMap = scoreMaps.find((m) => m && typeof m === "object" && Object.keys(m).length >= 2);
  if (!firstMap) return null;

  const rows = Object.entries(firstMap)
    .map(([id, value]) => ({ id: String(id), score: Number(value) }))
    .filter((r) => Number.isFinite(r.score))
    .sort((a, b) => a.score - b.score);

  if (rows.length < 2) return null;
  const wanted = keys.find((k) => rows.some((r) => sameId(r.id, k) || r.id === k));
  if (!wanted) return null;
  const idx = rows.findIndex((r) => sameId(r.id, wanted) || r.id === wanted);
  return idx >= 0 ? idx + 1 : null;
}

function readLineScoreFromGroup(line: X01MultiSession, group: X01MultiSession[]) {
  // Priorité absolue au score final explicite en SETS stocké sur la ligne.
  // C'est le score de match attendu par l'écran stats : 2-0 / 2-1, pas le fallback win/loss 1-0.
  const explicitLabel = String((line as any).scoreLabel ?? "").trim();
  if (explicitLabel.includes("-") && ((line as any).scoreUnit === "sets" || /^(\d+)\s*-\s*(\d+)$/.test(explicitLabel))) {
    const [aRaw, bRaw] = explicitLabel.split("-");
    const won = Number(aRaw);
    const lost = Number(bRaw);
    if (Number.isFinite(won) && Number.isFinite(lost) && (won + lost) > 0) {
      return {
        played: won + lost,
        won,
        lost,
        label: `${won}-${lost}`,
        margin: won - lost,
        unit: ((line as any).scoreUnit || "sets") as any,
      };
    }
  }

  const ownLegs = Number(line.legsWon || 0);
  const ownSets = Number(line.setsWon || 0);
  const maxOtherLegs = group
    .filter((x) => x.selectedPlayerId !== line.selectedPlayerId)
    .reduce((m, x) => Math.max(m, Number(x.legsWon || 0)), 0);
  const maxOtherSets = group
    .filter((x) => x.selectedPlayerId !== line.selectedPlayerId)
    .reduce((m, x) => Math.max(m, Number(x.setsWon || 0)), 0);

  const groupSetTotal = ownSets + maxOtherSets;
  const groupLegTotal = ownLegs + maxOtherLegs;

  // Score de match X01 = SETS remportés quand le match est joué en sets.
  // On ignore volontairement les anciens scoreLabel sauvegardés en 1-0,
  // car ils représentaient seulement win/loss et écrasaient les vrais scores 2-0 / 2-1.
  // Dans beaucoup d'anciens historiques DUO, `setsWon` vaut seulement 1-0
  // alors que le vrai score affiché attendu correspond aux manches/legs gagnés
  // du match (ex: 2-0 / 2-1). On évite donc de privilégier un 1-0 pauvre
  // quand les legs donnent un score plus précis.
  const bestSetScore = Math.max(ownSets, maxOtherSets);
  const bestLegScore = Math.max(ownLegs, maxOtherLegs);
  if (groupSetTotal > 0 && !(bestSetScore <= 1 && bestLegScore > bestSetScore)) {
    return {
      played: groupSetTotal,
      won: ownSets,
      lost: maxOtherSets,
      label: `${ownSets}-${maxOtherSets}`,
      margin: ownSets - maxOtherSets,
      unit: "sets" as const,
    };
  }

  if (groupLegTotal > 0) {
    return {
      played: groupLegTotal,
      won: ownLegs,
      lost: maxOtherLegs,
      label: `${ownLegs}-${maxOtherLegs}`,
      margin: ownLegs - maxOtherLegs,
      unit: "legs" as const,
    };
  }

  // Dernier recours seulement : scoreLabel historique si aucun set/leg exploitable.
  if ((line as any).scoreLabel && String((line as any).scoreLabel).includes("-")) {
    const [a, b] = String((line as any).scoreLabel).split("-").map((x) => Number(x));
    const won = Number.isFinite(a) ? a : 0;
    const lost = Number.isFinite(b) ? b : 0;
    return {
      played: won + lost,
      won,
      lost,
      label: `${won}-${lost}`,
      margin: won - lost,
      unit: ((line as any).scoreUnit || "match") as any,
    };
  }

  const win = !!line.isWin;
  return {
    played: 1,
    won: win ? 1 : 0,
    lost: win ? 0 : 1,
    label: win ? "1-0" : "0-1",
    margin: win ? 1 : -1,
    unit: "match" as const,
  };
}


function x01ScoreMapsFor(match: any, keys: string[]): any[] {
  return collectScoreMaps(match, keys).filter((m) => m && typeof m === "object" && !Array.isArray(m));
}

function x01MapValueLooseRaw(map: any, keys: any[]): number | null {
  if (!map || typeof map !== "object") return null;
  const wanted = keys.filter((v) => v !== undefined && v !== null && String(v).trim()).map((v) => String(v));
  for (const key of wanted) {
    if (Object.prototype.hasOwnProperty.call(map, key)) {
      const n = Number(map[key]);
      if (Number.isFinite(n)) return n;
    }
  }
  for (const [k, v] of Object.entries(map)) {
    if (wanted.some((id) => sameId(k, id) || k === id)) {
      const n = Number(v);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

function x01BestScoreMap(match: any, keys: string[]): any | null {
  const maps = x01ScoreMapsFor(match, keys);
  return maps.find((m) => Object.keys(m || {}).length >= 2) || maps[0] || null;
}

function x01MapTotal(map: any): number {
  if (!map || typeof map !== "object") return 0;
  return Object.values(map).reduce((sum: number, v: any) => {
    const n = Number(v);
    return sum + (Number.isFinite(n) ? n : 0);
  }, 0);
}

function x01ReadPlayerMapValue(match: any, keys: string[], player: any, pid: any): { value: number; total: number; map: any | null } {
  const wanted = playerKeysFromLike(player, pid);
  for (const map of x01ScoreMapsFor(match, keys)) {
    const val = x01MapValueLooseRaw(map, wanted);
    if (val !== null) return { value: val, total: x01MapTotal(map), map };
  }
  return { value: 0, total: 0, map: null };
}


function x01ReadNumberDeep(match: any, keys: string[], fallback = 0): number {
  const want = new Set(keys.map((k) => k.toLowerCase()));
  for (const root of deepX01Objects(match, 7)) {
    if (!root || typeof root !== "object" || Array.isArray(root)) continue;
    for (const [k, v] of Object.entries(root)) {
      if (!want.has(String(k).toLowerCase())) continue;
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) return n;
    }
  }
  return fallback;
}

function x01CollectLegRows(match: any): any[] {
  const out: any[] = [];
  const seen = new Set<string>();
  const keys = new Set([
    "legs", "legdetails", "legdetails", "legsummaries", "legsummaries",
    "legresults", "legresults", "__legstats"
  ]);
  const addRows = (arr: any) => {
    if (!Array.isArray(arr)) return;
    for (const row of arr) {
      if (!row || typeof row !== "object") continue;
      const winner = row.winnerId ?? row.winner ?? row.playerIdWinner ?? row.winnerPlayerId ?? row.winPlayerId;
      const hasLegShape = winner || row.legNo || row.legIndex || row.matchLegNo || row.setNo || row.setIndex || row.perPlayer || row.visits;
      if (!hasLegShape) continue;
      const sig = JSON.stringify({
        l: row.legNo ?? row.legIndex ?? row.matchLegNo,
        s: row.setNo ?? row.setIndex,
        w: winner,
      });
      if (seen.has(sig)) continue;
      seen.add(sig);
      out.push(row);
    }
  };
  for (const root of deepX01Objects(match, 7)) {
    if (!root || typeof root !== "object" || Array.isArray(root)) continue;
    for (const [k, v] of Object.entries(root)) {
      const lk = String(k).toLowerCase();
      if (lk === "__legstats" && v && typeof v === "object") addRows((v as any).legs);
      if (keys.has(lk)) addRows(v);
    }
  }
  return out;
}

function x01DeriveScoreMapsFromLegRows(match: any, players: any[]): {
  legsByPlayer: Record<string, number>;
  setsByPlayer: Record<string, number>;
  legsPlayedByPlayer: Record<string, number>;
  setsPlayedByPlayer: Record<string, number>;
} {
  const playerIds = (players || [])
    .map((p: any) => String(p?.id ?? p?.playerId ?? p?.profileId ?? p?.selectedPlayerId ?? p?.pid ?? ""))
    .filter(Boolean);
  const legsPerSet = Math.max(1, x01ReadNumberDeep(match, ["legsPerSet", "legsperset", "legsToWin", "legstowin"], 1));
  const legsByPlayer: Record<string, number> = Object.fromEntries(playerIds.map((id) => [id, 0]));
  const setsByPlayer: Record<string, number> = Object.fromEntries(playerIds.map((id) => [id, 0]));
  const setGroups: Record<string, Record<string, number>> = {};

  const rows = x01CollectLegRows(match);
  for (let i = 0; i < rows.length; i += 1) {
    const leg: any = rows[i];
    const winnerRaw = leg.winnerId ?? leg.winner ?? leg.playerIdWinner ?? leg.winnerPlayerId ?? leg.winPlayerId;
    if (!winnerRaw) continue;
    const winner = String(winnerRaw);
    const knownId = playerIds.find((id) => sameId(id, winner) || id === winner) || winner;
    legsByPlayer[knownId] = (legsByPlayer[knownId] || 0) + 1;
    const legNo = Math.max(1, Number(leg.matchLegNo ?? leg.legNo ?? leg.legIndex ?? i + 1) || i + 1);
    const setNo = Math.max(1, Number(leg.setNo ?? leg.setIndex ?? Math.floor((legNo - 1) / legsPerSet) + 1) || 1);
    const key = String(setNo);
    if (!setGroups[key]) setGroups[key] = {};
    setGroups[key][knownId] = (setGroups[key][knownId] || 0) + 1;
  }

  for (const group of Object.values(setGroups)) {
    const entries = Object.entries(group).sort((a, b) => b[1] - a[1]);
    if (!entries.length) continue;
    const [winnerId, wins] = entries[0];
    if (wins > 0) setsByPlayer[winnerId] = (setsByPlayer[winnerId] || 0) + 1;
  }

  const totalLegs = Object.values(legsByPlayer).reduce((a, b) => a + (Number(b) || 0), 0);
  const totalSets = Object.values(setsByPlayer).reduce((a, b) => a + (Number(b) || 0), 0);
  const legsPlayedByPlayer: Record<string, number> = Object.fromEntries(playerIds.map((id) => [id, totalLegs]));
  const setsPlayedByPlayer: Record<string, number> = Object.fromEntries(playerIds.map((id) => [id, totalSets]));
  return { legsByPlayer, setsByPlayer, legsPlayedByPlayer, setsPlayedByPlayer };
}

function x01MapValueForPlayer(map: Record<string, number>, player: any, pid: any): number {
  const wanted = playerKeysFromLike(player, pid);
  for (const id of wanted) {
    for (const [k, v] of Object.entries(map || {})) {
      if (sameId(k, id) || k === id) return Number(v) || 0;
    }
  }
  return 0;
}

function x01ScorePatchForPlayer(match: any, player: any, pid: any) {
  const rawPlayers = (Array.isArray(match?.players) && match.players.length ? match.players
    : Array.isArray(match?.summary?.players) && match.summary.players.length ? match.summary.players
    : Array.isArray(match?.payload?.players) && match.payload.players.length ? match.payload.players
    : Array.isArray(match?.payload?.config?.players) && match.payload.config.players.length ? match.payload.config.players
    : Array.isArray(match?.payload?.payload?.players) && match.payload.payload.players.length ? match.payload.payload.players
    : Array.isArray(match?.payload?.payload?.config?.players) ? match.payload.payload.config.players
    : []) || [];
  const isDuoMatchForScore = rawPlayers.length === 2;
  const derivedFromLegRows = x01DeriveScoreMapsFromLegRows(match, rawPlayers);

  const setScoreKeys = [
    "setsWonByPlayer", "setsWinByPlayer", "setsByPlayer", "setsWon", "setsScore", "sets",
    "scoreSets", "scoreSetsByPlayer", "setScore", "setScores", "setsResult", "setsByProfile"
  ];
  // En DUO, le moteur X01 sauvegarde souvent le vrai score final en SETS dans summary.matchScore.
  // En MULTI FFA, ce même champ peut contenir le classement (1er/2e/3e...), donc on ne l'utilise jamais
  // comme score de sets hors duel, sinon les stats deviennent incohérentes.

  const setInfo = x01ReadPlayerMapValue(match, setScoreKeys, player, pid);
  const legInfo = x01ReadPlayerMapValue(match, [
    "legsWonByPlayer", "legsWinByPlayer", "legsByPlayer", "legsWon", "legsScore", "legs"
  ], player, pid);

  const finalInfo = x01ReadPlayerMapValue(match, [
    "finalScores", "remainingScores", "remainingByPlayer", "scoreRemainingByPlayer", "scoreAfterByPlayer", "scores"
  ], player, pid);

  // Certains historiques stockent les sets/legs directement dans les lignes
  // players/ranking plutôt que dans des maps summary.*. On complète ici afin que
  // le score de match puisse afficher les SETS gagnés (2-0 / 2-1) et non un
  // vieux fallback win/loss 1-0.
  const directRows = collectX01RankingRows(match);
  const directRow = directRows.find((r) => x01RowMatchesPid(r, String(pid), playerNameFromLike(player)));
  const directSetsWon = numOr0(
    player?.setsWon, player?.setWon, player?.sets, player?.matchSets, player?.wonSets,
    directRow?.setsWon, directRow?.setWon, directRow?.sets, directRow?.matchSets, directRow?.wonSets, directRow?.sw
  );
  const directLegsWon = numOr0(
    player?.legsWon, player?.legWon, player?.legs, player?.matchLegs, player?.wonLegs,
    directRow?.legsWon, directRow?.legWon, directRow?.legs, directRow?.matchLegs, directRow?.wonLegs, directRow?.lw
  );
  const directSetsTotal = directRows.reduce((sum: number, r: any) => {
    const n = numOr0(r?.setsWon, r?.setWon, r?.sets, r?.matchSets, r?.wonSets, r?.sw);
    return sum + n;
  }, 0);
  const directLegsTotal = directRows.reduce((sum: number, r: any) => {
    const n = numOr0(r?.legsWon, r?.legWon, r?.legs, r?.matchLegs, r?.wonLegs, r?.lw);
    return sum + n;
  }, 0);

  let rank: number | null = getRobustRankForPlayer(match, player, pid);
  if (!rank) {
    const finalMap = finalInfo.map || x01BestScoreMap(match, [
      "finalScores", "remainingScores", "remainingByPlayer", "scoreRemainingByPlayer", "scoreAfterByPlayer", "scores"
    ]);
    if (finalMap) {
      const rows = Object.entries(finalMap)
        .map(([id, value]) => ({ id: String(id), score: Number(value) }))
        .filter((r) => Number.isFinite(r.score))
        .sort((a, b) => a.score - b.score);
      const wanted = playerKeysFromLike(player, pid);
      const idx = rows.findIndex((r) => wanted.some((k) => sameId(r.id, k) || r.id === k));
      if (idx >= 0) rank = idx + 1;
    }
  }

  const replaySetsWon = x01MapValueForPlayer(derivedFromLegRows.setsByPlayer, player, pid);
  const replayLegsWon = x01MapValueForPlayer(derivedFromLegRows.legsByPlayer, player, pid);
  const replaySetsTotal = x01MapTotal(derivedFromLegRows.setsByPlayer);
  const replayLegsTotal = x01MapTotal(derivedFromLegRows.legsByPlayer);

  // Priorité : replay/legDetails reconstruits depuis les volées sauvegardées.
  // C'est la seule source qui ne confond pas "match gagné" (1-0) et score de sets (2-0 / 2-1).
  const effectiveSetValue = replaySetsTotal > 0 ? replaySetsWon : (setInfo.value || directSetsWon);
  const effectiveSetTotal = replaySetsTotal > 0 ? replaySetsTotal : (setInfo.total || directSetsTotal);
  const effectiveLegValue = replayLegsTotal > 0 ? replayLegsWon : (legInfo.value || directLegsWon);
  const effectiveLegTotal = replayLegsTotal > 0 ? replayLegsTotal : (legInfo.total || directLegsTotal);

  const bestSetScoreForMatch = Math.max(effectiveSetValue, Math.max(0, effectiveSetTotal - effectiveSetValue));
  const bestLegScoreForMatch = Math.max(effectiveLegValue, Math.max(0, effectiveLegTotal - effectiveLegValue));

  // Score affiché : on privilégie les sets uniquement lorsqu'ils portent un vrai
  // score de match. Si les vieux matchs n'ont conservé que 1-0 en sets mais
  // possèdent des legs/ manches plus détaillés, on affiche les legs pour éviter
  // le faux 1-0 permanent.
  const scoreUnit =
    effectiveSetTotal > 0 && !(bestSetScoreForMatch <= 1 && bestLegScoreForMatch > bestSetScoreForMatch)
      ? "sets"
      : effectiveLegTotal > 0
      ? "legs"
      : effectiveSetTotal > 0
      ? "sets"
      : "match";
  const myWon = scoreUnit === "sets" ? effectiveSetValue : scoreUnit === "legs" ? effectiveLegValue : 0;
  let otherBest = 0;
  const map = scoreUnit === "sets"
    ? (replaySetsTotal > 0 ? derivedFromLegRows.setsByPlayer : setInfo.map)
    : scoreUnit === "legs"
    ? (replayLegsTotal > 0 ? derivedFromLegRows.legsByPlayer : legInfo.map)
    : null;
  if (map && typeof map === "object") {
    const wanted = playerKeysFromLike(player, pid);
    for (const [k, v] of Object.entries(map)) {
      if (wanted.some((id) => sameId(k, id) || k === id)) continue;
      const n = Number(v);
      if (Number.isFinite(n)) otherBest = Math.max(otherBest, n);
    }
  }
  if (!otherBest && !map && scoreUnit !== "match") {
    const wanted = playerKeysFromLike(player, pid);
    for (const r of directRows) {
      if (wanted.some((id) => x01RowMatchesPid(r, id, playerNameFromLike(player)))) continue;
      const n = scoreUnit === "sets"
        ? numOr0(r?.setsWon, r?.setWon, r?.sets, r?.matchSets, r?.wonSets, r?.sw)
        : numOr0(r?.legsWon, r?.legWon, r?.legs, r?.matchLegs, r?.wonLegs, r?.lw);
      if (Number.isFinite(n)) otherBest = Math.max(otherBest, n);
    }
  }
  const scoreLabel = scoreUnit === "match" ? null : `${myWon}-${otherBest}`;

  return {
    setsWon: effectiveSetValue,
    setsPlayed: effectiveSetTotal,
    legsWon: effectiveLegValue,
    legsPlayed: effectiveLegTotal,
    rank,
    scoreLabel,
    scoreUnit,
    finalScore: finalInfo.value,
    remaining: finalInfo.value,
  };
}


// ---------------------------------------------------------------------------
// PATCH IMPORT X01 MULTI 2026-06
// Certains exports/restaurations ne contiennent que payload.darts + players,
// sans summary.detailedByPlayer/perPlayer. Avant ce patch, le fallback central
// reconstruisait seulement la ligne du profil actif : les AVG remontaient, mais
// les groupes de match n'avaient plus qu'un joueur => Matchs multi / classements
// et hits par segment restaient à 0. On reconstruit donc une ligne par joueur
// directement depuis les darts bruts, sans dépendre des champs résumés.
// ---------------------------------------------------------------------------
function x01TimestampMs(raw: any): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n < 1e12 ? Math.floor(n * 1000) : Math.floor(n);
}

function x01PlayedAtMs(match: any): number {
  const candidates = [
    match?.playedAt,
    match?.finishedAt,
    match?.endedAt,
    match?.completedAt,
    match?.startedAt,
    match?.createdAt,
    match?.summary?.playedAt,
    match?.summary?.finishedAt,
    match?.summary?.endedAt,
    match?.summary?.completedAt,
    match?.summary?.startedAt,
    match?.payload?.playedAt,
    match?.payload?.finishedAt,
    match?.payload?.endedAt,
    match?.payload?.completedAt,
    match?.payload?.startedAt,
    match?.payload?.createdAt,
    match?.payload?.summary?.playedAt,
    match?.payload?.summary?.finishedAt,
    match?.payload?.summary?.endedAt,
    match?.payload?.summary?.completedAt,
    match?.payload?.summary?.startedAt,
    match?.payload?.config?.createdAt,
  ];
  for (const c of candidates) {
    const ms = x01TimestampMs(c);
    if (ms) return ms;
  }
  return 0;
}

function x01RawDarts(match: any): any[] {
  const pools = [
    match?.darts,
    match?.payload?.darts,
    match?.payload?.payload?.darts,
    match?.engineState?.darts,
    match?.payload?.engineState?.darts,
    match?.summary?.darts,
    match?.payload?.summary?.darts,
  ];
  for (const pool of pools) {
    if (Array.isArray(pool) && pool.length) return pool;
  }
  return [];
}

function x01DartPid(d: any): string {
  return String(d?.playerId ?? d?.selectedPlayerId ?? d?.profileId ?? d?.pid ?? d?.p ?? d?.id ?? "");
}

function x01DartScore(raw: any): { v: number; mult: number; score: number; label: string; miss: boolean } {
  const label = String(raw?.label ?? raw?.segmentLabel ?? raw?.type ?? "").toUpperCase();
  const v = Number(raw?.v ?? raw?.segment ?? raw?.number ?? raw?.value ?? raw?.bed ?? raw?.target ?? 0) || 0;
  let mult = Number(raw?.mult ?? raw?.multiplier ?? raw?.m ?? 0) || 0;
  if (!mult && label.startsWith("S")) mult = 1;
  if (!mult && label.startsWith("D")) mult = 2;
  if (!mult && label.startsWith("T")) mult = 3;
  if (!mult && v > 0) mult = 1;
  const score = Number.isFinite(Number(raw?.score)) ? Number(raw?.score) : (v > 0 && mult > 0 ? v * mult : 0);
  const miss = v <= 0 || score <= 0 || label === "MISS" || label === "M";
  return { v, mult, score, label, miss };
}

function x01MapForPlayerValue(map: any, player: any, pid: string): number | null {
  if (!map || typeof map !== "object") return null;
  const keys = playerKeysFromLike(player, pid);
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(map, key)) {
      const n = Number(map[key]);
      if (Number.isFinite(n)) return n;
    }
  }
  for (const [k, v] of Object.entries(map)) {
    if (keys.some((id) => sameId(k, id) || String(k) === String(id))) {
      const n = Number(v);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

function x01RemainingForPlayerFromMatch(match: any, player: any, pid: string, fallback: number): number {
  const maps = collectScoreMaps(match, [
    "finalScores",
    "remainingScores",
    "remainingByPlayer",
    "scoreRemainingByPlayer",
    "scoreAfterByPlayer",
    "scores",
  ]);
  for (const map of maps) {
    const v = x01MapForPlayerValue(map, player, pid);
    if (v !== null) return v;
  }
  return fallback;
}

function buildSessionFromRawDarts(
  match: any,
  pid: string
): Omit<
  X01MultiSession,
  "id" | "matchId" | "date" | "selectedPlayerId" | "playerName"
> | null {
  const all = x01RawDarts(match);
  if (!all.length || !pid) return null;

  const playerDarts = all.filter((d) => sameId(x01DartPid(d), pid) || x01DartPid(d) === String(pid));
  if (!playerDarts.length) return null;

  const startScore =
    numOr0(
      match?.payload?.config?.startScore,
      match?.config?.startScore,
      match?.summary?.game?.startScore,
      match?.payload?.summary?.game?.startScore,
      301
    ) || 301;

  const bySegmentS: Record<string, number> = {};
  const bySegmentD: Record<string, number> = {};
  const bySegmentT: Record<string, number> = {};
  let darts = 0;
  let totalScore = 0;
  let hitsS = 0;
  let hitsD = 0;
  let hitsT = 0;
  let miss = 0;
  let bull = 0;
  let dBull = 0;
  let bust = 0;
  let bestVisit = 0;
  let bestCheckout = 0;
  let cumulative = 0;

  for (let i = 0; i < playerDarts.length; i += 3) {
    const visit = playerDarts.slice(i, i + 3);
    let visitScore = 0;
    for (const raw of visit) {
      const d = x01DartScore(raw);
      darts += 1;
      visitScore += d.score;
      totalScore += d.score;

      if (d.miss) {
        miss += 1;
        continue;
      }

      if (d.v === 25 && d.mult === 1) bull += 1;
      else if (d.v === 25 && d.mult === 2) dBull += 1;
      else if (d.mult === 1) {
        hitsS += 1;
        bySegmentS[String(d.v)] = (bySegmentS[String(d.v)] || 0) + 1;
      } else if (d.mult === 2) {
        hitsD += 1;
        bySegmentD[String(d.v)] = (bySegmentD[String(d.v)] || 0) + 1;
      } else if (d.mult === 3) {
        hitsT += 1;
        bySegmentT[String(d.v)] = (bySegmentT[String(d.v)] || 0) + 1;
      }
    }
    bestVisit = Math.max(bestVisit, visitScore);
    cumulative += visitScore;
    if (!bestCheckout && cumulative >= startScore) bestCheckout = visitScore;
  }

  const rawRemaining = Math.max(0, startScore - totalScore);
  const playerLike = { id: pid, playerId: pid, profileId: pid };
  const remaining = x01RemainingForPlayerFromMatch(match, playerLike, pid, rawRemaining);
  const rank = getRobustRankForPlayer(match, playerLike, pid);
  const winnerId = String(
    match?.winnerId ??
      match?.summary?.winnerId ??
      match?.payload?.summary?.winnerId ??
      match?.payload?.winnerId ??
      match?.winner?.id ??
      match?.summary?.winner?.id ??
      match?.payload?.summary?.winner?.id ??
      ""
  );
  const isWin = (rank === 1) || (!!winnerId && sameId(winnerId, pid)) || remaining === 0;
  const avg3D = darts > 0 ? (totalScore / darts) * 3 : 0;

  return {
    playerId: String(pid),
    darts,
    avg3D,
    avg1D: darts > 0 ? totalScore / darts : 0,
    bestVisit,
    bestCheckout: bestCheckout || (isWin ? bestVisit : 0),
    hitsS,
    hitsD,
    hitsT,
    miss,
    bull,
    dBull,
    bust,
    bySegmentS,
    bySegmentD,
    bySegmentT,
    isWin,
    legsPlayed: 1,
    legsWon: isWin ? 1 : 0,
    setsPlayed: 0,
    setsWon: 0,
    finishes: isWin ? 1 : 0,
    rank,
    finalScore: remaining,
    remaining,
  };
}

/**
 * Détail summary => X01MultiSession partiel (sans meta)
 * Utilise en priorité :
 *  - summary.detailedByPlayer[pid] (notre nouveau format)
 *  - summary.avg3ByPlayer / bestVisitByPlayer / bestCheckoutByPlayer
 *  - summary.perPlayer (compat anciens matchs)
 */
function buildSessionFromSummary(
  match: any,
  pid: string
): Omit<
  X01MultiSession,
  "id" | "matchId" | "date" | "selectedPlayerId" | "playerName"
> | null {
  const summary = match.summary || match?.payload?.summary || match?.payload?.payload?.summary || {};
  const detailedByPlayer = summary.detailedByPlayer || {};
  const perPlayer: any[] = Array.isArray(summary.perPlayer)
    ? summary.perPlayer
    : [];

  const pidStr = String(pid);

  // Ligne perPlayer qui correspond à ce joueur
  const perPlayerRow =
    perPlayer.find((p) => {
      const candidates = [
        p.playerId,
        p.selectedPlayerId,
        p.profileId,
        p.id,
        p.pid,
      ]
        .filter(Boolean)
        .map((x: any) => String(x));
      return candidates.includes(pidStr);
    }) || {};

  // IMPORT/RÉCUPÉRATION : certains X01 MULTI compacts ont un tableau `players`
  // minimal (id/name/avatar), mais toutes les valeurs utiles sont dans ranking /
  // finalRanking / standings. On fusionne la ligne la plus riche avant extraction.
  const rankingRow = collectX01RankingRows(match).find((r: any) =>
    x01RowMatchesPid(r, pidStr, perPlayerRow?.name ?? perPlayerRow?.playerName)
  ) || {};
  const row = { ...rankingRow, ...perPlayerRow };

  // Détail V3 (lookup exact + lookup loose : certains historiques gardent profileId/id mélangés)
  const detail: any = getLooseObjectValue(detailedByPlayer, [pid, row.playerId, row.selectedPlayerId, row.profileId, row.id, row.pid]) || {};

  // Fallback import/restauration : si aucun résumé par joueur n'existe,
  // on reconstruit tout depuis payload.darts.
  const dartFallback = buildSessionFromRawDarts(match, pidStr);

  // ---------- Darts ----------
  let darts = numOr0(detail.darts, row.darts, dartFallback?.darts);
  if (!darts) {
    darts =
      numOr0(detail.hitsS, detail.hitsD, detail.hitsT, detail.miss) ||
      numOr0(row.hitsS, row.hitsD, row.hitsT, row.miss);
  }

  // ---------- Moyennes ----------
  const mappedAvg3 = getLooseMapValue(
    summary.avg3d ?? summary.avg3D ?? summary.avg3ByPlayer ?? summary.average3ByPlayer,
    [pidStr, row.id, row.playerId, row.profileId, row.pid, row.name, row.playerName]
  );
  const avg3D = numOr0(
    summary.avg3ByPlayer?.[pidStr],
    detail.avg3,
    detail.avg3D,
    detail.avg3d,
    row.avg3,
    row.avg3D,
    row.avg3d,
    mappedAvg3,
    dartFallback?.avg3D
  );

  // Les exports de récupération compacts peuvent ne plus avoir dartsDetail mais garder
  // `scored` et `avg3d`. Dans ce cas, on récupère le nombre exact de fléchettes seulement
  // lorsque l'équation (scored * 3 / avg3d) retombe quasi exactement sur un entier.
  if (!darts && avg3D > 0) {
    const scoredForInference = numOr0(
      row.scored,
      detail.scored,
      detail.totalScore,
      row.totalScore,
      row.points,
      row.score,
      dartFallback?.darts && dartFallback?.avg3D ? (dartFallback.avg3D / 3) * dartFallback.darts : 0
    );
    darts = inferDartsFromScoredAvg(scoredForInference, avg3D);
  }

  const avg1D = avg3D > 0
    ? avg3D / 3
    : numOr0(detail.avg1D, row.avg1D, dartFallback?.avg1D);

  // ---------- Records BV ----------
  const bestVisit = numOr0(
    summary.bestVisitByPlayer?.[pidStr],
    detail.bestVisit,
    row.bestVisit,
    dartFallback?.bestVisit
  );

  // ===== CO (Checkout) — version ultra tolérante =====
  const rawCOByPlayer =
    summary.bestCheckoutByPlayer?.[pidStr] ??
    summary.bestFinishByPlayer?.[pidStr] ??
    summary.bestCoByPlayer?.[pidStr];

  const genericSummaryCO =
    summary.bestCheckout ??
    summary.bestCo ??
    summary.bestFinish ??
    null;

  const bestCheckoutRaw =
    // per-player row
    row?.bestCheckout ??
    row?.bestCO ??
    row?.bestCo ??
    row?.bestFinish ??
    row?.checkout ??
    row?.co ??
    // summary.*ByPlayer[pid]
    rawCOByPlayer ??
    // summary global
    genericSummaryCO ??
    // detailedByPlayer[pid]
    detail?.bestCheckout ??
    detail?.bestCO ??
    detail?.bestCo ??
    detail?.bestFinish ??
    detail?.checkout ??
    detail?.co ??
    // éventuellement sur le match lui-même
    match?.bestCheckout ??
    match?.bestCo ??
    match?.bestFinish ??
    // fallback depuis payload.darts
    dartFallback?.bestCheckout ??
    null;

  let bestCheckout = 0;
  if (bestCheckoutRaw != null) {
    const parsed = Number(bestCheckoutRaw);
    bestCheckout = Number.isFinite(parsed) ? parsed : 0;
  }
  // ============================================

  // ---------- bySegment S / D / T ----------
  // Compat formats :
  // - V9+: detail.bySegmentS/D/T
  // - perPlayer: row.segments.S/D/T
  // - moteur brut: detail.bySegment / detail.hitsBySegment avec { S, D, T }
  const sumMap = (m: any) =>
    m && typeof m === "object"
      ? Object.values(m).reduce((a: number, v: any) => a + (Number(v) || 0), 0)
      : 0;

  const hasValues = (m: any) => !!m && typeof m === "object" && sumMap(m) > 0;
  const firstMapWithValues = (...maps: any[]) => {
    for (const m of maps) {
      if (hasValues(m)) return m as Record<string, number>;
    }
    for (const m of maps) {
      if (m && typeof m === "object") return m as Record<string, number>;
    }
    return {} as Record<string, number>;
  };
  const splitCombined = (combined: any, key: "S" | "D" | "T") => {
    const out: Record<string, number> = {};
    if (!combined || typeof combined !== "object") return out;
    for (const [seg, entry] of Object.entries(combined)) {
      const e: any = entry as any;
      if (!e || typeof e !== "object") continue;
      const v = Number(e[key] ?? e[key.toLowerCase()] ?? 0) || 0;
      if (v) out[String(seg)] = v;
    }
    return out;
  };

  const bySegmentS: Record<string, number> = firstMapWithValues(
    detail.bySegmentS,
    row.bySegmentS,
    row.segments?.S,
    row.segments?.single,
    splitCombined(detail.bySegment, "S"),
    splitCombined(detail.hitsBySegment, "S"),
    splitCombined(row.bySegment, "S"),
    splitCombined(row.hitsBySegment, "S"),
    dartFallback?.bySegmentS
  );

  const bySegmentD: Record<string, number> = firstMapWithValues(
    detail.bySegmentD,
    row.bySegmentD,
    row.segments?.D,
    row.segments?.double,
    splitCombined(detail.bySegment, "D"),
    splitCombined(detail.hitsBySegment, "D"),
    splitCombined(row.bySegment, "D"),
    splitCombined(row.hitsBySegment, "D"),
    dartFallback?.bySegmentD
  );

  const bySegmentT: Record<string, number> = firstMapWithValues(
    detail.bySegmentT,
    row.bySegmentT,
    row.segments?.T,
    row.segments?.triple,
    splitCombined(detail.bySegment, "T"),
    splitCombined(detail.hitsBySegment, "T"),
    splitCombined(row.bySegment, "T"),
    splitCombined(row.hitsBySegment, "T"),
    dartFallback?.bySegmentT
  );

  // ---------- Hits / Miss / Bust (hors Bull) ----------
  // numOr0 renvoie aussi les zéros explicites. Ici on veut tomber sur les maps
  // si les anciens champs hitsS/hitsD/hitsT ont été écrits à 0 par erreur.
  const hitsS = numOr0(detail.hitsS, row.hitsS, row.hits?.S, row.hits?.single, dartFallback?.hitsS) || sumMap(bySegmentS);
  const hitsD = numOr0(detail.hitsD, row.hitsD, row.hits?.D, row.hits?.double, dartFallback?.hitsD) || sumMap(bySegmentD);
  const hitsT = numOr0(detail.hitsT, row.hitsT, row.hits?.T, row.hits?.triple, dartFallback?.hitsT) || sumMap(bySegmentT);
  const miss = numOr0(detail.miss, row.miss, row.hits?.M, row.hits?.miss, row.misses, dartFallback?.miss);
  const bust = numOr0(detail.bust, row.bust, row.busts, dartFallback?.bust);

  // ---------- Bull / DBull (d’abord champs, puis fallback segments 25) ----------
  const bull = numOr0(
    detail.bull,
    row.bull,
    dartFallback?.bull,
    (bySegmentS && (bySegmentS["25"] ?? (bySegmentS as any)[25])) ?? 0
  );

  const dBull = numOr0(
    detail.dBull,
    row.dBull,
    dartFallback?.dBull,
    (bySegmentD && (bySegmentD["25"] ?? (bySegmentD as any)[25])) ?? 0
  );

  // ---------- Win / legs / sets ----------
  const explicitWinnerId =
    match?.winnerId ?? summary?.winnerId ?? match?.payload?.winnerId ?? match?.payload?.summary?.winnerId;
  const isWinExplicit = !!explicitWinnerId && sameId(explicitWinnerId, pidStr);

  const isWinHeuristic =
    row.isWinner === true ||
    row.won === true ||
    row.win === true ||
    row.victory === true ||
    row.result === "win" ||
    row.outcome === "win" ||
    (typeof row.rank === "number" && row.rank === 1) ||
    (typeof row.position === "number" && row.position === 1);

  const isWin = isWinExplicit || isWinHeuristic || dartFallback?.isWin === true;

  // 🔥 On essaye d'être ULTRA tolérant sur l'endroit où sont stockés les legs/sets

  // maps "legs gagnés"
  const legsMapCandidates: any[] = [
    summary?.legsWonByPlayer,
    summary?.legsWinByPlayer,
    summary?.legsByPlayer,
    summary?.legsWon,
    summary?.legsScore,
    summary?.score?.legs,
    match?.payload?.summary?.legsWonByPlayer,
    match?.payload?.summary?.legsByPlayer,
    match?.payload?.summary?.legsWon,
    match?.payload?.legsWon,
    match?.legsWon,
  ];

  // maps "legs joués"
  const legsPlayedMapCandidates: any[] = [
    summary?.legsPlayedByPlayer,
    summary?.legsPlayed,
  ];

  // maps "sets gagnés"
  const setsMapCandidates: any[] = [
    summary?.setsWonByPlayer,
    summary?.setsWinByPlayer,
    summary?.setsByPlayer,
    summary?.setsWon,
    summary?.setsScore,
    summary?.score?.sets,
    match?.payload?.summary?.setsWonByPlayer,
    match?.payload?.summary?.setsByPlayer,
    match?.payload?.summary?.setsWon,
    match?.payload?.setsWon,
    match?.setsWon,
  ];

  // maps "sets joués"
  const setsPlayedMapCandidates: any[] = [
    summary?.setsPlayedByPlayer,
    summary?.setsPlayed,
  ];

  // clés possibles pour ce joueur dans les maps
  const candidateKeys: string[] = [
    pidStr,
    row.playerId,
    row.selectedPlayerId,
    row.profileId,
    row.id,
    row.pid,
  ]
    .filter(Boolean)
    .map((x: any) => String(x));


  function lookupValueInMaps(maps: any[]): number {
    for (const map of maps) {
      const n = getLooseMapValue(map, candidateKeys);
      if (n) return n;
    }
    return 0;
  }

  function sumFirstMap(maps: any[]): number {
    const map = maps.find((m) => m && typeof m === "object");
    if (!map) return 0;
    return Object.values(map as any).reduce(
      (sum: number, v: any) => sum + numOr0(v),
      0
    );
  }

  // 1) on lit d'abord ce qui vient du détail V3 (legsPlayedTotal, legsWonTotal, etc.)
  let legsWon = numOr0(
    detail.legsWonTotal,
    detail.legsWon,
    row.legsWon,
    dartFallback?.legsWon,
    rankingRow?.legsWon,
    rankingRow?.lw,
    rankingRow?.legs,
    rankingRow?.matchLegs,
    rankingRow?.wonLegs
  );
  let legsPlayed = numOr0(
    detail.legsPlayedTotal,
    detail.legsPlayed,
    row.legsPlayed,
    dartFallback?.legsPlayed
  );

  let setsWon = numOr0(
    detail.setsWonTotal,
    detail.setsWon,
    row.setsWon,
    dartFallback?.setsWon,
    rankingRow?.setsWon,
    rankingRow?.sw,
    rankingRow?.sets,
    rankingRow?.matchSets,
    rankingRow?.wonSets
  );
  let setsPlayed = numOr0(
    detail.setsPlayedTotal,
    detail.setsPlayed,
    row.setsPlayed,
    dartFallback?.setsPlayed
  );

  // 2) si on n'a toujours rien, on va chercher dans les maps summary.*
  if (!legsWon) {
    const v = lookupValueInMaps(legsMapCandidates);
    if (v) legsWon = v;
  }
  if (!setsWon) {
    const v = lookupValueInMaps(setsMapCandidates);
    if (v) setsWon = v;
  }

  // 3) si legsPlayed/setsPlayed sont à 0, on estime "Total" = somme des legs/sets gagnés de tout le match
  if (!legsPlayed) {
    const totalLegs = sumFirstMap(legsMapCandidates);
    if (totalLegs) legsPlayed = totalLegs;
  }
  if (!setsPlayed) {
    const totalSets = sumFirstMap(setsMapCandidates);
    if (totalSets) setsPlayed = totalSets;
  }

  let finishes = numOr0(
    (row as any).finishes,
    (row as any).finishCount,
    (detail as any).finishes,
    (detail as any).finishCount,
    dartFallback?.finishes
  );
  const rowRemainingRaw = row?.remaining ?? row?.finalScore ?? rankingRow?.remaining ?? rankingRow?.finalScore;
  const rowRemaining = Number.isFinite(Number(rowRemainingRaw)) ? Number(rowRemainingRaw) : null;
  if (!finishes && isWin && rowRemaining === 0) finishes = 1;

  // Un X01 MULTI "stop_on_first" sans tableau de legs sauvegardé représente malgré tout
  // une manche jouée : tous ont joué 1 leg et le vainqueur en a gagné 1.
  const compactStopOnFirst = String(summary?.multiFinishMode ?? match?.multiFinishMode ?? "").toLowerCase() === "stop_on_first";
  if (compactStopOnFirst && !legsPlayed) legsPlayed = 1;
  if (compactStopOnFirst && isWin && !legsWon) legsWon = 1;

  // ---------- Rang multi ----------
  const rawRank =
    (row as any).rank ??
    (row as any).finalRank ??
    (row as any).position ??
    (row as any).place ??
    (row as any).standing ??
    (detail as any).rank ??
    (detail as any).finalRank ??
    (detail as any).position ??
    rankingRow?.rank ??
    rankingRow?.finalRank ??
    rankingRow?.place ??
    rankingRow?.position ??
    rankingRow?.standing ??
    dartFallback?.rank ??
    null;

  let rank: number | null = null;
  if (rawRank !== null && rawRank !== undefined) {
    const n =
      typeof rawRank === "number"
        ? rawRank
        : parseInt(String(rawRank), 10);
    rank = Number.isFinite(n) && n > 0 ? n : null;
  }
  if (!rank) rank = getRankFromRows(match, pidStr, row?.name || row?.playerName);

  // Un résumé compact reste une vraie session statistique même sans replayDarts :
  // moyenne, rang, score final et victoire sont des données fiables et doivent apparaître.
  const summaryRemaining = rowRemaining;
  const hasReliableSummaryScalar =
    avg3D > 0 ||
    bestVisit > 0 ||
    bestCheckout > 0 ||
    rank != null ||
    isWin ||
    summaryRemaining != null ||
    numOr0(row?.scored, row?.score, row?.points, row?.totalScore) > 0;

  if (!darts && !hitsS && !hitsD && !hitsT && !miss && !hasReliableSummaryScalar) return dartFallback || null;

  return {
    playerId: pidStr,          // 🔥 OBLIGATOIRE sinon toutes les stats se mélangent !
    darts,
    avg3D,
    avg1D,
    bestVisit,
    bestCheckout,
    hitsS,
    hitsD,
    hitsT,
    miss,
    bull,
    dBull,
    bust,
    bySegmentS,
    bySegmentD,
    bySegmentT,
    isWin,
    legsPlayed,
    legsWon,
    setsPlayed,
    setsWon,
    finishes,
    rank,
    finalScore: dartFallback?.finalScore ?? summaryRemaining,
    remaining: dartFallback?.remaining ?? summaryRemaining,
  };
}

/**
 * Chargement des matchs X01 depuis History
 * - match X01 détecté même si kind / game / mode / variant = "x01v3" etc.
 * - summary.detailedByPlayer consolidé
 * - Si profileId fourni : ne garder que ce profil
 *   (match.players[].profileId === profileId OU player.id === profileId)
 */
function historyHeaderContainsProfile(row: any, profileId?: string | null, profileName?: string | null): boolean {
  if (!profileId && !profileName) return true;
  const pid = String(profileId || "").trim();
  const wantedName = normalizedX01PlayerName(profileName);
  const candidates: any[] = [];
  const pushRows = (value: any) => {
    if (Array.isArray(value)) candidates.push(...value);
    else if (value && typeof value === "object") candidates.push(...Object.values(value));
  };
  pushRows(row?.players);
  pushRows(row?.summary?.players);
  pushRows(row?.payload?.players);
  pushRows(row?.payload?.config?.players);
  pushRows(row?.payload?.summary?.players);
  pushRows(row?.payload?.payload?.players);
  pushRows(row?.payload?.payload?.config?.players);

  if (!candidates.length) return false;
  return candidates.some((player: any) => {
    if (!player || typeof player !== "object") return false;
    if (pid && (sameId(player?.id, pid) || sameId(player?.profileId, pid) || sameId(player?.playerId, pid) || sameId(player?.pid, pid))) return true;
    if (!wantedName) return false;
    return normalizedX01PlayerName(player?.name || player?.displayName || player?.nickname || player?.nick || player?.label) === wantedName;
  });
}

async function loadX01MultiSessionsInternal(
  profileId?: string | null,
  profileName?: string | null
): Promise<X01MultiSession[]> {
  let list: any[] = [];
  try {
    list = (await History.list()) || [];
  } catch (e) {
    console.warn("[X01MultiStatsTabFull] History.list() failed", e);
    return [];
  }

  const x01Candidates = list.filter(isLikelyX01HistoryRow);
  // Empreinte globale : les anciens X01 parfois indexés sous un header "darts"
  // doivent aussi invalider le cache lorsqu'ils sont ajoutés/supprimés.
  const fingerprint = historyFingerprint(list);
  const cached = await readX01MultiSessionsCache(profileId, fingerprint);
  // Un cache partiel ne doit jamais devenir une vérité durable. Une ancienne
  // passe pouvait matérialiser seulement une partie des X01 puis conserver cette
  // vue partielle tant que l'empreinte globale de l'Historique ne changeait pas.
  // On compare désormais le nombre de matchIds distincts du cache aux headers
  // X01 qui identifient explicitement le profil courant.
  const expectedKnownMatches = profileId || profileName
    ? new Set(
        x01Candidates
          .filter((row: any) => historyHeaderContainsProfile(row, profileId, profileName))
          .map((row: any) => String(row?.id ?? row?.matchId ?? "").trim())
          .filter(Boolean)
      ).size
    : x01Candidates.length;
  const cachedKnownMatches = cached
    ? new Set((cached.sessions || []).map((row: any) => String(row?.matchId || row?.id || "").trim()).filter(Boolean)).size
    : 0;
  const cacheLooksComplete = expectedKnownMatches <= 0 || cachedKnownMatches >= expectedKnownMatches;
  if (cached && cacheLooksComplete && (cached.sessions.length > 0 || !profileId)) {
    return cached.sessions.slice().sort((a, b) => a.date - b.date);
  }

  // Même source qu'avant, mais lectures IndexedDB parallélisées par petits lots.
  // On hydrate uniquement les headers susceptibles d'être X01 au lieu de relire
  // les payloads de TOUS les jeux présents dans l'historique.
  const hydratedList: any[] = [];
  const batchSize = isConstrainedX01MultiDevice() ? 6 : 20;
  for (let offset = 0; offset < x01Candidates.length; offset += batchSize) {
    const batch = x01Candidates.slice(offset, offset + batchSize);
    const hydrated = await Promise.all(batch.map(async (liteMatch: any) => {
      try {
        const id = String(liteMatch?.id ?? liteMatch?.matchId ?? "").trim();
        return id ? ((await History.get(id)) || liteMatch) : liteMatch;
      } catch {
        return liteMatch;
      }
    }));
    hydratedList.push(...hydrated);
    if (offset + batchSize < x01Candidates.length) await yieldX01MultiWork();
  }

  const out: X01MultiSession[] = [];
  const wantedPlayerName = normalizedX01PlayerName(profileName);

  for (const match of hydratedList) {

    // --------- 1) est-ce bien un X01 / X01V3 ? ----------
    const candidates: any[] = [
      match.kind,
      match.game,
      match.mode,
      match.variant,
      match.type,
      match?.payload?.kind,
      match?.payload?.game,
      match?.payload?.mode,
      match?.payload?.variant,
      match?.payload?.gameMode,
      match?.payload?.payload?.kind,
      match?.payload?.payload?.game,
      match?.payload?.payload?.mode,
      match?.payload?.payload?.variant,
      match?.payload?.payload?.gameMode,
      match?.payload?.summary?.game?.mode,
      match?.payload?.config?.mode,
      match?.payload?.config?.gameMode,
    ];

    const isX01 = candidates
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes("x01"));

    if (!isX01) continue;

    const x01Ctx = getX01StatsContext(match);

    // --------- 2) méta (id + date) ----------
    const matchId = match.id || match.matchId || match?.payload?.summary?.matchId || match?.payload?.matchId || "";
    const createdAt =
      x01PlayedAtMs(match) ||
      Number(match.updatedAt) ||
      Number(match.createdAt) ||
      Number(match?.payload?.updatedAt) ||
      Number(match?.payload?.createdAt) ||
      Date.now();

    // --------- 3) liste des joueurs ----------
    const players: any[] =
      (Array.isArray(match.players) && match.players.length
        ? match.players
        : Array.isArray(match?.summary?.players) && match.summary.players.length
        ? match.summary.players
        : Array.isArray(match?.payload?.players) && match.payload.players.length
        ? match.payload.players
        : Array.isArray(match?.payload?.config?.players) && match.payload.config.players.length
        ? match.payload.config.players
        : Array.isArray(match?.payload?.payload?.players) && match.payload.payload.players.length
        ? match.payload.payload.players
        : Array.isArray(match?.payload?.summary?.players) && match.payload.summary.players.length
        ? match.payload.summary.players
        : Array.isArray(match?.payload?.summary?.ranking) && match.payload.summary.ranking.length
        ? match.payload.summary.ranking
        : Array.isArray(match?.ranking) && match.ranking.length
        ? match.ranking
        : Array.isArray(match?.finalRanking) && match.finalRanking.length
        ? match.finalRanking
        : Array.isArray(match?.payload?.payload?.config?.players)
        ? match.payload.payload.config.players
        : []) || [];

    if (!players.length) continue;

    // --------- 4) si profileId fourni → on ne garde que les matchs où il joue ----------
    if (profileId) {
      const playsThisMatch = players.some((p) => {
        const byId = sameId(p?.profileId, profileId) || sameId(p?.id, profileId) || sameId(p?.playerId, profileId);
        if (byId) return true;
        if (!wantedPlayerName) return false;
        return normalizedX01PlayerName(p?.name || p?.displayName || p?.nickname || p?.nick || p?.label) === wantedPlayerName;
      });
      if (!playsThisMatch) continue;
    }

    // --------- 5) on crée UNE session par joueur ----------
    for (const player of players) {
      const pidCandidate =
        player.id ??
        player.profileId ??
        player.playerId ??
        player.pid ??
        null;
      if (!pidCandidate) continue;

      const pid = String(pidCandidate);
      const base = buildSessionFromSummary(match, pid);
      if (!base) continue;

      const isTeam = x01IsTeamsMatch(match) || !!(player as any).teamId;

      const teamId = isTeam ? x01TeamIdForPlayer(match, player, pid) : ((player as any).teamId ?? null);

      const playerName =
        player.name ||
        player.displayName ||
        player.nickname ||
        player.nick ||
        player.label ||
        "Player";

      const isRequestedProfileLine = !!profileId && (
        sameId(player?.profileId, profileId) ||
        sameId(player?.id, profileId) ||
        sameId(player?.playerId, profileId) ||
        (!!wantedPlayerName && normalizedX01PlayerName(playerName) === wantedPlayerName)
      );

      const scorePatch = x01ScorePatchForPlayer(match, player, pid);
      const teamPatch = isTeam ? x01DeriveTeamScore(match) : null;
      const myTeamScore = teamPatch && teamId ? Number(teamPatch.scores[String(teamId)] || 0) : 0;
      const myTeamSets = teamPatch && teamId ? Number(teamPatch.sets[String(teamId)] || 0) : 0;
      const otherTeamBest = teamPatch
        ? Math.max(0, ...Object.entries(teamPatch.scores).filter(([tid]) => String(tid) !== String(teamId)).map(([, v]) => Number(v) || 0))
        : 0;
      const otherTeamSetsBest = teamPatch
        ? Math.max(0, ...Object.entries(teamPatch.sets).filter(([tid]) => String(tid) !== String(teamId)).map(([, v]) => Number(v) || 0))
        : 0;
      const teamWon = !!(isTeam && teamId && teamPatch?.winnerTeamId && String(teamPatch.winnerTeamId) === String(teamId));
      out.push({
        id: `${matchId}:${pid}`,
        matchId,
        date: createdAt,
        selectedPlayerId: pid,
        playerName,
        x01StartScore: x01Ctx.startScore,
        x01Variant: x01Ctx.variant,
        matchVictoryMode: x01Ctx.victoryMode,
        x01OutMode: x01Ctx.outMode,
        // 🔥 profileId pour lier aux profils / bots
        // Si une ancienne partie porte encore l'ancien playerId, le nom permet
        // de rattacher uniquement la ligne du joueur au profil actif.
        profileId: isRequestedProfileLine ? String(profileId) : (player.profileId ?? player.id ?? null),
        // 🔥 avatar qui vient directement de History.players[].avatarDataUrl
        avatarDataUrl: player.avatarDataUrl ?? null,
        isTeam,
        teamId,
        teamName: isTeam ? x01TeamNameById(match, teamId) : null,
        ...base,
        isWin: isTeam && teamPatch && teamPatch.played > 0 ? teamWon : base.isWin,
        // Score final réel du match, prioritaire sur les anciens fallbacks 1-0.
        legsWon: isTeam && teamPatch && teamPatch.played > 0 ? myTeamScore : (scorePatch.legsPlayed > 0 ? scorePatch.legsWon : base.legsWon),
        legsPlayed: isTeam && teamPatch && teamPatch.played > 0 ? teamPatch.played : (scorePatch.legsPlayed > 0 ? scorePatch.legsPlayed : base.legsPlayed),
        setsWon: isTeam && teamPatch && teamPatch.setsPlayed > 0 ? myTeamSets : (scorePatch.setsPlayed > 0 ? scorePatch.setsWon : base.setsWon),
        setsPlayed: isTeam && teamPatch && teamPatch.setsPlayed > 0 ? teamPatch.setsPlayed : (scorePatch.setsPlayed > 0 ? scorePatch.setsPlayed : base.setsPlayed),
        scoreLabel: isTeam && teamPatch && teamPatch.played > 0 ? `${myTeamScore}-${otherTeamBest}` : scorePatch.scoreLabel,
        scoreUnit: isTeam ? "legs" : scorePatch.scoreUnit,
        teamScoreLabel: isTeam && teamPatch && teamPatch.played > 0 ? `${myTeamScore}-${otherTeamBest}` : null,
        teamSetsScoreLabel: isTeam && teamPatch && teamPatch.setsPlayed > 0 ? `${myTeamSets}-${otherTeamSetsBest}` : null,
        finalScore: Number.isFinite(Number(scorePatch.finalScore)) ? Number(scorePatch.finalScore) : null,
        remaining: Number.isFinite(Number(scorePatch.remaining)) ? Number(scorePatch.remaining) : null,
        rank: scorePatch.rank ?? base.rank ?? null,
      });
    }
  }

  // Fallback centralisé : si certains écrans ont sauvegardé les stats X01 dans
  // detailedByPlayer / replayDarts / online cache, on récupère la même source que
  // Home / Profils / Leaderboards. On fusionne sans dupliquer les lignes déjà lues.
  if (profileId) {
    try {
      const samples = buildX01SamplesForProfileFromRecords(hydratedList, { id: profileId, profileId, name: profileName || undefined });
      const existing = new Set(out.map((x) => `${x.matchId}|${x.selectedPlayerId}`));
      for (const smp of samples as any[]) {
        const key = `${smp.matchId || smp.id}|${smp.playerId || profileId}`;
        if (existing.has(key)) continue;
        existing.add(key);
        out.push({
          id: `${smp.id || smp.matchId || key}::central`,
          matchId: String(smp.matchId || smp.id || key),
          date: Number(smp.createdAt || Date.now()),
          selectedPlayerId: String(smp.playerId || profileId),
          playerName: String(smp.playerName || "Joueur"),
          x01StartScore: (smp as any).x01StartScore ?? null,
          x01Variant: (smp as any).x01Variant ?? "unknown",
          matchVictoryMode: (smp as any).matchVictoryMode ?? "best_of",
          profileId: String(profileId),
          avatarDataUrl: null,
          darts: Number(smp.darts || 0),
          avg3D: Number(smp.avg3 || 0),
          avg1D: Number(smp.avg3 || 0) / 3,
          bestVisit: Number(smp.bestVisit || 0),
          bestCheckout: Number(smp.bestCheckout || 0) || null,
          hitsS: Number(smp.singleHits || 0),
          hitsD: Number(smp.doubleHits || 0),
          hitsT: Number(smp.tripleHits || 0),
          miss: Number(smp.miss || 0),
          bull: Number(smp.bull25 || 0),
          dBull: Number(smp.bull50 || 0),
          bust: Number(smp.bust || 0),
          isWin: Number(smp.matchesWon || 0) > 0,
          legsPlayed: Math.max(Number(smp.legsPlayed || 0), Number(smp.legsWon || 0)),
          legsWon: Number(smp.legsWon || 0),
          setsPlayed: Number(smp.setsWon || 0) > 0 ? Number(smp.setsWon || 0) : 0,
          setsWon: Number(smp.setsWon || 0),
          finishes: Number(smp.coSuccess || 0),
          isTeam: false,
          rank: (smp as any).rank ?? null,
        });
      }
    } catch (e) {
      console.warn("[X01MultiStatsTabFull] central fallback failed", e);
    }
  }

  // Dernier filet de sécurité : certaines très anciennes entrées ont un header
  // léger générique et ne sont identifiables comme X01 qu'après hydratation.
  // Le scan complet reste exceptionnel : uniquement si le chemin rapide vaut 0.
  if (profileId && out.length === 0) {
    try {
      const samples = await loadX01SamplesForProfile(
        { id: profileId, profileId, name: profileName || undefined },
        { scope: "all" }
      );
      for (const smp of samples as any[]) {
        out.push({
          id: `${smp.id || smp.matchId || profileId}::canonical`,
          matchId: String(smp.matchId || smp.id || profileId),
          date: Number(smp.createdAt || Date.now()),
          selectedPlayerId: String(smp.playerId || profileId),
          playerName: String(smp.playerName || profileName || "Joueur"),
          x01StartScore: smp.x01StartScore ?? null,
          x01Variant: smp.x01Variant ?? "unknown",
          matchVictoryMode: smp.matchVictoryMode ?? "best_of",
          profileId: String(profileId),
          avatarDataUrl: null,
          darts: Number(smp.darts || 0),
          avg3D: Number(smp.avg3 || 0),
          avg1D: Number(smp.avg3 || 0) / 3,
          bestVisit: Number(smp.bestVisit || 0),
          bestCheckout: Number(smp.bestCheckout || 0) || null,
          hitsS: Number(smp.singleHits || 0),
          hitsD: Number(smp.doubleHits || 0),
          hitsT: Number(smp.tripleHits || 0),
          miss: Number(smp.miss || 0),
          bull: Number(smp.bull25 || 0),
          dBull: Number(smp.bull50 || 0),
          bust: Number(smp.bust || 0),
          isWin: Number(smp.matchesWon || 0) > 0,
          legsPlayed: Math.max(Number(smp.legsPlayed || 0), Number(smp.legsWon || 0)),
          legsWon: Number(smp.legsWon || 0),
          setsPlayed: Number(smp.setsWon || 0) > 0 ? Number(smp.setsWon || 0) : 0,
          setsWon: Number(smp.setsWon || 0),
          finishes: Number(smp.coSuccess || 0),
          isTeam: smp.x01Variant === "team",
          rank: smp.rank ?? null,
        });
      }
    } catch (e) {
      console.warn("[X01MultiStatsTabFull] canonical history fallback failed", e);
    }
  }

  // Tri chronologique + matérialisation locale. Les ouvertures suivantes ne
  // relisent plus les payloads tant que l'empreinte de l'Historique est identique.
  const sorted = out.sort((a, b) => a.date - b.date);
  await writeX01MultiSessionsCache(profileId, fingerprint, sorted);
  return sorted;
}

const __x01MultiLoadJobs = new Map<string, Promise<X01MultiSession[]>>();

export async function loadX01MultiSessions(
  profileId?: string | null,
  profileName?: string | null
): Promise<X01MultiSession[]> {
  return listCanonicalX01Sessions(profileId, profileName).map((row: any) => ({
    id: String(row.id || `${row.matchId}:${row.profileId}`),
    matchId: String(row.matchId || row.id || ""),
    date: Number(row.date || 0) || 0,
    selectedPlayerId: String(row.playerId || row.profileId || ""),
    playerName: String(row.playerName || profileName || "Joueur"),
    profileId: String(row.profileId || row.playerId || ""),
    darts: Number(row.darts || 0) || 0,
    avg3D: Number(row.avg3D || 0) || 0,
    avg1D: (Number(row.avg3D || 0) || 0) / 3,
    bestVisit: Number(row.bestVisit || 0) || 0,
    bestCheckout: Number(row.bestCheckout || 0) || null,
    hitsS: Number(row.hitsS || 0) || 0, hitsD: Number(row.hitsD || 0) || 0, hitsT: Number(row.hitsT || 0) || 0,
    miss: Number(row.miss || 0) || 0, bull: Number(row.bull25 || 0) || 0, dBull: Number(row.bull50 || 0) || 0, bust: Number(row.bust || 0) || 0,
    isWin: !!row.isWin, legsWon: Number(row.legsWon || 0) || 0, setsWon: Number(row.setsWon || 0) || 0,
    finishes: Number(row.coSuccess || (row.bestCheckout > 0 ? 1 : 0)) || 0,
    x01StartScore: row.startScore ?? null, x01Variant: row.variant ?? "unknown", x01OutMode: row.outMode ?? "unknown",
  } as X01MultiSession));
}

export async function prewarmX01MultiSessions(profileId?: string | null, profileName?: string | null): Promise<void> {
  // V130: prewarm is deliberately memory/localStorage-only; never touch History/IndexedDB.
  listCanonicalX01Sessions(profileId, profileName);
}

// Normalisation d’un dart pour le radar


// ============================================================
// X01 TEAMS — extraction robuste équipe + score collectif
// ============================================================
function x01GetConfigRoot(match: any): any {
  return (
    match?.config ||
    match?.payload?.config ||
    match?.payload?.payload?.config ||
    match?.summary?.config ||
    match?.payload?.summary?.config ||
    {}
  );
}

function x01IsTeamsMatch(match: any): boolean {
  const cfg = x01GetConfigRoot(match);
  const values = [
    match?.gameMode,
    match?.matchMode,
    match?.mode,
    match?.variant,
    match?.payload?.gameMode,
    match?.payload?.matchMode,
    match?.payload?.mode,
    match?.payload?.variant,
    match?.payload?.payload?.gameMode,
    match?.payload?.payload?.matchMode,
    cfg?.gameMode,
    cfg?.matchMode,
    cfg?.mode,
    cfg?.variant,
  ];
  if (values.some((v) => String(v ?? '').toLowerCase().includes('team'))) return true;
  return Array.isArray(cfg?.teams) && cfg.teams.length > 0;
}

function x01GetTeams(match: any): any[] {
  const cfg = x01GetConfigRoot(match);
  const teams = Array.isArray(cfg?.teams)
    ? cfg.teams
    : Array.isArray(match?.teams)
    ? match.teams
    : Array.isArray(match?.payload?.teams)
    ? match.payload.teams
    : [];
  return teams.filter(Boolean);
}

function x01TeamIdForPlayer(match: any, player: any, pid: any): string | null {
  const direct = player?.teamId ?? player?.team ?? player?.teamKey ?? player?.team_id ?? null;
  if (direct != null && String(direct).trim()) return String(direct);
  const wanted = playerKeysFromLike(player, pid);
  for (const team of x01GetTeams(match)) {
    const members = Array.isArray(team?.players)
      ? team.players
      : Array.isArray(team?.playerIds)
      ? team.playerIds
      : Array.isArray(team?.members)
      ? team.members
      : [];
    const found = members.some((m: any) => {
      const ids = typeof m === 'object' ? playerKeysFromLike(m, m?.id ?? m?.playerId ?? m?.profileId) : [String(m)];
      return ids.some((id) => wanted.some((w) => sameId(id, w) || id === w));
    });
    if (found) return String(team?.id ?? team?.teamId ?? team?.key ?? team?.name ?? 'team');
  }
  return null;
}

function x01TeamNameById(match: any, teamId: string | null): string {
  if (!teamId) return 'Équipe';
  const t = x01GetTeams(match).find((x) => String(x?.id ?? x?.teamId ?? x?.key ?? x?.name) === String(teamId));
  return String(t?.name ?? t?.label ?? teamId);
}

function x01DeriveTeamScore(match: any): { scores: Record<string, number>; played: number; sets: Record<string, number>; setsPlayed: number; winnerTeamId: string | null } {
  const teams = x01GetTeams(match);
  const scores: Record<string, number> = {};
  const sets: Record<string, number> = {};
  for (const t of teams) {
    const id = String(t?.id ?? t?.teamId ?? t?.key ?? t?.name ?? 'team');
    scores[id] = 0;
    sets[id] = 0;
  }
  if (!teams.length) return { scores, played: 0, sets, setsPlayed: 0, winnerTeamId: null };

  const cfg = x01GetConfigRoot(match);
  const legsPerSet = Math.max(1, Number(cfg?.legsPerSet ?? match?.game?.legsPerSet ?? match?.summary?.game?.legsPerSet ?? 1) || 1);
  const memberToTeam: Record<string, string> = {};
  for (const t of teams) {
    const tid = String(t?.id ?? t?.teamId ?? t?.key ?? t?.name ?? 'team');
    const members = Array.isArray(t?.players) ? t.players : Array.isArray(t?.playerIds) ? t.playerIds : Array.isArray(t?.members) ? t.members : [];
    for (const m of members) {
      if (typeof m === 'object') {
        for (const id of playerKeysFromLike(m, m?.id ?? m?.playerId ?? m?.profileId)) memberToTeam[String(id)] = tid;
      } else if (m != null) memberToTeam[String(m)] = tid;
    }
  }

  const visits =
    match?.summary?.legacy?.visitHistory ||
    match?.summary?.legacy?.visitsHistory ||
    match?.payload?.summary?.legacy?.visitHistory ||
    match?.payload?.payload?.summary?.legacy?.visitHistory ||
    match?.legacy?.visitHistory ||
    [];
  if (!Array.isArray(visits) || !visits.length) {
    return { scores, played: 0, sets, setsPlayed: 0, winnerTeamId: null };
  }

  const byLeg = new Map<string, any[]>();
  for (const v of visits) {
    const setNo = Number(v?.setNo ?? v?.setIndex ?? 1) || 1;
    const legNo = Number(v?.legInSet ?? v?.legNo ?? v?.legIndex ?? v?.matchLegNo ?? 1) || 1;
    const key = `${setNo}:${legNo}`;
    const arr = byLeg.get(key) || [];
    arr.push(v);
    byLeg.set(key, arr);
  }

  const legWinsBySet: Record<string, Record<string, number>> = {};
  for (const [key, rows] of byLeg.entries()) {
    const [setNoRaw] = key.split(':');
    const teamRemaining: Record<string, number> = {};
    for (const row of rows) {
      const pid = String(row?.playerId ?? row?.pid ?? row?.profileId ?? '');
      const tid = Object.entries(memberToTeam).find(([id]) => sameId(id, pid) || id === pid)?.[1];
      if (!tid) continue;
      const after = Number(row?.scoreAfter ?? row?.after);
      if (!Number.isFinite(after)) continue;
      teamRemaining[tid] = Math.min(teamRemaining[tid] ?? Infinity, after);
    }
    const ranked = Object.entries(teamRemaining).sort((a, b) => a[1] - b[1]);
    if (ranked.length < 2) continue;
    if (ranked[0][1] === ranked[1][1]) continue;
    const winnerTid = ranked[0][0];
    scores[winnerTid] = (scores[winnerTid] || 0) + 1;
    const setKey = String(setNoRaw || '1');
    legWinsBySet[setKey] = legWinsBySet[setKey] || {};
    legWinsBySet[setKey][winnerTid] = (legWinsBySet[setKey][winnerTid] || 0) + 1;
  }

  for (const legMap of Object.values(legWinsBySet)) {
    const ranked = Object.entries(legMap).sort((a, b) => b[1] - a[1]);
    if (!ranked.length) continue;
    const [tid, won] = ranked[0];
    if (won >= Math.ceil(legsPerSet / 2)) sets[tid] = (sets[tid] || 0) + 1;
  }
  const played = Object.values(scores).reduce((a, b) => a + (Number(b) || 0), 0);
  const setsPlayed = Object.values(sets).reduce((a, b) => a + (Number(b) || 0), 0);
  const winnerTeamId = Object.entries(scores).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return { scores, played, sets, setsPlayed, winnerTeamId };
}

function normalizeX01Dart(v: number, mult: number): UIDart | null {
  if (!Number.isFinite(v) || !Number.isFinite(mult)) return null;
  if (v < 0 || mult < 0) return null;
  return { v, mult: mult as 0 | 1 | 2 | 3 };
}

// Calcul pur volontairement sans hook React. Cette reconstruction peut dépendre
// du contenu des sessions, mais elle ne doit jamais modifier le nombre de hooks
// exécutés entre un premier rendu vide et le rendu suivant avec les données.
function buildX01DartsForStats(statsSessions: X01MultiSession[]): UIDart[] {
  const out: UIDart[] = [];

  for (const s of statsSessions) {
    const { bySegmentS, bySegmentD, bySegmentT } = s;

    if (
      (!bySegmentS || !Object.keys(bySegmentS).length) &&
      (!bySegmentD || !Object.keys(bySegmentD).length) &&
      (!bySegmentT || !Object.keys(bySegmentT).length)
    ) {
      continue;
    }

    const keys = new Set<string>([
      ...Object.keys(bySegmentS || {}),
      ...Object.keys(bySegmentD || {}),
      ...Object.keys(bySegmentT || {}),
    ]);

    for (const segStr of keys) {
      const seg = Number(segStr);
      if (!Number.isFinite(seg) || seg <= 0) continue;

      const sCount = cap(Number(bySegmentS?.[segStr] || 0));
      const dCount = cap(Number(bySegmentD?.[segStr] || 0));
      const tCount = cap(Number(bySegmentT?.[segStr] || 0));

      for (let i = 0; i < sCount; i++) {
        const dart = normalizeX01Dart(seg, 1);
        if (dart) out.push(dart);
      }
      for (let i = 0; i < dCount; i++) {
        const dart = normalizeX01Dart(seg, 2);
        if (dart) out.push(dart);
      }
      for (let i = 0; i < tCount; i++) {
        const dart = normalizeX01Dart(seg, 3);
        if (dart) out.push(dart);
      }
    }
  }

  return out;
}


// ===========================================================
// Mémoïsation pure X01 Multi (AUCUN hook React)
// ===========================================================
// React #310 est déclenché lorsqu'un rendu exécute davantage de hooks que le
// rendu précédent. Les agrégats ci-dessous restent mémorisés, mais hors de la
// liste des hooks React : le chargement asynchrone des sessions ne peut donc
// plus modifier l'ordre ou le nombre de hooks du composant.
let __memoFilteredInput: X01MultiSession[] | null = null;
let __memoFilteredRange: TimeRange | null = null;
let __memoFilteredScore: X01ScoreFilterKey | null = null;
let __memoFilteredVariant: X01VariantFilterKey | null = null;
let __memoFilteredOut: X01OutFilterKey | null = null;
let __memoFilteredValue: X01MultiSession[] = [];

function memoFilteredX01Sessions(
  sessions: X01MultiSession[],
  range: TimeRange,
  scoreFilter: X01ScoreFilterKey,
  variantFilter: X01VariantFilterKey,
  outFilter: X01OutFilterKey
): X01MultiSession[] {
  if (
    __memoFilteredInput === sessions &&
    __memoFilteredRange === range &&
    __memoFilteredScore === scoreFilter &&
    __memoFilteredVariant === variantFilter &&
    __memoFilteredOut === outFilter
  ) {
    return __memoFilteredValue;
  }
  const value = filterByX01Context(
    filterByRange(sessions, range),
    scoreFilter,
    variantFilter,
    outFilter
  ).sort((a, b) => a.date - b.date);
  __memoFilteredInput = sessions;
  __memoFilteredRange = range;
  __memoFilteredScore = scoreFilter;
  __memoFilteredVariant = variantFilter;
  __memoFilteredOut = outFilter;
  __memoFilteredValue = value;
  return value;
}

let __memoSelectedInput: X01MultiSession[] | null = null;
let __memoSelectedProfileId: string | null = null;
let __memoSelectedProfileName = "";
let __memoSelectedRange: TimeRange | null = null;
let __memoSelectedValue: X01MultiSession[] = [];

function x01SessionBelongsToProfile(
  session: any,
  effectiveProfileId: string | null,
  profileName?: string | null
): boolean {
  const normalizedId = effectiveProfileId == null ? "" : String(effectiveProfileId).trim();
  if (!normalizedId) return true;

  if (
    sameId(session?.selectedPlayerId, normalizedId) ||
    sameId(session?.profileId, normalizedId) ||
    sameId(session?.playerId, normalizedId)
  ) return true;

  // Anciennes/restaurées : certains X01 ont gardé un ancien UUID mais le bon nom.
  // Le loader X01 est déjà scoped au profil demandé ; ce fallback empêche ces lignes
  // d'être reperdues dans l'UI après avoir été correctement récupérées par History.
  const wantedName = normalizedX01PlayerName(profileName);
  const rowName = normalizedX01PlayerName(
    session?.playerName ?? session?.name ?? session?.displayName ?? session?.nickname
  );
  return !!wantedName && !!rowName && wantedName === rowName;
}

function memoSelectedX01Sessions(
  filtered: X01MultiSession[],
  effectiveProfileId: string | null,
  range: TimeRange,
  profileName?: string | null
): X01MultiSession[] {
  const normalizedId = effectiveProfileId == null ? null : String(effectiveProfileId);
  const normalizedName = normalizedX01PlayerName(profileName);
  if (
    __memoSelectedInput === filtered &&
    __memoSelectedProfileId === normalizedId &&
    __memoSelectedProfileName === normalizedName &&
    __memoSelectedRange === range
  ) {
    return __memoSelectedValue;
  }
  const profileSessions = normalizedId == null
    ? filtered
    : filtered.filter((session: any) =>
        x01SessionBelongsToProfile(session, normalizedId, profileName)
      );
  const value = profileSessions;
  __memoSelectedInput = filtered;
  __memoSelectedProfileId = normalizedId;
  __memoSelectedProfileName = normalizedName;
  __memoSelectedRange = range;
  __memoSelectedValue = value;
  return value;
}

let __memoDartsInput: X01MultiSession[] | null = null;
let __memoDartsValue: UIDart[] = [];

function memoX01DartsForStats(statsSessions: X01MultiSession[]): UIDart[] {
  if (__memoDartsInput === statsSessions) return __memoDartsValue;
  const value = buildX01DartsForStats(statsSessions);
  __memoDartsInput = statsSessions;
  __memoDartsValue = value;
  return value;
}

let __memoRanksInput: X01MultiSession[] | null = null;
let __memoRanksProfileId: string | null = null;
let __memoRanksValue: MultiRankStats = makeEmptyMultiRankStats();

function computeMultiRanksPure(
  filtered: X01MultiSession[],
  effectiveProfileId: string | null
): MultiRankStats {
  const stats = makeEmptyMultiRankStats();
  if (!filtered.length) return stats;

  const byMatch = new Map<string, X01MultiSession[]>();
  for (const session of filtered) {
    if (!session.matchId) continue;
    const rows = byMatch.get(session.matchId) || [];
    rows.push(session);
    byMatch.set(session.matchId, rows);
  }

  for (const [, rows] of byMatch) {
    if (rows.length < 3) continue;
    if (rows.some((player) => player.isTeam)) continue;

    const targetLine = effectiveProfileId
      ? rows.find((session) => {
          const target = String(effectiveProfileId);
          const lineProfileId = session.profileId != null ? String(session.profileId) : null;
          const linePlayerId = session.selectedPlayerId != null ? String(session.selectedPlayerId) : null;
          return sameId(lineProfileId, target) || sameId(linePlayerId, target);
        })
      : rows[0];

    if (!targetLine) continue;

    let rank: number | null = targetLine.isWin ? 1 : Number(targetLine.rank || 0) || null;
    if (!targetLine.isWin && rank === 1) rank = null;

    if (!rank || rank < 1) {
      const sorted = [...rows].sort((a, b) => {
        const aWin = a.isWin ? 0 : 1;
        const bWin = b.isWin ? 0 : 1;
        if (aWin !== bWin) return aWin - bWin;
        const aRemaining = Number((a as any).remaining ?? (a as any).finalScore ?? 999999);
        const bRemaining = Number((b as any).remaining ?? (b as any).finalScore ?? 999999);
        if (aRemaining !== bRemaining) return aRemaining - bRemaining;
        return String(a.selectedPlayerId).localeCompare(String(b.selectedPlayerId));
      });
      const index = sorted.findIndex((row) => sameId(row.selectedPlayerId, targetLine.selectedPlayerId));
      if (index >= 0) rank = index + 1;
    }

    if (!targetLine.isWin && rank === 1) rank = 2;
    if (!rank || rank < 1) continue;

    if (rank === 1) stats.first++;
    else if (rank === 2) stats.second++;
    else if (rank === 3) stats.third++;
    else if (rank === 4) stats.place4++;
    else if (rank === 5) stats.place5++;
    else if (rank === 6) stats.place6++;
    else if (rank === 7) stats.place7++;
    else if (rank === 8) stats.place8++;
    else if (rank === 9) stats.place9++;
    else stats.place10plus++;
  }

  return stats;
}

function memoMultiRanks(
  filtered: X01MultiSession[],
  effectiveProfileId: string | null
): MultiRankStats {
  const normalizedId = effectiveProfileId == null ? null : String(effectiveProfileId);
  if (__memoRanksInput === filtered && __memoRanksProfileId === normalizedId) {
    return __memoRanksValue;
  }
  const value = computeMultiRanksPure(filtered, normalizedId);
  __memoRanksInput = filtered;
  __memoRanksProfileId = normalizedId;
  __memoRanksValue = value;
  return value;
}

function x01SessionsFromSamples(samples: any[], profileId?: string | null, profileName?: string | null): X01MultiSession[] {
  const pid = String(profileId || "").trim();
  return (Array.isArray(samples) ? samples : []).map((smp: any) => ({
    id: `${smp.id || smp.matchId || pid}::hub`,
    matchId: String(smp.matchId || smp.id || pid),
    date: Number(smp.createdAt || Date.now()),
    selectedPlayerId: String(pid || smp.playerId || ""),
    playerName: String(smp.playerName || profileName || "Joueur"),
    x01StartScore: smp.x01StartScore ?? null,
    x01Variant: smp.x01Variant ?? "unknown",
    x01InMode: smp.x01InMode ?? "unknown",
    x01OutMode: smp.x01OutMode ?? "unknown",
    matchVictoryMode: smp.matchVictoryMode ?? "best_of",
    profileId: pid || String(smp.playerId || ""),
    avatarDataUrl: null,
    darts: Number(smp.darts || 0),
    avg3D: Number(smp.avg3 || 0),
    avg1D: Number(smp.avg3 || 0) / 3,
    bestVisit: Number(smp.bestVisit || 0),
    bestCheckout: Number(smp.bestCheckout || 0) || null,
    hitsS: Number(smp.singleHits || 0),
    hitsD: Number(smp.doubleHits || 0),
    hitsT: Number(smp.tripleHits || 0),
    miss: Number(smp.miss || 0),
    bull: Number(smp.bull25 || 0),
    dBull: Number(smp.bull50 || 0),
    bust: Number(smp.bust || 0),
    isWin: Number(smp.matchesWon || 0) > 0,
    legsPlayed: Math.max(Number(smp.legsPlayed || 0), Number(smp.legsWon || 0)),
    legsWon: Number(smp.legsWon || 0),
    setsPlayed: Number(smp.setsWon || 0) > 0 ? Number(smp.setsWon || 0) : 0,
    setsWon: Number(smp.setsWon || 0),
    finishes: Number(smp.coSuccess || 0),
    isTeam: smp.x01Variant === "team",
    rank: smp.rank ?? null,
  })).filter((row: any) => !!row.matchId);
}

// ===========================================================
// Composant principal
// ===========================================================

// ⚠️ On accepte maintenant playerId en plus de profileId
export default function X01MultiStatsTabFull({
  profileId,
  playerId,
  playerName,
  records,
  offlineProfileId,
}: {
  profileId?: string | null;
  playerId?: string | null;
  playerName?: string | null;
  records?: any[];
  offlineProfileId?: string | null;
}) {
  // 👉 ID effectivement utilisé pour filtrer les sessions :
  //    - priorité au playerId (venant de StatsHub / carrousel)
  //    - fallback sur profileId (anciens appels)
  const effectiveProfileId = resolveCanonicalX01ProfileId(playerId ?? profileId ?? null) || null;
  const { lang } = useLang();

  const periodLabels = React.useMemo(() => {
    if (lang === "fr") return { day: "J", week: "S", month: "M", year: "A", all: "All" } as const;
    return { day: "D", week: "W", month: "M", year: "Y", all: "All" } as const;
  }, [lang]);

  const levelLabels = React.useMemo(() => {
    if (lang === "fr") return { global: "NIVEAU GLOBAL", current: "NIVEAU ACTUEL", matches: "matchs X01", latest: "derniers matchs" } as const;
    return { global: "GLOBAL LEVEL", current: "CURRENT LEVEL", matches: "X01 matches", latest: "latest matches" } as const;
  }, [lang]);

  const canonicalToMulti = React.useCallback((row: any): X01MultiSession => ({
    id: String(row.id || `${row.matchId}:${row.profileId}`),
    matchId: String(row.matchId || row.id || ""),
    date: Number(row.date || 0) || 0,
    selectedPlayerId: String(row.playerId || row.profileId || ""),
    playerName: String(row.playerName || playerName || "Joueur"),
    profileId: String(row.profileId || row.playerId || ""),
    darts: Number(row.darts || 0) || 0,
    avg3D: Number(row.avg3D || 0) || 0,
    avg1D: (Number(row.avg3D || 0) || 0) / 3,
    bestVisit: Number(row.bestVisit || 0) || 0,
    bestCheckout: Number(row.bestCheckout || 0) || null,
    hitsS: Number(row.hitsS || 0) || 0,
    hitsD: Number(row.hitsD || 0) || 0,
    hitsT: Number(row.hitsT || 0) || 0,
    miss: Number(row.miss || 0) || 0,
    bull: Number(row.bull25 || 0) || 0,
    dBull: Number(row.bull50 || 0) || 0,
    bust: Number(row.bust || 0) || 0,
    isWin: !!row.isWin,
    legsWon: Number(row.legsWon || 0) || 0,
    setsWon: Number(row.setsWon || 0) || 0,
    finishes: Number(row.coSuccess || (row.bestCheckout > 0 ? 1 : 0)) || 0,
    x01StartScore: row.startScore ?? null,
    x01Variant: row.variant ?? "unknown",
    x01OutMode: row.outMode ?? "unknown",
  }), [playerName]);

  const [canonicalIndexRevision, setCanonicalIndexRevision] = React.useState(0);
  const [indexReady, setIndexReady] = React.useState(() => !!readCanonicalX01IndexV2());
  const [showAdvancedFilters, setShowAdvancedFilters] = React.useState(false);
  // Only the History V4 projection may populate this view. The legacy V1
  // list used to flash an arbitrary subset of sessions before V2 was ready.
  const [sessions, setSessions] = React.useState<X01MultiSession[]>([]);
  const loadedProfileKeyRef = React.useRef(String(effectiveProfileId || ""));
  const [historyVersion, setHistoryVersion] = React.useState(0);
  const [range, setRange] = React.useState<TimeRange>("all");
  const [scoreFilter, setScoreFilter] = React.useState<X01ScoreFilterKey>("all");
  const [variantFilter, setVariantFilter] = React.useState<X01VariantFilterKey>("all");
  const [outFilter, setOutFilter] = React.useState<X01OutFilterKey>("all");
  const [selected, setSelected] = React.useState<X01MultiSession | null>(null);

  const metricKeys: Array<
    "darts" | "avg3D" | "pctS" | "pctD" | "pctT" | "BV" | "CO"
  > = ["darts", "avg3D", "pctS", "pctD", "pctT", "BV", "CO"];

  const [metric, setMetric] = React.useState<
    "darts" | "avg3D" | "pctS" | "pctD" | "pctT" | "BV" | "CO"
  >("avg3D");

  const [metricLocked, setMetricLocked] = React.useState(false);
  const [page, setPage] = React.useState(1);
  const [ticker, setTicker] = React.useState(0);

  // Tous les hooks du composant restent groupés avant les calculs statistiques.
  // Le timer est volontairement toujours présent : aucune donnée asynchrone ne
  // peut donc faire varier le nombre de hooks entre deux rendus.
  React.useEffect(() => {
    if (!sessions.length) return;
    const id = window.setInterval(() => {
      setTicker((value) => value + 1);
    }, 4000);
    return () => window.clearInterval(id);
  }, [sessions.length]);

  React.useEffect(() => {
    setTicker(0);
    setPage(1);
  }, [effectiveProfileId, historyVersion, range, scoreFilter, variantFilter, outFilter]);

  React.useEffect(() => {
    const onHistoryUpdated = () => setHistoryVersion((v) => v + 1);
    window.addEventListener("dc-history-updated", onHistoryUpdated as EventListener);
    return () => {
      window.removeEventListener("dc-history-updated", onHistoryUpdated as EventListener);
    };
  }, []);

  // V126 : utiliser d'abord la projection History V4 indexée (V2).
  // Ne jamais vider l'écran sur une notification de cache V1 incomplète.
  // Le rebuild se fait hors rendu, et publie atomiquement son snapshot.
  React.useEffect(() => {
    let active = true;
    const refresh = () => {
      if (!active) return;
      const snapshot = readCanonicalX01IndexV2();
      setIndexReady(!!snapshot);
      if (!snapshot) {
        ensureCanonicalX01IndexV2('x01-stats-opened');
        // No V1 fallback: an old local cache is neither an empty History nor
        // the authoritative match count. Keep the already displayed V2 sessions
        // while reconstruction is pending, except after a profile change.
        const profileKey = String(effectiveProfileId || '');
        if (loadedProfileKeyRef.current !== profileKey) {
          loadedProfileKeyRef.current = profileKey;
          setSessions([]);
        }
        return;
      }
      loadedProfileKeyRef.current = String(effectiveProfileId || '');
      const requestedId = String(effectiveProfileId || '').trim();
      const rows: X01MultiSession[] = [];
      for (const match of snapshot.index.matches || []) {
        if (!['finished', 'completed', 'done', 'ended'].includes(match.status)) continue;
        const matching = match.participants.filter((part) =>
          requestedId
            ? part.canonicalProfileId === requestedId || part.historicalPlayerId === requestedId
            : true
        );
        // Matchs legacy : plusieurs IDs techniques peuvent représenter le même profil.
        // Une seule observation par match, la mieux documentée, sans addition artificielle.
        const scoreEvidence = (p: any) =>
          Number(p.darts != null && p.darts > 0 && p.points != null) * 10 +
          Number(p.hitsS != null) + Number(p.hitsD != null) + Number(p.hitsT != null) +
          Number(p.bestVisit != null);
        const uniqueMatching = requestedId && matching.length > 1
          ? matching.slice().sort((a, b) => scoreEvidence(b) - scoreEvidence(a)).slice(0, 1)
          : matching;
        // P3 : conserver le contexte de TOUS les participants du match.
        // La vue des KPI reste filtrée sur le profil actif plus bas, mais
        // DUO/MULTI/TEAM et les totaux de legs requièrent les adversaires.
        // Un éventuel doublon historique du profil actif reste dédupliqué.
        if (requestedId && !uniqueMatching.length) continue;
        const others = match.participants.filter((part) =>
          !matching.includes(part)
        );
        const contextualParticipants = [...uniqueMatching, ...others];
        for (const part of contextualParticipants) {
          const darts = part.darts ?? 0;
          const points = part.points;
          const exactAvg = darts > 0 && points !== null ? points * 3 / darts : null;
          const pid = part.historicalPlayerId || part.canonicalProfileId || '';
          rows.push({
            id: `${match.matchId}:${pid}`, matchId: match.matchId, date: match.date,
            selectedPlayerId: pid, profileId: part.canonicalProfileId || pid,
            playerName: part.name,
            isTeam: match.variant === "team",
            teamId: part.teamId ?? null,
            x01InMode: match.inMode,
            darts, avg3D: exactAvg ?? 0, avg1D: exactAvg !== null ? exactAvg / 3 : 0,
            bestVisit: part.bestVisit ?? 0, bestCheckout: part.bestCheckout,
            hitsS: part.hitsS ?? 0, hitsD: part.hitsD ?? 0, hitsT: part.hitsT ?? 0,
            bySegmentS: part.bySegmentS ?? undefined,
            bySegmentD: part.bySegmentD ?? undefined,
            bySegmentT: part.bySegmentT ?? undefined,
            miss: part.misses ?? 0, bull: part.bull25 ?? 0, dBull: part.bull50 ?? 0,
            bust: 0, isWin: part.win === true,
            legsWon: part.legsWon ?? 0, setsWon: part.setsWon ?? 0,
            rank: part.rank ?? null, finishes: (part.bestCheckout ?? 0) > 0 ? 1 : 0,
            x01StartScore: match.startScore, x01Variant: match.variant,
            x01OutMode: match.outMode,
          } as X01MultiSession);
        }
      }
      // Une projection V2 présente fait autorité, y compris si aucune partie
      // n'est rattachée au profil. Ne pas la remplacer par un cache V1 aléatoire.
      setSessions(rows.sort((a, b) => a.date - b.date));
      setCanonicalIndexRevision((x) => x + 1);
    };
    refresh();
    window.addEventListener('dc-x01-canonical-index-ready', refresh);
    window.addEventListener('dc-storage-restored', refresh);
    return () => {
      active = false;
      window.removeEventListener('dc-x01-canonical-index-ready', refresh);
      window.removeEventListener('dc-storage-restored', refresh);
    };
  }, [effectiveProfileId, canonicalToMulti]);

  // Auto-défilement métriques
  React.useEffect(() => {
    if (!sessions.length) return;
    if (metricLocked) return;

    const id = window.setInterval(() => {
      setMetric((prev) => {
        const idx = metricKeys.indexOf(prev);
        const nextIdx = idx === -1 ? 0 : (idx + 1) % metricKeys.length;
        return metricKeys[nextIdx];
      });
    }, 4000);

    return () => window.clearInterval(id);
  }, [sessions.length, metricLocked]);

  React.useEffect(() => {
    if (!metricLocked) return;
    const id = window.setTimeout(() => setMetricLocked(false), 15000);
    return () => window.clearTimeout(id);
  }, [metricLocked]);

  // V127 — LE NIVEAU EST INDÉPENDANT DES FILTRES DE PÉRIODE.
  // GLOBAL = tous les matchs X01 du profil ; ACTUEL = les 10 plus récents.
  // L'ancien filtre ★ "actuel" limitait toute la page et pouvait donner l'impression
  // que le Centre Stats ne connaissait que 10 matchs. Il est volontairement supprimé.
  const levelProfileSessions = (effectiveProfileId == null
    ? sessions
    : sessions.filter((session: any) =>
        x01SessionBelongsToProfile(session, effectiveProfileId, playerName)
      )
  ).filter((session: any) => session?.x01StartScore === 501 && session?.x01OutMode === "double")
   .slice().sort((a, b) => Number(a?.date || 0) - Number(b?.date || 0));

  const currentLevelSessions = levelProfileSessions.slice(-10);
  // Le niveau officiel et les groupes SO / DO / MO proviennent EXCLUSIVEMENT
  // du sélecteur V3 (sommes points/fléchettes, jamais moyenne de moyennes).
  const indexSnapshot = readCanonicalX01IndexV2();
  const officialProfile = indexSnapshot && effectiveProfileId
    ? selectCanonicalX01ProfileV3(indexSnapshot.index, String(effectiveProfileId))
    : null;
  const lifetimeLevelAvg3D = officialProfile?.referenceLifetime.value ?? 0;
  const currentLevelAvg3D = officialProfile?.referenceCurrent.value ?? 0;
  const lifetimeLevelMatches = officialProfile?.reference501DO ?? 0;
  const currentLevelMatches = officialProfile?.referenceCurrentMatches ?? 0;
  // `canonicalIndexRevision` est la notification de publication atomique de V2.
  void canonicalIndexRevision;

  // V129 — DEUX PÉRIMÈTRES STRICTEMENT SÉPARÉS.
  // 1) lifetime = TOUS les X01 du joueur : alimente les totaux, victoires,
  //    legs/sets, records, pourcentages et AVG3D globale.
  // 2) analyse = filtres J/S/M/A + score + variante : alimente seulement
  //    les courbes, l'historique et les vues d'analyse. Une fenêtre récente
  //    ne peut donc plus transformer 55 matchs lifetime en 10 matchs affichés.
  const lifetimeAllSessions = sessions.slice().sort((a, b) => Number(a?.date || 0) - Number(b?.date || 0));
  const lifetimeProfileSessions = lifetimeAllSessions.filter((session: any) =>
    x01SessionBelongsToProfile(session, effectiveProfileId, playerName)
  );

  const filtered = memoFilteredX01Sessions(sessions, range, scoreFilter, variantFilter, outFilter);
  const selectedSessions = memoSelectedX01Sessions(filtered, effectiveProfileId, range, playerName);
  const analysisSessions = selectedSessions;

  // Les KPI principaux sont LIFETIME sur tous les X01 du profil, sans restriction
  // de score, sortie, variante ni date. Les filtres de configuration ne concernent
  // que l'analyse, les courbes et l'historique. La référence 501 DO reste un
  // indicateur de niveau séparé, et ne doit jamais remplacer l'AVG3D globale.
  const statsSessions = lifetimeProfileSessions;
  const x01DartsAll: UIDart[] = buildX01DartsForStats(statsSessions);
  const x01DartsAnalysis: UIDart[] = buildX01DartsForStats(analysisSessions);

  // Classements multi = vue d'analyse, donc le filtre courant reste volontairement actif.
  const multiRanks = memoMultiRanks(filtered, effectiveProfileId);
  
  // --- AGRÉGATION RÉELLE DES MATCHS PAR TYPE ---

  // Regroupe les sessions par matchId (une ligne par joueur)
  const matchGroups = new Map<string, X01MultiSession[]>();
  for (const s of lifetimeAllSessions) {
    if (!s.matchId) continue;
    const arr = matchGroups.get(s.matchId) || [];
    arr.push(s);
    matchGroups.set(s.matchId, arr);
  }

  // Helper : calcule Legs / Sets pour une ligne de match
  function computeLegsSetsForLine(
    line: X01MultiSession,
    group: X01MultiSession[]
  ) {
    const isTeam = line.isTeam === true;
    const numPlayers = group.length;
    const isDuo = !isTeam && numPlayers === 2;

    let legsWon = Number(line.legsWon || 0);
    let setsWon = Number(line.setsWon || 0);
    let legsPlayed = Number(line.legsPlayed || 0);
    let setsPlayed = Number(line.setsPlayed || 0);

    const groupLegsTotal = group.reduce((sum, x) => sum + Number(x.legsWon || 0), 0);
    const groupSetsTotal = group.reduce((sum, x) => sum + Number(x.setsWon || 0), 0);

    // TEAM : ne jamais additionner les scores de chaque joueur de la même équipe.
    // Quand les identifiants d'équipe sont présents, reconstruire les totaux
    // avec une seule observation par équipe ; sinon garder les valeurs sûres.
    if (isTeam) {
      const teamScores = new Map<string, { legs: number; sets: number }>();
      for (const player of group) {
        const teamId = String(player.teamId || "").trim();
        if (!teamId) continue;
        const previous = teamScores.get(teamId) || { legs: 0, sets: 0 };
        teamScores.set(teamId, {
          legs: Math.max(previous.legs, Number(player.legsWon || 0)),
          sets: Math.max(previous.sets, Number(player.setsWon || 0)),
        });
      }
      if (teamScores.size >= 2) {
        if (!legsPlayed) legsPlayed = [...teamScores.values()].reduce((sum, x) => sum + x.legs, 0);
        if (!setsPlayed) setsPlayed = [...teamScores.values()].reduce((sum, x) => sum + x.sets, 0);
      }
      return { legsPlayed, legsWon, setsPlayed, setsWon };
    }

    // Source prioritaire : score final réellement stocké par joueur.
    // Évite les anciens fallbacks 1-0 quand le match était en réalité 2-0 / 2-1.
    if (groupLegsTotal > 0) legsPlayed = groupLegsTotal;
    if (groupSetsTotal > 0) setsPlayed = groupSetsTotal;

    const myFinishes = (line as any).finishes ?? 0;

    // DUO legacy : si aucun compteur leg n'a été sauvegardé, on reconstruit via finishes.
    if (isDuo) {
      const opp = group.find((x) => x.selectedPlayerId !== line.selectedPlayerId);
      const oppFinishes = (opp as any)?.finishes ?? 0;
      if (!legsWon && myFinishes) legsWon = myFinishes;
      if (!legsPlayed && (myFinishes || oppFinishes)) legsPlayed = myFinishes + oppFinishes;
    }

    return { legsPlayed, legsWon, setsPlayed, setsWon };
  }

  let duoTotal = 0,
    duoWins = 0,
    duoLegsWon = 0,
    duoLegsPlayed = 0,
    duoSetsWon = 0,
    duoSetsPlayed = 0;

  let multiTotal = 0,
    multiWins = 0,
    multiLegsWon = 0,
    multiLegsPlayed = 0,
    multiFinishCount = 0; // 🔥 nb de FINISH en multi (ne pas finir dernier)

  let teamTotal = 0,
    teamWins = 0,
    teamLegsWon = 0,
    teamLegsPlayed = 0,
    teamSetsWon = 0,
    teamSetsPlayed = 0;

  // 🔥 stats par format de team (2v2, 3v3, 2v2v2, 2v2v2v2, etc.)
  const teamFormatStats: Record<string, { total: number; win: number }> = {};

  // 🔥 Compteurs globaux X01 (tous formats confondus) pour le joueur
  let x01MatchesTotal = 0;
  let x01WinsTotal = 0;
  let x01LegsPlayedTotal = 0;
  let x01LegsWonTotal = 0;
  let x01SetsPlayedTotal = 0;
  let x01SetsWonTotal = 0;

  // Pour chaque match → on ne lit QUE la ligne du joueur sélectionné
  for (const [, arr] of matchGroups) {
    let playerLine: X01MultiSession | undefined;

    if (effectiveProfileId) {
      playerLine = arr.find((s) =>
        x01SessionBelongsToProfile(s, effectiveProfileId, playerName)
      );
      // Ne jamais prendre arr[0] au hasard : ça fausse les victoires, legs/sets et classements.
      if (!playerLine) continue;
    } else {
      playerLine = arr[0];
    }

    if (!playerLine) continue;

    const isTeam = playerLine.isTeam === true || playerLine.x01Variant === "team";
    const numPlayers = arr.length;
    // Les historiques compacts peuvent contenir uniquement la ligne du profil.
    // Utiliser la variante enregistrée plutôt que requalifier en SOLO.
    const isDuo = !isTeam && (playerLine.x01Variant === "duo" ||
      (playerLine.x01Variant !== "multi" && numPlayers === 2));
    const isMulti = !isTeam && (playerLine.x01Variant === "multi" ||
      (playerLine.x01Variant !== "duo" && numPlayers >= 3));

    const { legsPlayed, legsWon, setsPlayed, setsWon } =
      computeLegsSetsForLine(playerLine, arr);

    // 🔥 Compteurs globaux X01 pour ce joueur (tous formats confondus)
    x01MatchesTotal++;
    if (playerLine.isWin) x01WinsTotal++;

    x01LegsPlayedTotal += legsPlayed;
    x01LegsWonTotal += legsWon;

    x01SetsPlayedTotal += setsPlayed;
    x01SetsWonTotal += setsWon;

    // ---- DUO ----
    if (isDuo) {
      duoTotal++;
      if (playerLine.isWin) duoWins++;

      duoLegsWon += legsWon;
      duoLegsPlayed += legsPlayed;

      duoSetsWon += setsWon;
      duoSetsPlayed += setsPlayed;
    }

    // ---- MULTI ----
    if (isMulti) {
      multiTotal++;
      if (playerLine.isWin) multiWins++;

      multiLegsWon += legsWon;
      multiLegsPlayed += legsPlayed;

      // 🔥 FINISH = ne pas arriver dernier (rang < nb joueurs)
      const myRank = playerLine.rank ?? null;
      if (myRank != null && myRank > 0 && numPlayers >= 3 && myRank < numPlayers) {
        multiFinishCount++;
      }
    }

    // ---- TEAM ----
    if (isTeam) {
      teamTotal++;
      if (playerLine.isWin) teamWins++;

      teamLegsWon += legsWon;
      teamLegsPlayed += legsPlayed;

      teamSetsWon += setsWon;
      teamSetsPlayed += setsPlayed;

      // 🔥 Détection du format (2v2, 3v3, 2v2v2, 2v2v2v2, etc.)
      const teamCount: Record<string, number> = {};
      for (const line of arr) {
        const tid = String(line.teamId || "").trim();
        if (tid) teamCount[tid] = (teamCount[tid] || 0) + 1;
      }
      // Pas de faux format « 4 » ou « team » si l'archive ignore les équipes.
      if (Object.keys(teamCount).length >= 2 &&
          Object.values(teamCount).reduce((a, b) => a + b, 0) === arr.length) {
        const formatLabel = Object.values(teamCount).sort((a, b) => b - a).join("v");
        const bucket = teamFormatStats[formatLabel] ||
          (teamFormatStats[formatLabel] = { total: 0, win: 0 });
        bucket.total++;
        if (playerLine.isWin) bucket.win++;
      }
    }
  }


// --- Calculs finaux ---

const pct = (num: number, den: number) =>
  den > 0 ? ((num / den) * 100).toFixed(1) : "0.0";

  const duoPctWin = pct(duoWins, duoTotal);
  const multiPctWin = pct(multiWins, multiTotal);
  const teamPctWin = pct(teamWins, teamTotal);
  
  const duoPctLegs = pct(duoLegsWon, duoLegsPlayed);
  const multiPctLegs = pct(multiLegsWon, multiLegsPlayed); // on le garde au cas où
  const teamPctLegs = pct(teamLegsWon, teamLegsPlayed);
  
  const duoPctSets = pct(duoSetsWon, duoSetsPlayed);
  const teamPctSets = pct(teamSetsWon, teamSetsPlayed);
  
  // 🔥 % FINISH multi
  const multiPctFinish = pct(multiFinishCount, multiTotal);

  const totalSessions = statsSessions.length;
  const totalDarts = statsSessions.reduce((s: any, x: any) => s + x.darts, 0);
  try {
    const x01TabSnapshotV129 = {
      profileId: String(effectiveProfileId || ""),
      lifetimeMatches: totalSessions,
      analysisMatches: analysisSessions.length,
      currentLevelMatches,
      currentLimit: 10,
      range,
      scoreFilter,
      variantFilter,
      capturedAt: Date.now(),
    };
    (globalThis as any).__dcX01StatsTabSnapshotV129 = x01TabSnapshotV129;
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem("dc_x01_stats_tab_snapshot_v129", JSON.stringify(x01TabSnapshotV129));
    }
  } catch {}
  const avgDarts = totalSessions > 0 ? totalDarts / totalSessions : 0;

  const bestVisit =
    totalSessions > 0 ? Math.max(...statsSessions.map((x: any) => x.bestVisit)) : 0;

  const bestCheckout =
    totalSessions > 0
      ? Math.max(...statsSessions.map((x: any) => (x.bestCheckout ?? 0) || 0))
      : 0;

  // Source canonique : somme des points / somme des fléchettes sur TOUS les
  // matchs X01. Ne jamais utiliser la moyenne arithmétique des AVG par match,
  // ni substituer l'AVG de référence 501 DO à l'AVG globale X01.
  // null = données insuffisantes ; un zéro fabriqué serait trompeur.
  const allX01Metric = officialProfile?.lifetimeAllX01 ?? null;
  const fallbackWeightedDarts = statsSessions.reduce((sum, row) =>
    sum + (Number.isFinite(row.darts) && row.darts > 0 && Number.isFinite(row.avg3D) && row.avg3D >= 0 ? row.darts : 0), 0);
  const fallbackWeightedPoints = statsSessions.reduce((sum, row) =>
    sum + (Number.isFinite(row.darts) && row.darts > 0 && Number.isFinite(row.avg3D) && row.avg3D >= 0 ? row.avg3D * row.darts / 3 : 0), 0);
  const globalAvg3D: number | null = allX01Metric
    ? allX01Metric.value
    : fallbackWeightedDarts > 0 ? fallbackWeightedPoints * 3 / fallbackWeightedDarts : null;
  const globalAvg1D = globalAvg3D === null ? null : globalAvg3D / 3;

  // Agrégats hits / miss / bull etc.
  // (on réutilise totalSessions = statsSessions.length; défini juste au-dessus)

  let gHitsS = 0,
    gHitsD = 0,
    gHitsT = 0,
    gMiss = 0,
    gBull = 0,
    gDBull = 0,
    gBust = 0;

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
    minBust: number | null = null,
    maxBust: number | null = null,
    minBull: number | null = null,
    maxBull: number | null = null,
    minDBull: number | null = null,
    maxDBull: number | null = null,
    // 🔥 nouveau : stats CO (bestCheckout par session > 0)
    minCO: number | null = null,
    maxCO: number | null = null;

  // nombre de sessions où il y a AU MOINS un checkout
  let sessionsWithCO = 0;

  for (const s of statsSessions) {
    const darts = s.darts || 0;
    const sS = s.hitsS ?? 0;
    const sD = s.hitsD ?? 0;
    const sT = s.hitsT ?? 0;
    const sMiss = s.miss ?? 0;
    const sBull = s.bull ?? 0;
    const sDBull = s.dBull ?? 0;
    const sBust = s.bust ?? 0;
    const sHits = sS + sD + sT;
    const sCO = (s.bestCheckout ?? 0) || 0; // 🔥 best CO pour cette session

    const hasCounters =
      sS + sD + sT + sMiss + sBull + sDBull + sBust > 0;

    // A valid checkout can be present in an older summary even when detailed
    // hit counters are unavailable. Do not discard that match's CO record.
    if (sCO > 0) {
      sessionsWithCO++;
      if (minCO === null || sCO < minCO) minCO = sCO;
      if (maxCO === null || sCO > maxCO) maxCO = sCO;
    }

    if (!hasCounters) continue;

    gHitsS += sS;
    gHitsD += sD;
    gHitsT += sT;
    gMiss += sMiss;
    gBull += sBull;
    gDBull += sDBull;
    gBust += sBust;

    if (darts > 0) {
      if (minDarts === null || darts < minDarts) minDarts = darts;
      if (maxDarts === null || darts > maxDarts) maxDarts = darts;

      if (minHits === null || sHits < minHits) minHits = sHits;
      if (maxHits === null || sHits > maxHits) maxHits = sHits;

      if (minS === null || sS < minS) minS = sS;
      if (maxS === null || sS > maxS) maxS = sS;

      if (minD === null || sD < minD) minD = sD;
      if (maxD === null || sD > maxD) maxD = sD;

      if (minT === null || sT < minT) minT = sT;
      if (maxT === null || sT > maxT) maxT = sT;

      if (minMiss === null || sMiss < minMiss) minMiss = sMiss;
      if (maxMiss === null || sMiss > maxMiss) maxMiss = sMiss;

      if (minBust === null || sBust < minBust) minBust = sBust;
      if (maxBust === null || sBust > maxBust) maxBust = sBust;

      if (minBull === null || sBull < minBull) minBull = sBull;
      if (maxBull === null || sBull > maxBull) maxBull = sBull;

      if (minDBull === null || sDBull < minDBull) minDBull = sDBull;
      if (maxDBull === null || sDBull > maxDBull) maxDBull = sDBull;

    }
  }

  // S/D/T counters exclude Bull25/DBull. Both are successful dart hits,
  // never extra throws. Bust is an event, not a separate thrown dart.
  const totalHits = gHitsS + gHitsD + gHitsT + gBull + gDBull;
  const totalThrows = totalHits + gMiss;

  const hitsPercent = totalThrows > 0 ? (totalHits / totalThrows) * 100 : 0;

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
    totalSessions > 0
      ? Math.max(...statsSessions.map((x: any) => x.avg3D || 0))
      : 0;

  const pctHitsGlobal = totalThrows > 0 ? hitsPercent : null;
  const pctMissGlobal =
    totalThrows > 0 ? (gMiss / totalThrows) * 100 : null;
  const pctSimpleGlobal =
    totalHits > 0 ? (gHitsS / totalHits) * 100 : null;
  const pctDoubleGlobal =
    totalHits > 0 ? (gHitsD / totalHits) * 100 : null;
  const pctTripleGlobal =
    totalHits > 0 ? (gHitsT / totalHits) * 100 : null;

  // Hit-type distribution: S + D + T + Bull + DBull = 100% when known.
  const pctBullGlobal =
    totalHits > 0 ? (gBull / totalHits) * 100 : null;
  const pctDBullGlobal =
    totalHits > 0 ? (gDBull / totalHits) * 100 : null;
  const pctBustGlobal =
    totalThrows > 0 ? (gBust / totalThrows) * 100 : null;
     // 🔥 % de sessions avec au moins un checkout (CO)
  const pctCOGlobal =
  totalSessions > 0 ? (sessionsWithCO / totalSessions) * 100 : null;

// ================== AGRÉGATS MATCHS (tous modes) ==================
// 🔥 Ici on utilise UNIQUEMENT la ligne du joueur courant sur chaque match
// (compteurs x01MatchesTotal / x01WinsTotal / x01Legs* / x01Sets* calculés plus haut)

const matchesX01Total = x01MatchesTotal;
const winsX01Total = x01WinsTotal;

const pctWinX01 =
  matchesX01Total > 0
    ? (winsX01Total / matchesX01Total) * 100
    : 0;

const legsPlayedX01 = x01LegsPlayedTotal;
const legsWonX01 = x01LegsWonTotal;
const pctLegsWinX01 =
  legsPlayedX01 > 0 ? (legsWonX01 / legsPlayedX01) * 100 : 0;

const setsPlayedX01 = x01SetsPlayedTotal;
const setsWonX01 = x01SetsWonTotal;
const pctSetsWinX01 =
  setsPlayedX01 > 0 ? (setsWonX01 / setsPlayedX01) * 100 : 0;

  // Pour l’instant on n’a pas encore branché Cricket → 0
  const matchesCricketSolo = 0;
  const matchesCricketTeam = 0;
  const winsCricketSolo = 0;
  const winsCricketTeam = 0;
  const legsWinCricket = 0;
  const setsWinCricket = 0;

  // helpers formats pour la carte "Stats matchs"
  const fmtInt = (v: number | null | undefined) =>
    v && Number.isFinite(v) ? v.toString() : "0";

  const fmtPct = (v: number | null | undefined) =>
    v && Number.isFinite(v) && v !== 0 ? `${v.toFixed(1)}%` : "-";

  // Darts pour radar + hits/segment déjà reconstruits par le useMemo placé
  // avec les autres hooks, avant tous les calculs susceptibles d'échouer.

  // Hit préféré / favoris
  const segmentCount: Record<string, number> = {};
  for (const d of x01DartsAll) {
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

  const labelForSegment = (k: string | null) =>
    k === null ? null : k === "25" ? "25 (Bull)" : k;

  const favoriteHitDisplay = labelForSegment(favoriteSegmentKey);

  const segSDTMap: Record<string, { S: number; D: number; T: number }> = {};
  let chartMissCount = gMiss;

  for (const d of x01DartsAll) {
    const v = Number((d as any)?.v) || 0;
    const mult = Number((d as any)?.mult) || 0;

    if (v === 0 || mult === 0) continue;

    const key = v === 25 ? "25" : String(v);
    if (!segSDTMap[key]) segSDTMap[key] = { S: 0, D: 0, T: 0 };

    if (mult === 1) segSDTMap[key].S++;
    else if (mult === 2) segSDTMap[key].D++;
    else if (mult === 3) segSDTMap[key].T++;
  }

  const maxStackHits = HITS_SEGMENTS.reduce((max, seg) => {
    if (seg === "MISS") {
      return chartMissCount > max ? chartMissCount : max;
    }
  
    const data = segSDTMap[String(seg)];
    const tot = data ? data.S + data.D + data.T : 0;
  
    return tot > max ? tot : max;
  }, 0);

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

  const favoriteSimpleDisplay = labelForSegment(favSimpleKey);
  const favoriteDoubleDisplay = labelForSegment(favDoubleKey);
  const favoriteTripleDisplay = labelForSegment(favTripleKey);
  const leastHitDisplay = labelForSegment(leastHitKey);

  // sparkline
  function valueForMetric(
    s: X01MultiSession,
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

  const sparkSeries = analysisSessions.map((s: any) => ({
    x: s.date,
    y: valueForMetric(s, metric),
    session: s,
  }));

  // KPIs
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

  const goldItems = finalizeKpiItems([
    { kind: "num", label: "Darts totaux", raw: totalDarts, allowZero: true },
    {
      kind: "num",
      label: "Lignes joueur (matchs)",
      raw: totalSessions,
      allowZero: true,
    },
    { kind: "num", label: "Hits S cumulés", raw: gHitsS },
    { kind: "num", label: "Hits D cumulés", raw: gHitsD },
    { kind: "num", label: "Hits T cumulés", raw: gHitsT },
    { kind: "num", label: "Miss cumulés", raw: gMiss },
    { kind: "num", label: "Bull cumulés", raw: gBull },
    { kind: "num", label: "DBull cumulés", raw: gDBull },
    { kind: "num", label: "Bust cumulés", raw: gBust },
  ]);

  const pinkItems = finalizeKpiItems([
    {
      kind: "num",
      label: "AVG3D (globale)",
      raw: globalAvg3D,
      format: (v) => v.toFixed(1),
    },
    {
      kind: "num",
      label: "Moy.1D (globale)",
      raw: globalAvg1D,
      format: (v) => v.toFixed(2),
    },
    {
      kind: "num",
      label: "Darts / ligne",
      raw: totalSessions > 0 ? avgDarts : null,
      format: (v) => v.toFixed(1),
    },
    {
      kind: "num",
      label: "Hits S / ligne",
      raw: totalSessions > 0 ? avgHitsSPerSession : null,
      format: (v) => v.toFixed(1),
    },
    {
      kind: "num",
      label: "Hits D / ligne",
      raw: totalSessions > 0 ? avgHitsDPerSession : null,
      format: (v) => v.toFixed(1),
    },
    {
      kind: "num",
      label: "Hits T / ligne",
      raw: totalSessions > 0 ? avgHitsTPerSession : null,
      format: (v) => v.toFixed(1),
    },
    {
      kind: "num",
      label: "Miss / ligne",
      raw: totalSessions > 0 ? avgMissPerSession : null,
      format: (v) => v.toFixed(1),
    },
    {
      kind: "num",
      label: "Bust / ligne",
      raw: totalSessions > 0 ? avgBustPerSession : null,
      format: (v) => v.toFixed(1),
    },
    {
      kind: "num",
      label: "Bull / ligne",
      raw: totalSessions > 0 ? avgBullPerSession : null,
      format: (v) => v.toFixed(1),
    },
    {
      kind: "num",
      label: "DBull / ligne",
      raw: totalSessions > 0 ? avgDBullPerSession : null,
      format: (v) => v.toFixed(1),
    },
  ]);

  const blueItems = finalizeKpiItems([
    {
      kind: "text",
      label: "Hit préféré (global)",
      text: favoriteHitDisplay ?? null,
    },
    { kind: "num", label: "Best Visit (match)", raw: bestVisit },
    {
      kind: "num",
      label: "Best Checkout (match)",
      raw: bestCheckout > 0 ? bestCheckout : null,
    },
    {
      kind: "num",
      label: "Miss min / ligne",
      raw: minMiss,
      allowZero: true,
    },
    {
      kind: "num",
      label: "Miss max / ligne",
      raw: maxMiss,
    },
    {
      kind: "num",
      label: "Bust min / ligne",
      raw: minBust,
      allowZero: true,
    },
    {
      kind: "num",
      label: "Bust max / ligne",
      raw: maxBust,
    },
  ]);

  const green1Items = finalizeKpiItems([
    {
      kind: "num",
      label: "%Hits global",
      raw: pctHitsGlobal,
      allowZero: true,
      format: (v) => `${v.toFixed(1)}%`,
    },
    {
      kind: "num",
      label: "%Miss",
      raw: pctMissGlobal,
      allowZero: true,
      format: (v) => `${v.toFixed(1)}%`,
    },
    {
      kind: "num",
      label: "%S",
      raw: pctSimpleGlobal,
      allowZero: true,
      format: (v) => `${v.toFixed(1)}%`,
    },
    {
      kind: "num",
      label: "%D",
      raw: pctDoubleGlobal,
      allowZero: true,
      format: (v) => `${v.toFixed(1)}%`,
    },
    {
      kind: "num",
      label: "%T",
      raw: pctTripleGlobal,
      allowZero: true,
      format: (v) => `${v.toFixed(1)}%`,
    },
    {
      kind: "num",
      label: "%Bull (hits)",
      raw: pctBullGlobal,
      allowZero: true,
      format: (v) => `${v.toFixed(1)}%`,
    },
    {
      kind: "num",
      label: "%DBull (hits)",
      raw: pctDBullGlobal,
      allowZero: true,
      format: (v) => `${v.toFixed(1)}%`,
    },
  ]);

  const green2Items = finalizeKpiItems([
    { kind: "num", label: "Best Visit", raw: bestVisit },
    {
      kind: "num",
      label: "Best Checkout",
      raw: bestCheckout > 0 ? bestCheckout : null,
    },
    {
      kind: "num",
      label: "AVG3D (globale)",
      raw: globalAvg3D,
      format: (v) => v.toFixed(1),
    },
    {
      kind: "num",
      label: "%Hits global",
      raw: pctHitsGlobal,
      allowZero: true,
      format: (v) => `${v.toFixed(1)}%`,
    },
    {
      kind: "num",
      label: "%T (global)",
      raw: pctTripleGlobal,
      allowZero: true,
      format: (v) => `${v.toFixed(1)}%`,
    },
  ]);

  const hasAnyKpi =
    goldItems.length ||
    pinkItems.length ||
    blueItems.length ||
    green1Items.length ||
    green2Items.length;

  const currentGold =
    goldItems.length > 0 ? goldItems[ticker % goldItems.length] : null;
  const currentPink =
    pinkItems.length > 0 ? pinkItems[ticker % pinkItems.length] : null;
  const currentBlue =
    blueItems.length > 0 ? blueItems[ticker % blueItems.length] : null;
  const currentGreen1 =
    green1Items.length > 0 ? green1Items[ticker % green1Items.length] : null;
  const currentGreen2 =
    green2Items.length > 0 ? green2Items[ticker % green2Items.length] : null;

  const baseKpiBox: React.CSSProperties = {
    borderRadius: 22,
    padding: 10,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    textAlign: "center",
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

  const kpiLabelStyle: React.CSSProperties = {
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

  const pageSize = 10;
  const totalPages =
    selectedSessions.length > 0 ? Math.max(1, Math.ceil(selectedSessions.length / pageSize)) : 1;

  const reversedSessions = selectedSessions.slice().reverse();
  const pagedSessions = reversedSessions.slice(
    (page - 1) * pageSize,
    page * pageSize
  );

  // ============================================================
// STATS AVANCÉES X01 — RECORDS / ADVERSAIRES / TEAMMATES
// ============================================================

// 1) Regroupement des sessions par match
const groupedByMatch: Record<string, X01MultiSession[]> = {};
for (const s of lifetimeAllSessions) {
  if (!groupedByMatch[s.matchId]) groupedByMatch[s.matchId] = [];
  groupedByMatch[s.matchId].push(s);
}

// 2) Résultats du joueur sélectionné par match
type MatchOutcome = {
  matchId: string;
  isTeam: boolean;
  players: string[]; // ids dans le match
  teammates: string[];
  opponents: string[];
  won: boolean;
  margin: number | null; // diff (pour comparer)
  scoreLabel: string | null; // "3-0", "2-1", etc.
  legsPlayed: number;
  legsWon: number;
  setsPlayed: number;
  setsWon: number;
};

const outcomes: MatchOutcome[] = [];

for (const matchId in groupedByMatch) {
  const arr = groupedByMatch[matchId];
  const targetId = effectiveProfileId ?? profileId ?? null;

  const myLine = targetId
    ? arr.find((s) => x01SessionBelongsToProfile(s, String(targetId), playerName))
    : arr[0];

  if (!myLine) continue;

  const allIds = arr.map((s) => s.selectedPlayerId);
  const isTeamMatch = myLine.isTeam || false;

  // 🔥 Legs / sets calculés avec la même logique que plus haut
  const { legsPlayed, legsWon, setsPlayed, setsWon } =
    computeLegsSetsForLine(myLine, arr);

  // Détection teammates / opponents
  // DUO/MULTI : tous les autres joueurs sont des adversaires.
  // TEAMS : les joueurs du même teamId sont coéquipiers, les autres sont adversaires.
  const myTeamId = isTeamMatch ? String((myLine as any).teamId ?? "") : "";

  const teammates = arr
    .filter((s) => {
      if (String(s.selectedPlayerId) === String(myLine.selectedPlayerId)) return false;
      if (!isTeamMatch) return false;
      return String((s as any).teamId ?? "") === myTeamId;
    })
    .map((s) => s.selectedPlayerId);

  const opponents = arr
    .filter((s) => {
      if (String(s.selectedPlayerId) === String(myLine.selectedPlayerId)) return false;
      if (!isTeamMatch) return true;
      return String((s as any).teamId ?? "") !== myTeamId;
    })
    .map((s) => s.selectedPlayerId);

  // Calcul marge + score affichable.
  // IMPORTANT : sur les matchs Sets/Legs, les SETS gagnés représentent le vrai score final du match.
  // On les privilégie donc avant les legs pour éviter les faux 1-0.
  const finalScore = readLineScoreFromGroup(myLine, arr);
  let margin: number | null = finalScore.margin;
  let scoreLabel: string | null = finalScore.label;

  outcomes.push({
    matchId,
    isTeam: isTeamMatch,
    players: allIds,
    teammates,
    opponents,
    won: !!myLine.isWin,
    margin,
    scoreLabel,
    legsPlayed,
    legsWon,
    setsPlayed,
    setsWon,
  });
}

// ============================================================
// 3) RECORDS — TOP SCORE DUO / TEAM + PIRE DÉFAITE DUO
// ============================================================

// Helper : récupère le nombre de legs/sets gagnés à partir de "2-1", "3-0", etc.
const getMyScoreFromOutcome = (oc: MatchOutcome): number => {
  if (!oc.scoreLabel) return 0;
  const [meRaw] = oc.scoreLabel.split("-");
  const n = parseInt(meRaw ?? "0", 10);
  return Number.isFinite(n) ? n : 0;
};

// on distingue bien DUO (2 joueurs, pas TEAM) et TEAM
let bestDuoScore: string | null = null;
let bestTeamScore: string | null = null;
let worstDuoScore: string | null = null;

let bestDuoMargin = -Infinity;
let bestTeamMargin = -Infinity;
let worstDuoMargin = Infinity;

// 🔥 nouveau : pour départager 1-0 vs 2-1 (même marge, plus de legs gagnés)
let bestDuoMyScore = -Infinity;
let bestTeamMyScore = -Infinity;

for (const oc of outcomes) {
  if (oc.margin == null) continue;

  const isDuo = !oc.isTeam && oc.players.length === 2;
  const myScoreThis = getMyScoreFromOutcome(oc);

  if (isDuo) {
    // TOP SCORE DUO : d’abord marge, puis nb de legs/sets gagnés
    if (oc.won) {
      if (
        oc.margin > bestDuoMargin ||
        (oc.margin === bestDuoMargin && myScoreThis > bestDuoMyScore)
      ) {
        bestDuoMargin = oc.margin;
        bestDuoMyScore = myScoreThis;
        bestDuoScore = oc.scoreLabel ?? oc.margin.toString();
      }
    }

    // PIRE DÉFAITE DUO (inchangé : marge la plus négative)
    if (!oc.won && oc.margin < worstDuoMargin) {
      worstDuoMargin = oc.margin;
      worstDuoScore = oc.scoreLabel ?? oc.margin.toString();
    }
  }

  if (oc.isTeam && oc.won) {
    // TOP SCORE TEAM : même logique que DUO
    if (
      oc.margin > bestTeamMargin ||
      (oc.margin === bestTeamMargin && myScoreThis > bestTeamMyScore)
    ) {
      bestTeamMargin = oc.margin;
      bestTeamMyScore = myScoreThis;
      bestTeamScore = oc.scoreLabel ?? oc.margin.toString();
    }
  }
}

// ============================================================
// 4) ADVERSAIRES / TEAMMATES — FAVORIS + TABLEAU DÉTAILLÉ
// ============================================================

type VersusStats = {
  vsMatches: number; // matchs joués face à ce joueur
  vsWins: number; // matchs gagnés face à lui
  legsWon: number; // 🔥 legs gagnés contre lui
  setsWon: number; // 🔥 sets gagnés contre lui
  bestScoreLabel: string | null; // meilleur score "3-0", "2-1" vs ce joueur
  bestScoreMargin: number; // marge associée (pour comparer)
  teamMatches: number; // matchs joués AVEC lui en équipe
  teamWins: number; // matchs gagnés AVEC lui en équipe
  teamLegsWon: number; // legs gagnés AVEC lui en équipe
  teamSetsWon: number; // sets gagnés AVEC lui en équipe
  teamBestScoreLabel: string | null; // meilleur score d'équipe avec lui
  teamBestScoreMargin: number;
};

const perPersonStats: Record<string, VersusStats> = {};

const ensurePerson = (id: string): VersusStats => {
  if (!perPersonStats[id]) {
    perPersonStats[id] = {
      vsMatches: 0,
      vsWins: 0,
      legsWon: 0,
      setsWon: 0,
      bestScoreLabel: null,
      bestScoreMargin: -Infinity,
      teamMatches: 0,
      teamWins: 0,
      teamLegsWon: 0,
      teamSetsWon: 0,
      teamBestScoreLabel: null,
      teamBestScoreMargin: -Infinity,
    };
  }
  return perPersonStats[id];
};

// on remplit pour chaque match
for (const oc of outcomes) {
  const legsWonThis = oc.legsWon ?? 0;
  const setsWonThis = oc.setsWon ?? 0;

  if (oc.isTeam) {
    // Match TEAM :
    // - les joueurs du même teamId remplissent la partie coéquipier,
    // - les joueurs des autres équipes remplissent aussi la partie adversaire.
    // On évite ainsi les lignes à 0 alors que le match TEAM a bien été comptabilisé.
    for (const tm of oc.teammates) {
      const st = ensurePerson(tm);
      st.teamMatches++;
      if (oc.won) st.teamWins++;
      st.teamLegsWon += legsWonThis;
      st.teamSetsWon += setsWonThis;
      if (oc.margin != null && oc.scoreLabel && oc.margin > st.teamBestScoreMargin) {
        st.teamBestScoreMargin = oc.margin;
        st.teamBestScoreLabel = oc.scoreLabel;
      }
    }

    for (const opp of oc.opponents) {
      const st = ensurePerson(opp);
      st.vsMatches++;
      if (oc.won) st.vsWins++;
      st.legsWon += legsWonThis;
      st.setsWon += setsWonThis;
      if (oc.margin != null && oc.scoreLabel && oc.margin > st.bestScoreMargin) {
        st.bestScoreMargin = oc.margin;
        st.bestScoreLabel = oc.scoreLabel;
      }
    }
    continue;
  }

  // En individuel, le détail adversaires reste volontairement limité au DUO.
  const isDuo = oc.players.length === 2;
  if (!isDuo) continue;

  // adversaires (joués contre)
  for (const opp of oc.opponents) {
    const st = ensurePerson(opp);
    st.vsMatches++;
    if (oc.won) st.vsWins++;

    // 🔥 Legs / sets gagnés contre cet adversaire sur ce match
    st.legsWon += legsWonThis;
    st.setsWon += setsWonThis;

    // meilleur score vs cet adversaire
    if (oc.margin != null && oc.scoreLabel) {
      if (oc.margin > st.bestScoreMargin) {
        st.bestScoreMargin = oc.margin;
        st.bestScoreLabel = oc.scoreLabel;
      }
    }
  }
}

// ---- FAVORIS ----

// total de matchs X01 pour ce joueur
const totalMatchesPlayer = outcomes.length;

// 1) Adversaire favori = celui contre qui on a joué le plus
let favOpponentId: string | null = null;
let favOpponentMatches = 0;

for (const id in perPersonStats) {
  const st = perPersonStats[id];
  if (st.vsMatches > favOpponentMatches) {
    favOpponentMatches = st.vsMatches;
    favOpponentId = id;
  }
}

// 2) Max Win VS = celui contre qui on a le plus de victoires
let maxWinVsId: string | null = null;
let maxWinVsCount = 0;

for (const id in perPersonStats) {
  const st = perPersonStats[id];
  if (st.vsWins > maxWinVsCount) {
    maxWinVsCount = st.vsWins;
    maxWinVsId = id;
  }
}

// 3) Coéquipier favori = celui avec qui on a le plus de matchs TEAM
let favTeammateId: string | null = null;
let favTeammateMatches = 0;

for (const id in perPersonStats) {
  const st = perPersonStats[id];
  if (st.teamMatches > favTeammateMatches) {
    favTeammateMatches = st.teamMatches;
    favTeammateId = id;
  }
}

// ============================================================
// FORMATTAGE DES STATS MATCHS / FAVORIS POUR LE RENDER
// ============================================================

// Helper ultra tolérant pour récupérer le vrai profileId depuis une session
const getProfileIdFromSession = (s: any): string | undefined => {
  return (
    (s.profileId && String(s.profileId)) ||
    (s.profile_id && String(s.profile_id)) ||
    (s.profile && s.profile.id && String(s.profile.id)) ||
    (s.playerProfileId && String(s.playerProfileId)) ||
    (s.player_profile_id && String(s.player_profile_id)) ||
    undefined
  );
};

const getAvatarFromSession = (s: any): string | null => {
  const raw =
    s?.avatarDataUrl ??
    s?.avatarUrl ??
    s?.avatarURL ??
    s?.avatar ??
    s?.photoDataUrl ??
    s?.photoUrl ??
    s?.image ??
    s?.picture ??
    null;
  return typeof raw === "string" && raw.trim() ? raw : null;
};

// Mapping id (selectedPlayerId) -> nom + profileId + avatar
const playerNameMap: Record<string, string> = {};
const playerProfileIdMap: Record<string, string | undefined> = {};
const playerAvatarMap: Record<string, string | null | undefined> = {};

for (const s of filtered) {
  if (!s.selectedPlayerId) continue;
  const key = String(s.selectedPlayerId);

  if (!playerNameMap[key]) {
    playerNameMap[key] = s.playerName || key;
  }

  // 🔥 on essaie de récupérer un vrai profileId avec le helper
  if (!playerProfileIdMap[key]) {
    const pid = getProfileIdFromSession(s as any);
    if (pid) {
      playerProfileIdMap[key] = pid;
    }
  }

  // 🔥 avatar récupéré depuis X01MultiSession avec tous les champs connus
  const av = getAvatarFromSession(s as any);
  if (playerAvatarMap[key] === undefined || (!playerAvatarMap[key] && av)) {
    playerAvatarMap[key] = av;
  }
}

// Second passage : si une même personne apparaît avec un autre id mais le même nom,
// on réutilise l'avatar trouvé ailleurs au lieu de retomber sur l'initiale.
const avatarByName: Record<string, string> = {};
for (const s of filtered) {
  const nm = String((s as any).playerName || "").trim().toLowerCase();
  const av = getAvatarFromSession(s as any);
  if (nm && av && !avatarByName[nm]) avatarByName[nm] = av;
}
for (const id in playerNameMap) {
  const nm = String(playerNameMap[id] || "").trim().toLowerCase();
  if (nm && !playerAvatarMap[id] && avatarByName[nm]) {
    playerAvatarMap[id] = avatarByName[nm];
  }
}

// Noms "humains"
const favOpponentName =
  favOpponentId ? playerNameMap[favOpponentId] ?? favOpponentId : null;
const maxWinVsName =
  maxWinVsId ? playerNameMap[maxWinVsId] ?? maxWinVsId : null;
const favTeammateName =
  favTeammateId ? playerNameMap[favTeammateId] ?? favTeammateId : null;

// vrais profileId (optionnels)
const favOpponentProfileId =
  favOpponentId ? playerProfileIdMap[favOpponentId] : undefined;
const maxWinVsProfileId =
  maxWinVsId ? playerProfileIdMap[maxWinVsId] : undefined;
const favTeammateProfileId =
  favTeammateId ? playerProfileIdMap[favTeammateId] : undefined;

// URLs d'avatar (data URL ou HTTP)
const favOpponentAvatarUrl =
  favOpponentId ? playerAvatarMap[favOpponentId] ?? null : null;
const maxWinVsAvatarUrl =
  maxWinVsId ? playerAvatarMap[maxWinVsId] ?? null : null;
const favTeammateAvatarUrl =
  favTeammateId ? playerAvatarMap[favTeammateId] ?? null : null;

// valeurs numériques sous les avatars
const favOpponentStats =
  favOpponentId != null ? perPersonStats[favOpponentId] : null;
const maxWinVsStats =
  maxWinVsId != null ? perPersonStats[maxWinVsId] : null;
const favTeammateStats =
  favTeammateId != null ? perPersonStats[favTeammateId] : null;

const favOpponentMatchesPct =
  favOpponentStats && totalMatchesPlayer > 0
    ? ((favOpponentStats.vsMatches / totalMatchesPlayer) * 100).toFixed(1)
    : null;

const maxWinVsRatePct =
  maxWinVsStats && maxWinVsStats.vsMatches > 0
    ? ((maxWinVsStats.vsWins / maxWinVsStats.vsMatches) * 100).toFixed(1)
    : null;

const favTeammateMatchesPct =
  favTeammateStats && totalMatchesPlayer > 0
    ? ((favTeammateStats.teamMatches / totalMatchesPlayer) * 100).toFixed(1)
    : null;

const bestDuoScoreDisplay = bestDuoScore ?? "-";
const bestTeamScoreDisplay = bestTeamScore ?? "-";
const worstDuoScoreDisplay = worstDuoScore ?? "-";

const pctMatchWinDisplay =
  matchesX01Total > 0 ? `${pctWinX01.toFixed(1)}%` : "0.0%";
const pctLegsWinDisplay =
  legsPlayedX01 > 0 ? `${pctLegsWinX01.toFixed(1)}%` : "0.0%";
const pctSetsWinDisplay =
  setsPlayedX01 > 0 ? `${pctSetsWinX01.toFixed(1)}%` : "0.0%";

// LIGNES POUR LE TABLEAU "DÉTAILS ADVERSAIRES / COÉQUIPIERS"
// Une seule ligne par personne : un joueur peut avoir des chiffres côté adversaire
// ET côté coéquipier selon les matchs. On garde les deux colonnes côte à côte.
const detailRelationRows = Object.entries(perPersonStats)
  .filter(([, st]) => st.vsMatches > 0 || st.teamMatches > 0)
  .map(([id, st]) => ({
    id,
    name: playerNameMap[id] ?? id,
    profileId: playerProfileIdMap[id] ?? id,
    avatarDataUrl: playerAvatarMap[id] ?? null,
    opponent: {
      matches: st.vsMatches,
      legsWon: st.legsWon,
      setsWon: st.setsWon,
      wins: st.vsWins,
      bestScore: st.bestScoreLabel,
    },
    teammate: {
      matches: st.teamMatches,
      legsWon: st.teamLegsWon,
      setsWon: st.teamSetsWon,
      wins: st.teamWins,
      bestScore: st.teamBestScoreLabel,
    },
  }))
  .sort((a, b) => {
    const aTotal = a.opponent.matches + a.teammate.matches;
    const bTotal = b.opponent.matches + b.teammate.matches;
    const aWins = a.opponent.wins + a.teammate.wins;
    const bWins = b.opponent.wins + b.teammate.wins;
    return bTotal - aTotal || bWins - aWins || a.name.localeCompare(b.name);
  });

// ------------------- RENDER -------------------
return (
  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
    {/* Filtres de période J/S/M/A/ALL — le niveau actuel est désormais un KPI séparé */}
    <div style={{ ...card, padding: 14, textAlign: "center" }}>
      <div
        style={{
          ...goldNeon,
          fontSize: 18,
          marginBottom: 10,
          textAlign: "center",
        }}
        >
          X01 MULTI
        </div>

        {!indexReady && (
          <div role="status" style={{ padding: 9, marginBottom: 8, fontSize: 11, border: "1px solid rgba(246,194,86,.35)", borderRadius: 10, color: T.gold }}>
            Index X01 en reconstruction · les chiffres définitifs arrivent après vérification de History.
          </div>
        )}
        <button type="button" onClick={() => setShowAdvancedFilters((v) => !v)}
          style={{ background: "rgba(246,194,86,.09)", color: T.gold, padding: "8px 12px", border: "1px solid rgba(246,194,86,.35)", borderRadius: 10, width: "100%", fontWeight: 900, cursor: "pointer" }}>
          {showAdvancedFilters ? "Masquer les filtres avancés ▲" : "Filtres avancés (période · score · équipes) ▼"}
        </button>
        {showAdvancedFilters && <div>
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            justifyContent: "center",
            gap: 6,
            flexWrap: "nowrap",
            transform: "scale(0.92)",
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
                {periodLabels[r]}
              </GoldPill>
            )
          )}
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "row",
            justifyContent: "center",
            gap: 6,
            flexWrap: "wrap",
            transform: "scale(0.92)",
            transformOrigin: "center",
            marginTop: 8,
          }}
        >
          {(["all", 301, 501, 701, 901, 1001] as X01ScoreFilterKey[]).map((key) => (
            <GoldPill
              key={`score-${key}`}
              active={scoreFilter === key}
              onClick={() => setScoreFilter(key)}
              style={{ padding: "4px 10px", fontSize: 10, minWidth: "unset", whiteSpace: "nowrap" }}
            >
              {key === "all" ? "Scores" : key}
            </GoldPill>
          ))}
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "row",
            justifyContent: "center",
            gap: 6,
            flexWrap: "wrap",
            transform: "scale(0.92)",
            transformOrigin: "center",
            marginTop: 4,
          }}
        >
          {([
            ["all", "Tous X01"],
            ["duo", "Duo"],
            ["multi", "Multi"],
            ["team", "Team"],
          ] as [X01VariantFilterKey, string][]).map(([key, label]) => (
            <GoldPill
              key={`variant-${key}`}
              active={variantFilter === key}
              onClick={() => setVariantFilter(key)}
              style={{ padding: "4px 10px", fontSize: 10, minWidth: "unset", whiteSpace: "nowrap" }}
            >
              {label}
            </GoldPill>
          ))}
        </div>
        </div>}
      </div>

      <div style={{ ...card, padding: 8, marginTop: 2 }}>
        <div style={{ fontSize: 10, fontWeight: 1000, color: T.gold, textAlign: "center", marginBottom: 7 }}>
          VUES X01 PAR TYPE DE SORTIE
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 4 }}>
          {[
            { key: "all", label: "TOUS", sub: "Historique", active: scoreFilter === "all" && outFilter === "all", apply: () => { setScoreFilter("all"); setOutFilter("all"); } },
            { key: "501do", label: "501 DO", sub: "Niveau", active: scoreFilter === 501 && outFilter === "double", apply: () => { setScoreFilter(501); setOutFilter("double"); } },
            { key: "so", label: "SO", sub: "Simple Out", active: outFilter === "simple", apply: () => { setScoreFilter("all"); setOutFilter("simple"); } },
            { key: "do", label: "DO", sub: "Tous DO", active: scoreFilter === "all" && outFilter === "double", apply: () => { setScoreFilter("all"); setOutFilter("double"); } },
            { key: "mo", label: "MO", sub: "Master Out", active: outFilter === "master", apply: () => { setScoreFilter("all"); setOutFilter("master"); } },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={tab.apply}
              style={{
                border: tab.active ? "1px solid rgba(246,194,86,.88)" : "1px solid rgba(255,255,255,.12)",
                background: tab.active ? "linear-gradient(180deg, rgba(246,194,86,.20), rgba(246,194,86,.07))" : "rgba(255,255,255,.025)",
                color: tab.active ? "#ffe49b" : "rgba(255,255,255,.72)",
                borderRadius: 12,
                padding: "9px 6px 8px",
                minWidth: 0,
                cursor: "pointer",
                boxShadow: tab.active ? "0 0 16px rgba(246,194,86,.14)" : "none",
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 1000, lineHeight: 1 }}>{tab.label}</div>
              <div style={{ marginTop: 4, fontSize: 8, fontWeight: 800, opacity: .72, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{tab.sub}</div>
            </button>
          ))}
        </div>
      </div>

      <div style={{ fontSize: 10, color: T.text70, textAlign: "center", marginTop: -4, padding: "0 8px" }}>
        TOUS affiche également les parties anciennes à sortie non renseignée. Elles ne sont jamais reclassées artificiellement en SO/DO/MO. Le niveau reste basé uniquement sur 501 DO confirmé.
        <div style={{ marginTop: 5, color: T.gold, fontWeight: 800 }}>
          {lifetimeProfileSessions.length} parties X01 retrouvées · {lifetimeProfileSessions.filter((s) => s.x01OutMode === "unknown").length} anciennes parties sans type de sortie renseigné
        </div>
      </div>

      {/* V129 — deux niveaux explicites : lifetime complet + indicateur actuel last-10. */}
      <div
        style={{
          ...card,
          padding: 12,
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 10,
        }}
      >
        <div
          style={{
            border: "1px solid rgba(71,181,255,.32)",
            borderRadius: 14,
            padding: "11px 10px",
            background: "rgba(71,181,255,.07)",
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 10, fontWeight: 900, letterSpacing: .6, color: "#47B5FF" }}>
            {levelLabels.global}
          </div>
          <div style={{ fontSize: 24, fontWeight: 1000, marginTop: 3 }}>
            {lifetimeLevelAvg3D > 0 ? lifetimeLevelAvg3D.toFixed(2) : "—"}
          </div>
          <div style={{ fontSize: 10, opacity: .72, marginTop: 2 }}>
            AVG3D 501 DO · {lifetimeLevelMatches} matchs de référence
          </div>
        </div>

        <div
          style={{
            border: "1px solid rgba(255,213,106,.38)",
            borderRadius: 14,
            padding: "11px 10px",
            background: "rgba(255,213,106,.08)",
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 10, fontWeight: 900, letterSpacing: .6, color: T.gold }}>
            {levelLabels.current}
          </div>
          <div style={{ fontSize: 24, fontWeight: 1000, marginTop: 3, color: "#ffe49b" }}>
            {currentLevelAvg3D > 0 ? currentLevelAvg3D.toFixed(2) : "—"}
          </div>
          <div style={{ fontSize: 10, opacity: .72, marginTop: 2 }}>
            AVG3D actuel 501 DO · {currentLevelMatches}/10 derniers matchs
          </div>
        </div>
      </div>

      {/* V130 — les autres configurations ne contaminent jamais le niveau 501 DO. */}
      <div style={{ ...card, padding: 10 }}>
        <div style={{ ...goldNeon, fontSize: 11, marginBottom: 8 }}>AVG3D / FINISH PAR TYPE DE SORTIE</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
          {([
            ["simple", "SO · Simple Out"],
            ["double", "DO · Double Out"],
            ["master", "MO · Master Out"],
          ] as const).map(([mode, label]) => {
            const official = officialProfile?.exitModes[mode];
            const row = { avg3D: official?.avg3d.value ?? 0, avgFinish: official?.avgFinish ?? 0, matches: official?.matches ?? 0, finishes: official?.finishSamples ?? 0, covered:official?.finishCoveredMatches??0 };
            return (
              <div key={mode} style={{ border: "1px solid rgba(246,194,86,.22)", borderRadius: 12, padding: 9, background: "rgba(255,255,255,.025)" }}>
                <div style={{ fontSize: 9, fontWeight: 900, color: T.gold }}>{label}</div>
                <div style={{ marginTop: 5, fontSize: 15, fontWeight: 1000 }}>{row.avg3D > 0 ? row.avg3D.toFixed(2) : "—"} <span style={{ fontSize: 8, opacity: .65 }}>AVG3D</span></div>
                <div style={{ marginTop: 3, fontSize: 11, fontWeight: 900, color: "#9ee7ff" }}>{row.avgFinish > 0 ? row.avgFinish.toFixed(1) : "—"} <span style={{ fontSize: 8, opacity: .65 }}>AVG FINISH</span></div>
                <div style={{ marginTop: 3, fontSize: 8, opacity: .62 }}>{row.covered}/{row.matches} matchs documentés · {row.finishes} finishes</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Onglets rapides : évite de scroller toute la page pour retrouver une famille de stats. */}
      <div
        style={{
          ...card,
          padding: 8,
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 6,
          position: "sticky",
          top: 0,
          zIndex: 5,
        }}
      >
        {[
          ["Résumé", "x01multi-summary"],
          ["Matchs", "x01multi-matches"],
          ["Courbes", "x01multi-charts"],
          ["Détails", "x01multi-history"],
        ].map(([label, id]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              const el = typeof document !== "undefined" ? document.getElementById(id) : null;
              el?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
            style={{
              border: "1px solid rgba(246,194,86,.35)",
              borderRadius: 999,
              background: "rgba(0,0,0,.45)",
              color: T.gold,
              fontSize: 10,
              fontWeight: 900,
              padding: "7px 4px",
              textTransform: "uppercase",
              letterSpacing: .35,
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <div id="x01multi-summary" />

      {/* KPI carrousels */}
      {totalSessions > 0 && hasAnyKpi && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 10,
            }}
          >
            <div style={makeKpiBox("#47B5FF")}>
              <div style={{ ...kpiLabelStyle, color: "#47B5FF" }}>CUMUL</div>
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

            <div style={makeKpiBox("#FF6FB5")}>
              <div style={{ ...kpiLabelStyle, color: "#FF6FB5" }}>MOYENNES</div>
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

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr",
              gap: 10,
            }}
          >
            <div style={makeKpiBox(T.gold)}>
              <div style={{ ...kpiLabelStyle, color: T.gold }}>RECORDS</div>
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

            <div style={makeKpiBox("#7CFF9A")}>
              <div style={{ ...kpiLabelStyle, color: "#7CFF9A" }}>
                POURCENTAGES
              </div>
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

            <div style={makeKpiBox("#7CFF9A")}>
              <div style={{ ...kpiLabelStyle, color: "#7CFF9A" }}>
                % / BV / CO
              </div>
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

      {/* Résumé nb de lignes */}
      <div
        style={{
          borderRadius: 20,
          padding: "12px 14px",
          marginBottom: 3,
          marginTop: 15,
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
          <span>Sessions</span>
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

      {totalSessions === 0 && (
        <div style={{ ...card, fontSize: 13, color: T.text70 }}>
          {indexReady
            ? "Aucune partie dans cette sélection. Vérifier le rattachement du profil ou choisir une autre configuration."
            : "Historique X01 en reconstruction — aucune absence de partie n’est encore confirmée."}
        </div>
      )}

      {totalSessions === 0 && <BridgeImpactGraph profileId={effectiveProfileId} offlineProfileId={offlineProfileId} filter={{range,score:scoreFilter,out:outFilter,variant:variantFilter}} nativeGraph={null}/>}
      {totalSessions > 0 && (
        <>

                    {/* ====== STATS DÉTAILLÉES (GLOBAL) — COPY TRAINING X01 ====== */}
                    <div style={{ ...card }}>
            {(() => {
              const totalHitsRow = totalHits;
              const totalMissRow = gMiss;
              const totalBustRow = gBust;
              const totalBullRow = gBull;
              const totalDBullRow = gDBull;
              const throws = totalThrows;
              const hitsForPct = totalHitsRow;

              const rows = [
                {
                  label: "Darts",
                  min: minDarts,
                  max: maxDarts,
                  total: totalDarts,
                  pct: null,
                },
                {
                  label: "Hits",
                  min: minHits,
                  max: maxHits,
                  total: totalHitsRow,
                  pct: throws > 0 ? (totalHitsRow / throws) * 100 : null,
                },
                {
                  label: "Miss",
                  min: minMiss,
                  max: maxMiss,
                  total: totalMissRow,
                  pct: throws > 0 ? (totalMissRow / throws) * 100 : null,
                },
                {
                  label: "S",
                  min: minS,
                  max: maxS,
                  total: gHitsS,
                  pct: hitsForPct > 0 ? (gHitsS / hitsForPct) * 100 : null,
                },
                {
                  label: "D",
                  min: minD,
                  max: maxD,
                  total: gHitsD,
                  pct: hitsForPct > 0 ? (gHitsD / hitsForPct) * 100 : null,
                },
                {
                  label: "T",
                  min: minT,
                  max: maxT,
                  total: gHitsT,
                  pct: hitsForPct > 0 ? (gHitsT / hitsForPct) * 100 : null,
                },
                {
                  label: "Bull",
                  min: minBull,
                  max: maxBull,
                  total: totalBullRow,
                  pct: hitsForPct > 0 ? (totalBullRow / hitsForPct) * 100 : null,
                },
                {
                  label: "DBull",
                  min: minDBull,
                  max: maxDBull,
                  total: totalDBullRow,
                  pct: hitsForPct > 0 ? (totalDBullRow / hitsForPct) * 100 : null,
                },
                {
                  label: "Bust",
                  min: minBust,
                  max: maxBust,
                  total: totalBustRow,
                  pct: throws > 0 ? (totalBustRow / throws) * 100 : null,
                },
                // 🔥 Nouvelle ligne CO
                {
                  label: "CO",
                  min: minCO,
                  max: maxCO,
                  // on compte le nombre de sessions avec au moins un checkout
                  total: sessionsWithCO,
                  // % de sessions avec au moins un CO
                  pct: pctCOGlobal ?? null,
                },
              ];

              return (
                <>
                  {/* Titre + capsule "Session" comme sur Training X01 */}
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 10,
                    }}
                  >
                    <div
                      style={{
                        fontSize: 12,
                        textTransform: "uppercase",
                        color: T.text70,
                        letterSpacing: 0.6,
                        fontWeight: 700,
                      }}
                    >
                      Stats détaillées (global)
                    </div>
                  </div>

                  <div style={{ fontSize: 11, color: T.text70, marginBottom: 8 }}>
                    Hits/Miss : part des fléchettes renseignées · S/D/T/Bull/DBull : part des hits ·
                    Bust : événements par fléchettes renseignées · CO : parties avec checkout.
                    {totalDarts > totalThrows ? " Données de hits partielles : les pourcentages ne couvrent pas toutes les fléchettes enregistrées." : ""}
                  </div>
                  {/* Tableau principal : Stat / min-max / total / % */}
                  <table
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                      fontSize: 12,
                      color: T.text70,
                    }}
                  >
                    <thead>
                      <tr style={{ color: T.gold }}>
                        <th
                          style={{
                            paddingBottom: 6,
                            textAlign: "left",
                            fontWeight: 700,
                          }}
                        >
                          Stat
                        </th>
                        <th
                          style={{
                            paddingBottom: 6,
                            textAlign: "right",
                            fontWeight: 700,
                          }}
                        >
                          Session min / max
                        </th>
                        <th
                          style={{
                            paddingBottom: 6,
                            textAlign: "right",
                            fontWeight: 700,
                          }}
                        >
                          Total
                        </th>
                        <th
                          style={{
                            paddingBottom: 6,
                            textAlign: "right",
                            fontWeight: 700,
                          }}
                        >
                          %
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr
                          key={row.label}
                          style={{
                            borderTop: "1px solid rgba(255,255,255,.06)",
                          }}
                        >
                          {/* Libellé */}
                          <td style={{ padding: "5px 0" }}>{row.label}</td>

                          {/* Min / Max */}
                          <td
                            style={{
                              padding: "5px 0",
                              textAlign: "right",
                            }}
                          >
                            {row.min == null && row.max == null
                              ? "-"
                              : `${row.min ?? "-"} / ${row.max ?? "-"}`}
                          </td>

                          {/* Total */}
                          <td
                            style={{
                              padding: "5px 0",
                              textAlign: "right",
                              color: T.gold,
                            }}
                          >
                            {row.total ?? "-"}
                          </td>

                          {/* % */}
                          <td
                            style={{
                              padding: "5px 0",
                              textAlign: "right",
                              color: "#7CFF9A",
                            }}
                          >
                            {row.pct == null || !Number.isFinite(row.pct)
                              ? "-"
                              : `${row.pct.toFixed(1)}%`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {/* Barre séparatrice */}
                  <div
                    style={{
                      marginTop: 10,
                      borderTop: "1px solid rgba(255,255,255,.12)",
                      paddingTop: 10,
                    }}
                  />

                  {/* Sous-bloc MOYENNES (rose) */}
                  <div style={{ textAlign: "center", marginBottom: 10 }}>
                    <div
                      style={{
                        fontSize: 11,
                        textTransform: "uppercase",
                        letterSpacing: 0.8,
                        fontWeight: 800,
                        color: "#FF6FB5",
                        marginBottom: 6,
                      }}
                    >
                      Moyennes
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <div style={{ flex: 1 }}>
                        <div
                          style={{
                            fontSize: 10,
                            textTransform: "uppercase",
                            color: T.text70,
                          }}
                        >
                          Moy.1D
                        </div>
                        <div
                          style={{
                            fontSize: 16,
                            fontWeight: 800,
                            color: "#FFB8DE",
                          }}
                        >
                          {globalAvg1D !== null ? globalAvg1D.toFixed(2) : "—"}
                        </div>
                      </div>
                      <div style={{ flex: 1 }}>
                        <div
                          style={{
                            fontSize: 10,
                            textTransform: "uppercase",
                            color: T.text70,
                          }}
                        >
                          AVG3D
                        </div>
                        <div
                          style={{
                            fontSize: 16,
                            fontWeight: 800,
                            color: "#FFB8DE",
                          }}
                        >
                          {globalAvg3D !== null ? globalAvg3D.toFixed(1) : "—"}
                        </div>
                      </div>
                      <div style={{ flex: 1 }}>
                        <div
                          style={{
                            fontSize: 10,
                            textTransform: "uppercase",
                            color: T.text70,
                          }}
                        >
                          Best AVG3D
                        </div>
                        <div
                          style={{
                            fontSize: 16,
                            fontWeight: 800,
                            color: "#FFB8DE",
                          }}
                        >
                          {bestAvg3DSession
                            ? bestAvg3DSession.toFixed(1)
                            : "-"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Sous-bloc RECORDS (vert) */}
                  <div style={{ textAlign: "center", marginBottom: 10 }}>
                    <div
                      style={{
                        fontSize: 11,
                        textTransform: "uppercase",
                        letterSpacing: 0.8,
                        fontWeight: 800,
                        color: "#7CFF9A",
                        marginBottom: 6,
                      }}
                    >
                      Records
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <div style={{ flex: 1 }}>
                        <div
                          style={{
                            fontSize: 10,
                            textTransform: "uppercase",
                            color: T.text70,
                          }}
                        >
                          Best Visit
                        </div>
                        <div
                          style={{
                            fontSize: 16,
                            fontWeight: 800,
                            color: "#7CFF9A",
                          }}
                        >
                          {bestVisit || "-"}
                        </div>
                      </div>
                      <div style={{ flex: 1 }}>
                        <div
                          style={{
                            fontSize: 10,
                            textTransform: "uppercase",
                            color: T.text70,
                          }}
                        >
                          Best CO
                        </div>
                        <div
                          style={{
                            fontSize: 16,
                            fontWeight: 800,
                            color: "#7CFF9A",
                          }}
                        >
                          {bestCheckout > 0 ? bestCheckout : "-"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Sous-bloc FAVORIS (bleu) */}
                  <div style={{ textAlign: "center" }}>
                    <div
                      style={{
                        fontSize: 11,
                        textTransform: "uppercase",
                        letterSpacing: 0.8,
                        fontWeight: 800,
                        color: "#47B5FF",
                        marginBottom: 6,
                      }}
                    >
                      Favoris
                    </div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <div style={{ flex: 1 }}>
                        <div
                          style={{
                            fontSize: 10,
                            textTransform: "uppercase",
                            color: T.text70,
                          }}
                        >
                          S
                        </div>
                        <div
                          style={{
                            fontSize: 14,
                            fontWeight: 800,
                            color: "#E5F2FF",
                          }}
                        >
                          {favoriteSimpleDisplay ?? "-"}
                        </div>
                      </div>
                      <div style={{ flex: 1 }}>
                        <div
                          style={{
                            fontSize: 10,
                            textTransform: "uppercase",
                            color: T.text70,
                          }}
                        >
                          D
                        </div>
                        <div
                          style={{
                            fontSize: 14,
                            fontWeight: 800,
                            color: "#E5F2FF",
                          }}
                        >
                          {favoriteDoubleDisplay ?? "-"}
                        </div>
                      </div>
                      <div style={{ flex: 1 }}>
                        <div
                          style={{
                            fontSize: 10,
                            textTransform: "uppercase",
                            color: T.text70,
                          }}
                        >
                          T
                        </div>
                        <div
                          style={{
                            fontSize: 14,
                            fontWeight: 800,
                            color: "#E5F2FF",
                          }}
                        >
                          {favoriteTripleDisplay ?? "-"}
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>


                  <div id="x01multi-matches" />
                  {/* ====== STATS MATCHS X01 — DUO / MULTI / TEAM ====== */}
<div style={{ ...card }}>

{/* ---- DUO ---- */}
<div style={{ marginBottom: 12 }}>
  <div style={{
    fontSize: 11,
    textTransform: "uppercase",
    color: "#FFB74D",
    fontWeight: 700,
    marginBottom: 4,
  }}>
    Matchs DUO
  </div>

  <div style={{ ...statRowBox, borderTop: "none", fontSize: 11, color: T.text70, fontWeight: 700 }}>
    <span style={{ flex: 2 }}>Intitulé</span>
    <span style={{ flex: 1, textAlign: "right" }}>Win / Total</span>
    <span style={{ flex: 1, textAlign: "right" }}>%Win</span>
  </div>

  {[
    { label: "Matchs duo", total: duoTotal, win: duoWins, pct: duoPctWin },
    { label: "Legs duo", total: duoLegsPlayed, win: duoLegsWon, pct: duoPctLegs },
    { label: "Sets duo", total: duoSetsPlayed, win: duoSetsWon, pct: duoPctSets },
  ].map((row) => (
    <div key={row.label} style={statRowBox}>
      <span style={{ flex: 2 }}>{row.label}</span>
      <span style={{ flex: 1, textAlign: "right", color: "#E5FFEF" }}>
        {row.win} / {row.total}
      </span>
      <span style={{ flex: 1, textAlign: "right", color: "#7CFF9A" }}>
        {row.pct}%
      </span>
    </div>
  ))}
</div>

{/* ---- MULTI ---- */}
<div style={{ marginBottom: 12 }}>
  <div style={{
    fontSize: 11,
    textTransform: "uppercase",
    color: "#FFB74D",
    fontWeight: 700,
    marginBottom: 4,
  }}>
    Matchs MULTI
  </div>

  <div style={{ ...statRowBox, borderTop: "none", fontSize: 11, color: T.text70, fontWeight: 700 }}>
    <span style={{ flex: 2 }}>Intitulé</span>
    <span style={{ flex: 1, textAlign: "right" }}>Win / Total</span>
    <span style={{ flex: 1, textAlign: "right" }}>%Win</span>
  </div>

  {[
    {
      label: "Matchs multi",
      total: multiTotal,
      win: multiWins,
      pct: multiPctWin,
    },
    {
      label: "Finish multi",
      total: multiTotal,
      win: multiFinishCount,
      pct: multiPctFinish,
    },
  ].map((row) => (
    <div key={row.label} style={statRowBox}>
      <span style={{ flex: 2 }}>{row.label}</span>
      <span style={{ flex: 1, textAlign: "right", color: "#E5FFEF" }}>
        {row.win} / {row.total}
      </span>
      <span style={{ flex: 1, textAlign: "right", color: "#7CFF9A" }}>
        {row.pct}%
      </span>
    </div>
  ))}

  {/* ---- PODIUMS ---- */}
  <div style={{ marginTop: 8, display: "flex", justifyContent: "space-between", gap: 8 }}>
    {[
      { label: "1er", color: T.gold, value: multiRanks.first },
      { label: "2e", color: "#E0E0E0", value: multiRanks.second },
      { label: "3e", color: "#B0BEC5", value: multiRanks.third },
    ].map((p) => (
      <div key={p.label} style={{
        flex: 1, borderRadius: 14, padding: "6px 8px",
        background: "rgba(0,0,0,.45)", border: "1px solid rgba(255,255,255,.12)",
        textAlign: "center"
      }}>
        <div style={{ fontSize: 10, color: T.text70 }}>{p.label}</div>
        <div style={{ fontSize: 14, fontWeight: 800, color: p.color }}>{p.value}</div>
      </div>
    ))}
  </div>

  {/* ---- TABLEAU 4e → 10+ ---- */}
  <div style={{
    marginTop: 8, borderRadius: 12,
    padding: "6px 10px 8px",
    background: "rgba(0,0,0,.45)",
    border: "1px solid rgba(255,255,255,.08)",
  }}>
    <div style={{ fontSize: 10, textTransform: "uppercase", color: T.text70, marginBottom: 4 }}>
      Multi / classements
    </div>

    <div style={{ display: "flex", fontSize: 10, color: T.text70, marginBottom: 2 }}>
      <div style={{ flex: 1 }}>Place</div>
      <div style={{ width: 60, textAlign: "right" }}>Total</div>
    </div>

    {[
      { label: "4e", value: multiRanks.place4 },
      { label: "5e", value: multiRanks.place5 },
      { label: "6e", value: multiRanks.place6 },
      { label: "7e", value: multiRanks.place7 },
      { label: "8e", value: multiRanks.place8 },
      { label: "9e", value: multiRanks.place9 },
      { label: "10+", value: multiRanks.place10plus },
    ].map((row) => (
      <div key={row.label} style={{
        display: "flex", fontSize: 10,
        color: T.text, lineHeight: 1.5,
      }}>
        <div style={{ flex: 1 }}>{row.label}</div>
        <div style={{ width: 60, textAlign: "right" }}>{row.value}</div>
      </div>
    ))}
  </div>
</div>

{/* ---- TEAM ---- */}
<div>
  <div style={{
    fontSize: 11,
    textTransform: "uppercase",
    color: "#FFB74D",
    fontWeight: 700,
    marginBottom: 4,
  }}>
    Matchs TEAM
  </div>

  <div style={{ ...statRowBox, borderTop: "none", fontSize: 11, color: T.text70, fontWeight: 700 }}>
    <span style={{ flex: 2 }}>Intitulé</span>
    <span style={{ flex: 1, textAlign: "right" }}>Win / Total</span>
    <span style={{ flex: 1, textAlign: "right" }}>%Win</span>
  </div>

  {[
    { label: "Matchs team", total: teamTotal, win: teamWins, pct: teamPctWin },
    { label: "Legs Win team", total: teamLegsPlayed, win: teamLegsWon, pct: teamPctLegs },
    { label: "Sets Win team", total: teamSetsPlayed, win: teamSetsWon, pct: teamPctSets },
  ].map((row) => (
    <div key={row.label} style={statRowBox}>
      <span style={{ flex: 2 }}>{row.label}</span>
      <span style={{ flex: 1, textAlign: "right", color: "#E5FFEF" }}>
        {row.win} / {row.total}
      </span>
      <span style={{ flex: 1, textAlign: "right", color: "#7CFF9A" }}>
        {row.pct}%
      </span>
    </div>
  ))}

  {/* 🔥 FORMATS TEAM : 2v2 / 3v3 / 2v2v2 / ... */}
  {Object.keys(teamFormatStats).length > 0 && (
    <div
      style={{
        marginTop: 8,
        borderRadius: 12,
        padding: "6px 10px 8px",
        background: "rgba(0,0,0,.45)",
        border: "1px solid rgba(255,255,255,.08)",
      }}
    >
      <div
        style={{
          fontSize: 10,
          textTransform: "uppercase",
          color: T.text70,
          marginBottom: 4,
        }}
      >
        Formats team
      </div>

      <div
        style={{
          display: "flex",
          fontSize: 10,
          color: T.text70,
          marginBottom: 2,
        }}
      >
        <div style={{ flex: 2 }}>Format</div>
        <div style={{ flex: 1, textAlign: "right" }}>Win / Total</div>
        <div style={{ flex: 1, textAlign: "right" }}>%Win</div>
      </div>

      {Object.entries(teamFormatStats).map(([format, st]) => {
        const pctWin =
          st.total > 0 ? ((st.win / st.total) * 100).toFixed(1) : "0.0";
        return (
          <div
            key={format}
            style={{
              display: "flex",
              fontSize: 10,
              color: T.text,
              lineHeight: 1.5,
            }}
          >
            <div style={{ flex: 2 }}>{format}</div>
            <div style={{ flex: 1, textAlign: "right" }}>
              {st.win} / {st.total}
            </div>
            <div style={{ flex: 1, textAlign: "right" }}>{pctWin}%</div>
          </div>
        );
      })}
    </div>
  )}
</div>

</div>

{/* ====== MOYENNES / RECORDS / FAVORIS — MATCHS ====== */}
<div style={{ ...card, marginTop: 12 }}>
  <div
    style={{
      display: "flex",
      flexDirection: "column",
      gap: 16,
      textAlign: "center",
    }}
  >
    {/* MOYENNES WIN */}
    <div>
      <div
        style={{
          fontSize: 11,
          textTransform: "uppercase",
          color: "#FF6FB5",
          fontWeight: 800,
          marginBottom: 8,
        }}
      >
        Moyennes WIN
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <div style={{ flex: 1 }}>
          <div
            style={{
              fontSize: 9,
              color: T.text70,
              textTransform: "uppercase",
            }}
          >
            % match WIN
          </div>
          <div
            style={{
              fontSize: 16,
              fontWeight: 800,
              color: "#FFB8DE",
            }}
          >
            {pctMatchWinDisplay}
          </div>
        </div>
        <div style={{ flex: 1 }}>
          <div
            style={{
              fontSize: 9,
              color: T.text70,
              textTransform: "uppercase",
            }}
          >
            % leg WIN
          </div>
          <div
            style={{
              fontSize: 16,
              fontWeight: 800,
              color: "#FFB8DE",
            }}
          >
            {pctLegsWinDisplay}
          </div>
        </div>
        <div style={{ flex: 1 }}>
          <div
            style={{
              fontSize: 9,
              color: T.text70,
              textTransform: "uppercase",
            }}
          >
            % set WIN
          </div>
          <div
            style={{
              fontSize: 16,
              fontWeight: 800,
              color: "#FFB8DE",
            }}
          >
            {pctSetsWinDisplay}
          </div>
        </div>
      </div>
    </div>

    {/* RECORDS */}
    <div>
      <div
        style={{
          fontSize: 11,
          textTransform: "uppercase",
          color: "#7CFF9A",
          fontWeight: 800,
          marginBottom: 8,
        }}
      >
        Records
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <div style={{ flex: 1 }}>
          <div
            style={{
              fontSize: 9,
              color: T.text70,
              textTransform: "uppercase",
            }}
          >
            Top score DUO
          </div>
          <div
            style={{
              fontSize: 16,
              fontWeight: 800,
              color: "#7CFF9A",
            }}
          >
            {bestDuoScoreDisplay}
          </div>
        </div>
        <div style={{ flex: 1 }}>
          <div
            style={{
              fontSize: 9,
              color: T.text70,
              textTransform: "uppercase",
            }}
          >
            Top score TEAM
          </div>
          <div
            style={{
              fontSize: 16,
              fontWeight: 800,
              color: "#7CFF9A",
            }}
          >
            {bestTeamScoreDisplay}
          </div>
        </div>
        <div style={{ flex: 1 }}>
          <div
            style={{
              fontSize: 9,
              color: T.text70,
              textTransform: "uppercase",
            }}
          >
            Pire défaite DUO
          </div>
          <div
            style={{
              fontSize: 13,
              fontWeight: 700,
              color: "#7CFF9A",
            }}
          >
            {worstDuoScoreDisplay}
          </div>
        </div>
      </div>
    </div>

    {/* FAVORIS — ADVERSAIRE FAVORI / MAX WIN VS / COÉQUIPIER FAVORI */}
<div>
  <div
    style={{
      fontSize: 11,
      textTransform: "uppercase",
      color: "#4DB2FF",
      fontWeight: 800,
      marginBottom: 8,
    }}
  >
    Favoris
  </div>

  <div
    style={{
      display: "flex",
      justifyContent: "space-between",
      gap: 8,
    }}
  >
    {/* Adversaire favori = celui contre qui on joue le plus */}
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
      }}
    >
      <div
        style={{
          fontSize: 9,
          color: T.text70,
          textTransform: "uppercase",
          marginBottom: 6,
        }}
      >
        Adversaire favori
      </div>

      {/* Avatar médaillon */}
      <div style={{ marginBottom: 4 }}>
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            border: "2px solid rgba(77,178,255,.9)",
            boxShadow: "0 0 12px rgba(77,178,255,.6)",
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background:
              "radial-gradient(circle at 30% 10%, rgba(255,255,255,.4), #080910 60%)",
          }}
        >
          <ProfileAvatar
            profile={{
              id: favOpponentProfileId || favOpponentId || undefined,
              name: favOpponentName || undefined,
              avatarDataUrl: favOpponentAvatarUrl || undefined,
            }}
            size={44}
            showStars={false}
            noFrame
          />
        </div>
      </div>

      {/* Nom réduit mais entier, centré sur 2 lignes max */}
      <div
        style={{
          fontSize: 10,
          fontWeight: 700,
          color: "#4DB2FF",
          marginBottom: 2,
          maxWidth: 80,
          lineHeight: 1.15,
          overflow: "hidden",
          textOverflow: "ellipsis",
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
        }}
      >
        {favOpponentName ?? "-"}
      </div>

      {/* Stat en mode "intitulé : case néon" */}
      <div style={{ marginTop: 4 }}>
        <div
          style={{
            fontSize: 9,
            color: T.text70,
            textTransform: "uppercase",
            marginBottom: 2,
          }}
        >
          Matchs
        </div>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "2px 10px",
            borderRadius: 999,
            border: "1px solid #4DB2FF",
            boxShadow: "0 0 10px rgba(77,178,255,.7)",
            background:
              "radial-gradient(circle at 0% 0%, rgba(77,178,255,.35), transparent 55%)",
            fontSize: 11,
            fontWeight: 800,
            color: "#E5F2FF",
            minWidth: 40,
          }}
        >
          {favOpponentStats ? favOpponentStats.vsMatches : "-"}
        </div>
        {favOpponentMatchesPct && (
          <div
            style={{
              fontSize: 9,
              color: T.text70,
              marginTop: 2,
            }}
          >
            {favOpponentMatchesPct}% de tes matchs
          </div>
        )}
      </div>
    </div>

    {/* Max Win VS = celui contre qui on a gagné le plus */}
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
      }}
    >
      <div
        style={{
          fontSize: 9,
          color: T.text70,
          textTransform: "uppercase",
          marginBottom: 6,
        }}
      >
        Max Win VS
      </div>

      <div style={{ marginBottom: 4 }}>
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            border: "2px solid rgba(124,255,154,.9)",
            boxShadow: "0 0 12px rgba(124,255,154,.6)",
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background:
              "radial-gradient(circle at 30% 10%, rgba(255,255,255,.4), #080910 60%)",
          }}
        >
          <ProfileAvatar
            profile={{
              id: maxWinVsProfileId || maxWinVsId || undefined,
              name: maxWinVsName || undefined,
              avatarDataUrl: maxWinVsAvatarUrl || undefined,
            }}
            size={44}
            showStars={false}
            noFrame
          />
        </div>
      </div>

      <div
        style={{
          fontSize: 10,
          fontWeight: 700,
          color: "#4DB2FF",
          marginBottom: 2,
          maxWidth: 80,
          lineHeight: 1.15,
          overflow: "hidden",
          textOverflow: "ellipsis",
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
        }}
      >
        {maxWinVsName ?? "-"}
      </div>

      <div style={{ marginTop: 4 }}>
        <div
          style={{
            fontSize: 9,
            color: T.text70,
            textTransform: "uppercase",
            marginBottom: 2,
          }}
        >
          Victoires
        </div>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "2px 10px",
            borderRadius: 999,
            border: "1px solid #7CFF9A",
            boxShadow: "0 0 10px rgba(124,255,154,.7)",
            background:
              "radial-gradient(circle at 0% 0%, rgba(124,255,154,.35), transparent 55%)",
            fontSize: 11,
            fontWeight: 800,
            color: "#E5FFEF",
            minWidth: 40,
          }}
        >
          {maxWinVsStats ? maxWinVsStats.vsWins : "-"}
        </div>
        {maxWinVsRatePct && (
          <div
            style={{
              fontSize: 9,
              color: T.text70,
              marginTop: 2,
            }}
          >
            {maxWinVsRatePct}% de win vs lui
          </div>
        )}
      </div>
    </div>

    {/* Coéquipier favori = celui avec qui on joue le plus en TEAM */}
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
      }}
    >
      <div
        style={{
          fontSize: 9,
          color: T.text70,
          textTransform: "uppercase",
          marginBottom: 6,
        }}
      >
        Coéquipier favori
      </div>

      <div style={{ marginBottom: 4 }}>
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            border: "2px solid rgba(246,194,86,.9)",
            boxShadow: "0 0 12px rgba(246,194,86,.6)",
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background:
              "radial-gradient(circle at 30% 10%, rgba(255,255,255,.4), #080910 60%)",
          }}
        >
          <ProfileAvatar
            profile={{
              id: favTeammateProfileId || favTeammateId || undefined,
              name: favTeammateName || undefined,
              avatarDataUrl: favTeammateAvatarUrl || undefined,
            }}
            size={44}
            showStars={false}
            noFrame
          />
        </div>
      </div>

      <div
        style={{
          fontSize: 10,
          fontWeight: 700,
          color: "#4DB2FF",
          marginBottom: 2,
          maxWidth: 80,
          lineHeight: 1.15,
          overflow: "hidden",
          textOverflow: "ellipsis",
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
        }}
      >
        {favTeammateName ?? "-"}
      </div>

      <div style={{ marginTop: 4 }}>
        <div
          style={{
            fontSize: 9,
            color: T.text70,
            textTransform: "uppercase",
            marginBottom: 2,
          }}
        >
          Matchs TEAM
        </div>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "2px 10px",
            borderRadius: 999,
            border: "1px solid #F6C256",
            boxShadow: "0 0 10px rgba(246,194,86,.7)",
            background:
              "radial-gradient(circle at 0% 0%, rgba(246,194,86,.35), transparent 55%)",
            fontSize: 11,
            fontWeight: 800,
            color: "#FFF3D9",
            minWidth: 40,
          }}
        >
          {favTeammateStats ? favTeammateStats.teamMatches : "-"}
        </div>
        {favTeammateMatchesPct && (
          <div
            style={{
              fontSize: 9,
              color: T.text70,
              marginTop: 2,
            }}
          >
            {favTeammateMatchesPct}% de tes matchs
          </div>
        )}
      </div>
    </div>
  </div>
</div>

    {/* DÉTAILS ADVERSAIRES / COÉQUIPIERS */}
    {detailRelationRows.length > 0 && (
      <div
        style={{
          marginTop: 10,
          textAlign: "left",
        }}
      >
        <div
          style={{
            fontSize: 10,
            textTransform: "uppercase",
            color: T.text70,
            marginBottom: 6,
            letterSpacing: 0.6,
            fontWeight: 700,
          }}
        >
          Détails adversaires / coéquipiers
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, minmax(28px, 0.72fr)) minmax(54px, 0.9fr) repeat(4, minmax(28px, 0.72fr))",
            columnGap: 4,
            rowGap: 5,
            fontSize: 9,
            overflowX: "auto",
            paddingBottom: 2,
            alignItems: "center",
          }}
        >
          <div
            style={{
              gridColumn: "1 / span 4",
              textAlign: "center",
              color: "#FF9B45",
              fontWeight: 900,
              textTransform: "uppercase",
              letterSpacing: 0.4,
              background: "rgba(255,155,69,.08)",
              borderRadius: 8,
              padding: "2px 0",
            }}
          >
            Adversaire
          </div>
          <div />
          <div
            style={{
              gridColumn: "6 / span 4",
              textAlign: "center",
              color: "#7CFF9A",
              fontWeight: 900,
              textTransform: "uppercase",
              letterSpacing: 0.4,
              background: "rgba(124,255,154,.08)",
              borderRadius: 8,
              padding: "2px 0",
            }}
          >
            Coéquipier
          </div>

          {["M", "S/L", "W/L", "Best"].map((h) => (
            <div key={`opp-h-${h}`} style={{ textAlign: "center", fontWeight: 800, color: "#FFB06A" }}>
              {h}
            </div>
          ))}
          <div style={{ textAlign: "center", fontWeight: 800, color: T.text70 }}>Avatar</div>
          {["M", "S/L", "W/L", "Best"].map((h) => (
            <div key={`team-h-${h}`} style={{ textAlign: "center", fontWeight: 800, color: "#9DFFB3" }}>
              {h}
            </div>
          ))}

          {detailRelationRows.map((row) => {
            const opp = row.opponent;
            const mate = row.teammate;
            const showNum = (n: number) => (n > 0 ? n : "-");
            const showSetLeg = (sets: number, legs: number) =>
              sets > 0 || legs > 0 ? `${sets}/${legs}` : "-";
            const showWinLoss = (wins: number, matches: number) =>
              matches > 0 ? `${wins}/${Math.max(0, matches - wins)}` : "-";
            return (
              <React.Fragment key={row.id}>
                <div style={{ textAlign: "center", color: opp.matches > 0 ? "#FFB06A" : T.text50 }}>{showNum(opp.matches)}</div>
                <div style={{ textAlign: "center", color: opp.setsWon > 0 || opp.legsWon > 0 ? "#FFB06A" : T.text50 }}>{showSetLeg(opp.setsWon, opp.legsWon)}</div>
                <div style={{ textAlign: "center", color: opp.matches > 0 ? "#FFB06A" : T.text50 }}>{showWinLoss(opp.wins, opp.matches)}</div>
                <div style={{ textAlign: "center", color: opp.bestScore ? "#FFB06A" : T.text50 }}>{opp.bestScore ?? "-"}</div>

                <div
                  title={row.name}
                  style={{
                    minWidth: 42,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "2px 0",
                  }}
                >
                  <div
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: "50%",
                      overflow: "hidden",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      border: "1px solid rgba(255,255,255,.22)",
                      boxShadow:
                        mate.matches > 0
                          ? "0 0 8px rgba(124,255,154,.45)"
                          : opp.matches > 0
                            ? "0 0 8px rgba(255,155,69,.38)"
                            : "none",
                    }}
                  >
                    <ProfileAvatar
                      profile={{
                        id: row.profileId || row.id,
                        name: row.name,
                        avatarDataUrl: row.avatarDataUrl || undefined,
                      }}
                      size={30}
                      showStars={false}
                      noFrame
                    />
                  </div>
                </div>

                <div style={{ textAlign: "center", color: mate.matches > 0 ? "#7CFF9A" : T.text50 }}>{showNum(mate.matches)}</div>
                <div style={{ textAlign: "center", color: mate.setsWon > 0 || mate.legsWon > 0 ? "#7CFF9A" : T.text50 }}>{showSetLeg(mate.setsWon, mate.legsWon)}</div>
                <div style={{ textAlign: "center", color: mate.matches > 0 ? "#7CFF9A" : T.text50 }}>{showWinLoss(mate.wins, mate.matches)}</div>
                <div style={{ textAlign: "center", color: mate.bestScore ? "#7CFF9A" : T.text50 }}>{mate.bestScore ?? "-"}</div>
              </React.Fragment>
            );
          })}
        </div>
      </div>
    )}
  </div>
</div>

          <div id="x01multi-charts" />
          {/* Sparkline + choix de métrique */}
          <div style={{ ...card }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 10,
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  textTransform: "uppercase",
                  letterSpacing: 0.6,
                  color: T.text70,
                  fontWeight: 700,
                }}
              >
                Évolution des matchs
              </div>
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                {metricKeys.map((m) => (
                  <button
                    key={m}
                    type="button"
                    style={{
                      ...metricPill,
                      borderColor:
                        metric === m ? T.gold : "rgba(255,255,255,.18)",
                      boxShadow:
                        metric === m
                          ? "0 0 10px rgba(246,194,86,.7)"
                          : "none",
                      color: metric === m ? T.gold : T.text70,
                    }}
                    onClick={() => {
                      setMetric(m);
                      setMetricLocked(true);
                    }}
                  >
                    {m === "darts" && "Darts"}
                    {m === "avg3D" && "AVG3D"}
                    {m === "pctS" && "%S"}
                    {m === "pctD" && "%D"}
                    {m === "pctT" && "%T"}
                    {m === "BV" && "Best Visit"}
                    {m === "CO" && "Checkout"}
                  </button>
                ))}
              </div>
            </div>

            {sparkSeries.length > 1 ? (
              <div style={{ marginTop: 4 }}>
                <SparklinePro
                  points={sparkSeries.map((p: any) => ({
                    x: p.x,
                    y: p.y,
                  }))}
                />
              </div>
            ) : (
              <div
                style={{
                  fontSize: 12,
                  color: T.text70,
                  marginTop: 4,
                }}
              >
                Il faut au moins 2 lignes de match pour afficher une courbe.
              </div>
            )}
          </div>

          {/* Radar + hits par segment */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            {/* Radar + résumé segments */}
            <div style={{ ...card }}>
              <div
                style={{
                  fontSize: 12,
                  textTransform: "uppercase",
                  letterSpacing: 0.6,
                  color: T.text70,
                  fontWeight: 700,
                  marginBottom: 8,
                }}
              >
                Radar de précision (matchs X01)
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "row",
                  gap: 10,
                  alignItems: "center",
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <TrainingRadar darts={x01DartsAnalysis} />
                </div>
                <div
                  style={{
                    flexBasis: 130,
                    fontSize: 12,
                    color: T.text70,
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  <div style={{ fontWeight: 700, color: T.gold }}>
                    Segments clés
                  </div>
                  <div>
                    Hit préféré :{" "}
                    <span style={{ color: "#7CFF9A" }}>
                      {favoriteHitDisplay ?? "-"}
                    </span>
                  </div>
                  <div>
                    Simple favori :{" "}
                    <span style={{ color: "#47B5FF" }}>
                      {favoriteSimpleDisplay ?? "-"}
                    </span>
                  </div>
                  <div>
                    Double favori :{" "}
                    <span style={{ color: "#FFB8DE" }}>
                      {favoriteDoubleDisplay ?? "-"}
                    </span>
                  </div>
                  <div>
                    Triple favori :{" "}
                    <span style={{ color: "#FF9F43" }}>
                      {favoriteTripleDisplay ?? "-"}
                    </span>
                  </div>
                  <div>
                    Moins joué :{" "}
                    <span style={{ color: "#AAAAAA" }}>
                      {leastHitDisplay ?? "-"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Hits par segment (stack S/D/T) */}
            <div style={{ ...card }}>
              <div
                style={{
                  fontSize: 12,
                  textTransform: "uppercase",
                  letterSpacing: 0.6,
                  color: T.text70,
                  fontWeight: 700,
                  marginBottom: 8,
                }}
              >
                Hits par segment (S / D / T / MISS)
              </div>

              <BridgeImpactGraph profileId={effectiveProfileId} offlineProfileId={offlineProfileId} filter={{range,score:scoreFilter,out:outFilter,variant:variantFilter}} nativeGraph={<>
              {maxStackHits > 0 || chartMissCount > 0 ? (
                <>
                  {(() => {
                    const baseStack =
                      Math.max(maxStackHits, chartMissCount || 0) || 1;

                    const renderBar = (seg: number | "MISS") => {
                      const label =
                        seg === "MISS"
                          ? "MISS"
                          : seg === 25
                          ? "25"
                          : String(seg);

                      if (seg === "MISS") {
                        const h = (chartMissCount / baseStack) * 100;

                        return (
                          <div
                            key={label}
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                              minWidth: 22,
                            }}
                          >
                            <div
                              style={{
                                width: 16,
                                height: `${h}%`,
                                borderRadius: 6,
                                background:
                                  "linear-gradient(180deg,#555,#999)",
                                boxShadow:
                                  h > 0
                                    ? "0 0 8px rgba(255,255,255,.4)"
                                    : "none",
                              }}
                            />
                            <div
                              style={{
                                fontSize: 8,
                                marginTop: 2,
                                color: T.text70,
                              }}
                            >
                              {label}
                            </div>
                          </div>
                        );
                      }

                      const key = String(seg);
                      const data = segSDTMap[key] || { S: 0, D: 0, T: 0 };
                      const total = data.S + data.D + data.T;

                      const hS = (data.S / baseStack) * 100;
                      const hD = (data.D / baseStack) * 100;
                      const hT = (data.T / baseStack) * 100;

                      return (
                        <div
                          key={label}
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            minWidth: 22,
                          }}
                        >
                          <div
                            style={{
                              width: 16,
                              height: 70,
                              display: "flex",
                              flexDirection: "column-reverse",
                              borderRadius: 6,
                              overflow: "hidden",
                              boxShadow:
                                total > 0
                                  ? "0 0 8px rgba(255,255,255,.4)"
                                  : "none",
                              background: "rgba(255,255,255,.02)",
                            }}
                          >
                            {hS > 0 && (
                              <div
                                style={{
                                  height: `${hS}%`,
                                  background:
                                    "linear-gradient(180deg,#47B5FF,#1F5F9F)",
                                }}
                              />
                            )}
                            {hD > 0 && (
                              <div
                                style={{
                                  height: `${hD}%`,
                                  background:
                                    "linear-gradient(180deg,#FF6FB5,#8F2B64)",
                                }}
                              />
                            )}
                            {hT > 0 && (
                              <div
                                style={{
                                  height: `${hT}%`,
                                  background:
                                    "linear-gradient(180deg,#FF9F43,#C25B0F)",
                                }}
                              />
                            )}
                          </div>
                          <div
                            style={{
                              fontSize: 8,
                              marginTop: 2,
                              color: T.text70,
                            }}
                          >
                            {label}
                          </div>
                        </div>
                      );
                    };

                    const row1 = HITS_SEGMENTS.slice(0, 11);
                    const row2 = HITS_SEGMENTS.slice(11);

                    return (
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 10,
                          marginBottom: 8,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "flex-end",
                            justifyContent: "space-between",
                            gap: 4,
                            height: 90,
                          }}
                        >
                          {row1.map(renderBar)}
                        </div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "flex-end",
                            justifyContent: "space-between",
                            gap: 4,
                            height: 90,
                          }}
                        >
                          {row2.map(renderBar)}
                        </div>
                      </div>
                    );
                  })()}
                </>
              ) : (
                <div
                  style={{
                    fontSize: 12,
                    color: T.text70,
                  }}
                >
                  Pas assez de données pour afficher les hits par segment.
                </div>
              )}

              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  gap: 10,
                  marginTop: 4,
                  fontSize: 10,
                  color: T.text70,
                }}
              >
                <div>
                  <span
                    style={{
                      display: "inline-block",
                      width: 8,
                      height: 8,
                      borderRadius: 3,
                      marginRight: 4,
                      background:
                        "linear-gradient(180deg,#47B5FF,#1F5F9F)",
                    }}
                  />
                  S
                </div>
                <div>
                  <span
                    style={{
                      display: "inline-block",
                      width: 8,
                      height: 8,
                      borderRadius: 3,
                      marginRight: 4,
                      background:
                        "linear-gradient(180deg,#FF6FB5,#8F2B64)",
                    }}
                  />
                  D
                </div>
                <div>
                  <span
                    style={{
                      display: "inline-block",
                      width: 8,
                      height: 8,
                      borderRadius: 3,
                      marginRight: 4,
                      background:
                        "linear-gradient(180deg,#FF9F43,#C25B0F)",
                    }}
                  />
                  T
                </div>
                <div>
                  <span
                    style={{
                      display: "inline-block",
                      width: 8,
                      height: 8,
                      borderRadius: 3,
                      marginRight: 4,
                      background:
                        "linear-gradient(180deg,#555,#999)",
                    }}
                  />
                  Miss
                </div>
              </div>
              </>}/>
            </div>
          </div>

          <div id="x01multi-history" />
          {/* Liste des lignes / matchs */}
          <div style={{ ...card }}>
            <div
              style={{
                fontSize: 12,
                textTransform: "uppercase",
                letterSpacing: 0.6,
                color: T.text70,
                fontWeight: 700,
                marginBottom: 6,
              }}
            >
              Historique des matchs X01
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 4,
              }}
            >
              {pagedSessions.map((s: any) => {
  const hits = s.hitsS + s.hitsD + s.hitsT + (s.bull ?? 0) + (s.dBull ?? 0);
  const throws = hits + s.miss;
  const pctHitsSession =
    throws > 0 ? (hits / throws) * 100 : null;

  // ---- méta match (DUO / MULTI / TEAM + format) ----
  const group = matchGroups.get(s.matchId) || [s];
  const numPlayers = group.length;
  const isTeamMatch = s.isTeam === true;
  const isDuoMatch = !isTeamMatch && numPlayers === 2;
  const isMultiMatch = !isTeamMatch && numPlayers >= 3;

  let modeLabel = "SOLO";
  if (isTeamMatch) modeLabel = "TEAM";
  else if (isDuoMatch) modeLabel = "DUO";
  else if (isMultiMatch) modeLabel = "MULTI";

  // format TEAM : 2v2, 3v3, 2v2v2, 2v2v2v2...
  let teamFormatLabel: string | null = null;
  if (isTeamMatch) {
    const teamCount: Record<string, number> = {};
    for (const line of group) {
      const tid = (line as any).teamId || "team";
      teamCount[tid] = (teamCount[tid] || 0) + 1;
    }
    const sizes = Object.values(teamCount).sort((a, b) => b - a);
    if (sizes.length) {
      teamFormatLabel = sizes.join("v"); // ex: 2v2, 3v3, 2v2v2...
    }
  }

  // rang / classement
  const rank: number | null =
    typeof s.rank === "number" && s.rank > 0 ? s.rank : null;
  let rankLabel: string | null = null;
  if (rank != null) {
    rankLabel = rank === 1 ? "1er" : `${rank}e`;
  }
  const placeText =
    rankLabel && numPlayers > 1 ? `${rankLabel} / ${numPlayers}` : null;

  // WIN / LOSE
  const isWin = !!s.isWin;
  const winLabel = isWin ? "WIN" : "LOSE";
  const winColor = isWin ? "#7CFF9A" : "#FF6B6B";

  // Legs / sets
  const legsPlayed = s.legsPlayed ?? 0;
  const legsWon = s.legsWon ?? 0;
  const setsPlayed = s.setsPlayed ?? 0;
  const setsWon = s.setsWon ?? 0;

  return (
    <button
      key={s.id}
      type="button"
      onClick={() => setSelected(s)}
      style={{
        textAlign: "left",
        borderRadius: 14,
        border: "1px solid rgba(255,255,255,.08)",
        padding: "8px 10px",
        background: "linear-gradient(180deg,#15171B,#0F1013)",
        color: T.text,
        cursor: "pointer",
      }}
    >
      {/* ligne date + moyenne */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 2,
        }}
      >
        <div
          style={{
            fontSize: 11,
            color: T.text70,
          }}
        >
          {formatShortDate(s.date)} — {s.playerName}
        </div>
        <div
          style={{
            fontSize: 11,
            color: T.gold,
            fontWeight: 700,
          }}
        >
          {s.avg3D.toFixed(1)} AVG3D
        </div>
      </div>

      {/* ligne mode / format / rang / WIN */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 4,
        }}
      >
        <div
          style={{
            display: "flex",
            gap: 6,
            flexWrap: "wrap",
            fontSize: 10,
          }}
        >
          {/* badge mode */}
          <span
            style={{
              padding: "2px 8px",
              borderRadius: 999,
              border: "1px solid rgba(255,255,255,.22)",
              background: "rgba(0,0,0,.6)",
              textTransform: "uppercase",
              letterSpacing: 0.6,
              color: "#E5F2FF",
              fontWeight: 700,
            }}
          >
            {modeLabel}
            {isTeamMatch && teamFormatLabel
              ? ` ${teamFormatLabel}`
              : ""}
          </span>

          {/* badge classement */}
          {placeText && (
            <span
              style={{
                padding: "2px 8px",
                borderRadius: 999,
                border: "1px solid rgba(255,255,255,.18)",
                background: "rgba(0,0,0,.55)",
                color: "#FFCFA0",
                fontWeight: 700,
              }}
            >
              {placeText}
            </span>
          )}
        </div>

        <div
          style={{
            fontSize: 11,
            fontWeight: 800,
            color: winColor,
            textTransform: "uppercase",
          }}
        >
          {winLabel}
        </div>
      </div>

      {/* ligne Darts / Hits / BV / CO */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 11,
          color: T.text70,
        }}
      >
        <div>
          Darts:{" "}
          <span style={{ color: "#E5FFEF" }}>{s.darts}</span>
        </div>
        <div>
          Hits:{" "}
          <span style={{ color: "#7CFF9A" }}>{hits}</span>
          {pctHitsSession !== null && (
            <span> ({pctHitsSession.toFixed(1)}%)</span>
          )}
        </div>
        <div>
          BV:{" "}
          <span style={{ color: "#FFB8DE" }}>{s.bestVisit}</span>
        </div>
        <div>
          CO:{" "}
          <span style={{ color: "#FF9F43" }}>
            {s.bestCheckout ?? "-"}
          </span>
        </div>
      </div>

      {/* ligne Legs / Sets */}
      {(legsPlayed > 0 || setsPlayed > 0) && (
        <div
          style={{
            marginTop: 2,
            display: "flex",
            justifyContent: "space-between",
            fontSize: 10,
            color: T.text70,
          }}
        >
          <div>
            Legs:{" "}
            <span style={{ color: "#E5FFEF" }}>
              {legsWon} / {legsPlayed}
            </span>
          </div>
          {setsPlayed > 0 && (
            <div>
              Sets:{" "}
              <span style={{ color: "#E5FFEF" }}>
                {setsWon} / {setsPlayed}
              </span>
            </div>
          )}
        </div>
      )}
    </button>
                );
              })}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div
                style={{
                  marginTop: 8,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: 11,
                  color: T.text70,
                }}
              >
                <button
                  type="button"
                  onClick={() => setPage((p: any) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  style={{
                    padding: "4px 8px",
                    borderRadius: 999,
                    border: "1px solid rgba(255,255,255,.2)",
                    background: "rgba(0,0,0,.4)",
                    color: page <= 1 ? "#666" : T.text,
                    cursor: page <= 1 ? "default" : "pointer",
                  }}
                >
                  ◀
                </button>
                <div>
                  Page <span style={{ color: T.gold }}>{page}</span> /{" "}
                  <span>{totalPages}</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setPage((p: any) => Math.min(totalPages, p + 1))
                  }
                  disabled={page >= totalPages}
                  style={{
                    padding: "4px 8px",
                    borderRadius: 999,
                    border: "1px solid rgba(255,255,255,.2)",
                    background: "rgba(0,0,0,.4)",
                    color: page >= totalPages ? "#666" : T.text,
                    cursor: page >= totalPages ? "default" : "pointer",
                  }}
                >
                  ▶
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* Modal détail ligne (joueur sur match) */}
      {selected && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,.75)",
            zIndex: 999,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            padding: 16,
          }}
          onClick={() => setSelected(null)}
        >
          <div
            style={{
              maxWidth: 420,
              width: "100%",
              borderRadius: 22,
              background: "linear-gradient(180deg,#18181C,#0D0E11)",
              border: "1px solid rgba(255,255,255,.18)",
              boxShadow: "0 18px 40px rgba(0,0,0,.7)",
              padding: 16,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 8,
              }}
            >
              <div
                style={{
                  fontSize: 13,
                  textTransform: "uppercase",
                  letterSpacing: 0.6,
                  color: T.text70,
                  fontWeight: 700,
                }}
              >
                {selected.playerName} — {formatShortDate(selected.date)}
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                style={{
                  borderRadius: 999,
                  border: "1px solid rgba(255,255,255,.3)",
                  background: "rgba(0,0,0,.4)",
                  color: T.text,
                  fontSize: 12,
                  padding: "2px 8px",
                  cursor: "pointer",
                }}
              >
                Fermer
              </button>
            </div>

            <div
              style={{
                fontSize: 12,
                color: T.text70,
                marginBottom: 8,
              }}
            >
              AVG3D :{" "}
              <span style={{ color: T.gold, fontWeight: 700 }}>
                {selected.avg3D.toFixed(1)}
              </span>{" "}
              — Moyenne 1D :{" "}
              <span style={{ color: "#7CFF9A", fontWeight: 700 }}>
                {selected.avg1D.toFixed(2)}
              </span>
            </div>

            <div>
              <div style={statRowBox}>
                <span>Darts</span>
                <span>{selected.darts}</span>
              </div>
              <div style={statRowBox}>
                <span>Hits S</span>
                <span>{selected.hitsS}</span>
              </div>
              <div style={statRowBox}>
                <span>Hits D</span>
                <span>{selected.hitsD}</span>
              </div>
              <div style={statRowBox}>
                <span>Hits T</span>
                <span>{selected.hitsT}</span>
              </div>
              <div style={statRowBox}>
                <span>Miss</span>
                <span>{selected.miss}</span>
              </div>
              <div style={statRowBox}>
                <span>Bull / DBull</span>
                <span>
                  {selected.bull} / {selected.dBull}
                </span>
              </div>
              <div style={statRowBox}>
                <span>Bust</span>
                <span>{selected.bust}</span>
              </div>
              <div style={statRowBox}>
                <span>Best Visit</span>
                <span>{selected.bestVisit}</span>
              </div>
              <div style={statRowBox}>
                <span>Best Checkout</span>
                <span>{selected.bestCheckout ?? "-"}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
