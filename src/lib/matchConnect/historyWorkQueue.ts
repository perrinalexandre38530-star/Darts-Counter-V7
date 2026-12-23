import {historyReportComplete,historySectorComplete,mergeHistoryStats,type HistoryMatch} from './historyBridge';
import {hasBridgeEnrichment} from './historyArchiveTransfer';
export type HistoryQueueFilter='all'|'stats'|'impacts'|'complete';
export function historyQueueCounts(matches:HistoryMatch[]){
 let stats=0,impacts=0,complete=0;
 for(const m of matches){const s=historyReportComplete(m),i=historySectorComplete(m);if(!s)stats++;if(!s||!i)impacts++;if(s&&i)complete++;}
 return {all:matches.length,stats,impacts,complete};
}
/** Impacts means the complete report including impacts, not just missing chart values. */
export function filterHistoryQueue(matches:HistoryMatch[],filter:HistoryQueueFilter){
 return filter==='all'?matches:matches.filter(m=>filter==='stats'?!historyReportComplete(m):filter==='impacts'?!(historyReportComplete(m)&&historySectorComplete(m)):historyReportComplete(m)&&historySectorComplete(m));
}
/** Preserve only actionable items, including enrichment of a previously saved summary. */
export function pendingHistoryReview(matches:HistoryMatch[],archive:HistoryMatch[]){
 const byId=new Map(archive.map(m=>[m.id,m]));
 return matches.filter(m=>hasBridgeEnrichment(m,byId.get(m.id)));
}
/** Never discard a resumable checkpoint just because all currently visible results were saved. */
export function historyReviewDisposition(native:boolean,resumable:boolean,remaining:number):'review'|'resume'|'close'|'archive'{
 return remaining>0?'review':!native?'archive':resumable?'resume':'close';
}

/** A stale review must never close a newer Android session (including a resumed session).
 * Earlier H8 drivers have no token; running still blocks their automatic close. */
export function historyReviewSessionChanged(expected:string|undefined,current:{sessionToken?:string;running?:boolean}|null|undefined){
 return !!current?.running||!!expected&&current?.sessionToken!==expected;
}

/** Account-level native enrichment: preserve already accepted values even if the new copy
 * will be saved in a different partition. Only an actual additional field is actionable. */
export function prepareAccountHistoryReview(incoming:HistoryMatch[],existing:HistoryMatch[]){
 const byId=new Map(existing.map(m=>[m.id,m])),next=new Map<string,HistoryMatch>();
 for(const row of incoming){
  const prior=next.get(row.id)||byId.get(row.id);
  if(!prior){next.set(row.id,row);continue;}
  if(!hasBridgeEnrichment(row,prior))continue;
  const players=prior.players.map((p,i)=>{const q=row.players[i];return q?.name===p.name?{...p,stats:mergeHistoryStats(p.stats,q.stats).stats}:p;});
  next.set(row.id,{...prior,players,detail:players.some(p=>Object.keys(p.stats).length>0),detailDate:prior.detailDate||row.detailDate});
 }
 return [...next.values()];
}

/** Report logical account changes, not physical IndexedDB copies. */
export function accountHistoryReviewOutcome(selected:HistoryMatch[],before:HistoryMatch[],after:HistoryMatch[]){
 const old=new Map(before.map(m=>[m.id,m])),saved=new Map(after.map(m=>[m.id,m]));
 let added=0,updated=0,skipped=0;
 for(const id of new Set(selected.map(m=>m.id))){const prior=old.get(id),current=saved.get(id);if(current&&!prior)added++;else if(current&&prior&&hasBridgeEnrichment(current,prior))updated++;else skipped++;}
 return {added,updated,skipped};
}
