import {mergeHistoryStats,type HistoryMatch} from './historyBridge';
import type {BridgeLinks} from './historyProfileLinks';
export type BridgePartition={scope:string;matches:HistoryMatch[];links:BridgeLinks};
export const bridgeScope=(owner:string|null|undefined,profile:string|null|undefined)=>JSON.stringify([owner||'local',profile||'unassigned']);
export function isBridgeScopeFor(scope:string,owner:string|null|undefined,profile:string|null|undefined){try{const p=JSON.parse(scope);return Array.isArray(p)&&p.length===2&&typeof p[1]==='string'&&p[0]===(owner||'local')&&(!!owner||scope===bridgeScope(null,profile));}catch{return false;}}
/** Read-only projection. Conflicting links are never silently resolved. */
export function projectBridgePartitions(parts:BridgePartition[]){
 const matches=new Map<string,HistoryMatch>(),matchScopes=new Map<string,string>(),ids=new Map<string,Set<string>>();
 for(const part of parts){for(const [name,id] of Object.entries(part.links)){if(!id)continue;const s=ids.get(name)||new Set<string>();s.add(id);ids.set(name,s);}
 for(const m of part.matches){const old=matches.get(m.id);if(!old){matches.set(m.id,m);matchScopes.set(m.id,part.scope);continue;}
 const players=old.players.map((p,i)=>{const incoming=m.players[i];return incoming?.name===p.name?{...p,stats:mergeHistoryStats(p.stats,incoming.stats).stats}:p;});
 matches.set(m.id,{...old,players,detail:old.detail||m.detail,detailDate:old.detailDate||m.detailDate});}}
 const links=Object.fromEntries([...ids].filter(([,v])=>v.size===1).map(([k,v])=>[k,[...v][0]!]));
 const conflicts=[...ids].filter(([,v])=>v.size>1).map(([k])=>k);
 const dateKey=(s:string)=>s.slice(6,10)+s.slice(3,5)+s.slice(0,2)+s.slice(11);
 return {matches:[...matches.values()].sort((a,b)=>dateKey(b.date).localeCompare(dateKey(a.date))),links,conflicts,matchScopes};
}

/** One read model for the workspace. The account list is deduplicated; local
 * destructive actions and manual file exports remain scoped to the current profile. */
export function historyWorkspaceProjection(parts:BridgePartition[],scope:string){
 const [owner,profile]=JSON.parse(scope) as [string,string];
 const allowed=parts.filter(p=>isBridgeScopeFor(p.scope,owner==='local'?null:owner,profile));
 const local=allowed.filter(p=>p.scope===scope).flatMap(p=>p.matches);
 return {scope,...projectBridgePartitions(allowed),local,localIds:new Set(local.map(m=>m.id))};
}
