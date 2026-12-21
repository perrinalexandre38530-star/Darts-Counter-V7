/** Read-only projection of canonical History V4 and the dedicated Training archive. */
import { extractPerfectVisits, type PerfectVisit } from './perfectSegments';
import { isDartsRecord } from './dartsTelemetry';
export const PERFECT_HISTORY_EVENTS=['dc-history-updated','dc:account-history-local-change','mss-training-account-synced','dc-training-history-updated','dc-training-group-history-updated'];
type Source={prepare?:()=>Promise<{rows:any[];get:(id:string)=>Promise<any>}>;list:()=>Promise<any[]>;getCanonicalV4:(id:string)=>Promise<any>;listTraining?:()=>Promise<any[]>;resolveProfileId?:(id:string)=>string};
export type PerfectHistoryProgress={done:number;total:number;missing:number;unread:number};
const text=(v:any)=>String(v??'').trim();
const time=(v:any)=>{const n=typeof v==='string'&&!/^\d+$/.test(v)?Date.parse(v):Number(v);return Number.isFinite(n)?n:0;};
const matchKey=(r:any)=>text(r.matchId)||text(r.sessionId)||text(r.resumeId)||text(r.payload?.matchId)||text(r.payload?.sessionId)||text(r.id);
const version=(r:any)=>time(r.updatedAt)||time(r.finishedAt)||time(r.createdAt);
const usable=(r:any)=>r&&!r.deleted&&!r.conflictOf&&r.status==='finished'&&isDartsRecord(r);
const linkedTrainingId=(r:any)=>text(r.metrics?.matchId)||text(r.config?.matchId)||text(r.historyId)||text(r.id);

class PerfectReadTimeout extends Error {}
function boundedRead<T>(promise:Promise<T>,ms:number):Promise<T>{
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new PerfectReadTimeout("Perfect Segments read timed out")),ms);
    promise.then(value=>{clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);reject(error);});
  });
}

/** Session rows have an explicit participant, even when the visits predate playerId storage. */
export function trainingPerfectRecord(r:any) {
  const id=text(r.id),playerId=text(r.participantId),mode=text(r.modeId);
  if(!id||!playerId||!mode||r.participantType==='bot'||!time(r.endedAt))return null;
  let rows=Array.isArray(r.visitHistory)&&r.visitHistory.length?r.visitHistory:Array.isArray(r.telemetry?.visits)?r.telemetry.visits:[];
  // Classic Challenge records save one hit per dart and fixed three-dart turns.
  // Arcade variants may switch after fewer darts, so never re-chunk their flat logs.
  if(mode==='training_challenges'&&rows.length===Number(r.darts)&&rows.every((d:any)=>typeof d?.hit==='string'&&!d.darts)){
    if(rows.some((d:any)=>d.pid&&text(d.pid)!==playerId)&&new Set(rows.map((d:any)=>text(d.pid))).size>1)return null;
    const grouped=[];for(let i=0;i<rows.length;i+=3)grouped.push({darts:rows.slice(i,i+3)});rows=grouped;
  }
  const visits=rows.flatMap((v:any)=>{
    if(!v||typeof v!=='object')return [];
    const owner=text(v.playerId??v.participantId??v.pid);
    if(owner&&owner!==playerId)return [];
    return [{...v,playerId,dartSetId:v.dartSetId??r.dartSet?.id}];
  });
  const players=[{id:playerId,name:r.participantName,dartSetId:r.dartSet?.id}];
  return {id,matchId:linkedTrainingId(r),kind:mode,sport:'darts',status:'finished',createdAt:r.startedAt,updatedAt:r.endedAt,players,payload:{mode,sport:'darts',players,visitHistory:visits}};
}

