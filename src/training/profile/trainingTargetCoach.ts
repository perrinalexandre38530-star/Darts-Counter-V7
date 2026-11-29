import { compatiblePlanReplacement } from "../catalog/trainingPlanBalance";
import { TRAINING_EXERCISE_CATALOG, isTrainingProgramExercise, type TrainingExerciseFamily } from '../catalog/trainingExerciseCatalog';
import type { TrainingDetailedSession } from '../stats/trainingStatsHub';
import { trainingTargetDiagnostics } from '../stats/trainingTargetDiagnostics';

/** Target-hit drills only: exposure to a sector is not a measure of accuracy. */
export function buildTrainingTargetPriorities(rows: readonly TrainingDetailedSession[]) {
  return trainingTargetDiagnostics(rows).filter(g=>g.status==='work');
}
export type TrainingTargetPriority=ReturnType<typeof buildTrainingTargetPriorities>[number];
export function adaptDailyTargetCore(ids:readonly string[], priorities:readonly TrainingTargetPriority[], focus:TrainingExerciseFamily|'balanced') {
  const next=[...ids];
  const catalog=new Map(TRAINING_EXERCISE_CATALOG.map(e=>[e.id,e]));
  const edge=ids.length>=8?2:1;
  for(const priority of priorities){
    if(focus!=='balanced'&&priority.family!==focus)continue;
    if(ids.some(id=>{const e=catalog.get(id);return e?.target===priority.target&&e.family===priority.family;}))continue;
    for(let i=edge;i<ids.length-edge;i++){
      const old=catalog.get(ids[i]); if(!old||old.family!==priority.family)continue;
      const candidate=TRAINING_EXERCISE_CATALOG.filter(e=>isTrainingProgramExercise(e)&&e.engine==='target_hits'&&e.family===priority.family&&e.target===priority.target&&!ids.includes(e.id)&&e.difficulty<=old.difficulty&&e.maxDarts<=old.maxDarts&&!!e.hitsGoal&&100*e.hitsGoal/e.maxDarts<=priority.reference+1e-6&&(priority.ratio>=.5||100*e.hitsGoal/e.maxDarts<priority.reference-1e-6)&&compatiblePlanReplacement(e,ids,i)).sort((a,b)=>a.difficulty-b.difficulty||(a.hitsGoal||0)/a.maxDarts-(b.hitsGoal||0)/b.maxDarts||a.maxDarts-b.maxDarts)[0];
      if(candidate){next[i]=candidate.id;return {ids:next,priority};}
    }
  }
  return {ids:next,priority:null};
}
