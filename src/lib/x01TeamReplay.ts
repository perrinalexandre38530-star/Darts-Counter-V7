// Canonical shared-score projection for V3 Teams. No persisted data is mutated.
import type { X01ConfigV3, X01MatchStateV3 } from '../types/x01v3';
import { buildFloatingStats, isSyntheticX01Dart, supportsX01ProEntry, type StatsDart } from './x01FloatingStats';

export function projectX01SharedVisits(config:X01ConfigV3,state:X01MatchStateV3,raw:any[],parse:(d:any)=>StatsDart) {
  const model=buildFloatingStats(config,state,raw,parse);
  const visits=model.legs.flatMap((leg,i)=>leg.visits.map(v=>({
    idx:v.id, legNo:i+1,legIndex:i+1,matchLegNo:i+1,setNo:leg.set,setIndex:leg.set,legInSet:leg.leg,
    playerId:v.playerId,pid:v.playerId,scoreBefore:v.before,before:v.before,scoreAfter:v.after,after:v.after,
    score:v.score,bust:v.bust,isBust:v.bust,finish:v.finish,isFinish:v.finish,
    scoreInputMode:v.scoreOnly?'visit_score':undefined,visitScoreInput:v.enteredScore,
    darts:v.darts.map((d,j)=>({...raw[v.rawIndices?.[j]??-1],v:d.segment,segment:d.segment,value:d.segment,mult:d.multiplier,multiplier:d.multiplier,
      label:!d.segment||!d.multiplier?'MISS':d.segment===25?(d.multiplier===2?'BULL50':'BULL25'):`${['','S','D','T'][d.multiplier]}${d.segment}`,
      creditedPoints:v.creditedPoints?.[j]}))
  })));
  return {model,visits};
}

const firstArray=(...a:any[])=>a.find(x=>Array.isArray(x)&&x.length)||[];
const parse=(d:any):StatsDart|null=>{
  const s=d?.segment??d?.v, m=d?.multiplier??d?.mult??d?.m;
  if(s==null||m==null||typeof s==='boolean'||typeof m==='boolean'||s===''||m==='')return null;
  const segment=Number(s),multiplier=Number(m);
  if(!Number.isInteger(segment)||!Number.isInteger(multiplier))return null;
  if(segment===0&&(multiplier===0||multiplier===1))return {segment:0,multiplier:0};
  if((segment>=1&&segment<=20&&multiplier>=1&&multiplier<=3)||(segment===25&&(multiplier===1||multiplier===2)))return {segment,multiplier:multiplier as StatsDart['multiplier']};
  return null;
};

/** Repair only a finished, fully verifiable tagged Teams archive. The legacy
 * per-player score/finish flags are not evidence: replay actual impacts against
 * a shared score and require agreement with the engine's final snapshot. */
export function recoverSharedTeamVisits(record:any,existing?:any[]) {
  try { return recoverVerifiedTeamVisits(record,existing); } catch { return null; }
}
function recoverVerifiedTeamVisits(record:any,existing?:any[]){
  const p=record?.payload||{}, c=p.config||record?.resume?.config||record?.config;
  if(record?.kind!=='x01'||record?.status!=='finished'||!c||c.gameMode!=='teams'||!supportsX01ProEntry(c.inMode,c.entryRulesVersion)||!Array.isArray(c.players)||!Array.isArray(c.teams)||c.teams.length<2)return null;
  const ids=c.players.map((x:any)=>String(x.id));
  const members=c.teams.flatMap((t:any)=>t.players||t.playerIds||[]).map(String);
  if(ids.length!==members.length||new Set(members).size!==ids.length||ids.some((id:string)=>!members.includes(id)))return null;
  const diag=p.x01Diagnostics||record.x01Diagnostics;
  const cursor=diag?.cursor;
  const base=p.state||record?.resume?.state||record?.state;
  const state=cursor?.status==='match_end'&&cursor.matchId===(p.matchId||record.matchId||base?.matchId)?{...base,...cursor}:base;
  if(state?.status!=='match_end'||!state.scores||!Number.isInteger(state.currentSet)||!Number.isInteger(state.currentLeg)||ids.some((id:string)=>!Number.isInteger(state.scores[id])))return null;
  const candidates=[existing,record.visitHistory,record.summary?.visitHistory,p.visitHistory,p.summary?.visitHistory,p.__legStats?.visits].filter(v=>Array.isArray(v)&&v.length);
  const old=candidates.find(v=>diag?.dartCount!=null&&v.reduce((n:number,row:any)=>n+(row.darts?.length||0),0)===diag.dartCount)||firstArray(...candidates);
  const rawSources=[p.replayDarts,p.darts,record?.resume?.darts,record.darts];
  let raw=rawSources.find(r=>Array.isArray(r)&&r.length>0&&(!diag?.dartCount||r.length===diag.dartCount));
  // Compact history may retain only a small sample of raw darts. The complete
  // explicit visit archive is usable if its count and terminal snapshot agree.
  if(!raw||(old.length&&old.reduce((n:number,v:any)=>n+(v.darts?.length||0),0)>raw.length)){
    if(!old.length||old.some((v:any)=>!ids.includes(String(v.playerId??v.pid))||!Number.isInteger(v.setNo??v.setIndex)||!Number.isInteger(v.legInSet)||!Array.isArray(v.darts)||v.darts.length<1||v.darts.length>3||v.darts.some((d:any)=>!parse(d)||(!d.source&&v.scoreInputMode!=='visit_score'))))return null;
    raw=old.flatMap((v:any,i:number)=>v.darts.map((d:any)=>({...d,playerId:String(v.playerId??v.pid),setNo:v.setNo??v.setIndex,legInSet:v.legInSet,ts:i+1,source:v.scoreInputMode==='visit_score'?'visit_score':d.source,scoreInputMode:v.scoreInputMode??d.scoreInputMode,visitScoreInput:v.visitScoreInput??d.visitScoreInput})));
  }
  if(!raw?.length||raw.some((d:any)=>!parse(d))||(diag?.dartCount!=null&&raw.length!==diag.dartCount))return null;
  const {model,visits}=projectX01SharedVisits(c,state,raw,d=>parse(d)!);
  if(model.incomplete||!visits.length||model.legs.some(l=>!l.visits.some(v=>v.finish)))return null;
  const consumed=new Set(model.legs.flatMap(l=>l.visits.flatMap(v=>v.rawIndices||[])));
  if(raw.some((d:any,i:number)=>!consumed.has(i)&&!isSyntheticX01Dart(d)))return null;
  return {visits,model,config:c as X01ConfigV3,state:state as X01MatchStateV3,raw};
}
