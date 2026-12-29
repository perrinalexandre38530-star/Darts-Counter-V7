import { isNonPlayedCompetitionHistory } from "../tournaments/competitionHistoryPolicy";
// src/lib/stats/rebuildStatsFromHistory.ts
// ============================================
// Rebuild STATS depuis l'Historique (source de vérité)
// - Persistance principale en IndexedDB (KV), plus robuste que localStorage
// - Fallback legacy localStorage conservé pour migration douce
// - Prépare un vrai stats_index centralisé pour éviter les stats vides
// ============================================

import { isQuickPartyRecord } from "../quickParty";
import { delKV, getKV, setKV, getStorageUser } from "../storage";
import { normalizeMatchForStats } from "../matchCompactCodec";
import { computeBabyFootRichStats } from "../babyfootRichStats";
import { beginFreezeOperation, endFreezeOperation } from "../freezeWatch";
import { getAccountLocalStorageItem, setAccountLocalStorageItem, removeAccountLocalStorageItem } from "../accountScope";
import { recordStatsDiagnosticEvent } from "../statsDiagnosticsTrace";
import { resolveCanonicalProfileIdFromAlias } from "../../data/identityAliases";
import { getHistoryV4AuthorityStamp, type HistoryV4AuthorityStamp } from "../historyV4";

// ----------------------------
// Types génériques (safe)
// ----------------------------
export type GameKey =
  | "x01"
  | "cricket"
  | "killer"
  | "golf"
  | "shanghai"
  | "super_bull"
  | "territories"
  | "darts_firefighter"
  | "pendu"
  | "menteur"
  | "crados"
  | "fifty_one_by_five"
  | "looper"
  | "call_three"
  | "steeplechase"
  | "battle_royale"
  | "warfare"
  | "five_lives"
  | "scram"
  | "capital"
  | "batard"
  | "babyfoot"
  | "bowling_tenpin"
  | "axe_throwing_local"
  | "unknown";

export type HistoryRec = {
  id: string;
  status?: "in_progress" | "finished" | "saved" | string;
  createdAt?: number | string;
  updatedAt?: number | string;
  game?: string;
  mode?: string;
  payload?: any;
  payloadCompressed?: string;
};

export type PlayerAgg = {
  playerId: string;
  name?: string;
  matches: number;
  wins: number;
  losses: number;
  dartsThrown?: number;
  pointsScored?: number;
  avg3?: number;
  bestVisit?: number;
  bestCheckout?: number;
  buckets?: Record<string, number>;
  lastMatchAt?: number;
};

export type ModeAgg = {
  mode: GameKey;
  matches: number;
  finished: number;
  inProgress: number;
  saved: number;
  lastMatchAt?: number;
};

export type StatsIndexMeta = {
  source: "history-rebuild" | "history-v4-rebuild" | "idb-cache" | "localStorage-legacy";
  rowsScanned: number;
  includeNonFinished: boolean;
  historyUpdatedAt?: number;
  historySchemaVersion?: 4;
  historyCount?: number;
  historyFinishedCount?: number;
  historyRevisionSum?: number;
  historyFingerprint?: string;
};

export type StatsIndex = {
  version: number;
  rebuiltAt: number;
  totals: {
    matches: number;
    finished: number;
    inProgress: number;
    saved: number;
  };
  byMode: Record<GameKey, ModeAgg>;
  byPlayer: Record<string, PlayerAgg>;
  matchIdsByMode: Record<GameKey, string[]>;
  meta?: StatsIndexMeta;
};

const STATS_KEY = "dc_stats_index_v2";
const STATS_LEGACY_KEY = "dc-stats-index-v1";
const STATS_VERSION = 4;
const STATS_REFRESH_DEBOUNCE_MS = 900;
const STATS_DIRTY_KEY = "dc_stats_index_dirty_v1";
const STATS_QUICK_MIRROR_KEY = "dc_stats_quick_v1";
let __statsRefreshTimer: ReturnType<typeof setTimeout> | null = null;
let __statsRefreshPromise: Promise<StatsIndex> | null = null;

function isConstrainedStatsIndexDevice(): boolean {
  try {
    const nav: any = (globalThis as any)?.navigator;
    return Boolean(
      /Android|iPhone|iPad|iPod|Mobile/i.test(nav?.userAgent || "") ||
      (Number(nav?.deviceMemory || 8) > 0 && Number(nav?.deviceMemory || 8) <= 4) ||
      (Number(nav?.hardwareConcurrency || 8) > 0 && Number(nav?.hardwareConcurrency || 8) <= 4)
    );
  } catch {
    return false;
  }
}

function isStatsIndexRuntimeActive(): boolean {
  try {
    const w: any = (globalThis as any)?.window;
    const tab = String(w?.__mscActiveTab || w?.__appStore?.tab || "").trim().toLowerCase();
    if (!tab) return false;
    return (
      tab === "stats" ||
      tab === "statshub" ||
      tab === "statsdetail" ||
      tab.startsWith("stats_") ||
      tab.endsWith("_stats") ||
      tab.includes("_stats_")
    );
  } catch {
    return false;
  }
}

async function yieldStatsIndexWork(): Promise<void> {
  await new Promise<void>((resolve) => {
    const raf = (globalThis as any)?.requestAnimationFrame;
    if (isConstrainedStatsIndexDevice() && typeof raf === "function") {
      raf(() => setTimeout(resolve, 0));
    } else {
      setTimeout(resolve, 0);
    }
  });
}


export type StatsQuickMirror = {
  version: 3;
  updatedAt: number;
  historyFingerprint: string;
  historyCount: number;
  byPlayer: Record<string, {
    matches: number;
    wins: number;
    losses: number;
    dartsThrown: number;
    pointsScored: number;
    avg3: number;
    bestVisit: number;
    bestCheckout: number;
    buckets: Record<string, number>;
    lastMatchAt?: number;
  }>;
};

export function loadStatsQuickMirrorSync(): StatsQuickMirror | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = getAccountLocalStorageItem(STATS_QUICK_MIRROR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 3 || typeof parsed.byPlayer !== "object") return null;
    if (!String(parsed.historyFingerprint || "").trim()) return null;
    return parsed as StatsQuickMirror;
  } catch {
    return null;
  }
}

function saveStatsQuickMirror(idx: StatsIndex): void {
  try {
    if (typeof localStorage === "undefined") return;
    const byPlayer: StatsQuickMirror["byPlayer"] = {};
    for (const [pid, entry] of Object.entries(idx?.byPlayer || {})) {
      const e: any = entry || {};
      byPlayer[String(pid)] = {
        matches: Number(e.matches || 0) || 0,
        wins: Number(e.wins || 0) || 0,
        losses: Number(e.losses || 0) || 0,
        dartsThrown: Number(e.dartsThrown || 0) || 0,
        pointsScored: Number(e.pointsScored || 0) || 0,
        avg3: Number(e.avg3 || 0) || 0,
        bestVisit: Number(e.bestVisit || 0) || 0,
        bestCheckout: Number(e.bestCheckout || 0) || 0,
        buckets: e.buckets && typeof e.buckets === "object" ? e.buckets : {},
        lastMatchAt: Number(e.lastMatchAt || 0) || undefined,
      };
    }
    const mirror: StatsQuickMirror = {
      version: 3,
      updatedAt: Date.now(),
      historyFingerprint: String(idx?.meta?.historyFingerprint || ""),
      historyCount: Number(idx?.meta?.historyCount || 0) || 0,
      byPlayer,
    };
    if (!mirror.historyFingerprint) return;
    setAccountLocalStorageItem(STATS_QUICK_MIRROR_KEY, JSON.stringify(mirror));
  } catch {
    // Cache UX uniquement : ne doit jamais bloquer les stats.
  }
}

export function markStatsIndexDirty(reason = "unknown"): void {
  recordStatsDiagnosticEvent("stats.index.dirty", { reason });
  try {
    if (typeof localStorage !== "undefined") {
      setAccountLocalStorageItem(STATS_DIRTY_KEY, JSON.stringify({ dirty: true, reason, at: Date.now() }));
      // Any History mutation immediately invalidates synchronous visual/quick projections.
      // They may be rebuilt later, but must never survive as an alternative truth.
      removeAccountLocalStorageItem(STATS_QUICK_MIRROR_KEY);
      try {
        const staleKeys: string[] = [];
        for (let i = 0; i < localStorage.length; i += 1) {
          const key = String(localStorage.key(i) || "");
          if (key.startsWith("dc_stats_render_profile_v4:")) staleKeys.push(key);
        }
        for (const key of staleKeys) localStorage.removeItem(key);
        localStorage.removeItem("dc_stats_render_cache_v4");
        localStorage.removeItem("dc_stats_render_cache_v4_legacy");
      } catch {}
    }
  } catch {}
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("dc-stats-index-dirty", { detail: { reason, at: Date.now() } }));
    }
  } catch {}
}

export function clearStatsIndexDirty(): void {
  try {
    if (typeof localStorage !== "undefined") removeAccountLocalStorageItem(STATS_DIRTY_KEY);
  } catch {}
}

export function isStatsIndexDirty(): boolean {
  try {
    if (typeof localStorage === "undefined") return false;
    return !!getAccountLocalStorageItem(STATS_DIRTY_KEY);
  } catch {
    return false;
  }
}

function dispatchStatsIndexUpdated(detail?: any) {
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("dc-stats-index-updated", { detail: detail ?? null }));
    }
  } catch {}
}


function statsIndexHasData(idx: any): boolean {
  try {
    if (!idx || typeof idx !== "object") return false;
    const totalsMatches = Number(idx?.totals?.matches || 0) || 0;
    if (totalsMatches > 0) return true;
    const byPlayer = idx?.byPlayer && typeof idx.byPlayer === "object" ? idx.byPlayer : {};
    return Object.values(byPlayer).some((p: any) => Number((p as any)?.matches || 0) > 0 || Number((p as any)?.dartsThrown || 0) > 0 || Number((p as any)?.pointsScored || 0) > 0);
  } catch {
    return false;
  }
}

