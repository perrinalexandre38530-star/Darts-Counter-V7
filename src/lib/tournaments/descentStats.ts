/**
 * MSS/X01 — records calculated from documented leg and visit history.
 * A score or a BO result is never sufficient to infer dart counts.
 * The fastest completed leg (minimum real darts) and the best run of three
 * consecutive visits are separate, non-interchangeable records.
 */
export type DescentStats = {
  fastestLegDarts: number | null;
  fastestLegIndex: number | null;
  bestThreeVisits: number | null;
  bestThreeVisitsLegIndex: number | null;
  bestThreeVisitsStart: number | null;
};

const positiveInt = (value: any): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
};
const finiteScore = (value: any): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 && number <= 180 ? number : null;
};
const playerStats = (summary: any, id: string) => {
  const table = summary?.perPlayer || summary?.detailedByPlayer || {};
  return Array.isArray(table)
    ? table.find((row: any) => String(row?.playerId || row?.id || "") === id) || {}
    : table?.[id] || {};
};
const explicitDarts = (summary: any, id: string): number | null => {
  const player = playerStats(summary, id);
  for (const raw of [player?.darts, player?.dartsThrown, player?.totalDarts,
    summary?.dartsByPlayer?.[id], summary?.totalDarts?.[id], summary?.dartsThrown?.[id]]) {
    const count = positiveInt(raw);
    if (count !== null) return count;
  }
  return null;
};
function visitRaw(summary: any, id: string): any[] {
  const player = playerStats(summary, id);
  const candidates = [summary?.manualVisitScores?.[id], summary?.visitsHistoryByPlayer?.[id],
    summary?.volleyHistoryByPlayer?.[id], summary?.visitsByPlayer?.[id],
    summary?.scoresByVisit?.[id], player?.visitsHistory, player?.volleyHistory, player?.turns];
  const found = candidates.find((candidate) => Array.isArray(candidate) && candidate.length);
  return Array.isArray(found) ? found : [];
}
function visitScore(entry: any): number | null {
  if (typeof entry === "number") return finiteScore(entry);
  if (!entry || typeof entry !== "object") return null;
  // A bust contributes zero points to a successful descent.
  if (entry.bust === true || entry.isBust === true) return 0;
  for (const key of ["score", "total", "points", "value"]) {
    const score = finiteScore(entry[key]);
    if (score !== null) return score;
  }
  return null;
}
function visitDartCount(entry: any): number | null {
  const explicit = positiveInt(entry?.dartsThrown ?? entry?.dartCount ?? entry?.throwsCount);
  if (explicit !== null) return explicit;
  // Only trust the length if the thrown darts are explicitly recorded, not
  // padded with MISS placeholders. Manual total-score visits have no count.
  const darts = entry?.throws;
  if (Array.isArray(darts) && darts.length > 0 && darts.length <= 3) return darts.length;
  return null;
}
function legWinnerId(leg: any): string {
  return String(leg?.winnerId || leg?.summary?.winnerId || leg?.stats?.winnerId || "");
}
function legDartCount(leg: any, id: string): number | null {
  if (legWinnerId(leg) !== id) return null;
  const summary = leg?.summary || leg?.stats || leg;
  const visits = visitRaw(summary, id);
  const last = visits[visits.length - 1];
  const hasFinishEvidence = last?.checkout === true || last?.isCheckout === true || Number(last?.remainAfter) === 0;
  const counts = visits.map(visitDartCount);
  if (visits.length && hasFinishEvidence && counts.every((count) => count !== null)) {
    return counts.reduce((sum: number, count) => sum + Number(count), 0);
  }
  // Winning leg + explicitly recorded number of darts is sufficient. Do not
  // derive it from a score or count every visit as three darts.
  return explicitDarts(summary, id);
}

export function computeDescentStats(summary: any, id: string): DescentStats {
  const empty: DescentStats = {
    fastestLegDarts: null, fastestLegIndex: null,
    bestThreeVisits: null, bestThreeVisitsLegIndex: null, bestThreeVisitsStart: null,
  };
  if (!summary || !id) return empty;
  const result = { ...empty };
  const legs: any[] = Array.isArray(summary.legs) ? summary.legs
    : Array.isArray(summary.sets) ? summary.sets.flatMap((set: any) => Array.isArray(set?.legs) ? set.legs : [])
    : [];

  legs.forEach((leg, index) => {
    const count = legDartCount(leg, id);
    if (count !== null && (result.fastestLegDarts === null || count < result.fastestLegDarts)) {
      result.fastestLegDarts = count;
      result.fastestLegIndex = index + 1;
    }
  });
  // Legacy histories can store a validated winner's best leg directly.
  if (result.fastestLegDarts === null) {
    const player = playerStats(summary, id);
    for (const field of [player?.fastestLeg, player?.bestLegDarts,
      summary?.fastestLeg?.[id], summary?.bestLegDarts?.[id], summary?.fastestLegByPlayer?.[id]]) {
      const value = positiveInt(field);
      if (value !== null && (result.fastestLegDarts === null || value < result.fastestLegDarts)) result.fastestLegDarts = value;
    }
  }
  const groups = legs.length
    ? legs.map((leg, index) => ({ rows: visitRaw(leg?.summary || leg?.stats || leg, id), leg: index + 1 }))
    : [{ rows: visitRaw(summary, id), leg: null as number | null }];
  // Never run a 3-visit streak across two different legs (score reset).
  for (const group of groups) {
    const scores = group.rows.map(visitScore);
    for (let i = 0; i + 2 < scores.length; i++) {
      const window = scores.slice(i, i + 3);
      if (window.some((score) => score === null)) continue;
      const total = window.reduce((sum: number, score) => sum + Number(score), 0);
      if (result.bestThreeVisits === null || total > result.bestThreeVisits) {
        result.bestThreeVisits = total;
        result.bestThreeVisitsLegIndex = group.leg;
        result.bestThreeVisitsStart = i + 1;
      }
    }
  }
  if (result.bestThreeVisits === null) {
    // Already validated/saved in a tournament snapshot (e.g. spectator view).
    const stored = positiveInt(summary?.bestThreeVisitsByPlayer?.[id]);
    if (stored !== null) result.bestThreeVisits = stored;
  }
  return result;
}
