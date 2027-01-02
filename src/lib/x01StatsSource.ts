import {normalizeX01HistoryRecord} from "./normalizeX01HistoryRecord";
import type {X01AllDoubleStats} from "./x01FloatingStats";
import {isTrainingX01EvidenceRecord} from "./x01StatEvidence";
// @ts-nocheck
import {knownX01Count,knownX01Number,x01ScoringEvidence,x01CheckoutEvidence,aggregateX01CheckoutEvidence} from "./x01StatEvidence";
import {listIdentityIdsForCanonicalProfile} from "../data/identityAliases";
import {getQuickProfileLinks} from "./x01IdentityResolver";
import { uniqueX01Rows,x01ArchiveKeys,x01ArchiveQuality } from "./x01StatsDedup";
import { recoverSharedTeamVisits } from "./x01TeamReplay";
import { readX01HistoryTvStats } from "./x01HistoryTvStats";
import { isX01Finishable } from "./x01FloatingStats";
import { History } from "./history";
import { loadStore } from "./storage";
import { isOnlineStatsExcluded } from "./onlineStatsExclusions";
import {
  getX01StatsContext,
  x01ContextMatchesFilter,
  type X01StartScoreKey,
  type X01VariantKey,
  type X01VictoryModeKey,
  type X01InModeKey,
  type X01OutModeKey,
  type X01StatsContextFilter,
} from "./x01StatsContext";

export type X01Scope = "local" | "online" | "training";
export type X01PlayerSample = {
  id: string;
  matchId: string;
  createdAt: number;
  scope: X01Scope;
  playerId: string;
  playerName: string;
  winnerId?: string | null;
  winnerName?: string | null;
  matchesPlayed: number;
  matchesWon: number;
  legsWon: number;
  setsWon: number;
  darts: number;
  totalScore: number;
  avg3: number;
  bestVisit: number;
  bestCheckout: number;
  best9Score: number;
  scorePerVisit: number[];
  h50: number;
  h60: number;
  h80: number;
  h100: number;
  h120: number;
  h140: number;
  h180: number;
  miss: number;
  singleHits: number;
  doubleHits: number;
  tripleHits: number;
  bull25: number;
  bull50: number;
  bust: number;
  coAttempts: number;
  coSuccess: number;
  coAttemptsKnown?: boolean;
  coSuccessKnown?: boolean;
  aimed?: X01AllDoubleStats;
  aimedIncomplete?: boolean;
  scoringEstimated?: boolean;
  scoringPairKnown?: boolean;
  checkoutRate?: number|null;
  checkoutUnknown?: number;

  // Contexte X01 pour filtrer correctement les stats
  // 301/501/701/901/1001 + Solo/Duo/Multi/Team + BO/First To
  x01StartScore?: X01StartScoreKey | null;
  x01Variant?: X01VariantKey;
  matchVictoryMode?: X01VictoryModeKey;
  x01InMode?: X01InModeKey;
  x01OutMode?: X01OutModeKey;
  matchFormat?: any;
};

export type X01Agg = {
  count: number;
  matchesPlayed: number;
  matchesWon: number;
  legsWon: number;
  setsWon: number;
  darts: number;
  totalScore: number;
  avg3: number;
  bestVisit: number;
  bestCheckout: number;
  best9Score: number;
  h50: number;
  h60: number;
  h80: number;
  h100: number;
  h120: number;
  h140: number;
  h180: number;
  miss: number;
  singleHits: number;
  doubleHits: number;
  tripleHits: number;
  bull25: number;
  bull50: number;
  bust: number;
  coAttempts: number;
  coSuccess: number;
  coAttemptsKnown?: boolean;
  coSuccessKnown?: boolean;
  scoringEstimated?: boolean;
  scoringPairKnown?: boolean;
  checkoutRate?: number|null;
  checkoutUnknown?: number;

  // Contexte X01 pour filtrer correctement les stats
  // 301/501/701/901/1001 + Solo/Duo/Multi/Team + BO/First To
  x01StartScore?: X01StartScoreKey | null;
  x01Variant?: X01VariantKey;
  matchVictoryMode?: X01VictoryModeKey;
  x01InMode?: X01InModeKey;
  x01OutMode?: X01OutModeKey;
  matchFormat?: any;
};

const num = (v: any, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

function walkObjects(root: any, maxDepth = 5): any[] {
  const out: any[] = [];
  const seen = new WeakSet<object>();
  const walk = (x: any, depth: number) => {
    if (!x || typeof x !== "object" || Array.isArray(x) || depth > maxDepth) return;
    if (seen.has(x)) return;
    seen.add(x);
    out.push(x);
    for (const key of ["payload", "summary", "state", "state_json", "finalState", "data", "resume", "compact", "d", "s", "config", "game", "stats", "meta"]) {
      const v = x?.[key];
      if (v && typeof v === "object" && !Array.isArray(v)) walk(v, depth + 1);
    }
  };
  walk(root, 0);
  return out;
}

function deepStringBag(root: any): string {
  const vals: string[] = [];
  for (const obj of walkObjects(root, 5)) {
    for (const [k, v] of Object.entries(obj)) {
      const lk = String(k).toLowerCase();
      if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
        if (/mode|kind|source|online|lobby|room|sport|variant|status|type|game|start/.test(lk)) vals.push(String(v));
      }
    }
  }
  return vals.map((v) => String(v ?? "").trim().toLowerCase()).filter(Boolean).join("|");
}

