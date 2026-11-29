import type { X01ConfigV3, X01MatchStateV3 } from '../types/x01v3';
import { supportsX01ProEntry, isEstimatedX01Visit, buildFloatingStats, summarizeFloatingVisits, summarizeOpeningNine, summarizeDoubleAttempts, summarizeProPerformance, summarizeHoldBreak, isX01Finishable, type StatsDart } from './x01FloatingStats';
import { exactWinningLegRecords } from './x01ProMatchReport';

export type ProFilter = {startScore:number; variant:'solo'|'duo'|'multi'|'team'; outMode:'single'|'double'|'master'; scope:'local'|'online'; includeEstimated:boolean};
export type ProSample = {id:string; date:number; estimated:boolean; sectorHits?:number[][]; dartSetId:string|null; opponent:{id:string;name:string}|null; won:boolean|null; points:number; darts:number; first9Points:number; first9Legs:number; scoringPoints:number; scoringDarts:number; finishPoints:number; finishDarts:number; finishes:number; opportunities:number; bestVisit:number; bestCheckout:number; max180:number; bestLeg:number|null; milestones:number[]|null; doubleAttempts:number; doubleSuccesses:number; doubleComplete:boolean; doubleTargets:{target:number;attempts:number;successes:number;unknown:number}[]; pressure:{opportunities:number;finishes:number;freeOpportunities:number;freeFinishes:number}|null; hold:{holds:number;started:number;breaks:number;receiving:number}|null};
export const proDefault:ProFilter={startScore:501,variant:'duo',outMode:'double',scope:'local',includeEstimated:false};
const str=(v:unknown)=>String(v??'').trim();
const dateValue=(v:any)=>typeof v==='number'?v:typeof v==='string'?Date.parse(v):NaN;
const validDate=(r:any)=>[r?.finishedAt,r?.createdAt,r?.summary?.finishedAt].map(dateValue).find(n=>Number.isFinite(n)&&n>0)??0;
const online=(r:any)=>[r,r?.summary,r?.payload,r?.payload?.config].some(o=>o?.online===true||o?.isOnline===true||!!o?.lobbyCode||!!o?.onlineMode||o?.source==='online'||o?.mode==='x01_online');
const matching=(p:any,id:string)=>!!p && (str(p.profileId)===id || (!p.isTemporary&&!p.temporaryPlayerId&&!str(p.profileId)&&str(p.id)===id));
const configOf=(r:any)=>r?.payload?.config;
const variantOf=(c:any)=>c?.gameMode==='teams'?'team':c?.gameMode==='solo'||c?.players?.length===1?'solo':c?.players?.length===2?'duo':'multi';
/** Header prefilter only. No display-name identity matching or inferred profile assignment. */
export function isProCandidate(r:any,profileId:string,f:ProFilter){
  if(!profileId||r?.deleted||r?.status!=='finished'||r?.kind!=='x01')return false;
  if((online(r)?'online':'local')!==f.scope)return false;
  const start=r.x01StartScore??r.startScore??r.summary?.x01StartScore;
  const out=r.x01OutMode??r.outMode??r.summary?.outMode;
  const variant=r.x01Variant??r.summary?.x01Variant;
  if(start!=null&&Number(start)!==f.startScore)return false;
  if(out!=null&&out!==f.outMode&&!(out==='simple'&&f.outMode==='single'))return false;
  if(['solo','duo','multi','team'].includes(variant)&&variant!==f.variant)return false;
  const rows=Array.isArray(r.players)?r.players:[];
  return !rows.length||rows.some((p:any)=>matching(p,profileId));
}
export function proCandidateDate(r:any){return validDate(r);}

/** The V3 writer persists explicit segment/multiplier on every replay dart.
 * Reject malformed or legacy ambiguous hits instead of silently fabricating misses. */
