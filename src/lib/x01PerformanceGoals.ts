import { aggregateProSamples, type ProFilter, type ProSample } from './x01ProLongitudinal';
import { acceptPerformancePlan, buildPerformancePlan, type PerformancePlan } from './x01PerformanceCoach';

// A goal is a local, profile-scoped snapshot, never a new statistics archive.
export type PerformanceGoal = { version:1; createdAt:number; plan:PerformancePlan; target:number };
export const performanceGoalKey=(profileId:string,f:ProFilter)=>`dc_x01_performance_goal_v1:${encodeURIComponent(profileId)}:${f.startScore}:${f.variant}:${f.outMode}:${f.scope}`;
const metrics=['avg3','doubleRate','checkout','pressureRate'] as const;
const validFilter=(f:ProFilter)=>!!f&&[301,501,701,901,1001].includes(f.startScore)&&['solo','duo','multi','team'].includes(f.variant)&&['single','double','master'].includes(f.outMode)&&['local','online'].includes(f.scope);
const maxFor=(metric:PerformancePlan['metric'])=>metric==='avg3'?180:100;
export function goalTarget(plan:PerformancePlan){return Math.round(Math.min(maxFor(plan.metric),plan.baseline+(plan.metric==='avg3'?3:5))*10)/10;}
function validPlan(p:PerformancePlan,profileId:string,f:ProFilter){
  return !!p&&!!acceptPerformancePlan(p,profileId)&&validFilter(p.filter)&&performanceGoalKey(profileId,p.filter)===performanceGoalKey(profileId,f)&&p.filter.includeEstimated===false&&metrics.includes(p.metric)&&Number.isFinite(p.baseline)&&p.baseline>=0&&p.baseline<=maxFor(p.metric)&&Number.isInteger(p.sampleCount)&&p.sampleCount>=5&&typeof p.reason==='string'&&typeof p.goal==='string'&&typeof p.evidence==='string';
}
export function createPerformanceGoal(plan:PerformancePlan,now=Date.now()):PerformanceGoal|null{
  if(!plan||!validPlan(plan,plan.profileId,plan.filter)||!Number.isFinite(now)||now<=0)return null;
  return {version:1,createdAt:now,plan:JSON.parse(JSON.stringify(plan)),target:goalTarget(plan)};
}
export function readPerformanceGoal(profileId:string,f:ProFilter,storage:Pick<Storage,'getItem'>=localStorage):PerformanceGoal|null{
  if(!profileId||!validFilter(f))return null;
  const raw=storage.getItem(performanceGoalKey(profileId,f)); if(raw===null)return null;
  const g=JSON.parse(raw) as PerformanceGoal;
  if(!g||g.version!==1||!Number.isFinite(g.createdAt)||g.createdAt<=0||!g.plan||!validPlan(g.plan,profileId,f)||g.target!==goalTarget(g.plan))throw new Error('Invalid X01 goal');
  return g;
}
export function savePerformanceGoal(goal:PerformanceGoal,profileId:string,f:ProFilter,storage:Pick<Storage,'getItem'|'setItem'>=localStorage){
  if(!profileId||!goal||!validFilter(f)||!validPlan(goal.plan,profileId,f)||goal.version!==1||goal.target!==goalTarget(goal.plan)||!Number.isFinite(goal.createdAt)||goal.createdAt<=0)throw new Error('Invalid X01 goal');
  // Refuse to overwrite an existing (even malformed) goal: explicit reset first.
  const key=performanceGoalKey(profileId,f);if(storage.getItem(key)!==null)throw new Error('Goal already exists');
  storage.setItem(key,JSON.stringify(goal));
}
export function removePerformanceGoal(profileId:string,f:ProFilter,storage:Pick<Storage,'removeItem'>=localStorage){if(!profileId||!validFilter(f))throw new Error('Invalid profile or format');storage.removeItem(performanceGoalKey(profileId,f));}
export function evaluatePerformanceGoal(goal:PerformanceGoal,rows:ProSample[],coverageComplete:boolean,now=Date.now()){
  const seen=new Set<string>();
  const exact=rows.filter(r=>!r.estimated&&r.date>goal.createdAt&&r.date<=now&&r.id&&r.darts>0).sort((a,b)=>a.date-b.date||a.id.localeCompare(b.id)).filter(r=>{if(seen.has(r.id))return false;seen.add(r.id);return true;});
  const metric=goal.plan.metric;
  const minimum=metric==='avg3'?10:metric==='pressureRate'?10:20;
  const unit=metric==='avg3'?'matches':metric==='doubleRate'?'attempts':'opportunities';
  // Lock the evaluation to the first complete window, not whichever recent matches look best.
  const evidence=(r:ProSample)=>metric==='avg3'?1:metric==='doubleRate'?(r.doubleComplete?r.doubleAttempts:0):metric==='checkout'?r.opportunities:(r.pressure?.opportunities??0);
  let count=0,end=0;
  for(const r of exact){count+=evidence(r);end++;if(count>=minimum)break;}
  const evaluated=exact.slice(0,end),a=aggregateProSamples(evaluated);
  const value=a[metric];
  const status=!coverageComplete?'partial':count<minimum||value==null?'collecting':value>=goal.target?'achieved':'review';
  // New training advice can use a new set of results; it never replaces the saved objective.
  const nextPlan=coverageComplete&&count>=minimum?buildPerformancePlan(goal.plan.profileId,exact,goal.plan.filter):null;
  return {status,value,count,minimum,unit,matches:evaluated.length,delta:value==null?null:value-goal.plan.baseline,nextPlan};
}
