import {isTrainingX01EvidenceRecord} from "../x01StatEvidence";
/**
 * MSS competitions — bridge between played X01 history, manual results and the
 * match snapshots used by the local / public tournament views.
 * Missing throws are deliberately kept missing, never inferred from scores.
 */
import { x01CheckoutEvidence, knownX01Count } from "../x01StatEvidence";
import { History } from "../history";
import { x01LinkedSummary } from "./linkedX01Summary";
import { legacyLinkedOriginalId } from "./competitionHistoryPolicy";
import { computeDescentStats } from "./descentStats";

const recordCache = new Map<string, any>();
const inFlight = new Map<string, Promise<any>>();
const finite = (value: any): number | null => {
  if (value === "" || value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export function getTournamentSummary(match: any): any {
  const record = match?.resultData;
  return record?.summary || record?.payload?.summary || match?.summary || match?.payload?.summary || record?.payload?.stats || match?.payload?.stats || null;
}

function playerEntry(summary: any, id: string): any {
  const raw = summary?.perPlayer || summary?.detailedByPlayer || {};
  if (Array.isArray(raw)) {
    return raw.find((entry: any) => String(entry?.playerId || entry?.id || "") === id) || {};
  }
  return raw?.[id] || {};
}

function readPlayerNumber(summary: any, id: string, localNames: string[], mapNames: string[]): number | null {
  const person = playerEntry(summary, id);
  for (const name of localNames) {
    const n = finite(person?.[name]);
    if (n !== null) return n;
  }
  for (const name of mapNames) {
    const n = finite(summary?.[name]?.[id]);
    if (n !== null) return n;
  }
  const legacy = summary?.legacy || {};
  for (const name of mapNames) {
    const n = finite(legacy?.[name]?.[id]);
    if (n !== null) return n;
  }
  return null;
}

function visitScore(entry: any): number | null {
  if (typeof entry === "number") return finite(entry);
  if (!entry || typeof entry !== "object") return null;
  for (const key of ["score", "total", "points", "value"]) {
    const n = finite(entry?.[key]);
    if (n !== null) return n;
  }
  if (Array.isArray(entry.darts)) {
    const values = entry.darts.map((d: any) => finite(typeof d === "number" ? d : d?.value ?? d?.score));
    return values.every((v: number | null) => v !== null) ? values.reduce((sum: number, v: number | null) => sum + Number(v), 0) : null;
  }
  return null;
}

export function getTournamentVisitsForPlayer(summary: any, id: string): number[] {
  if (!summary) return [];
  const person = playerEntry(summary, id);
  const candidates = [
    summary?.manualVisitScores?.[id],
    summary?.visitsHistoryByPlayer?.[id],
    summary?.volleyHistoryByPlayer?.[id],
    summary?.visitsByPlayer?.[id],
    summary?.scoresByVisit?.[id],
    person?.visitsHistory,
    person?.volleyHistory,
    person?.turns,
  ];
  const found = candidates.find((candidate) => Array.isArray(candidate) && candidate.length);
  return Array.isArray(found) ? found.map(visitScore).filter((value): value is number => value !== null) : [];
}

export type TournamentPlayerMetrics = {
  avg3: number | null;
  darts: number | null;
  points: number | null;
  visits: number | null;
  bestVisit: number | null;
  bestCheckout: number | null;
  visits100: number | null;
  visits140: number | null;
  visits180: number | null;
  checkoutAttempts: number | null;
  checkoutSuccesses: number | null;
  checkoutRate:number|null;
  aimedAttempts:number|null;
  aimedSuccesses:number|null;
  aimedRate:number|null;
  fastestLeg: number | null;
  bestThreeVisits: number | null;
  avgLeg: number | null;
  recordedVisitScores: number[];
};

export function getTournamentPlayerMetrics(summary: any, id: string): TournamentPlayerMetrics {
  const visits = getTournamentVisitsForPlayer(summary, id);
  const fallbackVisitMax = visits.length ? Math.max(...visits) : null;
  const storedAvg = readPlayerNumber(summary, id, ["avg3", "avg3D", "avg3d", "average3", "threeDartAvg"], ["avg3ByPlayer", "average3", "threeDartAvg", "avg3"]);
  const darts = readPlayerNumber(summary, id, ["darts", "dartsThrown", "totalDarts"], ["dartsByPlayer", "totalDarts", "dartsThrown", "darts"]);
  const sumVisits = visits.length ? visits.reduce((a, b) => a + b, 0) : null;
  const points = readPlayerNumber(summary, id, ["pointsScored", "points", "totalScore", "totalScored", "totalPoints"], ["pointsByPlayer", "totalScoredByPlayer", "pointsScoredByPlayer"]) ?? sumVisits;
  const avg3=darts!==null&&darts>0&&points!==null&&points>=0?points*3/darts:storedAvg;
  const bestVisit = readPlayerNumber(summary, id, ["bestVisit", "bestScore", "highVisit"], ["bestVisitByPlayer", "bestVisit", "bestScore", "highVisit"]) ?? fallbackVisitMax;
  const bestCheckout = readPlayerNumber(summary, id, ["bestCheckout", "highCheckout"], ["bestCheckoutByPlayer", "bestCheckout", "highCheckout"]);
  const visitsCount = readPlayerNumber(summary, id, ["visits"], ["visitsByPlayer"]) ?? (visits.length ? visits.length : null);
  const visits100 = readPlayerNumber(summary, id, ["visits100", "scores100"], ["visits100", "scores100", "hits100"]) ?? (visits.length ? visits.filter((v) => v >= 100).length : null);
  const visits140 = readPlayerNumber(summary, id, ["visits140", "scores140"], ["visits140", "scores140", "hits140"]) ?? (visits.length ? visits.filter((v) => v >= 140).length : null);
  const visits180 = readPlayerNumber(summary, id, ["visits180", "scores180"], ["visits180", "scores180", "hits180"]) ?? (visits.length ? visits.filter((v) => v >= 180).length : null);
  const checkout=x01CheckoutEvidence(
    readPlayerNumber(summary,id,["checkoutAttempts","coAttempts","attemptsOnCheckout"],["checkoutAttempts","attemptsOnCheckout"]),
    readPlayerNumber(summary,id,["checkoutSuccesses","checkoutHits","coHits","coSuccess","checkouts"],["checkoutSuccesses","checkoutHits","checkouts"]));
  const checkoutAttempts=checkout.attempts,checkoutSuccesses=checkout.successes;
  const checkoutRate=checkoutAttempts!==null&&checkoutAttempts>0&&checkoutSuccesses!==null?100*checkoutSuccesses/checkoutAttempts:null;
  const person=playerEntry(summary,id);
  const archived=summary?.proDoubleStatsV1;
  const stored=archived?.version===1&&Array.isArray(archived.players)?archived.players.find((p:any)=>p.id===id)?.aimed:undefined;
  const aimed=person.x01AimedDoubles??stored;
  const aimedAttempts=knownX01Count(aimed?.attempts),aimedSuccesses=knownX01Count(aimed?.successes);
  const covered=aimed&&knownX01Count(aimed.unknown)===0&&knownX01Count(aimed.scoreOnly)===0&&knownX01Count(aimed.syntheticDarts)===0&&(person.x01AimedDoubles?person.x01AimedIncomplete===false:archived?.incomplete===false);
  const aimedRate=covered&&aimedAttempts!==null&&aimedAttempts>0&&aimedSuccesses!==null&&aimedSuccesses<=aimedAttempts?100*aimedSuccesses/aimedAttempts:null;
  const legs = Array.isArray(summary?.legs) ? summary.legs : [];
  const legAvgs = legs.map((leg: any) => readPlayerNumber(leg?.summary || leg?.stats || leg, id, ["avg3", "average3"], ["avg3ByPlayer"])).filter((v: number | null): v is number => v !== null && v > 0);
  const descent = computeDescentStats(summary, id);
  const fastestLeg = descent.fastestLegDarts;
  const bestThreeVisits = descent.bestThreeVisits;
  const avgLeg = readPlayerNumber(summary, id, ["avgLeg", "averagePerLeg"], ["averagePerLeg", "avgPerLeg", "avgLeg"]) ?? (legAvgs.length ? Math.max(...legAvgs) : null);
  return { avg3, darts, points, visits: visitsCount, bestVisit, bestCheckout, visits100, visits140, visits180, checkoutAttempts, checkoutSuccesses, checkoutRate, aimedAttempts, aimedSuccesses, aimedRate, fastestLeg, bestThreeVisits, avgLeg, recordedVisitScores: visits };
}

export async function getTournamentHistoryRecord(historyMatchId: string): Promise<any> {
  const id = String(historyMatchId || "");
  if (!id) return null;
  if (recordCache.has(id)) return recordCache.get(id);
  const running = inFlight.get(id);
  if (running) return running;
  const work = (async () => {
    try {
      const record = await History.get(id);
      if(isTrainingX01EvidenceRecord(record))return null;
      if (record) recordCache.set(id, record);
      return record || null;
    } catch (error) {
      console.warn("[Competition stats] Historique inaccessible", id, error);
      return null;
    } finally { inFlight.delete(id); }
  })();
  inFlight.set(id, work);
  return work;
}

export async function hydrateTournamentMatches(matches: any[]): Promise<any[]> {
  if (!Array.isArray(matches) || !matches.length) return matches || [];
  const result = matches.slice();
  const pending = result.map((match, index) => ({ match, index })).filter(({ match }) =>
    match?.status === "done" && !!match?.historyMatchId && (!getTournamentSummary(match) || !!legacyLinkedOriginalId(match.historyMatchId))
  );
  // Small parallel batches avoid overwhelming IndexedDB on large competitions.
  for (let cursor = 0; cursor < pending.length; cursor += 8) {
    await Promise.all(pending.slice(cursor, cursor + 8).map(async ({ match, index }) => {
      const originalId = legacyLinkedOriginalId(match.historyMatchId) || String(match.historyMatchId);
      const record = await getTournamentHistoryRecord(originalId);
      const summary = record?.kind === "x01" ? x01LinkedSummary(record) : record?.payload?.summary || record?.summary;
      if (!summary) return;
      result[index] = { ...match, resultData: { summary, payload: { summary } } };
    }));
  }
  return result;
}
