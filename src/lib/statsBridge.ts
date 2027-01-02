
// ---- MULTISPORTS PATCH FALLBACK PLAYERS EXTRACTION ----
function __ms_getPlayers(record:any){
  return (
    record?.players ||
    record?.payload?.players ||
    record?.payload?.payload?.players ||
    record?.summary?.players ||
    record?.stats?.players ||
    record?.payload?.stats?.players ||
    []
  );
}

function __ms_get(obj:any,...paths:string[]){
  for(const p of paths){
    const parts=p.split(".");
    let v=obj;
    for(const k of parts){
      if(v==null) break;
      v=v[k];
    }
    if(v!=null) return v;
  }
  return undefined;
}
// ---- END PATCH ----

// @ts-nocheck
// ============================================
// src/lib/statsBridge.ts
// ✅ PONT UNIQUE DE STATS (V5.3) — "buildStatsIndex()"
// Objectif : UN SEUL câblage qui alimente StatsHub / Leaderboards / Profils / Historique
//
// Expose (nouveau) :
//   - getX01ProfileStats(profileId, range, source)
//   - getCricketProfileStats(profileId, range, source)
//   - getKillerProfileStats(profileId, range, source)
//   - getShanghaiProfileStats(profileId, range, source)
//   - getGlobalStats(range, source)
//   - getLeaderboards({ mode, metric, range, source, minGames })
//
// Compat (ancien UI) :
//   - StatsBridge.makeLeg / commitLegAndAccumulate / makeMatch / commitMatchAndSave
//   - getBasicProfileStats / getMergedProfilesStats / getProfileQuickStats / getBasicProfileStatsAsync
//   - getCricketProfileStats (alias legacy) / getX01MultiLegsSetsForProfile
//
// Notes :
// - Index basé sur History.listFinished() (IDB) + History.get(id). On normalise TOUT ce qu'on peut :
//   * payload string (base64+gzip / json / LZString global)
//   * summary / payload.summary / liveStatsByPlayer / players arrays
// - "source" (local/online/training/all) : filtrage best-effort selon les champs présents.
//   Si tu n'as pas encore de marquage source, "all" == "local".
// ============================================

import { isQuickPartyRecord } from "./quickParty";
import { History } from "./history";
import type { SavedMatch } from "./history";
import {
  aggregateCricketProfileStats,
  type CricketLegStats,
  type CricketProfileStats,
} from "./cricketStats";
import { getOrRebuildStatsIndex, loadStatsQuickMirrorSync, type StatsIndex as CachedStatsIndex } from "./stats/rebuildStatsFromHistory";
import { normalizeX01HistoryRecord } from "./normalizeX01HistoryRecord";
import { uniqueX01Rows,x01ArchiveKeys,x01ArchiveQuality } from "./x01StatsDedup";
import {getQuickProfileLinks} from "./x01IdentityResolver";
import {aggregateX01ScoringEvidence,x01ScoringEvidence,aggregateX01CheckoutEvidence,type X01ScoringEvidence,type X01CheckoutEvidence} from "./x01StatEvidence";
import { getX01StatsContext, x01ContextMatchesFilter, type X01StatsContextFilter } from "./x01StatsContext";
import { writeDerivedStatsCacheRaw } from "./statsRenderCacheStorage";
import { getCanonicalAccountProfileId } from "./canonicalAccountProfile";
import { IDENTITY_ALIASES_UPDATED_EVENT, listIdentityIdsForCanonicalProfile } from "../data/identityAliases";

/* ============================================================
   Types publics
============================================================ */

export type Seg = { v: number; mult?: 1 | 2 | 3 };

export type Visit = {
  p: string; // playerId
  segments?: Seg[];
  score?: number;
  bust?: boolean;
  isCheckout?: boolean;
  remainingAfter?: number;
  ts?: number;
};

export type PlayerLite = {
  id: string;
  name?: string;
  avatarDataUrl?: string | null;
};

export type BasicProfileStats = {
  games: number;
  darts: number;
  avg3: number;
  bestVisit: number;
  bestCheckout: number;
  wins: number;

  coTotal?: number;
  winRate?: number;
};

export type RangeKey = "today" | "week" | "month" | "year" | "all" | "archives";
export type SourceKey = "local" | "online" | "training" | "all";

/* X01 avancé (profil) */
export type X01ProfileStats = BasicProfileStats & {
  points: number;
  visits: number;
  h60: number;
  h100: number;
  h140: number;
  h180: number;
  bust: number;
  miss: number;
  doubles: number;
  triples: number;
  bulls: number;
  dbull: number;
  checkoutAttemptsKnown?: number;
  checkoutSuccessesKnown?: number;
  checkoutUnknownMatches?: number;
  checkoutRate?: number|null;
  scoringEligibleMatches?: number;
  scoringEstimatedMatches?: number;
  bestFinish?: number; // alias bestCheckout si ton moteur renvoie un finish
};

/* Killer */
export type KillerProfileStats = {
  matches: number;
  wins: number;
  winRate: number;
  kills: number;
  hitsTotal: number;
  lastMatchAt?: number;
};

/* Shanghai */
export type ShanghaiProfileStats = {
  matches: number;
  wins: number;
  winRate: number;
  bestScore: number; // si dispo
  hitsTotal: number; // si dispo
  lastMatchAt?: number;
};

// Batard (Fun) — stats profil (basées sur summary maps du match)
export type BatardProfileStats = BasicProfileStats & {
  points: number;
  fails: number;
  validHits: number;
  advances: number;
};


/* Global */
export type GlobalStats = {
  matches: number;
  finished: number;
  inProgress: number;
  byMode: Record<string, number>;
};

export type LeaderboardMetric =
  | "avg3"
  | "winRate"
  | "wins"
  | "games"
  | "bestVisit"
  | "bestCheckout"
  | "h180"
  | "precision"
  | "failsRate"
  | "validHitsRate"
  | "advancesPerGame"
  | "pointsPerTurn"; // cricket

export type LeaderboardMode = "x01" | "cricket" | "killer" | "shanghai" | "batard";

/* ============================================================
   QUICK STATS — cache mémoire alimenté par stats_index centralisé
============================================================ */

type QuickStatsEntry = BasicProfileStats & {
  points?: number;
  totalScore?: number;
  matches?: number;
  buckets?: Record<string, number>;
};

function loadQuickStatsBagSync(): Record<string, QuickStatsEntry> | null {
  try {
    const mirror = loadStatsQuickMirrorSync();
    if (!mirror?.byPlayer || typeof mirror.byPlayer !== "object") return null;
    const bag: Record<string, QuickStatsEntry> = {};
    for (const [pid, entry] of Object.entries(mirror.byPlayer)) {
      bag[String(pid)] = statsIndexEntryToQuickStats(entry);
    }
    return canonicalizeQuickStatsBag(bag);
  } catch {
    return null;
  }
}

let __quickStatsBag: Record<string, QuickStatsEntry> | null = null;
let __quickStatsBootPromise: Promise<void> | null = null;

function statsIndexEntryToQuickStats(entry: any): QuickStatsEntry {
  const games = Number(entry?.matches || 0) || 0;
  const wins = Number(entry?.wins || 0) || 0;
  const darts = Number(entry?.dartsThrown || 0) || 0;
  const totalScore = Number(entry?.pointsScored || 0) || 0;
  const avg3 = Number(entry?.avg3 || (darts > 0 ? (totalScore / darts) * 3 : 0) || 0) || 0;
  const winRate = games > 0 ? Math.round((wins / games) * 100) : 0;
  return {
    games,
    matches: games,
    darts,
    avg3,
    bestVisit: Number(entry?.bestVisit || 0) || 0,
    bestCheckout: Number(entry?.bestCheckout || 0) || 0,
    wins,
    winRate,
    points: totalScore,
    totalScore,
    buckets: (entry?.buckets && typeof entry.buckets === "object") ? entry.buckets : {},
  };
}

function mergeQuickStatsEntry(a: QuickStatsEntry | null | undefined, b: QuickStatsEntry | null | undefined): QuickStatsEntry {
  const left = a || ({} as QuickStatsEntry);
  const right = b || ({} as QuickStatsEntry);
  const darts = (Number(left.darts || 0) || 0) + (Number(right.darts || 0) || 0);
  const totalScore =
    (Number((left as any).totalScore ?? (left as any).points ?? 0) || 0) +
    (Number((right as any).totalScore ?? (right as any).points ?? 0) || 0);
  const games = (Number(left.games ?? (left as any).matches ?? 0) || 0) + (Number(right.games ?? (right as any).matches ?? 0) || 0);
  const wins = (Number(left.wins || 0) || 0) + (Number(right.wins || 0) || 0);
  const weightedAvg3 = darts > 0
    ? (totalScore / darts) * 3
    : games > 0
      ? (((Number(left.avg3 || 0) || 0) * (Number(left.games ?? (left as any).matches ?? 0) || 0)) +
         ((Number(right.avg3 || 0) || 0) * (Number(right.games ?? (right as any).matches ?? 0) || 0))) / games
      : Math.max(Number(left.avg3 || 0) || 0, Number(right.avg3 || 0) || 0);
  const buckets: Record<string, number> = { ...((left as any).buckets || {}) };
  for (const [key, value] of Object.entries((right as any).buckets || {})) {
    buckets[key] = (Number(buckets[key] || 0) || 0) + (Number(value || 0) || 0);
  }
  return {
    games,
    matches: games,
    darts,
    avg3: weightedAvg3,
    bestVisit: Math.max(Number(left.bestVisit || 0) || 0, Number(right.bestVisit || 0) || 0),
    bestCheckout: Math.max(Number(left.bestCheckout || 0) || 0, Number(right.bestCheckout || 0) || 0),
    wins,
    winRate: games > 0 ? Math.round((wins / games) * 100) : 0,
    points: totalScore,
    totalScore,
    buckets,
  };
}

function canonicalizeQuickStatsBag(input: Record<string, QuickStatsEntry>): Record<string, QuickStatsEntry> {
  const canonical: Record<string, QuickStatsEntry> = {};
  const aliasesByCanonical = new Map<string, Set<string>>();

  for (const [rawId, entry] of Object.entries(input || {})) {
    const ids = listIdentityIdsForCanonicalProfile(rawId);
    const canonicalId = String(ids[0] || rawId || "").trim();
    if (!canonicalId) continue;
    canonical[canonicalId] = mergeQuickStatsEntry(canonical[canonicalId], entry);
    const aliasSet = aliasesByCanonical.get(canonicalId) || new Set<string>();
    for (const id of ids) if (id) aliasSet.add(String(id));
    aliasSet.add(String(rawId));
    aliasesByCanonical.set(canonicalId, aliasSet);
  }

  const out: Record<string, QuickStatsEntry> = { ...canonical };
  for (const [canonicalId, aliasSet] of aliasesByCanonical.entries()) {
    const entry = canonical[canonicalId];
    if (!entry) continue;
    for (const aliasId of aliasSet) out[aliasId] = entry;
  }
  return out;
}

// Hydratation immédiate au chargement du module : premier paint synchrone.
__quickStatsBag = loadQuickStatsBagSync();

async function hydrateQuickStatsBagFromIndex(force = false): Promise<Record<string, QuickStatsEntry>> {
  if (__quickStatsBag && !force) return __quickStatsBag;
  const idx: CachedStatsIndex | null = await getOrRebuildStatsIndex({ includeNonFinished: false, force: false, persist: true }).catch(() => null);
  const bag: Record<string, QuickStatsEntry> = {};
  for (const [pid, entry] of Object.entries(idx?.byPlayer || {})) {
    bag[pid] = statsIndexEntryToQuickStats(entry);
  }
  __quickStatsBag = canonicalizeQuickStatsBag(bag);
  return __quickStatsBag;
}

