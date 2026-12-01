import { TRAINING_EXERCISE_CATALOG, isTrainingProgramExercise, type TrainingExerciseFamily } from '../catalog/trainingExerciseCatalog';
import { trainingFamilyDifficulty } from "../catalog/trainingPlanBalance";
import type { TrainingDetailedSession } from './trainingStatsHub';

const catalog = new Map(TRAINING_EXERCISE_CATALOG.filter(e=>isTrainingProgramExercise(e)&&e.engine==='target_hits'&&e.target&&e.hitsGoal).map(e=>[e.id,e]));
export type TargetDiagnostic = {target:string;family:TrainingExerciseFamily;darts:number;hits:number;expected:number;sessions:number;rate:number;reference:number;ratio:number;status:'insufficient'|'work'|'consolidate'|'achieved';latestAt:number};
/** Explicit target attempts, never infer accuracy from exposure in a scoring session. */
export function trainingTargetDiagnostics(rows:readonly TrainingDetailedSession[]):TargetDiagnostic[] {
  const participants=new Set(rows.filter(r=>r.participantType!=='bot'&&r.participantId).map(r=>r.participantId));
  if(participants.size>1)return []; // caller must select one player
  const seen=new Set<string>();
  const map=new Map<string,{target:string;family:TrainingExerciseFamily;darts:number;hits:number;expected:number;sessions:number;latestAt:number}>();
  for(const row of [...rows].sort((a,b)=>(b.endedAt||0)-(a.endedAt||0))){
    if(row.modeId!=='training_lab'||row.participantType==='bot'||!row.id||seen.has(row.id))continue;
    if(participants.size&& !row.participantId)continue;
    const id=String(row.metrics?.exerciseId||row.config?.exerciseId||'');
    if(row.metrics?.exerciseId&&row.config?.exerciseId&&row.metrics.exerciseId!==row.config.exerciseId)continue;
    const ex=catalog.get(id);
    if(!ex?.target||!ex.hitsGoal||row.metrics?.precisionUnavailable===true||Number(row.metrics?.aggregatedDarts||0)!==0||!Number.isInteger(row.darts)||row.darts<=0||row.darts>ex.maxDarts||!Number.isInteger(row.hits)||row.hits<0||row.hits>Math.min(row.darts,ex.hitsGoal))continue;
    if ((row.metrics?.goal != null && row.metrics.goal !== ex.hitsGoal) || (row.metrics?.maxDarts != null && row.metrics.maxDarts !== ex.maxDarts)) continue;
    const accuracy=row.metrics?.accuracyPct;
    if(typeof accuracy!=='number'||!Number.isFinite(accuracy)||Math.abs(accuracy-100*row.hits/row.darts)>1)continue;
    seen.add(row.id);
    const key=`${ex.family}:${ex.target}`;
    const g=map.get(key)||{target:ex.target,family:ex.family,darts:0,hits:0,expected:0,sessions:0,latestAt:row.endedAt||0};
    if(g.sessions>=6)continue; // recent reference, not lifetime penalty
    g.darts+=row.darts;g.hits+=row.hits;g.expected+=row.darts*ex.hitsGoal/ex.maxDarts;g.sessions++;map.set(key,g);
  }
  return [...map.values()].map(g=>{const ratio=g.hits/g.expected;const status:TargetDiagnostic['status']=g.sessions<2||g.darts<30?'insufficient':ratio<.8?'work':ratio<1?'consolidate':'achieved';return {...g,ratio,rate:100*g.hits/g.darts,reference:100*g.expected/g.darts,status};}).sort((a,b)=>a.ratio-b.ratio||b.darts-a.darts||a.target.localeCompare(b.target));
}

/** Pick a supported drill for the actual target, without raising the current difficulty. */
export function recommendedTargetExercise(row:TargetDiagnostic,history:readonly TrainingDetailedSession[]) {
  const ceiling=trainingFamilyDifficulty(row.family,'standard',history);
  return [...catalog.values()].filter(e=>e.family===row.family&&e.target===row.target&&e.difficulty<=ceiling&&100*(e.hitsGoal||0)/e.maxDarts<=row.reference+1e-6)
    .sort((a,b)=>a.difficulty-b.difficulty||(a.hitsGoal||0)/a.maxDarts-(b.hitsGoal||0)/b.maxDarts||a.maxDarts-b.maxDarts)[0]||null;
}