function deepFirst(root: any, keys: string[]): any {
  const want = new Set(keys.map((k) => k.toLowerCase()));
  for (const obj of walkObjects(root, 5)) {
    for (const [k, v] of Object.entries(obj)) {
      if (want.has(String(k).toLowerCase()) && v !== undefined && v !== null && v !== "") return v;
    }
  }
  return undefined;
}

function looksLikeStatsMap(x: any): boolean {
  if (!x || typeof x !== "object" || Array.isArray(x)) return false;
  const vals = Object.values(x);
  if (!vals.length) return false;
  return vals.some((v: any) => v && typeof v === "object" && (
    "darts" in v || "dt" in v || "dartsThrown" in v || "totalScore" in v || "totalscore" in v || "hits" in v || "scorePerVisit" in v || "scorepervisit" in v
  ));
}

export function normText(v: any): string {
  return String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .trim();
}

export function idLooseMatch(a: any, b: any): boolean {
  const aa = String(a ?? "").trim();
  const bb = String(b ?? "").trim();
  if (!aa || !bb) return false;
  if (aa === bb) return true;
  if (aa.length >= 14 && bb.length >= 14 && (aa.startsWith(bb) || bb.startsWith(aa))) return true;
  return false;
}

export function profileMatchesPlayer(profile: any, playerLike: any, key?: any): boolean {
  if (!profile) return false;
  const direct=[profile.id,profile.profileId,profile.playerId,profile.uid,profile._id].filter(Boolean).map(String);
  const ids=new Set(direct.flatMap(id=>[id,...listIdentityIdsForCanonicalProfile(id)]).map(String));
  const candidates=[playerLike?.id,playerLike?.profileId,playerLike?.playerId,playerLike?.pid,playerLike?.uid,playerLike?._id,key].filter(Boolean).map(String);
  // No prefix or name inference for a persisted profile.
  if(ids.size)return candidates.some(id=>ids.has(id));
  const pNames=[profile.name,profile.displayName,profile.nickname,profile.surname].map(normText).filter(Boolean);
  return !candidates.length&&pNames.includes(normText(playerLike?.name??playerLike?.playerName??playerLike?.displayName));
}

export function collectPlayers(rec: any): any[] {
  // Un match restauré/compact peut avoir `players` = simple annuaire (id/name/avatar)
  // et les VRAIES stats dans ranking/finalRanking/standings. On fusionne donc toutes
  // les représentations du même joueur au lieu de garder la première ligne rencontrée.
  const byKey = new Map<string, any>();
  const mergeOne = (row: any) => {
    if (!row || typeof row !== "object") return;
    const id = String(row?.id ?? row?.profileId ?? row?.playerId ?? row?.pid ?? row?.uid ?? "").trim();
    const name = String(row?.name ?? row?.playerName ?? row?.displayName ?? "").trim();
    const key = id ? `id:${id}` : name ? `name:${normText(name)}` : "";
    if (!key) return;
    byKey.set(key, { ...(byKey.get(key) || {}), ...row });
  };
  const push = (arr: any) => { if (Array.isArray(arr)) arr.forEach(mergeOne); };
  for (const obj of walkObjects(rec, 6)) {
    for (const key of [
      "players", "rankings", "ranking", "finalRanking", "multiRanking",
      "classification", "standings", "leaderboard", "playersRanking", "perPlayer",
    ]) push(obj?.[key]);
    if (obj?.pn && Array.isArray(obj?.p)) {
      push(Object.entries(obj.pn).map(([i, name]) => ({ id: obj.p?.[Number(i)], name })));
    }
  }
  return Array.from(byKey.values());
}

function metricMapValueForPlayer(rec: any, mapKeys: string[], playerId: string, playerName: string): number {
  const wanted = new Set(mapKeys.map((k) => String(k).toLowerCase()));
  const pid = String(playerId || "").trim();
  const pname = normText(playerName);
  for (const obj of walkObjects(rec, 6)) {
    for (const [key, map] of Object.entries(obj || {})) {
      if (!wanted.has(String(key).toLowerCase()) || !map || typeof map !== "object" || Array.isArray(map)) continue;
      if (pid && Object.prototype.hasOwnProperty.call(map, pid)) {
        const n = Number((map as any)[pid]);
        if (Number.isFinite(n)) return n;
      }
      for (const [k, v] of Object.entries(map as any)) {
        const keyText = String(k);
        if ((pid && keyText === pid) || (!pid && pname && normText(keyText) === pname)) {
          const n = Number(v);
          if (Number.isFinite(n)) return n;
        }
      }
    }
  }
  return 0;
}

export function findProfileForPlayer(profiles: any[], playerLike: any, key?: any): any | null {
  for (const p of profiles || []) if (profileMatchesPlayer(p, playerLike, key)) return p;
  return null;
}

export function isX01Record(rec: any): boolean {
  const bag = deepStringBag(rec);
  if (/x01|x01v3|x01_online|training_x01|training-x01/.test(bag)) return true;
  const startScore = deepFirst(rec, ["startScore", "startscore", "x01StartScore"]);
  const n = num(startScore);
  return [301, 501, 701, 901, 1001].includes(n);
}

export function isTrainingRecord(rec: any): boolean {
  if(isTrainingX01EvidenceRecord(rec))return true;
  const bag = deepStringBag(rec);
  return bag.includes("training_x01") || bag.includes("training-x01") || bag.includes("trainingx01");
}

