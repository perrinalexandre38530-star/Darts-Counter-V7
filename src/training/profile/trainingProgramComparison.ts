/** Programs may have equal duration and very different targets/difficulties.
 * Only compare the same ordered stable exercise definitions, including adaptations. */
export function comparableTrainingPrograms(a:{exerciseIds:readonly string[]},b:{exerciseIds:readonly string[]}):boolean {
  return Array.isArray(a.exerciseIds)&&Array.isArray(b.exerciseIds)&&!!a.exerciseIds.length&&a.exerciseIds.length===b.exerciseIds.length&&a.exerciseIds.every((id,i)=>id===b.exerciseIds[i]);
}

/** Coaching comparisons keep the actual participant, exercise order and (when
 * recorded) the objective and entry coverage of each step. Legacy plans can
 * only be compared to other legacy plans with the same exercise definitions. */
export function comparableCoachingPrograms(
  a: Pick<import("./trainingPlanTracker").TrainingProgramSessionRecord,"participantId"|"exerciseIds"|"stepResults">,
  b: Pick<import("./trainingPlanTracker").TrainingProgramSessionRecord,"participantId"|"exerciseIds"|"stepResults">,
): boolean {
  if (!a.participantId || a.participantId!==b.participantId || !comparableTrainingPrograms(a,b)) return false;
  if (!a.stepResults?.length && !b.stepResults?.length) return true;
  if (!a.stepResults || !b.stepResults || a.stepResults.length!==a.exerciseIds.length || b.stepResults.length!==b.exerciseIds.length) return false;
  return a.stepResults.every((step,i)=>{
    const other=b.stepResults?.[i];
    return !!other && step.exerciseId===a.exerciseIds[i] && other.exerciseId===b.exerciseIds[i] && Number.isFinite(step.goal) && step.goal===other.goal && !!step.precisionUnavailable===!!other.precisionUnavailable && !!step.aggregatedDarts===!!other.aggregatedDarts;
  });
}

/** Independent, same-player pairs from two disjoint periods, most recent first. */
export function compareTrainingProgramPeriods(current:readonly import('./trainingPlanTracker').TrainingProgramSessionRecord[],previous:readonly import('./trainingPlanTracker').TrainingProgramSessionRecord[]) {
  const valid=(rows:typeof current)=>Array.from(new Map([...rows].filter(r=>r.id&&r.participantId&&Number.isFinite(r.performanceScore)&&r.performanceScore>=0&&r.performanceScore<=100).sort((a,b)=>a.endedAt-b.endedAt).map(r=>[JSON.stringify([r.participantId,r.id]),r])).values()).reverse();
  const recent=valid(current),prior=valid(previous),currentIds=new Set(recent.map(r=>JSON.stringify([r.participantId,r.id]))),used=new Set<string>();
  const pairs: {current:number;previous:number}[]=[];
  for(const row of recent){
    const old=prior.find(p=>{const key=JSON.stringify([p.participantId,p.id]);return !currentIds.has(key)&&!used.has(key)&&comparableCoachingPrograms(row,p)&&p.endedAt<row.endedAt;});
    if(old){used.add(JSON.stringify([old.participantId,old.id]));pairs.push({current:row.performanceScore,previous:old.performanceScore});}
  }
  const mean=(key:'current'|'previous')=>pairs.length?pairs.reduce((n,p)=>n+p[key],0)/pairs.length:null;
  const a=mean('current'),b=mean('previous');
  return {pairs:pairs.length,current:a,previous:b,delta:pairs.length>=2&&a!==null&&b!==null?a-b:null};
}