function isRestoredStatsIndex(idx: any): boolean {
  try {
    if (!statsIndexHasData(idx)) return false;
    const source = String(idx?.meta?.source || "").toLowerCase();
    return !!idx?.meta?.restoredFromStatsIndex || source.includes("restore") || source.includes("latest-json") || source.includes("nas");
  } catch {
    return false;
  }
}

function rowsAreStatsOnlyRestored(rows: any[]): boolean {
  try {
    if (!Array.isArray(rows) || rows.length === 0) return false;
    return rows.every((r: any) => !!r?.restoredFromStatsIndex || !!r?.statsOnly || !!r?.summary?.restoredFromStatsIndex || !!r?.summary?.statsOnly);
  } catch {
    return false;
  }
}

function createEmptyStatsIndex(includeNonFinished = false): StatsIndex {
  return {
    version: STATS_VERSION,
    rebuiltAt: Date.now(),
    totals: { matches: 0, finished: 0, inProgress: 0, saved: 0 },
    byMode: {
      x01: { mode: "x01", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      cricket: { mode: "cricket", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      killer: { mode: "killer", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      golf: { mode: "golf", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      shanghai: { mode: "shanghai", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      super_bull: { mode: "super_bull", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      territories: { mode: "territories", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      darts_firefighter: { mode: "darts_firefighter", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      pendu: { mode: "pendu", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      menteur: { mode: "menteur", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      crados: { mode: "crados", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      fifty_one_by_five: { mode: "fifty_one_by_five", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      looper: { mode: "looper", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      call_three: { mode: "call_three", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      steeplechase: { mode: "steeplechase", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      battle_royale: { mode: "battle_royale", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      warfare: { mode: "warfare", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      five_lives: { mode: "five_lives", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      scram: { mode: "scram", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      capital: { mode: "capital", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      batard: { mode: "batard", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      axe_throwing_local: { mode: "axe_throwing_local", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      bowling_tenpin: { mode: "bowling_tenpin", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      babyfoot: { mode: "babyfoot", matches: 0, finished: 0, inProgress: 0, saved: 0 },
      unknown: { mode: "unknown", matches: 0, finished: 0, inProgress: 0, saved: 0 },
    },
    byPlayer: {},
    matchIdsByMode: {
      x01: [],
      cricket: [],
      killer: [],
      golf: [],
      shanghai: [],
      super_bull: [],
      territories: [],
      darts_firefighter: [],
      pendu: [],
      menteur: [],
      crados: [],
      fifty_one_by_five: [],
      looper: [],
      call_three: [],
      steeplechase: [],
      battle_royale: [],
      warfare: [],
      five_lives: [],
      scram: [],
      capital: [],
      batard: [],
      axe_throwing_local: [],
      bowling_tenpin: [],
      babyfoot: [],
      unknown: [],
    },
    meta: {
      source: "history-rebuild",
      rowsScanned: 0,
      includeNonFinished,
      historyUpdatedAt: undefined,
    },
  };
}

function isValidStatsIndex(v: any): v is StatsIndex {
  return !!v && typeof v === "object" && Number(v.version) === STATS_VERSION && !!v.byMode && !!v.byPlayer && !!v.totals;
}

function tryLoadLegacyStatsIndex(): StatsIndex | null {
  try {
    const raw = getAccountLocalStorageItem(STATS_LEGACY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const migrated: StatsIndex = {
      ...createEmptyStatsIndex(Boolean(parsed?.meta?.includeNonFinished)),
      ...parsed,
      version: STATS_VERSION,
      rebuiltAt: Number(parsed?.rebuiltAt || Date.now()) || Date.now(),
      meta: {
        source: "localStorage-legacy",
        rowsScanned: Number(parsed?.meta?.rowsScanned || parsed?.totals?.matches || 0) || 0,
        includeNonFinished: Boolean(parsed?.meta?.includeNonFinished),
        historyUpdatedAt: Number(parsed?.meta?.historyUpdatedAt || 0) || undefined,
      },
    };
    return migrated;
  } catch {
    return null;
  }
}

export async function loadStatsIndex(): Promise<StatsIndex | null> {
  try {
    const fromKv = await getKV<StatsIndex>(STATS_KEY);
    if (isValidStatsIndex(fromKv)) {
      recordStatsDiagnosticEvent("stats.index.load", {
        source: "idb-cache",
        matches: Number(fromKv?.totals?.matches || 0) || 0,
        finished: Number(fromKv?.totals?.finished || 0) || 0,
        x01: Number((fromKv as any)?.byMode?.x01?.matches || 0) || 0,
        rowsScanned: Number(fromKv?.meta?.rowsScanned || 0) || 0,
        rebuiltAt: Number(fromKv?.rebuiltAt || 0) || 0,
      });
      return {
        ...fromKv,
        meta: {
          source: "idb-cache",
          rowsScanned: Number(fromKv?.meta?.rowsScanned || 0) || 0,
          includeNonFinished: Boolean(fromKv?.meta?.includeNonFinished),
          historyUpdatedAt: Number(fromKv?.meta?.historyUpdatedAt || 0) || undefined,
          historySchemaVersion: Number(fromKv?.meta?.historySchemaVersion || 0) === 4 ? 4 : undefined,
          historyCount: Number(fromKv?.meta?.historyCount || 0) || 0,
          historyFinishedCount: Number(fromKv?.meta?.historyFinishedCount || 0) || 0,
          historyRevisionSum: Number(fromKv?.meta?.historyRevisionSum || 0) || 0,
          historyFingerprint: String(fromKv?.meta?.historyFingerprint || "") || undefined,
        },
      };
    }
  } catch {}

  const legacy = tryLoadLegacyStatsIndex();
  if (legacy) {
    await saveStatsIndex(legacy).catch(() => {});
    try {
      removeAccountLocalStorageItem(STATS_LEGACY_KEY);
    } catch {}
    return legacy;
  }

  return null;
}

export async function saveStatsIndex(idx: StatsIndex): Promise<void> {
  const payload: StatsIndex = {
    ...idx,
    version: STATS_VERSION,
    rebuiltAt: Number(idx?.rebuiltAt || Date.now()) || Date.now(),
    meta: {
      ...(idx?.meta && typeof idx.meta === "object" ? idx.meta : {}),
      source: String(idx?.meta?.source || "history-rebuild"),
      rowsScanned: Number(idx?.meta?.rowsScanned || idx?.totals?.matches || 0) || 0,
      includeNonFinished: Boolean(idx?.meta?.includeNonFinished),
      historyUpdatedAt: Number(idx?.meta?.historyUpdatedAt || 0) || undefined,
      historySchemaVersion: Number(idx?.meta?.historySchemaVersion || 0) === 4 ? 4 : undefined,
      historyCount: Number(idx?.meta?.historyCount || 0) || 0,
      historyFinishedCount: Number(idx?.meta?.historyFinishedCount || 0) || 0,
      historyRevisionSum: Number(idx?.meta?.historyRevisionSum || 0) || 0,
      historyFingerprint: String(idx?.meta?.historyFingerprint || "") || undefined,
    },
  };

  await setKV(STATS_KEY, payload);
  recordStatsDiagnosticEvent("stats.index.save", {
    matches: Number(payload?.totals?.matches || 0) || 0,
    finished: Number(payload?.totals?.finished || 0) || 0,
    x01: Number((payload as any)?.byMode?.x01?.matches || 0) || 0,
    players: Object.keys(payload?.byPlayer || {}).length,
    rowsScanned: Number(payload?.meta?.rowsScanned || 0) || 0,
    source: String(payload?.meta?.source || ""),
  });

  // Petit miroir synchrone pour le premier paint des KPI.
  saveStatsQuickMirror(payload);

  // migration douce : on nettoie l'ancien stockage localStorage
  try {
    removeAccountLocalStorageItem(STATS_LEGACY_KEY);
  } catch {}
}

export async function clearStatsIndex(): Promise<void> {
  await delKV(STATS_KEY).catch(() => {});
  try {
    removeAccountLocalStorageItem(STATS_LEGACY_KEY);
    removeAccountLocalStorageItem(STATS_QUICK_MIRROR_KEY);
  } catch {}
}

function computeHistoryUpdatedAt(rows: any[]): number | undefined {
  let out = 0;
  for (const rec of Array.isArray(rows) ? rows : []) {
    const ts = toTs(rec?.updatedAt) ?? toTs(rec?.createdAt) ?? 0;
    if (ts > out) out = ts;
  }
  return out || undefined;
}

function toTs(v: any): number | undefined {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const n = Date.parse(v);
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

function normalizeGameKey(rec: any, payload: any): GameKey {
  const parts = [
    rec?.sport, rec?.game, rec?.mode, rec?.kind, rec?.variant, rec?.variantId, rec?.summary?.mode, rec?.summary?.variantId,
    payload?.game, payload?.mode, payload?.kind, payload?.variant, payload?.variantId, payload?.config?.mode, payload?.config?.variantId, payload?.summary?.mode, payload?.summary?.variantId,
  ];
  const g = parts.filter((v) => v !== undefined && v !== null).map((v) => String(v).toLowerCase()).join(" ");

  if (g.includes("axe_throwing_local")) return "axe_throwing_local";
  if (g.includes("bowling_tenpin")) return "bowling_tenpin";
  if (g.includes("babyfoot") || g.includes("baby-foot") || g.includes("foosball")) return "babyfoot";
  if (payload?.teamAProfileIds || payload?.teamBProfileIds || payload?.summary?.teamA || payload?.summary?.teamB) return "babyfoot";

  if (g.includes("x01") || g.includes("301") || g.includes("501")) return "x01";

  // Variantes Cricket : elles doivent alimenter le même tableau de stats Cricket.
  if (g.includes("cricket") || g.includes("cut_throat") || g.includes("cut-throat") || g.includes("cut throat") || g.includes("enculette") || g.includes("vache")) return "cricket";

  if (g.includes("killer")) return "killer";
  if (g.includes("golf")) return "golf";
  if (g.includes("shanghai")) return "shanghai";
  if (g.includes("super_bull") || g.includes("super bull") || g.includes("superbull")) return "super_bull";
  if (g.includes("darts_firefighter") || g.includes("darts firefighter") || g.includes("firefighter")) return "darts_firefighter";
  if (g.includes("pendu") || g.includes("hangman")) return "pendu";
  if (g.includes("menteur") || g.includes("bluff")) return "menteur";
  if (g.includes("crados") || g.includes("crado")) return "crados";
  if (g.includes("fifty_one_by_five") || g.includes("51 by 5") || g.includes("51_by_5") || g.includes("51by5")) return "fifty_one_by_five";
  if (g.includes("looper") || g.includes("loopy") || g.includes("loops")) return "looper";
  if (g.includes("call_three") || g.includes("call three") || g.includes("callthree")) return "call_three";
  if (g.includes("steeplechase") || g.includes("steeple chase")) return "steeplechase";
  if (g.includes("territ")) return "territories";
  if (g.includes("battle") || g.includes("royale")) return "battle_royale";
  if (g.includes("warfare")) return "warfare";
  if (g.includes("five_lives") || g.includes("five lives") || g.includes("5 vies") || g.includes("cinq vies")) return "five_lives";
  if (g.includes("scram")) return "scram";
  if (g.includes("capital")) return "capital";
  if (g.includes("batard") || g.includes("bastard") || g.includes("bâtard")) return "batard";
  if (payload?.x01 || payload?.startScore || payload?.legs || payload?.sets) return "x01";
  return "unknown";
}


function normalizeStatsPlayerName(value: any): string {
  try {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
  } catch {
    return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
  }
}

function legacyPlayerIdFromName(value: any): string {
  const normalized = normalizeStatsPlayerName(value);
  return normalized ? `legacy-name:${normalized}` : "";
}

function isFinishedHistoryStatus(value: any): boolean {
  const status = String(value || "").trim().toLowerCase().replace(/\s+/g, "_");
  if (!status) return false;
  return status.includes("finish") || status.includes("complete") || [
    "done", "ended", "end", "match_end", "match-ended", "matchend", "terminee", "terminée"
  ].includes(status);
}

function mergePlayerAggregate(target: any, source: any, canonicalId: string): any {
  const out: any = { ...(target || {}), playerId: canonicalId };
  const addKeys = ["matches", "wins", "losses", "dartsThrown", "pointsScored", "__avg3WeightDarts", "__avg3WeightPoints", "__avg3DirectSum", "__avg3DirectCount"];
  for (const key of addKeys) out[key] = (Number(out[key] || 0) || 0) + (Number(source?.[key] || 0) || 0);
  out.bestVisit = Math.max(Number(out.bestVisit || 0) || 0, Number(source?.bestVisit || 0) || 0);
  out.bestCheckout = Math.max(Number(out.bestCheckout || 0) || 0, Number(source?.bestCheckout || 0) || 0);
  out.lastMatchAt = Math.max(Number(out.lastMatchAt || 0) || 0, Number(source?.lastMatchAt || 0) || 0) || undefined;
  if (!out.name && source?.name) out.name = source.name;
  const buckets: Record<string, number> = { ...(out.buckets || {}) };
  for (const [key, value] of Object.entries(source?.buckets || {})) buckets[key] = (Number(buckets[key] || 0) || 0) + (Number(value || 0) || 0);
  out.buckets = buckets;
  out.avg3 = Number(out.__avg3WeightDarts || 0) > 0
    ? (Number(out.__avg3WeightPoints || 0) / Number(out.__avg3WeightDarts || 1)) * 3
    : Number(out.__avg3DirectCount || 0) > 0
      ? Number(out.__avg3DirectSum || 0) / Number(out.__avg3DirectCount || 1)
      : Math.max(Number(target?.avg3 || 0) || 0, Number(source?.avg3 || 0) || 0);
  // Conserver les blocs spécifiques au mode sans écraser les valeurs déjà calculées.
  for (const [key, value] of Object.entries(source || {})) {
    if (key in out || key.startsWith("__")) continue;
    out[key] = value;
  }
  return out;
}

async function reconcileCanonicalPlayerAliases(idx: StatsIndex): Promise<void> {
  try {
    const accountUserId = getStorageUser();
    for (const [playerId, aggregate] of Object.entries({ ...idx.byPlayer })) {
      const canonicalId = resolveCanonicalProfileIdFromAlias(playerId, accountUserId);
      if (!canonicalId || canonicalId === playerId) continue;
      idx.byPlayer[canonicalId] = mergePlayerAggregate(idx.byPlayer[canonicalId], aggregate, canonicalId);
      delete idx.byPlayer[playerId];
    }
  } catch (error) {
    console.warn("[stats-index] rapprochement alias canonique ignoré", error);
  }
}

function bumpMode(idx: StatsIndex, mode: GameKey, status?: string, ts?: number) {
  const m = idx.byMode[mode] || {
    mode,
    matches: 0,
    finished: 0,
    inProgress: 0,
    saved: 0,
    lastMatchAt: undefined,
  };

  m.matches += 1;

  const st = (status || "").toLowerCase();
  if (isFinishedHistoryStatus(st)) m.finished += 1;
  else if (st.includes("progress") || st.includes("in_progress")) m.inProgress += 1;
  else if (st.includes("save")) m.saved += 1;
  else m.inProgress += 1;

  if (ts && (!m.lastMatchAt || ts > m.lastMatchAt)) m.lastMatchAt = ts;

  idx.byMode[mode] = m;
  idx.matchIdsByMode[mode] = idx.matchIdsByMode[mode] || [];
}

function bumpPlayer(idx: StatsIndex, playerId: string, patch: Partial<PlayerAgg>, ts?: number) {
  const p = idx.byPlayer[playerId] || {
    playerId,
    matches: 0,
    wins: 0,
    losses: 0,
    dartsThrown: 0,
    pointsScored: 0,
    avg3: 0,
    bestVisit: 0,
    bestCheckout: 0,
    buckets: {},
    lastMatchAt: undefined,
  };

  if (patch.name) p.name = patch.name;
  if (typeof patch.matches === "number") p.matches += patch.matches;
  if (typeof patch.wins === "number") p.wins += patch.wins;
  if (typeof patch.losses === "number") p.losses += patch.losses;
  if (typeof patch.dartsThrown === "number") p.dartsThrown = (p.dartsThrown || 0) + patch.dartsThrown;
  if (typeof patch.pointsScored === "number") p.pointsScored = (p.pointsScored || 0) + patch.pointsScored;
  if (typeof patch.bestVisit === "number") p.bestVisit = Math.max(Number(p.bestVisit || 0) || 0, patch.bestVisit);
  if (typeof patch.bestCheckout === "number") p.bestCheckout = Math.max(Number(p.bestCheckout || 0) || 0, patch.bestCheckout);
  if (patch.buckets && typeof patch.buckets === "object") {
    const cur = (p.buckets && typeof p.buckets === "object") ? p.buckets : {};
    const nxt: Record<string, number> = { ...cur };
    for (const [k, v] of Object.entries(patch.buckets || {})) {
      const n = Number(v || 0) || 0;
      if (!n) continue;
      nxt[k] = (Number(nxt[k] || 0) || 0) + n;
    }
    p.buckets = nxt;
  }
  // Moyenne robuste : les exports compacts de récupération peuvent conserver
  // `scored + avg3d` sans le nombre exact de fléchettes. On garde les vrais totaux
  // affichés intacts, mais on utilise un poids virtuel uniquement pour calculer AVG3.
  const patchDarts = Number(patch.dartsThrown || 0) || 0;
  const patchPoints = Number(patch.pointsScored || 0) || 0;
  const patchAvg3 = Number(patch.avg3 || 0) || 0;
  const internal = p as any;
  internal.__avg3WeightDarts = Number(internal.__avg3WeightDarts || 0) || 0;
  internal.__avg3WeightPoints = Number(internal.__avg3WeightPoints || 0) || 0;
  internal.__avg3DirectSum = Number(internal.__avg3DirectSum || 0) || 0;
  internal.__avg3DirectCount = Number(internal.__avg3DirectCount || 0) || 0;
  if (patchDarts > 0) {
    internal.__avg3WeightDarts += patchDarts;
    internal.__avg3WeightPoints += patchPoints;
  } else if (patchAvg3 > 0 && patchPoints > 0) {
    internal.__avg3WeightDarts += (patchPoints * 3) / patchAvg3;
    internal.__avg3WeightPoints += patchPoints;
  } else if (patchAvg3 > 0) {
    internal.__avg3DirectSum += patchAvg3;
    internal.__avg3DirectCount += 1;
  }
  p.avg3 = internal.__avg3WeightDarts > 0
    ? (internal.__avg3WeightPoints / internal.__avg3WeightDarts) * 3
    : internal.__avg3DirectCount > 0
      ? internal.__avg3DirectSum / internal.__avg3DirectCount
      : 0;
  if (ts && (!p.lastMatchAt || ts > p.lastMatchAt)) p.lastMatchAt = ts;

  idx.byPlayer[playerId] = p;
}

function makeVisitBuckets(bestVisit: number): Record<string, number> {
  const score = Number(bestVisit || 0) || 0;
  if (score >= 180) return { "180": 1 };
  if (score >= 140) return { "140+": 1 };
  if (score >= 100) return { "100+": 1 };
  if (score >= 60) return { "60-99": 1 };
  return { "0-59": 1 };
}

function extractX01QuickMetrics(pl: any): { dartsThrown: number; pointsScored: number; bestVisit: number; bestCheckout: number; buckets: Record<string, number> } {
  const dartsThrown = Math.max(0,
    Number(
      pl?.dartsThrown ??
      pl?.darts ??
      pl?.stats?._sumdarts ??
      pl?.stats?._sumDarts ??
      pl?.stats?.dartsThrown ??
      pl?.stats?.dartsTotal ??
      pl?.stats?.dt ??
      0
    ) || 0
  );
  const directAvg3 = Math.max(0, Number(
    pl?.avg3 ?? pl?.avg3D ?? pl?.avg3d ?? pl?.stats?.avg3 ?? pl?.stats?.avg3D ?? pl?.stats?.avg3d ?? 0
  ) || 0);
  const expectedPoints = dartsThrown > 0 && directAvg3 > 0 ? (directAvg3 * dartsThrown) / 3 : 0;
  const pointCandidates = [
    pl?.pointsScored,
    pl?.scored,
    pl?.stats?.pointsScored,
    pl?.stats?._sumpoints,
    pl?.stats?._sumPoints,
    pl?.stats?.scored,
    pl?.stats?.totalScore,
    pl?.stats?.totalscore,
    pl?.stats?.points,
    pl?.stats?.pts,
  ]
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value >= 0);
  let pointsScored = 0;
  if (expectedPoints > 0) {
    if (pointCandidates.length) {
      const closest = pointCandidates.reduce((best, value) =>
        Math.abs(value - expectedPoints) < Math.abs(best - expectedPoints) ? value : best,
      pointCandidates[0]);
      pointsScored = Math.abs(closest - expectedPoints) <= Math.max(3, expectedPoints * 0.15)
        ? closest
        : expectedPoints;
    } else {
      pointsScored = expectedPoints;
    }
  } else if (pointCandidates.length) {
    pointsScored = pointCandidates[0];
  }
  let bestVisit =
    Number(pl?.bestVisit ?? pl?.stats?.bestVisit ?? pl?.stats?.best_visit ?? 0) || 0;
  let bestCheckout =
    Number(pl?.bestCheckout ?? pl?.stats?.bestCheckout ?? pl?.stats?.bestFinish ?? 0) || 0;
  let buckets: Record<string, number> = {};

  const visits = Array.isArray(pl?.visits) ? pl.visits : Array.isArray(pl?.stats?.visits) ? pl.stats.visits : [];
  if (visits.length) {
    let total = 0;
    for (const v of visits) {
      const score = Number(v?.score ?? 0) || 0;
      total += score;
      if (!v?.bust) {
        if (score > bestVisit) bestVisit = score;
        if (v?.isCheckout && score > bestCheckout) bestCheckout = score;
      }
      const b = makeVisitBuckets(score);
      for (const [k, n] of Object.entries(b)) buckets[k] = (Number(buckets[k] || 0) || 0) + (Number(n || 0) || 0);
    }
    if (!pointsScored && total) pointsScored = total;
  }

  if (!Object.keys(buckets).length && bestVisit > 0) buckets = makeVisitBuckets(bestVisit);
  return { dartsThrown, pointsScored, bestVisit, bestCheckout, buckets };
}

type Extractor = (args: {
  rec: any;
  payload: any;
  mode: GameKey;
  ts?: number;
  idx: StatsIndex;
}) => void;

function sumNumbers(value: any): number {
  if (Array.isArray(value)) return value.reduce((a, b) => a + (Number(b) || 0), 0);
  if (value && typeof value === "object") return Object.values(value).reduce((a: any, b: any) => (Number(a) || 0) + (Number(b) || 0), 0) as number;
  return Number(value || 0) || 0;
}

function extractGenericDartsMode(mode: GameKey, payload: any, ts: number | undefined, idx: StatsIndex): void {
  const pools = [
    payload?.stats?.players,
    payload?.summary?.perPlayer,
    payload?.summary?.players,
    payload?.players,
    payload?.state?.players,
    payload?.state?.statsByPlayer,
    payload?.stateSnapshot?.players,
    payload?.stateSnapshot?.statsByPlayer,
    payload?.resume?.state?.players,
    payload?.resume?.state?.statsByPlayer,
  ];
  const byId = new Map<string, any>();
  const mergePool = (pool: any) => {
    const rows = Array.isArray(pool)
      ? pool
      : pool && typeof pool === "object"
        ? Object.entries(pool).map(([key, value]: any) => value && typeof value === "object" ? { id: key, playerId: key, ...value } : { id: key, playerId: key, value })
        : [];
    for (const row of rows) {
      const pid = String(row?.id || row?.playerId || row?.profileId || row?.uid || "");
      if (!pid) continue;
      byId.set(pid, { ...(byId.get(pid) || {}), ...(row || {}), id: pid, playerId: pid });
    }
  };
  for (const pool of pools) mergePool(pool);

  const winnerId = payload?.winnerId || payload?.state?.winnerId || payload?.stateSnapshot?.winnerId || payload?.result?.winnerId || payload?.summary?.winnerId || null;
  for (const pl of byId.values()) {
    const pid = String(pl?.id || pl?.playerId || pl?.profileId || pl?.uid || "");
    if (!pid) continue;
    const points = Number(pl?.points ?? pl?.score ?? pl?.totalScore ?? pl?.capital ?? pl?.finalCapital ?? 0) || 0;
    const dartsThrown = Number(pl?.dartsThrown ?? pl?.darts ?? pl?.totalThrows ?? 0) || 0;
    const bestVisit = Number(pl?.bestVisit ?? pl?.bestRound ?? pl?.bestAction ?? pl?.validHits ?? pl?.captures ?? pl?.kills ?? points ?? 0) || 0;
    // Les modes par équipes (dont SCRAM) marquent chaque membre gagnant avec win=true.
    // winnerId reste l'identifiant léger utilisé par les anciennes cartes historiques.
    const isWinner = pl?.win === true || pl?.winner === true || (!!winnerId && String(winnerId) === pid);
    bumpPlayer(idx, pid, {
      name: pl?.name || pl?.displayName,
      matches: 1,
      wins: isWinner ? 1 : 0,
      losses: winnerId && !isWinner ? 1 : 0,
      dartsThrown,
      pointsScored: points,
      bestVisit,
      bestCheckout: Number(pl?.bestCheckout ?? 0) || 0,
      buckets: makeVisitBuckets(bestVisit || points),
    }, ts);

    const cur: any = (idx.byPlayer[pid] as any)[mode] || {
      points: 0, darts: 0, wins: 0, captures: 0, steals: 0, kills: 0, friendlyKills: 0,
      fails: 0, validHits: 0, rounds: 0, advances: 0, livesLeft: 0, lostLives: 0,
      marks: 0, closed: 0, penalties: 0, success: 0, visits: 0, hits: 0, misses: 0,
      singles: 0, doubles: 0, triples: 0, bulls: 0, dbulls: 0, scoringHits: 0,
      blockedDarts: 0, wastedDarts: 0, stopperVisits: 0, scorerVisits: 0, stopperDarts: 0, scorerDarts: 0,
      bestScoringVisit: 0, bestMarksVisit: 0, segmentStats: {},
      challengesSet: 0, challengesPassed: 0, challengesFailed: 0, errorsTaken: 0, eliminations: 0,
      raises: 0, liarCalls: 0, contractsProven: 0, liesCaught: 0, livesLost: 0,
      layersPlaced: 0, sectorsClaimed: 0, sectorsStolen: 0, dirtTaken: 0, dirtWashed: 0, legsWon: 0,
      validVisits: 0, invalidVisits: 0, busts: 0, rawPoints: 0, quotientPoints: 0, highestRaw: 0,
      lifeLosses: 0, shieldsUsed: 0, shieldsEarned: 0, targetsSet: 0, loopsSurvived: 0,
      perfectRounds: 0, callsMade: 0, fencesCleared: 0, bullFinishes: 0, steps: 0,
      centreHits: 0, bestBullStreak: 0, perfectBullVisits: 0, centreAccuracySum: 0, centreAccuracyCount: 0,
    };
    cur.points += points;
    cur.darts += dartsThrown;
    cur.wins += isWinner ? 1 : 0;
    cur.captures += Number(pl?.captures ?? pl?.captured ?? pl?.territories ?? pl?.owned ?? 0) || 0;
    cur.steals += Number(pl?.steals ?? pl?.stolen ?? 0) || 0;
    cur.kills += Number(pl?.kills ?? pl?.eliminations ?? 0) || 0;
    cur.friendlyKills += Number(pl?.friendlyKills ?? pl?.friendlyFire ?? pl?.teamKills ?? 0) || 0;
    cur.fails += Number(pl?.fails ?? pl?.misses ?? pl?.penalties ?? 0) || 0;
    cur.validHits += Number(pl?.validHits ?? pl?.hitsTotal ?? pl?.success ?? pl?.successes ?? 0) || 0;
    cur.rounds += Number(pl?.rounds ?? payload?.summary?.rounds ?? 0) || 0;
    cur.advances += Number(pl?.advances ?? 0) || 0;
    cur.livesLeft += Number(pl?.livesLeft ?? pl?.remainingLives ?? pl?.lives ?? 0) || 0;
    cur.lostLives += Number(pl?.lostLives ?? pl?.damageTaken ?? pl?.deaths ?? 0) || 0;
    cur.marks += Number(pl?.totalMarks ?? pl?.marksTotal ?? 0) || sumNumbers(pl?.marks);
    cur.closed += Number(pl?.closed ?? pl?.closes ?? pl?.closedNumbers ?? 0) || 0;
    cur.penalties += Number(pl?.penalties ?? 0) || 0;
    cur.success += Number(pl?.success ?? pl?.successes ?? pl?.validHits ?? 0) || 0;
    cur.visits += Number(pl?.visits ?? pl?.turns ?? 0) || 0;
    cur.hits += Number(pl?.hits ?? pl?.hitsTotal ?? 0) || 0;
    cur.misses += Number(pl?.misses ?? 0) || 0;
    cur.singles += Number(pl?.singles ?? 0) || 0;
    cur.doubles += Number(pl?.doubles ?? 0) || 0;
    cur.triples += Number(pl?.triples ?? 0) || 0;
    cur.bulls += Number(pl?.bulls ?? 0) || 0;
    cur.dbulls += Number(pl?.dbulls ?? 0) || 0;
    cur.centreHits += Number(pl?.centreHits ?? pl?.hits ?? 0) || 0;
    cur.bestBullStreak = Math.max(Number(cur.bestBullStreak || 0), Number(pl?.bestBullStreak ?? pl?.bestStreak ?? 0) || 0);
    cur.perfectBullVisits += Number(pl?.perfectBullVisits ?? pl?.perfectVisits ?? 0) || 0;
    const __centreAccuracy = Number(pl?.centreAccuracy ?? pl?.accuracy ?? 0) || 0;
    if (__centreAccuracy > 0) { cur.centreAccuracySum += __centreAccuracy; cur.centreAccuracyCount += 1; }
    cur.scoringHits += Number(pl?.scoringHits ?? 0) || 0;
    cur.blockedDarts += Number(pl?.blockedDarts ?? 0) || 0;
    cur.wastedDarts += Number(pl?.wastedDarts ?? 0) || 0;
    cur.stopperVisits += Number(pl?.stopperVisits ?? 0) || 0;
    cur.scorerVisits += Number(pl?.scorerVisits ?? 0) || 0;
    cur.stopperDarts += Number(pl?.stopperDarts ?? 0) || 0;
    cur.scorerDarts += Number(pl?.scorerDarts ?? 0) || 0;
    cur.bestScoringVisit = Math.max(Number(cur.bestScoringVisit || 0), Number(pl?.bestScoringVisit ?? pl?.bestVisit ?? 0) || 0);
    cur.bestMarksVisit = Math.max(Number(cur.bestMarksVisit || 0), Number(pl?.bestMarksVisit ?? 0) || 0);
    cur.challengesSet += Number(pl?.challengesSet ?? 0) || 0;
    cur.challengesPassed += Number(pl?.challengesPassed ?? 0) || 0;
    cur.challengesFailed += Number(pl?.challengesFailed ?? 0) || 0;
    cur.errorsTaken += Number(pl?.errorsTaken ?? pl?.errors ?? 0) || 0;
    cur.eliminations += Number(pl?.eliminations ?? 0) || 0;
    cur.raises += Number(pl?.raises ?? 0) || 0;
    cur.liarCalls += Number(pl?.liarCalls ?? pl?.calls ?? 0) || 0;
    cur.contractsProven += Number(pl?.contractsProven ?? pl?.proofs ?? 0) || 0;
    cur.liesCaught += Number(pl?.liesCaught ?? 0) || 0;
    cur.livesLost += Number(pl?.livesLost ?? pl?.lostLives ?? 0) || 0;
    cur.layersPlaced += Number(pl?.layersPlaced ?? 0) || 0;
    cur.sectorsClaimed += Number(pl?.sectorsClaimed ?? pl?.sectors ?? 0) || 0;
    cur.sectorsStolen += Number(pl?.sectorsStolen ?? pl?.steals ?? 0) || 0;
    cur.dirtTaken += Number(pl?.dirtTaken ?? pl?.dirt ?? 0) || 0;
    cur.dirtWashed += Number(pl?.dirtWashed ?? pl?.cleaned ?? 0) || 0;
    cur.legsWon += Number(pl?.legsWon ?? 0) || 0;
    cur.validVisits += Number(pl?.validVisits ?? 0) || 0;
    cur.invalidVisits += Number(pl?.invalidVisits ?? 0) || 0;
    cur.busts += Number(pl?.busts ?? 0) || 0;
    cur.rawPoints += Number(pl?.rawPoints ?? 0) || 0;
    cur.quotientPoints += Number(pl?.quotientPoints ?? 0) || 0;
    cur.highestRaw = Math.max(Number(cur.highestRaw || 0), Number(pl?.highestRaw ?? 0) || 0);
    cur.lifeLosses += Number(pl?.lifeLosses ?? 0) || 0;
    cur.shieldsUsed += Number(pl?.shieldsUsed ?? 0) || 0;
    cur.shieldsEarned += Number(pl?.shieldsEarned ?? 0) || 0;
    cur.targetsSet += Number(pl?.targetsSet ?? 0) || 0;
    cur.loopsSurvived += Number(pl?.loopsSurvived ?? 0) || 0;
    cur.perfectRounds += Number(pl?.perfectRounds ?? 0) || 0;
    cur.callsMade += Number(pl?.callsMade ?? 0) || 0;
    cur.fencesCleared += Number(pl?.fencesCleared ?? 0) || 0;
    cur.bullFinishes += Number(pl?.bullFinishes ?? 0) || 0;
    cur.steps += Number(pl?.steps ?? 0) || 0;
    if (pl?.segmentStats && typeof pl.segmentStats === "object") {
      for (const [target, values] of Object.entries(pl.segmentStats as any)) {
        const dst: any = cur.segmentStats[target] || { darts: 0, marks: 0, closes: 0, scoringHits: 0, points: 0, blockedDarts: 0 };
        const src: any = values || {};
        for (const key of ["darts", "marks", "closes", "scoringHits", "points", "blockedDarts"]) dst[key] += Number(src[key] || 0) || 0;
        cur.segmentStats[target] = dst;
      }
    }
    (idx.byPlayer[pid] as any)[mode] = cur;
  }
}

const extractors: Partial<Record<GameKey, Extractor>> = {
  x01: ({ payload, ts, idx }) => {
    const byId = new Map<string, any>();
    const mergePool = (pool: any) => {
      if (Array.isArray(pool)) {
        for (const row of pool) {
          const name = row?.name || row?.displayName || row?.nickname || row?.pseudo || "";
          const pid = String(row?.id || row?.playerId || row?.uid || row?.profileId || row?.pid || legacyPlayerIdFromName(name)).trim();
          if (!pid) continue;
          byId.set(pid, { ...(byId.get(pid) || {}), ...(row || {}), id: pid, playerId: pid, name: name || row?.name });
        }
      } else if (pool && typeof pool === "object") {
        for (const [key, row] of Object.entries(pool)) {
          if (!row || typeof row !== "object") continue;
          const name = (row as any)?.name || (row as any)?.displayName || (row as any)?.nickname || (row as any)?.pseudo || "";
          const keyLooksLikeIndex = /^\d+$/.test(String(key));
          const pid = String((row as any)?.id || (row as any)?.playerId || (row as any)?.uid || (row as any)?.profileId || (!keyLooksLikeIndex ? key : "") || legacyPlayerIdFromName(name)).trim();
          if (!pid) continue;
          byId.set(pid, { ...(byId.get(pid) || {}), ...(row as any), id: pid, playerId: pid, name: name || (row as any)?.name });
        }
      }
    };

    for (const pool of [
      payload?.players, payload?.state?.players, payload?.snapshot?.players, payload?.match?.players,
      payload?.summary?.players, payload?.summary?.perPlayer, payload?.summary?.ranking,
      payload?.summary?.rankings, payload?.summary?.finalRanking, payload?.summary?.multiRanking,
      payload?.summary?.classification, payload?.summary?.standings,
    ]) mergePool(pool);

    const winnerId = payload?.winnerId || payload?.state?.winnerId || payload?.result?.winnerId || payload?.winner?.id || payload?.summary?.winnerId || payload?.summary?.winner?.id;
    const avg3Map = payload?.summary?.avg3d || payload?.summary?.avg3D || payload?.summary?.avg3ByPlayer || {};
    const avgFor = (pl: any, pid: string) => {
      const direct = Number(pl?.avg3 ?? pl?.avg3D ?? pl?.avg3d ?? pl?.stats?.avg3 ?? pl?.stats?.avg3D);
      if (Number.isFinite(direct) && direct > 0) return direct;
      for (const key of [pid, pl?.name, pl?.displayName]) {
        if (key != null && Object.prototype.hasOwnProperty.call(avg3Map, String(key))) {
          const n = Number(avg3Map[String(key)]);
          if (Number.isFinite(n) && n > 0) return n;
        }
      }
      return 0;
    };

    for (const pl of byId.values()) {
      const pid = String(pl?.id || pl?.playerId || pl?.uid || pl?.profileId || "");
      if (!pid) continue;
      const name = pl?.name || pl?.displayName;
      const { dartsThrown, pointsScored, bestVisit, bestCheckout, buckets } = extractX01QuickMetrics(pl);
      const isWinner = !!winnerId && pid === String(winnerId);

      bumpPlayer(
        idx,
        pid,
        {
          name,
          matches: 1,
          wins: isWinner ? 1 : 0,
          losses: winnerId ? (isWinner ? 0 : 1) : 0,
          dartsThrown,
          pointsScored,
          avg3: avgFor(pl, pid),
          bestVisit,
          bestCheckout,
          buckets,
        },
        ts
      );
    }
  },

  killer: ({ payload, ts, idx }) => {
    const players = payload?.players || payload?.state?.players || payload?.summary?.players || [];
    const winnerId =
      payload?.winnerId || payload?.state?.winnerId || payload?.result?.winnerId || payload?.summary?.winnerId || null;

    for (const pl of Array.isArray(players) ? players : []) {
      const pid = (pl?.id || pl?.playerId || pl?.uid || "").toString();
      if (!pid) continue;
      const kills = Number(pl?.kills ?? pl?.stats?.kills ?? pl?.special?.kills ?? 0) || 0;
      const hitsTotal = Number(pl?.hitsTotal ?? pl?.stats?.hitsTotal ?? pl?.special?.hitsTotal ?? 0) || 0;

      bumpPlayer(
        idx,
        pid,
        {
          name: pl?.name,
          matches: 1,
          wins: winnerId && String(winnerId) === pid ? 1 : 0,
          losses: winnerId && String(winnerId) !== pid ? 1 : 0,
          bestVisit: hitsTotal,
        },
        ts
      );

      (idx.byPlayer[pid] as any).killer = {
        kills: Number(((idx.byPlayer[pid] as any).killer?.kills || 0) + kills) || 0,
      };
    }
  },

  cricket: ({ payload, ts, idx }) => {
    const players = payload?.players || payload?.state?.players || payload?.summary?.players || payload?.stats?.players || [];
    const winnerId =
      payload?.winnerId || payload?.state?.winnerId || payload?.result?.winnerId || payload?.summary?.winnerId || null;

    for (const pl of Array.isArray(players) ? players : []) {
      const pid = (pl?.id || pl?.playerId || pl?.uid || pl?.profileId || "").toString();
      if (!pid) continue;

      const marksObj = pl?.marks && typeof pl.marks === "object" ? pl.marks : null;
      const marksTotal =
        Number(pl?.marksTotal ?? pl?.stats?.marksTotal ?? pl?.special?.marksTotal ?? 0) ||
        (marksObj ? Object.values(marksObj).reduce((a: any, b: any) => (Number(a) || 0) + (Number(b) || 0), 0) : 0);

      const hitsArr = Array.isArray(pl?.hits) ? pl.hits : [];
      const hits =
        Number(pl?.hitCount ?? pl?.hitsCount ?? pl?.stats?.hitCount ?? 0) ||
        hitsArr.filter((h: any) => h && h.ring !== "MISS" && h.segment !== "MISS").length ||
        hitsArr.length;

      const dartsThrown =
        Number(pl?.darts ?? pl?.dartsThrown ?? pl?.stats?.darts ?? pl?.stats?.dartsThrown ?? 0) ||
        hitsArr.length ||
        Number(pl?.legStats?.darts ?? 0) ||
        0;

      const pointsScored = Number(pl?.score ?? pl?.points ?? pl?.stats?.score ?? 0) || 0;

      const mpr = dartsThrown > 0 ? (marksTotal / dartsThrown) * 3 : 0;
      bumpPlayer(
        idx,
        pid,
        {
          name: pl?.name,
          matches: 1,
          wins: winnerId && String(winnerId) === pid ? 1 : 0,
          losses: winnerId && String(winnerId) !== pid ? 1 : 0,
          dartsThrown,
          pointsScored,
          bestVisit: Math.max(Number(pl?.bestRoundMarks ?? 0) || 0, marksTotal > 0 ? Math.min(9, marksTotal) : 0),
          buckets: makeVisitBuckets(Math.round(mpr * 20)),
        },
        ts
      );

      const cur: any = (idx.byPlayer[pid] as any).cricket || { marks: 0, hits: 0, darts: 0, score: 0 };
      cur.marks += marksTotal;
      cur.hits += hits;
      cur.darts += dartsThrown;
      cur.score += pointsScored;
      (idx.byPlayer[pid] as any).cricket = cur;
    }
  },

  golf: ({ rec, payload, ts, idx }) => {
    const players = payload?.players || rec?.players || payload?.summary?.players || [];

    const pidOrder = (Array.isArray(players) ? players : [])
      .map((p: any) => String(p?.id || p?.playerId || p?.profileId || ""))
      .filter(Boolean);

    const statsArray = Array.isArray(payload?.state?.statsByPlayer)
      ? payload.state.statsByPlayer
      : Array.isArray(payload?.statsByPlayer)
      ? payload.statsByPlayer
      : null;

    const statsObj =
      (!Array.isArray(payload?.state?.statsByPlayer) && payload?.state?.statsByPlayer && typeof payload.state.statsByPlayer === "object"
        ? payload.state.statsByPlayer
        : null) ||
      (payload?.statsByPlayer && typeof payload.statsByPlayer === "object" && !Array.isArray(payload.statsByPlayer)
        ? payload.statsByPlayer
        : null) ||
      (payload?.playerStats && typeof payload.playerStats === "object" && !Array.isArray(payload.playerStats)
        ? payload.playerStats
        : null) ||
      (payload?.summary?.playerStats && typeof payload.summary.playerStats === "object" && !Array.isArray(payload.summary.playerStats)
        ? payload.summary.playerStats
        : null) ||
      null;

    for (let i = 0; i < pidOrder.length; i++) {
      const pid = pidOrder[i];
      if (!pid) continue;
      const p = (statsArray ? statsArray[i] : null) || (statsObj ? statsObj[pid] : null) || {};
      const total =
        Number(p?.total ?? p?.score ?? 0) ||
        Number(payload?.summary?.rankings?.find?.((r: any) => String(r?.id) === pid)?.total ?? 0) ||
        0;

      const dartsThrown = Number(p?.darts ?? 0) || 0;
      bumpPlayer(idx, pid, { matches: 1, dartsThrown, pointsScored: total, bestVisit: total }, ts);

      const cur: any = (idx.byPlayer[pid] as any).golf || {
        total: 0,
        single: 0,
        double: 0,
        triple: 0,
        bull: 0,
        dbull: 0,
        miss: 0,
        turns: 0,
        hit1: 0,
        hit2: 0,
        hit3: 0,
      };

      cur.total += total;
      cur.single += Number(p?.s ?? p?.single ?? 0) || 0;
      cur.double += Number(p?.d ?? p?.double ?? 0) || 0;
      cur.triple += Number(p?.t ?? p?.triple ?? 0) || 0;
      cur.bull += Number(p?.b ?? p?.bull ?? 0) || 0;
      cur.dbull += Number(p?.db ?? p?.dbull ?? 0) || 0;
      cur.miss += Number(p?.miss ?? 0) || 0;
      cur.turns += Number(p?.turns ?? 0) || 0;
      cur.hit1 += Number(p?.hit1 ?? 0) || 0;
      cur.hit2 += Number(p?.hit2 ?? 0) || 0;
      cur.hit3 += Number(p?.hit3 ?? 0) || 0;

      (idx.byPlayer[pid] as any).golf = cur;
    }
  },

  shanghai: ({ payload, ts, idx }) => {
    const stats = payload?.statsShanghai || payload?.stats?.statsShanghai || payload?.summary?.statsShanghai || {};
    const rounds = stats?.rounds || payload?.rounds || [];
    const players = payload?.players || payload?.summary?.players || stats?.players || [];
    const winnerId = payload?.winnerId || payload?.summary?.winnerId || payload?.result?.winnerId || null;

    const totalsByPlayer: Record<string, { name?: string; total: number; hits: number }> = {};

    if (Array.isArray(players)) {
      for (const pl of players) {
        const pid = String(pl?.id || pl?.playerId || pl?.profileId || "");
        if (!pid) continue;
        totalsByPlayer[pid] = {
          name: pl?.name || pl?.displayName,
          total: Number(pl?.score ?? pl?.totalScore ?? 0) || 0,
          hits: Number(pl?.hitsTotal ?? pl?.hits ?? 0) || 0,
        };
      }
    }

    if (stats?.scoreTimelineById && typeof stats.scoreTimelineById === "object") {
      for (const [pidRaw, timeline] of Object.entries(stats.scoreTimelineById)) {
        const pid = String(pidRaw || "");
        const arr = Array.isArray(timeline) ? timeline : [];
        const total = Number(arr[arr.length - 1] ?? 0) || 0;
        totalsByPlayer[pid] = { ...(totalsByPlayer[pid] || {}), total, hits: totalsByPlayer[pid]?.hits || 0 };
      }
    }

    if (Array.isArray(rounds)) {
      for (const r of rounds) {
        const pid = String(r?.playerId || r?.id || "");
        if (!pid) continue;
        const prev = totalsByPlayer[pid] || { total: 0, hits: 0 };
        // Si on a déjà une timeline ou un total player, on ne remplace pas par un cumul partiel faux.
        if (!prev.total) prev.total += Number(r?.score || 0) || 0;
        prev.hits += Number(r?.hits ?? r?.S ?? 0) || 0;
        totalsByPlayer[pid] = prev;
      }
    }

    for (const [pid, row] of Object.entries(totalsByPlayer)) {
      const total = Number((row as any)?.total || 0) || 0;
      const hits = Number((row as any)?.hits || 0) || 0;
      bumpPlayer(idx, pid, {
        name: (row as any)?.name,
        matches: 1,
        wins: winnerId && String(winnerId) === pid ? 1 : 0,
        losses: winnerId && String(winnerId) !== pid ? 1 : 0,
        pointsScored: total,
        bestVisit: total,
      }, ts);
      const cur: any = (idx.byPlayer[pid] as any).shanghai || { total: 0, min: undefined, max: 0, hits: 0 };
      cur.total += total;
      cur.hits += hits;
      cur.min = cur.min == null ? total : Math.min(cur.min, total);
      cur.max = Math.max(cur.max || 0, total);
      (idx.byPlayer[pid] as any).shanghai = cur;
    }
  },


  babyfoot: ({ rec, payload, ts, idx }) => {
    const rich = computeBabyFootRichStats(payload || rec || {});
    const teamAIds = Array.isArray(payload?.teamAProfileIds)
      ? payload.teamAProfileIds.map((x: any) => String(x)).filter(Boolean)
      : Array.isArray(payload?.summary?.teamAProfileIds)
      ? payload.summary.teamAProfileIds.map((x: any) => String(x)).filter(Boolean)
      : [];
    const teamBIds = Array.isArray(payload?.teamBProfileIds)
      ? payload.teamBProfileIds.map((x: any) => String(x)).filter(Boolean)
      : Array.isArray(payload?.summary?.teamBProfileIds)
      ? payload.summary.teamBProfileIds.map((x: any) => String(x)).filter(Boolean)
      : [];

    const players = Array.isArray(payload?.players) ? payload.players : Array.isArray(rec?.players) ? rec.players : [];
    const nameById = new Map<string, string>();
    for (const pl of players) {
      const pid = String(pl?.id || pl?.playerId || pl?.profileId || pl?.uid || "");
      if (pid) nameById.set(pid, String(pl?.name || pl?.displayName || ""));
    }

    const scoreA = Number(rich?.teamA?.score ?? rich?.teamA?.goals ?? 0) || 0;
    const scoreB = Number(rich?.teamB?.score ?? rich?.teamB?.goals ?? 0) || 0;
    const explicitWinner = String(payload?.winnerTeam ?? payload?.summary?.winnerTeam ?? rec?.winnerTeam ?? "").toUpperCase();
    const winnerSide = explicitWinner === "A" || explicitWinner === "B" ? explicitWinner : scoreA === scoreB ? null : scoreA > scoreB ? "A" : "B";
    const playerStatsBlob =
      (payload?.playerStats && typeof payload.playerStats === "object" ? payload.playerStats : null) ||
      (payload?.summary?.playerStats && typeof payload.summary.playerStats === "object" ? payload.summary.playerStats : null) ||
      null;

    const addSide = (ids: string[], side: "A" | "B") => {
      const mine: any = side === "A" ? rich.teamA : rich.teamB;
      const opp: any = side === "A" ? rich.teamB : rich.teamA;
      for (const pid of ids) {
        if (!pid) continue;
        const isWinner = winnerSide === side;
        bumpPlayer(idx, pid, {
          name: nameById.get(pid),
          matches: 1,
          wins: isWinner ? 1 : 0,
          losses: winnerSide && !isWinner ? 1 : 0,
          pointsScored: Number((playerStatsBlob as any)?.[pid]?.goals ?? mine?.goals ?? mine?.score ?? 0) || 0,
          bestVisit: Number(mine?.longestRun ?? (playerStatsBlob as any)?.[pid]?.goals ?? mine?.goals ?? mine?.score ?? 0) || 0,
          buckets: {
            goals: Number((playerStatsBlob as any)?.[pid]?.goals ?? mine?.goals ?? 0) || 0,
            conceded: Number((playerStatsBlob as any)?.[pid]?.goalsConceded ?? mine?.goalsConceded ?? opp?.goals ?? 0) || 0,
            gamelle: Number((playerStatsBlob as any)?.[pid]?.gamelle ?? mine?.gamelle ?? 0) || 0,
            peche: Number((playerStatsBlob as any)?.[pid]?.peche ?? mine?.peche ?? 0) || 0,
            demi: Number((playerStatsBlob as any)?.[pid]?.demi ?? mine?.demi ?? 0) || 0,
            pissette: Number((playerStatsBlob as any)?.[pid]?.pissette ?? mine?.pissette ?? 0) || 0,
          },
        }, ts);

        const cur: any = (idx.byPlayer[pid] as any).babyfoot || {
          matches: 0, wins: 0, goals: 0, conceded: 0, sets: 0, legs: 0, gamelle: 0,
          peche: 0, pecheOff: 0, pecheDef: 0, demi: 0, demiBonus: 0, pissette: 0,
          pissetteValid: 0, pissetteRefused: 0, csc: 0, goalAv: 0, goalDef: 0, goalGb: 0,
          penalties: 0, cleanSheets: 0, longestRun: 0, goalDiff: 0,
        };
        const ps: any = playerStatsBlob ? (playerStatsBlob as any)[pid] : null;
        const hasIndividual = !!ps && typeof ps === "object";
        const goalsForPlayer = hasIndividual ? Number(ps.goals ?? 0) || 0 : Number(mine?.goals ?? 0) || 0;
        const concededForPlayer = hasIndividual ? Number(ps.goalsConceded ?? (opp?.goals ?? 0)) || 0 : Number(mine?.goalsConceded ?? opp?.goals ?? 0) || 0;
        cur.matches += 1;
        cur.wins += isWinner ? 1 : 0;
        cur.goals += goalsForPlayer;
        cur.conceded += concededForPlayer;
        cur.sets += Number(mine?.sets ?? 0) || 0;
        cur.legs += Number(mine?.legs ?? 0) || 0;
        cur.gamelle += hasIndividual ? Number(ps.gamelle ?? 0) || 0 : Number(mine?.gamelle ?? 0) || 0;
        cur.peche += hasIndividual ? Number(ps.peche ?? 0) || 0 : Number(mine?.peche ?? 0) || 0;
        cur.pecheOff += hasIndividual ? Number(ps.pecheOff ?? 0) || 0 : Number(mine?.pecheOff ?? 0) || 0;
        cur.pecheDef += hasIndividual ? Number(ps.pecheDef ?? 0) || 0 : Number(mine?.pecheDef ?? 0) || 0;
        cur.demi += hasIndividual ? Number(ps.demi ?? 0) || 0 : Number(mine?.demi ?? 0) || 0;
        cur.demiBonus += hasIndividual ? Number(ps.demiBonus ?? 0) || 0 : Number(mine?.demiBonus ?? 0) || 0;
        cur.pissette += hasIndividual ? Number(ps.pissette ?? 0) || 0 : Number(mine?.pissette ?? 0) || 0;
        cur.pissetteValid += hasIndividual ? Number(ps.pissetteValid ?? 0) || 0 : Number(mine?.pissetteValid ?? 0) || 0;
        cur.pissetteRefused += hasIndividual ? Number(ps.pissetteRefused ?? 0) || 0 : Number(mine?.pissetteRefused ?? 0) || 0;
        cur.csc += hasIndividual ? Number(ps.csc ?? ps.ownGoals ?? 0) || 0 : Number(mine?.csc ?? 0) || 0;
        cur.goalAv += hasIndividual ? Number(ps.goalAv ?? 0) || 0 : Number(mine?.goalAv ?? 0) || 0;
        cur.goalDef += hasIndividual ? Number(ps.goalDef ?? 0) || 0 : Number(mine?.goalDef ?? 0) || 0;
        cur.goalGb += hasIndividual ? Number(ps.goalGb ?? 0) || 0 : Number(mine?.goalGb ?? 0) || 0;
        cur.goalMil = (Number(cur.goalMil || 0) || 0) + (hasIndividual ? Number(ps.goalMil ?? 0) || 0 : 0);
        cur.penalties += hasIndividual ? Number(ps.penaltyGoals ?? ps.penalties ?? 0) || 0 : Number(mine?.penalties ?? 0) || 0;
        cur.cleanSheets += concededForPlayer === 0 ? 1 : 0;
        cur.longestRun = Math.max(Number(cur.longestRun || 0) || 0, Number(mine?.longestRun ?? 0) || 0);
        cur.goalDiff += hasIndividual ? Number(ps.goalDiff ?? (goalsForPlayer - concededForPlayer)) || 0 : Number(mine?.goalDiff ?? ((mine?.goals || 0) - (opp?.goals || 0))) || 0;
        (idx.byPlayer[pid] as any).babyfoot = cur;
      }
    };

    addSide(teamAIds, "A");
    addSide(teamBIds, "B");
  },

  territories: ({ payload, ts, idx, mode }) => extractGenericDartsMode(mode, payload, ts, idx),
  darts_firefighter: ({ payload, ts, idx, mode }) => extractGenericDartsMode(mode, payload, ts, idx),
  pendu: ({ payload, ts, idx, mode }) => extractGenericDartsMode(mode, payload, ts, idx),
  menteur: ({ payload, ts, idx, mode }) => extractGenericDartsMode(mode, payload, ts, idx),
  crados: ({ payload, ts, idx, mode }) => extractGenericDartsMode(mode, payload, ts, idx),
  fifty_one_by_five: ({ payload, ts, idx, mode }) => extractGenericDartsMode(mode, payload, ts, idx),
  looper: ({ payload, ts, idx, mode }) => extractGenericDartsMode(mode, payload, ts, idx),
  call_three: ({ payload, ts, idx, mode }) => extractGenericDartsMode(mode, payload, ts, idx),
  steeplechase: ({ payload, ts, idx, mode }) => extractGenericDartsMode(mode, payload, ts, idx),

  battle_royale: ({ payload, ts, idx, mode }) => extractGenericDartsMode(mode, payload, ts, idx),
  warfare: ({ payload, ts, idx, mode }) => extractGenericDartsMode(mode, payload, ts, idx),
  five_lives: ({ payload, ts, idx, mode }) => extractGenericDartsMode(mode, payload, ts, idx),
  scram: ({ payload, ts, idx, mode }) => extractGenericDartsMode(mode, payload, ts, idx),
  capital: ({ payload, ts, idx, mode }) => extractGenericDartsMode(mode, payload, ts, idx),
  super_bull: ({ payload, ts, idx, mode }) => extractGenericDartsMode(mode, payload, ts, idx),
  batard: ({ payload, ts, idx, mode }) => extractGenericDartsMode(mode, payload, ts, idx),
};

export async function refreshStatsIndexFromHistoryNow(options?: {
  includeNonFinished?: boolean;
  persist?: boolean;
  reason?: string;
}): Promise<StatsIndex> {
  const idx = await rebuildStatsFromHistory({
    includeNonFinished: options?.includeNonFinished,
    persist: options?.persist,
  });

  clearStatsIndexDirty();
  dispatchStatsIndexUpdated({
    reason: options?.reason || "refresh-now",
    rebuiltAt: idx?.rebuiltAt || Date.now(),
    totals: idx?.totals || null,
  });

  return idx;
}

export function scheduleStatsIndexRefresh(options?: {
  includeNonFinished?: boolean;
  persist?: boolean;
  debounceMs?: number;
  reason?: string;
}): Promise<StatsIndex> {
  const reason = options?.reason || "scheduled-refresh";
  markStatsIndexDirty(reason);

  // P0 MOBILE: un changement d'historique ne doit jamais lancer tout seul un
  // rebuild complet pendant Home/Games/Profiles/Settings. Avec un historique
  // important, ce rebuild hydrate les payloads match par match et peut entrer
  // en concurrence avec la navigation. On conserve le marqueur "dirty" et le
  // rebuild reprendra dès qu'une vraie page Stats le demandera.
  const constrained = isConstrainedStatsIndexDevice();
  if (constrained && !isStatsIndexRuntimeActive()) {
    recordStatsDiagnosticEvent("stats.index.refresh-deferred", { reason, constrained: true, activeTab: (() => { try { return String((globalThis as any)?.window?.__mscActiveTab || ""); } catch { return ""; } })() });
    if (__statsRefreshTimer) {
      clearTimeout(__statsRefreshTimer);
      __statsRefreshTimer = null;
    }
    return loadStatsIndex().then((cached) => cached || createEmptyStatsIndex(!!options?.includeNonFinished));
  }

  // Le coût du rebuild est payé APRES la mutation d'historique, jamais à
  // l'ouverture de Stats. Les imports massifs repoussent ce timer et ne font
  // donc qu'un seul rebuild final.
  if (__statsRefreshTimer) clearTimeout(__statsRefreshTimer);
  const debounceMs = Math.max(40, Number(options?.debounceMs ?? STATS_REFRESH_DEBOUNCE_MS) || STATS_REFRESH_DEBOUNCE_MS);

  __statsRefreshTimer = setTimeout(() => {
    __statsRefreshTimer = null;
    const run = () => {
      // L'utilisateur a pu quitter Stats entre la planification idle et son
      // exécution. Dans ce cas on abandonne sans effacer le flag dirty.
      if (constrained && !isStatsIndexRuntimeActive()) return;

      const p = refreshStatsIndexFromHistoryNow({
        includeNonFinished: options?.includeNonFinished,
        persist: options?.persist,
        reason,
      });
      __statsRefreshPromise = p;
      void p.catch((e) => {
        console.warn("[stats_index background refresh] failed", e);
      }).finally(() => {
        if (__statsRefreshPromise === p) __statsRefreshPromise = null;
      });
    };

    try {
      const ric = (globalThis as any)?.requestIdleCallback;
      if (typeof ric === "function") {
        // Sur mobile, aucun timeout ne doit forcer le rebuild pendant une
        // interaction. Il part uniquement lors d'un vrai créneau idle.
        if (isConstrainedStatsIndexDevice()) ric(run);
        else ric(run, { timeout: 5000 });
        return;
      }
    } catch {}
    setTimeout(run, isConstrainedStatsIndexDevice() ? 2200 : 300);
  }, debounceMs);

  // Les appelants historiques reçoivent immédiatement le dernier index.
  return loadStatsIndex().then((cached) => cached || createEmptyStatsIndex(!!options?.includeNonFinished));
}

export function cancelScheduledStatsIndexRefresh(): void {
  if (__statsRefreshTimer) {
    clearTimeout(__statsRefreshTimer);
    __statsRefreshTimer = null;
  }
}

async function loadHistoryRowsForStats(includeNonFinished: boolean): Promise<{ History: any; rows: any[]; source: "history-v4-rebuild" }> {
  const { History } = await import("../history");
  if (typeof (History as any)?.listCanonicalForStats !== "function") {
    throw new Error("History V4 canonical reader unavailable");
  }
  const canonical = await (History as any).listCanonicalForStats();
  const rows = Array.isArray(canonical)
    ? (includeNonFinished ? canonical : canonical.filter((row: any) => isFinishedHistoryStatus(row?.status)))
    : [];
  return { History, rows, source: "history-v4-rebuild" };
}

function statsIndexMatchesHistoryAuthority(idx: StatsIndex | null, stamp: HistoryV4AuthorityStamp | null): boolean {
  if (!idx || !stamp) return false;
  const meta = idx.meta;
  if (!meta || Number(meta.historySchemaVersion || 0) !== 4) return false;
  if (!String(meta.historyFingerprint || "").trim()) return false;
  return (
    String(meta.historyFingerprint) === String(stamp.fingerprint) &&
    Number(meta.historyCount || 0) === Number(stamp.activeRows || 0) &&
    Number(meta.historyFinishedCount || 0) === Number(stamp.finishedRows || 0) &&
    Number(meta.historyRevisionSum || 0) === Number(stamp.revisionSum || 0)
  );
}

export async function getOrRebuildStatsIndex(options?: {
  includeNonFinished?: boolean;
  persist?: boolean;
  force?: boolean;
}): Promise<StatsIndex> {
  // ✅ PERF STATS/HISTORIQUE : si un index valide existe et qu'il n'est pas marqué dirty,
  // on le renvoie immédiatement. Avant, chaque ouverture de stats pouvait relire tout
  // l'historique puis recharger les détails un par un, ce qui explosait à 15–20s après restore.
  const cached = await loadStatsIndex().catch(() => null);
  if (!options?.force && isValidStatsIndex(cached) && !isStatsIndexDirty()) {
    const authority = await getHistoryV4AuthorityStamp().catch(() => null);
    if (statsIndexMatchesHistoryAuthority(cached, authority)) return cached as StatsIndex;
    markStatsIndexDirty("history-authority-mismatch");
  }
  // V123: a DIRTY index is never displayed as an alternative truth. Rebuild it
  // from canonical History V4 before returning it to the UI.

  // V123 SINGLE SOURCE: caches/restored stats indexes are projections only.
  // They never override an empty or changed canonical History V4 dataset.

  return rebuildStatsFromHistory(options);
}

export async function rebuildStatsFromHistory(options?: {
  includeNonFinished?: boolean;
  persist?: boolean;
}): Promise<StatsIndex> {
  const includeNonFinished = !!options?.includeNonFinished;
  const persist = options?.persist !== false;
  const diagnosticStartedAt = (() => { try { return performance.now(); } catch { return Date.now(); } })();
  recordStatsDiagnosticEvent("stats.index.rebuild-start", { includeNonFinished, persist });

  // History V4 is the canonical authority. Legacy list/get remain a fallback
  // only while old devices/snapshots are transitioning.
  const [{ History, rows: list, source: historySource }, authority] = await Promise.all([
    loadHistoryRowsForStats(includeNonFinished),
    getHistoryV4AuthorityStamp().catch(() => null),
  ]);

  const idx = createEmptyStatsIndex(includeNonFinished);
  idx.rebuiltAt = Date.now();
  idx.meta = {
    source: historySource,
    rowsScanned: Array.isArray(list) ? list.length : 0,
    includeNonFinished,
    historyUpdatedAt: computeHistoryUpdatedAt(Array.isArray(list) ? list : []),
    ...(historySource === "history-v4-rebuild" ? { historySchemaVersion: 4 as const } : {}),
    historyCount: Number(authority?.activeRows || 0) || 0,
    historyFinishedCount: Number(authority?.finishedRows || 0) || 0,
    historyRevisionSum: Number(authority?.revisionSum || 0) || 0,
    historyFingerprint: String(authority?.fingerprint || "") || undefined,
  };

  const rows: any[] = Array.isArray(list) ? list : [];

  // Hydratation par petits lots parallèles. L'ancien parcours faisait un
  // History.get() séquentiel par match, très lent après une grosse restauration.
  const __freezeOp = beginFreezeOperation("stats.rebuildFromHistory", {
    rows: rows.length,
    includeNonFinished,
  });
  const HYDRATE_CHUNK = isConstrainedStatsIndexDevice() ? 4 : 12;
  try {
  for (let offset = 0; offset < rows.length; offset += HYDRATE_CHUNK) {
    const lightChunk = rows.slice(offset, offset + HYDRATE_CHUNK);
    const hydratedChunk = await Promise.all(lightChunk.map(async (lightRec: any) => {
      try {
        if (lightRec?.payload && typeof lightRec.payload === "object") return lightRec;
        const id = String(lightRec?.matchId ?? lightRec?.id ?? "").trim();
        if (id && typeof (History as any)?.getCanonicalV4 === "function") {
          return ((await (History as any).getCanonicalV4(id)) as any) || lightRec;
        }
        if (id && typeof (History as any)?.get === "function") {
          return ((await (History as any).get(id)) as any) || lightRec;
        }
      } catch {}
      return lightRec;
    }));

    for (const rec of hydratedChunk) {
      // PARTIES RAPIDES : elles gardent toutes leurs stats dans l'historique dédié
      // mais ne doivent jamais alimenter les profils avant transfert explicite.
      if (isQuickPartyRecord(rec) || isNonPlayedCompetitionHistory(rec)) continue;
      const ts = toTs(rec?.updatedAt) ?? toTs(rec?.createdAt) ?? undefined;
      const rawPayload = rec?.payload ?? rec?.snapshot ?? rec?.data ?? null;
      const payload = normalizeMatchForStats(rec, rawPayload);
      const status = rec?.status;
      const mode = normalizeGameKey(rec, payload);

      bumpMode(idx, mode, status, ts);

      idx.totals.matches += 1;
      const st = (status || "").toLowerCase();
      if (isFinishedHistoryStatus(st)) idx.totals.finished += 1;
      else if (st.includes("save")) idx.totals.saved += 1;
      else idx.totals.inProgress += 1;

      idx.matchIdsByMode[mode] = idx.matchIdsByMode[mode] || [];
      idx.matchIdsByMode[mode].push(String(rec?.id || ""));

      const extractor = extractors[mode];
      if (extractor) {
        try {
          extractor({ rec, payload, mode, ts, idx });
        } catch {
          // ne jamais casser le rebuild stats
        }
      }
    }

    if (offset + HYDRATE_CHUNK < rows.length) {
      await yieldStatsIndexWork();
    }
  }

  await reconcileCanonicalPlayerAliases(idx);
  if (persist) await saveStatsIndex(idx);
  clearStatsIndexDirty();
  const diagnosticEndedAt = (() => { try { return performance.now(); } catch { return Date.now(); } })();
  recordStatsDiagnosticEvent("stats.index.rebuild-complete", {
    rows: rows.length,
    matches: Number(idx?.totals?.matches || 0) || 0,
    finished: Number(idx?.totals?.finished || 0) || 0,
    x01: Number((idx as any)?.byMode?.x01?.matches || 0) || 0,
    players: Object.keys(idx?.byPlayer || {}).length,
    durationMs: Math.round((diagnosticEndedAt - diagnosticStartedAt) * 10) / 10,
  });
  return idx;
  } finally {
    endFreezeOperation(__freezeOp);
  }
}