export function isOnlineRecord(rec: any): boolean {
  for (const obj of walkObjects(rec, 5)) {
    if (obj?.online === true || obj?.isOnline === true || obj?.onlineV10 === true || obj?.onlineMatch === true) return true;
    const code = obj?.lobbyCode ?? obj?.onlineLobbyCode ?? obj?.lobbyId ?? obj?.roomCode ?? obj?.roomId ?? obj?.code;
    if (code && String(code).trim().length >= 3) return true;
  }
  const bag = deepStringBag(rec);
  return /online|nas-online|x01_online|online_lobby|online-match|onlinematch/.test(bag);
}



function scoreOfDart(d: any): number {
  const seg = num(d?.segment, num(d?.v, num(d?.value, 0)));
  const mult = num(d?.multiplier, num(d?.mult, num(d?.m, 1))) || 1;
  if (d?.isMiss || d?.ismiss || seg === 0 || String(d?.code || "").toUpperCase() === "MISS") return 0;
  if (seg === 25 && mult === 2) return 50;
  if (seg === 25) return 25;
  return seg * mult;
}

function findReplayDarts(root: any): any[] {
  for (const obj of walkObjects(root, 6)) {
    for (const key of ["__x01OnlineDarts", "replayDarts", "dartsDetail", "dartsdetail", "darts"]) {
      const arr = obj?.[key];
      if (Array.isArray(arr) && arr.some((d: any) => d && typeof d === "object" && ("playerId" in d || "pid" in d || "profileId" in d))) return arr;
    }
  }
  return [];
}

function buildStatsMapFromReplay(rec: any): any | null {
  const darts = findReplayDarts(rec);
  if (!darts.length) return null;
  const out: Record<string, any> = {};
  const visitAcc: Record<string, { n: number; sum: number }> = {};
  const finishVisit = (pid: string) => {
    const acc = visitAcc[pid];
    if (!acc || acc.n <= 0) return;
    out[pid].scorePerVisit.push(acc.sum);
    out[pid].bestVisit = Math.max(out[pid].bestVisit, acc.sum);
    visitAcc[pid] = { n: 0, sum: 0 };
  };
  for (const d of darts) {
    const pid = String(d?.playerId ?? d?.pid ?? d?.profileId ?? d?.id ?? "").trim();
    if (!pid) continue;
    if (!out[pid]) out[pid] = { darts: 0, totalScore: 0, bestVisit: 0, hits: { S: 0, D: 0, T: 0, M: 0, Bull: 0, DBull: 0 }, scorePerVisit: [], miss: 0, bust: 0 };
    if (!visitAcc[pid]) visitAcc[pid] = { n: 0, sum: 0 };
    const seg = num(d?.segment, num(d?.v, num(d?.value, 0)));
    const mult = num(d?.multiplier, num(d?.mult, num(d?.m, 1))) || 1;
    const sc = scoreOfDart(d);
    out[pid].darts += 1;
    out[pid].totalScore += sc;
    if (d?.isBust || d?.isbust || d?.bust) out[pid].bust += 1;
    if (sc <= 0 || seg === 0 || d?.isMiss || d?.ismiss) { out[pid].hits.M += 1; out[pid].miss += 1; }
    else if (seg === 25 && mult === 2) out[pid].hits.DBull += 1;
    else if (seg === 25) out[pid].hits.Bull += 1;
    else if (mult === 3) out[pid].hits.T += 1;
    else if (mult === 2) out[pid].hits.D += 1;
    else out[pid].hits.S += 1;
    visitAcc[pid].n += 1;
    visitAcc[pid].sum += sc;
    if (visitAcc[pid].n >= 3 || d?.endsVisit || d?.visitEnd) finishVisit(pid);
  }
  Object.keys(visitAcc).forEach(finishVisit);
  for (const [pid, st] of Object.entries(out)) {
    const thresholds = countVisitsFromScores((st as any).scorePerVisit);
    Object.assign(st as any, thresholds);
    (st as any).avg3 = (st as any).darts > 0 ? ((st as any).totalScore / (st as any).darts) * 3 : 0;
  }
  return out;
}

function mapsFromRec(rec: any): any[] {
  const out: any[] = [];
  const add = (x: any) => { if (looksLikeStatsMap(x)) out.push(x); };
  add(buildStatsMapFromReplay(rec));
  for (const obj of walkObjects(rec, 5)) {
    add(obj?.detailedByPlayer);
    add(obj?.detailedbyplayer);
    add(obj?.perPlayer && Array.isArray(obj.perPlayer) ? Object.fromEntries(obj.perPlayer.map((p: any, i: number) => [String(p?.id ?? p?.profileId ?? p?.playerId ?? p?.name ?? i), p])) : null);
    add(obj?.liveStatsByPlayer);
    add(obj?.livestatsbyplayer);
    add(obj?.players && !Array.isArray(obj.players) ? obj.players : null);
  }
  return out;
}

function playerMetaForKey(rec: any, key: string): any {
  const players = collectPlayers(rec);
  return players.find((p) => idLooseMatch(p?.id ?? p?.profileId ?? p?.playerId, key)) || null;
}

