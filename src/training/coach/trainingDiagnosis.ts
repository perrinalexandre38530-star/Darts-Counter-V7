import { comparableRecentDelta } from "../stats/trainingHistoryCompare";
import type { TrainingDetailedSession } from "../stats/trainingStatsHub";
import { TRAINING_FAMILY_META, TRAINING_EXERCISE_CATALOG, isTrainingTechnique, type TrainingExerciseFamily } from "../catalog/trainingExerciseCatalog";

export type TrainingFamilyDiagnosis = {
  family: TrainingExerciseFamily;
  label: string;
  sessions: number;
  accuracyPct: number;
  successPct: number;
  score: number;
  recentScore: number;
  trend: number;
  trendMeasured?: boolean;
  precisionMeasured?: boolean;
  evidence?: "provisional" | "established";
};

const families = Object.keys(TRAINING_FAMILY_META) as TrainingExerciseFamily[];

function inferredFamily(row: TrainingDetailedSession): TrainingExerciseFamily | null {
  const exerciseId = String(row?.metrics?.exerciseId || row?.config?.exerciseId || "");
  const exercise = TRAINING_EXERCISE_CATALOG.find(e => e.id === exerciseId);
  if (exercise && isTrainingTechnique(exercise)) return null;
  if (row.modeId === "training_lab" && exerciseId && !exercise) return null;
  const explicit = String(row?.metrics?.family || row?.config?.family || "") as TrainingExerciseFamily;
  if (exercise && families.includes(exercise.family)) return exercise.family;
  if (families.includes(explicit)) return explicit;
  const mode = String(row?.modeId || "");
  if (mode.includes("double")) return "doubles";
  if (mode.includes("precision") || mode.includes("clock")) return "precision";
  if (mode.includes("bull")) return "bull";
  if (mode.includes("repeat") || mode.includes("ghost")) return "regularity";
  if (mode.includes("x01") || mode.includes("time_attack")) return "scoring";
  return null;
}

function measuredPrecision(row: TrainingDetailedSession) {
  return row.metrics?.precisionUnavailable !== true && !Number(row.metrics?.aggregatedDarts || 0)
    && Number.isFinite(row.darts) && row.darts > 0 && Number.isFinite(row.hits) && row.hits >= 0 && row.hits <= row.darts;
}
function measuredPerformance(row: TrainingDetailedSession): number | null {
  if (!(row.darts > 0)) return null;
  const explicit = row.metrics?.performanceScore ?? row.metrics?.trainingPerformancePct;
  if (typeof explicit === "number" && Number.isFinite(explicit) && explicit >= 0 && explicit <= 100) return explicit;
  // Legacy without a measured performance: only use exact target-hit trials.
  const exercise = TRAINING_EXERCISE_CATALOG.find(e => e.id === String(row.metrics?.exerciseId || row.config?.exerciseId || ""));
  return measuredPrecision(row) && exercise && ["target_hits", "sequence"].includes(exercise.engine)
    ? (row.hits / row.darts * 65 + (row.success ? 35 : 0)) : null;
}
function evidenceRows(sessions: TrainingDetailedSession[], family: TrainingExerciseFamily) {
  const seen = new Set<string>();
  return [...(sessions || [])].sort((a,b)=>Number(b.endedAt||0)-Number(a.endedAt||0)).filter(row=>{
    if (inferredFamily(row)!==family || measuredPerformance(row)===null || (row.id && seen.has(row.id))) return false;
    if(row.id) seen.add(row.id);
    return true;
  });
}
function computeScore(rows: TrainingDetailedSession[]) {
  const exact = rows.filter(measuredPrecision);
  const darts = exact.reduce((sum,row)=>sum+row.darts,0);
  const hits = exact.reduce((sum,row)=>sum+row.hits,0);
  const scores = rows.map(measuredPerformance).filter((v):v is number=>v!==null);
  return { accuracyPct: darts ? hits/darts*100 : 0, precisionMeasured: darts>0,
    successPct: rows.length ? rows.filter(r=>r.success).length/rows.length*100 : 0,
    score: scores.length ? scores.reduce((a,b)=>a+b,0)/scores.length : 0 };
}

