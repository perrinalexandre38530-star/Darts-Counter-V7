import {MATCH_PROVIDERS,type MatchProvider} from './normalize';

export const LIVE_TTL_MS=15*60*1000;
export const LIVE_MAX_ACTIVE=64;
export const LIVE_MIN_INTERVAL_MS=2000;
export type LivePair=[number,number];
export type LiveDraft={provider:MatchProvider;bestOf:number;startScore:number;legs:LivePair;remaining:LivePair|null;lastVisit:[number|null,number|null];active:'a'|'b'|null};
export type LiveRelay='organizer'|'guest-a'|'guest-b';
export type LiveEntry=LiveDraft & {fixtureId:string;playerIds:[string,string];fixtureUpdatedAt:number;revision:number;updatedAt:number;state:'playing'|'awaiting-validation'|'stopped';relay:LiveRelay;verified:false};
export type LiveLedger={version:1;entries:LiveEntry[]};
const integer=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const pair=(v:unknown,min:number,max:number):LivePair=>{if(!Array.isArray(v)||v.length!==2||!integer(v[0],min,max)||!integer(v[1],min,max))throw Error('Paire de scores invalide.');return [v[0],v[1]];};
export function validateLiveDraft(input:unknown):LiveDraft {
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Données LIVE invalides.');
 const d=input as Record<string,unknown>;
 if(!MATCH_PROVIDERS.includes(d.provider as MatchProvider)||!integer(d.bestOf,1,99)||d.bestOf%2!==1||!integer(d.startScore,101,1501))throw Error('Application ou format X01 invalide.');
 const needed=Math.ceil(d.bestOf/2),legs=pair(d.legs,0,needed);
 if(legs[0]===needed&&legs[1]===needed)throw Error('Deux vainqueurs impossibles.');
 const ended=Math.max(...legs)===needed;
 const remaining=d.remaining==null?null:pair(d.remaining,0,d.startScore);
 if(!ended&&remaining?.some(n=>n<1))throw Error('Un leg en cours ne peut pas avoir zéro point restant.');
 if(ended&&remaining!==null)throw Error('Un match terminé ne doit plus avoir de score restant.');
 if(d.active!=null&&d.active!=='a'&&d.active!=='b')throw Error('Joueur actif invalide.');
 if(ended&&d.active!=null)throw Error('Aucun joueur actif après la fin du match.');
 const v=d.lastVisit??[null,null];if(!Array.isArray(v)||v.length!==2||v.some(x=>x!==null&&!integer(x,0,180)))throw Error('Dernière volée invalide.');
 return {provider:d.provider as MatchProvider,bestOf:d.bestOf,startScore:d.startScore,legs,remaining,lastVisit:[v[0],v[1]],active:(d.active??null) as LiveDraft['active']};
}
export function sameLiveFixture(row:LiveEntry,fixture:any){return !!fixture&&row.fixtureId===String(fixture.id)&&row.playerIds[0]===String(fixture.aPlayerId)&&row.playerIds[1]===String(fixture.bPlayerId)&&row.fixtureUpdatedAt===(Number(fixture.updatedAt)||0);}
export function isLiveEligible(fixture:any){const a=String(fixture?.aPlayerId||''),b=String(fixture?.bPlayerId||'');return ['pending','playing','running'].includes(String(fixture?.status||''))&&!!a&&!!b&&a!==b&&![a,b].some(x=>x==='__BYE__'||x==='__TBD__');}
export function visibleLiveEntries(ledger:LiveLedger,fixtures:readonly any[],now=Date.now()){const map=new Map(fixtures.map(m=>[String(m.id),m]));return ledger.entries.filter(row=>row.state!=='stopped'&&now-row.updatedAt<LIVE_TTL_MS&&now>=row.updatedAt&&isLiveEligible(map.get(row.fixtureId))&&sameLiveFixture(row,map.get(row.fixtureId))&&(map.get(row.fixtureId)?.matchConnectLiveFormat===undefined||(map.get(row.fixtureId)?.matchConnectLiveFormat?.unit==='legs'&&map.get(row.fixtureId)?.matchConnectLiveFormat?.bestOf===row.bestOf)));}
/** The first guest owns the current relay for its TTL. An explicit organizer stop pauses guest writes until the fixture changes or the organizer restarts. */
export function guestLiveBlock(old:LiveEntry|undefined,fixture:any,relay:LiveRelay,now=Date.now()):string|null {
 if(relay==='organizer'||!old||!sameLiveFixture(old,fixture))return null;
 if(old.state==='stopped')return 'LIVE arrêté par l’organisateur. Demande-lui de reprendre le relais.';
 if(now-old.updatedAt>=LIVE_TTL_MS)return null;
 if(old.relay!==relay)return old.relay==='organizer'?'L’organisateur assure déjà le relais LIVE.':'L’autre joueur assure déjà le relais LIVE.';
 return null;
}
export function applyLiveUpdate(ledger:LiveLedger,fixture:any,action:'publish'|'stop',expectedRevision:unknown,input:unknown,now=Date.now(),relay:LiveRelay='organizer'):LiveLedger {
 if(!isLiveEligible(fixture))throw Error('Rencontre non disponible pour le LIVE.');
 if(!integer(expectedRevision,0,Number.MAX_SAFE_INTEGER-1))throw Error('Version LIVE invalide.');
 const fixtureId=String(fixture.id),old=ledger.entries.find(e=>e.fixtureId===fixtureId);
 if((old?.revision??0)!==expectedRevision)throw Error('Version LIVE obsolète. Actualise avant de réessayer.');
 if(relay!=='organizer'){
  if(action!=='publish')throw Error('Seul l’organisateur peut arrêter le LIVE.');
  const blocked=guestLiveBlock(old,fixture,relay,now);if(blocked)throw Error(blocked);
 }
 if(old&&now-old.updatedAt<LIVE_MIN_INTERVAL_MS)throw Error('Actualisation trop rapide.');
 if(action==='stop'&&!old)throw Error('Aucun LIVE à arrêter.');
 const d=action==='publish'?validateLiveDraft(input):old!;
 const row:LiveEntry={provider:d.provider,bestOf:d.bestOf,startScore:d.startScore,legs:d.legs,remaining:d.remaining,lastVisit:d.lastVisit,active:d.active,fixtureId,playerIds:[String(fixture.aPlayerId),String(fixture.bPlayerId)],fixtureUpdatedAt:Number(fixture.updatedAt)||0,revision:(old?.revision??0)+1,updatedAt:now,state:action==='stop'?'stopped':Math.max(...d.legs)===Math.ceil(d.bestOf/2)?'awaiting-validation':'playing',relay,verified:false};
 // Retain revision tombstones for the life of a published tournament; 5000 is the public fixture cap.
 const entries=ledger.entries.filter(e=>e.fixtureId!==fixtureId);if(entries.length>=5000)throw Error('Registre LIVE plein.');
 if(row.state!=='stopped'&&entries.filter(e=>e.state!=='stopped'&&now-e.updatedAt<LIVE_TTL_MS).length>=LIVE_MAX_ACTIVE)throw Error('64 rencontres LIVE simultanées maximum.');
 entries.push(row);return {version:1,entries};
}
export const emptyLiveLedger=():LiveLedger=>({version:1,entries:[]});
