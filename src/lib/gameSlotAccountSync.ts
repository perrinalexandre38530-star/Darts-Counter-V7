import { adoptExistingGameSlots, canonicalSlot, gameSlotId, readGameSlot, listGameSlots, storeGameSlot, isGameSlotKey, GAME_SLOT_BYTES, GAME_SLOT_CONFLICT_EVENT, GAME_SLOT_EVENT } from "./gameSlotStorage";
export type SlotRow={document_id:string;payload:{key:string;value:string|null};client_updated_at:number;updated_at:string;deleted_at?:string|null};
export type SlotTransport={index():Promise<{document_id:string;client_updated_at:number}[]>;read(id:string):Promise<SlotRow|null>;write(id:string,payload:SlotRow['payload'],previous:SlotRow|null):Promise<SlotRow>};
type Conflict={key:string;local:string|null;remote:string|null;revision:number;localTime:number;remoteTime:number};
const conflicts=new Map<string,Conflict>(),choices=new Map<string,Conflict&{choice:"local"|"remote"}>();
const ck=(owner:string,key:string)=>JSON.stringify([owner,key]);
function announce(){window.dispatchEvent(new Event(GAME_SLOT_CONFLICT_EVENT));}
export function listGameSlotConflicts(owner:string|null){return [...conflicts].filter(([k])=>owner&&JSON.parse(k)[0]===owner).map(([,v])=>({key:v.key,localTime:v.localTime,remoteTime:v.remoteTime}));}
export function chooseGameSlotConflict(owner:string,key:string,choice:"local"|"remote"){
 const k=ck(owner,key),c=conflicts.get(k);if(!c)return;choices.set(k,{...c,choice});window.dispatchEvent(new CustomEvent(GAME_SLOT_EVENT,{detail:{owner,key,remote:false}}));
}
export function decideSlot(local:string|null,remote:string|null,base:string|null,hasBase:boolean):"none"|"push"|"pull"|"conflict" {
 if(local===remote)return "none";
 if(local===null)return remote===null?"none":"pull";
 if(remote===null)return hasBase?"conflict":"push";
 if(hasBase&&local===base)return "pull";
 if(hasBase&&remote===base)return "push";
 return "conflict";
}
export function createGameSlotSync(owner:string,transport:SlotTransport,allowed:()=>boolean,applyAllowed:()=>boolean,status:(key:string,state:string,error?:string)=>void){
 let stopped=false,migrated=false,cycle:Promise<void>|null=null;
 const migrate=()=>{if(!migrated){adoptExistingGameSlots(owner);migrated=true;}};
 const running=new Map<string,Promise<void>>(), seen=new Map<string,{revision:number;raw:string|null;key:string}>(), retry=new Map<string,number>();
 const ok=()=>!stopped&&allowed();
 const ackKey=(id:string)=>`mss_game_slot_ack_p9:${encodeURIComponent(owner)}:${id}`;
 async function hash(raw:string|null){return raw===null?null:gameSlotId(raw);}
 function syncId(id:string,keyHint?:string,revisionHint?:number):Promise<void>{
  if(!ok()||!/^[a-f0-9]{64}$/.test(id)||Date.now()<(retry.get(id)||0))return Promise.resolve();
  if(running.has(id))return running.get(id)!;
  const task=(async()=>{
   migrate();
   if(keyHint&&await gameSlotId(keyHint)!==id)throw Error("P9_KEY_MISMATCH");
   const cache=seen.get(id);
   if(cache&&revisionHint===cache.revision&&canonicalSlot(readGameSlot(owner,keyHint||cache.key))===cache.raw)return;
   const row=await transport.read(id);if(!ok())return;
   const key=row?.payload?.key??keyHint;
   if(!key||!isGameSlotKey(key)||await gameSlotId(key)!==id||!ok())return;
   if(row&&(row.deleted_at||row.document_id!==id||!Number.isSafeInteger(Number(row.client_updated_at))||row.client_updated_at<=0||!(row.payload.value===null||typeof row.payload.value==="string")))throw Error("P9_INVALID_REMOTE");
   const localSlot=readGameSlot(owner,key),local=canonicalSlot(localSlot),remote=row?canonicalSlot({value:row.payload.value,changedAt:0}):null;
   if(row&&remote!==JSON.stringify({value:row.payload.value}))throw Error("P9_NONCANONICAL_REMOTE");
   const lh=await hash(local),rh=await hash(remote);if(!ok())return;
   let ack:any=null;try{ack=JSON.parse(localStorage.getItem(ackKey(id))||"null");}catch{}
   const revision=Number(row?.client_updated_at||0), k=ck(owner,key);
   let decision=decideSlot(lh,rh,ack?.digest??null,!!ack);
   if(ack&&row&&revision<Number(ack.revision))decision="conflict";
   if(decision==="push"&&ack&&localSlot&&localSlot.changedAt<=Number(ack.localTime||0))decision="conflict";
   const choice=choices.get(k);
   if(choice&&choice.local===local&&choice.remote===remote&&choice.revision===revision&&choice.localTime===Number(localSlot?.changedAt||0)&&local!==null&&(choice.choice==="local"||remote!==null)){decision=choice.choice==="local"?"push":"pull";}else if(choice)choices.delete(k);
   if(decision==="conflict"){
    conflicts.set(k,{key,local,remote,revision,localTime:Number(localSlot?.changedAt||0),remoteTime:revision});announce();status(key,"conflict");return;
   }
   if(!ok()||canonicalSlot(readGameSlot(owner,key))!==local)return;
   let result=row, value=remote;
   if(decision==="push"){
    if(local===null)return;const payload={key,value:JSON.parse(local).value};
    if(new TextEncoder().encode(JSON.stringify(payload)).length+512>GAME_SLOT_BYTES)throw Error("MSS_GAME_SLOT_ITEM_QUOTA");
    result=await transport.write(id,payload,row);value=local;
    if(result.payload.key!==key||JSON.stringify({value:result.payload.value})!==value||result.client_updated_at<=revision)throw Error("P9_WRITE_UNCONFIRMED");
   }else if(decision==="pull"){
    if(!applyAllowed()||!ok()||!row||remote===null||canonicalSlot(readGameSlot(owner,key))!==local){status(key,"pending");return;}
    if(!storeGameSlot(owner,key,row.payload.value,Date.now(),true))return;
   }
   if(!ok()||value===null||!result)return;
   choices.delete(k);
   const digest=await hash(value);if(!ok())return;
   const after=readGameSlot(owner,key);
   localStorage.setItem(ackKey(id),JSON.stringify({digest,revision:result.client_updated_at,localTime:canonicalSlot(after)===value?after?.changedAt||0:localSlot?.changedAt||0}));
   if(canonicalSlot(after)===value){seen.set(id,{revision:result.client_updated_at,raw:value,key});if(conflicts.delete(k))announce();status(key,"synced");}
   else status(key,"pending");
  })().catch(e=>{if(ok()){retry.set(id,Date.now()+(/QUOTA/i.test(String(e?.message||e))?300000:20000));status(keyHint||id,"pending",String(e?.message||e));console.warn("[p9-game-slot]",e?.message||e);}}).finally(()=>running.delete(id));
  running.set(id,task);return task;
 }
 async function sync(key:string){if(ok()&&isGameSlotKey(key)){const id=await gameSlotId(key);if(ok())await syncId(id,key);}}
 function all(){if(!ok())return Promise.resolve();if(cycle)return cycle;
  cycle=(async()=>{migrate();const index=await transport.index();if(!ok())return;const local=new Map<string,string>();for(const key of listGameSlots(owner)){if(!ok())return;local.set(await gameSlotId(key),key);}const remote=new Map(index.map(r=>[r.document_id,r.client_updated_at]));for(const id of new Set([...local.keys(),...remote.keys()])){if(!ok())return;await syncId(id,local.get(id),remote.get(id)??0);}if(ok())status("index","observed");})().catch(e=>{if(ok())status("index","pending",String(e?.message||e));console.warn("[p9-slot-index]",e?.message||e);}).finally(()=>{cycle=null;});return cycle;
 }
 return {sync,syncId,all,stop(){stopped=true;seen.clear();retry.clear();for(const k of conflicts.keys())if(JSON.parse(k)[0]===owner){conflicts.delete(k);choices.delete(k);}announce();}};
}
