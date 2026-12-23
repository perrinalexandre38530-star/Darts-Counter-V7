import {mergeHistoryStats,type HistoryMatch} from './historyBridge';
import {mergeBridgeLinkEdits} from './historyAccountAudit';
import {bridgeScope,isBridgeScopeFor} from './historyReadModel';
const DB='mss-bridge-history-v1';
export const BRIDGE_UPDATED='mss-bridge-history-updated';

/** Same implementation for production and the isolated H15 test database. */
function createBridgeStore(DB:string,emitUpdates:boolean){
type RecordRow={scope:string;id:string;match:HistoryMatch};
function open(){return new Promise<IDBDatabase>((ok,no)=>{const req=indexedDB.open(DB,2);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('matches'))req.result.createObjectStore('matches',{keyPath:['scope','id']}).createIndex('scope','scope');if(!req.result.objectStoreNames.contains('links'))req.result.createObjectStore('links',{keyPath:'scope'});};req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();ok(req.result);};req.onerror=()=>no(req.error);req.onblocked=()=>no(Error('Archive locale bloquée.'));});}
async function listBridgeHistory(scope:string){const db=await open();try{return await new Promise<HistoryMatch[]>((ok,no)=>{const tx=db.transaction('matches','readonly'),r=tx.objectStore('matches').index('scope').getAll(scope);r.onsuccess=()=>ok((r.result as RecordRow[]).map(x=>x.match));r.onerror=()=>no(r.error);});}finally{db.close();}}
async function saveBridgeHistory(scope:string,matches:HistoryMatch[]){const db=await open();try{return await new Promise<{added:number;updated:number;skipped:number}>((ok,no)=>{const tx=db.transaction('matches','readwrite'),s=tx.objectStore('matches');let added=0,updated=0,skipped=0;const unique=new Map<string,HistoryMatch>();for(const m of matches){const prior=unique.get(m.id);if(!prior){unique.set(m.id,m);continue;}const players=prior.players.map((p,i)=>m.players[i]?.name===p.name?{...p,stats:mergeHistoryStats(p.stats,m.players[i]!.stats).stats}:p);unique.set(m.id,{...prior,players,detail:prior.detail||m.detail,detailDate:prior.detailDate||m.detailDate});}for(const match of unique.values()){const r=s.get([scope,match.id]);r.onsuccess=()=>{const old=r.result as RecordRow|undefined;if(!old){s.add({scope,id:match.id,match});added++;}else if(match.detail){const prior=old.match;const players=prior.players.map((p,i)=>({...p,stats:{...p.stats}}));let changed=false;for(let i=0;i<players.length;i++){const p=players[i]!,incoming=match.players[i];if(!incoming||incoming.name!==p.name)continue;const merged=mergeHistoryStats(p.stats,incoming.stats).stats;if(Object.keys(merged).length>Object.keys(p.stats).length){p.stats=merged;changed=true;}}if(changed){s.put({scope,id:match.id,match:{...prior,players,detail:true,detailDate:match.detailDate||prior.detailDate}});updated++;}else skipped++;}else skipped++;};}tx.oncomplete=()=>{notifyBridge();ok({added,updated,skipped});};tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);});}finally{db.close();}}
async function removeBridgeHistory(scope:string,id:string){const db=await open();try{await new Promise<void>((ok,no)=>{const tx=db.transaction('matches','readwrite');tx.objectStore('matches').delete([scope,id]);tx.oncomplete=()=>{notifyBridge();ok();};tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);});}finally{db.close();}}

async function listBridgeLinks(scope:string):Promise<Record<string,string>>{const db=await open();try{return await new Promise((ok,no)=>{const tx=db.transaction('links','readonly'),r=tx.objectStore('links').get(scope);r.onsuccess=()=>ok(Object.fromEntries((r.result?.entries||[]) as [string,string][]));r.onerror=()=>no(r.error);});}finally{db.close();}}
async function saveBridgeLinks(scope:string,links:Record<string,string>){const db=await open();try{await new Promise<void>((ok,no)=>{const tx=db.transaction('links','readwrite');tx.objectStore('links').put({scope,entries:Object.entries(links).filter(([name,id])=>name&&id)});tx.oncomplete=()=>{notifyBridge();ok();};tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);});}finally{db.close();}}

/** Read only the signed-in owner's partitions (or the exact offline profile). */
async function listBridgePartitions(owner:string|null|undefined,profile:string|null|undefined){
 const db=await open();try{
 const {rows,linkRows}=await new Promise<{rows:RecordRow[];linkRows:{scope:string;entries:[string,string][]}[]}>((ok,no)=>{
  const tx=db.transaction(['matches','links'],'readonly');
  const prefix=JSON.stringify([owner||'local']).slice(0,-1)+',';
  const key=owner?IDBKeyRange.bound(prefix,prefix+'\uffff'):bridgeScope(null,profile);
  const a=tx.objectStore('matches').index('scope').getAll(key), b=tx.objectStore('links').getAll(key);
  tx.oncomplete=()=>ok({rows:a.result,linkRows:b.result});tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);
 });
 const byScope=new Map<string,HistoryMatch[]>();for(const r of rows){if(!isBridgeScopeFor(r.scope,owner,profile))continue;const list=byScope.get(r.scope)||[];list.push(r.match);byScope.set(r.scope,list);}
 const byLink=new Map<string,Record<string,string>>();
 for(const row of linkRows){if(!isBridgeScopeFor(row.scope,owner,profile))continue;byLink.set(row.scope,Object.fromEntries(row.entries||[]));if(!byScope.has(row.scope))byScope.set(row.scope,[]);}
 return [...byScope].map(([scope,matches])=>({scope,matches,links:byLink.get(scope)||{}}));
 }finally{db.close();}
}
function notifyBridge(){if(emitUpdates&&typeof window!=='undefined')window.dispatchEvent(new Event(BRIDGE_UPDATED));}