export function buildTrainingDiagnosis(sessions: TrainingDetailedSession[]): TrainingFamilyDiagnosis[] {
  return families.map((family) => {
    const rows = evidenceRows(sessions, family);
    const total = computeScore(rows);
    const recentRows = rows.slice(0, 5);
    const recent = computeScore(recentRows);
    const measuredTrend = comparableRecentDelta(rows, sample => computeScore(sample).score);
    return {
      family,
      label: TRAINING_FAMILY_META[family].label,
      sessions: rows.length,
      accuracyPct: total.accuracyPct,
      precisionMeasured: total.precisionMeasured,
      evidence: rows.length >= 3 ? "established" : "provisional",
      successPct: total.successPct,
      score: total.score,
      recentScore: recent.score,
      trend: measuredTrend ?? 0,
      trendMeasured: measuredTrend !== null,
    };
  });
}

export function chooseRecommendedFamily(rows: TrainingFamilyDiagnosis[]): TrainingExerciseFamily {
  const unpracticed = rows.find((row) => row.sessions === 0);
  if (unpracticed) return unpracticed.family;
  const practiced = rows.filter((row) => row.sessions > 0);
  if (!practiced.length) return "precision";
  return [...practiced].sort((a, b) => a.recentScore - b.recentScore || a.sessions - b.sessions)[0].family;
}

export function buildCoachPrescription(rows: TrainingFamilyDiagnosis[]) {
  const family = chooseRecommendedFamily(rows);
  const row = rows.find((item) => item.family === family);
  const meta = TRAINING_FAMILY_META[family];
  const secondary = [...rows]
    .filter((item) => item.family !== family && item.sessions > 0)
    .sort((a, b) => a.recentScore - b.recentScore)[0];

  if (!row || row.sessions === 0) {
    return {
      family,
      title: `Awena recommande : découvrir ${meta.label}`,
      body: `Tu n'as pas encore assez de données sur cette compétence. Une séance ciblée permettra d'établir une première référence fiable.`,
    };
  }

  const trendText = row.trendMeasured === false ? "Il faut davantage de séances comparables pour mesurer la tendance." : row.trend > 3 ? "La tendance récente est positive." : row.trend < -3 ? "La tendance récente recule : on remet cette compétence au centre de la séance." : "La tendance est stable : on cherche maintenant plus de régularité.";
  return {
    family,
    title: `Awena recommande : renforcer ${meta.label}`,
    body: `${row.precisionMeasured === false ? "Précision non mesurée" : `${Math.round(row.accuracyPct)} % de précision`} sur ${row.sessions} séance${row.sessions > 1 ? "s" : ""}. ${trendText}${secondary ? ` En second axe : ${secondary.label}.` : ""}`,
  };
}

export type TrainingProgressPoint = {
  endedAt: number;
  score: number;
  accuracyPct: number;
  success: boolean;
  exerciseId: string | null;
};

export type TrainingFamilyProgression = {
  family: TrainingExerciseFamily;
  label: string;
  sessions: number;
  recentAverage: number;
  previousAverage: number;
  bestScore: number;
  delta: number;
  streak: number;
  points: TrainingProgressPoint[];
};

function performanceScoreOf(row: TrainingDetailedSession) {
  return measuredPerformance(row) ?? 0;
}

function average(values: number[]) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function buildTrainingProgression(sessions: TrainingDetailedSession[]): TrainingFamilyProgression[] {
  return families.map((family) => {
    const rows = evidenceRows(sessions, family);

    const recentRows = rows.slice(0, 5);
    const previousRows = rows.slice(5, 10);
    const recentAverage = average(recentRows.map(performanceScoreOf));
    const previousAverage = average(previousRows.map(performanceScoreOf));
    const bestScore = rows.reduce((best, row) => Math.max(best, performanceScoreOf(row)), 0);

    let streak = 0;
    for (const row of rows) {
      if (!row.success) break;
      streak += 1;
    }

    return {
      family,
      label: TRAINING_FAMILY_META[family].label,
      sessions: rows.length,
      recentAverage,
      previousAverage,
      bestScore,
      delta: comparableRecentDelta(rows, sample => average(sample.map(performanceScoreOf))) ?? 0,
      streak,
      points: rows.slice(0, 10).reverse().map((row) => ({
        endedAt: Number(row.endedAt || 0),
        score: performanceScoreOf(row),
        accuracyPct: Math.max(0, Number(row.accuracyPct || 0)),
        success: !!row.success,
        exerciseId: String(row?.metrics?.exerciseId || row?.config?.exerciseId || "") || null,
      })),
    };
  });
}


export type TrainingGoalStatus = {
  family: TrainingExerciseFamily;
  label: string;
  current: number;
  goal: number;
  gap: number;
  reached: boolean;
};