function ensureQuickStatsBoot() {
  if (!__quickStatsBootPromise) {
    __quickStatsBootPromise = hydrateQuickStatsBagFromIndex(false).then(() => undefined).catch(() => undefined);
    try {
      if (typeof window !== "undefined" && !(window as any).__dcQuickStatsBridgeHooked) {
        (window as any).__dcQuickStatsBridgeHooked = true;
        window.addEventListener("dc-stats-index-updated", () => {
          // L'index central vient de changer : invalider AUSSI l'ancien index mémoire
          // StatsBridge. Sinon Home peut rester à 0/87 alors que Stats affiche déjà
          // les valeurs reconstruites depuis History.
          clearStatsIndexCache();
          void hydrateQuickStatsBagFromIndex(true);
        });
        window.addEventListener("dc-history-updated", () => {
          clearStatsIndexCache();
        });
        window.addEventListener(IDENTITY_ALIASES_UPDATED_EVENT, () => {
          // Le registre d'identité peut être reconstruit APRES un restore.
          // Reprojeter immédiatement le même index sur tous les alias explicites
          // évite Home=0 pendant que Stats détaillé sait déjà retrouver Ninja.
          clearStatsIndexCache();
          __quickStatsBag = null;
          void hydrateQuickStatsBagFromIndex(true);
        });
      }
    } catch {}
  }
  return __quickStatsBootPromise;
}

void ensureQuickStatsBoot();

/* ============================================================
   Utils
============================================================ */

function nowTs() {
  return Date.now();
}

function N(x: any, d = 0) {
  const n = Number(x);
  return Number.isFinite(n) ? n : d;
}

function getId(v: any): string {
  if (!v) return "";
  if (typeof v === "string") return v;
  return String(v.id || v.playerId || v.profileId || v._id || "");
}

function getName(v: any): string {
  if (!v) return "";
  if (typeof v === "string") return v;
  return String(v.name || v.displayName || v.username || v.label || "");
}

function safeLower(s: any) {
  return String(s || "").toLowerCase();
}

function dartValue(seg?: Seg) {
  if (!seg) return 0;
  if (seg.v === 25 && seg.mult === 2) return 50;
  return (seg.v || 0) * (seg.mult || 1);
}

function pct(n: number, d: number) {
  return d > 0 ? Math.round((n / d) * 1000) / 10 : 0;
}

function startOf(period: RangeKey) {
  const now = new Date();
  if (period === "today") {
    now.setHours(0, 0, 0, 0);
    return now.getTime();
  }
  if (period === "week") {
    const d = (now.getDay() + 6) % 7; // monday start
    now.setDate(now.getDate() - d);
    now.setHours(0, 0, 0, 0);
    return now.getTime();
  }
  if (period === "month") return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  if (period === "year") return new Date(now.getFullYear(), 0, 1).getTime();
  if (period === "archives") return 0;
  return 0; // "all"
}

function inRange(ts: number, range: RangeKey) {
  const t = ts || nowTs();
  if (range === "all") return true;
  if (range === "archives") return t < startOf("year");
  return t >= startOf(range);
}

/* ============================================================
   Décodage payload (base64+gzip / json / LZString global)
============================================================ */

async function decodePayload(raw: any): Promise<any | null> {
  if (!raw || typeof raw !== "string") return null;

  const tryParse = (s: any) => {
    if (typeof s !== "string") return null;
    try {
      return JSON.parse(s);
    } catch {
      return null;
    }
  };

  // 0) JSON string direct
  const direct = tryParse(raw);
  if (direct) return direct;

  // 1) base64 -> gzip -> json
  try {
    const bin = atob(raw);
    const buf = Uint8Array.from(bin, (c) => c.charCodeAt(0));

    const DS: any = (window as any).DecompressionStream;
    if (typeof DS === "function") {
      const ds = new DS("gzip");
      const stream = new Blob([buf]).stream().pipeThrough(ds);
      const resp = new Response(stream);
      return await resp.json();
    }

    // fallback : json base64
    const parsed = tryParse(bin);
    if (parsed) return parsed;
  } catch {
    // ignore
  }

  // 2) LZString global (si dispo)
  try {
    const LZ: any = (window as any).LZString;
    if (LZ) {
      const s1 = typeof LZ.decompressFromUTF16 === "function" ? LZ.decompressFromUTF16(raw) : null;
      const p1 = tryParse(s1);
      if (p1) return p1;

      const s2 = typeof LZ.decompressFromBase64 === "function" ? LZ.decompressFromBase64(raw) : null;
      const p2 = tryParse(s2);
      if (p2) return p2;

      const s3 = typeof LZ.decompress === "function" ? LZ.decompress(raw) : null;
      const p3 = tryParse(s3);
      if (p3) return p3;
    }
  } catch {
    // ignore
  }

  return null;
}

/* ============================================================
   Normalisation d'un SavedMatch (unifie kind/mode/summary/players)
============================================================ */

type NormalizedMatch = {
  id: string;
  kind: string; // x01 / cricket / killer / shanghai / ...
  mode: string; // idem (lower)
  source: SourceKey; // local/online/training/all (best-effort)
  status: "finished" | "in_progress";
  createdAt: number;
  updatedAt: number;
  winnerId: string | null;
  players: PlayerLite[];
  summary: any;
  payloadObj: any | null; // payload décodé si payload string
  raw: SavedMatch;
};

function detectSource(rec: any): SourceKey {
  // best-effort : adapte si tu as déjà un marqueur
  const s =
    rec?.source ||
    rec?.origin ||
    rec?.meta?.source ||
    rec?.summary?.source ||
    rec?.payload?.source ||
    rec?.payload?.meta?.source ||
    "";
  const v = safeLower(s);
  if (v.includes("online")) return "online";
  if (v.includes("train")) return "training";
  if (v.includes("local")) return "local";
  return "local"; // par défaut tant que tu n'as pas de flag fiable
}

function detectKindMode(rec: any, decoded: any | null) {
  const payload = rec?.payload ?? null;
  const nested = payload?.payload ?? null;
  const summary = rec?.summary ?? payload?.summary ?? nested?.summary ?? rec?.resume?.summary ?? null;
  const cfg = payload?.config ?? payload?.cfg ?? nested?.config ?? nested?.cfg ?? decoded?.config ?? null;

  const parts = [
    rec?.kind,
    rec?.variant,
    rec?.game,
    rec?.mode,
    rec?.sport,
    rec?.resume?.kind,
    rec?.resume?.game,
    rec?.resume?.mode,
    payload?.kind,
    payload?.mode,
    payload?.gameMode,
    payload?.variant,
    payload?.sport,
    payload?.game,
    nested?.kind,
    nested?.mode,
    nested?.gameMode,
    nested?.variant,
    nested?.sport,
    nested?.game,
    summary?.kind,
    summary?.mode,
    summary?.gameMode,
    summary?.sport,
    summary?.game?.mode,
    summary?.game?.game,
    cfg?.kind,
    cfg?.mode,
    cfg?.gameMode,
    cfg?.variant,
    decoded?.kind,
    decoded?.mode,
    decoded?.gameMode,
    decoded?.sport,
    decoded?.game?.mode,
    decoded?.game?.game,
  ];

  const blob = parts
    .filter((v) => v !== undefined && v !== null)
    .map((v) => safeLower(v))
    .join(' ')
    .trim();

  if (!blob) return { kind: 'x01', mode: 'x01' };

  if (blob.includes("molkky")) return { kind: "molkky", mode: "molkky" };
  if (blob.includes("dice")) return { kind: "dicegame", mode: blob.includes("duel") ? "dice_duel" : "dicegame" };
  if (blob.includes("babyfoot") || blob.includes("baby-foot") || blob.includes("baby_foot")) return { kind: "babyfoot", mode: "babyfoot" };
  if (blob.includes("pingpong") || blob.includes("ping-pong") || blob.includes("ping_pong")) return { kind: "pingpong", mode: "pingpong" };
  if (blob.includes("petanque") || blob.includes("pétanque")) return { kind: "petanque", mode: "petanque" };
  if (blob.includes("cricket") || blob.includes("cut_throat") || blob.includes("cut-throat") || blob.includes("cut throat") || blob.includes("enculette") || blob.includes("vache")) return { kind: "cricket", mode: "cricket" };
  if (blob.includes("killer")) return { kind: "killer", mode: "killer" };
  if (blob.includes("shanghai")) return { kind: "shanghai", mode: "shanghai" };
  if (blob.includes("golf")) return { kind: "golf", mode: "golf" };
  if (blob.includes("darts_firefighter") || blob.includes("darts firefighter") || blob.includes("firefighter")) return { kind: "darts_firefighter", mode: "darts_firefighter" };
  if (blob.includes("pendu") || blob.includes("hangman")) return { kind: "pendu", mode: "pendu" };
  if (blob.includes("menteur") || blob.includes("bluff")) return { kind: "menteur", mode: "menteur" };
  if (blob.includes("crados") || blob.includes("crado")) return { kind: "crados", mode: "crados" };
  if (blob.includes("fifty_one_by_five") || blob.includes("51 by 5") || blob.includes("51_by_5") || blob.includes("51by5")) return { kind: "fifty_one_by_five", mode: "fifty_one_by_five" };
  if (blob.includes("looper") || blob.includes("loopy") || blob.includes("loops")) return { kind: "looper", mode: "looper" };
  if (blob.includes("call_three") || blob.includes("call three") || blob.includes("callthree")) return { kind: "call_three", mode: "call_three" };
  if (blob.includes("steeplechase") || blob.includes("steeple chase")) return { kind: "steeplechase", mode: "steeplechase" };
  if (blob.includes("territ") || blob.includes("departement")) return { kind: "territories", mode: "territories" };
  if (blob.includes("batard") || blob.includes("bastard")) return { kind: "batard", mode: "batard" };
  if (blob.includes("battle") || blob.includes("royale")) return { kind: "battle_royale", mode: "battle_royale" };
  if (blob.includes("five_lives") || blob.includes("five lives")) return { kind: "five_lives", mode: "five_lives" };
  if (blob.includes("clock") || blob.includes("horloge") || blob.includes("tour")) return { kind: "clock", mode: "clock" };
  if (blob.includes("scram")) return { kind: "scram", mode: "scram" };
  if (blob.includes("warfare")) return { kind: "warfare", mode: "warfare" };
  if (blob.includes("x01") || blob.includes("301") || blob.includes("501") || blob.includes("701")) return { kind: "x01", mode: "x01" };

  return { kind: blob.split(' ')[0] || 'unknown', mode: blob.split(' ')[0] || 'unknown' };
}

function detectStatus(rec: any, decoded: any | null): "finished" | "in_progress" {
  const finishedTokens = new Set(["finished", "finish", "done", "match_end", "match-end", "ended", "complete", "completed"]);
  const liveTokens = new Set(["inprogress", "in_progress", "playing", "live", "running", "started", "active"]);
  const norm = (value: any) => safeLower(value || "");
  const d = decoded || {};
  const s = rec?.summary || rec?.payload?.summary || {};

  const hasIrreversibleFinish =
    !!rec?.finishedAt || !!s?.finishedAt || !!rec?.payload?.finishedAt ||
    s?.finished === true || s?.result?.finished === true ||
    d?.summary?.finished === true || d?.result?.finished === true ||
    rec?.resume?.state?.finished === true || rec?.payload?.state?.finished === true || rec?.payload?.stateSnapshot?.finished === true;
  if (hasIrreversibleFinish) return "finished";

  const rootStatus = norm(rec?.status);
  if (finishedTokens.has(rootStatus)) return "finished";
  if (liveTokens.has(rootStatus)) return "in_progress";

  const matchTokens = [
    rec?.summary?.status,
    rec?.payload?.status,
    rec?.payload?.summary?.status,
    d?.status,
    d?.summary?.status,
  ].map(norm).filter(Boolean);
  if (matchTokens.some((token) => finishedTokens.has(token))) return "finished";
  if (matchTokens.some((token) => liveTokens.has(token))) return "in_progress";

  const snapshotTokens = [
    rec?.resume?.state?.status,
    rec?.resume?.state?.phase,
    rec?.payload?.state?.status,
    rec?.payload?.state?.phase,
    rec?.payload?.stateSnapshot?.status,
    rec?.payload?.stateSnapshot?.phase,
    d?.state?.status,
    d?.state?.phase,
  ].map(norm).filter(Boolean);
  if (snapshotTokens.some((token) => finishedTokens.has(token))) return "finished";
  if (snapshotTokens.some((token) => liveTokens.has(token))) return "in_progress";

  const winnerId =
    rec?.winnerId || s?.winnerId || s?.result?.winnerId || rec?.payload?.winnerId ||
    rec?.payload?.summary?.winnerId || d?.winnerId || d?.summary?.winnerId || d?.result?.winnerId || null;
  if (winnerId) return "finished";
  return "finished";
}

