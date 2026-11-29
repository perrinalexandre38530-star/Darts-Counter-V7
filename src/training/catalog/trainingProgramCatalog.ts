import { buildBalancedExerciseIds, type PlanEvidence } from "./trainingPlanBalance";
import {
  type TrainingExerciseFamily,
} from "./trainingExerciseCatalog";

export type TrainingProgramDefinition = {
  id: string;
  title: string;
  subtitle: string;
  durationMin: 15 | 30 | 45;
  level: "Express" | "Progression" | "Compétition" | "Coach" | "Personnalisé" | "Évaluation";
  exerciseIds: string[];
  accent?: string;
  focusFamily?: TrainingExerciseFamily | "balanced";
};

export type TrainingProgramBuildOptions = {
  durationMin: 15 | 30 | 45;
  focusFamily: TrainingExerciseFamily | "balanced";
  intensity: "accessible" | "standard" | "intense";
  history?: readonly PlanEvidence[];
};

export const TRAINING_ASSESSMENT_PROGRAM: TrainingProgramDefinition = {
  id: "assessment_30",
  title: "BILAN DE NIVEAU",
  subtitle: "6 tests standardisés • une référence par compétence • à rejouer pour mesurer la progression réelle.",
  durationMin: 30,
  level: "Évaluation",
  exerciseIds: ["score_300_18", "d16_8_hits", "checkout_61", "precision_20_19_18", "bull_10_hits", "repeat_t20_6"],
  focusFamily: "balanced",
  accent: "#ffd86b",
};

export const TRAINING_PROGRAMS: TrainingProgramDefinition[] = [
  TRAINING_ASSESSMENT_PROGRAM,
  {
    id: "express_15",
    title: "EXPRESS 15",
    subtitle: "Échauffement rapide : précision, scoring, double et finish.",
    durationMin: 15,
    level: "Express",
    exerciseIds: ["s20_12_hits", "score_300_18", "d16_8_hits", "checkout_32"],
    focusFamily: "balanced",
  },
  {
    id: "progression_30",
    title: "PROGRESSION 30",
    subtitle: "Séance équilibrée pour travailler toutes les phases d'un leg.",
    durationMin: 30,
    level: "Progression",
    exerciseIds: ["precision_20_19_18", "score_450_21", "t19_10_hits", "d20_8_hits", "checkout_61", "bull_10_hits"],
    focusFamily: "balanced",
  },
  {
    id: "competition_45",
    title: "COMPÉTITION 45",
    subtitle: "Volume, switches, doubles et checkouts sous pression.",
    durationMin: 45,
    level: "Compétition",
    exerciseIds: ["score_600_30", "t20_10_hits", "power_triplets", "d20_8_hits", "d16_8_hits", "checkout_81", "checkout_100", "dbull_3_hits"],
    focusFamily: "balanced",
  },
];

export function buildCustomProgram(options: TrainingProgramBuildOptions): TrainingProgramDefinition {
  const exerciseIds = buildBalancedExerciseIds(options);
  const focusLabel = options.focusFamily === "balanced" ? "ÉQUILIBRÉ" : options.focusFamily.toUpperCase();
  const intensityLabel = options.intensity === "accessible" ? "accessible" : options.intensity === "intense" ? "intense" : "standard";

  return {
    id: `custom_${options.durationMin}_${options.focusFamily}_${options.intensity}`,
    title: `SUR MESURE ${options.durationMin}`,
    subtitle: `${focusLabel} • intensité ${intensityLabel} • ${exerciseIds.length} étapes générées automatiquement.`,
    durationMin: options.durationMin,
    level: "Personnalisé",
    exerciseIds,
    focusFamily: options.focusFamily,
  };
}

export function buildCoachProgram(family: TrainingExerciseFamily, history?: readonly PlanEvidence[]): TrainingProgramDefinition {
  return {
    ...buildCustomProgram({durationMin:30,focusFamily:family,intensity:"standard",history}),
    id: `coach_${family}`,
    title: `AWENA — ${family.toUpperCase()}`,
    subtitle: "Programme varié, adapté au niveau observé dans chaque compétence.",
    level: "Coach",
  };
}