/** Add only absent links atomically, never overwrite a local edit from another tab. */
async function addBridgeLinksIfAbsent(scope:string,links:Record<string,string>){
 const db=await open();try{return await new Promise<number>((ok,no)=>{
  const tx=db.transaction('links','readwrite'),s=tx.objectStore('links'),r=s.get(scope);let added=0;
  r.onsuccess=()=>{const entries=new Map<string,string>(r.result?.entries||[]);for(const [name,id] of Object.entries(links)){if(name&&id&&!entries.has(name)){entries.set(name,id);added++;}}if(added)s.put({scope,entries:[...entries]});};
  tx.oncomplete=()=>{if(added)notifyBridge();ok(added);};tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);
 });}finally{db.close();}
}

/** Optimistic edit: preserve unrelated writes and reject a stale edit to the same name. */
async function saveBridgeLinkChanges(scope:string,before:Record<string,string>,draft:Record<string,string>){
 const db=await open();try{return await new Promise<Record<string,string>>((ok,no)=>{
  const tx=db.transaction('links','readwrite'),s=tx.objectStore('links'),r=s.get(scope);let result:Record<string,string>={},conflicts:string[]=[];
  r.onsuccess=()=>{const current=Object.fromEntries((r.result?.entries||[]) as [string,string][]);const merged=mergeBridgeLinkEdits(current,before,draft);conflicts=merged.conflicts;if(conflicts.length){tx.abort();return;}result=merged.links;s.put({scope,entries:Object.entries(result)});};
  tx.oncomplete=()=>{notifyBridge();ok(result);};tx.onabort=()=>no(Error(conflicts.length?'Associations modifiées ailleurs : '+conflicts.join(', ')+'. Recharge les associations.':'Enregistrement annulé.'));tx.onerror=()=>no(tx.error);
 });}finally{db.close();}
}

/** Explicit account-level choice, atomic across existing local partitions, never across accounts. */
async function resolveBridgeAccountLink(owner:string,profile:string,name:string,id:string){
 if(!owner||owner==='local'||!name||!id||name.length>120||id.length>200)throw Error('Association invalide.');
 const db=await open();try{return await new Promise<number>((ok,no)=>{
  const tx=db.transaction(['matches','links'],'readwrite'),s=tx.objectStore('links');
  const prefix=JSON.stringify([owner]).slice(0,-1)+',',key=IDBKeyRange.bound(prefix,prefix+'\uffff');
  const a=tx.objectStore('matches').index('scope').getAll(key),b=s.getAll(key);let count=0;
  let ready=0;
  const apply=()=>{if(++ready!==2)return;const byScope=new Map<string,Map<string,string>>();
   for(const row of b.result as {scope:string;entries:[string,string][]}[]){if(isBridgeScopeFor(row.scope,owner,profile))byScope.set(row.scope,new Map(row.entries||[]));}
   // Only partitions containing this source name or a previous association need updating.
   const scopes=new Set<string>([bridgeScope(owner,profile)]);
   for(const row of a.result as RecordRow[])if(isBridgeScopeFor(row.scope,owner,profile)&&row.match.players.some(p=>p.name===name))scopes.add(row.scope);
   for(const [scope,links] of byScope)if(links.has(name))scopes.add(scope);
   for(const scope of scopes){const links=byScope.get(scope)||new Map<string,string>();if(links.get(name)===id)continue;links.set(name,id);s.put({scope,entries:[...links]});count++;}
  };
  a.onsuccess=apply;b.onsuccess=apply;tx.oncomplete=()=>{if(count)notifyBridge();ok(count);};tx.onabort=()=>no(tx.error||Error('Association annulée.'));tx.onerror=()=>no(tx.error);
 });}finally{db.close();}
}

 return {listBridgeHistory,saveBridgeHistory,removeBridgeHistory,listBridgeLinks,saveBridgeLinks,listBridgePartitions,addBridgeLinksIfAbsent,saveBridgeLinkChanges,resolveBridgeAccountLink};
}
export const {listBridgeHistory,saveBridgeHistory,removeBridgeHistory,listBridgeLinks,saveBridgeLinks,listBridgePartitions,addBridgeLinksIfAbsent,saveBridgeLinkChanges,resolveBridgeAccountLink}=createBridgeStore(DB,true);
export type BridgeHistoryStorage=ReturnType<typeof createBridgeStore>;

/** No caller-supplied name and no production notifications. Test database is
 * deleted on both success and failure. Never delete or reset the user's database. */
export async function withIsolatedBridgeHistory<T>(run:(store:BridgeHistoryStorage)=>Promise<T>):Promise<T>{
 const name=DB+'-selftest-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
 try{return await run(createBridgeStore(name,false));}
 finally{await new Promise<void>((ok,no)=>{
  const req=indexedDB.deleteDatabase(name);
  req.onsuccess=()=>ok();req.onerror=()=>no(Error('Nettoyage de la base de test impossible.'));req.onblocked=()=>no(Error('Nettoyage de la base de test bloqué.'));
 });}
}