function extractPlayers(rec: any, decoded: any | null): PlayerLite[] {
  const payload = rec?.payload ?? null;
  const nested = payload?.payload ?? null;
  const summary = rec?.summary ?? payload?.summary ?? nested?.summary ?? null;
  const pools = [
    decoded?.config?.players,
    decoded?.state?.players,
    decoded?.players,
    decoded?.summary?.players,
    decoded?.stats?.players,
    rec?.stats?.players,
    rec?.stats?.perPlayer,
    rec?.summary?.perPlayer,
    rec?.players,
    rec?.resume?.players,
    rec?.resume?.config?.players,
    rec?.resume?.summary?.players,
    summary?.players,
    summary?.perPlayer,
    summary?.rankings,
    payload?.players,
    payload?.state?.players,
    payload?.stats?.players,
    payload?.summary?.perPlayer,
    nested?.players,
    nested?.state?.players,
    nested?.stats?.players,
  ];

  const arr = pools.find((v) => Array.isArray(v) && v.length) || [];

  const out: PlayerLite[] = [];
  for (const p of arr) {
    const id = getId(p);
    if (!id) continue;
    out.push({
      id,
      name: getName(p),
      avatarDataUrl:
        p?.avatarDataUrl ?? p?.avatar ?? p?.avatarUrl ?? p?.avatarURL ?? p?.dataUrl ?? p?.dataURL ?? null,
    });
  }
  const seen = new Set<string>();
  return out.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
}

function extractWinnerId(rec: any, decoded: any | null): string | null {
  const s = rec?.summary || rec?.payload?.summary || {};
  return (
    (rec?.winnerId ? String(rec.winnerId) : null) ||
    (s?.winnerId ? String(s.winnerId) : null) ||
    (s?.result?.winnerId ? String(s.result.winnerId) : null) ||
    (decoded?.summary?.winnerId ? String(decoded.summary.winnerId) : null) ||
    (decoded?.result?.winnerId ? String(decoded.result.winnerId) : null) ||
    null
  );
}

/* ============================================================
   Index de stats (cache mémoire + rebuild)
============================================================ */

type StatsIndex = {
  builtAt: number;
  rows: NormalizedMatch[];

  byProfile: Record<string, NormalizedMatch[]>;
  byMode: Record<string, NormalizedMatch[]>;
};

let _cache: StatsIndex | null = null;
let _cachePromise: Promise<StatsIndex> | null = null;

function applyFilters(rows: NormalizedMatch[], range: RangeKey, source: SourceKey) {
  return rows.filter((r) => {
    const ts = r.updatedAt || r.createdAt || 0;
    if (!inRange(ts, range)) return false;
    if (source === "all") return true;
    return r.source === source;
  });
}

function readLinkedProfileHistoryRowsForStatsBridge(): SavedMatch[] {
  try {
    if (typeof window === "undefined") return [];
    const raw = window.localStorage?.getItem("dc_linked_profile_projection_v1") || "";
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const rows = parsed?.projection?.history;
    if (!Array.isArray(rows)) return [];
    let canonicalId = "";
    try { canonicalId = getCanonicalAccountProfileId((window as any)?.__appStore?.store); } catch {}
    return rows
      .filter((r: any) => {
        if (!r || typeof r !== "object") return false;
        const linkedLocalId = String(r?.linkedLocalProfileId || r?.linkedSourceLocalProfileId || "").trim();
        return !(canonicalId && linkedLocalId === canonicalId);
      })
      .map((r: any, idx: number) => ({
        ...r,
        id: String(r.id || r.matchId || r.resumeId || `linked-stats-${idx}`),
        matchId: String(r.matchId || r.id || r.resumeId || `linked-stats-${idx}`),
        __linkedRemote: true,
        linkedRemote: true,
      })) as SavedMatch[];
  } catch {
    return [];
  }
}

async function normalizeRow(r: SavedMatch): Promise<NormalizedMatch | null> {
  if (!r) return null;

  const createdAt = N((r as any).createdAt, 0) || nowTs();
  const updatedAt = N((r as any).updatedAt, 0) || createdAt;

  let decoded: any | null = null;

  // payload peut être string compressée
  if (typeof (r as any).payload === "string") {
    decoded = await decodePayload((r as any).payload);
  } else if ((r as any).payload && typeof (r as any).payload === "object") {
    decoded = null; // déjà objet dans r.payload
  }

  const { kind, mode } = detectKindMode(r as any, decoded);
  const source = detectSource(r as any);
  const status = detectStatus(r as any, decoded);
  const players = extractPlayers(r as any, decoded);

  const summary =
    (r as any).summary ||
    (r as any).payload?.summary ||
    decoded?.summary ||
    decoded?.result ||
    decoded?.stats ||
    {};

  const winnerId = extractWinnerId(r as any, decoded);

  return {
    id: String((r as any).id || (r as any).matchId || ""),
    kind,
    mode,
    source,
    status,
    createdAt,
    updatedAt,
    winnerId,
    players,
    summary,
    payloadObj: decoded,
    raw: r,
  };
}

export async function buildStatsIndex(force = false): Promise<StatsIndex> {
  if (!force && _cache) return _cache;
  if (!force && _cachePromise) return _cachePromise;

  _cachePromise = (async () => {
    // SOURCE UNIQUE DE VÉRITÉ STATS :
    // uniquement les parties terminées présentes dans l'Historique.
    // On hydrate chaque ligne avec History.get(id) quand possible pour récupérer
    // les payloads complets utilisés par les écrans détaillés.
    const api: any = History as any;
    const raw =
      typeof api?.listFinished === "function"
        ? ((await api.listFinished()) as SavedMatch[])
        : ((await api.list()) as SavedMatch[]);
    const localArr = Array.isArray(raw) ? raw : [];
    const linkedArr = readLinkedProfileHistoryRowsForStatsBridge();

    // Source stats réelle = historique local + historique virtuel issu de l'association profil local ↔ compte ami.
    // Sans ça, seules les cartes Home/Profil voyaient les mini-stats projetées, mais les pages détaillées
    // Cricket/Killer/Leaderboards/X01 rebuildaient depuis History.listFinished() uniquement.
    const arr = [...localArr, ...linkedArr];

    const norm: NormalizedMatch[] = [];
    const HYDRATE_CHUNK = 24;
    for (let offset = 0; offset < arr.length; offset += HYDRATE_CHUNK) {
      const chunk = arr.slice(offset, offset + HYDRATE_CHUNK);
      const normalizedChunk = await Promise.all(chunk.map(async (r: any) => {
        try {
          const id = String(r?.matchId ?? r?.id ?? "").trim();
          let full: any = r;
          try {
            if (id && typeof api?.get === "function") full = (await api.get(id)) || r;
          } catch {}
          return await normalizeRow(full);
        } catch {
          return null;
        }
      }));

      for (const n of normalizedChunk) {
        if (n && n.id) norm.push(n);
      }

      if (offset + HYDRATE_CHUNK < arr.length) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    }

    // indexations
    const byProfile: Record<string, NormalizedMatch[]> = {};
    const byMode: Record<string, NormalizedMatch[]> = {};

    for (const m of norm) {
      const modeKey = m.mode || m.kind || "unknown";
      (byMode[modeKey] ||= []).push(m);

      for (const p of m.players) {
        const pid = String((p as any).profileId || (p as any).id || (p as any).playerId || "");
        if (pid) (byProfile[pid] ||= []).push(m);
      }
    }

    // tri desc
    norm.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
    for (const k of Object.keys(byProfile)) {
      byProfile[k].sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
    }
    for (const k of Object.keys(byMode)) {
      byMode[k].sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
    }

    _cache = { builtAt: nowTs(), rows: norm, byProfile, byMode };
    _cachePromise = null;
    return _cache;
  })();

  return _cachePromise;
}

export function clearStatsIndexCache() {
  _cache = null;
  _cachePromise = null;
}

/* ============================================================
   X01 — extraction tolérante stats joueur depuis un match
============================================================ */

