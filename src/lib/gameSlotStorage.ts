import * as LZString from "lz-string";
import { getAccountScopeId, adoptLegacyLocalStorageKey, accountScopedLocalStorageKey } from "./accountScope";
import { stableLiveJSON } from "./historyLiveSyncPolicy";

// Only explicit gameplay stores: never mirror arbitrary localStorage/auth data.
export const GAME_SLOT_DOCUMENT = "game_slot_p9";
export const GAME_SLOT_EVENT = "mss:game-slot-p9";
export const GAME_SLOT_CONFLICT_EVENT = "mss:game-slot-conflict-p9";
export const GAME_SLOT_BYTES = 640 * 1024;
const exact = new Set(["babyfoot_state_v3","dc-petanque-active-v1","dc-petanque-config-v1","dc-pingpong-state","dc_dice_state_v1","mss_bobs27_active_match_v1","mss:tossit:draft:v132","dc_football_custom_presets_v1","mss:x01:quick-config:v1","msc.super_bull.last_config.v3"]);
// P10: explicit personal preferences and individually addressed FIT records.
const personalKeys = new Set(["mss-fit-user-preferences-v1","mss-fit-active-program-v2","mss-fit-perf-favorite-exercises-v1","p10:fit:rest","p10:awena:preferences","mss-running-race-goal-v1","mss-running-plan-v1"]);
const fitCollections = { session: "mss-fit-perf-sessions-v1", program: "mss-fit-custom-programs-v1" } as const;
export type FitCollectionKind = keyof typeof fitCollections;
const fitRecordKey = (kind:FitCollectionKind,id:string) => `p10:fit:${kind}:${encodeURIComponent(id)}`;
export function isPersonalSlotKey(key:string) {
  return personalKeys.has(key)||/^p10:fit:(session|program):[a-zA-Z0-9_.!~*'()%\-]{1,540}$/.test(key);
}
export function isGameSlotKey(key:string) {
  return isPersonalSlotKey(key)||exact.has(key)||/^dc_modecfg_[a-z0-9_]{1,100}$/.test(key)||/^dc_wave61_cfg_[a-z0-9_]{1,100}$/.test(key)||/^spider:[^\u0000-\u001f]{1,3500}$/.test(key);
}
const prefix=(owner:string)=>`mss_game_slot_p9:${encodeURIComponent(owner)}:`;
const keyFor=(owner:string,key:string)=>prefix(owner)+encodeURIComponent(key);
export type Slot={value:string|null;changedAt:number};
// Only the physical browser representation changes. Backup and cloud formats
// remain the original JSON envelope. Never truncate values or delete a key.
const PACKED_SLOT_PREFIX="mss-p9-lz1:";
function decodeSlotJson(raw:string):string {
  if(!raw.startsWith(PACKED_SLOT_PREFIX))return raw;
  const decoded=LZString.decompressFromUTF16(raw.slice(PACKED_SLOT_PREFIX.length));
  if(!decoded)throw Error("P9_PACKED_SLOT_UNREADABLE");
  return decoded;
}
function parseSlot(raw:string):Slot|null {
  const v=JSON.parse(decodeSlotJson(raw));
  return v&&(v.value===null||typeof v.value==="string")&&Number.isFinite(v.changedAt)?v:null;
}
function packSlotJson(raw:string):string {
  if(raw.length<512||raw.startsWith(PACKED_SLOT_PREFIX))return raw;
  try {
    const packed=PACKED_SLOT_PREFIX+LZString.compressToUTF16(raw);
    // Require a useful gain and byte-for-byte round trip before any write.
    if(packed.length+32<raw.length&&decodeSlotJson(packed)===raw)return packed;
  }catch{/* original JSON remains the fallback */}
  return raw;
}
export function isLocalStorageQuotaError(error:unknown):boolean {
  const e=error as {name?:string;message?:string;code?:number}|null;
  return e?.name==="QuotaExceededError"||e?.name==="NS_ERROR_DOM_QUOTA_REACHED"||e?.code===22||e?.code===1014||/quota/i.test(String(e?.message||""));
}
export function readGameSlot(owner:string,key:string):Slot|null {
  if(!isGameSlotKey(key))return null;
  try { const raw=localStorage.getItem(keyFor(owner,key));return raw?parseSlot(raw):null; }catch{return null;}
}
// Synchronous, strictly scoped compaction of existing valid slots. Each
// setItem replaces a single value atomically; failure leaves the old value.
export function compactGameSlotsForCurrentAccount():{compacted:number;savedChars:number} {
  const owner=getAccountScopeId();let compacted=0,savedChars=0;
  if(!owner)return {compacted,savedChars};
  try {
    for(const key of listGameSlots(owner)){
      if(getAccountScopeId()!==owner)break;
      const physical=keyFor(owner,key),raw=localStorage.getItem(physical);
      if(!raw||raw.startsWith(PACKED_SLOT_PREFIX))continue;
      try {
        if(!parseSlot(raw))continue;
        const packed=packSlotJson(raw);
        if(packed===raw||getAccountScopeId()!==owner||localStorage.getItem(physical)!==raw)continue;
        localStorage.setItem(physical,packed);
        if(localStorage.getItem(physical)===packed){compacted++;savedChars+=raw.length-packed.length;}
      }catch{/* no removal, no fallback overwrite */}
    }
  }catch{/* storage unavailable */}
  return {compacted,savedChars};
}
export function listGameSlots(owner:string):string[] {
  const p=prefix(owner), out:string[]=[];
  for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith(p)){try{const base=decodeURIComponent(k.slice(p.length));if(isGameSlotKey(base)&&readGameSlot(owner,base))out.push(base);}catch{}}}
  return out.sort();
}
export function canonicalSlot(slot:Slot|null):string|null {
  if(!slot)return null;
  if(slot.value===null)return JSON.stringify({value:null});
  // Only JSON object/array configurations and snapshots are portable.
  const v=JSON.parse(slot.value);
  if(!v||typeof v!=="object")throw Error("P9_INVALID_SLOT");
  return JSON.stringify({value:stableLiveJSON(v)});
}
export function storeGameSlot(owner:string,key:string,value:string|null,changedAt:number,remote=false) {
  if(getAccountScopeId()!==owner||!isGameSlotKey(key))return false;
  const physical=keyFor(owner,key),previousRaw=localStorage.getItem(physical);
  const old=readGameSlot(owner,key);
  if(previousRaw!==null&&!old)throw Error("P9_EXISTING_SLOT_UNREADABLE");
  if(old&&old.value===value)return true;
  const next={value,changedAt:Math.max(changedAt,(old?.changedAt??0)+1)};
  const packed=packSlotJson(JSON.stringify(next));
  try {localStorage.setItem(physical,packed);}
  catch(error){
    if(!isLocalStorageQuotaError(error))throw error;
    compactGameSlotsForCurrentAccount();
    if(getAccountScopeId()!==owner)return false;
    const current=readGameSlot(owner,key);
    if((old===null&&localStorage.getItem(physical)!==null)||(old!==null&&(!current||current.changedAt!==old.changedAt||current.value!==old.value)))throw Error("P9_LOCAL_SLOT_CHANGED");
    localStorage.setItem(physical,packed);
  }
  const confirmed=readGameSlot(owner,key);
  if(confirmed?.value!==value||confirmed.changedAt!==next.changedAt)throw Error("P9_LOCAL_WRITE_FAILED");
  window.dispatchEvent(new CustomEvent(GAME_SLOT_EVENT,{detail:{owner,key,remote}}));
  if(remote){
    if(isPersonalSlotKey(key)){
      const events = key.startsWith("p10:fit:session:")?["dc:fit-session-saved"]:key.startsWith("p10:fit:program:")||key==="mss-fit-active-program-v2"?["dc:fit-programs-changed","dc:multisport-agenda-changed"]:key==="mss-fit-user-preferences-v1"?["dc:fit-preferences-changed"]:key==="p10:awena:preferences"?["dc:awena-account-settings"]:key==="mss-fit-perf-favorite-exercises-v1"?["dc:fit-favorites-changed"]:key==="p10:fit:rest"?["dc:fit-rest-changed"]:["dc:multisport-agenda-changed"];
      for(const event of events)window.dispatchEvent(new Event(event));
    }
    // The existing home cards listen to these events; play/config routes are protected.
    window.dispatchEvent(new Event("storage"));
    if(key==="babyfoot_state_v3"&&value!==null)window.dispatchEvent(new CustomEvent("dc-babyfoot-state-updated",{detail:JSON.parse(value)}));
  }
  return true;
}
// Migrate the already-scoped legacy keys first, then the existing one-time
// legacy claim mechanism for unscoped data. A tombstone prevents re-adoption.
function localValue(key:string,legacyKey?:string):string|null {
  const owner=getAccountScopeId();
  if(!owner)return localStorage.getItem(legacyKey||key);
  const current=readGameSlot(owner,key);if(current)return current.value;
  let value:string|null=null;
  if(legacyKey)value=localStorage.getItem(legacyKey);
  else {
    adoptLegacyLocalStorageKey(key,owner);
    value=localStorage.getItem(accountScopedLocalStorageKey(key,owner));
  }
  if(value!==null){try{canonicalSlot({value,changedAt:0});storeGameSlot(owner,key,value,Date.now());}catch{/* leave original recoverable */}}
  return value;
}
export function getGameSlot(key:string,legacyKey?:string):string|null {
  if(!isGameSlotKey(key))return localStorage.getItem(key);
  return localValue(key,legacyKey);
}
export function setGameSlot(key:string,value:string,legacyKey?:string):void {
  const owner=getAccountScopeId();
  if(!owner||!isGameSlotKey(key)){localStorage.setItem(legacyKey||key,value);return;}
  storeGameSlot(owner,key,value,Date.now());
}
export function removeGameSlot(key:string,legacyKey?:string):void {
  const owner=getAccountScopeId();
  if(!owner||!isGameSlotKey(key)){localStorage.removeItem(legacyKey||key);return;}
  // Absence alone is not a deletion (initial empty effects in game pages).
  if(localValue(key,legacyKey)!==null)storeGameSlot(owner,key,null,Date.now());
}
export const gameStorage={getItem:getGameSlot,setItem:setGameSlot,removeItem:removeGameSlot};
export async function gameSlotId(key:string):Promise<string>{
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(key));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}