export function findStatsForProfile(rec: any, profile: any): { key: string; stats: any; player: any } | null {
  const linked=getQuickProfileLinks(rec);
  const match=(row:any,key?:string)=>profileMatchesPlayer(profile,row,key)||[key,row?.id,row?.playerId,row?.temporaryPlayerId].some(k=>k&&linked[k]&&profileMatchesPlayer(profile,{id:linked[k]}));
  const maps = mapsFromRec(rec);
  for (const map of maps) {
    for (const [key, stats] of Object.entries(map)) {
      const meta = playerMetaForKey(rec, key) || stats;
      if (match({ ...meta, ...(stats as any) }, key)) return { key, stats, player: meta };
    }
  }
  const players = collectPlayers(rec);
  const p = players.find((pl) => match(pl));
  if (p) {
    const fallbackStats = (rec?.stats && typeof rec.stats === "object") ? rec.stats : (rec?.payload?.stats && typeof rec.payload.stats === "object") ? rec.payload.stats : {};
    return { key: String(p.id ?? p.profileId ?? p.playerId ?? p.name), stats: { ...(players.length===1?fallbackStats:{}), ...p }, player: p };
  }
  return null;
}

export function findStatsForPlayer(rec: any, player: any): { key: string; stats: any; player: any } | null {
  const fakeProfile = { id: player?.id ?? player?.profileId ?? player?.playerId, name: player?.name ?? player?.playerName ?? player?.displayName };
  return findStatsForProfile(rec, fakeProfile);
}

function hitsObj(stats: any): any {
  return stats?.hits || stats?.precision || stats?.details || stats?.breakdown || {};
}

function bySeg(stats: any): any {
  return stats?.hitsBySegment || stats?.hitsbysegment || stats?.bySegment || stats?.bysegment || {};
}

function countVisitsFromScores(scores: any): Record<string, number> {
  const out: Record<string, number> = { h50: 0, h60: 0, h80: 0, h100: 0, h120: 0, h140: 0, h180: 0 };
  const arr = Array.isArray(scores) ? scores : [];
  for (const v of arr) {
    const n = num(v);
    if (n >= 50) out.h50++;
    if (n >= 60) out.h60++;
    if (n >= 80) out.h80++;
    if (n >= 100) out.h100++;
    if (n >= 120) out.h120++;
    if (n >= 140) out.h140++;
    if (n >= 180) out.h180++;
  }
  return out;
}

function best9FromScores(scores: number[]): number {
  let best = 0;
  for (let i = 0; i < scores.length; i += 1) {
    const n = num(scores[i]) + num(scores[i + 1]) + num(scores[i + 2]);
    if (n > best) best = n;
  }
  return best;
}


function findPlayerRank(rec: any, playerId: string, playerName: string): number | null {
  const pools: any[] = [];
  for (const obj of walkObjects(rec, 6)) {
    if (Array.isArray(obj?.rankings)) pools.push(...obj.rankings);
    if (Array.isArray(obj?.ranking)) pools.push(...obj.ranking);
    if (Array.isArray(obj?.players)) pools.push(...obj.players);
  }
  for (const r of pools) {
    const rid = r?.id ?? r?.profileId ?? r?.playerId ?? r?.pid ?? r?.uid;
    const rn = r?.name ?? r?.playerName ?? r?.displayName;
    const ok = rid&&playerId ? String(rid)===playerId : !playerId&&!rid&&playerName&&normText(rn)===normText(playerName);
    if (!ok) continue;
    const rank = num(r?.rank, num(r?.place, num(r?.position)));
    if (rank > 0) return rank;
  }
  return null;
}

function countFinishedPlayers(rec: any): number {
  const players = collectPlayers(rec);
  if (players.length) return players.length;
  return 0;
}

function rankingRows(rec: any): any[] {
  const out: any[] = [];
  for (const obj of walkObjects(rec, 6)) {
    for (const key of ["rankings", "ranking", "standings", "leaderboard", "playersRanking", "finalRanking", "players"]) {
      const arr = obj?.[key];
      if (Array.isArray(arr)) out.push(...arr);
    }
  }
  return out;
}

function rowMatches(row: any, playerId: string, playerName: string): boolean {
  const ids = [row?.id, row?.playerId, row?.profileId, row?.selectedPlayerId, row?.pid, row?.uid]
    .filter(Boolean)
    .map((v) => String(v));
  if (ids.some((id) => id === playerId)) return true;
  if(ids.length||playerId)return false;
  const rn = normText(row?.name ?? row?.playerName ?? row?.displayName ?? row?.label);
  return !!rn && !!playerName && rn === normText(playerName);
}

function findRankingRow(rec: any, playerId: string, playerName: string): { row: any; rank: number | null } | null {
  const rows = rankingRows(rec);
  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    if (!rowMatches(r, playerId, playerName)) continue;
    const explicit = num(r?.rank, num(r?.finalRank, num(r?.place, num(r?.position, num(r?.standing)))));
    return { row: r, rank: explicit > 0 ? explicit : null };
  }
  return null;
}

function mapValueLoose(map: any, keys: any[]): number {
  if (!map || typeof map !== "object") return 0;
  const ks = keys.filter(Boolean).map((x) => String(x));
  for (const k of ks) {
    if (Object.prototype.hasOwnProperty.call(map, k)) return num(map[k]);
  }
  for (const [k, v] of Object.entries(map)) {
    if (ks.some((id) => idLooseMatch(k, id) || k === id)) return num(v);
  }
  return 0;
}

function scoreMapsFor(rec: any, kind: "legs" | "sets"): any[] {
  const keys = kind === "legs"
    ? ["legsWonByPlayer", "legsWinByPlayer", "legsByPlayer", "legsWon", "legsScore", "legs"]
    : ["setsWonByPlayer", "setsWinByPlayer", "setsByPlayer", "setsWon", "setsScore", "sets"];
  const out: any[] = [];
  for (const obj of walkObjects(rec, 6)) {
    for (const k of keys) {
      const v = obj?.[k];
      if (v && typeof v === "object" && !Array.isArray(v)) out.push(v);
    }
  }
  return out;
}