function extractX01PlayerStatsFromMatch(m: NormalizedMatch, profileId: string) {
  const pid = String(profileId);

  // 1) liveStatsByPlayer (V3)
  const live = (m.raw as any)?.liveStatsByPlayer?.[pid];
  if (live) {
    const darts = N(live.dartsThrown, 0);
    const totalScore = N(live.totalScore, 0);
    const avg3 = darts > 0 ? (totalScore / darts) * 3 : 0;
    return {
      darts,
      points: totalScore,
      avg3,
      bestVisit: N(live.bestVisit, 0),
      bestCheckout: N(live.bestCheckout, 0),
      h60: N(live.h60, 0),
      h100: N(live.h100, 0),
      h140: N(live.h140, 0),
      h180: N(live.h180, 0),
      bust: N(live.bust, 0),
      miss: N(live.miss, 0),
      doubles: N(live.doubles, 0),
      triples: N(live.triples, 0),
      bulls: N(live.bulls, 0),
      dbull: N(live.dbull, 0),
    };
  }

  const s = m.summary || {};
  const per =
    s.perPlayer ||
    s.players ||
    (m.raw as any)?.payload?.summary?.perPlayer ||
    (m.raw as any)?.payload?.summary?.players ||
    [];

  const pstat =
    (Array.isArray(per) ? per.find((x: any) => String(x?.playerId || x?.id) === pid) : null) ||
    (s[pid] || s.players?.[pid] || s.perPlayer?.[pid]) ||
    {};

  // 2) perPlayer direct
  let darts = N(pstat.darts || pstat.dartsThrown, 0);
  let avg3 = N(pstat.avg3 || pstat.avg_3 || pstat.avg3Darts || pstat.avg3D || pstat.average3, 0);

  let points = (() => {
    // parfois points/score total dans summary
    const totalScore = N(pstat.totalScore || pstat.points || pstat.scored, 0);
    if (totalScore) return totalScore;
    if (darts > 0 && avg3 > 0) return (avg3 / 3) * darts;
    return 0;
  })();

  // 3) fallback payload.visits recalcul
  let bestVisit = Math.max(N(pstat.bestVisit, 0), N(pstat.best_visit, 0));
  let bestCheckout = Math.max(N(pstat.bestCheckout, 0), N(pstat.best_co, 0), N(pstat.bestFinish, 0));

  let h60 = N(pstat.h60, 0);
  let h100 = N(pstat.h100, 0);
  let h140 = N(pstat.h140, 0);
  let h180 = N(pstat.h180, 0);

  let bust = N(pstat.bust, 0);
  let miss = N(pstat.miss, 0);
  let doubles = N(pstat.doubles, 0);
  let triples = N(pstat.triples, 0);
  let bulls = N(pstat.bulls, 0);
  let dbull = N(pstat.dbull, 0);

  const rawRec: any = (m.raw as any) || {};
  const rawPayload: any = rawRec?.payload || {};
  const rawSummary: any = rawRec?.summary || rawPayload?.summary || {};
  const rawLegacy: any = rawSummary?.legacy || rawPayload?.legacy || {};
  const pv =
    rawPayload?.visits ||
    rawPayload?.visitHistory ||
    rawPayload?.visitsHistory ||
    rawPayload?.__legStats?.visits ||
    rawSummary?.visitHistory ||
    rawSummary?.visitsHistory ||
    rawSummary?.__legStats?.visits ||
    rawLegacy?.visitHistory ||
    rawLegacy?.visitsHistory ||
    rawRec?.visitHistory ||
    rawRec?.visitsHistory ||
    rawRec?.__legStats?.visits ||
    [];
  if (Array.isArray(pv)) {
    let darts2 = 0;
    let scored2 = 0;

    let bestVisit2 = 0;
    let bestCheckout2 = 0;

    let h60_2 = 0,
      h100_2 = 0,
      h140_2 = 0,
      h180_2 = 0;
    let bust2 = 0,
      miss2 = 0,
      doubles2 = 0,
      triples2 = 0,
      bulls2 = 0,
      dbull2 = 0;

    for (const v of pv) {
      if (String(v?.p ?? v?.playerId ?? v?.pid ?? v?.profileId ?? "") !== pid) continue;

      const segs = Array.isArray(v.segments) ? v.segments : (Array.isArray(v.darts) ? v.darts : []);
      darts2 += segs.length || 0;

      const sc = N(v.score, 0);
      scored2 += sc;

      if (!v.bust) {
        if (sc > bestVisit2) bestVisit2 = sc;
        if (v.isCheckout && sc > bestCheckout2) bestCheckout2 = sc;
      }

      // Power scoring = tranches EXCLUSIVES par volée :
      // 60+ = 60..99, 100+ = 100..139, 140+ = 140..179, 180 = 180 exact.
      if (sc === 180) h180_2 += 1;
      else if (sc >= 140) h140_2 += 1;
      else if (sc >= 100) h100_2 += 1;
      else if (sc >= 60) h60_2 += 1;

      bust2 += v.bust ? 1 : 0;

      for (const s2 of segs) {
        const vv = N(s2?.v, 0);
        const mm = N(s2?.mult, 1);

        if (vv === 0) miss2 += 1;
        if (vv !== 25 && mm === 2) doubles2 += 1;
        if (vv !== 25 && mm === 3) triples2 += 1;

        // bull / dbull séparés : BULL = simple bull, DBULL = double bull.
        if (vv === 25 && mm === 1) bulls2 += 1;
        if (vv === 25 && mm === 2) dbull2 += 1;
      }
    }

    // ✅ si perPlayer est vide ou incomplet, on complète depuis visits
    if (!darts && darts2) darts = darts2;
    if (!points && scored2) points = scored2;

    if ((!avg3 || avg3 === 0) && (darts || darts2) > 0) {
      const dd = darts || darts2;
      const pp = points || scored2;
      avg3 = dd > 0 ? (pp / dd) * 3 : 0;
    }

    if (!bestVisit) bestVisit = bestVisit2;
    if (!bestCheckout) bestCheckout = bestCheckout2;

    // Les anciennes valeurs stockées peuvent être cumulatives/fausses :
    // dès que les volées existent, elles sont la source de vérité.
    h60 = h60_2;
    h100 = h100_2;
    h140 = h140_2;
    h180 = h180_2;

    if (!bust && bust2) bust = bust2;
    if (!miss && miss2) miss = miss2;
    if (!doubles && doubles2) doubles = doubles2;
    if (!triples && triples2) triples = triples2;
    if (!bulls && bulls2) bulls = bulls2;
    if (!dbull && dbull2) dbull = dbull2;
  }

  const finalDarts = N(darts, 0);
  const finalPoints = N(points, 0);
  const finalAvg3 = N(avg3, 0);

  return {
    darts: finalDarts,
    points: finalPoints,
    avg3: finalAvg3,
    bestVisit,
    bestCheckout,
    h60,
    h100,
    h140,
    h180,
    bust,
    miss,
    doubles,
    triples,
    bulls,
    dbull,
  };
}

/* ============================================================
   CRICKET — extraction tolérante des legs d'un profil depuis l'index
============================================================ */

function collectCricketLegsFromMatch(m: NormalizedMatch, profileId: string): CricketLegStats[] {
  const pid = String(profileId);
  const out: CricketLegStats[] = [];

  const raw: any = m.raw as any;
  const payloadObj = raw?.payload && typeof raw.payload === "object" ? raw.payload : null;
  const decoded = m.payloadObj && typeof m.payloadObj === "object" ? m.payloadObj : null;

  const pickPlayers = (...sources: any[]) => {
    for (const src of sources) {
      if (Array.isArray(src) && src.length) return src;
    }
    return [] as any[];
  };

  const byPid = (p: any) => {
    const ids = [p?.id, p?.playerId, p?.profileId].map((v) => String(v ?? "")).filter(Boolean);
    return ids.includes(pid);
  };

  const makeEmptySegments = () => ({
    15: { segment: 15, marks: 0, closes: 0, pointsScored: 0 },
    16: { segment: 16, marks: 0, closes: 0, pointsScored: 0 },
    17: { segment: 17, marks: 0, closes: 0, pointsScored: 0 },
    18: { segment: 18, marks: 0, closes: 0, pointsScored: 0 },
    19: { segment: 19, marks: 0, closes: 0, pointsScored: 0 },
    20: { segment: 20, marks: 0, closes: 0, pointsScored: 0 },
    25: { segment: 25, marks: 0, closes: 0, pointsScored: 0 },
  }) as any;

  const readCompactCricketLeg = (): CricketLegStats | null => {
    const compact =
      payloadObj?.compact ??
      payloadObj?.payload?.compact ??
      decoded?.compact ??
      decoded?.payload?.compact ??
      raw?.compact ??
      null;
    if (!compact || !Array.isArray(compact?.ps)) return null;

    const ids = Array.isArray(compact?.p) ? compact.p.map((x: any) => String(x ?? "")) : [];
    const idx = ids.findIndex((id: string) => id === pid || id.replace(/^online:/, "") === pid.replace(/^online:/, ""));
    if (idx < 0) return null;

    const row = compact.ps.find((x: any) => Number(x?.i) === idx) || compact.ps[idx];
    if (!row) return null;

    const nrow = row?.n || {};
    const hrow = row?.h || {};
    const get = (...keys: string[]) => {
      for (const k of keys) {
        const v = nrow?.[k] ?? hrow?.[k];
        const num = Number(v);
        if (Number.isFinite(num)) return num;
      }
      return 0;
    };

    const perSegment = makeEmptySegments();
    ([15, 16, 17, 18, 19, 20, 25] as const).forEach((seg) => {
      const marks = get(`mk_${seg}`);
      const points = get(`leg_persegment_${seg}_`);
      perSegment[seg].marks = marks;
      perSegment[seg].closes = marks >= 3 ? 1 : 0;
      perSegment[seg].pointsScored = points;
    });

    const dartsThrown = get("leg_darts", "legstats_darts", "dt");
    const visits = get("leg_visits", "legstats_visits") || Math.max(1, Math.ceil(dartsThrown / 3));
    const totalMarks = get("leg_totalmarks", "legstats_totalmark", "mk");
    const hitRate = get("leg_hitrate", "legstats_hitrate");
    const scoringRate = get("leg_scoringrate", "legstats_scoringra") || hitRate;
    const won = Boolean(row?.c?.won) || Number(compact?.w) === idx || String(raw?.winnerId ?? payloadObj?.winnerId ?? decoded?.winnerId ?? "") === pid;

    const startedAt = get("leg_startedat", "legstats_startedat") || m.createdAt || nowTs();
    const endedAt = get("leg_endedat", "legstats_endedat") || m.updatedAt || startedAt;

    return {
      matchId: String(m.id || raw?.matchId || raw?.id || compact?.id || "") || undefined,
      legId: `${String(m.id || raw?.matchId || raw?.id || compact?.id || "cricket")}:${pid}:compact`,
      playerId: pid,
      mode: row?.c?.mode === "teams" ? "teams" : "solo",
      scoringVariant: row?.c?.cutthroat ? "cut-throat" : "points",
      variantId: decoded?.variantId ?? payloadObj?.variantId ?? raw?.variantId ?? undefined,
      cutThroat: Boolean(row?.c?.cutthroat),
      darts: dartsThrown,
      visits,
      totalMarks,
      totalPoints: get("leg_totalpoints", "legstats_totalpoin", "sc"),
      totalInflictedPoints: get("leg_totalinflicted", "legstats_totalinfl"),
      mpr: get("leg_mpr", "legstats_mpr") || (visits > 0 ? totalMarks / visits : 0),
      hitRate,
      scoringRate,
      won,
      winningDartIndex: won ? get("leg_winningdartind", "legstats_winningda") : -1,
      winningVisitIndex: won ? get("leg_winningvisitin", "legstats_winningvi") : -1,
      opponentTotalPoints: get("leg_opponenttotalp", "legstats_opponentt"),
      opponentLabel: undefined,
      perSegment,
      bestVisitMarks: get("leg_bestvisitmarks", "legstats_bestvisit") || Math.min(9, totalMarks),
      avgMarksWhenScoring: get("leg_avgmarkswhensc", "legstats_avgmarksw"),
      closeOrder: Object.keys(perSegment).map((k) => Number(k)).filter((k) => perSegment[k].closes) as any,
      startedAt,
      endedAt,
      durationMs: get("leg_durationms", "legstats_durationm") || Math.max(0, endedAt - startedAt),
    } as CricketLegStats;
  };


  const buildSyntheticLeg = (player: any, index: number, fallbackStats?: any): CricketLegStats | null => {
    const leg: any = player?.legStats ?? player?.legsStats ?? player?.cricketLegStats ?? null;
    if (leg && typeof leg === "object" && !Array.isArray(leg)) return leg as CricketLegStats;

    const hits = Array.isArray(player?.hits) ? player.hits : [];
    const marksObj = player?.marks && typeof player.marks === "object" ? player.marks : null;
    const marksFromObj = marksObj ? Object.values(marksObj).reduce((a: any, b: any) => (Number(a) || 0) + (Number(b) || 0), 0) : 0;
    const dartsThrown =
      N(player?.dartsThrown, 0) ||
      N(player?.darts, 0) ||
      N(player?.stats?.dartsThrown, 0) ||
      N(player?.stats?.darts, 0) ||
      (hits.length || 0) ||
      N(fallbackStats?.darts?.thrown, 0);
    const marksTotal =
      N(player?.marksTotal, 0) ||
      N(player?.totalMarks, 0) ||
      N(player?.stats?.marksTotal, 0) ||
      N(player?.special?.marksTotal, 0) ||
      marksFromObj;
    const totalPoints = N(player?.score, 0) || N(player?.points, 0) || N(fallbackStats?.score, 0);
    const hitCount =
      N(player?.hitCount, 0) ||
      N(player?.hitsCount, 0) ||
      N(player?.stats?.hitCount, 0) ||
      N(player?.darts?.hits, 0) ||
      hits.filter((h: any) => h && h.ring !== "MISS" && h.segment !== "MISS").length ||
      N(fallbackStats?.darts?.hits, 0);
    const visits = Math.max(1, Math.ceil((dartsThrown || 0) / 3));
    const scoringVariant =
      decoded?.scoringVariant ??
      payloadObj?.scoringVariant ??
      (payloadObj?.withPoints === false || decoded?.withPoints === false ? "no-points" : (decoded?.cutThroat || payloadObj?.cutThroat ? "cut-throat" : "points"));
    const won = String(raw?.winnerId ?? decoded?.winnerId ?? payloadObj?.winnerId ?? "") === pid || !!player?.win || !!fallbackStats?.win;
    const perSegment = makeEmptySegments();
    if (marksObj) {
      for (const [seg, val] of Object.entries(marksObj)) {
        const sid = Number(seg);
        if (!Number.isFinite(sid) || !perSegment[sid]) continue;
        const mv = N(val, 0);
        perSegment[sid].marks = mv;
        perSegment[sid].closes = mv >= 3 ? 1 : 0;
      }
    }
    return {
      matchId: String(m.id || raw?.matchId || raw?.id || "") || undefined,
      legId: `${String(m.id || raw?.matchId || raw?.id || "cricket")}:${pid}:${index}`,
      playerId: pid,
      mode: decoded?.teamMode || payloadObj?.teamMode ? "teams" : "solo",
      scoringVariant,
      variantId: decoded?.variantId ?? payloadObj?.variantId ?? raw?.variantId ?? undefined,
      cutThroat: decoded?.cutThroat ?? payloadObj?.cutThroat ?? undefined,
      darts: dartsThrown,
      visits,
      totalMarks: marksTotal,
      totalPoints,
      totalInflictedPoints: N(player?.inflictedPoints, 0) || N(fallbackStats?.special?.inflictedPoints, 0),
      mpr: visits > 0 ? marksTotal / visits : 0,
      hitRate: dartsThrown > 0 ? hitCount / dartsThrown : 0,
      scoringRate: dartsThrown > 0 ? hitCount / dartsThrown : 0,
      won,
      winningDartIndex: won ? Math.max(0, dartsThrown - 1) : -1,
      winningVisitIndex: won ? Math.max(0, visits - 1) : -1,
      opponentTotalPoints: 0,
      opponentLabel: undefined,
      perSegment,
      bestVisitMarks: Math.min(3, marksTotal),
      avgMarksWhenScoring: hitCount > 0 ? marksTotal / hitCount : 0,
      closeOrder: Object.keys(perSegment).map((k) => Number(k)).filter((k) => perSegment[k].closes),
      startedAt: m.createdAt || nowTs(),
      endedAt: m.updatedAt || m.createdAt || nowTs(),
      durationMs: Math.max(0, (m.updatedAt || m.createdAt || nowTs()) - (m.createdAt || nowTs())),
    } as CricketLegStats;
  };

  // (A) legacy : r.cricketLegs / r.summary.cricketLegs
  const legsRawA = raw?.cricketLegs ?? raw?.summary?.cricketLegs ?? raw?.payload?.summary?.cricketLegs;
  if (Array.isArray(legsRawA)) {
    for (const leg of legsRawA) {
      if (leg && String(leg.playerId) === pid) out.push(leg);
    }
  }

  const playersArr = pickPlayers(
    payloadObj?.players,
    payloadObj?.payload?.players,
    decoded?.players,
    decoded?.payload?.players,
    decoded?.payload?.payload?.players,
    decoded?.config?.players,
    raw?.players,
    raw?.summary?.players,
  );

  const statsPlayers = pickPlayers(
    payloadObj?.stats?.players,
    payloadObj?.payload?.stats?.players,
    decoded?.stats?.players,
    decoded?.payload?.stats?.players,
    decoded?.payload?.payload?.stats?.players,
    raw?.summary?.stats?.players,
  );

  const compactLeg = readCompactCricketLeg();
  if (compactLeg) {
    out.push(compactLeg);
    return out;
  }

  if (!playersArr.length && !statsPlayers.length) return out;

  const playerCandidates = playersArr.filter(byPid);
  const statsCandidate = statsPlayers.find(byPid) || null;

  const others = [...playersArr, ...statsPlayers].filter((p: any) => !byPid(p) && String(p?.id || p?.playerId || p?.profileId || ""));
  const opponentLabelFallback =
    others.length === 1
      ? String(others[0]?.name ?? others[0]?.label ?? "Opponent")
      : others.length > 1
      ? others.map((p: any) => String(p?.name ?? p?.label ?? "Opponent")).filter(Boolean).join(" / ")
      : "Opponent";

  let foundRichLeg = false;
  playerCandidates.forEach((me: any, idx: number) => {
    const lsRaw = me?.legStats ?? me?.legsStats ?? me?.cricketLegStats ?? null;
    const legsFromPayload: any[] = Array.isArray(lsRaw) ? lsRaw : lsRaw ? [lsRaw] : [];
    if (legsFromPayload.length) {
      foundRichLeg = true;
      const matchId = String(m.id || raw?.matchId || "");
      const startedAt = m.createdAt || nowTs();
      const endedAt = m.updatedAt || startedAt;
      for (let i = 0; i < legsFromPayload.length; i++) {
        const leg = legsFromPayload[i];
        if (!leg) continue;
        const fixed: CricketLegStats = {
          ...(leg as any),
          matchId: (leg as any).matchId ?? matchId ?? undefined,
          playerId: (leg as any).playerId ?? pid,
          legId: (leg as any).legId ?? `${matchId || "cricket"}:${pid}:${i}`,
          startedAt: N((leg as any).startedAt, startedAt) || startedAt,
          endedAt: N((leg as any).endedAt, endedAt) || endedAt,
          opponentLabel: (leg as any).opponentLabel ?? (me as any).opponentLabel ?? opponentLabelFallback,
          variantId: (leg as any).variantId ?? decoded?.variantId ?? payloadObj?.variantId ?? raw?.variantId ?? decoded?.config?.variantId ?? undefined,
          cutThroat: (leg as any).cutThroat ?? decoded?.cutThroat ?? payloadObj?.cutThroat ?? decoded?.config?.cutThroat ?? (payloadObj?.withPoints === false ? false : undefined),
          scoringVariant:
            (leg as any).scoringVariant ??
            (((leg as any).cutThroat || decoded?.cutThroat || payloadObj?.cutThroat || decoded?.config?.cutThroat) ? "cut-throat" : undefined) ??
            ((payloadObj?.withPoints === false || decoded?.withPoints === false || decoded?.config?.withPoints === false) ? "no-points" : "points"),
        };
        if (String(fixed.playerId) === pid) out.push(fixed);
      }
    }
  });

  if (!foundRichLeg) {
    const sourcePlayers = playerCandidates.length ? playerCandidates : [statsCandidate].filter(Boolean);
    sourcePlayers.forEach((me: any, idx: number) => {
      const synthetic = buildSyntheticLeg(me, idx, statsCandidate);
      if (!synthetic) return;
      synthetic.opponentLabel = synthetic.opponentLabel ?? opponentLabelFallback;
      out.push(synthetic);
    });
  }

  return out;
}

