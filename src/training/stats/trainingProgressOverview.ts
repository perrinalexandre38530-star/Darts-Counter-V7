import type { TrainingDetailedSession } from './trainingStatsHub';
import { trainingComparisonGroups } from './trainingHistoryCompare';
import { TRAINING_EXERCISE_CATALOG, isTrainingTechnique } from '../catalog/trainingExerciseCatalog';
import { measuredScore } from './trainingPlayInsights';
const dayMs=86400000;
export const trainingPeriods=[7,30,90] as const;
export type TrainingPeriod=typeof trainingPeriods[number];
const catalog=new Map(TRAINING_EXERCISE_CATALOG.map(e=>[e.id,e]));
/** Highest floor across five successive measured attempts of one configuration.
 * Ties favour a tighter spread, then the most recent window. Missing measurements break the series. */
export function trainingRegularityRecord(rows:readonly TrainingDetailedSession[]){
 let best:{floor:number;median:number;range:number;date:number;start:number}|null=null;
 for(let i=0;i+5<=rows.length;i++){
  const window=rows.slice(i,i+5), values=window.map(r=>measuredScore(r.metrics?.performanceScore));
  if(values.some(v=>v===null))continue;
  const ordered=(values as number[]).slice().sort((a,b)=>a-b);
  const candidate={floor:ordered[0],median:ordered[2],range:ordered[4]-ordered[0],date:window[0].endedAt,start:window[4].endedAt};
  if(!best||candidate.floor>best.floor||(candidate.floor===best.floor&&(candidate.range<best.range||(candidate.range===best.range&&candidate.date>best.date))))best=candidate;
 }
 return best;
}
export function buildTrainingProgressOverview(rows:readonly TrainingDetailedSession[],profileId:string|null,days:TrainingPeriod,now=Date.now()){
 const valid=profileId?rows.filter(r=>r.participantId===profileId&&r.participantType==='player'&&Number.isFinite(r.endedAt)&&r.endedAt<=now&&Number.isFinite(r.darts)&&r.darts>0&&!(r.metrics?.exerciseId&&r.config?.exerciseId&&r.metrics.exerciseId!==r.config.exerciseId)):[];
 const groups=trainingComparisonGroups(valid).filter(g=>{const r=g.rows[0];const e=catalog.get(String(r.metrics?.exerciseId||r.config?.exerciseId||''));return !e||!isTrainingTechnique(e);});
 const start=now-days*dayMs,priorStart=start-days*dayMs;
 const recent=groups.flatMap(g=>g.rows.filter(r=>r.endedAt>start));
 const previous=groups.flatMap(g=>g.rows.filter(r=>r.endedAt>priorStart&&r.endedAt<=start));
 const records=groups.flatMap(g=>{
  const row=g.rows[0];const e=catalog.get(String(row.metrics?.exerciseId||row.config?.exerciseId||''));
  if(!e||row.modeId!=='training_lab')return [];
  const measured=g.rows.flatMap(r=>{const score=measuredScore(r.metrics?.performanceScore);return score===null?[]:[{row:r,score}];});
  if(!measured.length)return [];
  const best=measured.reduce((a,b)=>b.score>a.score?b:a);
  return [{key:g.key,title:e.title,family:e.family,difficulty:e.difficulty,configuration:g.label,best:best.score,date:best.row.endedAt,sessions:g.rows.length,measured:measured.length,regularity:trainingRegularityRecord(g.rows)}];
 }).sort((a,b)=>b.date-a.date);
 let weighted=0,samples=0,comparableGroups=0;
 for(const g of groups){
  const scores=(from:number,to:number)=>g.rows.filter(r=>r.endedAt>from&&r.endedAt<=to).flatMap(r=>{const v=measuredScore(r.metrics?.performanceScore);return v===null?[]:[v];});
  const a=scores(start,now),b=scores(priorStart,start),n=Math.min(a.length,b.length,5);
  if(n<2)continue;
  const avg=(v:number[])=>v.slice(0,n).reduce((s,x)=>s+x,0)/n;
  weighted+=(avg(a)-avg(b))*n;samples+=n;comparableGroups++;
 }
 const activity=Array.from({length:7},(_,i)=>{const from=start+days*dayMs*i/7,to=start+days*dayMs*(i+1)/7;return {from,to,count:recent.filter(r=>r.endedAt>from&&r.endedAt<=to).length};});
 return {sessions:recent.length,previousSessions:previous.length,darts:recent.reduce((s,r)=>s+r.darts,0),activeDays:new Set(recent.map(r=>new Date(r.endedAt).toLocaleDateString())).size,delta:samples?weighted/samples:null,comparableGroups,samples,activity,records};
}
