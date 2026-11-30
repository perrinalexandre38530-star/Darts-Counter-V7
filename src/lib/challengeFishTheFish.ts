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
export type FishAim=Pick<ArcadeHit,'zone'|'segment'>;
// Exact double-out search, preferring high scoring setup darts and common doubles.
const preferredDoubles=[20,16,18,12,10,8,4,2,19,17,15,14,13,11,9,7,6,5,3,1];
const doubles:FishAim[]=[...preferredDoubles.map(segment=>({zone:'D' as const,segment})),{zone:'DBULL',segment:null}];
const setup:FishAim[]=[...Array.from({length:20},(_,i)=>({zone:'T' as const,segment:20-i})),{zone:'BULL',segment:null},...Array.from({length:20},(_,i)=>({zone:'G' as const,segment:20-i})),...doubles];
const aimValue=(h:FishAim)=>h.zone==='DBULL'?50:h.zone==='BULL'?25:(h.segment||0)*(h.zone==='D'?2:h.zone==='T'?3:1);
const routeCache=new Map<string,FishAim[]|null>();
function exactFishRoute(score:number,depth:number):FishAim[]|null{
 const key=`${score}:${depth}`;if(routeCache.has(key))return routeCache.get(key)!;
 let result:FishAim[]|null=null;
 if(depth===1){const d=doubles.find(h=>aimValue(h)===score);if(d)result=[d];}
 else if(depth>1&&score>1&&score<=60*(depth-1)+50){for(const h of setup){const next=score-aimValue(h);if(next<2)continue;const tail=exactFishRoute(next,depth-1);if(tail){result=[h,...tail];break;}}}
 routeCache.set(key,result);return result;
}
export function fishCheckoutRoute(score:number,dartsLeft:number):FishAim[]{
 if(!Number.isInteger(score)||score<2||score>170)return [];
 for(let depth=1;depth<=Math.min(3,dartsLeft);depth++){const route=exactFishRoute(score,depth);if(route)return route.map(h=>({...h}));}return [];
}
export function fishNextAim(score:number,dartsLeft:number):FishAim{
 const exact=fishCheckoutRoute(score,dartsLeft);if(exact.length)return exact[0]!;
 // A safe setup never busts or leaves 1. Prefer a reachable double, otherwise score high.
 const safe=setup.filter(h=>score-aimValue(h)>=2);
 const leave=preferredDoubles.map(n=>2*n).concat(50);
 for(const n of leave){const h=safe.find(h=>score-aimValue(h)===n);if(h)return {...h};}
 const high=safe.sort((a,b)=>aimValue(b)-aimValue(a))[0];return high?{...high}:{zone:'MISS',segment:null};
}
export function fishAimLabel(h:FishAim){return h.zone==='DBULL'?'DBULL':h.zone==='BULL'?'BULL25':h.zone==='MISS'?'MISS':`${h.zone==='G'||h.zone==='P'?'S':h.zone}${h.segment}`;}
export const fishHasClock=(c:FishConfig)=>Object.values(c.fishElapsed||{}).some(v=>Number.isFinite(v)&&v>0)||Object.values(c.fishStopped||{}).some(Boolean);
export type FishAttempt={darts:number;finished:boolean;remaining:number;points:number};
export type FishVisit={darts:number;successful:number;points:number;bust:boolean;finished:boolean};
export type FishResult={visits:FishVisit[];busts:number;remaining:number;dartsInAttempt:number;visitSlot:number;attempts:FishAttempt[];finishes:number;bestDarts:number|null;meanFinishDarts:number|null;score:number;complete:boolean;dartCount:number;hitResults:boolean[];scoreHistory:number[];visitScores:number[];lastEvent:'start'|'hit'|'bust'|'finish'|'limit';doubleFinishes:number;bullFinishes:number};
const value=(h:ArcadeHit)=>h.zone==='MISS'?0:h.zone==='DBULL'?50:h.zone==='BULL'?25:(h.segment||0)*(h.zone==='D'?2:h.zone==='T'?3:1);
export function evaluateFish(hits:readonly ArcadeHit[],c:FishConfig,pid?:string):FishResult{
 const cap=fishDarts(c),max=fishAttempts(c),attempts:FishAttempt[]=[],hitResults:boolean[]=[],scoreHistory:number[]=[],visitScores:number[]=[],visits:FishVisit[]=[];
 let remaining=170,darts=0,slot=0,visitStart=170,best:number|null=null,visitPoints=0,finishDarts=0,finishes=0,doubleFinishes=0,bullFinishes=0,visitSuccessful=0,busts=0,lastEvent:FishResult['lastEvent']='start';
 for(const h of hits){
  if(max&&attempts.length>=max)break;
  darts++;slot++;const v=value(h),next=remaining-v,isDouble=h.zone==='D'||h.zone==='DBULL';
  const bust=next<0||next===1||(next===0&&!isDouble),finish=next===0&&isDouble;
  lastEvent=bust?'bust':finish?'finish':'hit';
  hitResults.push(v>0&&!bust);
  if(bust){remaining=visitStart;visitPoints=0;busts++;}else{remaining=next;visitPoints+=v;if(v>0)visitSuccessful++;}
  if(finish){finishes++;finishDarts+=darts;best=best==null?darts:Math.min(best,darts);if(h.zone==='DBULL')bullFinishes++;else doubleFinishes++;}
  const limit=darts>=cap;
  if(finish||limit){attempts.push({darts,finished:finish,remaining,points:finish?fishPoints(darts):10});if(!finish)lastEvent='limit';}
  if(bust||finish||limit||slot===3){visitScores.push(visitPoints);visits.push({darts:slot,successful:visitSuccessful,points:visitPoints,bust,finished:finish});slot=0;visitPoints=0;visitSuccessful=0;visitStart=remaining;}
  if(finish||limit){remaining=170;visitStart=170;darts=0;}
  scoreHistory.push(fishPoints(best));
 }
 const timed=!!pid&&fishMinutes(c)>0&&(c.fishElapsed?.[pid]||0)>=fishMinutes(c)*60;
 const complete=Boolean((max&&attempts.length>=max)||timed||(pid&&c.fishStopped?.[pid]));
 if(complete&&darts>0)attempts.push({darts,finished:false,remaining,points:10});
 if(complete&&slot>0){visitScores.push(visitPoints);visits.push({darts:slot,successful:visitSuccessful,points:visitPoints,bust:false,finished:false});}
 return {visits,busts,remaining,dartsInAttempt:darts,visitSlot:slot,attempts,finishes,bestDarts:best,meanFinishDarts:finishes?finishDarts/finishes:null,score:fishPoints(best),complete,dartCount:hitResults.length,hitResults,scoreHistory,visitScores,lastEvent,doubleFinishes,bullFinishes};
}
