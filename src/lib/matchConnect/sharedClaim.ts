import { getSpectatorPublishKey } from '../tournaments/publicSpectator';
import { sourceRefs, type Claim } from './claims';
import type { MatchConnectSource } from './normalize';
/** Published R2 competitions fail closed if the shared registry is unreachable. */
export async function reservePublishedResult(publicId:string,claim:Omit<Claim,'refs'>,source:MatchConnectSource,expectedRevision=0):Promise<string>{
 if(!/^tour-public-[\da-f-]{36}$/i.test(publicId))return claim.historyId;
 const key=getSpectatorPublishKey(publicId);
 if(!key||window.location.protocol!=='https:')throw Error('Clé organisateur R2 requise sur la version web HTTPS pour valider un résultat externe partagé.');
 const res=await fetch(`/api/public-competitions/${encodeURIComponent(publicId)}/match-connect?matchId=${encodeURIComponent(claim.fixtureId)}`,{method:'POST',headers:{'content-type':'application/json','x-competition-publish-key':key},body:JSON.stringify({action:'claim',expectedRevision,claim:{...claim,refs:sourceRefs(source)}}),cache:'no-store'});
 const d=await res.json().catch(()=>({}));if(!res.ok||!d.ok||typeof d.historyId!=='string'||!d.historyId)throw Error(d.error||'Registre partagé indisponible : aucun résultat externe enregistré.');return d.historyId;
}

/** Correction of a published result; the old score/revision are required for CAS. */
export async function correctPublishedResult(publicId:string,claim:Omit<Claim,'refs'>,source:MatchConnectSource,previousScore:[number,number],expectedRevision:number):Promise<number>{
 const key=getSpectatorPublishKey(publicId);
 if(!key||window.location.protocol!=='https:')throw Error('Clé organisateur R2 requise pour corriger le résultat.');
 const res=await fetch(`/api/public-competitions/${encodeURIComponent(publicId)}/match-connect?matchId=${encodeURIComponent(claim.fixtureId)}`,{method:'POST',headers:{'content-type':'application/json','x-competition-publish-key':key},body:JSON.stringify({action:'correct-claim',claim:{...claim,refs:sourceRefs(source)},previousScore,expectedRevision}),cache:'no-store'});
 const d=await res.json().catch(()=>({}));if(!res.ok||!d.ok||d.historyId!==claim.historyId||!Number.isSafeInteger(d.revision))throw Error(d.error||'Correction partagée indisponible.');return d.revision;
}
