import { comparableTrainingPrograms } from "./trainingProgramComparison";
import { normalizeTrainingSetSnapshot } from "./trainingExerciseDraft";
import { TRAINING_EXERCISE_CATALOG, type TrainingExerciseFamily } from "../catalog/trainingExerciseCatalog";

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

function readProgramHistory(strict = true): any[] {
  const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
  if (!Array.isArray(raw) || (strict && raw.some(row=>!sanitizeRecord(row)))) throw new Error("Invalid Training program history");
  return raw;
}
export function loadTrainingProgramSessions(participantId?: string | null): TrainingProgramSessionRecord[] {
  try {
    const pid = participantId == null ? "" : String(participantId);
    const rows = readProgramHistory(false).map(sanitizeRecord).filter((row):row is TrainingProgramSessionRecord=>row!==null).filter(row=>!pid||row.participantId===pid).sort((a,b)=>b.endedAt-a.endedAt);
    const seen=new Set<string>();
    return rows.filter(row=>{const key=JSON.stringify([row.participantId,row.id]);if(seen.has(key))return false;seen.add(key);return true;});
  } catch { return []; }
}

export function recordTrainingProgramSession(input: Omit<TrainingProgramSessionRecord, "id" | "endedAt"> & { endedAt?: number; runId?:string }) {
  const endedAt = Number(input.endedAt) || Date.now();
  const id = input.runId || `program_${endedAt}_${Math.random().toString(36).slice(2, 7)}`;
  const record = sanitizeRecord({ ...input, endedAt, id });
  if (!record) return null;
  try {
    const existing = readProgramHistory();
    const prior = existing.map(sanitizeRecord).find(r=>r?.id===id&&r?.participantId===record.participantId);
    if(prior)return prior;
    localStorage.setItem(KEY, JSON.stringify([record, ...existing]));
  } catch (error) {
    try { window.dispatchEvent(new CustomEvent("dc-training-storage-error",{detail:{message:String(error)}})); } catch {}
    return null;
  }
  try {window.dispatchEvent(new Event("dc-training-plan-updated"));}catch{}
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
  if(!Array.isArray(raw)||raw.some(r=>!r||typeof r!=="object"||Array.isArray(r)))throw new Error("Invalid Training program draft registry");
  const rows = raw.slice();
  let legacy: any = null;
  try { legacy = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); } catch {}
  if (legacy && typeof legacy === "object" && !Array.isArray(legacy) && !rows.some(r => draftOwner(r.participantId) === draftOwner(legacy.participantId))) rows.push(legacy);
  // A restore may contain multiple revisions of the same draft.
  const newest=new Map<string,any>();
  for(const row of rows){
    const owner=draftOwner(row.participantId),old=newest.get(owner);
    if(!old||Number(row.savedAt||0)>Number(old.savedAt||0))newest.set(owner,row);
  }
  return [...newest.values()];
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

/** Checkpoint of the validated darts of the currently unfinished standard step. */
export type TrainingProgramActiveStep = {
  exerciseId: string;
  participantId: string | null;
  stepIndex: number;
  startedAt: number;
  state: { darts: number; hits: number; points: number; progress: number; checkoutTotal: number; quickDarts: number };
  visitHistory: any[];
};

