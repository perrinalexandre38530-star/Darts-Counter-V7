import { comparableTrainingPrograms } from "./trainingProgramComparison";
import { normalizeTrainingSetSnapshot } from "./trainingExerciseDraft";
import type { TrainingExerciseFamily } from "../catalog/trainingExerciseCatalog";

const KEY = "dc_training_plan_tracker_v1";

/** Snapshot attached to a completed program: exact per-exercise results, including after backup restore. */
export type TrainingProgramStepStats = {
  exerciseId: string;
  exerciseTitle: string;
  family?: TrainingExerciseFamily;
  success: boolean;
  darts: number;
  hits: number;
  points: number;
  goal?: number;
  completionPct: number;
  accuracyPct: number;
  aggregatedDarts?: number;
  precisionUnavailable?: boolean;
  performanceScore: number;
};

function sanitizeProgramStep(input: any): TrainingProgramStepStats | null {
  if (!input || typeof input !== "object" || !String(input.exerciseId || "").trim()) return null;
  const darts = Math.max(0, Math.round(Number(input.darts) || 0));
  return {
    exerciseId: String(input.exerciseId),
    exerciseTitle: String(input.exerciseTitle || input.exerciseId),
    family: input.family ? String(input.family) as TrainingExerciseFamily : undefined,
    success: input.success === true,
    darts,
    hits: Math.max(0, Math.min(darts, Math.round(Number(input.hits) || 0))),
    points: Number.isFinite(Number(input.points)) ? Number(input.points) : 0,
    goal: Number.isFinite(Number(input.goal)) && input.goal != null ? Math.max(0, Number(input.goal)) : undefined,
    completionPct: Math.max(0, Math.min(100, Number(input.completionPct) || 0)),
    accuracyPct: Math.max(0, Math.min(100, Number(input.accuracyPct) || 0)),
    aggregatedDarts: Math.max(0, Math.min(darts, Math.round(Number(input.aggregatedDarts) || 0))),
    precisionUnavailable: input.precisionUnavailable === true,
    performanceScore: Math.max(0, Math.min(100, Number(input.performanceScore) || 0)),
  };
}

export type TrainingProgramSessionRecord = {
  id: string;
  endedAt: number;
  programId: string;
  programTitle: string;
  durationMin: number;
  exerciseIds: string[];
  /** Optional for existing backups; V268 persists new program breakdowns here. */
  stepResults?: TrainingProgramStepStats[];
  plannedExerciseIds: string[];
  adaptationCount: number;
  targetHitCount: number;
  targetTotalCount: number;
  adherencePct: number;
  warmupPerformance: number;
  corePerformance: number;
  finishPerformance: number;
  nextFamily: TrainingExerciseFamily | null;
  families: TrainingExerciseFamily[];
  steps: number;
  successes: number;
  darts: number;
  accuracyPct: number;
  performanceScore: number;
  participantId: string | null;
};