/* ============================================================
   GETTERS NOUVEAUX — PROFIL PAR MODE
============================================================ */

export async function getX01ProfileStats(profileId: string, range: RangeKey = "all", source: SourceKey = "all", contextFilter: X01StatsContextFilter = {}): Promise<X01ProfileStats> {
  const empty: X01ProfileStats = {
    games: 0,
    wins: 0,
    winRate: 0,
    darts: 0,
    avg3: 0,
    bestVisit: 0,
    bestCheckout: 0,
    points: 0,
    visits: 0,
    h60: 0,
    h100: 0,
    h140: 0,
    h180: 0,
    bust: 0,
    miss: 0,
    doubles: 0,
    triples: 0,
    bulls: 0,
    dbull: 0,
  };

  if (!profileId) return empty;

  const idx = await buildStatsIndex(false);
  const pid=String(profileId);
  const accepted=new Set([pid,...listIdentityIdsForCanonicalProfile(pid)].map(String));
  const aliasMap=Object.fromEntries([...accepted].map(id=>[id,pid]));
  // Include explicit quick-profile links that were not indexed under the permanent ID.
  const relevant=idx.rows.filter(m=>(m.kind==="x01"||m.mode==="x01")&&m.status==="finished"&&
    (m.players.some(p=>[p.id,(p as any).profileId,(p as any).playerId].some(id=>accepted.has(String(id))))||
     Object.values(getQuickProfileLinks(m.raw)).some(id=>accepted.has(id))));
  const rows=applyFilters(uniqueX01Rows(relevant,m=>x01ArchiveKeys(m.raw),m=>x01ArchiveQuality(m.raw)),range,source)
    .filter(m=>x01ContextMatchesFilter(getX01StatsContext(m.raw||m),contextFilter));
  const scoringRows:X01ScoringEvidence[]=[];
  const checkoutRows:X01CheckoutEvidence[]=[];

  let games = 0;
  let wins = 0;

  let darts = 0;
  let points = 0;

  let bestVisit = 0;
  let bestCheckout = 0;

  let h60 = 0, h100 = 0, h140 = 0, h180 = 0;
  let bust = 0, miss = 0, doubles = 0, triples = 0, bulls = 0, dbull = 0;

  for (const m of rows) {
    // On compte "games" : match fini par défaut (sinon tu exploses les stats)
    if (m.status !== "finished") continue;

    const raw:any=m.raw||{};
    const normalized=normalizeX01HistoryRecord({...raw,players:raw.players?.length?raw.players:m.players,summary:raw.summary??m.summary,decoded:m.payloadObj},{aliasMap,knownProfileIds:[pid]});
    const p=normalized?.participants.find(p=>p.canonicalProfileId===pid);
    if(!p)continue;
    games+=1;
    if(p.win===true)wins+=1;
    const x=extractX01PlayerStatsFromMatch(m,p.historicalPlayerId);
    const scoring=x01ScoringEvidence(p.darts,p.points,p.avg3d);
    scoring.estimated ||= !!p.scoringEstimated;
    scoringRows.push(scoring);
    checkoutRows.push({attempts:p.checkoutAttempts??null,successes:p.checkoutHits??null});
    darts+=p.darts??0;
    points+=p.points??0;
    bestVisit=Math.max(bestVisit,p.bestVisit??N(x.bestVisit,0));
    bestCheckout=Math.max(bestCheckout,p.bestCheckout??N(x.bestCheckout,0));

    h60 += N(x.h60, 0);
    h100 += N(x.h100, 0);
    h140 += N(x.h140, 0);
    h180 += N(x.h180, 0);

    bust+=p.busts??N(x.bust,0);
    miss+=p.misses??N(x.miss,0);
    doubles+=p.hitsD??N(x.doubles,0);
    triples+=p.hitsT??N(x.triples,0);
    bulls+=p.bull25??N(x.bulls,0);
    dbull+=p.bull50??N(x.dbull,0);
  }
  const scoring=aggregateX01ScoringEvidence(scoringRows);
  const checkout=aggregateX01CheckoutEvidence(checkoutRows);
  const avg3=scoring.value??0;
  const winRate = games > 0 ? Math.round((wins / games) * 100) : 0;

  return {
    ...empty,
    games,
    wins,
    winRate,
    darts,
    points,
    avg3,
    bestVisit,
    bestCheckout,
    bestFinish: bestCheckout,
    checkoutAttemptsKnown:checkout.attempts,checkoutSuccessesKnown:checkout.successes,checkoutUnknownMatches:checkout.unknown,checkoutRate:checkout.rate,
    scoringEligibleMatches:scoring.eligible,scoringEstimatedMatches:scoring.estimated,
    h60,
    h100,
    h140,
    h180,
    bust,
    miss,
    doubles,
    triples,
    bulls,
    dbull,
  };
}

export async function getCricketProfileStats2(profileId: string, range: RangeKey = "all", source: SourceKey = "all"): Promise<CricketProfileStats> {
  if (!profileId) {
    return aggregateCricketProfileStats([], { maxHistoryItems: 30 });
  }
  const idx = await buildStatsIndex(false);
  const mine = idx.byProfile[String(profileId)] || [];
  const rows = applyFilters(mine, range, source).filter((m) => m.kind === "cricket" || m.mode === "cricket");

  const legs: CricketLegStats[] = [];
  for (const m of rows) {
    // cricket: même si pas "finished", legStats peut exister, mais tu veux souvent stats finies
    // -> on prend tout, l'agrégateur décidera
    legs.push(...collectCricketLegsFromMatch(m, profileId));
  }

  const result = aggregateCricketProfileStats(legs, { maxHistoryItems: 30 });
  if (range === "all" && source === "all") writeProfileDetailCache(CRICKET_PROFILE_CACHE_PREFIX, profileId, result);
  return result;
}

