import React from "react";
import HubGlyph from "./TrainingHubGlyph";
import GameDifficultyStars from "../../components/GameDifficultyStars";
import type { TrainingExerciseDefinition } from "../catalog/trainingExerciseCatalog";
import { TRAINING_FAMILY_META } from "../catalog/trainingExerciseCatalog";
import { buildTrainingExerciseDetail } from "../catalog/trainingExerciseDetails";
import type { TrainingExerciseProgression } from "../profile/trainingExerciseProgression";

type ExerciseSummary = {
  attempts: number;
  objective?: {target:number;confirmed:number;attempts:number;passes:number;required:number};
  bestPerformance: number | null;
  comparableAttempts?: number;
  measuredAttempts?: number;
  lastPerformance: number | null;
  lastAccuracy: number | null;
  lastSuccess: boolean;
  lastMetricLabel: string;
  lastMetricValue: string;
  lastEndedAt: number;
} | null;

export default function TrainingExerciseDetail({ exercise, summary, progression, resumeAvailable = false, resumeLabel, isFavorite, onToggleFavorite, onBack, onStart, onResume, onRestart }: { exercise: TrainingExerciseDefinition; summary?: ExerciseSummary; progression?: TrainingExerciseProgression; resumeAvailable?: boolean; resumeLabel?: string; isFavorite: boolean; onToggleFavorite: () => void; onBack: () => void; onStart: () => void; onResume?: () => void; onRestart?: () => void }) {
  const detail = buildTrainingExerciseDetail(exercise);
  const hasHistory = !!summary && summary.attempts > 0;
  const lastWhen = hasHistory && summary?.lastEndedAt ? new Date(summary.lastEndedAt).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }) : "—";

  return <div className="mssTrainingExerciseDetailP13">
    <div className="mssTrainingExerciseDetailToolbarP13">
      <button type="button" className="mssTrainingIconButton" onClick={onBack}>‹ EXERCICES</button>
      <button type="button" className="mssTrainingIconButton" aria-pressed={isFavorite} onClick={onToggleFavorite}><HubGlyph name="badges" size={20}/>{isFavorite?"FAVORI":"FAVORIS +"}</button>
    </div>
    <div className="mssTrainingHomeHero mssTrainingExerciseHeroP13">
      <small>{TRAINING_FAMILY_META[exercise.family].label.toUpperCase()} · {detail.format}</small>
      <h2>{exercise.title}</h2><GameDifficultyStars level={exercise.difficulty} compact />
      <div className="mssTrainingExerciseTargetP13"><HubGlyph name={exercise.family} size={30}/><strong>{detail.previewTitle}</strong></div>
      <p>{detail.objective}</p>
      {resumeAvailable ? <><small>{resumeLabel || "Séance interrompue"}</small><button type="button" className="mssTrainingPrimaryAction" onClick={onResume || onStart}>REPRENDRE</button><button type="button" className="mssTrainingIconButton" onClick={()=>{if(window.confirm("Recommencer cet exercice et effacer sa progression en cours ?"))(onRestart||onStart)();}}>RECOMMENCER</button></> : <button type="button" className="mssTrainingPrimaryAction" onClick={onStart}>LANCER L’EXERCICE</button>}
    </div>
    {summary?.objective && <div className="mssTrainingSkillLinkP18 mssTrainingObjectiveP19"><HubGlyph name="precision" size={26}/><span><small>OBJECTIF PERSONNEL · RÉGULARITÉ</small><b>{summary.objective.confirmed>=95 ? "Maintenir 95/100" : `Atteindre ${summary.objective.target}/100 deux fois`}</b><small>{summary.objective.attempts ? `${summary.objective.passes}/${summary.objective.required} réussites sur les ${summary.objective.attempts} dernières mesures comparables` : "Première référence à établir"}</small></span></div>}
    <details className="mssTrainingDetailAccordionP13"><summary><HubGlyph name="library" size={25}/> RÈGLES <span>›</span></summary><p>{detail.overview}</p><ol>{detail.rules.map((rule,index)=><li key={index}>{rule}</li>)}</ol><p>{detail.previewHint}</p></details>
    <details className="mssTrainingDetailAccordionP13"><summary><HubGlyph name="progress" size={25}/> PERFORMANCES <span>›</span></summary><div className="mssTrainingHomeMetrics">{[["TENTATIVES",summary?.attempts??0],["DERNIÈRE",summary?.lastPerformance!=null?`${summary.lastPerformance}/100`:"—"],["RECORD",summary?.bestPerformance!=null?`${summary.bestPerformance}/100`:"—"]].map(([label,value])=><div key={String(label)}><strong>{value}</strong><small>{label}</small></div>)}</div><p>{hasHistory?`Dernière séance : ${lastWhen}${summary?.lastAccuracy!=null?` · précision cible ${summary.lastAccuracy}%`:""} · ${summary?.lastSuccess?"objectif atteint":"objectif à retenter"}`:"Aucune tentative enregistrée."}</p>{hasHistory&&summary?.comparableAttempts!=null&&<p>Record : {summary.measuredAttempts??0} résultat(s) mesuré(s) à configuration identique.</p>}{hasHistory&&summary?.lastMetricLabel&&<p>{summary.lastMetricLabel} : {summary.lastMetricValue}</p>}</details>
    <details className="mssTrainingDetailAccordionP13"><summary><HubGlyph name="records" size={25}/> PROGRESSION <span>›</span></summary><p>{progression?.mastered?"Maîtrise validée":`Niveau ${progression?.level??0}/5`}</p><p>{progression?.currentObjective||"Premier objectif à valider"}</p><p>{progression?.nextObjective||detail.nextObjective}</p></details>
  </div>;
}