export function getLegacyGameSlot(key:string,legacy:string):string|null {
 const owner=getAccountScopeId();
 if(!owner)return localStorage.getItem(legacy);
 if(readGameSlot(owner,key))return null;
 adoptLegacyLocalStorageKey(legacy,owner);
 const raw=localStorage.getItem(accountScopedLocalStorageKey(legacy,owner));
 if(raw!==null){try{canonicalSlot({value:raw,changedAt:0});storeGameSlot(owner,key,raw,Date.now());}catch{}}
 return raw;
}

// Only this allowlist is adopted; device microphone/voice and audio output stay local.
export function portableAwenaSettings(raw:any){
 const result:Record<string,unknown>={};
 for(const k of ["enabled","voiceEnabled","autoSpeak"])if(typeof raw?.[k]==="boolean")result[k]=raw[k];
 if(["off","discreet","active","coach"].includes(raw?.interventionMode))result.interventionMode=raw.interventionMode;
 if(typeof raw?.rate==="number"&&Number.isFinite(raw.rate))result.rate=Math.max(.65,Math.min(1.45,raw.rate));
 if(typeof raw?.pitch==="number"&&Number.isFinite(raw.pitch))result.pitch=Math.max(.75,Math.min(1.25,raw.pitch));
 return result;
}
function legacyPersonalValue(key:string,owner:string){adoptLegacyLocalStorageKey(key,owner);return localStorage.getItem(accountScopedLocalStorageKey(key,owner));}
function adoptPersonalSettings(owner:string){
 for(const key of personalKeys){
   if(readGameSlot(owner,key))continue;
   if(key==="p10:awena:preferences"||key==="p10:fit:rest"){
     const legacy=key==="p10:awena:preferences"?"dc_awena_settings_v1":"mss-fit-perf-rest-seconds-v1";
     const raw=legacyPersonalValue(legacy,owner);if(raw===null)continue;
     try{const parsed=JSON.parse(raw);const value=key==="p10:awena:preferences"?portableAwenaSettings(parsed):{seconds:Number(parsed)};if(key==="p10:fit:rest"&&(!Number.isFinite((value as any).seconds)||(value as any).seconds<15||(value as any).seconds>600))continue;storeGameSlot(owner,key,JSON.stringify(value),Date.now());}catch{}
   }else getGameSlot(key);
 }
}
export function readPersonalSlot(key:string):string|null {
 const owner=getAccountScopeId();if(owner&&!readGameSlot(owner,key))adoptPersonalSettings(owner);
 return getGameSlot(key);
}
function recordId(row:any):string|null{
 if(!row||typeof row!=="object"||typeof row.id!=="string"||!row.id||row.id.length>180)return null;
 try{return encodeURIComponent(row.id).length<=540?row.id:null;}catch{return null;}
}
const fitImportMarker=(owner:string,kind:FitCollectionKind)=>accountScopedLocalStorageKey(`p10-fit-imported:${kind}`,owner);
function adoptFitCollection(owner:string,kind:FitCollectionKind){
 if(getAccountScopeId()!==owner)return;
 const legacy=fitCollections[kind], marker=fitImportMarker(owner,kind);
 if(localStorage.getItem(marker)==="1")return;
 const raw=legacyPersonalValue(legacy,owner);
 if(raw!==null){
   const rows=JSON.parse(raw);if(!Array.isArray(rows))return;
   let invalid=false;
   for(const row of rows){const id=recordId(row);if(!id){invalid=true;continue;}const key=fitRecordKey(kind,id);if(!readGameSlot(owner,key))storeGameSlot(owner,key,JSON.stringify(row),Date.now());}
   if(invalid)return;
 }
 localStorage.setItem(marker,"1");
}
export function readFitRecords<T>(kind:FitCollectionKind):T[]{
 const owner=getAccountScopeId();if(!owner){try{const rows=JSON.parse(localStorage.getItem(fitCollections[kind])||"[]");return Array.isArray(rows)?rows:[];}catch{return [];}}
 try{adoptFitCollection(owner,kind);}catch{/* partial migration: legacy is still readable */}
 const prefix=`p10:fit:${kind}:`,rows:T[]=[];
 for(const key of listGameSlots(owner)){if(!key.startsWith(prefix))continue;const raw=readGameSlot(owner,key)?.value;if(raw===null||raw===undefined)continue;try{const row=JSON.parse(raw);if(recordId(row)&&fitRecordKey(kind,row.id)===key)rows.push(row);}catch{}}
 // If quota/legacy corruption prevented full adoption, keep valid unmigrated rows visible.
 try{if(localStorage.getItem(fitImportMarker(owner,kind))!=="1"){
   const legacy=JSON.parse(legacyPersonalValue(fitCollections[kind],owner)||"[]");
   if(Array.isArray(legacy))for(const row of legacy){const id=recordId(row);if(id&&!readGameSlot(owner,fitRecordKey(kind,id)))rows.push(row);}
 }}catch{}
 return rows;
}
export function upsertFitRecord<T extends {id:string}>(kind:FitCollectionKind,row:T){
 const owner=getAccountScopeId();if(!owner){const rows=readFitRecords<T>(kind).filter(item=>item.id!==row.id);localStorage.setItem(fitCollections[kind],JSON.stringify(kind==="session"?[row,...rows].slice(0,250):[...rows,row].slice(-40)));return;}
 try{adoptFitCollection(owner,kind);}catch{/* leave the old collection untouched */}
 const id=recordId(row);if(!id)throw Error("P10_INVALID_FIT_ID");
 const key=fitRecordKey(kind,id),old=readGameSlot(owner,key);
 if(old&&old.value!==null&&stableLiveJSON(JSON.parse(old.value))===stableLiveJSON(row))return;
 storeGameSlot(owner,key,JSON.stringify(row),Date.now());
}
export function saveFitRecords<T extends {id:string}>(kind:FitCollectionKind,rows:T[]){
 const owner=getAccountScopeId();if(!owner){localStorage.setItem(fitCollections[kind],JSON.stringify(kind==="session"?rows.slice(0,250):rows.slice(-40)));return;}
 // No implicit deletion when a stale view sends an incomplete collection.
 for(const row of rows)upsertFitRecord(kind,row);
}
export function deleteFitRecord(kind:FitCollectionKind,id:string){
 const owner=getAccountScopeId();if(!owner){localStorage.setItem(fitCollections[kind],JSON.stringify(readFitRecords<{id:string}>(kind).filter(row=>row.id!==id)));return;}
 adoptFitCollection(owner,kind);const key=fitRecordKey(kind,id);if(isPersonalSlotKey(key))storeGameSlot(owner,key,null,Date.now());
}