export async function getKillerProfileStats(
  profileId: string,
  range: RangeKey = "all",
  source: SourceKey = "all"
): Promise<KillerProfileStats> {
  const empty: KillerProfileStats = {
    matches: 0,
    wins: 0,
    winRate: 0,
    kills: 0,
    hitsTotal: 0,
    lastMatchAt: undefined,
  };
  if (!profileId) return empty;

  const idx = await buildStatsIndex(false);
  const mine = idx.byProfile[String(profileId)] || [];
  const rows = applyFilters(mine, range, source).filter(
    (m) => m.kind === "killer" || m.mode === "killer"
  );

  let matches = 0;
  let wins = 0;
  let kills = 0;
  let hitsTotal = 0;
  let lastMatchAt = 0;

  const pid = String(profileId);

  const readFromSummary = (sum: any) => {
    if (!sum) return;

    // ✅ Ton format KillerPlay: summary.perPlayer[] / summary.detailedByPlayer
    const per = Array.isArray(sum?.perPlayer) ? sum.perPlayer : [];
    const pp =
      per.find((x: any) => String(x?.playerId || x?.profileId || x?.id || "") === pid) ||
      null;

    if (pp) {
      kills += N(pp.kills, 0);

      // "hitsTotal" best-effort : killerHits + hitsOnSelf (ou offensiveThrows si tu préfères)
      const ht =
        N(pp.killerHits, 0) +
        N(pp.hitsOnSelf, 0);

      if (ht) hitsTotal += ht;
      else hitsTotal += N(pp.totalThrows, 0); // fallback
      return;
    }

    const det = sum?.detailedByPlayer?.[pid];
    if (det) {
      kills += N(det.kills, 0);
      const ht2 = N(det.killerHits, 0) + N(det.hitsOnSelf, 0);
      if (ht2) hitsTotal += ht2;
      else hitsTotal += N(det.totalThrows, 0);
      return;
    }

    // ✅ fallback ultra-legacy si un jour tu ajoutes des maps killsByPlayer
    kills += N(sum?.killsByPlayer?.[pid] ?? sum?.kills?.[pid] ?? 0, 0);
    hitsTotal += N(sum?.hitsByPlayer?.[pid] ?? sum?.hitsTotalByPlayer?.[pid] ?? 0, 0);
  };

  for (const m of rows) {
    if (m.status !== "finished") continue;

    matches += 1;
    if (m.winnerId && String(m.winnerId) === pid) wins += 1;
    lastMatchAt = Math.max(lastMatchAt, m.updatedAt || m.createdAt || 0);

    readFromSummary(m.summary);

    // payloadObj éventuel (payload string décodé)
    const d = m.payloadObj || null;
    if (d) readFromSummary(d?.summary || d?.payload?.summary || d?.result || d?.stats || d?.payload?.stats || null);

    // payload objet direct (si présent)
    const rawPayload = (m.raw as any)?.payload;
    if (rawPayload && typeof rawPayload === "object") {
      readFromSummary(rawPayload?.summary || null);
    }
  }

  const winRate = matches > 0 ? Math.round((wins / matches) * 100) : 0;

  return {
    matches,
    wins,
    winRate,
    kills,
    hitsTotal,
    lastMatchAt: lastMatchAt || undefined,
  };
}

export async function getShanghaiProfileStats(profileId: string, range: RangeKey = "all", source: SourceKey = "all"): Promise<ShanghaiProfileStats> {
  const empty: ShanghaiProfileStats = { matches: 0, wins: 0, winRate: 0, bestScore: 0, hitsTotal: 0, lastMatchAt: undefined };
  if (!profileId) return empty;

  const idx = await buildStatsIndex(false);
  const mine = idx.byProfile[String(profileId)] || [];
  const rows = applyFilters(mine, range, source).filter((m) => m.kind === "shanghai" || m.mode === "shanghai");

  let matches = 0;
  let wins = 0;
  let bestScore = 0;
  let hitsTotal = 0;
  let lastMatchAt = 0;

  for (const m of rows) {
    if (m.status !== "finished") continue;

    matches += 1;
    if (m.winnerId && String(m.winnerId) === String(profileId)) wins += 1;
    lastMatchAt = Math.max(lastMatchAt, m.updatedAt || m.createdAt || 0);

    const s: any = m.summary || {};
    const pid = String(profileId);

    // best-effort
    bestScore = Math.max(bestScore, N(s?.bestScoreByPlayer?.[pid] ?? s?.scoreByPlayer?.[pid] ?? s?.scores?.[pid] ?? 0, 0));
    hitsTotal += N(s?.hitsByPlayer?.[pid] ?? s?.hitsTotalByPlayer?.[pid] ?? 0, 0);

    const d = m.payloadObj || null;
    if (d) {
      const ds = d?.summary || d?.payload?.summary || d?.stats || d?.payload?.stats || null;
      bestScore = Math.max(
        bestScore,
        N(ds?.bestScoreByPlayer?.[pid] ?? ds?.scoreByPlayer?.[pid] ?? ds?.scores?.[pid] ?? 0, 0)
      );
      hitsTotal += N(ds?.hitsByPlayer?.[pid] ?? ds?.hitsTotalByPlayer?.[pid] ?? 0, 0);
    }
  }

  const winRate = matches > 0 ? Math.round((wins / matches) * 100) : 0;
  return { matches, wins, winRate, bestScore, hitsTotal, lastMatchAt: lastMatchAt || undefined };
}

/* ============================================================
   GLOBAL + LEADERBOARDS
============================================================ */



export async function getBatardProfileStats(profileId: string, range: RangeKey = "all", source: SourceKey = "all"): Promise<BatardProfileStats> {
  const empty: BatardProfileStats = {
    games: 0,
    wins: 0,
    winRate: 0,
    darts: 0,
    avg3: 0,
    bestVisit: 0,
    bestCheckout: 0,
    points: 0,
    fails: 0,
    validHits: 0,
    advances: 0,
  };

  if (!profileId) return empty;

  const idx = await buildStatsIndex(false);
  const mine = idx.byProfile[String(profileId)] || [];
  const rows = applyFilters(mine, range, source).filter((m) => m.kind === "batard" || m.mode === "batard");

  let games = 0;
  let wins = 0;

  let darts = 0;
  let points = 0;

  let fails = 0;
  let validHits = 0;
  let advances = 0;

  let bestVisit = 0;

  for (const m of rows) {
    if (m.status !== "finished") continue;

    games += 1;
    if (m.winnerId && String(m.winnerId) === String(profileId)) wins += 1;

    const sum: any = m.summary || {};
    const pid = String(profileId);

    const dartsMap = sum.darts || sum.dartsByPlayer || {};
    const ptsMap = sum.pointsByPlayer || sum.points || {};
    const failsMap = sum.failsByPlayer || {};
    const hitsMap = sum.validHitsByPlayer || {};
    const advMap = sum.advancesByPlayer || {};
    const bestMap = sum.bestVisitByPlayer || {};

    darts += N(dartsMap?.[pid], 0);
    points += N(ptsMap?.[pid], 0);

    fails += N(failsMap?.[pid], 0);
    validHits += N(hitsMap?.[pid], 0);
    advances += N(advMap?.[pid], 0);

    bestVisit = Math.max(bestVisit, N(bestMap?.[pid], 0));
  }

  const avg3 = darts > 0 ? (points / darts) * 3 : 0;
  const winRate = games > 0 ? Math.round((wins / games) * 100) : 0;

  return {
    ...empty,
    games,
    wins,
    winRate,
    darts,
    points,
    avg3,
    bestVisit,
    bestCheckout: 0,
    fails,
    validHits,
    advances,
  };
}

export async function getGlobalStats(range: RangeKey = "all", source: SourceKey = "all"): Promise<GlobalStats> {
  const idx = await buildStatsIndex(false);
  const rows = applyFilters(idx.rows, range, source);

  let matches = 0;
  let finished = 0;
  let inProgress = 0;
  const byMode: Record<string, number> = {};

  for (const m of rows) {
    matches += 1;
    if (m.status === "finished") finished += 1;
    else inProgress += 1;

    const key = m.mode || m.kind || "unknown";
    byMode[key] = (byMode[key] || 0) + 1;
  }

  return { matches, finished, inProgress, byMode };
}

export async function getLeaderboards(args: {
  mode: LeaderboardMode;
  metric: LeaderboardMetric;
  range?: RangeKey;
  source?: SourceKey;
  minGames?: number;
}) {
  const { mode, metric, range = "all", source = "all", minGames = 1 } = args || ({} as any);
  const idx = await buildStatsIndex(false);

  // liste des profils présents dans index
  const profileIds = Object.keys(idx.byProfile || {});
  const rows: any[] = [];

  for (const pid of profileIds) {
    if (mode === "x01") {
      const s = await getX01ProfileStats(pid, range, source);
      if ((s.games || 0) < minGames) continue;

      const value =
        metric === "avg3" ? s.avg3 :
        metric === "winRate" ? s.winRate :
        metric === "wins" ? s.wins :
        metric === "games" ? s.games :
        metric === "bestVisit" ? s.bestVisit :
        metric === "bestCheckout" ? s.bestCheckout :
        metric === "h180" ? s.h180 :
        0;

      rows.push({ playerId: pid, value, stats: s });
    }

    if (mode === "cricket") {
      const s = await getCricketProfileStats2(pid, range, source);
      const games = N((s as any)?.matchesTotal ?? (s as any)?.matches ?? 0, 0);
      if (games < minGames) continue;

      // metric "precision" (à adapter selon ton CricketProfileStats réel)
      const precision =
        N((s as any)?.precision ?? (s as any)?.hitPct ?? 0, 0);

      const value =
        metric === "precision" ? precision :
        metric === "wins" ? N((s as any)?.wins ?? 0, 0) :
        metric === "games" ? games :
        0;

      rows.push({ playerId: pid, value, stats: s });
    }

    if (mode === "killer") {
      const s = await getKillerProfileStats(pid, range, source);
      if ((s.matches || 0) < minGames) continue;

      const value =
        metric === "winRate" ? s.winRate :
        metric === "wins" ? s.wins :
        metric === "games" ? s.matches :
        0;

      rows.push({ playerId: pid, value, stats: s });
    }

    if (mode === "shanghai") {
      const s = await getShanghaiProfileStats(pid, range, source);
      if ((s.matches || 0) < minGames) continue;

      const value =
        metric === "winRate" ? s.winRate :
        metric === "wins" ? s.wins :
        metric === "games" ? s.matches :
        0;

      rows.push({ playerId: pid, value, stats: s });
    }

    if (mode === "batard") {
      const s = await getBatardProfileStats(pid, range, source);
      if ((s.games || 0) < minGames) continue;

      const failsRate = (s.games > 0) ? (N(s.fails,0) / s.games) : 0;
      const validHitsRate = (s.darts > 0) ? (N(s.validHits,0) / s.darts) : 0;
      const advancesPerGame = (s.games > 0) ? (N(s.advances,0) / s.games) : 0;
      const pointsPerTurn = (s.games > 0) ? (N(s.points,0) / (N(s.darts,0) / 3 || 1)) : 0;

      const value =
        metric === "avg3" ? s.avg3 :
        metric === "winRate" ? s.winRate :
        metric === "wins" ? s.wins :
        metric === "games" ? s.games :
        metric === "bestVisit" ? s.bestVisit :
        metric === "failsRate" ? failsRate :
        metric === "validHitsRate" ? validHitsRate :
        metric === "advancesPerGame" ? advancesPerGame :
        metric === "pointsPerTurn" ? pointsPerTurn :
        0;

      rows.push({ playerId: pid, value, stats: s });
    }
  }

  rows.sort((a, b) => (b.value || 0) - (a.value || 0));
  return rows;
}

/* ============================================================
   X01 MULTI — agrégat Legs / Sets (compat)
============================================================ */

