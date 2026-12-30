import { recoverSharedTeamVisits } from "./x01TeamReplay";
import { summarizeFloatingVisits } from "./x01FloatingStats";
// ============================================================
// x01MultiAgg.ts — Agrégation complète X01 Multi
// Source fiable : historique X01 + replay de fléchettes/volées
// ============================================================

import type { SavedMatch, PlayerLite } from "./types";
import { listIdentityIdsForCanonicalProfile } from "../data/identityAliases";

const N = (x: any) => (Number.isFinite(Number(x)) ? Number(x) : 0);

function lower(v: any) { return String(v ?? "").toLowerCase().trim(); }

export function isX01Match(rec: SavedMatch): boolean {
  const payload: any = (rec as any)?.payload ?? null;
  const nested: any = payload?.payload ?? null;
  const summary: any = (rec as any)?.summary ?? payload?.summary ?? nested?.summary ?? null;
  const cfg: any = (rec as any)?.config ?? payload?.config ?? nested?.config ?? null;
  const values = [
    (rec as any)?.kind, (rec as any)?.mode, (rec as any)?.variant, (rec as any)?.game,
    payload?.kind, payload?.mode, payload?.variant, payload?.game, payload?.gameMode,
    nested?.kind, nested?.mode, nested?.variant, nested?.game, nested?.gameMode,
    summary?.kind, summary?.mode, summary?.variant, summary?.game?.mode,
    cfg?.kind, cfg?.mode, cfg?.variant, cfg?.gameMode,
  ].map(lower);
  return values.some((k) => k === "x01" || k === "x01v3" || k.includes("x01"));
}

function pickPlayers(rec: any): PlayerLite[] {
  const payload = rec?.payload ?? null;
  const nested = payload?.payload ?? null;
  const summary = rec?.summary ?? payload?.summary ?? nested?.summary ?? null;
  const arr =
    rec?.players ||
    rec?.summary?.players ||
    payload?.players ||
    payload?.config?.players ||
    payload?.summary?.players ||
    nested?.players ||
    nested?.config?.players ||
    nested?.summary?.players ||
    summary?.ranking ||
    summary?.rankings ||
    summary?.finalRanking ||
    summary?.multiRanking ||
    summary?.standings ||
    summary?.classification ||
    [];
  return Array.isArray(arr) ? arr : [];
}

function parseDart(raw: any): { value: number; mult: number } {
  const label = String(raw?.label ?? raw?.segmentLabel ?? raw?.dart ?? raw?.hit ?? "").trim().toUpperCase();
  let value = Number(raw?.segment ?? raw?.v ?? raw?.value ?? raw?.num ?? raw?.number ?? 0) || 0;
  let mult = Number(raw?.multiplier ?? raw?.mult ?? raw?.m ?? raw?.multi ?? 0) || 0;
  if (!value && label) {
    if (label === "MISS" || label === "M" || label === "0") { value = 0; mult = 0; }
    else if (label === "BULL" || label === "SBULL" || label === "OB") { value = 25; mult = 1; }
    else if (label === "DBULL" || label === "IB" || label === "D-BULL" || label === "DOUBLEBULL") { value = 25; mult = 2; }
    else {
      const m = label.match(/^([SDT])?(\d{1,2})$/);
      if (m) { value = Number(m[2]) || 0; mult = m[1] === "T" ? 3 : m[1] === "D" ? 2 : 1; }
    }
  }
  if (value > 25) {
    const rawScore = Number(raw?.score ?? raw?.points ?? raw?.total ?? raw?.value);
    if (rawScore === 50) { value = 25; mult = 2; }
    else value = 0;
  }
  if (!mult) mult = value > 0 ? 1 : 0;
  if (value === 25 && mult > 2) mult = 2;
  if (![0,1,2,3].includes(mult)) mult = value > 0 ? 1 : 0;
  return { value, mult };
}

function dartScore(d: { value: number; mult: number }) {
  if (!d.value || !d.mult) return 0;
  return d.value === 25 && d.mult === 2 ? 50 : d.value * d.mult;
}

function extractRawDarts(rec: any): any[] {
  const payload = rec?.payload ?? null;
  const nested = payload?.payload ?? null;
  const arr =
    payload?.replayDarts || payload?.darts || payload?.allDarts || payload?.summary?.replayDarts ||
    rec?.summary?.replayDarts || rec?.summary?.dartsReplay || rec?.resume?.darts || rec?.darts ||
    nested?.replayDarts || nested?.darts || [];
  return Array.isArray(arr) ? arr : [];
}

