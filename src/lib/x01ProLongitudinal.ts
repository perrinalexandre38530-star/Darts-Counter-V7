import { aggregateX01Aims } from "./x01AimAggregate";
import { uniqueX01Rows } from "./x01StatsDedup";
import { supportsX01ProEntry, isEstimatedX01Visit, summarizeFloatingVisits, summarizeOpeningNine, summarizeDoubleAttempts, summarizeAimedDoubles, type X01AllDoubleStats, summarizeProPerformance, summarizeHoldBreak, isX01Finishable } from './x01FloatingStats';
import { exactWinningLegRecords } from './x01ProMatchReport';
import { recoverX01Archive } from './x01ProArchiveRecovery';
import { isX01OnlineRecord } from './x01OnlinePro';

export type ProFilter = {startScore:number; variant:'solo'|'duo'|'multi'|'team'; outMode:'single'|'double'|'master'; scope:'local'|'online'; includeEstimated:boolean};
export type ProSample = {aimed?:X01AllDoubleStats;id:string; date:number; estimated:boolean; sectorHits?:number[][]; dartSetId:string|null; opponent:{id:string;name:string}|null; won:boolean|null; points:number; darts:number; first9Points:number; first9Legs:number; scoringPoints:number; scoringDarts:number; finishPoints:number; finishDarts:number; finishes:number; opportunities:number; bestVisit:number; bestCheckout:number; max180:number; bestLeg:number|null; milestones:number[]|null; doubleAttempts:number; doubleSuccesses:number; doubleComplete:boolean; doubleTargets:{target:number;attempts:number;successes:number;unknown:number}[]; pressure:{opportunities:number;finishes:number;freeOpportunities:number;freeFinishes:number}|null; hold:{holds:number;started:number;breaks:number;receiving:number}|null};
export const proDefault:ProFilter={startScore:501,variant:'duo',outMode:'double',scope:'local',includeEstimated:false};
const str=(v:unknown)=>String(v??'').trim();
const dateValue=(v:any)=>typeof v==='number'?v:typeof v==='string'?Date.parse(v):NaN;
const validDate=(r:any)=>[r?.finishedAt,r?.createdAt,r?.summary?.finishedAt].map(dateValue).find(n=>Number.isFinite(n)&&n>0)??0;
const matching=(p:any,id:string)=>!!p && (str(p.profileId)===id || (!p.isTemporary&&!p.temporaryPlayerId&&!str(p.profileId)&&str(p.id)===id));
const variantOf=(c:any)=>c?.gameMode==='teams'?'team':c?.gameMode==='solo'||c?.players?.length===1?'solo':c?.players?.length===2?'duo':'multi';
/** Header prefilter only. No display-name identity matching or inferred profile assignment. */
export function isProCandidate(r:any,profileId:string,f:ProFilter){
  if(!profileId||r?.deleted||r?.status!=='finished'||r?.kind!=='x01')return false;
  if((isX01OnlineRecord(r)?'online':'local')!==f.scope)return false;
  const start=r.x01StartScore??r.startScore??r.summary?.x01StartScore;
  const out=r.x01OutMode??r.outMode??r.summary?.outMode;
  const variant=r.x01Variant??r.summary?.x01Variant;
  if(start!=null&&Number(start)!==f.startScore)return false;
  if(out!=null&&out!==f.outMode&&!(out==='simple'&&f.outMode==='single'))return false;
  const rows=Array.isArray(r.players)?r.players:[];
  // Old Online duel headers were tagged multi; the hydrated config remains authoritative.
  const legacyDuel=f.scope==='online'&&variant==='multi'&&f.variant==='duo'&&(rows.length===2||!rows.length);
  if(['solo','duo','multi','team'].includes(variant)&&variant!==f.variant&&!legacyDuel)return false;
  return !rows.length||rows.some((p:any)=>matching(p,profileId));
}
export function proCandidateDate(r:any){return validDate(r);}

