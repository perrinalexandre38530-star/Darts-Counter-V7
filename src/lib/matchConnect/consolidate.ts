import { matchSourceRefs, type MatchConnectSource } from './normalize';
import { refKey, type SourceRef } from './claims';
export type ArchiveMatch = {provider:SourceRef['provider'];external_match_id:string;legs_won:number;legs_lost:number;complete_points:number|null;complete_darts:number|null};
export type ArchiveLink = {duplicate_provider:SourceRef['provider'];duplicate_match_id:string;canonical_provider:SourceRef['provider'];canonical_match_id:string};
const key=(r:ArchiveMatch)=>refKey({provider:r.provider,externalMatchId:r.external_match_id});
/** Conservative read-only union. Never infer identity from score or name. */
export function consolidateProfileMatches(headers:readonly any[],archive:readonly ArchiveMatch[],links:readonly ArchiveLink[],profileId:string){
 if(!profileId)throw Error('Profil MSS requis.');
 const native=new Map<string,any>(), refs=new Set<string>();
 let knownWins=0, knownOutcomes=0;
 for(const row of headers){
  if(row?.deleted||!['finished','done','ended','complete','completed','match_end'].includes(String(row?.status||'').toLowerCase()))continue;
  if(String(row?.kind||row?.mode||row?.game||'').toLowerCase()!=='x01')continue;
  if(!Array.isArray(row.players)||!row.players.some((p:any)=>String(p?.profileId||p?.playerId||p?.id||'')===profileId))continue;
  const id=String(row.id||row.matchId||'');if(!id||native.has(id))continue;
  native.set(id,row);
  for(const r of matchSourceRefs(row?.meta?.matchConnect as MatchConnectSource|undefined))refs.add(refKey(r));
  const winner=String(row.winnerId||row.summary?.winnerId||'');
  if(winner&&row.players.some((p:any)=>String(p?.profileId||p?.playerId||p?.id||'')===winner)){knownOutcomes++;if(winner===profileId)knownWins++;}
 }
 const aliases=new Map(links.map(l=>[refKey({provider:l.duplicate_provider,externalMatchId:l.duplicate_match_id}),refKey({provider:l.canonical_provider,externalMatchId:l.canonical_match_id})]));
 const seen=new Set<string>();let external=0,overlap=0,duplicates=0,externalWins=0,points=0,darts=0,averageMatches=0;
 // A known match reference on any confirmed alias excludes the entire archive group.
 const excluded=new Set([...refs].map(r=>aliases.get(r)||r));
 for(const row of archive){const k=key(row);if(seen.has(k))continue;seen.add(k);if(aliases.has(k)){duplicates++;continue;}if(excluded.has(k)){overlap++;continue;}
  external++;if(row.legs_won>row.legs_lost)externalWins++;
  if(typeof row.complete_points==='number'&&Number.isSafeInteger(row.complete_points)&&row.complete_points>=0&&typeof row.complete_darts==='number'&&Number.isSafeInteger(row.complete_darts)&&row.complete_darts>0){points+=row.complete_points;darts+=row.complete_darts;averageMatches++;}
 }
 return {native:native.size,external,overlap,duplicates,total:native.size+external,wins:knownWins+externalWins,knownOutcomes:knownOutcomes+external,externalAverage:darts?Math.round(300*points/darts)/100:null,averageMatches};
}