function extractVisits(rec: SavedMatch, pid: string, order: string[] = []) {
  const payload: any = (rec as any).payload ?? null;
  const nested: any = payload?.payload ?? null;
  const summary: any = (rec as any)?.summary ?? payload?.summary ?? nested?.summary ?? null;

  const findLiveForPid = () => {
    const candidates = [
      payload?.resume?.state?.liveStatsByPlayer,
      payload?.summary?.liveStatsByPlayer,
      payload?.payload?.d?.s?.livestatsbyplayer,
      payload?.payload?.d?.s?.liveStatsByPlayer,
      nested?.resume?.state?.liveStatsByPlayer,
      nested?.summary?.liveStatsByPlayer,
      (rec as any)?.resume?.state?.liveStatsByPlayer,
      (rec as any)?.summary?.liveStatsByPlayer,
    ];
    for (const map of candidates) {
      const v = x01FindMapValue(map, [String(pid || '')]);
      if (v && typeof v === 'object') return v;
    }
    return null;
  };

  const live = findLiveForPid();
  const liveDarts = live && (Array.isArray(live.dartsDetail) ? live.dartsDetail : Array.isArray(live.dartsdetail) ? live.dartsdetail : []);
  if (live && Array.isArray(liveDarts) && liveDarts.length) {
    const scores = Array.isArray(live.scorePerVisit) ? live.scorePerVisit : Array.isArray(live.scorepervisit) ? live.scorepervisit : [];
    const visits: any[] = [];
    for (let i = 0; i < liveDarts.length; i += 3) {
      const chunk = liveDarts.slice(i, i + 3).map(parseDart);
      const score = Number(scores[Math.floor(i / 3)] ?? chunk.reduce((sum: number, d: any) => sum + dartScore(d), 0)) || 0;
      const finish = Number(live.bestCheckout ?? live.bc ?? 0) > 0 && Math.floor(i / 3) === Math.max(0, scores.length - 1);
      visits.push({ bust: false, finish, score, segments: chunk });
    }
    return visits;
  }
  const explicit =
    payload?.visitHistory ?? payload?.visitsHistory ?? payload?.__legStats?.visits ??
    summary?.visitHistory ?? summary?.visitsHistory ?? summary?.__legStats?.visits ?? summary?.legacy?.visitHistory ??
    payload?.visits ?? (rec as any).engineState?.visits ?? (rec as any).visits ?? [];
  if (Array.isArray(explicit) && explicit.length) {
    return explicit
      .filter((v: any) => String(v?.p ?? v?.playerId ?? v?.pid ?? "") === String(pid))
      .map((v: any) => {
        const segments = Array.isArray(v.segments) ? v.segments.map(parseDart) : (Array.isArray(v.darts) ? v.darts.map(parseDart) : []);
        const before = N(v.scoreBefore ?? v.before ?? 0);
        const after = N(v.scoreAfter ?? v.after ?? 0);
        const bust = !!(v.bust ?? v.isBust);
        const rawScore = N(v.score ?? v.total ?? (!bust && before ? Math.max(0, before - after) : 0) ?? segments.reduce((s: number, d: any) => s + dartScore(d), 0));
        return { bust, finish: !!(v.finish ?? v.isFinish ?? v.checkout) || (!bust && before > 0 && after === 0), score: rawScore, segments };
      });
  }

  const rawDarts = extractRawDarts(rec);
  if (!rawDarts.length) return [];

  const dartPid = (r: any) => String(r?.playerId ?? r?.pid ?? r?.p ?? r?.profileId ?? "").trim();
  const hasTagged = rawDarts.some((d) => dartPid(d));
  const startScore = N((rec as any)?.config?.startScore ?? payload?.config?.startScore ?? payload?.startScore ?? (rec as any)?.summary?.game?.startScore ?? 501) || 501;
  const scores: Record<string, number> = {};
  const safeOrder = order.filter(Boolean);
  for (const id of safeOrder) scores[id] = startScore;
  if (scores[pid] == null) scores[pid] = startScore;

  const visits: Array<{ bust: boolean; finish: boolean; score: number; segments: Array<{ value: number; mult: number }> }> = [];
  let currentPid = "";
  let current: Array<{ value: number; mult: number }> = [];
  let fallbackVisit = 0;
  let fallbackDartInVisit = 0;

  const flush = () => {
    if (!currentPid || !current.length) { currentPid = ""; current = []; return; }
    const before = N(scores[currentPid] ?? startScore) || startScore;
    let after = before;
    let rawTotal = 0;
    let bust = false;
    let finish = false;
    for (const d of current) {
      const sc = dartScore(d);
      rawTotal += sc;
      const tentative = after - sc;
      if (tentative < 0 || tentative === 1) { bust = true; after = before; break; }
      after = tentative;
      if (after === 0) { finish = true; break; }
    }
    const score = bust ? 0 : Math.max(0, before - after || rawTotal);
    scores[currentPid] = after;
    if (currentPid === String(pid)) visits.push({ bust, finish, score, segments: current });
    currentPid = "";
    current = [];
  };

  for (const raw of rawDarts) {
    let p = dartPid(raw);
    if (!p && !hasTagged && safeOrder.length) {
      p = safeOrder[fallbackVisit % safeOrder.length] || "";
      fallbackDartInVisit += 1;
      if (fallbackDartInVisit >= 3) { fallbackDartInVisit = 0; fallbackVisit += 1; }
    }
    if (!p) continue;
    if (currentPid !== p || current.length >= 3) { flush(); currentPid = p; }
    current.push(parseDart(raw));
  }
  flush();
  return visits;
}


