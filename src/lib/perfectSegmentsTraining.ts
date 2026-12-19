import { SEGMENTS, perfectSegment, type PerfectVisit } from './perfectSegments';

export const PERFECT_TRAINING_MODE = 'training_perfect_segments';
export const PERFECT_TRAINING_VARIANTS = ['free','S','D','T','B','random','collection','weak','coach'] as const;
export type PerfectTrainingVariant = typeof PERFECT_TRAINING_VARIANTS[number];
export type PrecisionDart = {v:number;mult:1|2|3};
export type PrecisionTurn = {id:string;playerId:string;visitIndex:number;darts:PrecisionDart[];target:string|null;timestamp:number;dartSetId?:string};
export function normalizeCoachTargets(input:unknown):string[] {
  if(!Array.isArray(input))return [];
  return [...new Set(input.filter((s):s is string=>typeof s==='string'&&SEGMENTS.includes(s)))].slice(0,3);
}
export function trainingTargets(variant:PerfectTrainingVariant, history:PerfectVisit[]=[], coachTargets:unknown=[]):string[] {
  if(variant==='coach')return normalizeCoachTargets(coachTargets);
  if(variant==='free')return [];
  if(variant==='random')return [...SEGMENTS];
  if(variant==='collection'||variant==='weak'){
    const counts=new Map(SEGMENTS.map(s=>[s,0]));
    for(const v of history)if(v.segment&&counts.has(v.segment))counts.set(v.segment,(counts.get(v.segment)||0)+1);
    if(variant==='collection')return SEGMENTS.filter(s=>!counts.get(s));
    return [...SEGMENTS].sort((a,b)=>(counts.get(a)||0)-(counts.get(b)||0));
  }
  return SEGMENTS.filter(s=>s.startsWith(variant));
}
export function trainingProgress(turns:PrecisionTurn[],targets:string[],variant:PerfectTrainingVariant){
  const closed=new Set<string>(); let perfect=0, success=0, streak=0, bestStreak=0;
  for(const t of turns){const s=perfectSegment(t.darts);if(s){perfect++;}if(s&&(!t.target||s===t.target)){success++;streak++;bestStreak=Math.max(streak,bestStreak);closed.add(s);}else streak=0;}
  const complete=variant!=='free'&&variant!=='random'&&targets.length>0&&targets.every(s=>closed.has(s));
  return {closed,perfect,success,streak,bestStreak,complete};
}
export function nextTrainingTarget(targets:string[],variant:PerfectTrainingVariant,turns:PrecisionTurn[],randomIndex=0):string|null{
  if(variant==='free'||!targets.length)return null;
  if(variant==='random')return targets[Math.max(0,Math.min(targets.length-1,Math.floor(randomIndex)))]??null;
  const closed=trainingProgress(turns,targets,variant).closed;
  return targets.find(s=>!closed.has(s))??null;
}
export function buildPerfectTrainingRecord(input:{id:string;profile:{id:string;name:string};dartSetId:string;variant:PerfectTrainingVariant;targets:string[];limit:number;startedAt:number;turns:PrecisionTurn[];endedAt:number}){
  const {id,profile,dartSetId,variant,targets,limit,startedAt,turns,endedAt}=input;
  const result=trainingProgress(turns,targets,variant);
  const players=[{id:profile.id,name:profile.name,...(dartSetId?{dartSetId}:{})}];
  const summary={title:'PERFECT SEGMENTS',kind:PERFECT_TRAINING_MODE,mode:PERFECT_TRAINING_MODE,sport:'darts',isTraining:true,finished:true,darts:turns.length*3,visits:turns.length,perfectVisits:result.perfect,targetSuccesses:result.success,closedSegments:[...result.closed],bestStreak:result.bestStreak,completedObjectives:result.complete};
  return {id,kind:PERFECT_TRAINING_MODE,status:'finished',createdAt:startedAt,updatedAt:endedAt,players,summary,payload:{kind:PERFECT_TRAINING_MODE,mode:PERFECT_TRAINING_MODE,sport:'darts',players,config:{variant,targets,limit,isTraining:true},visitHistory:turns.map(t=>({...t,darts:t.darts.map(d=>({...d}))})),summary}};
}