export type X01MultiModeCounters = {
  matchesWin: number;
  matchesTotal: number;
  legsWin: number;
  legsTotal: number;
  setsWin: number;
  setsTotal: number;
};

export type X01MultiLegsSets = {
  duo: X01MultiModeCounters;
  multi: X01MultiModeCounters;
  team: X01MultiModeCounters;
};

function createEmptyMultiCounters(): X01MultiModeCounters {
  return { matchesWin: 0, matchesTotal: 0, legsWin: 0, legsTotal: 0, setsWin: 0, setsTotal: 0 };
}
function createEmptyMultiLegsSets(): X01MultiLegsSets {
  return { duo: createEmptyMultiCounters(), multi: createEmptyMultiCounters(), team: createEmptyMultiCounters() };
}

/* ============================================================
   SNAPSHOTS SYNCHRONES — affichage immédiat des onglets détaillés
============================================================ */
const PROFILE_DETAIL_CACHE_VERSION = 2;
const CRICKET_PROFILE_CACHE_PREFIX = "dc_stats_cricket_profile_v2:";
const X01_LEGS_SETS_CACHE_PREFIX = "dc_stats_x01_legs_sets_v2:";
const PROFILE_DETAIL_CACHE_MAX_CHARS = 220_000;

function detailCacheKey(prefix: string, profileId: string): string {
  return `${prefix}${String(profileId || "").trim()}`;
}

function readProfileDetailCacheSync<T>(prefix: string, profileId: string): T | null {
  const pid = String(profileId || "").trim();
  if (!pid || typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(detailCacheKey(prefix, pid));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Number(parsed?.version) !== PROFILE_DETAIL_CACHE_VERSION || String(parsed?.profileId || "") !== pid) return null;
    return (parsed?.value ?? null) as T | null;
  } catch {
    return null;
  }
}

function writeProfileDetailCache<T>(prefix: string, profileId: string, value: T): void {
  const pid = String(profileId || "").trim();
  if (!pid || typeof localStorage === "undefined" || value == null) return;
  try {
    const raw = JSON.stringify({
      version: PROFILE_DETAIL_CACHE_VERSION,
      profileId: pid,
      updatedAt: Date.now(),
      value,
    });
    writeDerivedStatsCacheRaw(detailCacheKey(prefix, pid), raw, PROFILE_DETAIL_CACHE_MAX_CHARS);
  } catch {}
}

export function getCachedCricketProfileStatsSync(profileId: string): CricketProfileStats | null {
  return readProfileDetailCacheSync<CricketProfileStats>(CRICKET_PROFILE_CACHE_PREFIX, profileId);
}

export function getCachedX01MultiLegsSetsSync(profileId: string): X01MultiLegsSets | null {
  return readProfileDetailCacheSync<X01MultiLegsSets>(X01_LEGS_SETS_CACHE_PREFIX, profileId);
}

export function computeX01MultiLegsSetsForProfileFromMatches(profileId: string, matches: SavedMatch[]): X01MultiLegsSets {
  const out = createEmptyMultiLegsSets();
  if (!profileId || !Array.isArray(matches) || !matches.length) return out;

  for (const m of matches) {
    if (!m || safeLower((m as any).kind) !== "x01") continue;

    const payload: any = (m as any).payload || {};
    const cfg: any = payload.config || (m as any).config || {};
    const mode: string = payload.mode || payload.gameMode || cfg.gameMode || cfg.matchMode || "";

    if (!mode || mode === "x01_solo" || mode === "solo") continue;

    const players: any[] = (cfg && cfg.players) || (m as any).players || [];
    if (!players.length) continue;

    const me = players.find((p) => String(p.profileId || p.id || "") === String(profileId));
    if (!me) continue;

    const pid: string = String(me.id || profileId);

    const summary: any = (m as any).summary || payload.summary || {};
    const rankings: any[] = Array.isArray(summary.rankings) ? summary.rankings : [];

    let myLegs = 0, mySets = 0, totalLegs = 0, totalSets = 0;

    if (rankings.length) {
      for (const r of rankings) {
        const rLegs = Number(r.legsWon ?? r.legs ?? 0) || 0;
        const rSets = Number(r.setsWon ?? r.sets ?? 0) || 0;
        totalLegs += rLegs;
        totalSets += rSets;

        const rid = String(r.id ?? r.playerId ?? "");
        if (rid === pid) {
          myLegs = rLegs;
          mySets = rSets;
        }
      }
    } else {
      let legsMap: any = summary.legsWon || payload.legsWon || (payload.state && payload.state.legsWon);
      let setsMap: any = summary.setsWon || payload.setsWon || (payload.state && payload.state.setsWon);

      const isTeamsMode = mode === "x01_teams" || mode === "teams" || cfg.gameMode === "teams" || cfg.matchMode === "teams";
      let myTeamId = "";
      if (isTeamsMode && Array.isArray(cfg.teams)) {
        const myTeam = cfg.teams.find((t: any) => {
          const raw = Array.isArray(t?.players) ? t.players : Array.isArray(t?.playerIds) ? t.playerIds : [];
          return raw.map((x: any) => String(typeof x === "string" ? x : (x?.id || x?.playerId || x?.profileId || ""))).includes(String(pid));
        });
        myTeamId = myTeam ? String(myTeam.id || myTeam.name || "") : "";
        legsMap = summary.teamLegsWon || payload.teamLegsWon || (payload.state && payload.state.teamLegsWon) || legsMap;
        setsMap = summary.teamSetsWon || payload.teamSetsWon || (payload.state && payload.state.teamSetsWon) || setsMap;
      }

      if (legsMap && typeof legsMap === "object") {
        for (const [k, v] of Object.entries(legsMap)) {
          const val = Number(v) || 0;
          totalLegs += val;
          if (String(k) === (myTeamId || pid)) myLegs = val;
        }
      }
      if (setsMap && typeof setsMap === "object") {
        for (const [k, v] of Object.entries(setsMap)) {
          const val = Number(v) || 0;
          totalSets += val;
          if (String(k) === (myTeamId || pid)) mySets = val;
        }
      }
    }

    let bucketKey: keyof X01MultiLegsSets;
    if (mode === "x01_teams" || mode === "teams" || cfg.gameMode === "teams" || cfg.matchMode === "teams") bucketKey = "team";
    else bucketKey = players.length <= 2 ? "duo" : "multi";

    const bucket = out[bucketKey];
    bucket.matchesTotal += 1;
    if (bucketKey === "team") {
      bucket.matchesWin += myLegs > 0 || mySets > 0 ? 1 : 0;
    } else if ((m as any).winnerId && String((m as any).winnerId) === pid) bucket.matchesWin += 1;

    bucket.legsWin += myLegs;
    bucket.legsTotal += totalLegs;
    bucket.setsWin += mySets;
    bucket.setsTotal += totalSets;
  }

  return out;
}

/* ============================================================
   bumpBasicProfileStats — sécurité quota (évite crash)
============================================================ */

export function bumpBasicProfileStats(update: {
  playerId: string;
  darts: number;
  totalScore: number;
  bestVisit: number;
  bestCheckout: number;
  wins: number;
  games: number;
}) {
  try {
    if (!update.playerId) return;
    const bag: Record<string, QuickStatsEntry> = { ...(__quickStatsBag || {}) };

    const prev: QuickStatsEntry =
      bag[update.playerId] || {
        games: 0,
        darts: 0,
        avg3: 0,
        bestVisit: 0,
        bestCheckout: 0,
        wins: 0,
        winRate: 0,
        points: 0,
        totalScore: 0,
      };

    const prevTotal = N(prev.totalScore ?? prev.points ?? 0, 0);
    const darts = N(prev.darts, 0) + N(update.darts, 0);
    const totalScore = prevTotal + N(update.totalScore, 0);
    const games = N(prev.games, 0) + N(update.games, 0);
    const wins = N(prev.wins, 0) + N(update.wins, 0);
    const avg3 = darts > 0 ? (totalScore * 3) / darts : 0;
    const winRate = games > 0 ? (wins / games) * 100 : 0;

    bag[update.playerId] = {
      games,
      darts,
      avg3,
      bestVisit: Math.max(N(prev.bestVisit, 0), N(update.bestVisit, 0)),
      bestCheckout: Math.max(N(prev.bestCheckout, 0), N(update.bestCheckout, 0)),
      wins,
      winRate,
      totalScore,
      points: totalScore,
    };

    __quickStatsBag = bag;
  } catch {
    // silencieux
  }
}

/* ============================================================
   StatsBridge — compat legacy (inchangé dans l'esprit)
============================================================ */

type LegacyMaps = {
  order: string[];
  winnerId: string | null;

  remaining: Record<string, number>;
  darts: Record<string, number>;
  visits: Record<string, number>;
  points: Record<string, number>;
  avg3: Record<string, number>;
  bestVisit: Record<string, number>;
  bestCheckout: Record<string, number>;

  h60: Record<string, number>;
  h100: Record<string, number>;
  h140: Record<string, number>;
  h180: Record<string, number>;

  miss: Record<string, number>;
  missPct: Record<string, number>;

  bust: Record<string, number>;
  bustPct: Record<string, number>;

  dbull: Record<string, number>;
  dbullPct: Record<string, number>;

  doubles: Record<string, number>;
  triples: Record<string, number>;
  bulls: Record<string, number>;
};

function newMap<T = number>(players: PlayerLite[], v: T | number = 0): Record<string, T> {
  const m: Record<string, any> = {};
  for (const p of players) m[p.id] = v;
  return m as Record<string, T>;
}

