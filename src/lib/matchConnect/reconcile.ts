import { parseMatchConnectJSON, externalMatchAlreadyUsed, sameExternalSource, readExternalAccounts, type ExpectedPlayer, type MatchConnectSource, type MatchProvider } from './normalize';
import { buildManualMatchSummary } from '../tournaments/manualMatchEntry';
export type ArchiveCandidateRow={provider:MatchProvider;external_match_id:string;external_user_id:string;imported_at:string;payload:unknown};
export type ReconcileTarget={aId:string;bId:string;a:ExpectedPlayer;b:ExpectedPlayer;bestOf:number;matchId:string;matches:readonly unknown[]};
/** The archive is private and server-populated. Names alone are suggestions, never automatic assignment. */
export function archiveCandidate(row:ArchiveCandidateRow,target:ReconcileTarget){
 try{
  const payload=row.payload as any;
  if(!payload||payload.provider!==row.provider||payload.externalMatchId!==row.external_match_id||!Array.isArray(payload.players)||!payload.players.some((p:any)=>p?.externalUserId===row.external_user_id))return null;
  if(!target.aId||!target.bId||target.aId===target.bId||[target.aId,target.bId].some(id=>id==='__TBD__'||id==='__BYE__'))return null;
  const raw=JSON.stringify(payload),draft=parseMatchConnectJSON(raw,{a:target.a,b:target.b});
  if(!Number.isInteger(target.bestOf)||target.bestOf<1||target.bestOf%2!==1||Math.max(Number(draft.scoreA),Number(draft.scoreB))!==Math.ceil(target.bestOf/2))return null;
  if(externalMatchAlreadyUsed(target.matches,target.matchId,draft.source))return null;
  buildManualMatchSummary({aId:target.aId,bId:target.bId,scoreA:Number(draft.scoreA),scoreB:Number(draft.scoreB),legs:draft.legs,overallVisitsA:draft.visitsA,overallVisitsB:draft.visitsB,fastestA:draft.fastestA,fastestB:draft.fastestB});
  const ids=[target.a,target.b].map(p=>readExternalAccounts(p.accounts).find(a=>a.provider===row.provider)?.externalUserId);
  const byIds=!!ids[0]&&!!ids[1]&&ids[0]!==ids[1]&&ids.every(id=>payload.players.some((p:any)=>p.externalUserId===id));
  return {raw,draft,byIds};
 }catch{return null;}
}
/** Check canonical headers, not compressed throws. Same source may only belong to one fixture in this local account. */
export function resolveExternalHistoryId(headers:readonly any[],source:MatchConnectSource,tournamentId:string,matchId:string,existingId?:string|null):string {
 const matching=headers.filter(h=>sameExternalSource(h?.meta?.matchConnect,source));
 if(matching.some(h=>String(h.meta.tournamentId||'')!==tournamentId||String(h.meta.tournamentMatchId||'')!==matchId))throw Error('Ce match externe figure déjà dans l’historique d’une autre rencontre MSS.');
 const otherFixtureRecord=headers.some(h=>String(h?.meta?.tournamentId||'')===tournamentId&&String(h?.meta?.tournamentMatchId||'')===matchId&&!matching.includes(h));
 if(otherFixtureRecord)throw Error('Cette rencontre possède déjà un autre historique MSS. Résous le conflit avant de rattacher un résultat externe.');
 const ids=[...new Set(matching.map(h=>String(h.id||h.matchId||'')).filter(Boolean))];
 if(ids.length>1||(existingId&&ids.length&&ids[0]!==existingId))throw Error('Plusieurs historiques correspondent à ce match. Corrige le conflit avant de valider.');
 return existingId||ids[0]||`match-connect-${tournamentId}-${matchId}-${source.provider}-${encodeURIComponent(source.externalMatchId)}`;
}
