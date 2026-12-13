import { SEGMENTS, exactSegment, perfectSegment, extractPerfectVisits } from './perfectSegments';
import type { PrecisionTurn } from './perfectSegmentsTraining';

export const PERFECT_CHALLENGE_MODE = 'challenge_perfect_segments';
export const PERFECT_CHALLENGES = ['singles','doubles','triples','bull','ultimate','rush'] as const;
export type PerfectChallengeId = typeof PERFECT_CHALLENGES[number];
export const RUSH_MINUTES = [5,10,15,30] as const;
export type RushMinutes = typeof RUSH_MINUTES[number];
export const BULL_VISITS = 30;
export function challengeTargets(id:PerfectChallengeId):string[]{
  const family = id==='singles'?'S':id==='doubles'?'D':id==='triples'?'T':id==='bull'?'B':'';
  return SEGMENTS.filter(s=>s.startsWith(family));
}
export function challengeTitle(id:PerfectChallengeId){return {singles:'PERFECT 20 — S',doubles:'PERFECT 20 — D',triples:'PERFECT 20 — T',bull:'PERFECT BULL',ultimate:'PERFECT 62 — ULTIMATE',rush:'PERFECT RUSH'}[id];}
export function challengeProgress(id:PerfectChallengeId,turns:PrecisionTurn[],elapsedMs:number,minutes:RushMinutes=5){
  const targets=challengeTargets(id), closed=new Set<string>();let perfect=0,eligible=0,streak=0,bestStreak=0;
  for(const turn of turns){const s=perfectSegment(turn.darts);if(s)perfect++;if(s&&targets.includes(s)){closed.add(s);eligible++;streak++;bestStreak=Math.max(streak,bestStreak);}else streak=0;}
  const complete=id==='bull'?turns.length===BULL_VISITS:id==='rush'?elapsedMs>=minutes*60000:closed.size===targets.length;
  return {closed,perfect,eligible,bestStreak,complete,score:id==='bull'?eligible:closed.size,visits:turns.length,goal:targets.length};
}
export type ChallengeScore = {score:number;visits:number;complete:boolean};
// Only completed, comparable sessions are ranked. Equal performance remains tied.
export function compareChallengeScores(id:PerfectChallengeId,a:ChallengeScore,b:ChallengeScore){
  return Number(b.complete)-Number(a.complete)||b.score-a.score||((id==='rush'||id==='bull')?0:a.visits-b.visits);
}
export function buildPerfectChallengeRecord(input:{id:string;profile:{id:string;name:string};dartSetId:string;challenge:PerfectChallengeId;minutes:RushMinutes;startedAt:number;endedAt:number;turns:PrecisionTurn[]}){
  const {id,profile,dartSetId,challenge,minutes,startedAt,endedAt,turns}=input;
  const elapsedMs=Math.max(0,endedAt-startedAt),result=challengeProgress(challenge,turns,elapsedMs,minutes);
  const players=[{...profile,...(dartSetId?{dartSetId}:{})}];
  const summary={title:challengeTitle(challenge),kind:PERFECT_CHALLENGE_MODE,mode:PERFECT_CHALLENGE_MODE,sport:'darts',isTraining:false,finished:true,perfectChallenge:challenge,minutes,elapsedMs,rankEligible:result.complete,score:result.score,visits:turns.length,darts:turns.length*3,perfectVisits:result.perfect,targetSuccesses:result.eligible,closedSegments:[...result.closed],bestStreak:result.bestStreak};
  return {id,kind:PERFECT_CHALLENGE_MODE,status:'finished',createdAt:startedAt,updatedAt:endedAt,players,summary,payload:{kind:PERFECT_CHALLENGE_MODE,mode:PERFECT_CHALLENGE_MODE,sport:'darts',players,config:{perfectChallenge:challenge,minutes,startedAt,endedAt,isTraining:false},visitHistory:turns.map(t=>({...t,darts:t.darts.map(d=>({...d}))})),summary}};
}
export type RankedPerfectChallenge={id:string;key:string;playerId:string;name:string;score:number;visits:number;complete:boolean};
/** Recompute from exact visits, not the persisted score. Reject partial/foreign/malformed records. */
export function readPerfectChallengeScore(rec:any,challenge:PerfectChallengeId,minutes:RushMinutes,profiles:any[]):RankedPerfectChallenge|null{
  if(rec?.status!=='finished'||rec.kind!==PERFECT_CHALLENGE_MODE)return null;
  const p=rec.payload,c=p?.config,rows=p?.visitHistory;
  if(c?.perfectChallenge!==challenge||!Array.isArray(rows)||!rows.length||p?.players?.length!==1)return null;
  if(challenge==='rush'&&c.minutes!==minutes)return null;
  const start=Number(c.startedAt),end=Number(c.endedAt),pid=String(p.players[0]?.id??'');
  if(!pid||!Number.isFinite(start)||!Number.isFinite(end)||start<=0||end<start)return null;
  if(challenge==='rush'&&end!==start+minutes*60000)return null;
  if(rows.some((r:any,i:number)=>r?.playerId!==pid||r.visitIndex!==i||!Array.isArray(r.darts)||r.darts.length!==3||r.darts.some((d:any)=>!exactSegment(d))||!Number.isFinite(r.timestamp)||r.timestamp<start||r.timestamp>end||(challenge==='rush'&&r.timestamp>=end)||(i>0&&r.timestamp<rows[i-1].timestamp)))return null;
  const evidence=extractPerfectVisits(rec,profiles);
  if(evidence.length!==rows.length||evidence.some((v,i)=>v.playerId!==pid||v.key!==evidence[0]!.key||v.segment!==perfectSegment(rows[i].darts)))return null;
  const result=challengeProgress(challenge,rows,end-start,minutes);
  if(!result.complete)return null;
  if(challenge!=='rush'&&challenge!=='bull'&&challengeProgress(challenge,rows.slice(0,-1),0,minutes).complete)return null;
  return {id:String(rec.matchId??rec.sessionId??rec.id),key:evidence[0]!.key,playerId:pid,name:String(p.players[0].name??pid),score:result.score,visits:rows.length,complete:true};
}
export function bestPerfectChallengeScores(id:PerfectChallengeId,rows:RankedPerfectChallenge[]){
  const best=new Map<string,RankedPerfectChallenge>(),seen=new Set<string>();
  for(const r of rows){if(seen.has(r.id)||!r.complete)continue;seen.add(r.id);const old=best.get(r.key);if(!old||compareChallengeScores(id,r,old)<0)best.set(r.key,r);}
  return [...best.values()].sort((a,b)=>compareChallengeScores(id,a,b)||a.name.localeCompare(b.name));
}
