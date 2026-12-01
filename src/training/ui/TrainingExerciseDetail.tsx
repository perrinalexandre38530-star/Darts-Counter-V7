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
  regularity?: {samples:number;median:number|null;range:number|null};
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

    <details className="mssTrainingDetailAccordionP13"><summary><HubGlyph name="library" size={25}/> RÈGLES <span>›</span></summary><p>{detail.overview}</p><ol>{detail.rules.map((rule,index)=><li key={index}>{rule}</li>)}</ol><p>{detail.previewHint}</p></details>
    <details className="mssTrainingDetailAccordionP13"><summary><HubGlyph name="progress" size={25}/> PERFORMANCES <span>›</span></summary><div className="mssTrainingHomeMetrics">{[["TENTATIVES",summary?.attempts??0],["DERNIÈRE",summary?.lastPerformance!=null?`${summary.lastPerformance}/100`:"—"],["RECORD",summary?.bestPerformance!=null?`${summary.bestPerformance}/100`:"—"]].map(([label,value])=><div key={String(label)}><strong>{value}</strong><small>{label}</small></div>)}</div><p>{hasHistory?`Dernière séance : ${lastWhen}${summary?.lastAccuracy!=null?` · précision cible ${summary.lastAccuracy}%`:""} · ${summary?.lastSuccess?"objectif atteint":"objectif à retenter"}`:"Aucune tentative enregistrée."}</p>{hasHistory&&summary?.comparableAttempts!=null&&<p>Record : {summary.measuredAttempts??0} résultat(s) mesuré(s) à configuration identique.</p>}{hasHistory&&summary?.lastMetricLabel&&<p>{summary.lastMetricLabel} : {summary.lastMetricValue}</p>}</details>
    <details className="mssTrainingDetailAccordionP13"><summary><HubGlyph name="records" size={25}/> PROGRESSION <span>›</span></summary>{summary?.objective && <div className="mssTrainingP25Objective"><small>OBJECTIF DE RÉGULARITÉ</small><strong>{summary.objective.target}/100</strong><span>{summary.objective.attempts ? `${summary.objective.passes}/${summary.objective.required} réussites requises · ${summary.objective.attempts} dernières mesures comparables` : "Première référence à établir"}</span><small>{summary.objective.confirmed>=95?"Palier maximal à maintenir":summary.objective.confirmed?`Palier consolidé : ${summary.objective.confirmed}/100`:"Aucun palier consolidé"}</small></div>}{summary?.regularity && <div className="mssTrainingHomeMetrics mssTrainingP25Regularity"><div><strong>{summary.regularity.median==null?"—":`${Math.round(summary.regularity.median)}/100`}</strong><small>MÉDIANE</small></div><div><strong>{summary.regularity.range==null?"—":`${Math.round(summary.regularity.range)} pts`}</strong><small>AMPLITUDE</small></div></div>}<p>{progression?.mastered?"Maîtrise validée":`Niveau ${progression?.level??0}/5`}</p><p>{progression?.currentObjective||"Premier objectif à valider"}</p><p>{progression?.nextObjective||detail.nextObjective}</p></details>
  </div>;
}