export function sampleFromRec(rec: any, profile: any): X01PlayerSample | null {
  const found = findStatsForProfile(rec, profile);
  if (!found) return null;
  const s: any = found.stats || {};
  const player = found.player || s;
  const playerId = String(player?.id ?? player?.profileId ?? player?.playerId ?? found.key ?? profile?.id ?? "");
  const playerName = String(player?.name ?? player?.playerName ?? s?.name ?? profile?.name ?? "");
  const winnerId = rec?.winnerId ?? rec?.summary?.winnerId ?? rec?.payload?.winnerId ?? rec?.payload?.summary?.winnerId ?? deepFirst(rec, ["winnerId", "lastWinnerId", "lastLegWinnerId", "winner"] ) ?? null;
  const winnerName = rec?.winnerName ?? rec?.summary?.winnerName ?? rec?.payload?.winnerName ?? rec?.payload?.summary?.winnerName ?? deepFirst(rec, ["winnerName"] ) ?? null;
  const ranked = findRankingRow(rec, playerId, playerName);
  // Les exports de récupération X01 MULTI stockent avg3d/scored/rank dans ranking,
  // alors que `players` ne contient que l'identité et l'avatar. Fusion indispensable.
  const merged: any = { ...(ranked?.row || {}), ...s };
  const h = hitsObj(merged);
  const rawScores = merged.scorePerVisit || merged.scorepervisit || merged.visitsScores || merged.visits;
  const scores = (Array.isArray(rawScores)?rawScores:[]).map((x:any)=>num(x));
  const thresholds = countVisitsFromScores(scores);
  const rank = ranked?.rank ?? findPlayerRank(rec, playerId, playerName);
  const won = winnerId ? String(winnerId)===playerId : rank===1;
  const darts = num(merged.darts, num(merged.dartsThrown, num(merged.dt, num(merged.totalDarts))));
  const totalScore = num(merged.totalScore, num(merged.totalscore, num(merged.points, num(merged.scored, num(merged.score)))));
  const mappedAvg3 = metricMapValueForPlayer(rec, ["avg3d", "avg3", "avg3ByPlayer", "average3ByPlayer", "moy3ByPlayer"], playerId, playerName);
  const avg3 = num(merged.avg3, num(merged.avg3D, num(merged.avg3d, num(merged.moy3, mappedAvg3 || (darts ? (totalScore / darts) * 3 : 0)))));
  const single = num(h.S, num(h.s, num(h.single, num(h.singles, num(merged.hitsSingle, num(merged.hitssingle))))));
  const dbl = num(h.D, num(h.d, num(h.double, num(h.doubles, num(merged.hitsDouble, num(merged.hitsdouble))))));
  const tri = num(h.T, num(h.t, num(h.triple, num(h.triples, num(merged.hitsTriple, num(merged.hitstriple))))));
  const bull25 = num(h.Bull, num(h.bull, num(merged.bull, num(merged.bull25))));
  const bull50 = num(h.DBull, num(h.dbull, num(merged.dBull, num(merged.bull50))));
  const miss = num(h.M, num(h.m, num(h.miss, num(merged.miss, num(merged.misses)))));
  const bust = num(h.bust, num(merged.bust, num(merged.busts)));
  const checkout=x01CheckoutEvidence(
    knownX01Count(merged.coAttempts,merged.checkoutAttempts,merged.checkoutattempts,h.coAttempts,h.checkoutAttempts),
    knownX01Count(merged.coSuccess,merged.coHits,merged.checkoutHits,merged.checkoutSuccess,merged.checkoutSuccesses,h.coSuccess));
  const coAttempts=checkout.attempts??0,coSuccess=checkout.successes??0;
  const scoring=x01ScoringEvidence(knownX01Count(merged.darts,merged.dartsThrown,merged.dt,merged.totalDarts),
    knownX01Number(merged.totalScore,merged.totalscore,merged.points,merged.scored,merged.score),
    knownX01Number(merged.avg3,merged.avg3D,merged.avg3d,merged.moy3,mappedAvg3||null));
  const x01Ctx = getX01StatsContext(rec);
  const repaired = recoverSharedTeamVisits(rec);
  const verified = repaired ? readX01HistoryTvStats(rec,repaired.config.players.map(p=>p.id),repaired.config.teams||[],score=>isX01Finishable(score,repaired.config.outMode)).players[playerId] : undefined;
  const core=verified?.core;
  const actualScores=repaired?.visits.filter(v=>v.playerId===playerId).map(v=>v.score);
  const team=repaired?.model.sides.find(side=>side.members.includes(playerId));
  const winnerSide=repaired?.model.legs.at(-1)?.visits.find(v=>v.finish)?.sideId;
  const canonical=normalizeX01HistoryRecord(rec)?.participants.find(p=>p.historicalPlayerId===playerId);
  return {
    id: String(rec?.id ?? rec?.matchId ?? rec?.payload?.id ?? `${playerId}-${rec?.createdAt ?? Date.now()}`),
    matchId: String(rec?.matchId ?? rec?.id ?? rec?.payload?.matchId ?? rec?.payload?.id ?? ""),
    createdAt: num(rec?.createdAt, num(rec?.updatedAt, num(rec?.summary?.finishedAt, num(rec?.payload?.createdAt, num(deepFirst(rec, ["createdAt", "updatedAt", "finishedAt", "t", "u"]), Date.now()))))),
    scope: isTrainingRecord(rec) ? "training" : isOnlineRecord(rec) ? "online" : "local",
    playerId,
    playerName,
    winnerId: winnerId ? String(winnerId) : null,
    winnerName: winnerName ? String(winnerName) : null,
    matchesPlayed: isTrainingRecord(rec) ? 0 : 1,
    matchesWon: won ? 1 : 0,
    // non typé volontairement : utilisé par X01MultiStatsTabFull pour les classements FFA
    rank: rank ?? null,
    playerCount: countFinishedPlayers(rec),
    legsWon: num(
      merged.legsWon,
      num(merged.lw, num(merged.legs_won, num(ranked?.row?.legsWon, num(ranked?.row?.lw, num(ranked?.row?.legs, mapValueLoose(scoreMapsFor(rec, "legs")[0], [playerId, found.key, player?.profileId, player?.playerId]))))))
    ),
    setsWon: num(
      merged.setsWon,
      num(merged.sw, num(merged.sets_won, num(ranked?.row?.setsWon, num(ranked?.row?.sw, num(ranked?.row?.sets, mapValueLoose(scoreMapsFor(rec, "sets")[0], [playerId, found.key, player?.profileId, player?.playerId]))))))
    ),
    darts:scoring.darts??darts,
    totalScore:scoring.points??totalScore,
    avg3:scoring.avg3??avg3,
    scoringEstimated:scoring.estimated,scoringPairKnown:scoring.darts!==null&&scoring.points!==null,
    bestVisit: num(merged.bestVisit, num(merged.bv, num(merged.best_visit))),
    bestCheckout: num(merged.bestCheckout, num(merged.bc, num(merged.bestCo, num(merged.best_co)))) || num((rec?.summary?.bestCheckoutByPlayer || rec?.payload?.summary?.bestCheckoutByPlayer || {})[found.key]),
    best9Score: num(merged.best9Score, num(merged.best9, best9FromScores(scores))),
    scorePerVisit: scores,
    h50: num(merged.h50, thresholds.h50),
    h60: num(merged.h60, thresholds.h60),
    h80: num(merged.h80, thresholds.h80),
    h100: num(merged.h100, thresholds.h100),
    h120: num(merged.h120, thresholds.h120),
    h140: num(merged.h140, thresholds.h140),
    h180: num(merged.h180, thresholds.h180),
    miss,
    singleHits: single,
    doubleHits: dbl,
    tripleHits: tri,
    bull25,
    bull50,
    bust,
    coAttempts,
    coSuccess,
    coAttemptsKnown:checkout.attempts!==null,coSuccessKnown:checkout.successes!==null,
    x01StartScore: x01Ctx.startScore,
    x01Variant: x01Ctx.variant,
    matchVictoryMode: x01Ctx.victoryMode,
    x01InMode: x01Ctx.inMode,
    x01OutMode: x01Ctx.outMode,
    matchFormat: x01Ctx.matchFormat,
    isTeam: x01Ctx.variant === "team",
    ...(core && actualScores?.length ? {
      darts:core.darts??darts,totalScore:core.points,avg3:core.avg3??avg3,
      bestVisit:core.bestVisit,bestCheckout:core.bestCO,best9Score:verified.bestFirst9??0,
      scorePerVisit:actualScores,...countVisitsFromScores(actualScores),
      miss:core.misses??miss,singleHits:core.singles??single,doubleHits:core.doubles??dbl,tripleHits:core.triples??tri,
      bull25:core.bulls??bull25,bull50:core.dbulls??bull50,bust:core.busts,
      coAttempts:core.coAtt??coAttempts,coSuccess:core.coHits,coAttemptsKnown:core.coAtt!=null,coSuccessKnown:true,scoringPairKnown:core.darts!=null,legsWon:verified.wonLegs??0,
      setsWon:verified.wonSets??num(repaired.state.teamSetsWon?.[team?.id.slice(5)]),
      matchesWon:team?.id===winnerSide?1:0,
    }:{}),
    ...(canonical?.aimed?{
      aimed:canonical.aimed,aimedIncomplete:canonical.aimedIncomplete,
      ...(canonical.darts!==null&&canonical.points!==null?{darts:canonical.darts,totalScore:canonical.points,avg3:canonical.avg3d??avg3,scoringPairKnown:true,scoringEstimated:canonical.scoringEstimated}:{}),
      ...(canonical.checkoutAttempts!==undefined?{coAttempts:canonical.checkoutAttempts,coAttemptsKnown:true}:{}),
      ...(canonical.checkoutHits!==undefined?{coSuccess:canonical.checkoutHits,coSuccessKnown:true}:{}),
      ...(canonical.bestCheckout!==null?{bestCheckout:canonical.bestCheckout}:{}),
      ...(canonical.bestVisit!==null?{bestVisit:canonical.bestVisit}:{}),
    }:{}),
  };
}

