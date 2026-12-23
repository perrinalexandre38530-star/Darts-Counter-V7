import {historyReportComplete,historySectorComplete,type HistoryMatch} from './historyBridge';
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