export const StatsBridge = {
  makeLeg(visits: Visit[], players: PlayerLite[], winnerId: string | null) {
    const darts = newMap<number>(players, 0);
    const visitsCount = newMap<number>(players, 0);
    const points = newMap<number>(players, 0);
    const remaining = newMap<number>(players, 0);

    const bestVisit = newMap<number>(players, 0);
    const bestCheckout = newMap<number>(players, 0);

    const h60 = newMap<number>(players, 0);
    const h100 = newMap<number>(players, 0);
    const h140 = newMap<number>(players, 0);
    const h180 = newMap<number>(players, 0);

    const miss = newMap<number>(players, 0);
    const bust = newMap<number>(players, 0);
    const dbull = newMap<number>(players, 0);

    const doubles = newMap<number>(players, 0);
    const triples = newMap<number>(players, 0);
    const bulls = newMap<number>(players, 0);

    for (const v of visits || []) {
      const pid = v.p;
      const segs = Array.isArray(v.segments) ? v.segments : [];
      const visitPoints = N(v.score, 0);

      visitsCount[pid] = (visitsCount[pid] || 0) + 1;
      darts[pid] = (darts[pid] || 0) + (segs.length || 0);
      points[pid] = (points[pid] || 0) + visitPoints;

      if (v.remainingAfter != null) remaining[pid] = N(v.remainingAfter, remaining[pid] || 0);

      bestVisit[pid] = Math.max(bestVisit[pid] || 0, visitPoints);

      if ((v.isCheckout || v.finish || v.isFinish) && segs.length) {
        bestCheckout[pid] = Math.max(bestCheckout[pid] || 0, visitPoints);
      }

      // Power scoring = tranches EXCLUSIVES par volée :
      // 60+ = 60..99, 100+ = 100..139, 140+ = 140..179, 180 = 180 exact.
      if (visitPoints === 180) h180[pid] += 1;
      else if (visitPoints >= 140) h140[pid] += 1;
      else if (visitPoints >= 100) h100[pid] += 1;
      else if (visitPoints >= 60) h60[pid] += 1;

      bust[pid] += v.bust ? 1 : 0;

      for (const s of segs) {
        if ((s.v || 0) === 0) miss[pid] += 1;
        if (s.v === 25 && s.mult === 2) dbull[pid] += 1;

        // DB = doubles 1..20 uniquement. DBULL est compté dans sa propre colonne.
        if (s.v !== 25 && s.mult === 2) doubles[pid] += 1;
        if (s.v !== 25 && s.mult === 3) triples[pid] += 1;
        if (s.v === 25 && s.mult === 1) bulls[pid] += 1;
      }
    }

    const avg3 = newMap<number>(players, 0);
    const missPct = newMap<number>(players, 0);
    const bustPct = newMap<number>(players, 0);
    const dbullPct = newMap<number>(players, 0);

    for (const p of players) {
      const pid = p.id;
      const d = darts[pid] || 0;
      const pts = points[pid] || 0;

      avg3[pid] = d > 0 ? Math.round(((pts / d) * 3) * 100) / 100 : 0;
      missPct[pid] = pct(miss[pid] || 0, d);
      dbullPct[pid] = pct(dbull[pid] || 0, d);
      bustPct[pid] = pct(bust[pid] || 0, visitsCount[pid] || 0);
    }

    const order = [...players]
      .sort((a, b) => {
        const ar = remaining[a.id] ?? Number.MAX_SAFE_INTEGER;
        const br = remaining[b.id] ?? Number.MAX_SAFE_INTEGER;
        if (ar === 0 && br !== 0) return -1;
        if (ar !== 0 && br === 0) return 1;
        if (ar !== br) return ar - br;
        return (avg3[b.id] ?? 0) - (avg3[a.id] ?? 0);
      })
      .map((p) => p.id);

    const legacy: LegacyMaps = {
      order,
      winnerId: winnerId ?? (order[0] ?? null),

      remaining,
      darts,
      visits: visitsCount,
      points,
      avg3,
      bestVisit,
      bestCheckout,

      h60,
      h100,
      h140,
      h180,

      miss,
      missPct,

      bust,
      bustPct,

      dbull,
      dbullPct,

      doubles,
      triples,
      bulls,
    };

    const leg = {
      winnerId: legacy.winnerId,
      perPlayer: players.map((p) => {
        const pid = p.id;
        return {
          playerId: pid,
          darts: darts[pid] || 0,
          points: points[pid] || 0,
          avg3: avg3[pid] || 0,
          bestVisit: bestVisit[pid] || 0,
          bestCheckout: bestCheckout[pid] || 0,
          h60: h60[pid] || 0,
          h100: h100[pid] || 0,
          h140: h140[pid] || 0,
          h180: h180[pid] || 0,
          miss: miss[pid] || 0,
          bust: bust[pid] || 0,
          dbull: dbull[pid] || 0,
        };
      }),
    };

    return { leg, legacy };
  },

  async commitLegAndAccumulate(_leg: any, legacy: LegacyMaps) {
    try {
      const bag: Record<string, QuickStatsEntry> = { ...(__quickStatsBag || {}) };

      const pids = Object.keys(legacy?.darts || {});
      const winnerId = legacy?.winnerId || null;

      for (const pid of pids) {
        const s: QuickStatsEntry =
          bag[pid] ??
          ({
            games: 0,
            darts: 0,
            avg3: 0,
            bestVisit: 0,
            bestCheckout: 0,
            wins: 0,
            winRate: 0,
            points: 0,
            totalScore: 0,
          } as QuickStatsEntry);

        s.games += 1;

        const d = N(legacy.darts[pid], 0);
        const a3 = N(legacy.avg3[pid], 0);
        const ptsApprox = d > 0 ? (a3 / 3) * d : 0;

        s.darts += d;
        const prevTotal = N(s.totalScore ?? s.points ?? 0, 0);
        const totalScore = prevTotal + ptsApprox;
        s.totalScore = totalScore;
        s.points = totalScore;

        s.avg3 = s.darts > 0 ? (totalScore / s.darts) * 3 : 0;

        s.bestVisit = Math.max(N(s.bestVisit, 0), N(legacy.bestVisit[pid], 0));
        s.bestCheckout = Math.max(N(s.bestCheckout, 0), N(legacy.bestCheckout[pid], 0));

        if (Array.isArray((legacy as any).winnerIds) ? (legacy as any).winnerIds.includes(pid) : winnerId && winnerId === pid) s.wins += 1;

        bag[pid] = s;
      }

      __quickStatsBag = bag;
    } catch {
      // silence
    }
  },

  makeMatch(legs: any[], players: PlayerLite[], matchId: string, kind: string) {
    const perPid: Record<string, any> = Object.fromEntries(
      players.map((p) => [
        p.id,
        { playerId: p.id, darts: 0, points: 0, bestVisit: 0, bestCheckout: 0, h60: 0, h100: 0, h140: 0, h180: 0 },
      ])
    );

    let winnerId: string | null = null;

    for (const leg of legs || []) {
      if (!winnerId && leg?.winnerId) winnerId = leg.winnerId;
      for (const pp of leg?.perPlayer || []) {
        const acc = perPid[pp.playerId];
        if (!acc) continue;

        acc.darts += N(pp.darts, 0);
        acc.points += N(pp.points, 0);
        acc.bestVisit = Math.max(acc.bestVisit, N(pp.bestVisit, 0));
        acc.bestCheckout = Math.max(acc.bestCheckout, N(pp.bestCheckout, 0));
        acc.h60 += N(pp.h60, 0);
        acc.h100 += N(pp.h100, 0);
        acc.h140 += N(pp.h140, 0);
        acc.h180 += N(pp.h180, 0);
      }
    }

    const perPlayer = players.map((p) => {
      const acc = perPid[p.id];
      const avg3 = acc.darts > 0 ? (acc.points / acc.darts) * 3 : 0;
      return {
        playerId: p.id,
        name: p.name || "",
        darts: acc.darts,
        avg3: Math.round(avg3 * 100) / 100,
        bestVisit: acc.bestVisit,
        bestCheckout: acc.bestCheckout,
        h60: acc.h60,
        h100: acc.h100,
        h140: acc.h140,
        h180: acc.h180,
        win: !!winnerId && winnerId === p.id,
      };
    });

    return { id: matchId, kind, createdAt: nowTs(), winnerId: winnerId ?? null, perPlayer };
  },

  async commitMatchAndSave(summary: any, extra?: any) {
    try {
      const allKey = "dc-matches";
      const raw = localStorage.getItem(allKey);
      const arr: any[] = raw ? JSON.parse(raw) : [];
      arr.unshift({ summary, extra, ts: nowTs() });
      while (arr.length > 200) arr.pop();
      try {
        localStorage.setItem(allKey, JSON.stringify(arr));
      } catch {}

      void hydrateQuickStatsBagFromIndex(true).catch(() => {});
    } catch {
      // silence
    }
  },

  getBasicProfileStats(profileId: string): BasicProfileStats {
    try {
      void ensureQuickStatsBoot();
      const bag = __quickStatsBag || {};
      const s = bag[profileId] || null;

      if (!s) return { games: 0, darts: 0, avg3: 0, bestVisit: 0, bestCheckout: 0, wins: 0 };

      const games = N(s.games ?? s.matches, 0);
      const darts = N(s.darts, 0);
      const totalScore = N(s.totalScore ?? s.points ?? 0, 0);

      let avg3 = N(s.avg3, 0);
      if (!avg3 && darts > 0 && totalScore > 0) avg3 = (totalScore * 3) / darts;

      return {
        games,
        darts,
        avg3,
        bestVisit: N(s.bestVisit, 0),
        bestCheckout: N(s.bestCheckout, 0),
        wins: N(s.wins, 0),
        winRate: (s as any).winRate,
      };
    } catch {
      return { games: 0, darts: 0, avg3: 0, bestVisit: 0, bestCheckout: 0, wins: 0 };
    }
  },

  getMergedProfilesStats(profiles: PlayerLite[]) {
    const out: Record<string, BasicProfileStats> = {};
    for (const p of profiles || []) out[p.id] = this.getBasicProfileStats(p.id);
    return out;
  },

  getProfileQuickStats(profileId: string) {
    return this.getBasicProfileStats(profileId);
  },

  async getBasicProfileStatsAsync(profileId: string): Promise<BasicProfileStats> {
    // HOME FAST PATH : le Stats Index central est reconstruit juste après History.
    // Sur Android, l'utiliser en priorité évite de réhydrater 50+ matchs uniquement
    // pour le premier écran. Si le profil exact n'existe pas dans l'index, on garde
    // le chemin détaillé historique ci-dessous.
    try {
      const bag = await hydrateQuickStatsBagFromIndex(false);
      const quick = bag?.[String(profileId || "")];
      if (quick && Number(quick.games || 0) > 0) {
        return {
          games: Number(quick.games || 0), wins: Number(quick.wins || 0), winRate: Number(quick.winRate || 0),
          darts: Number(quick.darts || 0), avg3: Number(quick.avg3 || 0), bestVisit: Number(quick.bestVisit || 0),
          bestCheckout: Number(quick.bestCheckout || 0), coTotal: 0,
        };
      }
    } catch {}
    // SOURCE UNIQUE détaillée : fallback History pour profils non encore indexés.
    const x01 = await getX01ProfileStats(profileId, "all", "all");
    return {
      games: x01.games,
      wins: x01.wins,
      winRate: x01.winRate,
      darts: x01.darts,
      avg3: x01.avg3,
      bestVisit: x01.bestVisit,
      bestCheckout: x01.bestCheckout,
      coTotal: 0,
    };
  },

  async getCricketProfileStats(profileId: string): Promise<CricketProfileStats> {
    return getCricketProfileStats2(profileId, "all", "all");
  },

  async getX01MultiLegsSetsForProfile(profileId: string): Promise<X01MultiLegsSets> {
    if (!profileId) return createEmptyMultiLegsSets();
    try {
      const rows = ((await (History as any).listFinished?.()) ?? (await History.list())) as SavedMatch[];
      const allRows = (Array.isArray(rows) ? rows : []).filter((row: any) => !isQuickPartyRecord(row));
      const fullRows: SavedMatch[] = [];
      const chunkSize = 16;
      for (let offset = 0; offset < allRows.length; offset += chunkSize) {
        const chunk = allRows.slice(offset, offset + chunkSize);
        const hydrated = await Promise.all(chunk.map(async (m: any) => {
          try {
            const id = String(m?.matchId ?? m?.id ?? "").trim();
            return id ? ((await (History as any).get?.(id)) || m) : m;
          } catch { return m; }
        }));
        fullRows.push(...hydrated);
        if (offset + chunkSize < allRows.length) await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
      const matches = fullRows.filter((m) => safeLower((m as any).kind) === "x01");
      const result = computeX01MultiLegsSetsForProfileFromMatches(profileId, matches as SavedMatch[]);
      writeProfileDetailCache(X01_LEGS_SETS_CACHE_PREFIX, profileId, result);
      return result;
    } catch {
      return getCachedX01MultiLegsSetsSync(profileId) || createEmptyMultiLegsSets();
    }
  },
};

/* ============================================================
   Alias exports (compat import { ... })
============================================================ */

export const getBasicProfileStats = (profileId: string) => StatsBridge.getBasicProfileStats(profileId);
export const getMergedProfilesStats = (profiles: PlayerLite[]) => StatsBridge.getMergedProfilesStats(profiles);
export const getProfileQuickStats = (profileId: string) => StatsBridge.getProfileQuickStats(profileId);
export const getBasicProfileStatsAsync = (profileId: string) => StatsBridge.getBasicProfileStatsAsync(profileId);

// ✅ Legacy name mais maintenant alimenté par l'index
export const getCricketProfileStats = (profileId: string) => StatsBridge.getCricketProfileStats(profileId);

// ✅ X01 multi
export const getX01MultiLegsSetsForProfile = (profileId: string) => StatsBridge.getX01MultiLegsSetsForProfile(profileId);

export async function prewarmProfileDetailStats(profileId: string): Promise<void> {
  const pid = String(profileId || "").trim();
  if (!pid) return;
  await getCricketProfileStats2(pid, "all", "all").catch(() => undefined);
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  await StatsBridge.getX01MultiLegsSetsForProfile(pid).catch(() => undefined);
}
