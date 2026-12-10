import { DARTS_DRAFT_MODES, DARTS_DRAFT_CHANGE_EVENT, DARTS_DRAFT_SYNC_EVENT, readDartsDraftSyncValue, applyDartsDraftSyncValue, parseDartsDraftSyncValue, dartsDraftIdentity, isDartsDraftPlaying, type DartsDraftMode } from "./dartsMatchDrafts";
import { decideDraftSync, type DraftAck } from "./dartsDraftSyncPolicy";
export const DARTS_DRAFT_DOCUMENT = "darts_resume_p8";
const MAX_BYTES=640*1024;
const key=(owner:string,mode:DartsDraftMode)=>`mss_draft_p8_ack:${encodeURIComponent(owner)}:${mode}`;
const conflicts=new Map<string,{local:string|null;remote:string|null;revision:number}>();
const choices=new Map<string,{local:string|null;remote:string|null;revision:number;choice:"local"|"remote"}>();
const state=new Map<string,string>();
function publish(owner:string,mode:DartsDraftMode,value:string,error?:string) { state.set(key(owner,mode),value); try { window.dispatchEvent(new CustomEvent(DARTS_DRAFT_SYNC_EVENT,{detail:{scope:owner,mode,state:value,error}})); } catch {} }
export function getDartsDraftSyncState(owner:string|null,mode:DartsDraftMode):string { return owner?state.get(key(owner,mode))||"": ""; }
export function getDartsDraftConflict(owner:string,mode:DartsDraftMode) {
  const c=conflicts.get(key(owner,mode)); if(!c)return null;
  const describe=(raw:string|null)=>{if(raw===null)return null;const v=parseDartsDraftSyncValue(raw,mode);return {id:dartsDraftIdentity(v),time:Number(v.savedAt||v.deletedAt),deleted:!!v.deletedAt};};
  return {local:describe(c.local),remote:describe(c.remote)};
}
export function chooseDartsDraftConflict(owner:string,mode:DartsDraftMode,choice:"local"|"remote"):void {
  const c=conflicts.get(key(owner,mode)); if(!c || (choice==="local"?c.local:c.remote)===null) return;
  choices.set(key(owner,mode),{...c,choice});
  try { window.dispatchEvent(new CustomEvent(DARTS_DRAFT_CHANGE_EVENT,{detail:{scope:owner,mode,remote:false}})); } catch {}
}
const digest=async(raw:string|null)=>raw===null?"":Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw)))).map(x=>x.toString(16).padStart(2,"0")).join("");
const time=(raw:string|null,mode:DartsDraftMode)=>{if(raw===null)return 0;const v=parseDartsDraftSyncValue(raw,mode);return Number(v.deletedAt||v.savedAt);};
function readAck(owner:string,mode:DartsDraftMode):DraftAck|null { const raw=localStorage.getItem(key(owner,mode)); if(!raw)return null; const a=JSON.parse(raw); if(!a || typeof a.digest!=="string" || !Number.isSafeInteger(a.revision) || !Number.isSafeInteger(a.time)) throw new Error("P8_INVALID_ACK");return a; }
type Row={owner_user_id:string;document_type:string;document_id:string;payload:{value:string};client_updated_at:number;updated_at:string;deleted_at?:string|null};
export type DraftTransport={closed?:(id:string)=>Promise<boolean>;read:(mode:DartsDraftMode)=>Promise<Row|null>;write:(mode:DartsDraftMode,raw:string,previous:Row|null)=>Promise<Row>};
// One in-flight operation per mode, with throttled retries. No new websocket or polling loop.
export function createDartsDraftAccountSync(owner:string,transport:DraftTransport,current:()=>boolean) {
  let stopped=false; const inFlight=new Map<DartsDraftMode,Promise<boolean>>(); const retry=new Map<DartsDraftMode,number>(); const seen=new Map<DartsDraftMode,{raw:string|null;revision:number}>();
  const allowed=()=>!stopped && current();
  const sync=(mode:DartsDraftMode):Promise<boolean>=>{
    if(!allowed() || !DARTS_DRAFT_MODES.includes(mode) || Date.now()<(retry.get(mode)||0))return Promise.resolve(false);
    const pending=inFlight.get(mode);if(pending)return pending;
    const job=(async()=>{
      const row=await transport.read(mode); if(!allowed())return false;
      if(row&&(row.owner_user_id!==owner||row.document_type!==DARTS_DRAFT_DOCUMENT||row.document_id!==mode||row.deleted_at||!Number.isSafeInteger(Number(row.client_updated_at))||Number(row.client_updated_at)<=0||typeof row.payload?.value!=="string"))throw new Error("P8_INVALID_REMOTE");
      const remote=row?.payload.value??null, local=readDartsDraftSyncValue(mode,owner), base=readAck(owner,mode);
      const revision=Number(row?.client_updated_at||0), localTime=time(local,mode), remoteTime=time(remote,mode);
      const [ld,rd]=await Promise.all([digest(local),digest(remote)]); if(!allowed()||readDartsDraftSyncValue(mode,owner)!==local)return false;
      let decision=decideDraftSync(local,remote,base,localTime,ld,rd,revision);
      const k=key(owner,mode), choice=choices.get(k);choices.delete(k);
      if(decision==="conflict" && choice && choice.local===local && choice.remote===remote && choice.revision===revision)decision=choice.choice==="local"?"push":"pull";
      if(decision==="conflict") { conflicts.set(k,{local,remote,revision});publish(owner,mode,"conflict");return false; }
      if(decision==="pull" && isDartsDraftPlaying(mode,owner)) { publish(owner,mode,"pending");return false; }
      // P6 may have committed the final result before another device received the draft deletion.
      // Verify a live remote snapshot before restoring it, never on every local visit.
      let closedMarker:string|null=null;
      if(decision==="pull" && remote!==null && transport.closed) {
        const v=parseDartsDraftSyncValue(remote,mode), id=dartsDraftIdentity(v);
        if(!v.deletedAt && id && await transport.closed(id))closedMarker=JSON.stringify({version:1,mode,deletedAt:Math.max(Date.now(),remoteTime+1),matchId:id});
        if(!allowed()||readDartsDraftSyncValue(mode,owner)!==local||isDartsDraftPlaying(mode,owner))return false;
      }
      let acknowledged=remote, acknowledgedDigest=rd, acknowledgedTime=remoteTime, acknowledgedRevision=revision;
      if(decision==="push") {
        if(local===null || new TextEncoder().encode(JSON.stringify({value:local})).length>MAX_BYTES)throw new Error("MSS_DRAFT_ITEM_QUOTA");
        const result=await transport.write(mode,local,row);
        if(!allowed())return false;
        if(result.payload?.value!==local || Number(result.client_updated_at)<=revision)throw new Error("P8_WRITE_NOT_CONFIRMED");
        acknowledged=local;acknowledgedDigest=ld;acknowledgedTime=localTime;acknowledgedRevision=Number(result.client_updated_at);
      }
      if(closedMarker!==null) {
        const result=await transport.write(mode,closedMarker,row);
        if(!allowed()||result.payload?.value!==closedMarker||Number(result.client_updated_at)<=revision)return false;
        acknowledged=closedMarker; acknowledgedDigest=await digest(closedMarker); acknowledgedTime=time(closedMarker,mode); acknowledgedRevision=Number(result.client_updated_at);
      }
      if(!allowed())return false;
      // A local edit made while writing is still dirty. Persist only the actual acknowledged base.
      if(decision==="pull" && (acknowledged===null||!applyDartsDraftSyncValue(mode,owner,local,acknowledged)))return false;
      if(acknowledged!==null)localStorage.setItem(k,JSON.stringify({digest:acknowledgedDigest,time:acknowledgedTime,revision:acknowledgedRevision}));
      conflicts.delete(k);
      const equal=readDartsDraftSyncValue(mode,owner)===acknowledged;
      if(equal)seen.set(mode,{raw:acknowledged,revision:acknowledgedRevision});
      publish(owner,mode,equal?"synced":"pending"); return equal;
    })().catch(error=>{ if(allowed()){retry.set(mode,Date.now()+(/QUOTA/i.test(String(error?.message||error))?300000:20000));publish(owner,mode,"pending",String(error?.message||error));console.warn("[p8-draft-sync]",mode,error?.message||error);}return false; }).finally(()=>inFlight.delete(mode));
    inFlight.set(mode,job);return job;
  };
  return {sync, needsSync(mode:DartsDraftMode,revision:number){ try {const old=seen.get(mode); return !old||old.revision!==revision||old.raw!==readDartsDraftSyncValue(mode,owner);}catch{return true;}}, async all(){if(!allowed())return false;let ok=true;for(const m of DARTS_DRAFT_MODES)if(!await sync(m))ok=false;return ok;},stop(){stopped=true;for(const m of DARTS_DRAFT_MODES){const k=key(owner,m);state.delete(k);conflicts.delete(k);choices.delete(k);}}};
}