export function aggregateX01Samples(samples: X01PlayerSample[]): X01Agg {
  const out: X01Agg = { count: 0, matchesPlayed: 0, matchesWon: 0, legsWon: 0, setsWon: 0, darts: 0, totalScore: 0, avg3: 0, bestVisit: 0, bestCheckout: 0, best9Score: 0, h50: 0, h60: 0, h80: 0, h100: 0, h120: 0, h140: 0, h180: 0, miss: 0, singleHits: 0, doubleHits: 0, tripleHits: 0, bull25: 0, bull50: 0, bust: 0, coAttempts: 0, coSuccess: 0 };
  let avgWeightPoints = 0;
  let avgWeightDarts = 0;
  let directAvgSum = 0;
  let directAvgCount = 0;
  const unique=uniqueX01Rows(samples||[],s=>[s.matchId&&s.playerId?s.matchId+"|"+s.playerId:undefined],s=>Number(!!s.scoringPairKnown)*4+Number(!!(s.coAttemptsKnown&&s.coSuccessKnown))*2+Number(s.darts>0));
  for (const s of unique) {
    out.count++;
    out.matchesPlayed += num(s.matchesPlayed);
    out.matchesWon += num(s.matchesWon);
    out.legsWon += num(s.legsWon);
    out.setsWon += num(s.setsWon);
    out.darts += num(s.darts);
    out.totalScore += num(s.totalScore);
    const sd = num(s.darts);
    const sp = num(s.totalScore);
    const sa = num(s.avg3);
    if (sd > 0 && s.scoringPairKnown!==false) {
      avgWeightDarts += sd;
      avgWeightPoints += sp;
    } else if (sa > 0 && sp > 0) {
      // Exports compacts récupérés : darts absents, mais scored + avg3d conservés.
      avgWeightDarts += (sp * 3) / sa;
      avgWeightPoints += sp;
    } else if (sa > 0) {
      directAvgSum += sa;
      directAvgCount += 1;
    }
    out.bestVisit = Math.max(out.bestVisit, num(s.bestVisit));
    out.bestCheckout = Math.max(out.bestCheckout, num(s.bestCheckout));
    out.best9Score = Math.max(out.best9Score, num(s.best9Score));
    out.h50 += num(s.h50); out.h60 += num(s.h60); out.h80 += num(s.h80); out.h100 += num(s.h100); out.h120 += num(s.h120); out.h140 += num(s.h140); out.h180 += num(s.h180);
    out.miss += num(s.miss); out.singleHits += num(s.singleHits); out.doubleHits += num(s.doubleHits); out.tripleHits += num(s.tripleHits); out.bull25 += num(s.bull25); out.bull50 += num(s.bull50); out.bust += num(s.bust); out.coAttempts += num(s.coAttempts); out.coSuccess += num(s.coSuccess);
  }
  out.avg3 = avgWeightDarts > 0
    ? (avgWeightPoints / avgWeightDarts) * 3
    : directAvgCount > 0
      ? directAvgSum / directAvgCount
      : 0;
  const coverage=aggregateX01CheckoutEvidence(unique.map(s=>({attempts:s.coAttemptsKnown===true?s.coAttempts:null,successes:s.coSuccessKnown===true?s.coSuccess:null})));
  out.checkoutRate=coverage.rate;out.checkoutUnknown=coverage.unknown;
  return out;
}

