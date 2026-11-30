/** FISH THE FISH — 170 Double Out, journal déterministe, aucune notion de ligue. */
import type { ArcadeHit } from './challengeArcadeEngine.ts';
export const FISH_ID='fish-the-fish';
export type FishConfig={fishDarts?:number;fishMinutes?:number;fishAttempts?:number;fishElapsed?:Record<string,number>;fishStopped?:Record<string,boolean>};
export const fishDarts=(c:FishConfig)=>[9,12,15,18,21].includes(Number(c.fishDarts))?Number(c.fishDarts):21;
export const fishMinutes=(c:FishConfig)=>[0,5,10,15,20].includes(Number(c.fishMinutes))?Number(c.fishMinutes):10;
export const fishAttempts=(c:FishConfig)=>Math.max(0,Math.min(100,Math.floor(Number(c.fishAttempts)||0)));
export const fishPoints=(darts:number|null)=>darts==null||darts<3||darts>21?10:darts<=10?200-10*darts:150-5*darts;
export const fishConfigKey=(c:FishConfig)=>`arcade-${FISH_ID}-d${fishDarts(c)}-m${fishMinutes(c)}-a${fishAttempts(c)}`;
export function parseFishConfigKey(key:string):FishConfig|null{
 const m=/^arcade-fish-the-fish-d(9|12|15|18|21)-m(0|5|10|15|20)-a(0|[1-9]\d?|100)$/.exec(key);
 return m?{fishDarts:Number(m[1]),fishMinutes:Number(m[2]),fishAttempts:Number(m[3])}:null;
}
export type FishAttempt={darts:number;finished:boolean;remaining:number;points:number};
export type FishResult={remaining:number;dartsInAttempt:number;visitSlot:number;attempts:FishAttempt[];finishes:number;bestDarts:number|null;meanFinishDarts:number|null;score:number;complete:boolean;dartCount:number;hitResults:boolean[];scoreHistory:number[];visitScores:number[];lastEvent:'start'|'hit'|'bust'|'finish'|'limit';doubleFinishes:number;bullFinishes:number};
const value=(h:ArcadeHit)=>h.zone==='MISS'?0:h.zone==='DBULL'?50:h.zone==='BULL'?25:(h.segment||0)*(h.zone==='D'?2:h.zone==='T'?3:1);
export function evaluateFish(hits:readonly ArcadeHit[],c:FishConfig,pid?:string):FishResult{
 const cap=fishDarts(c),max=fishAttempts(c),attempts:FishAttempt[]=[],hitResults:boolean[]=[],scoreHistory:number[]=[],visitScores:number[]=[];
 let remaining=170,darts=0,slot=0,visitStart=170,best:number|null=null,visitPoints=0,finishDarts=0,finishes=0,doubleFinishes=0,bullFinishes=0,lastEvent:FishResult['lastEvent']='start';
 for(const h of hits){
  if(max&&attempts.length>=max)break;
  darts++;slot++;const v=value(h),next=remaining-v,isDouble=h.zone==='D'||h.zone==='DBULL';
  const bust=next<0||next===1||(next===0&&!isDouble),finish=next===0&&isDouble;
  lastEvent=bust?'bust':finish?'finish':'hit';
  hitResults.push(v>0&&!bust);
  if(bust){remaining=visitStart;visitPoints=0;}else{remaining=next;visitPoints+=v;}
  if(finish){finishes++;finishDarts+=darts;best=best==null?darts:Math.min(best,darts);if(h.zone==='DBULL')bullFinishes++;else doubleFinishes++;}
  const limit=darts>=cap;
  if(finish||limit){attempts.push({darts,finished:finish,remaining,points:finish?fishPoints(darts):10});if(!finish)lastEvent='limit';}
  if(bust||finish||limit||slot===3){visitScores.push(visitPoints);slot=0;visitPoints=0;visitStart=remaining;}
  if(finish||limit){remaining=170;visitStart=170;darts=0;}
  scoreHistory.push(fishPoints(best));
 }
 const timed=!!pid&&fishMinutes(c)>0&&(c.fishElapsed?.[pid]||0)>=fishMinutes(c)*60;
 const complete=Boolean((max&&attempts.length>=max)||timed||(pid&&c.fishStopped?.[pid]));
 if(complete&&darts>0)attempts.push({darts,finished:false,remaining,points:10});
 return {remaining,dartsInAttempt:darts,visitSlot:slot,attempts,finishes,bestDarts:best,meanFinishDarts:finishes?finishDarts/finishes:null,score:fishPoints(best),complete,dartCount:hitResults.length,hitResults,scoreHistory,visitScores,lastEvent,doubleFinishes,bullFinishes};
}
