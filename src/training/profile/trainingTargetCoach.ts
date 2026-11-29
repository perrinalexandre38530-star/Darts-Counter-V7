import { compatiblePlanReplacement } from "../catalog/trainingPlanBalance";
import { TRAINING_EXERCISE_CATALOG, isTrainingProgramExercise, type TrainingExerciseFamily } from '../catalog/trainingExerciseCatalog';
import type { TrainingDetailedSession } from '../stats/trainingStatsHub';

/** Target-hit drills only: exposure to a sector is not a measure of accuracy. */
export function buildTrainingTargetPriorities(rows: readonly TrainingDetailedSession[]) {
  const catalog = new Map(TRAINING_EXERCISE_CATALOG.filter(e=>isTrainingProgramExercise(e)&&e.engine==='target_hits'&&e.target&&e.hitsGoal).map(e=>[e.id,e]));
  const byTarget=new Map<string,{target:string;family:TrainingExerciseFamily;darts:number;hits:number;expected:number;sessions:number}>();
  const seen=new Set<string>();
  for(const row of rows){
    if(row.modeId!=='training_lab'||!row.id||seen.has(row.id))continue;
    seen.add(row.id);
    const ex=catalog.get(String(row.metrics?.exerciseId||row.config?.exerciseId||''));
    if(!ex?.target||!ex.hitsGoal||row.metrics?.precisionUnavailable===true||Number(row.metrics?.aggregatedDarts||0)!==0||!Number.isInteger(row.darts)||row.darts<=0||row.darts>ex.maxDarts||!Number.isInteger(row.hits)||row.hits<0||row.hits>row.darts||row.hits>ex.hitsGoal)continue;
    // Only measured target-hit outcomes; reject legacy ambiguous/missing accuracy.
    const accuracy=row.metrics?.accuracyPct;
    if(typeof accuracy!=='number'||!Number.isFinite(accuracy)||Math.abs(accuracy-100*row.hits/row.darts)>1)continue;
    const key=`${ex.family}:${ex.target}`;
    const g=byTarget.get(key)||{target:ex.target,family:ex.family,darts:0,hits:0,expected:0,sessions:0};
    g.darts+=row.darts;g.hits+=row.hits;g.expected+=row.darts*ex.hitsGoal/ex.maxDarts;g.sessions++;byTarget.set(key,g);
  }
  return [...byTarget.values()].filter(g=>g.sessions>=2&&g.darts>=30).map(g=>({...g,rate:100*g.hits/g.darts,reference:100*g.expected/g.darts,ratio:g.hits/g.expected})).filter(g=>g.ratio<0.8).sort((a,b)=>a.ratio-b.ratio||b.darts-a.darts||a.target.localeCompare(b.target));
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
      const candidate=TRAINING_EXERCISE_CATALOG.filter(e=>isTrainingProgramExercise(e)&&e.engine==='target_hits'&&e.family===priority.family&&e.target===priority.target&&!ids.includes(e.id)&&e.difficulty<=old.difficulty&&e.maxDarts<=old.maxDarts&&compatiblePlanReplacement(e,ids,i)).sort((a,b)=>a.difficulty-b.difficulty||a.maxDarts-b.maxDarts)[0];
      if(candidate){next[i]=candidate.id;return {ids:next,priority};}
    }
  }
  return {ids:next,priority:null};
}
