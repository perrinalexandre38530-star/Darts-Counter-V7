import type { TrainingDetailedSession } from "./trainingStatsHub";

// Keep the live attempt out of its own comparison baseline, including after saving.
export function previousExerciseSessions(rows: TrainingDetailedSession[], exerciseId: string, startedAt?: number) {
  return rows.filter(row => String(row.metrics?.exerciseId || row.config?.exerciseId || "") === exerciseId &&
    (startedAt == null || (Number.isFinite(row.endedAt) && row.endedAt <= startedAt && row.startedAt !== startedAt)))
    .sort((a,b) => (b.endedAt || 0) - (a.endedAt || 0));
}
export function measuredScore(value: unknown): number | null {
  const score = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isFinite(score) && score >= 0 && score <= 100 ? Math.round(score) : null;
}
export function buildExerciseInsights(history: TrainingDetailedSession[]) {
  const measured = history.flatMap(row => {
    const score = measuredScore(row.metrics?.performanceScore);
    return score === null ? [] : [{ row, score }];
  });
  const recent = measured.slice(0,5);
  const best = measured.reduce<typeof measured[number] | null>((winner, item) => !winner || item.score > winner.score ? item : winner, null);
  const successful = history.filter(row => row.success === true);
  const dartCounts = successful.map(row => row.darts).filter(n => Number.isFinite(n) && n > 0);
  const points = history.map(row=>row.points).filter(n=>Number.isFinite(n) && n >= 0);
  return { recent, best, measuredCount: measured.length, last: measured[0] ?? null,
    average: recent.length ? Math.round(recent.reduce((sum,item)=>sum+item.score,0)/recent.length) : null,
    successes: successful.length, successRate: history.length ? Math.round(successful.length/history.length*100) : null,
    fewestDarts: dartCounts.length ? Math.min(...dartCounts) : null,
    maxPoints: points.length ? Math.max(...points) : null };
}
export type TrainingPlanStep = { title:string; status:"success"|"failed"|"current"|"pending"|"unknown"; performance?:number|null };
export function buildLivePlanSteps(titles: string[], index: number, results: Array<{success:boolean;performanceScore:number}|null|undefined>): TrainingPlanStep[] {
  return titles.map((title,i) => {
    const result=results[i];
    return {title,status:result ? (result.success ? "success" : "failed") : i===index ? "current" : i<index ? "unknown" : "pending", performance:result ? measuredScore(result.performanceScore) : null};
  });
}