export async function readPerfectHistory(source:Source,profiles:any[],current:()=>boolean,progress:(p:PerfectHistoryProgress,visits:PerfectVisit[])=>void=()=>{},pause:()=>Promise<void>=()=>new Promise(resolve=>setTimeout(resolve,0))) {
  const prepared=source.prepare?await boundedRead(source.prepare(),20000):null;
  const headers=prepared?prepared.rows:await boundedRead(source.list(),20000);
  const get=prepared?prepared.get:source.getCanonicalV4;
  if(!current())return null;
  // Do not filter unknown historical modes from light headers before reading the payload.
  const rows=headers.filter(r=>r&&!r.deleted&&!r.conflictOf&&r.status==='finished'&&(!r.sport||isDartsRecord(r)));
  const chosen=new Map<string,{version:number;visits:PerfectVisit[];id:string}>();
  const aliases=new Map<string,string>();
  let unread=0;const attempted=new Set<string>();
  let training:any[]=[];
  try{training=source.listTraining?await boundedRead(source.listTraining(),10000):[];}catch{unread++;}
  if(!current())return null;
  const total=rows.length+training.length;
  const report=(done:number)=>progress({done,total,missing:unread+[...chosen.values()].filter(r=>!r.visits.length).length,unread},[...chosen.values()].flatMap(r=>r.visits));
  report(0);
  let consecutiveTimeouts=0;
  for(const [i,row] of rows.entries()){
    if(!current())return null;
    const id=text(row.id);
    if(!attempted.has(id)){
      attempted.add(id);
      try{
        const full=id?await boundedRead(get(id),8000):null;if(!current())return null;
        consecutiveTimeouts=0;
        if(!full)unread++;
        else if(usable(full)){
          const key=matchKey(full);if(!key){unread++;continue;}
          for(const alias of [id,full.id,full.matchId,full.sessionId,full.resumeId,full.payload?.matchId,full.payload?.sessionId])if(text(alias))aliases.set(text(alias),key);
          const visits=extractPerfectVisits(full,profiles,source.resolveProfileId);
          if(full.perfectPayloadUnread)unread++;
          const candidate={version:version(full),visits,id:text(full.id)};
          const previous=chosen.get(key);
          if(!previous||candidate.version>previous.version||candidate.version===previous.version&&(visits.length>previous.visits.length||visits.length===previous.visits.length&&candidate.id<previous.id))chosen.set(key,candidate);
        }
      }catch(error){unread++;consecutiveTimeouts=error instanceof PerfectReadTimeout?consecutiveTimeouts+1:0;}
    }
    if(!current())return null;
    if(consecutiveTimeouts>=2){unread+=rows.length-i-1;report(rows.length);break;}
    if(i===0||(i+1)%5===0||i+1===rows.length){if(!current())return null;report(i+1);}
    await pause();
  }
  // History is authoritative when an exercise is mirrored there. Supplement only
  // a participant with no usable exact visits, not a second copy of the same turn.
  const trainingChosen=new Map<string,{version:number;visits:PerfectVisit[]}>();
  for(const [i,row] of training.entries()){
    if(!current())return null;
    const record=trainingPerfectRecord(row);
    if(record){
      const key=aliases.get(record.matchId)||record.matchId;
      const visits=extractPerfectVisits({...record,matchId:key},profiles,source.resolveProfileId);
      for(const playerKey of new Set(visits.map(v=>v.key))){
        const identity=JSON.stringify([key,playerKey]);
        const candidate={version:version(record),visits:visits.filter(v=>v.key===playerKey)};
        const old=trainingChosen.get(identity);
        if(!old||candidate.version>old.version||candidate.version===old.version&&candidate.visits.length>old.visits.length)trainingChosen.set(identity,candidate);
      }
    }
    if((i+1)%20===0||i+1===training.length){report(rows.length+i+1);await pause();}
  }
  for(const [identity,entry] of trainingChosen){
    const [key,playerKey]=JSON.parse(identity);
    const previous=chosen.get(key);
    if(previous?.visits.some(v=>v.key===playerKey))continue;
    if(previous)previous.visits.push(...entry.visits);
    else chosen.set(key,{...entry,id:key});
  }
  if(!current())return null;
  report(total);
  return {visits:[...chosen.values()].flatMap(r=>r.visits),unread,missing:unread+[...chosen.values()].filter(r=>!r.visits.length).length};
}
