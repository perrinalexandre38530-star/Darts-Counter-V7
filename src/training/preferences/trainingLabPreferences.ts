import type { TrainingExerciseFamily } from "../catalog/trainingExerciseCatalog";
import type { TrainingProgramDefinition } from "../catalog/trainingProgramCatalog";

const LEGACY_KEY = "dc_training_lab_preferences_v1";
const KEY = "dc_training_lab_preferences_p28";
const profileKey=(participantId:string)=>`${KEY}:${encodeURIComponent(participantId)}`;

export type TrainingFamilyGoals = Record<TrainingExerciseFamily, number>;

export type TrainingFamilyGoalDeadlines = Record<TrainingExerciseFamily, string | null>;

export type TrainingLabPreferences = {
  favoriteExerciseIds: string[];
  favoritePrograms: TrainingProgramDefinition[];
  familyGoals: TrainingFamilyGoals;
  familyGoalDeadlines: TrainingFamilyGoalDeadlines;
  weeklySessionTarget: number;
  legacyImported?: boolean;
};

export const DEFAULT_TRAINING_FAMILY_GOALS: TrainingFamilyGoals = {
  scoring: 70,
  doubles: 65,
  checkout: 65,
  precision: 70,
  bull: 60,
  regularity: 70,
};

export const DEFAULT_TRAINING_GOAL_DEADLINES: TrainingFamilyGoalDeadlines = {
  scoring: null,
  doubles: null,
  checkout: null,
  precision: null,
  bull: null,
  regularity: null,
};

function clampGoal(value: unknown, fallback: number) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(20, Math.min(100, Math.round(n)));
}

function sanitizeProgram(input: any): TrainingProgramDefinition | null {
  if (!input || typeof input !== "object") return null;
  const ids = Array.isArray(input.exerciseIds)
    ? input.exerciseIds.map((id: unknown) => String(id || "")).filter(Boolean)
    : [];
  if (!ids.length) return null;
  const duration = Number(input.durationMin);
  const durationMin: 15 | 30 | 45 = duration === 15 || duration === 45 ? duration : 30;
  const level = String(input.level || "Personnalisé") as TrainingProgramDefinition["level"];
  return {
    id: String(input.id || `favorite_${Date.now()}`),
    title: String(input.title || "PROGRAMME FAVORI"),
    subtitle: String(input.subtitle || "Séance enregistrée"),
    durationMin,
    level,
    exerciseIds: ids,
    accent: typeof input.accent === "string" ? input.accent : undefined,
    focusFamily: input.focusFamily || "balanced",
  };
}

function parsePreferences(raw: string | null): TrainingLabPreferences {
  try {
    const parsed = JSON.parse(raw || "{}");
    const goals = { ...DEFAULT_TRAINING_FAMILY_GOALS };
    for (const family of Object.keys(goals) as TrainingExerciseFamily[]) {
      goals[family] = clampGoal(parsed?.familyGoals?.[family], goals[family]);
    }
    const favoritePrograms = Array.isArray(parsed?.favoritePrograms)
      ? parsed.favoritePrograms.map(sanitizeProgram).filter(Boolean) as TrainingProgramDefinition[]
      : [];
    const deadlines = { ...DEFAULT_TRAINING_GOAL_DEADLINES };
    for (const family of Object.keys(deadlines) as TrainingExerciseFamily[]) {
      const value = parsed?.familyGoalDeadlines?.[family];
      deadlines[family] = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
    }
    return {
      favoriteExerciseIds: Array.isArray(parsed?.favoriteExerciseIds)
        ? Array.from(new Set(parsed.favoriteExerciseIds.map((id: unknown) => String(id || "")).filter(Boolean)))
        : [],
      favoritePrograms: favoritePrograms.filter((p,i,list)=>list.findIndex(x=>x.id===p.id)===i),
      familyGoals: goals,
      familyGoalDeadlines: deadlines,
      weeklySessionTarget: Math.max(1, Math.min(7, Math.round(Number(parsed?.weeklySessionTarget) || 3))),
      legacyImported: parsed?.legacyImported === true,
    };
  } catch {
    return {
      favoriteExerciseIds: [],
      favoritePrograms: [],
      familyGoals: { ...DEFAULT_TRAINING_FAMILY_GOALS },
      familyGoalDeadlines: { ...DEFAULT_TRAINING_GOAL_DEADLINES },
      weeklySessionTarget: 3,
    };
  }
}