const pct=(n:number,d:number)=>d?100*n/d:null;
export function projectProSample(r:any,profileId:string,f:ProFilter):{sample:ProSample|null;reason:'incompatible'|'incomplete'|'estimated'|'ok'} {
  const reject=(reason:'incompatible'|'incomplete'|'estimated')=>({sample:null,reason});
  if(!isProCandidate(r,profileId,f))return reject('incompatible');
  const p=r.payload||{};
  const recovered=recoverX01Archive(r);
  if(recovered.reason!=='ok')return reject(recovered.reason);
  const {config:c,state,raw,model}=recovered.data;
  // Preserve the existing straight-in cohort. Restricted entry needs its own filter.
  if(!supportsX01ProEntry(c.inMode)||c.startScore!==f.startScore||(c.outMode!==f.outMode&&!(String(c.outMode)==='simple'&&f.outMode==='single'))||variantOf(c)!==f.variant)return reject('incompatible');
  const header=Array.isArray(r.players)?r.players:[];
  const linked=header.filter((h:any)=>matching(h,profileId));
  const own=c.players.filter(cp=>linked.some((h:any)=>str(h.id)===cp.id)||matching(cp,profileId));
  if(own.length!==1||((c as any).quickParty||r.profileStatsDeferred)&&!linked.some((h:any)=>str(h.profileId)===profileId))return reject('incompatible');
  const player=own[0];
  const legs=model.legs;
  const side=model.sides.find(s=>s.members.includes(player.id));
  if(!side)return reject('incomplete');
  const all=legs.flatMap(l=>l.visits), visits=all.filter(v=>v.playerId===player.id);
  if(!visits.length)return reject('incomplete');
  const padded=(d:any)=>!!(d?.autoFilled||d?.missingAsMiss||d?.source==='missing_dart_miss');
  const uncertain=(v:typeof visits[number])=>isEstimatedX01Visit(v)||(v.rawIndices||[]).some(i=>padded(raw[i]));
  const estimated=all.some(uncertain);
  if(estimated&&!f.includeEstimated)return reject('estimated');
  const stats=summarizeFloatingVisits(visits,c.outMode), first9=summarizeOpeningNine(legs,v=>v.playerId===player.id), pro=summarizeProPerformance(visits,c.outMode), doubles=summarizeDoubleAttempts(visits,c.outMode);
  const records=c.gameMode==='teams'?null:exactWinningLegRecords(legs,side.id,false,uncertain);
  const h=c.gameMode==='teams'?null:summarizeHoldBreak(legs,side.id,model.sides.length,false);
  const opponentSide=model.sides.length===2&&f.variant==='duo'?model.sides.find(s=>s.id!==side.id):null;
  const opponentPlayer=opponentSide?c.players.find(cp=>cp.id===opponentSide.members[0]):null;
  const opponentHeader=header.find((hp:any)=>str(hp.id)===opponentPlayer?.id);
  const opponentId=opponentPlayer&&!opponentHeader?.isTemporary&&!opponentHeader?.temporaryPlayerId&&!opponentPlayer.isTemporary?str(opponentHeader?.profileId||opponentPlayer.profileId||opponentPlayer.id):'';
  const opponent=opponentPlayer&&opponentId?{id:opponentId,name:opponentHeader?.name||opponentPlayer.name}:null;
  const pressure=opponentSide?{opportunities:0,finishes:0,freeOpportunities:0,freeFinishes:0}:null;
  if(pressure&&opponentSide)for(const leg of legs){
    let opponentRemaining=c.startScore as number;
    for(const v of leg.visits){
      if(v.sideId===opponentSide.id)opponentRemaining=v.after;
      else if(opponentRemaining>0&&v.playerId===player.id&&(v.finish||isX01Finishable(v.before,c.outMode))){
        if(isX01Finishable(opponentRemaining,c.outMode)){pressure.opportunities++;pressure.finishes+=Number(v.finish);}
        else {pressure.freeOpportunities++;pressure.freeFinishes+=Number(v.finish);}
      }
    }
  }
  const winner=str(c.gameMode==='teams'?(r.teamWinnerId??p.teamWinnerId??p.summary?.teamWinnerId):(r.winnerId??p.summary?.winnerId??(state as any).winnerId));
  // A finished archive may carry a stale winner header after restore. The final
  // leg's first checkout must agree with the declared match winner.
  const finalWinner=legs[legs.length-1]?.visits.find(v=>v.finish)?.sideId;
  const winnerKnown=!!winner&&finalWinner===`${c.gameMode==='teams'?'team':'player'}:${winner}`;
  const date=validDate(r); if(!date)return reject('incomplete');
  const headerPlayer=header.find((hp:any)=>str(hp.id)===player.id);
  const dartSetId=str(p.meta?.dartSetIdsByPlayer?.[player.id]??headerPlayer?.dartSetId??player.dartSetId)||null;
  // Never calculate a true percentage from partly qualified, synthetic or padded darts.
  const doubleComplete=(c.outMode==='double'||c.outMode==='master')&&!visits.some(uncertain)&&!doubles.unknown&&!doubles.scoreOnly;
  return {reason:'ok',sample:{id:str(r.matchId||r.id),date,estimated,sectorHits:estimated?undefined:stats.segments,dartSetId,opponent,won:winnerKnown?winner===side.id.slice(side.id.indexOf(':')+1):null,points:stats.points,darts:stats.darts,first9Points:(first9.avg??0)*3*first9.count,first9Legs:first9.count,scoringPoints:pro.scoring.points,scoringDarts:pro.scoring.darts,finishPoints:pro.finishing.points,finishDarts:pro.finishing.darts,finishes:stats.finishes,opportunities:stats.opportunities,bestVisit:stats.best,bestCheckout:stats.bestFinish,max180:stats.buckets[4],bestLeg:records?.best??null,milestones:records?.exact??null,aimed:summarizeAimedDoubles(visits,c.outMode),doubleAttempts:doubles.attempts,doubleSuccesses:doubles.successes,doubleComplete,doubleTargets:doubles.targets.map(t=>({target:t.target,attempts:t.attempts,successes:t.successes,unknown:t.unknown})),pressure,hold:h}};
}
export function aggregateProSamples(rows:ProSample[]){
  rows=uniqueX01Rows(rows,r=>[r.id],r=>Number(!r.estimated)*4+Number(r.doubleComplete)*2+Number(!!r.aimed));
  const sum=(fn:(r:ProSample)=>number)=>rows.reduce((n,r)=>n+fn(r),0);
  const avg=(p:number,d:number)=>d?3*p/d:null;
  const exactLegs=rows.flatMap(r=>r.bestLeg==null?[]:[r.bestLeg]);
  const qualified=rows.filter(r=>r.doubleComplete&&r.doubleAttempts>0);
  const qAttempts=qualified.reduce((n,r)=>n+r.doubleAttempts,0),qSuccess=qualified.reduce((n,r)=>n+r.doubleSuccesses,0);
  const knownResults=rows.filter(r=>r.won!==null);
  const pressure=rows.filter(r=>r.pressure!==null);
  const targets=[...Array.from({length:20},(_,i)=>i+1),25].map(target=>{let attempts=0,successes=0;for(const r of qualified){const t=r.doubleTargets.find(d=>d.target===target);attempts+=t?.attempts??0;successes+=t?.successes??0;}return {target,attempts,successes,rate:pct(successes,attempts)};});
  const aims=aggregateX01Aims(rows);
  return {aims,aimedAttempts:aims.all.attempts,aimedSuccesses:aims.all.successes,aimedRate:aims.all.rate,aimedMatches:aims.qualified,setupAttempts:aims.setup.attempts,setupSuccesses:aims.setup.successes,setupRate:aims.setup.rate,count:rows.length,estimated:rows.filter(r=>r.estimated).length,avg3:avg(sum(r=>r.points),sum(r=>r.darts)),first9:avg(sum(r=>r.first9Points),9*sum(r=>r.first9Legs)),scoring:avg(sum(r=>r.scoringPoints),sum(r=>r.scoringDarts)),finishing:avg(sum(r=>r.finishPoints),sum(r=>r.finishDarts)),checkout:pct(sum(r=>r.finishes),sum(r=>r.opportunities)),opportunities:sum(r=>r.opportunities),finishes:sum(r=>r.finishes),bestVisit:rows.length?Math.max(...rows.map(r=>r.bestVisit)):null,bestCheckout:rows.some(r=>r.finishes)?Math.max(...rows.map(r=>r.bestCheckout)):null,bestLeg:exactLegs.length?Math.min(...exactLegs):null,milestones:rows.some(r=>r.milestones)?[0,1,2,3].map(i=>sum(r=>r.milestones?.[i]??0)):null,max180:sum(r=>r.max180),winRate:pct(knownResults.filter(r=>r.won).length,knownResults.length),knownResults:knownResults.length,qualifiedMatches:qualified.length,doubleRate:pct(qSuccess,qAttempts),doubleAttempts:qAttempts,doubleSuccesses:qSuccess,targets,pressureRate:pct(sum(r=>r.pressure?.finishes??0),sum(r=>r.pressure?.opportunities??0)),pressureN:sum(r=>r.pressure?.opportunities??0),freeRate:pct(sum(r=>r.pressure?.freeFinishes??0),sum(r=>r.pressure?.freeOpportunities??0)),freeN:sum(r=>r.pressure?.freeOpportunities??0),pressureMatches:pressure.length,holds:pct(sum(r=>r.hold?.holds??0),sum(r=>r.hold?.started??0)),breaks:pct(sum(r=>r.hold?.breaks??0),sum(r=>r.hold?.receiving??0))};
}
export function groupProSamples(rows:ProSample[],by:'dartSet'|'opponent'){
  rows=uniqueX01Rows(rows,r=>[r.id],r=>Number(!r.estimated)*4+Number(r.doubleComplete)*2+Number(!!r.aimed));
  const groups=new Map<string,{id:string;name:string;rows:ProSample[]}>();
  for(const r of rows){const id=by==='dartSet'?r.dartSetId:r.opponent?.id;if(!id)continue;const g=groups.get(id)??{id,name:by==='dartSet'?id:r.opponent!.name,rows:[]};g.rows.push(r);groups.set(id,g);}
  return [...groups.values()].map(g=>({id:g.id,name:g.name,...aggregateProSamples(g.rows)})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
}
