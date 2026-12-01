import { listCanonicalHistoryV4, getCanonicalHistoryV4 } from './historyV4';
import { isOnlineStatsExcluded } from './onlineStatsExclusions';
import { isProCandidate, projectProSample, proCandidateDate, type ProFilter, type ProSample } from './x01ProLongitudinal';

/** Read headers once, hydrate only candidates, newest first, stop at the 100
 * compatible matches. No parallel full-history decoding or durable cache. */
export async function loadProLongitudinal(profileId:string,filter:ProFilter,signal:AbortSignal,onProgress:(n:number,total:number)=>void){
  const headers=await listCanonicalHistoryV4({hydratePayload:false,includeDeleted:false});
  const candidates=headers.filter(r=>isProCandidate(r,profileId,filter)&&!(filter.scope==='online'&&isOnlineStatsExcluded(r))).sort((a,b)=>proCandidateDate(b)-proCandidateDate(a));
  const rows:ProSample[]=[];const seen=new Set<string>();let scanned=0,estimated=0,incomplete=0,incompatible=0,failed=0;
  for(const header of candidates){
    if(signal.aborted||rows.length>=100)break;
    const id=String(header.matchId||header.id||'');if(!id||seen.has(id)){scanned++;if(!signal.aborted)onProgress(scanned,candidates.length);continue;}
    try{
      const row=await getCanonicalHistoryV4(header.id,{hydratePayload:true,includeDeleted:false});
      if(signal.aborted)break;
      if(!row||(filter.scope==='online'&&isOnlineStatsExcluded(row))){incompatible++;}
      else {const result=projectProSample(row,profileId,filter);if(result.sample){if(!seen.has(result.sample.id))rows.push(result.sample);seen.add(id);seen.add(result.sample.id);}else if(result.reason==='estimated')estimated++;else if(result.reason==='incomplete')incomplete++;else incompatible++;}
    }catch{failed++;}
    scanned++;if(!signal.aborted)onProgress(scanned,candidates.length);
    if(scanned%6===0)await new Promise<void>(resolve=>setTimeout(resolve,0));
  }
  rows.sort((a,b)=>b.date-a.date||a.id.localeCompare(b.id));
  return {rows,scanned,total:candidates.length,estimated,incomplete,incompatible,failed};
}
