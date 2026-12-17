import { PERFECT_CHALLENGES, RUSH_MINUTES, BULL_VISITS, challengeProgress, type PerfectChallengeId, type RushMinutes } from './perfectSegmentsChallenge';
import type { PrecisionTurn } from './perfectSegmentsTraining';
export const MAX_PERFECT_ONLINE_VISITS=5000;
export const perfectOnlineTarget=(id:PerfectChallengeId,minutes:RushMinutes)=>`perfect-v1-${id}${id==='rush'?`-${minutes}`:''}`;
export const isPerfectOnlineTarget=(s:string)=>/^perfect-v1-(singles|doubles|triples|bull|ultimate|rush-(5|10|15|30))$/.test(s);
export const perfectOnlineMin=(s:string)=>/^perfect-v1-(singles|doubles|triples|ultimate)$/.test(s);
export const perfectOnlineObjective=(id:PerfectChallengeId,minutes:RushMinutes)=>({target:perfectOnlineTarget(id,minutes),rule:'arcade',visits:id==='bull'?BULL_VISITS:id==='rush'?minutes:1});
export function perfectOnlineSubmission(body:any){
 const bad=(message:string):never=>{throw Object.assign(new Error(message),{status:400,code:'perfect_invalid_evidence'});};
 const id=body?.challenge as PerfectChallengeId,minutes=body?.minutes as RushMinutes;
 if(!PERFECT_CHALLENGES.includes(id)||!RUSH_MINUTES.includes(minutes))return bad('Défi ou durée invalide.');
 const elapsed=body.elapsedMs, rows=body.visits;
 if(!Number.isSafeInteger(elapsed)||elapsed<0||!Array.isArray(rows)||!rows.length||rows.length>MAX_PERFECT_ONLINE_VISITS)return bad('Journal invalide ou trop long.');
 if(id==='rush'&&elapsed!==minutes*60000)return bad('Durée RUSH incomplète.');
 let previous=-1;
 const turns:PrecisionTurn[]=rows.map((r:any,i:number)=>{
  if(!Number.isSafeInteger(r?.offset)||r.offset<0||r.offset<previous||r.offset>elapsed||(id==='rush'&&r.offset>=elapsed)||!Array.isArray(r.darts)||r.darts.length!==3)return bad('Volée ou chronologie invalide.');previous=r.offset;
  const darts=r.darts.map((d:any)=>{if(!Number.isInteger(d?.v)||!Number.isInteger(d?.mult)||d.v<0||(d.v>20&&d.v!==25)||d.mult<1||d.mult>3||(d.v===25&&d.mult===3)||(d.v===0&&d.mult!==1))return bad('Impact invalide.');return {v:d.v,mult:d.mult};});
  return {id:String(i),playerId:'p',visitIndex:i,darts,target:null,timestamp:r.offset};
 });
 const result=challengeProgress(id,turns,elapsed,minutes);
 if(!result.complete||(perfectOnlineMin(perfectOnlineTarget(id,minutes))&&challengeProgress(id,turns.slice(0,-1),0,minutes).complete))return bad('Défi inachevé ou volées après la fin.');
 return {...perfectOnlineObjective(id,minutes),score:result.score,darts:turns.length*3,bestStreak:result.bestStreak,accuracy:100*result.eligible/turns.length,stats:{perfectEvidenceVersion:1,challenge:id,minutes,elapsedMs:elapsed,visits:turns.map(t=>({offset:t.timestamp,darts:t.darts}))}};
}
