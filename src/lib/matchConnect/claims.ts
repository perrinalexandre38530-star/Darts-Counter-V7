import { MATCH_PROVIDERS, type MatchConnectSource, type MatchProvider } from './normalize';
export type SourceRef={provider:MatchProvider;externalMatchId:string};
export type Claim={fixtureId:string;playerIds:[string,string];score:[number,number];historyId:string;refs:SourceRef[];revision?:number;previousScore?:[number,number]};
export type ClaimLedger={version:1;claims:Claim[]};
const validId=(x:unknown,max:number):x is string=>typeof x==='string'&&x.length>0&&x.length<=max&&x.trim()===x&&!/[\x00-\x1f\x7f]/.test(x);
export function refKey(ref:SourceRef){return JSON.stringify([ref.provider,ref.externalMatchId]);}
export function validateRefs(raw:unknown):SourceRef[]{
 if(!Array.isArray(raw)||raw.length>16)throw Error('Sources externes invalides.');
 const refs:SourceRef[]=[];for(const x of raw){if(!x||!MATCH_PROVIDERS.includes(x.provider)||!validId(x.externalMatchId,200))throw Error('Identifiant externe invalide.');const r={provider:x.provider,externalMatchId:x.externalMatchId};if(!refs.some(y=>refKey(y)===refKey(r)))refs.push(r);}
 if(refs.length>8)throw Error('Trop de sources pour cette rencontre.');
 return refs;
}
export function sourceRefs(source:MatchConnectSource):SourceRef[]{return validateRefs([...(source.guestReference?[]:[{provider:source.provider,externalMatchId:source.externalMatchId}]),...(source.aliases||[])]);}
export function validateClaim(raw:any):Claim {
 if(!raw||!validId(raw.fixtureId,120)||!validId(raw.historyId,1000)||!Array.isArray(raw.playerIds)||raw.playerIds.length!==2||raw.playerIds.some((x:unknown)=>!validId(x,120)||x==='__BYE__'||x==='__TBD__')||raw.playerIds[0]===raw.playerIds[1]||!Array.isArray(raw.score)||raw.score.length!==2||raw.score.some((n:unknown)=>typeof n!=='number'||!Number.isSafeInteger(n)||n<0||n>99)||raw.score[0]===raw.score[1])throw Error('Rencontre ou score invalide.');
 return {fixtureId:raw.fixtureId,playerIds:[raw.playerIds[0],raw.playerIds[1]],score:[raw.score[0],raw.score[1]],historyId:raw.historyId,refs:validateRefs(raw.refs)};
}
/** A single CAS ledger makes fixture and all aliases atomic; no guess based on names or scores. */
export function applyClaim(ledger:ClaimLedger,input:Claim):{ledger:ClaimLedger;claim:Claim;changed:boolean}{
 const incoming=validateClaim(input);if(ledger.version!==1||!Array.isArray(ledger.claims))throw Error('Registre invalide.');
 const old=ledger.claims.find(c=>c.fixtureId===incoming.fixtureId);
 const ids=new Set(incoming.refs.map(refKey));
 if(ledger.claims.some(c=>c.fixtureId!==incoming.fixtureId&&(c.historyId===incoming.historyId||c.refs.some(r=>ids.has(refKey(r))))))throw Error('Une source externe ou cet historique est déjà réservé à une autre rencontre.');
 if(old){
  if(old.playerIds.some((x,i)=>x!==incoming.playerIds[i])||old.score.some((x,i)=>x!==incoming.score[i]))throw Error('Résultat déjà réservé avec des adversaires ou un score différents. Correction du registre nécessaire.');
  // An unrelated new report cannot silently replace an existing source. An explicitly
  // confirmed alias must overlap at least one existing source, except a prior guest-only claim.
  if(old.refs.length&&incoming.refs.length&&!old.refs.some(r=>ids.has(refKey(r))))throw Error('Autre source déjà réservée pour cette rencontre. Confirme les deux sources ensemble.');
  const refs=validateRefs([...old.refs,...incoming.refs]);
  if(refs.length===old.refs.length)return {ledger,claim:old,changed:false};
  const claim={...old,refs};return {ledger:{version:1,claims:ledger.claims.map(c=>c.fixtureId===claim.fixtureId?claim:c)},claim,changed:true};
 }
 if(ledger.claims.length>=5000)throw Error('Registre plein.');
 return {ledger:{version:1,claims:[...ledger.claims,incoming]},claim:incoming,changed:true};
}

/** Compare-and-swap correction: keep ownership of every source and canonical history. */
export function correctClaim(ledger:ClaimLedger,input:Claim,previousScore:unknown,expectedRevision:unknown):{ledger:ClaimLedger;claim:Claim;changed:boolean}{
 const next=validateClaim(input), old=ledger.claims.find(c=>c.fixtureId===next.fixtureId);
 if(!old)throw Error('Réservation absente : actualise le tournoi.');
 if(!Array.isArray(previousScore)||previousScore.length!==2||previousScore.some(n=>!Number.isSafeInteger(n)||n<0||n>99)||previousScore[0]===previousScore[1]||!Number.isSafeInteger(expectedRevision)||Number(expectedRevision)<0)throw Error('Version de correction invalide.');
 if(old.historyId!==next.historyId||old.playerIds.some((x,i)=>x!==next.playerIds[i])||old.refs.length!==next.refs.length||old.refs.some(r=>!next.refs.some(s=>refKey(s)===refKey(r))))throw Error('La correction doit conserver les adversaires, les sources et l’historique réservés.');
 const revision=old.revision??0, expected=Number(expectedRevision);
 const same=old.score.every((x,i)=>x===next.score[i]);
 if(revision===expected+1&&same&&old.previousScore?.every((x,i)=>x===previousScore[i]))return {ledger,claim:old,changed:false};
 if(revision!==expected||!old.score.every((x,i)=>x===previousScore[i]))throw Error('Résultat réservé modifié sur un autre appareil. Actualise avant de corriger.');
 if(same)return {ledger,claim:old,changed:false};
 const claim:Claim={...old,score:next.score,revision:revision+1,previousScore:[previousScore[0],previousScore[1]]};
 return {ledger:{version:1,claims:ledger.claims.map(c=>c.fixtureId===claim.fixtureId?claim:c)},claim,changed:true};
}
