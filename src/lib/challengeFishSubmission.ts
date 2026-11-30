import {evaluateFish,fishConfigKey,fishDarts,fishMinutes,fishAttempts,type FishConfig} from './challengeFishTheFish.ts';
import type {ArcadeHit} from './challengeArcadeEngine.ts';
/** Cloudflare replays the declared manual journal. The client timer is not an independent time attestation. */
export function fishSubmission(input:any){
 const bad=(message:string):never=>{throw Object.assign(new Error(message),{status:400,code:'fish_invalid_evidence'});};
 const c=input?.config;if(!c||!['fishDarts','fishMinutes','fishAttempts'].every(k=>Number.isInteger(c[k])))return bad('Configuration requise.');
 if(c.fishDarts!==fishDarts(c)||c.fishMinutes!==fishMinutes(c)||c.fishAttempts!==fishAttempts(c))return bad('Configuration invalide.');
 if(!Array.isArray(input.entries)||input.entries.length<1||input.entries.length>10000)return bad('Journal absent ou trop long.');
 const entries:ArcadeHit[]=input.entries.map((h:any)=>{
  if(!h||!['G','P','D','T','BULL','DBULL','MISS'].includes(h.zone))return bad('Zone invalide.');
  if(['G','P','D','T'].includes(h.zone)?!Number.isInteger(h.segment)||h.segment<1||h.segment>20:h.segment!==null)return bad('Segment invalide.');
  return {pid:'fish',zone:h.zone,segment:h.segment};
 });
 const elapsed=input.elapsed,stopped=input.stopped===true;
 if(!Number.isInteger(elapsed)||elapsed<0||elapsed>fishMinutes(c)*60||stopped&&fishMinutes(c)>0)return bad('Durée ou arrêt invalide.');
 const config:FishConfig={fishDarts:c.fishDarts,fishMinutes:c.fishMinutes,fishAttempts:c.fishAttempts,fishElapsed:{fish:elapsed},fishStopped:{fish:stopped}};
 const result=evaluateFish(entries,config,'fish');if(!result.complete||result.dartCount!==entries.length)return bad('Session incomplète ou impacts après la fin.');
 const accuracy=Math.round(1000*result.hitResults.filter(Boolean).length/entries.length)/10;
 return {target:fishConfigKey(config),rule:'arcade',visits:fishDarts(config)/3,score:result.score,darts:result.dartCount,bestStreak:0,accuracy,
  stats:{fishEvidenceVersion:1,fishStats:result,exerciseConfig:{...config,catalogChallengeId:'fish-the-fish',exerciseType:'arcade',rule:'arcade',visits:fishDarts(config)/3},entries:entries.map(({zone,segment})=>({zone,segment,hit:zone==='G'||zone==='P'?'S':zone==='BULL'?'25':zone==='DBULL'?'50':zone})),elapsedSeconds:elapsed}};
}
