import {aggregateX01Aims} from '../../lib/x01AimAggregate';
import type {X01AllDoubleStats} from '../../lib/x01FloatingStats';
import type {TrainingDetailedSession} from './trainingStatsHub';
import type {TrainingX01Session} from '../../lib/TrainingStore';
import {trainingX01Dart,replayTrainingX01,trainingX01CheckoutEvidence,trainingX01AimedEvidence,aggregateTrainingX01Aims} from './trainingX01Evidence';
import {aggregateX01CheckoutEvidence,aggregateX01ScoringEvidence,x01ScoringEvidence, type X01CheckoutEvidence} from '../../lib/x01StatEvidence';

const num=(v:unknown):number|null=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
export type X01OverviewRow={id:string;date:number;variant:string;darts:number;avg3:number|null;visit:number|null;checkout:number|null;lastDart:number|null;busts:number|null;hits:number|null;known:number;counts:Record<string,number>;sectors:number[];source:TrainingDetailedSession|null;points?:number|null;first9?:number|null;visitScores?:number[];aimed?:X01AllDoubleStats|null;checkoutEvidence?:X01CheckoutEvidence};
export function x01Variant(start:unknown,out:unknown){return typeof start==='number'&&[301,501,701,901].includes(start)&&['simple','double','master'].includes(String(out))?`${start} · ${String(out).toUpperCase()} OUT`:'Configuration inconnue';}
export function x01OverviewRows(profileId:string|null,detail:readonly TrainingDetailedSession[],legacy:readonly TrainingX01Session[]):X01OverviewRow[]{
 if(!profileId)return [];
 const result=new Map<string,X01OverviewRow>();
 const old=new Map(legacy.filter(r=>r.profileId===profileId&&r.id).map(r=>[r.id,r]));
 function impacts(raw:any[],darts:number){const normalized=raw.map(d=>trainingX01Dart(d)).filter((d):d is NonNullable<typeof d>=>!!d);const valid=normalized.length<=darts?normalized:[];const counts:Record<string,number>={S:0,D:0,T:0,BULL:0,DBULL:0,MISS:0};const sectors=Array(20).fill(0) as number[];for(const d of valid){counts[d.bed]++;if(d.segment&&d.segment>=1&&d.segment<=20)sectors[d.segment-1]++;}return {known:valid.length,hits:valid.length?valid.length-counts.MISS:null,counts,sectors};}
 for(const row of detail){if(row.participantId!==profileId||row.participantType!=='player'||row.modeId!=='training_x01'||!row.id||result.has(row.id))continue;
 const darts=num(row.darts);if(darts===null||!darts)continue;
 const visits=Array.isArray(row.visitHistory)&&row.visitHistory.length?row.visitHistory:old.get(row.id)?.visitHistory??[];const final=visits[visits.length-1];const raw=visits.flatMap(v=>Array.isArray(v.darts)?v.darts:[]);const fallback=old.get(row.id);const start=row.config?.startScore??row.metrics?.startScore;const out=row.config?.outMode??row.metrics?.outMode;
 const replay=replayTrainingX01(start,out,darts,visits,row.success);
 const finalDarts=Array.isArray(final?.darts)?final.darts.map((d:any)=>trainingX01Dart(d)):[];
 const remaining=num(final?.meta?.remainingBefore);const last=finalDarts.at(-1);const validOut=!!last&&last.score>0&&(out==='simple'||out==='double'&&(last.bed==='D'||last.bed==='DBULL')||out==='master'&&(last.bed==='D'||last.bed==='T'||last.bed==='DBULL'));
 const end=final?.result==='checkout'&&!final.bust&&final?.meta?.remainingAfter===0&&remaining!==null&&remaining>0&&finalDarts.length>=1&&finalDarts.length<=3&&finalDarts.every(Boolean)&&finalDarts.reduce((sum:number,d:any)=>sum+(d?.score??0),0)===remaining&&validOut?remaining:null;
 const checkout=row.success?(replay?.finishValue??end??(row.metrics?.checkoutScoreSemantics==='visit_remaining'?num(row.metrics?.bestCheckout):null)):null;
 const scored=raw.length===darts?raw:(fallback?.dartsDetail?.length===darts?fallback.dartsDetail:raw);
 const storedAvg=num(row.metrics?.avg3)??num(row.metrics?.score)??num(fallback?.avg3D);
 const storedScoring=x01ScoringEvidence(darts,row.points,storedAvg);
 const points=replay?.points??(storedScoring.estimated?null:storedScoring.points);
 const avg3=replay?replay.points*3/darts:storedScoring.avg3;
 const checkoutEvidence=trainingX01CheckoutEvidence(replay,row.metrics?.checkoutAttemptSemantics??fallback?.checkoutAttemptSemantics,row.metrics?.checkoutAttempts??fallback?.coAttempts,row.metrics?.checkoutSuccess??fallback?.coSuccess,row.success===true);
 result.set(row.id,{id:row.id,date:row.endedAt,variant:x01Variant(start,out),darts,avg3,points,checkoutEvidence,aimed:trainingX01AimedEvidence(start,out,darts,visits,row.success),first9:replay?.first9??null,visitScores:replay?.visitScores,visit:replay?.bestVisit??num(row.metrics?.bestVisit)??num(fallback?.bestVisit),checkout,lastDart:final?.result==='checkout'?num(last?.score):null,busts:replay?.busts??(visits.length&&raw.length===darts?visits.filter(v=>v.bust===true).length:num(fallback?.bust)),...impacts(scored,darts),source:row});
 }
 for(const r of old.values()){if(result.has(r.id))continue;
 if(r.visitHistory?.length&&r.startScore&&r.outMode){
  const replay=replayTrainingX01(r.startScore,r.outMode,r.darts,r.visitHistory,true);
  if(replay){
   const reconstructed=x01OverviewRows(profileId,[{id:r.id,modeId:'training_x01',participantId:profileId,participantType:'player',startedAt:r.date,endedAt:r.date,durationMs:0,darts:r.darts,hits:r.darts-r.miss,misses:r.miss,accuracyPct:NaN,points:replay.points,success:true,config:{startScore:r.startScore,outMode:r.outMode},metrics:{},visitHistory:r.visitHistory}],[]);
   if(reconstructed[0]){result.set(r.id,{...reconstructed[0],source:null});continue;}
  }
 }
const darts=num(r.darts);if(darts===null||!darts)continue;const extra=r as TrainingX01Session & {startScore?:number;outMode?:string;checkoutScoreSemantics?:string;checkout?:number};result.set(r.id,{id:r.id,date:r.date,variant:x01Variant(extra.startScore,extra.outMode),darts,avg3:num(r.avg3D),checkoutEvidence:trainingX01CheckoutEvidence(null,r.checkoutAttemptSemantics,r.coAttempts,r.coSuccess,extra.checkoutScoreSemantics==='visit_remaining'&&(num(r.bestCheckout??extra.checkout)??0)>0),visit:num(r.bestVisit),checkout:extra.checkoutScoreSemantics==='visit_remaining'?num(r.bestCheckout??extra.checkout):null,lastDart:extra.checkoutScoreSemantics==='visit_remaining'?null:num(r.bestCheckout??extra.checkout),busts:num(r.bust),...impacts(r.dartsDetail||[],darts),source:null});}
 return [...result.values()].sort((a,b)=>b.date-a.date);
}
export function summarizeX01(rows:readonly X01OverviewRow[]){let darts=0,known=0,hits=0,visit:number|null=null,checkout:number|null=null,busts=0,bustSessions=0;const counts:Record<string,number>={S:0,D:0,T:0,BULL:0,DBULL:0,MISS:0};const sectors=Array(20).fill(0) as number[];for(const r of rows){darts+=r.darts;known+=r.known;hits+=r.hits??0;if(r.visit!==null)visit=Math.max(visit??0,r.visit);if(r.checkout!==null)checkout=Math.max(checkout??0,r.checkout);if(r.busts!==null){busts+=r.busts;bustSessions++;}for(const key of Object.keys(counts))counts[key]+=r.counts[key]||0;r.sectors.forEach((v,i)=>sectors[i]+=v);}
 const scoring=aggregateX01ScoringEvidence(rows.map(r=>x01ScoringEvidence(r.darts,r.points,r.avg3)));
 const checkoutEvidence=aggregateX01CheckoutEvidence(rows.map(r=>r.checkoutEvidence??{attempts:null,successes:null}));
 return {sessions:rows.length,darts,known,hits,aimed:aggregateTrainingX01Aims(rows),qualifiedAims:aggregateX01Aims(rows.map(r=>({aimed:r.aimed??undefined}))),avg3:scoring.value,checkoutEvidence,visit,checkout,busts:bustSessions?busts:null,bustSessions,hitRate:known?100*hits/known:null,counts,sectors};}
export function x01ComparableTrend(rows:readonly X01OverviewRow[]){if(!rows.length||rows[0].variant==='Configuration inconnue'||rows.some(r=>r.variant!==rows[0].variant))return null;const measured=rows.filter(r=>r.avg3!==null).slice().sort((a,b)=>b.date-a.date);const n=Math.min(5,Math.floor(measured.length/2));if(n<2)return null;const a=summarizeX01(measured.slice(0,n)).avg3,b=summarizeX01(measured.slice(n,2*n)).avg3;return a!==null&&b!==null?{delta:a-b,samples:n}:null;}
