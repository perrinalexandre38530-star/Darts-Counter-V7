/** Read-only projection of canonical history. Never persist derived counters. */
import { extractPerfectVisits, type PerfectVisit } from './perfectSegments';
import { isDartsRecord } from './dartsTelemetry';
export const PERFECT_HISTORY_EVENTS=['dc-history-updated','dc:account-history-local-change','mss-training-account-synced'];
type Source={list:()=>Promise<any[]>;getCanonicalV4:(id:string)=>Promise<any>};
type Progress={done:number;total:number;missing:number;unread:number};
const text=(v:any)=>String(v??'').trim();
const time=(v:any)=>{const n=typeof v==='string'&&!/^\d+$/.test(v)?Date.parse(v):Number(v);return Number.isFinite(n)?n:0;};
const matchKey=(r:any)=>text(r.matchId)||text(r.sessionId)||text(r.resumeId)||text(r.payload?.matchId)||text(r.payload?.sessionId)||text(r.id);
const version=(r:any)=>time(r.updatedAt)||time(r.finishedAt)||time(r.createdAt);
export async function readPerfectHistory(source:Source,profiles:any[],current:()=>boolean,progress:(p:Progress)=>void=()=>{},pause:()=>Promise<void>=()=>new Promise(resolve=>setTimeout(resolve,0))) {
  const headers=await source.list(); if(!current())return null;
  const rows=headers.filter(r=>r&&!r.deleted&&!r.conflictOf&&r.status==='finished'&&(!r.sport||isDartsRecord(r)));
  const chosen=new Map<string,{version:number;visits:PerfectVisit[];id:string}>();
  let unread=0;const attempted=new Set<string>();
  const report=(done:number)=>progress({done,total:rows.length,missing:unread+[...chosen.values()].filter(r=>!r.visits.length).length,unread});
  report(0);
  for(const [i,row] of rows.entries()){
    if(!current())return null;
    const id=text(row.id);
    if(!attempted.has(id)){
      attempted.add(id);
      try{
        const full=id?await source.getCanonicalV4(id):null;if(!current())return null;
        if(!full)unread++;
        else if(!full.deleted&&!full.conflictOf&&full.status==='finished'&&isDartsRecord(full)){
          const key=matchKey(full);if(!key){unread++;continue;}
          const visits=extractPerfectVisits(full,profiles);
          const candidate={version:version(full),visits,id:text(full.id)};
          const previous=chosen.get(key);
          // Latest version wins, even if an edit removed visits. At equal revision,
          // prefer more explicit evidence; deterministic tie-break independent of list order.
          if(!previous||candidate.version>previous.version||candidate.version===previous.version&&(visits.length>previous.visits.length||visits.length===previous.visits.length&&candidate.id<previous.id))chosen.set(key,candidate);
        }
      }catch{unread++;}
    }
    if((i+1)%5===0||i+1===rows.length){if(!current())return null;report(i+1);await pause();}
  }
  if(!current())return null;
  return {visits:[...chosen.values()].flatMap(r=>r.visits),unread,missing:unread+[...chosen.values()].filter(r=>!r.visits.length).length};
}