// Import existing durable stores before any remote data can replace them.
export function adoptExistingGameSlots(owner:string):void {
 if(getAccountScopeId()!==owner)return;
 adoptPersonalSettings(owner);for(const kind of ["session","program"] as const){try{adoptFitCollection(owner,kind);}catch{ /* retain legacy on failure */ }}
 const keys=Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)||"");
 const scoped=accountScopedLocalStorageKey("",owner), spider=`dc_spider_autosave_v1:${encodeURIComponent(owner)}:`;
 for(const k of keys){
  const base=k.startsWith(scoped)?k.slice(scoped.length):k;
  if(isGameSlotKey(base)&&!isPersonalSlotKey(base)&&!base.startsWith("spider:")&&base!=="mss:tossit:draft:v132")getGameSlot(base);
  if(k===`mss:tossit:draft:v132:${owner}`)getGameSlot("mss:tossit:draft:v132",k);
  if(k.startsWith(spider))try{
   const tail=k.slice(spider.length),i=tail.indexOf(":"),signature=decodeURIComponent(tail.slice(i+1));
   if(i>0&&JSON.parse(localStorage.getItem(k)||"null")?.signature===signature)getGameSlot(`spider:${tail.slice(0,i)}:${signature}`,k);
  }catch{}
 }
 getLegacyGameSlot("babyfoot_state_v3","babyfoot_state_v2");
 getLegacyGameSlot("dc-petanque-active-v1","dc-petanque-game-v1");
}
export function isGameSlotBackupKey(key:string){return key.startsWith("mss_game_slot_p9:");}
export function exportGameSlotBackup():Record<string,string>{
 const owner=getAccountScopeId(),out:Record<string,string>={};if(!owner)return out;
 for(const key of listGameSlots(owner)){const slot=readGameSlot(owner,key);if(slot)out[keyFor(owner,key)]=JSON.stringify(slot);}
 return out;
}
export function restoreGameSlotBackup(key:string,raw:string):boolean {
 const owner=getAccountScopeId();if(!owner||!key.startsWith(prefix(owner)))return false;
 try{const base=decodeURIComponent(key.slice(prefix(owner).length)),slot=JSON.parse(raw),old=readGameSlot(owner,base);
  if(!isGameSlotKey(base)||!Number.isSafeInteger(slot?.changedAt)||slot.changedAt<=0||!(slot.value===null||typeof slot.value==="string")||old&&slot.changedAt<=old.changedAt)return false;
  canonicalSlot(slot);
  return storeGameSlot(owner,base,slot.value,slot.changedAt);
 }catch(error){
  // Retain original slot and archive; a quota error is not an outdated backup.
  console.warn("[p9-slot-restore] Slot non restauré",key,error instanceof Error?error.name:"storage error");
  return false;
 }
}