export function normalizeTrainingProgramActiveStep(input: any, exerciseId: string | undefined, stepIndex: number, participantId: string | null): TrainingProgramActiveStep | undefined {
  if (!input || !exerciseId || input.exerciseId !== exerciseId || input.stepIndex !== stepIndex || input.participantId !== participantId) return undefined;
  const exercise = TRAINING_EXERCISE_CATALOG.find(e => e.id === exerciseId);
  if (!exercise || exercise.engine === "custom" || !Number.isFinite(input.startedAt) || input.startedAt <= 0) return undefined;
  const state = input.state;
  if (!state || !["darts","hits","points","progress","checkoutTotal","quickDarts"].every(k => Number.isInteger(state[k]) && state[k] >= 0)) return undefined;
  const {darts,hits,points,progress,checkoutTotal,quickDarts} = state;
  if (darts <= 0 || darts >= exercise.maxDarts || quickDarts > darts || hits > darts - quickDarts || points > 60*darts || checkoutTotal > points) return undefined;
  if (exercise.engine !== "score_darts" && quickDarts) return undefined;
  if (exercise.engine === "target_hits" && (progress !== hits || progress >= (exercise.hitsGoal || 1))) return undefined;
  if (exercise.engine === "sequence" && (progress !== hits || progress >= (exercise.sequence?.length || 1))) return undefined;
  if (exercise.engine === "score_darts" && (progress !== 0 || points >= (exercise.scoreGoal || 1))) return undefined;
  if (exercise.engine === "checkout" && (progress !== 0 || checkoutTotal >= (exercise.checkoutScore || 1))) return undefined;
  if (!Array.isArray(input.visitHistory) || input.visitHistory.length > darts) return undefined;
  let count = 0, aggregate = 0;
  for (const visit of input.visitHistory) {
    if (!visit || !Array.isArray(visit.darts)) return undefined;
    if (visit.source === "aggregate_visit") {
      if (visit.darts.length || !Number.isInteger(visit.dartCount) || visit.dartCount < 1 || visit.dartCount > 3 || !Number.isInteger(visit.visitScore) || visit.visitScore < 0 || visit.visitScore > 60*visit.dartCount) return undefined;
      count += visit.dartCount; aggregate += visit.dartCount;
    } else {
      if (visit.darts.length < 1 || visit.darts.length > 3 || visit.darts.some((d:any) => !d || typeof d !== "object")) return undefined;
      count += visit.darts.length;
    }
  }
  if (count !== darts || aggregate !== quickDarts) return undefined;
  return {exerciseId,stepIndex,participantId,startedAt:input.startedAt,state:{darts,hits,points,progress,checkoutTotal,quickDarts},visitHistory:input.visitHistory};
}

export type TrainingProgramDraft = {
  runId?: string;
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
  dailyPlanDateKey?: string;
  activeStep?: TrainingProgramActiveStep;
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
      runId: typeof raw.runId === "string" && raw.runId ? raw.runId : raw.savedAt ? `program_legacy_${raw.savedAt}_${encodeURIComponent(draftOwner(raw.participantId))}` : undefined,
      programId: String(raw.programId || "program"),
      programTitle: String(raw.programTitle || "Programme Training"),
      durationMin: Math.max(0, Math.round(Number(raw.durationMin) || 0)),
      exerciseIds,
      focusFamily: (raw.focusFamily === "balanced" ? "balanced" : String(raw.focusFamily || "precision")) as TrainingExerciseFamily | "balanced",
      nextStepIndex,
      plannedExerciseIds: Array.isArray(raw.plannedExerciseIds) ? raw.plannedExerciseIds.map(String) : undefined,
      adaptiveDailyPlan: raw.adaptiveDailyPlan === true,
      dailyPlanDateKey: typeof raw.dailyPlanDateKey === "string" ? raw.dailyPlanDateKey : undefined,
      activeStep: normalizeTrainingProgramActiveStep(raw.activeStep, exerciseIds[nextStepIndex], nextStepIndex, raw.participantId ? String(raw.participantId) : null),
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
  value.activeStep = normalizeTrainingProgramActiveStep(value.activeStep, value.exerciseIds[value.nextStepIndex], value.nextStepIndex, value.participantId);
  try {
    writeDraftRegistry([...readDraftRegistry().filter(r=>draftOwner(r.participantId)!==draftOwner(value.participantId)),value]);
    window.dispatchEvent(new Event("dc-training-program-draft-updated"));
  } catch (error) { try { window.dispatchEvent(new CustomEvent("dc-training-storage-error",{detail:{message:String(error)}})); } catch {} }
  return value;
}

export function clearTrainingProgramDraft(participantId?: string | null, expectedRunId?: string) {
  try {
    const owner = participantId === undefined ? loadTrainingProgramDraft()?.participantId : participantId;
    const rows=readDraftRegistry();
    if(expectedRunId && loadTrainingProgramDraft(owner)?.runId!==expectedRunId) return;
    writeDraftRegistry(rows.filter(r=>draftOwner(r.participantId)!==draftOwner(owner)));
    window.dispatchEvent(new Event("dc-training-program-draft-updated"));
  } catch (error) { try { window.dispatchEvent(new CustomEvent("dc-training-storage-error",{detail:{message:String(error)}})); } catch {} }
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
  const n = Math.min(size, Math.floor(comparable.length / 2));
  const recent = comparable.slice(0, n >= 2 ? n : size);
  const previous = n >= 2 ? comparable.slice(n, n * 2) : [];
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