function sanitizeRecord(input: any): TrainingProgramSessionRecord | null {
  if (!input || typeof input !== "object") return null;
  const endedAt = Number(input.endedAt);
  if (!Number.isFinite(endedAt) || endedAt <= 0) return null;
  const exerciseIds = Array.isArray(input.exerciseIds) ? input.exerciseIds.map(String).filter(Boolean) : [];
  const plannedExerciseIds = Array.isArray(input.plannedExerciseIds) ? input.plannedExerciseIds.map(String).filter(Boolean) : exerciseIds.slice();
  const families = Array.isArray(input.families)
    ? input.families.map(String).filter(Boolean) as TrainingExerciseFamily[]
    : [];
  return {
    id: String(input.id || `program_${endedAt}`),
    endedAt,
    programId: String(input.programId || "program"),
    programTitle: String(input.programTitle || "Programme Training"),
    durationMin: Math.max(0, Math.round(Number(input.durationMin) || 0)),
    exerciseIds,
    stepResults: Array.isArray(input.stepResults) ? input.stepResults.slice(0, 100).map(sanitizeProgramStep).filter((row: TrainingProgramStepStats | null): row is TrainingProgramStepStats => row !== null) : undefined,
    plannedExerciseIds,
    adaptationCount: Math.max(0, Math.round(Number(input.adaptationCount) || 0)),
    targetHitCount: Math.max(0, Math.round(Number(input.targetHitCount) || 0)),
    targetTotalCount: Math.max(0, Math.round(Number(input.targetTotalCount) || 0)),
    adherencePct: Math.max(0, Math.min(100, Number(input.adherencePct) || 0)),
    warmupPerformance: Math.max(0, Math.min(100, Number(input.warmupPerformance) || 0)),
    corePerformance: Math.max(0, Math.min(100, Number(input.corePerformance) || 0)),
    finishPerformance: Math.max(0, Math.min(100, Number(input.finishPerformance) || 0)),
    nextFamily: input.nextFamily ? String(input.nextFamily) as TrainingExerciseFamily : null,
    families,
    steps: Math.max(0, Math.round(Number(input.steps) || exerciseIds.length)),
    successes: Math.max(0, Math.round(Number(input.successes) || 0)),
    darts: Math.max(0, Math.round(Number(input.darts) || 0)),
    accuracyPct: Math.max(0, Math.min(100, Number(input.accuracyPct) || 0)),
    performanceScore: Math.max(0, Math.min(100, Number(input.performanceScore) || 0)),
    participantId: input.participantId ? String(input.participantId) : null,
  };
}

export function loadTrainingProgramSessions(participantId?: string | null): TrainingProgramSessionRecord[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    const pid = participantId == null ? "" : String(participantId);
    return raw
      .map(sanitizeRecord)
      .filter(Boolean)
      .filter((row) => !pid || row!.participantId === pid)
      .sort((a, b) => b!.endedAt - a!.endedAt)
      .slice(0, 160) as TrainingProgramSessionRecord[];
  } catch {
    return [];
  }
}

export function recordTrainingProgramSession(input: Omit<TrainingProgramSessionRecord, "id" | "endedAt"> & { endedAt?: number }) {
  const endedAt = Number(input.endedAt) || Date.now();
  const record = sanitizeRecord({ ...input, endedAt, id: `program_${endedAt}_${Math.random().toString(36).slice(2, 7)}` });
  if (!record) return null;
  try {
    const existing = loadTrainingProgramSessions();
    const next = [record, ...existing].slice(0, 160);
    localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event("dc-training-plan-updated"));
  } catch {}
  return record;
}

function startOfWeek(timestamp: number) {
  const date = new Date(timestamp);
  const day = (date.getDay() + 6) % 7;
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - day);
  return date.getTime();
}

export type TrainingWeeklyPlanStats = {
  weekStart: number;
  completed: number;
  target: number;
  remaining: number;
  completionPct: number;
  streakWeeks: number;
  bestSession: TrainingProgramSessionRecord | null;
  latestSession: TrainingProgramSessionRecord | null;
};

export function buildTrainingWeeklyPlanStats(records: TrainingProgramSessionRecord[], target: number, now = Date.now()): TrainingWeeklyPlanStats {
  const safeTarget = Math.max(1, Math.min(7, Math.round(Number(target) || 3)));
  const weekStart = startOfWeek(now);
  const completed = records.filter((row) => row.endedAt >= weekStart && row.endedAt <= now).length;
  let streakWeeks = 0;
  let cursor = weekStart;
  for (let i = 0; i < 52; i += 1) {
    const end = cursor + 7 * 24 * 60 * 60 * 1000;
    const count = records.filter((row) => row.endedAt >= cursor && row.endedAt < end).length;
    if (count >= safeTarget) streakWeeks += 1;
    else if (i > 0 || completed < safeTarget) break;
    cursor -= 7 * 24 * 60 * 60 * 1000;
  }
  const bestSession = records.reduce<TrainingProgramSessionRecord | null>((best, row) => !best || row.performanceScore > best.performanceScore ? row : best, null);
  return {
    weekStart,
    completed,
    target: safeTarget,
    remaining: Math.max(0, safeTarget - completed),
    completionPct: Math.min(100, (completed / safeTarget) * 100),
    streakWeeks,
    bestSession,
    latestSession: records[0] || null,
  };
}


