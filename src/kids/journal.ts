import type { Junior } from './engine.js';
export type Entry = { id:string; kind:'free'|'game'|'academy'|'family'; activity:string; attempts:number; hits:number; at:number };
export type Journal = Entry[];
export function newSessionId():string { return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}-${Math.random()}`; }
export function decodeJournal(value:unknown):Journal {
 if(!Array.isArray(value)||value.length>10000)throw Error('Invalid journal');
 const ids=new Set<string>();
 return value.map(e=>{if(!e||typeof e.id!=='string'||!e.id||e.id.length>128||ids.has(e.id)||!['free','game','academy','family'].includes(e.kind)||typeof e.activity!=='string'||e.activity.length>64||![e.attempts,e.hits,e.at].every(n=>Number.isSafeInteger(n)&&n>=0)||e.attempts<1||e.hits>e.attempts)throw Error('Invalid session');ids.add(e.id);return {id:e.id,kind:e.kind,activity:e.activity,attempts:e.attempts,hits:e.hits,at:e.at};});
}
// Keep legacy aggregate totals intact; journal covers newly completed sessions only.
export function appendSession(p:Junior, entry:Entry, apply:(p:Junior)=>Junior):Junior {
 if(p.journal?.some(e=>e.id===entry.id))return p;
 const journal=decodeJournal([...(p.journal??[]),entry]);
 const next=apply(p);
 if(next===p)return p;
 if(next.sessions!==p.sessions+1||next.attempts!==p.attempts+entry.attempts||next.hits!==p.hits+entry.hits)throw Error('Session totals mismatch');
 return {...next,journal};
}
// Conflicts cannot yet be merged safely: legacy totals have no session identities.
export function restoreMissing(local:Junior[], imported:Junior[]):Junior[] {
 const ids=new Set(local.map(p=>p.id));return [...local,...imported.filter(p=>!ids.has(p.id))];
}