function x01NormName(v: any): string {
  return String(v ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

function x01IdMatches(a: any, b: any): boolean {
  const aa = String(a ?? "").replace(/^online:/, "").trim();
  const bb = String(b ?? "").replace(/^online:/, "").trim();
  if (!aa || !bb) return false;
  if (aa === bb) return true;
  return aa.length >= 12 && bb.length >= 12 && (aa.startsWith(bb) || bb.startsWith(aa));
}

function x01PlayerIds(p: any): string[] {
  return [p?.id, p?.playerId, p?.profileId, p?.sourceId, p?.sourcePlayerId, p?.sourceProfileId, p?.userId, p?.uid, ...(Array.isArray(p?.aliases) ? p.aliases : [])]
    .filter((v) => v !== undefined && v !== null)
    .map((v) => String(v).replace(/^online:/, "").trim())
    .filter(Boolean);
}

function x01FindMapValue(map: any, ids: string[]): any {
  if (!map || typeof map !== "object") return undefined;
  for (const id of ids) {
    if (map[id] !== undefined) return map[id];
    const k = Object.keys(map).find((key) => x01IdMatches(key, id));
    if (k) return map[k];
  }
  return undefined;
}

function x01ReadNum(...vals: any[]): number {
  for (const v of vals) {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

function x01SummaryRows(summary: any): any[] {
  const rows: any[] = [];
  for (const key of ["ranking", "rankings", "finalRanking", "multiRanking", "classification", "standings", "leaderboard", "perPlayer", "players"]) {
    const arr = summary?.[key];
    if (Array.isArray(arr)) rows.push(...arr.filter((row: any) => row && typeof row === "object"));
  }
  return rows;
}

function x01FindPlayerRow(summary: any, ids: string[], playerName?: string): any | null {
  const wantedName = x01NormName(playerName);
  let best: any | null = null;
  let bestRichness = -1;
  for (const row of x01SummaryRows(summary)) {
    const rowIds = x01PlayerIds(row);
    const rowName = x01NormName(row?.name ?? row?.playerName ?? row?.displayName ?? row?.nickname);
    const matches = rowIds.some((id) => ids.some((wanted) => x01IdMatches(id, wanted))) || (!!wantedName && !!rowName && rowName === wantedName);
    if (!matches) continue;
    const richness = [
      row?.avg3, row?.avg3D, row?.avg3d, row?.darts, row?.dartsThrown, row?.score, row?.scored,
      row?.remaining, row?.finalScore, row?.rank, row?.place, row?.position, row?.bestVisit,
      row?.bestCheckout, row?.checkoutAttempts, row?.checkoutHits, row?.legsWon, row?.setsWon,
    ].filter((v) => v !== undefined && v !== null && String(v) !== "").length;
    if (richness > bestRichness) { best = row; bestRichness = richness; }
  }
  return best;
}

function x01FindPlayerMapNumber(map: any, ids: string[], names: string[] = []): number {
  if (!map || typeof map !== "object") return 0;
  const byId = x01FindMapValue(map, ids);
  if (Number.isFinite(Number(byId))) return Number(byId);

  const wantedNames = names.map(x01NormName).filter(Boolean);
  for (const [key, value] of Object.entries(map)) {
    if (wantedNames.includes(x01NormName(key)) && Number.isFinite(Number(value))) return Number(value);
    if (value && typeof value === "object") {
      const row: any = value;
      const rowIds = x01PlayerIds(row);
      const rowName = x01NormName(row?.name ?? row?.playerName ?? row?.displayName ?? row?.nickname);
      if (rowIds.some((id) => ids.some((wanted) => x01IdMatches(id, wanted))) || (!!rowName && wantedNames.includes(rowName))) {
        const n = x01ReadNum(row?.value, row?.avg3, row?.avg3D, row?.avg3d, row?.score, row?.points, row?.total);
        if (Number.isFinite(n)) return n;
      }
    }
  }
  return 0;
}

// Les exports compacts de récupération peuvent conserver seulement `scored` + `avg3d`.
// Dans ce cas le nombre de fléchettes est mathématiquement reconstructible si le résultat
// retombe quasi exactement sur un entier (la moyenne enregistrée est arrondie à 2 décimales).
function x01InferDartsFromScoredAvg(scored: number, avg3: number): number {
  if (!(scored > 0) || !(avg3 > 0)) return 0;
  const raw = (scored * 3) / avg3;
  const rounded = Math.round(raw);
  if (rounded <= 0 || rounded > 300) return 0;
  return Math.abs(raw - rounded) <= 0.05 ? rounded : 0;
}

type X01ScoringMetrics = { pointsScored: number; dartsThrown: number; avg3: number };

/**
 * Normalize all historical X01 scoring layouts into one coherent triplet.
 * Legacy backups sometimes use `score/sc` as a binary WIN flag and some builds
 * duplicated `pts/totalscore`. AVG3 + darts gives us an independent consistency
 * check, so prefer the candidate closest to avg3*darts/3 and reconstruct it when
 * every stored counter is clearly incompatible.
 */
function x01ResolveScoringMetrics(
  source: any,
  fallback: { pointsScored?: number; dartsThrown?: number; avg3?: number } = {},
): X01ScoringMetrics {
  const src = source && typeof source === "object" ? source : {};
  let dartsThrown = Math.max(0, x01ReadNum(
    src?._sumdarts,
    src?._sumDarts,
    src?.darts,
    src?.dt,
    src?.dartsThrown,
    fallback.dartsThrown,
  ));
  let avg3 = Math.max(0, x01ReadNum(
    src?.avg3,
    src?.avg3D,
    src?.avg3d,
    src?.avg,
    fallback.avg3,
  ));

  const pointCandidates = [
    src?._sumpoints,
    src?._sumPoints,
    src?.pointsScored,
    src?.pointsscored,
    src?.scored,
    src?.totalScore,
    src?.totalscore,
    src?.points,
    src?.pts,
    fallback.pointsScored,
  ]
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value >= 0);

  // `score` was a real points counter in a few very old rows, but in the
  // problematic snapshots it is a 0/1 win flag. Only consider non-binary values.
  const legacyScore = Number(src?.score);
  if (Number.isFinite(legacyScore) && legacyScore > 1) pointCandidates.push(legacyScore);

  const expectedPoints = dartsThrown > 0 && avg3 > 0 ? (avg3 * dartsThrown) / 3 : 0;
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

  if (!(dartsThrown > 0) && pointsScored > 0 && avg3 > 0) {
    dartsThrown = x01InferDartsFromScoredAvg(pointsScored, avg3);
  }
  if (!(avg3 > 0) && dartsThrown > 0) {
    avg3 = (pointsScored / dartsThrown) * 3;
  }
  return {
    pointsScored: Math.max(0, pointsScored),
    dartsThrown: Math.max(0, dartsThrown),
    avg3: Math.max(0, avg3),
  };
}

export function computeX01MultiAgg(records: SavedMatch[], playerId: string, playerName?: string) {
  const out = {
    sessions: 0,
    darts: 0,
    scoreTotal: 0,
    sumAvg3D: 0,
    bestVisit: 0,
    bestCheckout: 0,
    bestAvg3D: 0,
    best9Score: 0,
    legsWin: 0,
    setsWin: 0,
    hitsSingle: 0,
    hitsDouble: 0,
    hitsTriple: 0,
    hitsBull: 0,
    hitsDBull: 0,
    miss: 0,
    bust: 0,
    byNumber: Array(21).fill(0),
    visitBuckets: { "50+": 0, "60+": 0, "80+": 0, "100+": 0, "120+": 0, "140+": 0, "180": 0 } as Record<string, number>,
    checkoutAttempts: 0,
    checkoutHits: 0,
    // Nombre de CO réussis certains mais dont le nombre total de tentatives n'est pas
    // présent dans l'export compact. Le leaderboard peut alors afficher "?/CO" au lieu de 0/0.
    checkoutAttemptsUnknown: 0,
    dartsCo: 0,
    first9_100: 0,
    first9_120: 0,
    first9_140: 0,
    progression: [] as { avg3D: number; ts: number; pointsScored?: number; dartsThrown?: number }[],
  };

  const seen = new Set<string>();
  for (const rec of records) {
    if (!isX01Match(rec)) continue;
    const rawStatus = String((rec as any).status || "").toLowerCase();
    if (rawStatus && !["finished", "done", "ended", "match_end"].includes(rawStatus)) continue;
    if ((rec as any).id && seen.has((rec as any).id)) continue;
    if ((rec as any).id) seen.add((rec as any).id);

    const players = pickPlayers(rec);
    const pname = x01NormName(playerName);
    const explicitIdentityIds = listIdentityIdsForCanonicalProfile(playerId)
      .map((id) => String(id || "").replace(/^online:/, "").trim())
      .filter(Boolean);
    const acceptedIds = Array.from(new Set([String(playerId || "").replace(/^online:/, "").trim(), ...explicitIdentityIds].filter(Boolean)));

    let matched = players.find((p: any) =>
      x01PlayerIds(p).some((id) => acceptedIds.some((wanted) => x01IdMatches(id, wanted)))
    );

    // Un nom seul ne doit jamais fusionner deux profils portant le même nom.
    // On ne garde le fallback legacy que pour une ligne historique qui ne
    // contient AUCUN identifiant joueur exploitable.
    if (!matched && pname) {
      matched = players.find((p: any) => {
        const ids = x01PlayerIds(p);
        if (ids.length > 0) return false;
        return x01NormName(p?.name || p?.displayName || p?.nickname) === pname;
      });
    }
    if (!matched) continue;

    const matchedIds = Array.from(new Set([...x01PlayerIds(matched), ...acceptedIds].filter(Boolean)));
    const canonicalMatchedId = String(matched.id || matched.playerId || matched.profileId || matchedIds[0] || "");
    const order = players.map((p: any) => String(p?.id || p?.playerId || p?.profileId || "")).filter(Boolean);
    const repaired = recoverSharedTeamVisits(rec);
    const teamVisits = repaired?.model.legs.flatMap(l=>l.visits).filter(v=>v.playerId===canonicalMatchedId);
    const verifiedTeam = repaired && teamVisits?.length ? summarizeFloatingVisits(teamVisits,repaired.config.outMode) : undefined;
    const visits = verifiedTeam && teamVisits ? teamVisits.map(v=>({bust:v.bust,finish:v.finish,score:v.score,segments:v.darts.map((d,i)=>({value:d.segment,mult:d.multiplier,unknown:v.scoreOnly||v.syntheticDartIndices?.includes(i)}))})) : extractVisits(rec, canonicalMatchedId, order);

    out.sessions++;
    let darts = 0;
    let scored = 0;
    let bestVisit = 0;
    let bestCO = 0;
    const flatScores: number[] = [];

    for (const v of visits) {
      darts += v.segments.length;
      if (!v.bust) {
        scored += v.score;
        bestVisit = Math.max(bestVisit, v.score);
        // Seuils cumulés demandés pour la répartition des vraies volées X01.
        if (v.score >= 50) out.visitBuckets["50+"] += 1;
        if (v.score >= 60) out.visitBuckets["60+"] += 1;
        if (v.score >= 80) out.visitBuckets["80+"] += 1;
        if (v.score >= 100) out.visitBuckets["100+"] += 1;
        if (v.score >= 120) out.visitBuckets["120+"] += 1;
        if (v.score >= 140) out.visitBuckets["140+"] += 1;
        if (v.score >= 180) out.visitBuckets["180"] += 1;
        if (v.finish) { bestCO = Math.max(bestCO, v.score); out.checkoutHits += 1; out.dartsCo += Math.max(1, v.segments.length); }
      } else {
        out.bust += 1;
      }
      for (const s of v.segments) {
        flatScores.push(v.bust ? 0 : dartScore(s));
        if (verifiedTeam && (s as any).unknown) continue;
        if (s.value === 25 && s.mult === 1) out.hitsBull++;
        else if (s.value === 25 && s.mult === 2) out.hitsDBull++;
        else if (s.value === 0 || s.mult === 0) out.miss++;
        else {
          if (s.value >= 1 && s.value <= 20) out.byNumber[s.value] += 1;
          if (s.mult === 1) out.hitsSingle++;
          else if (s.mult === 2) out.hitsDouble++;
          else if (s.mult === 3) out.hitsTriple++;
        }
      }
    }

    const openingScores = repaired ? repaired.model.legs.map(l => { const playerVisits = l.visits.filter(v => v.playerId === canonicalMatchedId); const opening = playerVisits.flatMap(v => v.darts.map((d,i) => v.bust ? 0 : (v.creditedPoints?.[i] ?? dartScore({value:d.segment,mult:d.multiplier})))); return opening.length >= 9 ? opening.slice(0,9).reduce((a,b)=>a+b,0) : null; }).filter((v): v is number => v !== null) : flatScores.length >= 9 ? [flatScores.slice(0,9).reduce((a,b)=>a+(Number(b)||0),0)] : [];
    for (const first9 of openingScores) {
      out.best9Score = Math.max(out.best9Score, first9);
      if (first9 >= 100) out.first9_100 += 1;
      if (first9 >= 120) out.first9_120 += 1;
      if (first9 >= 140) out.first9_140 += 1;
    }

    const anyRec: any = rec as any;
    const payload: any = anyRec?.payload ?? null;
    // Important: les exports ONLINE ont souvent un root summary minimal et
    // le vrai bloc stats complet dans payload.summary. On privilégie donc
    // payload.summary, sinon les classements online retombent à 0.
    const summary: any = payload?.summary ?? anyRec?.summary ?? null;
    const pickMapValue = (...maps: any[]) => {
      for (const map of maps) {
        const val = x01FindMapValue(map, matchedIds);
        if (Number.isFinite(Number(val))) return Number(val);
      }
      return 0;
    };
    const rankHit = x01FindPlayerRow(summary, matchedIds, matched?.name ?? playerName);
    const legsFromSummary = pickMapValue(summary?.legsWonByPlayer, summary?.legsWinByPlayer, summary?.legsByPlayer, summary?.legsWon, summary?.legsScore, payload?.summary?.legsWonByPlayer) || x01ReadNum(rankHit?.legsWon, rankHit?.lw);
    const setsFromSummary = pickMapValue(summary?.setsWonByPlayer, summary?.setsWinByPlayer, summary?.setsByPlayer, summary?.setsWon, summary?.setsScore, payload?.summary?.setsWonByPlayer) || x01ReadNum(rankHit?.setsWon, rankHit?.sw);
    const side=repaired?.model.sides.find(s=>s.members.includes(canonicalMatchedId));
    const teamWonLegs=side?repaired!.model.legs.filter(l=>l.visits.some(v=>v.finish&&v.sideId===side.id)).length:undefined;
    out.legsWin += teamWonLegs??legsFromSummary;
    out.setsWin += side?Number(repaired?.state.teamSetsWon?.[side.id.slice(5)]??setsFromSummary):setsFromSummary;
    const winnerId = String(anyRec?.winnerId ?? summary?.winnerId ?? payload?.winnerId ?? payload?.summary?.winnerId ?? "");
    if (!verifiedTeam && legsFromSummary <= 0 && matchedIds.some((id) => x01IdMatches(winnerId, id))) out.legsWin += 1;

    const detailed = x01FindMapValue(summary?.detailedByPlayer, matchedIds) || x01FindMapValue(summary?.detailedbyplayer, matchedIds) || null;
    const perPlayerArr = Array.isArray(summary?.perPlayer) ? summary.perPlayer : [];
    const perPlayerHit = perPlayerArr.find((pp: any) => x01PlayerIds(pp).some((id) => matchedIds.some((a) => x01IdMatches(id, a))) || (pname && x01NormName(pp?.name ?? pp?.playerName) === pname));
    const summaryPlayersHit = Array.isArray(summary?.players)
      ? summary.players.find((pp: any) => x01PlayerIds(pp).some((id) => matchedIds.some((a) => x01IdMatches(id, a))) || (pname && x01NormName(pp?.name ?? pp?.playerName) === pname))
      : x01FindMapValue(summary?.players, matchedIds);
    const statSource: any =
      (perPlayerHit && typeof perPlayerHit === "object" ? perPlayerHit : null) ||
      (rankHit && typeof rankHit === "object" ? rankHit : null) ||
      (summaryPlayersHit && typeof summaryPlayersHit === "object" ? summaryPlayersHit : null) ||
      (detailed && typeof detailed === "object" ? detailed : null);
    const liveStatsHit =
      x01FindMapValue(payload?.resume?.state?.liveStatsByPlayer, matchedIds) ||
      x01FindMapValue(payload?.payload?.d?.s?.livestatsbyplayer, matchedIds) ||
      x01FindMapValue(payload?.payload?.d?.s?.liveStatsByPlayer, matchedIds) ||
      x01FindMapValue(summary?.liveStatsByPlayer, matchedIds) ||
      null;
    if (visits.length) {
      const attemptsFromStats = x01ReadNum(statSource?.checkoutAttempts, statSource?.checkoutattempts, statSource?.co, statSource?.checkouts, liveStatsHit?.checkoutAttempts, liveStatsHit?.checkoutattempts);
      const hitsFromStats = x01ReadNum(statSource?.checkoutHits, statSource?.checkoutSuccess, statSource?.checkoutsuccess, statSource?.coHits, statSource?.cohits, liveStatsHit?.checkoutHits, liveStatsHit?.checkouthits, liveStatsHit?.coHits);
      const dartsCoFromStats = x01ReadNum(statSource?.dartsCo, statSource?.dartsCheckout, statSource?.checkoutDarts, statSource?.checkoutdarts, liveStatsHit?.dartsCo, liveStatsHit?.dartsCheckout, liveStatsHit?.checkoutDarts, liveStatsHit?.checkoutdarts);
      out.checkoutAttempts += verifiedTeam?.opportunities ?? (attemptsFromStats || (bestCO > 0 ? 1 : 0));
      // Finishes have already been counted by the visit loop.
      if(!verifiedTeam) out.checkoutHits += hitsFromStats || (bestCO > 0 ? 1 : 0);
      if(!verifiedTeam) out.dartsCo += dartsCoFromStats || (bestCO > 0 ? Math.max(1, visits.find((v:any)=>v.finish)?.segments?.length || 1) : 0);
      const metrics = x01ResolveScoringMetrics(verifiedTeam?null:statSource, {
        pointsScored: scored,
        dartsThrown: darts,
        avg3: darts > 0 ? (scored / darts) * 3 : 0,
      });
      // Une session X01 peut couvrir plusieurs legs/sets : ne jamais plafonner
      // les points au score de départ (301/501), sinon le lifetime est amputé.
      out.scoreTotal += metrics.pointsScored;
      out.darts += metrics.dartsThrown;
      const avg3 = metrics.avg3;
      out.sumAvg3D += avg3;
      out.bestAvg3D = Math.max(out.bestAvg3D, avg3);
      out.bestVisit = Math.max(out.bestVisit, bestVisit, verifiedTeam?0:x01ReadNum(statSource?.bestVisit, statSource?.bv));
      out.bestCheckout = Math.max(out.bestCheckout, bestCO, verifiedTeam?0:x01ReadNum(statSource?.bestCheckout, statSource?.bc));
      out.progression.push({
        avg3D: avg3,
        ts: (rec as any).updatedAt ?? (rec as any).createdAt ?? Date.now(),
        pointsScored: metrics.pointsScored,
        dartsThrown: metrics.dartsThrown,
      });
    } else if (detailed && typeof detailed === "object") {
      const metrics = x01ResolveScoringMetrics({ ...(statSource || {}), ...(detailed || {}) });
      const d = metrics.dartsThrown;
      const avg3 = metrics.avg3;
      out.scoreTotal += metrics.pointsScored;
      out.darts += d;
      out.sumAvg3D += avg3;
      out.bestAvg3D = Math.max(out.bestAvg3D, avg3);
      out.bestVisit = Math.max(out.bestVisit, x01ReadNum(detailed.bestVisit, detailed.bv));
      out.bestCheckout = Math.max(out.bestCheckout, x01ReadNum(detailed.bestCheckout, detailed.bc));
      out.hitsSingle += x01ReadNum(detailed.hits?.S, detailed.hits?.s, detailed.hitsSingle, detailed.hitssingle);
      out.hitsDouble += x01ReadNum(detailed.hits?.D, detailed.hits?.d, detailed.hitsDouble, detailed.hitsdouble);
      out.hitsTriple += x01ReadNum(detailed.hits?.T, detailed.hits?.t, detailed.hitsTriple, detailed.hitstriple);
      out.miss += x01ReadNum(detailed.hits?.M, detailed.hits?.m, detailed.miss);
      out.bust += x01ReadNum(detailed.bust);
      out.hitsBull += x01ReadNum(detailed.bull, detailed.hits?.Bull, detailed.hits?.bull);
      out.hitsDBull += x01ReadNum(detailed.dBull, detailed.dbull, detailed.hits?.DBull, detailed.hits?.dbull);
      const spv = Array.isArray(detailed.scorePerVisit) ? detailed.scorePerVisit : Array.isArray(detailed.scorepervisit) ? detailed.scorepervisit : [];
      for (const score of spv) {
        const sc = Number(score || 0);
        if (sc >= 50) out.visitBuckets["50+"] += 1;
        if (sc >= 60) out.visitBuckets["60+"] += 1;
        if (sc >= 80) out.visitBuckets["80+"] += 1;
        if (sc >= 100) out.visitBuckets["100+"] += 1;
        if (sc >= 120) out.visitBuckets["120+"] += 1;
        if (sc >= 140) out.visitBuckets["140+"] += 1;
        if (sc >= 180) out.visitBuckets["180"] += 1;
      }
      const coAttempts = x01ReadNum(detailed.checkoutAttempts, detailed.checkoutattempts, detailed.co, detailed.checkouts);
      const coHits = x01ReadNum(detailed.checkoutHits, detailed.checkoutSuccess, detailed.checkoutsuccess, detailed.coHits, detailed.cohits) || (x01ReadNum(detailed.bestCheckout, detailed.bc) > 0 ? 1 : 0);
      out.checkoutAttempts += coAttempts || (coHits > 0 ? 1 : 0);
      out.checkoutHits += coHits;
      out.dartsCo += x01ReadNum(detailed.dartsCo, detailed.checkoutDarts, detailed.checkoutdarts) || (coHits > 0 ? 1 : 0);

      const dd = Array.isArray(detailed.dartsDetail) ? detailed.dartsDetail : Array.isArray(detailed.dartsdetail) ? detailed.dartsdetail : [];
      if (dd.length >= 9) {
        const first9 = dd.slice(0, 9).map(parseDart).reduce((sum: number, d: any) => sum + dartScore(d), 0);
        out.best9Score = Math.max(out.best9Score, first9);
        if (first9 >= 100) out.first9_100 += 1;
        if (first9 >= 120) out.first9_120 += 1;
        if (first9 >= 140) out.first9_140 += 1;
      } else if (spv.length >= 3) {
        const first9 = spv.slice(0, 3).reduce((sum: number, v: any) => sum + (Number(v) || 0), 0);
        out.best9Score = Math.max(out.best9Score, first9);
        if (first9 >= 100) out.first9_100 += 1;
        if (first9 >= 120) out.first9_120 += 1;
        if (first9 >= 140) out.first9_140 += 1;
      }

      const hbs = detailed.hitsBySegment || detailed.hitsbysegment || detailed.bySegment || detailed.bysegment || {};
      if (hbs && typeof hbs === "object") {
        Object.entries(hbs).forEach(([seg, val]: any) => {
          const k = Number(seg);
          if (k >= 1 && k <= 20) out.byNumber[k] += x01ReadNum(val?.S, val?.s) + x01ReadNum(val?.D, val?.d) + x01ReadNum(val?.T, val?.t);
        });
      }
      out.progression.push({
        avg3D: avg3,
        ts: (rec as any).updatedAt ?? (rec as any).createdAt ?? Date.now(),
        pointsScored: metrics.pointsScored,
        dartsThrown: metrics.dartsThrown,
      });
    } else {
      // Import / récupération compact : pas de replayDarts ni detailedByPlayer, mais le
      // résumé conserve les valeurs de partie (avg3d, score, remaining, rang, gagnant).
      // Ces valeurs doivent compter dans les stats au lieu de produire "0.0 / 2 matchs".
      const matchedAny: any = matched as any;
      const playerNames = [matchedAny?.name, matchedAny?.displayName, matchedAny?.nickname, playerName, rankHit?.name, rankHit?.playerName]
        .map((v) => String(v ?? "").trim())
        .filter(Boolean);
      const startScore = x01ReadNum(
        (rec as any)?.game?.startScore,
        (rec as any)?.summary?.game?.startScore,
        payload?.summary?.game?.startScore,
        payload?.game?.startScore,
        payload?.resume?.config?.startScore,
        payload?.config?.startScore,
        301
      ) || 301;

      const remainingCandidates = [rankHit?.remaining, rankHit?.finalScore];
      const remainingFromFinalScores = x01FindPlayerMapNumber(summary?.finalScores, matchedIds, playerNames);
      const remainingFromMap = x01FindPlayerMapNumber(summary?.remainingByPlayer, matchedIds, playerNames);
      const hasRemaining =
        remainingCandidates.some((v) => v !== undefined && v !== null && Number.isFinite(Number(v))) ||
        (summary?.finalScores && typeof summary.finalScores === "object" &&
          (matchedIds.some((id) => Object.keys(summary.finalScores).some((key) => x01IdMatches(key, id))) ||
           playerNames.some((name) => Object.keys(summary.finalScores).some((key) => x01NormName(key) === x01NormName(name))))) ||
        (summary?.remainingByPlayer && typeof summary.remainingByPlayer === "object" &&
          (matchedIds.some((id) => Object.keys(summary.remainingByPlayer).some((key) => x01IdMatches(key, id))) ||
           playerNames.some((name) => Object.keys(summary.remainingByPlayer).some((key) => x01NormName(key) === x01NormName(name)))));
      const remaining = hasRemaining
        ? x01ReadNum(...remainingCandidates, remainingFromFinalScores, remainingFromMap)
        : 0;
      const avg3 = x01ReadNum(
        statSource?.avg3,
        statSource?.avg3D,
        statSource?.avg3d,
        x01FindPlayerMapNumber(summary?.avg3d, matchedIds, playerNames),
        x01FindPlayerMapNumber(summary?.avg3D, matchedIds, playerNames),
        x01FindPlayerMapNumber(summary?.avg3ByPlayer, matchedIds, playerNames),
        x01FindPlayerMapNumber(summary?.average3ByPlayer, matchedIds, playerNames)
      );
      const metrics = x01ResolveScoringMetrics(statSource, {
        pointsScored: hasRemaining && remaining >= 0 && remaining <= startScore ? startScore - remaining : undefined,
        avg3,
      });

      out.scoreTotal += metrics.pointsScored;
      out.darts += metrics.dartsThrown;
      out.sumAvg3D += metrics.avg3;
      out.bestAvg3D = Math.max(out.bestAvg3D, metrics.avg3);
      out.bestVisit = Math.max(out.bestVisit, x01ReadNum(statSource?.bestVisit, statSource?.bv, x01FindPlayerMapNumber(summary?.bestVisitByPlayer, matchedIds, playerNames)));
      out.bestCheckout = Math.max(out.bestCheckout, x01ReadNum(statSource?.bestCheckout, statSource?.bestCO, statSource?.bestCo, statSource?.bc, x01FindPlayerMapNumber(summary?.bestCheckoutByPlayer, matchedIds, playerNames)));

      // Conserver toute donnée granulaire si elle existe malgré l'absence de replay.
      out.hitsSingle += x01ReadNum(statSource?.hits?.S, statSource?.hits?.s, statSource?.hitsSingle, statSource?.hitssingle);
      out.hitsDouble += x01ReadNum(statSource?.hits?.D, statSource?.hits?.d, statSource?.hitsDouble, statSource?.hitsdouble);
      out.hitsTriple += x01ReadNum(statSource?.hits?.T, statSource?.hits?.t, statSource?.hitsTriple, statSource?.hitstriple);
      out.miss += x01ReadNum(statSource?.hits?.M, statSource?.hits?.m, statSource?.miss, statSource?.misses);
      out.bust += x01ReadNum(statSource?.bust, statSource?.busts);
      out.hitsBull += x01ReadNum(statSource?.bull, statSource?.hits?.Bull, statSource?.hits?.bull);
      out.hitsDBull += x01ReadNum(statSource?.dBull, statSource?.dbull, statSource?.hits?.DBull, statSource?.hits?.dbull);

      const coAttempts = x01ReadNum(statSource?.checkoutAttempts, statSource?.checkoutattempts, statSource?.coAttempts, statSource?.checkouts);
      const coHits = x01ReadNum(statSource?.checkoutHits, statSource?.checkoutSuccess, statSource?.checkoutsuccess, statSource?.coHits, statSource?.cohits);
      if (coAttempts > 0 || coHits > 0) {
        out.checkoutAttempts += coAttempts;
        out.checkoutHits += Math.min(coHits || (out.bestCheckout > 0 ? 1 : 0), coAttempts || coHits || 1);
      } else {
        const winnerIdCompact = String(summary?.winnerId ?? payload?.winnerId ?? payload?.summary?.winnerId ?? "");
        const winnerNameCompact = x01NormName(summary?.winnerName ?? payload?.winnerName ?? payload?.summary?.winnerName);
        const isWinnerCompact =
          statSource?.isWinner === true ||
          statSource?.result === "WIN" ||
          x01ReadNum(statSource?.rank, statSource?.place, statSource?.position) === 1 ||
          matchedIds.some((id) => x01IdMatches(winnerIdCompact, id)) ||
          (!!winnerNameCompact && playerNames.some((name) => x01NormName(name) === winnerNameCompact));
        if (isWinnerCompact) {
          // Un gagnant arrivé à 0 a forcément réussi au moins un checkout. Le nombre
          // total de tentatives n'est en revanche pas reconstructible : on le marque inconnu.
          out.checkoutHits += 1;
          out.checkoutAttemptsUnknown += 1;
        }
      }

      // V129: garder UNE entrée chronologique par match, même si l'AVG3D est absente.
      // Le niveau actuel doit sélectionner les 10 derniers MATCHS X01 d'abord,
      // puis calculer l'AVG3D avec les valeurs réellement disponibles dans cette fenêtre.
      out.progression.push({
        avg3D: metrics.avg3,
        ts: (rec as any).updatedAt ?? (rec as any).createdAt ?? Date.now(),
        pointsScored: metrics.pointsScored,
        dartsThrown: metrics.dartsThrown,
      });
    }
  }

  out.progression.sort((a, b) => a.ts - b.ts);
  return out;
}

// ============================================================
// X01 LEVEL SEMANTICS (V127)
// - "global"  = AVG3D across the complete X01 history for the player
// - "current" = AVG3D computed inside the 10 latest X01 matches (and nowhere else)
// This helper is deliberately shared by Home / StatsHub / Profiles / star rings
// so the "last 10" window can never masquerade as the lifetime aggregate again.
// ============================================================
export type X01LevelSnapshot = {
  lifetimeAvg3D: number;
  currentAvg3D: number;
  lifetimeMatches: number;
  currentMatches: number;
  currentLimit: number;
};

export function computeX01LevelSnapshot(
  agg: any,
  currentLimit = 10
): X01LevelSnapshot {
  const lifetimeMatches = Math.max(0, Number(agg?.sessions || 0) || 0);
  const safeLimit = Math.max(1, Math.floor(Number(currentLimit || 10)) || 10);

  // Une seule définition partout : AVG3 lifetime = total points X01 / total
  // fléchettes X01 × 3. La moyenne simple des moyennes de parties est seulement
  // un fallback pour les très vieux enregistrements sans compteurs récupérables.
  const lifetimeDarts = Math.max(0, Number(agg?.darts || 0) || 0);
  const lifetimePoints = Math.max(0, Number(agg?.scoreTotal || 0) || 0);
  let lifetimeAvg3D = lifetimeDarts > 0
    ? (lifetimePoints / lifetimeDarts) * 3
    : (lifetimeMatches > 0 && Number(agg?.sumAvg3D || 0) > 0
      ? Number(agg.sumAvg3D) / lifetimeMatches
      : 0);

  const progression = (Array.isArray(agg?.progression) ? agg.progression : [])
    .map((row: any) => {
      const rawTs = row?.ts ?? row?.date ?? row?.updatedAt ?? row?.createdAt ?? 0;
      const numericTs = Number(rawTs);
      const parsedTs = typeof rawTs === "string" && !Number.isFinite(numericTs) ? Date.parse(rawTs) : numericTs;
      return {
        avg3D: Number(row?.avg3D ?? row?.avg3 ?? 0),
        pointsScored: Math.max(0, Number(row?.pointsScored ?? row?.points ?? 0) || 0),
        dartsThrown: Math.max(0, Number(row?.dartsThrown ?? row?.darts ?? 0) || 0),
        ts: Number.isFinite(parsedTs) ? Number(parsedTs) : 0,
      };
    })
    .filter((row: any) => Number.isFinite(row.ts))
    .sort((a: any, b: any) => a.ts - b.ts);

  // IMPORTANT V129 : on sélectionne d'abord les 10 derniers MATCHS X01.
  const currentRows = progression.slice(-safeLimit);
  const currentMatches = Math.min(lifetimeMatches, currentRows.length);
  const currentDarts = currentRows.reduce((sum: number, row: any) => sum + (row.dartsThrown > 0 ? row.dartsThrown : 0), 0);
  const currentPoints = currentRows.reduce((sum: number, row: any) => sum + (row.dartsThrown > 0 ? row.pointsScored : 0), 0);
  const validCurrentRows = currentRows.filter((row: any) => Number.isFinite(row.avg3D) && row.avg3D > 0);
  const currentAvg3D = validCurrentRows.length > 0
    ? (currentDarts > 0
      ? (currentPoints / currentDarts) * 3
      : validCurrentRows.reduce((sum: number, row: any) => sum + row.avg3D, 0) / validCurrentRows.length)
    : 0;

  return {
    lifetimeAvg3D: Number.isFinite(lifetimeAvg3D) ? lifetimeAvg3D : 0,
    currentAvg3D: Number.isFinite(currentAvg3D) ? currentAvg3D : 0,
    lifetimeMatches,
    currentMatches,
    currentLimit: safeLimit,
  };
}