function isConstrainedX01StatsDevice(): boolean {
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

async function yieldX01StatsWork(): Promise<void> {
  await new Promise<void>((resolve) => {
    const raf: any = (globalThis as any)?.requestAnimationFrame;
    if (isConstrainedX01StatsDevice() && typeof raf === "function") {
      raf(() => setTimeout(resolve, 0));
    } else {
      setTimeout(resolve, 0);
    }
  });
}

let __allHistoryRecordsCache: { at: number; rows: any[] } | null = null;
let __allHistoryRecordsPromise: Promise<any[]> | null = null;

export function invalidateX01HistoryRecordsCache(): void {
  __allHistoryRecordsCache = null;
  __allHistoryRecordsPromise = null;
}

try {
  if (typeof window !== "undefined") window.addEventListener("dc-history-updated", invalidateX01HistoryRecordsCache as EventListener);
} catch {}

export async function loadAllHistoryRecords(): Promise<any[]> {
  if (__allHistoryRecordsCache && Date.now() - __allHistoryRecordsCache.at < 15000) return __allHistoryRecordsCache.rows;
  if (__allHistoryRecordsPromise) return __allHistoryRecordsPromise;
  __allHistoryRecordsPromise = (async () => {
  // SOURCE UNIQUE DE VÉRITÉ STATS : uniquement History. La modification ci-dessous
  // change seulement l'ordonnancement des lectures IndexedDB, jamais les données.
  const loaded: any[] = [];
  const push = (rec: any, idx = 0) => {
    if (!rec || typeof rec !== "object") return;
    loaded.push(rec);
  };

  try {
    const api: any = History as any;
    const rawRows =
      typeof api?.listFinished === "function"
        ? await api.listFinished()
        : typeof api?.list === "function"
        ? await api.list()
        : [];
    const rows = Array.isArray(rawRows) ? rawRows : [];
    const chunk = isConstrainedX01StatsDevice() ? 6 : 20;

    for (let offset = 0; offset < rows.length; offset += chunk) {
      const batch = rows.slice(offset, offset + chunk);
      const fullBatch = await Promise.all(batch.map(async (row: any) => {
        const id = String(row?.matchId ?? row?.id ?? "").trim();
        if (!id || typeof api?.get !== "function") return row;
        try { return (await api.get(id)) || row; } catch { return row; }
      }));
      fullBatch.forEach((full: any, index: number) => push(full, offset + index));
      if (offset + chunk < rows.length) await yieldX01StatsWork();
    }
  } catch {}

  const result = uniqueX01Rows(loaded,x01ArchiveKeys,x01ArchiveQuality);
  __allHistoryRecordsCache = { at: Date.now(), rows: result };
  return result;
  })();
  try { return await __allHistoryRecordsPromise; }
  finally { __allHistoryRecordsPromise = null; }
}

export function buildX01SamplesForProfileFromRecords(
  records: any[],
  profile: any,
  opts?: { scope?: X01Scope | "all" } & X01StatsContextFilter
): X01PlayerSample[] {
  const out: X01PlayerSample[] = [];
  for (const rec of uniqueX01Rows(records||[],x01ArchiveKeys,x01ArchiveQuality)) {
    const recIsOnline = isOnlineRecord(rec);
    if (recIsOnline && isOnlineStatsExcluded(rec)) continue;
    if (!isX01Record(rec) && !isTrainingRecord(rec)) continue;
    const smp = sampleFromRec(rec, profile);
    if (!smp) continue;
    if (opts?.scope && opts.scope !== "all" && smp.scope !== opts.scope) continue;
    if (!x01ContextMatchesFilter({
      startScore: smp.x01StartScore ?? null,
      variant: smp.x01Variant ?? "unknown",
      victoryMode: smp.matchVictoryMode ?? "best_of",
      inMode: smp.x01InMode ?? "unknown",
      outMode: smp.x01OutMode ?? "unknown",
    }, opts)) continue;
    out.push(smp);
  }
  return out.sort((a, b) => a.createdAt - b.createdAt);
}

export async function loadX01SamplesForProfile(profile: any, opts?: { scope?: X01Scope | "all" } & X01StatsContextFilter): Promise<X01PlayerSample[]> {
  const all = await loadAllHistoryRecords();
  return buildX01SamplesForProfileFromRecords(all, profile, opts);
}

export async function loadOnlineX01SamplesForActiveProfile(): Promise<X01PlayerSample[]> {
  const store = loadStore();
  const profiles = store?.profiles || [];
  const active = profiles.find((p: any) => p.id === store?.activeProfileId) || profiles[0] || null;
  if (!active) return [];
  return loadX01SamplesForProfile(active, { scope: "online" });
}

export async function loadAllOnlineX01Samples(profiles: any[] = []): Promise<X01PlayerSample[]> {
  const all = await loadAllHistoryRecords();
  const out: X01PlayerSample[] = [];
  for (const rec of all || []) {
    if ((!isX01Record(rec) && !isTrainingRecord(rec)) || !isOnlineRecord(rec)) continue;
    if (isOnlineStatsExcluded(rec)) continue;
    const players = collectPlayers(rec);
    const targets = players.length ? players : Object.keys(Object.assign({}, ...mapsFromRec(rec))).map((id) => ({ id }));
    for (const p of targets) {
      const profile = findProfileForPlayer(profiles || [], p) || { id: p?.id ?? p?.profileId ?? p?.playerId, name: p?.name ?? p?.playerName ?? p?.displayName, avatarDataUrl: p?.avatarDataUrl ?? p?.avatarUrl ?? p?.avatar };
      const smp = sampleFromRec(rec, profile);
      if (smp && smp.scope === "online") out.push(smp);
    }
  }
  return uniqueX01Rows(out,s=>[s.matchId&&s.playerId?`${s.matchId}|${s.playerId}`:undefined],s=>Number(s.darts>0)*2+Number(s.totalScore>0)).sort((a,b)=>a.createdAt-b.createdAt);
}

export async function buildOnlineX01Leaderboard(profiles: any[] = []): Promise<any[]> {
  const all = await loadAllHistoryRecords();
  const map = new Map<string, any>();
  const ensure = (id: string, name: string, avatar?: string | null) => {
    const existing = map.get(id) || { playerId: id, name, avatarDataUrl: avatar || null, matches: 0, wins: 0, darts: 0, totalScore: 0, avg3: 0, bestVisit: 0, bestCheckout: 0, _avg3Sum: 0, _avg3Count: 0 };
    if (name && (!existing.name || existing.name === "Player")) existing.name = name;
    if (avatar && !existing.avatarDataUrl) existing.avatarDataUrl = avatar;
    map.set(id, existing);
    return existing;
  };
  for (const rec of all || []) {
    if (!isX01Record(rec) || !isOnlineRecord(rec)) continue;
    if (isOnlineStatsExcluded(rec)) continue;
    const players = collectPlayers(rec);
    for (const p of players) {
      const profile = findProfileForPlayer(profiles, p) || p;
      const smp = sampleFromRec(rec, profile);
      if (!smp) continue;
      const id = String(profile?.id ?? smp.playerId ?? smp.playerName);
      const row = ensure(id, String(profile?.name ?? smp.playerName ?? "Player"), profile?.avatarDataUrl ?? profile?.avatar ?? p?.avatarDataUrl ?? p?.avatarUrl ?? null);
      row.matches += 1;
      row.wins += smp.matchesWon;
      row.darts += smp.darts;
      row.totalScore += smp.totalScore;
      if (num(smp.avg3) > 0) { row._avg3Sum += num(smp.avg3); row._avg3Count += 1; }
      row.bestVisit = Math.max(row.bestVisit, smp.bestVisit);
      row.bestCheckout = Math.max(row.bestCheckout, smp.bestCheckout);
    }
  }
  return Array.from(map.values()).map((r) => {
    const { _avg3Sum, _avg3Count, ...clean } = r;
    return {
      ...clean,
      avg3: r.darts > 0 ? (r.totalScore / r.darts) * 3 : _avg3Count > 0 ? _avg3Sum / _avg3Count : 0,
      winRate: r.matches ? (r.wins / r.matches) * 100 : 0,
    };
  }).sort((a, b) => b.wins - a.wins || b.avg3 - a.avg3 || b.bestVisit - a.bestVisit);
}
