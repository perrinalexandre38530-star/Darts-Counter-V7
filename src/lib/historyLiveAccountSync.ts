import { LIVE_HISTORY_EVENT, LIVE_MAX_BYTES, liveDecision, liveRecord, stableLiveJSON } from "./historyLiveSyncPolicy";
export type LiveLocal = { raw: string|null; headerTime: number|null; signature: string|null; closed: boolean };
export type LiveRemote = { payload: { value: string }; client_updated_at: number; updated_at: string; deleted_at?: string|null };
export type LiveTransport = {
  local(id: string): Promise<LiveLocal>;
  read(id: string): Promise<LiveRemote|null>;
  closed(id: string): Promise<boolean>;
  write(id: string, value: string, previous: LiveRemote|null): Promise<LiveRemote>;
  apply(id: string, value: string, previous: LiveLocal): Promise<boolean>;
};
export const LIVE_CONFLICT_EVENT="mss:history-live-conflict";
type Conflict={local:string|null;remote:string|null;revision:number};
const conflicts=new Map<string,Conflict>(),choices=new Map<string,Conflict & {choice:"local"|"remote"}>();
const conflictKey=(owner:string,id:string)=>JSON.stringify([owner,id]);
function announce(owner:string,id:string){try{window.dispatchEvent(new CustomEvent(LIVE_CONFLICT_EVENT,{detail:{owner,id}}));}catch{}}
export function getHistoryLiveConflict(owner:string|null,id:string){
  const c=owner?conflicts.get(conflictKey(owner,id)):null;
  if(!c)return null;
  const describe=(raw:string|null)=>{if(!raw)return null;const v=JSON.parse(raw);return {time:Number(v.updatedAt),darts:v.resume?.totalDarts??v.summary?.darts};};
  return {local:describe(c.local),remote:describe(c.remote)};
}
export function listHistoryLiveConflicts(owner:string|null){
  if(!owner)return [];
  return [...conflicts.keys()].map(k=>JSON.parse(k) as [string,string]).filter(([uid])=>uid===owner).map(([,id])=>({id,...getHistoryLiveConflict(owner,id)!}));
}
export function chooseHistoryLiveConflict(owner:string,id:string,choice:"local"|"remote"){
  const k=conflictKey(owner,id),c=conflicts.get(k);
  if(!c||!c.local||!c.remote)return;
  choices.set(k,{...c,choice});
  try{window.dispatchEvent(new CustomEvent(LIVE_HISTORY_EVENT,{detail:{id,owner}}));}catch{}
}
async function digest(raw: string|null): Promise<string> {
  if(raw===null)return "";
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}
export function createHistoryLiveSync(owner: string, transport: LiveTransport, allowed: ()=>boolean, status: (id:string,state:string,error?:string)=>void) {
  const inFlight=new Map<string,Promise<boolean>>(), seen=new Map<string,{raw:string|null;revision:number}>(), retry=new Map<string,number>();
  const key=(id:string)=>`mss_history_live_p8b:${encodeURIComponent(owner)}:${encodeURIComponent(id)}`;
  let stopped=false;
  const ok=()=>!stopped&&allowed();
  function sync(id:string, revisionHint?:number):Promise<boolean> {
    if(!ok()||!id||id.length>180||Date.now()<(retry.get(id)||0))return Promise.resolve(false);
    if(inFlight.has(id))return inFlight.get(id)!;
    const task=(async()=>{
      const local=await transport.local(id);if(!ok())return false;
      if(local.closed){const k=conflictKey(owner,id);if(conflicts.delete(k))announce(owner,id);choices.delete(k);return true;}
      const cache=seen.get(id);
      if(cache&&revisionHint!==undefined&&cache.revision===revisionHint&&cache.raw===local.raw)return true;
      const row=await transport.read(id);if(!ok())return false;
      if(await transport.closed(id)||!ok()){if(ok()){const k=conflictKey(owner,id);if(conflicts.delete(k))announce(owner,id);choices.delete(k);}return false;}
      const remote=row?.payload?.value??null;
      if(row&&(row.deleted_at||typeof remote!=="string"||!Number.isSafeInteger(Number(row.client_updated_at))))throw Error("P8B_INVALID_REMOTE");
      if(remote!==null){const parsed=JSON.parse(remote);if(parsed.id!==id||stableLiveJSON(liveRecord(parsed))!==remote)throw Error("P8B_INVALID_SNAPSHOT");}
      if(local.raw===null&&remote===null){seen.set(id,{raw:null,revision:0});return true;}
      const ld=await digest(local.raw),rd=await digest(remote);
      let ack:{digest:string;time:number;revision:number}|null=null;
      try{ack=JSON.parse(localStorage.getItem(key(id))||"null");}catch{}
      if(!ok())return false;
      let decision=liveDecision(local.raw,remote,ack?.digest||null,ld,rd);
      // A restored older snapshot must not overwrite an acknowledged newer one.
      if(decision==="push"&&ack&&local.raw&&Number(JSON.parse(local.raw).updatedAt)<=ack.time)decision="conflict";
      if(decision==="pull"&&row&&ack&&Number(row.client_updated_at)<ack.revision)decision="conflict";
      const k=conflictKey(owner,id),choice=choices.get(k),revision=Number(row?.client_updated_at||0);
      if(choice)choices.delete(k);
      if(decision==="conflict"&&choice&&choice.local===local.raw&&choice.remote===remote&&choice.revision===revision&&local.raw&&remote)decision=choice.choice==="local"?"push":"pull";
      if(decision==="conflict"){conflicts.set(k,{local:local.raw,remote,revision});announce(owner,id);status(id,"conflict");return false;}
      let result=row, value=remote;
      if(decision==="push"){
        if(!local.raw||new TextEncoder().encode(JSON.stringify({value:local.raw})).length>LIVE_MAX_BYTES)throw Error("MSS_LIVE_ITEM_QUOTA");
        if(!ok())return false;
        result=await transport.write(id,local.raw,row);value=local.raw;
        if(result.payload?.value!==value||Number(result.client_updated_at)<=Number(row?.client_updated_at||0))throw Error("P8B_WRITE_UNCONFIRMED");
      }else if(decision==="pull"){
        if(!remote||!ok())return false;
        if(!await transport.apply(id,remote,local)){status(id,"pending");return false;}
      }
      if(!ok()||value===null||!result)return false;
      const hash=await digest(value);if(!ok())return false;
      localStorage.setItem(key(id),JSON.stringify({digest:hash,time:Number(JSON.parse(value).updatedAt),revision:Number(result.client_updated_at)}));
      const after=await transport.local(id);if(!ok())return false;
      const equal=after.raw===value;
      if(conflicts.delete(k))announce(owner,id);
      if(equal)seen.set(id,{raw:value,revision:Number(result.client_updated_at)});
      status(id,equal?"synced":"pending");return equal;
    })().catch(error=>{if(ok()){retry.set(id,Date.now()+(/QUOTA/i.test(String(error?.message||error))?300000:20000));status(id,"pending",String(error?.message||error));console.warn("[p8b-history-live]",id,error?.message||error);}return false;}).finally(()=>inFlight.delete(id));
    inFlight.set(id,task);return task;
  }
  return {sync,stop(){stopped=true;seen.clear();retry.clear();for(const k of conflicts.keys())if(JSON.parse(k)[0]===owner){conflicts.delete(k);choices.delete(k);announce(owner,JSON.parse(k)[1]);}}};
}
