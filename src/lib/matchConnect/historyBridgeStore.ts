import {mergeHistoryStats,type HistoryMatch} from './historyBridge';
const DB='mss-bridge-history-v1';
type RecordRow={scope:string;id:string;match:HistoryMatch};
function open(){return new Promise<IDBDatabase>((ok,no)=>{const req=indexedDB.open(DB,2);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('matches'))req.result.createObjectStore('matches',{keyPath:['scope','id']}).createIndex('scope','scope');if(!req.result.objectStoreNames.contains('links'))req.result.createObjectStore('links',{keyPath:'scope'});};req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();ok(req.result);};req.onerror=()=>no(req.error);req.onblocked=()=>no(Error('Archive locale bloquée.'));});}
export async function listBridgeHistory(scope:string){const db=await open();try{return await new Promise<HistoryMatch[]>((ok,no)=>{const tx=db.transaction('matches','readonly'),r=tx.objectStore('matches').index('scope').getAll(scope);r.onsuccess=()=>ok((r.result as RecordRow[]).map(x=>x.match));r.onerror=()=>no(r.error);});}finally{db.close();}}
export async function saveBridgeHistory(scope:string,matches:HistoryMatch[]){const db=await open();try{return await new Promise<{added:number;updated:number;skipped:number}>((ok,no)=>{const tx=db.transaction('matches','readwrite'),s=tx.objectStore('matches');let added=0,updated=0,skipped=0;for(const match of matches){const r=s.get([scope,match.id]);r.onsuccess=()=>{const old=r.result as RecordRow|undefined;if(!old){s.add({scope,id:match.id,match});added++;}else if(match.detail){const prior=old.match;const players=prior.players.map((p,i)=>({...p,stats:{...p.stats}}));let changed=false;for(let i=0;i<players.length;i++){const p=players[i]!,incoming=match.players[i];if(!incoming||incoming.name!==p.name)continue;const merged=mergeHistoryStats(p.stats,incoming.stats).stats;if(Object.keys(merged).length>Object.keys(p.stats).length){p.stats=merged;changed=true;}}if(changed){s.put({scope,id:match.id,match:{...prior,players,detail:true,detailDate:match.detailDate||prior.detailDate}});updated++;}else skipped++;}else skipped++;};}tx.oncomplete=()=>{notifyBridge();ok({added,updated,skipped});};tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);});}finally{db.close();}}
export async function removeBridgeHistory(scope:string,id:string){const db=await open();try{await new Promise<void>((ok,no)=>{const tx=db.transaction('matches','readwrite');tx.objectStore('matches').delete([scope,id]);tx.oncomplete=()=>{notifyBridge();ok();};tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);});}finally{db.close();}}

export async function listBridgeLinks(scope:string):Promise<Record<string,string>>{const db=await open();try{return await new Promise((ok,no)=>{const tx=db.transaction('links','readonly'),r=tx.objectStore('links').get(scope);r.onsuccess=()=>ok(Object.fromEntries((r.result?.entries||[]) as [string,string][]));r.onerror=()=>no(r.error);});}finally{db.close();}}
export async function saveBridgeLinks(scope:string,links:Record<string,string>){const db=await open();try{await new Promise<void>((ok,no)=>{const tx=db.transaction('links','readwrite');tx.objectStore('links').put({scope,entries:Object.entries(links).filter(([name,id])=>name&&id)});tx.oncomplete=()=>{notifyBridge();ok();};tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);});}finally{db.close();}}

/** Read only the signed-in owner's partitions (or the exact offline profile). */
export async function listBridgePartitions(owner:string|null|undefined,profile:string|null|undefined){
 const {bridgeScope,isBridgeScopeFor}=await import('./historyReadModel');
 const db=await open();try{
 const rows=await new Promise<RecordRow[]>((ok,no)=>{const tx=db.transaction('matches','readonly');const prefix=JSON.stringify([owner||'local']).slice(0,-1)+',';const key=owner?IDBKeyRange.bound(prefix,prefix+'\uffff'):bridgeScope(null,profile);const r=tx.objectStore('matches').index('scope').getAll(key);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
 const byScope=new Map<string,HistoryMatch[]>();for(const r of rows){if(!isBridgeScopeFor(r.scope,owner,profile))continue;const list=byScope.get(r.scope)||[];list.push(r.match);byScope.set(r.scope,list);}
 const linkRows=await new Promise<{scope:string;entries:[string,string][]}[]>((ok,no)=>{const tx=db.transaction('links','readonly');const prefix=JSON.stringify([owner||'local']).slice(0,-1)+',';const key=owner?IDBKeyRange.bound(prefix,prefix+'\\uffff'):bridgeScope(null,profile);const r=tx.objectStore('links').getAll(key);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
 const byLink=new Map<string,Record<string,string>>();
 for(const row of linkRows){if(!isBridgeScopeFor(row.scope,owner,profile))continue;byLink.set(row.scope,Object.fromEntries(row.entries||[]));if(!byScope.has(row.scope))byScope.set(row.scope,[]);}
 return [...byScope].map(([scope,matches])=>({scope,matches,links:byLink.get(scope)||{}}));
 }finally{db.close();}
}
export const BRIDGE_UPDATED='mss-bridge-history-updated';
function notifyBridge(){if(typeof window!=='undefined')window.dispatchEvent(new Event(BRIDGE_UPDATED));}

/** Add only absent links atomically, never overwrite a local edit from another tab. */
export async function addBridgeLinksIfAbsent(scope:string,links:Record<string,string>){
 const db=await open();try{return await new Promise<number>((ok,no)=>{
  const tx=db.transaction('links','readwrite'),s=tx.objectStore('links'),r=s.get(scope);let added=0;
  r.onsuccess=()=>{const entries=new Map<string,string>(r.result?.entries||[]);for(const [name,id] of Object.entries(links)){if(name&&id&&!entries.has(name)){entries.set(name,id);added++;}}if(added)s.put({scope,entries:[...entries]});};
  tx.oncomplete=()=>{if(added)notifyBridge();ok(added);};tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);
 });}finally{db.close();}
}