function parseExact(d:any):StatsDart|null {
  const segment=d?.segment??d?.v, multiplier=d?.multiplier??d?.mult??d?.m;
  if(segment==null||multiplier==null||segment===''||multiplier==='')return null;
  const s=Number(segment),m=Number(multiplier);
  if(!Number.isInteger(s)||!Number.isInteger(m)||m<0||m>3)return null;
  if(s===0&&(m===0||m===1))return {segment:0,multiplier:0};
  if(s>=1&&s<=20&&m>=1&&m<=3||s===25&&(m===1||m===2))return {segment:s,multiplier:m as StatsDart['multiplier']};
  return null;
}
const pct=(n:number,d:number)=>d?100*n/d:null;
export function projectProSample(r:any,profileId:string,f:ProFilter):{sample:ProSample|null;reason:'incompatible'|'incomplete'|'estimated'|'ok'} {
  const reject=(reason:'incompatible'|'incomplete'|'estimated')=>({sample:null,reason});
  if(!isProCandidate(r,profileId,f))return reject('incompatible');
  const p=r.payload,c=configOf(r) as X01ConfigV3|undefined, state=p?.state as X01MatchStateV3|undefined;
  if(!c||!state||!Array.isArray(c.players)||!supportsX01ProEntry(c.inMode)||c.startScore!==f.startScore||(c.outMode!==f.outMode&&!(String(c.outMode)==='simple'&&f.outMode==='single'))||variantOf(c)!==f.variant||state.status!=='match_end')return reject('incompatible');
  const header=Array.isArray(r.players)?r.players:[];
  const linked=header.filter((h:any)=>matching(h,profileId));
  const own=c.players.filter(cp=>linked.some((h:any)=>str(h.id)===cp.id)||matching(cp,profileId));
  if(own.length!==1||((c as any).quickParty||r.profileStatsDeferred)&&!linked.some((h:any)=>str(h.profileId)===profileId))return reject('incompatible');
  const player=own[0];
  const raw=Array.isArray(p.replayDarts)&&p.replayDarts.length?p.replayDarts:p.darts;
  if(!Array.isArray(raw)||!raw.length||raw.some(d=>!parseExact(d)))return reject('incomplete');
  if(!state.scores||!Number.isInteger(state.currentSet)||!Number.isInteger(state.currentLeg)||c.players.some(cp=>!Number.isFinite(state.scores[cp.id])))return reject('incomplete');
  const model=buildFloatingStats(c,state,raw,d=>parseExact(d)!);
  const legs=model.legs;
  if(model.incomplete||!legs.length||legs.some((l,i)=>!l.visits.length||!l.visits.some(v=>v.finish)||(i===0?l.set!==1||l.leg!==1:l.set===legs[i-1].set?l.leg!==legs[i-1].leg+1:l.set!==legs[i-1].set+1||l.leg!==1)))return reject('incomplete');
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
  const winnerKnown=model.sides.some(s=>s.id===`${c.gameMode==='teams'?'team':'player'}:${winner}`);
  const date=validDate(r); if(!date)return reject('incomplete');
  const headerPlayer=header.find((hp:any)=>str(hp.id)===player.id);
  const dartSetId=str(p.meta?.dartSetIdsByPlayer?.[player.id]??headerPlayer?.dartSetId??player.dartSetId)||null;
  // Never calculate a true percentage from partly qualified, synthetic or padded darts.
  const doubleComplete=(c.outMode==='double'||c.outMode==='master')&&!visits.some(uncertain)&&!doubles.unknown&&!doubles.scoreOnly;
  return {reason:'ok',sample:{id:str(r.matchId||r.id),date,estimated,sectorHits:estimated?undefined:stats.segments,dartSetId,opponent,won:winnerKnown?winner===side.id.slice(side.id.indexOf(':')+1):null,points:stats.points,darts:stats.darts,first9Points:(first9.avg??0)*3*first9.count,first9Legs:first9.count,scoringPoints:pro.scoring.points,scoringDarts:pro.scoring.darts,finishPoints:pro.finishing.points,finishDarts:pro.finishing.darts,finishes:stats.finishes,opportunities:stats.opportunities,bestVisit:stats.best,bestCheckout:stats.bestFinish,max180:stats.buckets[4],bestLeg:records?.best??null,milestones:records?.exact??null,doubleAttempts:doubles.attempts,doubleSuccesses:doubles.successes,doubleComplete,doubleTargets:doubles.targets.map(t=>({target:t.target,attempts:t.attempts,successes:t.successes,unknown:t.unknown})),pressure,hold:h}};
}
export function aggregateProSamples(rows:ProSample[]){
  const sum=(fn:(r:ProSample)=>number)=>rows.reduce((n,r)=>n+fn(r),0);
  const avg=(p:number,d:number)=>d?3*p/d:null;
  const exactLegs=rows.flatMap(r=>r.bestLeg==null?[]:[r.bestLeg]);
  const qualified=rows.filter(r=>r.doubleComplete&&r.doubleAttempts>0);
  const qAttempts=qualified.reduce((n,r)=>n+r.doubleAttempts,0),qSuccess=qualified.reduce((n,r)=>n+r.doubleSuccesses,0);
  const knownResults=rows.filter(r=>r.won!==null);
  const pressure=rows.filter(r=>r.pressure!==null);
  const targets=[...Array.from({length:20},(_,i)=>i+1),25].map(target=>{let attempts=0,successes=0;for(const r of qualified){const t=r.doubleTargets.find(d=>d.target===target);attempts+=t?.attempts??0;successes+=t?.successes??0;}return {target,attempts,successes,rate:pct(successes,attempts)};});
  return {count:rows.length,estimated:rows.filter(r=>r.estimated).length,avg3:avg(sum(r=>r.points),sum(r=>r.darts)),first9:avg(sum(r=>r.first9Points),9*sum(r=>r.first9Legs)),scoring:avg(sum(r=>r.scoringPoints),sum(r=>r.scoringDarts)),finishing:avg(sum(r=>r.finishPoints),sum(r=>r.finishDarts)),checkout:pct(sum(r=>r.finishes),sum(r=>r.opportunities)),opportunities:sum(r=>r.opportunities),finishes:sum(r=>r.finishes),bestVisit:rows.length?Math.max(...rows.map(r=>r.bestVisit)):null,bestCheckout:rows.some(r=>r.finishes)?Math.max(...rows.map(r=>r.bestCheckout)):null,bestLeg:exactLegs.length?Math.min(...exactLegs):null,milestones:rows.some(r=>r.milestones)?[0,1,2,3].map(i=>sum(r=>r.milestones?.[i]??0)):null,max180:sum(r=>r.max180),winRate:pct(knownResults.filter(r=>r.won).length,knownResults.length),knownResults:knownResults.length,qualifiedMatches:qualified.length,doubleRate:pct(qSuccess,qAttempts),doubleAttempts:qAttempts,doubleSuccesses:qSuccess,targets,pressureRate:pct(sum(r=>r.pressure?.finishes??0),sum(r=>r.pressure?.opportunities??0)),pressureN:sum(r=>r.pressure?.opportunities??0),freeRate:pct(sum(r=>r.pressure?.freeFinishes??0),sum(r=>r.pressure?.freeOpportunities??0)),freeN:sum(r=>r.pressure?.freeOpportunities??0),pressureMatches:pressure.length,holds:pct(sum(r=>r.hold?.holds??0),sum(r=>r.hold?.started??0)),breaks:pct(sum(r=>r.hold?.breaks??0),sum(r=>r.hold?.receiving??0))};
}
export function groupProSamples(rows:ProSample[],by:'dartSet'|'opponent'){
  const groups=new Map<string,{id:string;name:string;rows:ProSample[]}>();
  for(const r of rows){const id=by==='dartSet'?r.dartSetId:r.opponent?.id;if(!id)continue;const g=groups.get(id)??{id,name:by==='dartSet'?id:r.opponent!.name,rows:[]};g.rows.push(r);groups.set(id,g);}
  return [...groups.values()].map(g=>({id:g.id,name:g.name,...aggregateProSamples(g.rows)})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
}