export type LiveTrainingVisit = { darts: readonly unknown[]; source?: string; visitScore?: number; dartCount?: number; roundIndex?: number };
const beds = ["S", "D", "T", "BULL", "DBULL", "MISS"] as const;
type Bed = typeof beds[number];
function exactImpact(raw: unknown): {bed:Bed; segment:number; label:string; points:number} | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as {bed?:Bed;segment?:number;value?:number};
  if (!d.bed || !beds.includes(d.bed)) return null;
  const bed = d.bed;
  if (bed === "MISS" || bed === "BULL" || bed === "DBULL") return {bed,segment:0,label:bed === "BULL" ? "BULL25" : bed === "DBULL" ? "BULL50" : "MISS",points:bed === "BULL" ? 25 : bed === "DBULL" ? 50 : 0};
  const n = d.segment ?? d.value;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 20) return null;
  return {bed,segment:n,label:`${bed}${n}`,points:n*(bed === "T" ? 3 : bed === "D" ? 2 : 1)};
}
export function buildLiveVisitInsights(visits: readonly LiveTrainingVisit[], dartsPlayed: number) {
  const total = Number.isSafeInteger(dartsPlayed) && dartsPlayed >= 0 ? dartsPlayed : 0;
  const counts:Record<Bed,number> = {S:0,D:0,T:0,BULL:0,DBULL:0,MISS:0};
  const sectors = Array.from({length:20},(_,i)=>({sector:i+1,S:0,D:0,T:0}));
  let known = 0, represented = 0;
  const rows = visits.flatMap<{index:number;number:number;labels:{label:string;bed:Bed|"unknown"}[];darts:number;points:number|null;aggregate:boolean}>((visit,index)=>{
    if (!visit || !Array.isArray(visit.darts)) return [];
    const number = Number.isSafeInteger(visit.roundIndex) && visit.roundIndex! >= 0 ? visit.roundIndex!+1 : index+1;
    if (visit.source === "aggregate_visit") {
      const n=visit.dartCount, score=visit.visitScore;
      if (visit.darts.length || typeof n !== "number" || !Number.isInteger(n) || n<1 || n>3 || typeof score !== "number" || !Number.isInteger(score) || score<0 || score>60*n) return [];
      represented += n;
      return [{index,number,labels:[] as {label:string;bed:Bed|"unknown"}[],darts:n,points:score as number|null,aggregate:true}];
    }
    if (!visit.darts.length || visit.darts.length>3) return [];
    const impacts=visit.darts.map(exactImpact);
    represented += impacts.length;
    for (const d of impacts) if(d){ known++; counts[d.bed]++; if(d.bed==="S"||d.bed==="D"||d.bed==="T") sectors[d.segment-1][d.bed]++; }
    return [{index,number,labels:impacts.map(d=>d ? {label:d.label,bed:d.bed} : {label:"?",bed:"unknown" as const}),darts:impacts.length,points:impacts.every(Boolean)?impacts.reduce((s,d)=>s+(d?.points??0),0):null,aggregate:false}];
  });
  // A corrupted/duplicated buffer cannot be attributed to the current attempt.
  if(represented>total) return {total,known:0,unknown:total,represented:0,counts:{S:0,D:0,T:0,BULL:0,DBULL:0,MISS:0},sectors:[],rows:[],invalid:true};
  return {total,known,unknown:total-known,represented,counts,sectors,rows,invalid:false};
}
export function dartSetInsightKey(set: {id:string;weightGrams?:number}|null|undefined) {
  return set?.id ? JSON.stringify([String(set.id),set.weightGrams??null]) : '';
}
export function buildDartSetInsights(history: TrainingDetailedSession[]) {
  const groups = new Map<string,{id:string;key:string;name:string;rows:TrainingDetailedSession[]}>();
  const seen=new Set<string>();
  for(const row of history){
    const set=row.dartSet;
    if(!set?.id || !row.id || seen.has(row.id)) continue;
    seen.add(row.id);
    const id=String(set.id),key=dartSetInsightKey(set);
    if(!groups.has(key)) groups.set(key,{id,key,name:(set.name||"Dartset")+(set.weightGrams?` · ${set.weightGrams} g`:''),rows:[]});
    groups.get(key)!.rows.push(row);
  }
  return Array.from(groups.values(),({id,key,name,rows})=>({id,key,name,sessions:rows.length, ...buildExerciseInsights(rows)}));
}

/** Only validated exact visits: aggregated scores cannot supply per-dart positions. */
export function buildVisitRhythm(live: ReturnType<typeof buildLiveVisitInsights>) {
  const slots = Array.from({length:3},(_,i)=>({position:i+1,count:0,sum:0,sumSquares:0,misses:0}));
  for(const row of live.rows){
    if(row.aggregate || row.points===null) continue;
    row.labels.forEach((d,i)=>{
      const p=slots[i]; if(!p) return;
      const points=d.bed==='BULL'?25:d.bed==='DBULL'?50:d.bed==='MISS'?0:Number(d.label.slice(1))*(d.bed==='T'?3:d.bed==='D'?2:1);
      if(!Number.isFinite(points))return;
      p.count++;p.sum+=points;p.sumSquares+=points*points;p.misses+=Number(d.bed==='MISS');
    });
  }
  return slots.map(p=>({...p,average:p.count?p.sum/p.count:null,deviation:p.count>=2?Math.sqrt(Math.max(0,p.sumSquares/p.count-(p.sum/p.count)**2)):null}));
}
/** Standard clockwise order. Simple ring location is not recorded, so both rings share its count. */
export const TRAINING_BOARD_ORDER=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5] as const;
export function trainingBoardWedge(index:number,inner:number,outer:number) {
  const point=(r:number,angle:number)=>`${(150+r*Math.cos(angle)).toFixed(4)},${(150+r*Math.sin(angle)).toFixed(4)}`;
  const a=(index*18-99)*Math.PI/180,b=a+Math.PI/10;
  return `M${point(outer,a)} A${outer},${outer} 0 0 1 ${point(outer,b)} L${point(inner,b)} A${inner},${inner} 0 0 0 ${point(inner,a)} Z`;
}
