import {validateGuestPhotos,type GuestPhoto} from './guestPhotos';
import { MATCH_PROVIDERS, parseMatchConnectJSON, type MatchProvider } from './normalize';
export type GuestInvite = {id:string;expiresAt:number;revoked:boolean;names:[string,string];playerIds:[string,string];bestOf:number;hashes:{a:string;b:string}};
export type GuestReport = {side:'a'|'b';receivedAt:number;raw:string;scoreA:number|null;scoreB:number|null;referenceKind:'provider-id'|'guest-reference';photos?:GuestPhoto[]};
const obj=(x:unknown):Record<string,any>=>{if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Rapport invalide.');return x as Record<string,any>;};
function compactPlayer(p:unknown,leg=false){const x=obj(p);return leg?{visits:x.visits,darts:x.darts}:{name:x.name,score:x.score,externalUserId:x.externalUserId,visits:x.visits,fastestLeg:x.fastestLeg};}
/** Whitelist the MSS envelope. Never retain arbitrary fields or credentials from uploaded JSON. */
export function makeGuestReport(input:unknown,invite:GuestInvite,side:'a'|'b',now=Date.now()):GuestReport {
 const body=obj(input);const photos=validateGuestPhotos(body.photos);let data:any,referenceKind:GuestReport['referenceKind']='provider-id';
 if(body.report!=null){const x=obj(body.report);if(!Array.isArray(x.players)||x.players.length!==2)throw Error('Deux joueurs attendus.');
  if(x.legs!=null&&!Array.isArray(x.legs))throw Error('Liste de legs invalide.');
  data={schema:x.schema,sport:x.sport,mode:x.mode,status:x.status,scoreUnit:x.scoreUnit,provider:x.provider,externalMatchId:x.externalMatchId,players:x.players.map((p:unknown)=>compactPlayer(p)),legs:x.legs?.map((p:unknown)=>{const l=obj(p);if(!Array.isArray(l.players)||l.players.length!==2)throw Error('Deux joueurs par leg attendus.');return {winnerIndex:l.winnerIndex,players:l.players.map((v:unknown)=>compactPlayer(v,true))};})};
 }else{
  if(!Array.isArray(body.scores)||body.scores.length!==2||!MATCH_PROVIDERS.includes(body.provider as MatchProvider))throw Error('Scores ou application invalides.');
  const id=typeof body.externalMatchId==='string'?body.externalMatchId.trim():'';
  if(!id)referenceKind='guest-reference';
  data={schema:'mss.match.v1',sport:'darts',mode:'x01',status:'finished',scoreUnit:'legs',provider:body.provider,externalMatchId:id||`guest-${invite.id}`,players:invite.names.map((name,i)=>({name,score:body.scores[i]}))};
 }
 const raw=JSON.stringify(data);if(new TextEncoder().encode(raw).length>65536)throw Error('Rapport supérieur à 64 Ko.');
 // Validate structure even when provider pseudonyms differ from MSS. The organizer's existing parser checks real aliases/IDs again.
 const [a,b]=data.players;const draft=parseMatchConnectJSON(raw,{a:{name:a.name},b:{name:b.name}});
 if(Math.max(Number(draft.scoreA),Number(draft.scoreB))!==Math.ceil(invite.bestOf/2))throw Error('Score incompatible avec le BO du match.');
 let scoreA:number|null=null,scoreB:number|null=null;
 try{const aligned=parseMatchConnectJSON(raw,{a:{name:invite.names[0]},b:{name:invite.names[1]}});scoreA=Number(aligned.scoreA);scoreB=Number(aligned.scoreB);}catch{/* Alias/identifiers require organizer review. */}
 return {side,receivedAt:now,raw,scoreA,scoreB,referenceKind,...(photos.length?{photos}:{})};
}
export function guestConflict(reports:GuestReport[]):boolean {return reports.length>1&&(reports.some(r=>r.scoreA===null||r.scoreB===null)||reports.some(r=>r.scoreA!==reports[0]!.scoreA||r.scoreB!==reports[0]!.scoreB));}