const DRAFT_KEY = "dc_training_program_draft_v1";
const DRAFTS_KEY = "dc_training_program_drafts_v2";
const draftOwner = (id?: string | null) => String(id ?? "");
function readDraftRegistry(): any[] {
  const raw = JSON.parse(localStorage.getItem(DRAFTS_KEY) || "[]");
  const rows = Array.isArray(raw) ? raw.filter(r => r && typeof r === "object") : [];
  let legacy: any = null;
  try { legacy = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); } catch {}
  if (legacy && typeof legacy === "object" && !rows.some(r => draftOwner(r.participantId) === draftOwner(legacy.participantId))) rows.push(legacy);
  return rows;
}
function writeDraftRegistry(rows: any[]) {
  localStorage.setItem(DRAFTS_KEY, JSON.stringify(rows));
  localStorage.removeItem(DRAFT_KEY);
}

export type TrainingProgramDraftStep = {
  exerciseId: string;
  exerciseTitle: string;
  family: TrainingExerciseFamily;
  success: boolean;
  darts: number;
  hits: number;
  points: number;
  goal?: number;
  completionPct: number;
  accuracyPct: number;
  aggregatedDarts?: number;
  precisionUnavailable?: boolean;
  performanceScore: number;
};

export type TrainingProgramDraft = {
  dartSet?: import("../ui/TrainingDartSetChoice").TrainingSetSnapshot | null;
  savedAt: number;
  programId: string;
  programTitle: string;
  durationMin: number;
  exerciseIds: string[];
  focusFamily: TrainingExerciseFamily | "balanced";
  nextStepIndex: number;
  plannedExerciseIds?: string[];
  adaptiveDailyPlan?: boolean;
  completedSteps: TrainingProgramDraftStep[];
  participantId: string | null;
};

function sanitizeDraftStep(input: any): TrainingProgramDraftStep | null {
  if (!input || typeof input !== "object" || !input.exerciseId) return null;
  return {
    exerciseId: String(input.exerciseId),
    exerciseTitle: String(input.exerciseTitle || input.exerciseId),
    family: String(input.family || "precision") as TrainingExerciseFamily,
    success: !!input.success,
    darts: Math.max(0, Math.round(Number(input.darts) || 0)),
    hits: Math.max(0, Math.round(Number(input.hits) || 0)),
    points: Math.max(0, Math.round(Number(input.points) || 0)),
    goal: input.goal != null && Number.isFinite(Number(input.goal)) ? Math.max(0, Number(input.goal)) : undefined,
    completionPct: Math.max(0, Math.min(100, Number(input.completionPct) || 0)),
    accuracyPct: Math.max(0, Math.min(100, Number(input.accuracyPct) || 0)),
    aggregatedDarts: Math.max(0, Math.min(Number(input.darts)||0, Math.round(Number(input.aggregatedDarts)||0))),
    precisionUnavailable: input.precisionUnavailable === true,
    performanceScore: Math.max(0, Math.min(100, Number(input.performanceScore) || 0)),
  };
}

export function loadTrainingProgramDraft(participantId?: string | null): TrainingProgramDraft | null {
  try {
    const rows = readDraftRegistry();
    const raw = participantId === undefined ? [...rows].sort((a,b)=>Number(b.savedAt||0)-Number(a.savedAt||0))[0] : rows.find(r => draftOwner(r.participantId) === draftOwner(participantId));
    if (!raw || typeof raw !== "object") return null;
    const exerciseIds = Array.isArray(raw.exerciseIds) ? raw.exerciseIds.map(String).filter(Boolean) : [];
    if (exerciseIds.length < 2) return null;
    const completedSteps = (Array.isArray(raw.completedSteps) ? raw.completedSteps : []).map(sanitizeDraftStep).filter(Boolean).slice(0,exerciseIds.length) as TrainingProgramDraftStep[];
    // A completed result, not a stale cursor or plan, is the authority for played steps.
    completedSteps.forEach((step,index)=>{ exerciseIds[index]=step.exerciseId; });
    const nextStepIndex = completedSteps.length;
    return {
      savedAt: Number(raw.savedAt) || Date.now(),
      programId: String(raw.programId || "program"),
      programTitle: String(raw.programTitle || "Programme Training"),
      durationMin: Math.max(0, Math.round(Number(raw.durationMin) || 0)),
      exerciseIds,
      focusFamily: (raw.focusFamily === "balanced" ? "balanced" : String(raw.focusFamily || "precision")) as TrainingExerciseFamily | "balanced",
      nextStepIndex,
      plannedExerciseIds: Array.isArray(raw.plannedExerciseIds) ? raw.plannedExerciseIds.map(String) : undefined,
      adaptiveDailyPlan: raw.adaptiveDailyPlan === true,
      completedSteps,
      participantId: raw.participantId ? String(raw.participantId) : null,
      dartSet: normalizeTrainingSetSnapshot(raw.dartSet),
    };
  } catch {
    return null;
  }
}

