import { getAccountScopeId, adoptLegacyLocalStorageKey, accountScopedLocalStorageKey } from "./accountScope";
import { stableLiveJSON } from "./historyLiveSyncPolicy";

// Only explicit gameplay stores: never mirror arbitrary localStorage/auth data.
export const GAME_SLOT_DOCUMENT = "game_slot_p9";
export const GAME_SLOT_EVENT = "mss:game-slot-p9";
export const GAME_SLOT_CONFLICT_EVENT = "mss:game-slot-conflict-p9";
export const GAME_SLOT_BYTES = 640 * 1024;
const exact = new Set(["babyfoot_state_v3","dc-petanque-active-v1","dc-petanque-config-v1","dc-pingpong-state","dc_dice_state_v1","mss_bobs27_active_match_v1","mss:tossit:draft:v132","dc_football_custom_presets_v1","mss:x01:quick-config:v1","msc.super_bull.last_config.v3"]);
export function isGameSlotKey(key:string) {
  return exact.has(key)||/^dc_modecfg_[a-z0-9_]{1,100}$/.test(key)||/^dc_wave61_cfg_[a-z0-9_]{1,100}$/.test(key)||/^spider:[^\u0000-\u001f]{1,3500}$/.test(key);
}
const prefix=(owner:string)=>`mss_game_slot_p9:${encodeURIComponent(owner)}:`;
const keyFor=(owner:string,key:string)=>prefix(owner)+encodeURIComponent(key);
export type Slot={value:string|null;changedAt:number};
export function readGameSlot(owner:string,key:string):Slot|null {
  if(!isGameSlotKey(key))return null;
  try { const raw=localStorage.getItem(keyFor(owner,key)); if(!raw)return null;const v=JSON.parse(raw);return (v.value===null||typeof v.value==="string")&&Number.isFinite(v.changedAt)?v:null; }catch{return null;}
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
  const old=readGameSlot(owner,key);
  if(old&&old.value===value)return true;
  const next={value,changedAt:Math.max(changedAt,(old?.changedAt??0)+1)};
  localStorage.setItem(keyFor(owner,key),JSON.stringify(next));
  if(readGameSlot(owner,key)?.value!==value)throw Error("P9_LOCAL_WRITE_FAILED");
  window.dispatchEvent(new CustomEvent(GAME_SLOT_EVENT,{detail:{owner,key,remote}}));
  if(remote){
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

// Import existing durable stores before any remote data can replace them.
export function adoptExistingGameSlots(owner:string):void {
 if(getAccountScopeId()!==owner)return;
 const keys=Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)||"");
 const scoped=accountScopedLocalStorageKey("",owner), spider=`dc_spider_autosave_v1:${encodeURIComponent(owner)}:`;
 for(const k of keys){
  const base=k.startsWith(scoped)?k.slice(scoped.length):k;
  if(isGameSlotKey(base)&&!base.startsWith("spider:")&&base!=="mss:tossit:draft:v132")getGameSlot(base);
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
 }catch{return false;}
}
