/** Shared evidence rules for read-only X01 match projections. No inferred intent.
 * Checkout opportunities are VOLLEYS, not darts aimed at a double. */
export function knownX01Number(...values:unknown[]):number|null {
 for(const v of values){
  if(v===null||v===undefined||v===''||typeof v==='boolean'||typeof v==='object')continue;
  const n=Number(v);
  if(Number.isFinite(n)&&n>=0)return n;
 }
 return null;
}
export function knownX01Count(...values:unknown[]):number|null {
 for(const v of values){const n=knownX01Number(v); if(n!==null&&Number.isInteger(n))return n;}
 return null;
}
export type X01CheckoutEvidence={attempts:number|null;successes:number|null};
export function x01CheckoutEvidence(attempts:unknown,successes:unknown):X01CheckoutEvidence {
 const a=knownX01Count(attempts),s=knownX01Count(successes);
 return {attempts:a!==null&&s!==null&&s>a?null:a,successes:s};
}
export function aggregateX01CheckoutEvidence(rows:readonly X01CheckoutEvidence[]){
 let attempts=0,successes=0,unknown=0;
 for(const row of rows){const a=x01CheckoutEvidence(row.attempts,row.successes);
  attempts+=a.attempts??0;successes+=a.successes??0;
  if(a.attempts===null||a.successes===null)unknown++;
 }
 return {attempts,successes,unknown,rate:!unknown&&attempts>0?100*successes/attempts:null};
}
export type X01ScoringEvidence={darts:number|null;points:number|null;avg3:number|null;estimated:boolean};
export function x01ScoringEvidence(dartsValue:unknown,pointsValue:unknown,averageValue:unknown):X01ScoringEvidence{
 const darts=knownX01Count(dartsValue);let points=knownX01Number(pointsValue);let avg3=knownX01Number(averageValue);let estimated=false;
 // Legacy saves may contain a team total alongside an individual average.
 // Keep the previous canonical reconciliation, explicitly mark it estimated.
 if(darts!==null&&darts>0&&avg3!==null){
   const implied=avg3*darts/3;
   if(points===null||Math.abs(points-implied)>Math.max(6,implied*.1)){points=implied;estimated=true;}
 }
 if(darts!==null&&darts>0&&points!==null)avg3=points*3/darts;
 return {darts,points,avg3,estimated};
}
export function aggregateX01ScoringEvidence(rows:readonly X01ScoringEvidence[]){
 let darts=0,points=0,eligible=0,estimated=0;
 for(const r of rows){
   if(r.darts===null||r.darts<=0||r.points===null||!Number.isFinite(r.points))continue;
   darts+=r.darts;points+=r.points;eligible++;if(r.estimated)estimated++;
 }
 return {darts,points,eligible,estimated,excluded:rows.length-eligible,value:darts?points*3/darts:null};
}

/** All checkout values, not the maximum checkout of each match. */
export function aggregateX01FinishValues(rows:readonly {finishTotal?:number;finishCount?:number}[]){
 let count=0,total=0,covered=0;
 for(const r of rows){
   const c=knownX01Count(r.finishCount),t=knownX01Count(r.finishTotal);
   if(c===null||t===null||(c===0&&t!==0)||t<c||t>180*c)continue;
   count+=c;total+=t;covered++;
 }
 return {count,total,covered,excluded:rows.length-covered,average:count?total/count:null};
}

export type X01FinishTotalsV1={version:1;byPlayer:Record<string,{finishCount:number;finishTotal:number}>};
export function buildX01FinishTotalsV1(visits:readonly {playerId:string;finish:boolean;score:number}[],ids:readonly string[]):X01FinishTotalsV1|undefined{
 const byPlayer=Object.fromEntries(ids.filter(Boolean).map(id=>[id,{finishCount:0,finishTotal:0}]));
 for(const v of visits){if(!v.finish)continue;
   if(!Object.hasOwn(byPlayer,v.playerId)||!Number.isInteger(v.score)||v.score<=0||v.score>180)return undefined;
   const row=byPlayer[v.playerId];
   if(!row)return undefined;
   row.finishCount++;row.finishTotal+=v.score;
 }
 return {version:1,byPlayer};
}
export function readX01FinishTotalsV1(raw:any):X01FinishTotalsV1|undefined{
 if(raw?.version!==1||!raw.byPlayer||typeof raw.byPlayer!=='object'||Array.isArray(raw.byPlayer))return undefined;
 const entries=Object.entries(raw.byPlayer).flatMap(([id,v]:[string,any])=>{
   const c=knownX01Count(v?.finishCount),t=knownX01Count(v?.finishTotal);
   return id&&c!==null&&t!==null&&t>=c&&t<=180*c?[[id,{finishCount:c,finishTotal:t}] as const]:[];
 });
 return entries.length?{version:1,byPlayer:Object.fromEntries(entries)}:undefined;
}

/** Explicit training category; do not infer from a player's name or arbitrary nested text. */
export function isTrainingX01EvidenceRecord(record:any):boolean {
 const p=record?.payload, q=p?.payload;
 const nodes=[record,p,q,record?.summary,p?.summary,q?.summary,record?.game,p?.game,record?.config,p?.config,record?.decoded,record?.decoded?.summary].filter(Boolean);
 const tags=nodes.flatMap(n=>[n.kind,n.mode,n.modeId,n.gameMode,typeof n.game==='string'?n.game:null,n.source]).filter(v=>typeof v==='string').map(v=>v.toLowerCase().replace(/[^a-z0-9]/g,''));
 return tags.some(v=>v==='trainingx01'||v==='x01training') ||
  (tags.some(v=>v.startsWith('x01'))&&nodes.some(n=>n.isTraining===true));
}
