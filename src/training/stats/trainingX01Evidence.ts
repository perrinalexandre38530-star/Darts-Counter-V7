import {makeCanonicalDart, normalizeDart, type CanonicalDart} from '../../lib/dartsTelemetry';
import {exactSegment} from '../../lib/perfectSegments';
import {isX01Finishable,getDraftAimedDoubles,summarizeAimedDoubles,type StatsVisit,type X01AllDoubleStats} from '../../lib/x01FloatingStats';
import {readX01AimedDouble} from '../../lib/x01AimedDouble';
import {knownX01Count,x01CheckoutEvidence} from '../../lib/x01StatEvidence';

export const TRAINING_X01_CHECKOUT_SEMANTICS = 'visit_opportunity_v1' as const;
export type TrainingX01Out = 'simple'|'double'|'master';
export function trainingX01Out(value:unknown):TrainingX01Out|null{
 return value==='simple'||value==='double'||value==='master'?value:null;
}
export function trainingX01Dart(raw:unknown):CanonicalDart|null{
 const segment=exactSegment(raw);if(segment===null)return null;
 if(segment==="MISS")return makeCanonicalDart("MISS",0);
 if(segment==="B25"||segment==="B50")return makeCanonicalDart(segment==="B25"?"BULL":"DBULL",25);
 return makeCanonicalDart(segment[0] as "S"|"D"|"T",Number(segment.slice(1)));
}
export function trainingX01Opportunity(remaining:number,out:TrainingX01Out){
 return Number.isInteger(remaining)&&remaining>0&&isX01Finishable(remaining,out==="simple"?"single":out)?1:0;
}
const isOut=(d:CanonicalDart,out:TrainingX01Out)=>d.score>0&&(out==='simple'||d.bed==='D'||d.bed==='DBULL'||(out==='master'&&d.bed==='T'));

/** A complete replay must start at the configured score and account for every actual
 * dart and every recorded visit boundary, including short busts. Never group a flat log in threes. */
export function replayTrainingX01(start:unknown,outValue:unknown,dartsValue:unknown,visits:unknown,success:boolean){
 const initial=knownX01Count(start),out=trainingX01Out(outValue),darts=knownX01Count(dartsValue);
 if(initial===null||initial<=0||!out||darts===null||darts<=0||!Array.isArray(visits)||!visits.length)return null;
 let remaining=initial,thrown=0,opportunities=0,finishes=0,busts=0,bestVisit=0,finishValue:number|null=null,first9=0;
 const visitScores:number[]=[];
 for(const visit of visits){
  if(remaining<=0||!Array.isArray(visit?.darts)||visit.darts.length<1||visit.darts.length>3)return null;
  if(knownX01Count(visit.meta?.remainingBefore)!==remaining)return null;
  const before=remaining;
  opportunities+=trainingX01Opportunity(before,out);
  let bust=false,finish=false;
  const credits:number[]=[];
  for(const raw of visit.darts){
   if(bust||finish)return null;
   const dart=trainingX01Dart(raw);if(!dart)return null;
   const after=remaining-dart.score;
   finish=after===0&&isOut(dart,out);
   bust=after<0||(after===0&&!finish)||(after===1&&out!=='simple');
   remaining=after;credits.push(dart.score);
  }
  if(bust){remaining=before;busts++;}
  const recorded=visit.result;
  if(visit.bust!==bust||recorded!==(bust?'bust':finish?'checkout':'scored')||knownX01Count(visit.meta?.remainingAfter)!==remaining)return null;
  const score=before-remaining;
  for(const credit of credits){if(thrown<9&&!bust)first9+=credit;thrown++;}
  visitScores.push(score);bestVisit=Math.max(bestVisit,score);
  if(finish){finishes++;finishValue=before;}
 }
 if(thrown!==darts||success!==(remaining===0))return null;
 return {points:initial-remaining,darts,opportunities,finishes,busts,bestVisit,finishValue,visitScores,first9:thrown>=9?first9:null};
}

/** Old coAttempts was a count of possible routes before each dart, not a count
 * of attempts nor of visits. Use only a verified replay or versioned visit counts. */
export function trainingX01CheckoutEvidence(replay:ReturnType<typeof replayTrainingX01>,semantics:unknown,attempts:unknown,successes:unknown,confirmedFinish:boolean){
 if(replay)return x01CheckoutEvidence(replay.opportunities,replay.finishes);
 if(semantics===TRAINING_X01_CHECKOUT_SEMANTICS)return x01CheckoutEvidence(attempts,successes);
 return x01CheckoutEvidence(null,confirmedFinish?1:knownX01Count(successes)===0?0:null);
}

/** Keep the declared target distinct from the physical hit, across both recorder passes. */
export function normalizeTrainingDartEvidence(raw:any){
 const dart=normalizeDart(raw);if(!dart)return null;
 if(exactSegment(raw)===null)return {...dart,meta:{...dart.meta,perfectEvidenceUnknown:true}};
 const aim=readX01AimedDouble(raw?.x01AimedDouble);
 return aim===undefined?dart:{...dart,x01AimedDouble:aim};
}
export function qualifyTrainingX01Visit<T extends object>(darts:readonly T[],before:number,out:TrainingX01Out,noneUnknown=false):T[]{
 const rows=getDraftAimedDoubles(darts,before,out);
 return darts.map((dart,i)=>{
  const row=rows.find(r=>r.index===i);if(!row)return dart;
  const aim=row.aim===undefined&&noneUnknown?null:row.aim;
  return aim===undefined?dart:{...dart,x01AimedDouble:aim};
 });
}
/** A single replay contract for live, restored History and Training statistics. */
export function trainingX01AimedEvidence(start:unknown,outValue:unknown,darts:unknown,visits:unknown,success:boolean):X01AllDoubleStats|null{
 const out=trainingX01Out(outValue);
 if(!out||!replayTrainingX01(start,out,darts,visits,success))return null;
 const rows:StatsVisit[]=(visits as any[]).map((v,i)=>({
  id:i,playerId:'training',sideId:'training',before:v.meta.remainingBefore,after:v.meta.remainingAfter,
  score:v.meta.remainingBefore-v.meta.remainingAfter,bust:v.bust,finish:v.result==='checkout',scoreOnly:false,
  darts:v.darts.map((raw:any)=>{const d=trainingX01Dart(raw)!;return {segment:d.segment??0,multiplier:d.multiplier};}),
  aimedDouble:v.darts.map((raw:any)=>readX01AimedDouble(raw?.x01AimedDouble)),
 }));
 return summarizeAimedDoubles(rows,out==="simple"?"single":out);
}
export {aggregateX01AimEvidence as aggregateTrainingX01Aims} from '../../lib/x01AimAggregate';