export function loadTrainingLabPreferences(participantId?: string|null): TrainingLabPreferences {
  try{return parsePreferences(participantId?localStorage.getItem(profileKey(participantId)):null);}catch{return parsePreferences(null);}
}

/** Legacy preferences have no owner. Never copy them silently to the active player. */
export function hasLegacyTrainingLabPreferences(participantId?:string|null):boolean {
  if(!participantId)return false;
  try{return !loadTrainingLabPreferences(participantId).legacyImported&&!!localStorage.getItem(LEGACY_KEY);}catch{return false;}
}
export function importLegacyTrainingLabPreferences(participantId:string):TrainingLabPreferences {
  if(!hasLegacyTrainingLabPreferences(participantId))return loadTrainingLabPreferences(participantId);
  try{
    const old=parsePreferences(localStorage.getItem(LEGACY_KEY));
    const existing=localStorage.getItem(profileKey(participantId));
    const current=existing?parsePreferences(existing):old;
    return saveTrainingLabPreferences({...current,legacyImported:true,
      favoriteExerciseIds:[...new Set([...current.favoriteExerciseIds,...old.favoriteExerciseIds])],
      favoritePrograms:[...current.favoritePrograms,...old.favoritePrograms.filter(p=>!current.favoritePrograms.some(c=>c.id===p.id))],
    },participantId);
  }catch{return loadTrainingLabPreferences(participantId);}
}

export function saveTrainingLabPreferences(input: TrainingLabPreferences,participantId?:string|null) {
  const clean: TrainingLabPreferences = {
    favoriteExerciseIds: Array.from(new Set(input.favoriteExerciseIds || [])),
    favoritePrograms: (input.favoritePrograms || []).map(sanitizeProgram).filter(Boolean) as TrainingProgramDefinition[],
    familyGoals: { ...DEFAULT_TRAINING_FAMILY_GOALS, ...(input.familyGoals || {}) },
    familyGoalDeadlines: { ...DEFAULT_TRAINING_GOAL_DEADLINES, ...(input.familyGoalDeadlines || {}) },
    weeklySessionTarget: Math.max(1, Math.min(7, Math.round(Number(input.weeklySessionTarget) || 3))),
    legacyImported: input.legacyImported === true,
  };
  try {
    if(participantId){localStorage.setItem(profileKey(participantId), JSON.stringify(clean));
      window.dispatchEvent(new Event("dc-training-lab-preferences-updated"));
    }
  } catch {}
  return clean;
}

export function toggleFavoriteExercise(prefs: TrainingLabPreferences, exerciseId: string,participantId?:string|null) {
  const id = String(exerciseId || "");
  const exists = prefs.favoriteExerciseIds.includes(id);
  return saveTrainingLabPreferences({
    ...prefs,
    favoriteExerciseIds: exists
      ? prefs.favoriteExerciseIds.filter((item) => item !== id)
      : [id, ...prefs.favoriteExerciseIds],
  },participantId);
}

export function toggleFavoriteProgram(prefs: TrainingLabPreferences, program: TrainingProgramDefinition,participantId?:string|null) {
  const exists = prefs.favoritePrograms.some((item) => item.id === program.id);
  return saveTrainingLabPreferences({
    ...prefs,
    favoritePrograms: exists
      ? prefs.favoritePrograms.filter((item) => item.id !== program.id)
      : [{ ...program }, ...prefs.favoritePrograms],
  },participantId);
}

export function setTrainingFamilyGoal(
  prefs: TrainingLabPreferences,
  family: TrainingExerciseFamily,
  value: number,
  participantId?:string|null
) {
  return saveTrainingLabPreferences({
    ...prefs,
    familyGoals: {
      ...prefs.familyGoals,
      [family]: clampGoal(value, DEFAULT_TRAINING_FAMILY_GOALS[family]),
    },
  },participantId);
}

export function setTrainingFamilyGoalDeadline(
  prefs: TrainingLabPreferences,
  family: TrainingExerciseFamily,
  value: string | null,
  participantId?:string|null
) {
  const deadline = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
  return saveTrainingLabPreferences({
    ...prefs,
    familyGoalDeadlines: { ...prefs.familyGoalDeadlines, [family]: deadline },
  },participantId);
}

export function setTrainingWeeklySessionTarget(prefs: TrainingLabPreferences, value: number) {
  return saveTrainingLabPreferences({
    ...prefs,
    weeklySessionTarget: Math.max(1, Math.min(7, Math.round(Number(value) || 3))),
  },participantId);
}
