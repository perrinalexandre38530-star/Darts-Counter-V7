import {supabase} from '../supabaseClient';
import {bridgeScope,projectBridgePartitions} from './historyReadModel';
import {listBridgePartitions,saveBridgeHistory} from './historyBridgeStore';
import {observation,validateCloudPayload,mergeCloudMatch,cloudLinkProposals,type CloudObservation} from './historyCloudModel';
import type {HistoryMatch} from './historyBridge';
const TABLE='mss_bridge_history_observations',PAGE=200,MAX=30000;
const running=new Map<string,Promise<CloudSyncResult>>();
export type CloudSyncResult={uploaded:number;added:number;updated:number;total:number;conflicts:number;invalid:number;links:[string,string][];linkConflicts:string[]};
async function assertOwner(owner:string){
 const {data,error}=await supabase.auth.getSession();
 if(error||!data.session||data.session.user.id!==owner)throw Error('Compte MSS déconnecté ou changé. Synchronisation arrêtée.');
}
const key=(r:CloudObservation)=>JSON.stringify([r.partition_id,r.digest]);
async function sync(owner:string,profile:string):Promise<CloudSyncResult>{
 await assertOwner(owner);
 const local=await listBridgePartitions(owner,profile);
 const remote:CloudObservation[]=[];let cursor=0,received=0,invalid=0;
 for(;;){
  await assertOwner(owner);
  const {data,error}=await supabase.from(TABLE).select('seq,partition_id,digest,payload').eq('owner_id',owner).gt('seq',cursor).order('seq',{ascending:true}).limit(PAGE);
  if(error)throw Error('Cloud Bridge : '+error.message);
  const page=data||[];
  for(const row of page){
   if(!Number.isSafeInteger(row.seq)||row.seq<=cursor)throw Error('Pagination cloud invalide.');
   cursor=row.seq;
   if(++received>MAX)throw Error('Archive cloud au-delà de la limite de sécurité (30 000 observations).');
  }
  // Check each observation independently. A malformed record cannot prevent recovery of good reports.
  // Never apply, overwrite or delete the malformed data; report the count explicitly.
  const verified=await Promise.all(page.map(async row=>{
   try{
    const payload=validateCloudPayload(row.payload),item=await observation(row.partition_id,payload);
    return item.digest===row.digest?item:null;
   }catch{return null;}
  }));
  for(const item of verified){if(item)remote.push(item);else invalid++;
  }
  if(page.length<PAGE)break;
 }
 // Upload local observations, never replace remote data. Exact hashes deduplicate retries.
 const seen=new Set(remote.map(key)),pending:CloudObservation[]=[];
 const enqueue=async(partition:string,payload:unknown)=>{
  const row=await observation(partition,validateCloudPayload(payload));const k=key(row);
  if(!seen.has(k)){seen.add(k);pending.push(row);}
 };
 for(const part of local){
  const [,partition]=JSON.parse(part.scope) as [string,string];
  for(const match of part.matches)await enqueue(partition,{kind:'match',match});
  for(const [name,profileId] of Object.entries(part.links))await enqueue(partition,{kind:'link',name,profileId});
 }
 if(received+pending.length>MAX)throw Error('Limite cloud atteinte. Aucune nouvelle observation envoyée.');
 for(let i=0;i<pending.length;i+=100){
  await assertOwner(owner);
  const {error}=await supabase.from(TABLE).upsert(pending.slice(i,i+100).map(row=>({...row,owner_id:owner})),{onConflict:'owner_id,partition_id,digest',ignoreDuplicates:true});
  if(error)throw Error('Envoi cloud Bridge : '+error.message);
 }
 // Union per original owner/profile partition. Never write into a different owner's local store.
 const partitions=new Map<string,Map<string,HistoryMatch>>(),links:[string,string][]=[];
 let conflicts=0;
 for(const row of [...remote,...pending]){
  if(row.payload.kind==='link'){links.push([row.payload.name,row.payload.profileId]);continue;}
  const scope=bridgeScope(owner,row.partition_id),matches=partitions.get(scope)||new Map<string,HistoryMatch>();
  const old=matches.get(row.payload.match.id);
  if(old){const merged=mergeCloudMatch(old,row.payload.match);matches.set(old.id,merged.match);conflicts+=merged.conflicts;}else matches.set(row.payload.match.id,row.payload.match);
  partitions.set(scope,matches);
 }
 let added=0,updated=0;
 for(const [scope,matches] of partitions){
  await assertOwner(owner);
  const r=await saveBridgeHistory(scope,[...matches.values()]);added+=r.added;updated+=r.updated;
 }
 await assertOwner(owner);
 const all=await listBridgePartitions(owner,profile);
 const projection=projectBridgePartitions(all);
 const linkConflicts=cloudLinkProposals(links,{},new Set()).conflicts;
 return {uploaded:pending.length,added,updated,total:projection.matches.length,conflicts,invalid,links,linkConflicts:[...new Set([...linkConflicts,...projection.conflicts])]};
}
export function syncBridgeCloud(owner:string,profile:string){
 if(!owner||owner==='local')return Promise.reject(Error('Connecte ton compte MSS.'));
 const current=running.get(owner);if(current)return current;
 const job=sync(owner,profile).finally(()=>running.delete(owner));running.set(owner,job);return job;
}
