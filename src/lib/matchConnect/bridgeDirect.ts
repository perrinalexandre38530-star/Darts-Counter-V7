import {validateLiveDraft,type LiveDraft} from './live';

// Only the existing canonical production origin is trusted by both native and JS layers.
export const BRIDGE_ORIGIN='https://multisports-scoring.pages.dev';
export type BridgeInvite={publicId:string;matchId:string;token:string};
export type BridgeInfo={names:[string,string];bestOf:number;side:'a'|'b';liveEnabled:boolean;submitted:boolean;providers:[string,string][]};
export type BridgeRelayState={revision:number;blocked:string|boolean|null;entry?:unknown};
export function parseBridgeInvite(raw:string):BridgeInvite {
 if(typeof raw!=='string'||raw.length>2048)throw Error('Lien privé invalide.');
 const u=new URL(raw.trim());
 const path=/^\/api\/public-competitions\/(tour-public-[\da-f-]{36})\/match-connect$/.exec(u.pathname);
 const ids=u.searchParams.getAll('matchId');
 if(u.origin!==BRIDGE_ORIGIN||u.username||u.password||!path||ids.length!==1||[...u.searchParams.keys()].length!==1||!ids[0]||ids[0].length>120||/[\x00-\x1f\x7f]/.test(ids[0])||!/^#[a-f0-9]{64}$/.test(u.hash))throw Error('QR privé MSS de production attendu.');
 return {publicId:path[1]!,matchId:ids[0],token:u.hash.slice(1)};
}
const nameKey=(n:string)=>n.trim().normalize('NFC').toLowerCase().replace(/\s+/g,' ');
export function readBridgeInfo(raw:unknown):BridgeInfo {
 const r=raw as BridgeInfo;
 if(!r||!Array.isArray(r.names)||r.names.length!==2||r.names.some(n=>typeof n!=='string'||!n.trim()||n.length>120)||nameKey(r.names[0])===nameKey(r.names[1])||!Number.isSafeInteger(r.bestOf)||r.bestOf<1||r.bestOf>99||r.bestOf%2!==1||!['a','b'].includes(r.side)||!Array.isArray(r.providers)||r.providers.some(p=>!Array.isArray(p)||p.length!==2||typeof p[0]!=='string'||typeof p[1]!=='string'))throw Error('Rencontre invalide.');
 if(r.submitted!==false||r.liveEnabled!==true)throw Error('Ce lien ne permet plus le relais LIVE.');
 return r;
}
export function readBridgeRelay(raw:unknown):BridgeRelayState {
 const r=raw as BridgeRelayState;
 if(!r||!Number.isSafeInteger(r.revision)||r.revision<0||(r.blocked!=null&&typeof r.blocked!=='boolean'&&typeof r.blocked!=='string'))throw Error('Version LIVE indisponible.');
 return r;
}
/** Align a reviewed local draft to the authoritative fixture. Never guesses an identity. */
export function alignBridgeDraft(payload:unknown,info:BridgeInfo,now=Date.now()):LiveDraft {
 const p=payload as {schema?:string;createdAt?:number;names?:unknown;draft?:unknown};
 if(!p||p.schema!=='mss.live.bridge.v1'||typeof p.createdAt!=='number'||!Number.isSafeInteger(p.createdAt)||p.createdAt>now+30000||now-p.createdAt>900000||!Array.isArray(p.names)||p.names.length!==2||p.names.some(n=>typeof n!=='string'||!n.trim())||nameKey(p.names[0])===nameKey(p.names[1]))throw Error('Brouillon invalide ou expiré.');
 const a=p.names.findIndex(n=>nameKey(n)===nameKey(info.names[0])),b=p.names.findIndex(n=>nameKey(n)===nameKey(info.names[1]));
 if(a<0||b<0||a===b)throw Error('Les noms ne correspondent pas aux adversaires du QR.');
 const d=validateLiveDraft(p.draft);
 if(d.bestOf!==info.bestOf||!info.providers.some(([id])=>id===d.provider))throw Error('Format ou application incompatible avec le QR.');
 if(a===0)return d;
 return {...d,legs:[d.legs[1],d.legs[0]],remaining:d.remaining?[d.remaining[1],d.remaining[0]]:null,lastVisit:[d.lastVisit[1],d.lastVisit[0]],active:d.active==='a'?'b':d.active==='b'?'a':null};
}
export type BridgeRequest={action:'info'|'live-state'}|{action:'live-publish';expectedRevision:number;draft:LiveDraft};
export function bridgePublishRequest(payload:unknown,info:BridgeInfo,relay:BridgeRelayState):BridgeRequest {
 if(relay.blocked)throw Error(typeof relay.blocked==='string'?relay.blocked:'Relais indisponible.');
 return {action:'live-publish',expectedRevision:relay.revision,draft:alignBridgeDraft(payload,info)};
}