export function saveTrainingProgramDraft(input: Omit<TrainingProgramDraft, "savedAt"> & { savedAt?: number }) {
  const value: TrainingProgramDraft = {
    ...input,
    savedAt: Number(input.savedAt) || Date.now(),
    exerciseIds: input.exerciseIds.map(String).filter(Boolean),
    nextStepIndex: Math.min(input.exerciseIds.length,input.completedSteps.length),
    completedSteps: input.completedSteps.map((row) => sanitizeDraftStep(row)).filter(Boolean) as TrainingProgramDraftStep[],
    participantId: input.participantId ? String(input.participantId) : null,
  };
  value.completedSteps = value.completedSteps.slice(0,value.exerciseIds.length);
  value.nextStepIndex = value.completedSteps.length;
  value.completedSteps.forEach((step,index)=>{ value.exerciseIds[index]=step.exerciseId; });
  try {
    writeDraftRegistry([...readDraftRegistry().filter(r=>draftOwner(r.participantId)!==draftOwner(value.participantId)),value]);
    window.dispatchEvent(new Event("dc-training-program-draft-updated"));
  } catch {}
  return value;
}

export function clearTrainingProgramDraft(participantId?: string | null) {
  try {
    const owner = participantId === undefined ? loadTrainingProgramDraft()?.participantId : participantId;
    writeDraftRegistry(readDraftRegistry().filter(r=>draftOwner(r.participantId)!==draftOwner(owner)));
    window.dispatchEvent(new Event("dc-training-program-draft-updated"));
  } catch {}
}

export type TrainingCycleComparison = {
  recentSessions: number;
  previousSessions: number;
  recentAverage: number;
  previousAverage: number;
  delta: number;
  consistency: number;
  direction: "up" | "stable" | "down" | "new";
  headline: string;
};

export function buildTrainingCycleComparison(records: TrainingProgramSessionRecord[], windowSize = 4): TrainingCycleComparison {
  const size = Math.max(2, Math.min(8, Math.round(Number(windowSize) || 4)));
  const latest = records[0];
  const comparable = latest ? records.filter(row=>comparableTrainingPrograms(row,latest)) : [];
  const recent = comparable.slice(0, size);
  const previous = comparable.slice(size, size * 2);
  const avg = (rows: TrainingProgramSessionRecord[]) => rows.length ? rows.reduce((sum, row) => sum + row.performanceScore, 0) / rows.length : 0;
  const recentAverage = avg(recent);
  const previousAverage = avg(previous);
  const delta = previous.length ? recentAverage - previousAverage : 0;
  const deviations = recent.map((row) => Math.abs(row.performanceScore - recentAverage));
  const meanDeviation = deviations.length ? deviations.reduce((sum, value) => sum + value, 0) / deviations.length : 0;
  const consistency = Math.max(0, Math.min(100, 100 - meanDeviation * 2.2));
  const direction: TrainingCycleComparison["direction"] = !previous.length ? "new" : delta >= 4 ? "up" : delta <= -4 ? "down" : "stable";
  const headline = direction === "up" ? "Cycle en progression" : direction === "down" ? "Cycle à consolider" : direction === "stable" ? "Cycle stable" : "Référence en construction";
  return { recentSessions: recent.length, previousSessions: previous.length, recentAverage, previousAverage, delta, consistency, direction, headline };
}
