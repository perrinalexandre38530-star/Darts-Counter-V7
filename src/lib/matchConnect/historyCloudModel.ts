import type {HistoryMatch} from './historyBridge';
import {makeBridgeArchive,parseBridgeArchive} from './historyArchiveTransfer';
import type {BridgeLinks} from './historyProfileLinks';
export type CloudPayload={kind:'match';match:HistoryMatch}|{kind:'link';name:string;profileId:string};
export type CloudObservation={partition_id:string;digest:string;payload:CloudPayload};
export const canonical=(value:unknown):string=>{
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 if(value!==null&&typeof value==='object')return '{'+Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>JSON.stringify(k)+':'+canonical(v)).join(',')+'}';
 return JSON.stringify(value);
};
export async function observation(partition_id:string,payload:CloudPayload):Promise<CloudObservation>{
 if(!partition_id||partition_id.length>200)throw Error('Partition Bridge invalide.');
 const bytes=new TextEncoder().encode(canonical(payload));
 if(bytes.length>30000)throw Error('Rapport Bridge trop volumineux.');
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 return {partition_id,digest,payload};
}
export function validateCloudPayload(value:unknown):CloudPayload{
 const v=value as CloudPayload;
 if(v?.kind==='match')return {kind:'match',match:parseBridgeArchive(makeBridgeArchive([v.match])).matches[0]!};
 if(v?.kind==='link'&&typeof v.name==='string'&&v.name.length>0&&v.name.length<=120&&typeof v.profileId==='string'&&v.profileId.length>0&&v.profileId.length<=200)return {kind:'link',name:v.name,profileId:v.profileId};
 throw Error('Observation cloud Bridge invalide.');
}
export function mergeCloudMatch(prior:HistoryMatch,incoming:HistoryMatch){
 if(prior.id!==incoming.id)throw Error('Identités de match différentes.');
 let conflicts=0;
 const players=prior.players.map((p,i)=>{
  const q=incoming.players[i];if(!q||q.name!==p.name)throw Error('Joueurs incompatibles.');
  const stats={...p.stats};for(const [k,v] of Object.entries(q.stats)){if(Object.hasOwn(stats,k)){if(stats[k]!==v)conflicts++;}else stats[k]=v;}
  return {...p,stats};
 });
 return {match:{...prior,players,detail:prior.detail||incoming.detail,detailDate:prior.detailDate||incoming.detailDate},conflicts};
}
export function cloudLinkProposals(candidates:Iterable<[string,string]>,local:BridgeLinks,validIds:Set<string>){
 const map=new Map<string,Set<string>>();
 for(const [name,id] of [...candidates,...Object.entries(local)]){const ids=map.get(name)||new Set<string>();ids.add(id);map.set(name,ids);}
 const proposals:BridgeLinks=Object.fromEntries([...map].filter(([name,ids])=>!Object.hasOwn(local,name)&&ids.size===1&&validIds.has([...ids][0]!)).map(([name,ids])=>[name,[...ids][0]!]));
 return {proposals,conflicts:[...map].filter(([,ids])=>ids.size>1).map(([name])=>name)};
}
