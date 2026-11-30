import type { TrainingDetailedSession } from './trainingStatsHub';
export type ClockMode = 'classic' | 'doubles' | 'triples' | 'sdt';
export type ClockTarget = number | 'BULL';
export type ClockStage = 0|1|2;
export const clockSectors: ClockTarget[] = [...Array.from({length:20},(_,i)=>i+1),'BULL'];
export function clockHit(target:ClockTarget,mode:ClockMode,value:ClockTarget|null,mult:1|2|3,stage:ClockStage):{hit:boolean;nextStage?:ClockStage;advanceTarget?:boolean}{
 if(value!==target || (target==='BULL'&&mult===3))return {hit:false};
 if(mode==='classic')return {hit:true,advanceTarget:true};
 if(mode==='doubles'||mode==='triples'){const hit=mult===(mode==='doubles'?2:3);return {hit,advanceTarget:hit};}
 if(mult!==stage+1)return {hit:false};
 const advanceTarget=stage===(target==='BULL'?1:2);
 return {hit:true,advanceTarget,nextStage:advanceTarget?0:(stage+1) as ClockStage};
}
function parseClockDart(raw:unknown):{value:ClockTarget|null;mult:1|2|3}|null{
 const s=String(raw).toUpperCase();
 if(s==='MISS')return {value:null,mult:1};
 if(s==='BULL'||s==='BULL25')return {value:'BULL',mult:1};
 if(s==='DBULL'||s==='BULL50')return {value:'BULL',mult:2};
 const m=/^([SDT])([1-9]|1[0-9]|20)$/.exec(s);return m?{value:Number(m[2]),mult:({S:1,D:2,T:3} as const)[m[1] as 'S'|'D'|'T']}:null;
}
export function analyzeClockSequence(mode:ClockMode,labels:readonly string[],expected?:{darts:number;hits:number;targets:number}){
 if(!['classic','doubles','triples','sdt'].includes(mode))return null;
 const rows=new Map<string,{label:string;attempts:number;hits:number}>();let index=0,stage:ClockStage=0,hits=0;
 const count=mode==='triples'?20:21;const objectiveHits:boolean[]=[];
 for(const raw of labels){
  const dart=parseClockDart(raw);if(!dart||index>=count)return null;
  const target=clockSectors[index];const label=target==='BULL'?(mode==='classic'?'BULL':mode==='doubles'||stage===1?'BULL50':'BULL25'):`${mode==='classic'?'':mode==='doubles'?'D':mode==='triples'?'T':['S','D','T'][stage]}${target}`;
  const row=rows.get(label)||{label,attempts:0,hits:0};row.attempts++;
  const result=clockHit(target,mode,dart.value,dart.mult,stage);
  objectiveHits.push(result.hit);
  if(result.hit){row.hits++;hits++;if(result.advanceTarget){index++;stage=0;}else if(result.nextStage!==undefined)stage=result.nextStage;}
  rows.set(label,row);
 }
 if(expected&&(expected.darts!==labels.length||expected.hits!==hits||expected.targets!==index))return null;
 return {rows:[...rows.values()],objectiveHits,darts:labels.length,hits,targets:index,completed:index===count};
}
/** Only saved attempts of the same player and same DO variant. No inferred misses. */
export function checkoutRecords(rows:readonly TrainingDetailedSession[],participantId:string|null|undefined,modeId:string){
 if(!participantId)return [];
 const seen=new Set<string>(),groups=new Map<number,{score:number;attempts:number;successes:number;winningDarts:number;bestDarts:number|null}>();
 for(const r of rows){
  if(r.participantId!==participantId||r.modeId!==modeId||r.participantType==='bot'||!r.id||seen.has(r.id))continue;
  const score=r.config?.checkoutScore;
  if(typeof score!=='number'||!Number.isInteger(score)||score<2||score>170||r.config?.finishDoubleOut!==true||typeof r.success!=='boolean'||!Number.isInteger(r.darts)||r.darts<=0)continue;
  seen.add(r.id);const g=groups.get(score)||{score,attempts:0,successes:0,winningDarts:0,bestDarts:null};g.attempts++;
  if(r.success){g.successes++;g.winningDarts+=r.darts;g.bestDarts=g.bestDarts===null?r.darts:Math.min(g.bestDarts,r.darts);}
  groups.set(score,g);
 }
 return [...groups.values()].sort((a,b)=>a.score-b.score).map(g=>({...g,rate:100*g.successes/g.attempts,averageDarts:g.successes?g.winningDarts/g.successes:null}));
}
