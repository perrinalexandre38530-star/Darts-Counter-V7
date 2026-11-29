import type { TrainingDetailedSession } from "./trainingStatsHub";

// Keep the live attempt out of its own comparison baseline, including after saving.
export function previousExerciseSessions(rows: TrainingDetailedSession[], exerciseId: string, startedAt?: number) {
  return rows.filter(row => String(row.metrics?.exerciseId || row.config?.exerciseId || "") === exerciseId &&
    (startedAt == null || (Number.isFinite(row.endedAt) && row.endedAt <= startedAt && row.startedAt !== startedAt)))
    .sort((a,b) => (b.endedAt || 0) - (a.endedAt || 0));
}
export function measuredScore(value: unknown): number | null {
  const score = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isFinite(score) && score >= 0 && score <= 100 ? Math.round(score) : null;
}
export function buildExerciseInsights(history: TrainingDetailedSession[]) {
  const measured = history.flatMap(row => {
    const score = measuredScore(row.metrics?.performanceScore);
    return score === null ? [] : [{ row, score }];
  });
  const recent = measured.slice(0,5);
  const best = measured.reduce<typeof measured[number] | null>((winner, item) => !winner || item.score > winner.score ? item : winner, null);
  const successful = history.filter(row => row.success === true);
  const dartCounts = successful.map(row => row.darts).filter(n => Number.isFinite(n) && n > 0);
  const points = history.map(row=>row.points).filter(n=>Number.isFinite(n) && n >= 0);
  return { recent, best, measuredCount: measured.length, last: measured[0] ?? null,
    average: recent.length ? Math.round(recent.reduce((sum,item)=>sum+item.score,0)/recent.length) : null,
    successes: successful.length, successRate: history.length ? Math.round(successful.length/history.length*100) : null,
    fewestDarts: dartCounts.length ? Math.min(...dartCounts) : null,
    maxPoints: points.length ? Math.max(...points) : null };
}
export type TrainingPlanStep = { title:string; status:"success"|"failed"|"current"|"pending"|"unknown"; performance?:number|null };
export function buildLivePlanSteps(titles: string[], index: number, results: Array<{success:boolean;performanceScore:number}|null|undefined>): TrainingPlanStep[] {
  return titles.map((title,i) => {
    const result=results[i];
    return {title,status:result ? (result.success ? "success" : "failed") : i===index ? "current" : i<index ? "unknown" : "pending", performance:result ? measuredScore(result.performanceScore) : null};
  });
}