export function buildTrainingGoalStatuses(
  rows: TrainingFamilyDiagnosis[],
  goals: Partial<Record<TrainingExerciseFamily, number>>
): TrainingGoalStatus[] {
  return families.map((family) => {
    const row = rows.find((item) => item.family === family);
    const current = Math.max(0, Math.min(100, Number(row?.recentScore || 0)));
    const goal = Math.max(20, Math.min(100, Number(goals?.[family] ?? 70)));
    return {
      family,
      label: TRAINING_FAMILY_META[family].label,
      current,
      goal,
      gap: Math.max(0, goal - current),
      reached: Boolean(row && row.sessions >= 3 && current >= goal),
    };
  });
}

export function chooseGoalPriorityFamily(
  rows: TrainingFamilyDiagnosis[],
  goals: Partial<Record<TrainingExerciseFamily, number>>,
  deadlines: Partial<Record<TrainingExerciseFamily, string | null>> = {}
): TrainingExerciseFamily {
  const statuses = buildTrainingGoalStatuses(rows, goals);
  const withEvidence = statuses.filter((status) => {
    const row = rows.find((item) => item.family === status.family);
    return Number(row?.sessions || 0) > 0;
  });
  if (!withEvidence.length) return chooseRecommendedFamily(rows);
  const urgency = (family: TrainingExerciseFamily) => {
    const raw = deadlines?.[family];
    if (!raw) return 0;
    const target = new Date(`${raw}T23:59:59`).getTime();
    if (!Number.isFinite(target)) return 0;
    const days = Math.ceil((target - Date.now()) / 86400000);
    if (days < 0) return 45;
    if (days <= 7) return 30;
    if (days <= 14) return 20;
    if (days <= 30) return 10;
    return 3;
  };
  return [...withEvidence].sort((a, b) => (b.gap + urgency(b.family)) - (a.gap + urgency(a.family)) || a.current - b.current)[0].family;
}

export function buildGoalAwareCoachPrescription(
  rows: TrainingFamilyDiagnosis[],
  goals: Partial<Record<TrainingExerciseFamily, number>>,
  deadlines: Partial<Record<TrainingExerciseFamily, string | null>> = {}
) {
  const base = buildCoachPrescription(rows);
  const family = chooseGoalPriorityFamily(rows, goals, deadlines);
  const row = rows.find((item) => item.family === family);
  const goal = Math.max(20, Math.min(100, Number(goals?.[family] ?? 70)));
  const current = Math.max(0, Math.min(100, Number(row?.recentScore || 0)));
  const gap = Math.max(0, goal - current);
  const label = TRAINING_FAMILY_META[family].label;
  const deadline = deadlines?.[family] || null;
  const deadlineAt = deadline ? new Date(`${deadline}T23:59:59`).getTime() : 0;
  const daysLeft = deadlineAt && Number.isFinite(deadlineAt) ? Math.ceil((deadlineAt - Date.now()) / 86400000) : null;
  const deadlineText = deadline ? (daysLeft !== null && daysLeft < 0 ? ` Échéance dépassée depuis ${Math.abs(daysLeft)} jour${Math.abs(daysLeft) > 1 ? "s" : ""}.` : ` Échéance dans ${daysLeft} jour${daysLeft === 1 ? "" : "s"}.`) : "";

  if (!row || row.sessions === 0) {
    return {
      ...base,
      family,
      title: `Awena recommande : établir ta référence ${label}`,
      body: `Objectif personnel ${goal}/100. Il faut d'abord quelques séances ciblées pour mesurer précisément ton niveau sur cette compétence.${deadlineText}`,
      goal,
      current,
      gap,
      deadline,
      daysLeft,
    };
  }

  if (row.evidence === "provisional") {
    return { ...base, family, title: `Awena : référence ${label} provisoire`, body: "Encore quelques séances variées pour confirmer ce niveau.", goal, current, gap, deadline, daysLeft };
  }

  if (gap <= 0) {
    return {
      ...base,
      family,
      title: `Awena : objectif ${label} atteint`,
      body: `Indice récent ${Math.round(current)}/100 pour un objectif ${goal}/100. On peut maintenir ce niveau tout en renforçant ton prochain axe prioritaire.${deadlineText}`,
      goal,
      current,
      gap,
      deadline,
      daysLeft,
    };
  }

  return {
    ...base,
    family,
    title: `Awena recommande : ${label} — encore ${Math.ceil(gap)} pts`,
    body: `Indice récent ${Math.round(current)}/100, objectif personnel ${goal}/100. Je privilégie cette compétence jusqu'à réduire l'écart, puis le programme rééquilibrera automatiquement la séance.${deadlineText}`,
    goal,
    current,
    gap,
    deadline,
    daysLeft,
  };
}
