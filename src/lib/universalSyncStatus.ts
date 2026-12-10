// P11: observation only. No account data, payload, network request or persistent log.
export const UNIVERSAL_SYNC_EVENT = 'mss:universal-sync-status-p11';
export const UNIVERSAL_SYNC_REQUEST = 'mss:universal-sync-request-p11';
export type SyncSignal = {state:string; at:number; lastSuccessAt?:number; count?:number; error?:string; retryAt?:number};
const MAX_SIGNALS = 600;
const signals = new Map<string,SyncSignal>();
let owner = '';
let overflow = false;
export function beginUniversalSync(uid:string) { owner=uid; signals.clear(); overflow=false; notify(); }
export function endUniversalSync(uid:string) { if(owner===uid){owner='';signals.clear();overflow=false;notify();} }
function notify(){if(typeof window!=='undefined') window.dispatchEvent(new Event(UNIVERSAL_SYNC_EVENT));}
export function signalUniversalSync(uid:string, group:string, item:string, input:Omit<SyncSignal,'at'>) {
 if(!uid||owner!==uid||!group)return;
 const key=JSON.stringify([group,item]);
 if(!signals.has(key)&&signals.size>=MAX_SIGNALS){overflow=true;const first=signals.keys().next();if(!first.done)signals.delete(first.value);}
 const at=Date.now();
 signals.set(key,{...input,at,lastSuccessAt:input.state==='synced'?at:signals.get(key)?.lastSuccessAt}); notify();
}
export function recordAccountSignal(uid:string,d:any){
 const state=String(d.state||'');
 const action=String(d.action||'');
 const type=String(d.type||'');
 let group=type;
 if(type==='game_slot_p9')group=/^(p10:|mss-fit-|mss-running-)/.test(String(d.id||''))?'personal':'games';
 if(type==='history_resume_p8b')group='live';
 if(!group){if(action.includes('history')||state==='history-pending')group='history_match';else if(action.includes('p7'))group='stats_sources';else {const match=action.match(/(?:^|:)(local_profiles|bots|teams|dart_sets|avatar_gallery|organization_workspace)(?:$|:)/);group=match?.[1]||'runtime';}}
 if(state==='realtime-echo')return;
 const normalized=state.replace(/^(game-slot-|live-)/,'');
 signalUniversalSync(uid,group,group==='games'||group==='personal'||group==='live'?String(d.id||'cycle'):'cycle',{
  state:normalized==='local-dirty'||normalized==='history-pending'?'pending':normalized,
  // Avoid storing raw server errors, document IDs in exported reports or payloads.
  error:d.error?(/quota|limit|too large/i.test(String(d.error))?'QUOTA':/auth|permission|jwt/i.test(String(d.error))?'AUTH':'SERVICE'):undefined,
  retryAt:Number(d.retryAt)||undefined
 });
}
export function readUniversalSync(uid:string|null){
 if(!uid||uid!==owner)return {active:false,overflow:false,groups:{} as Record<string,SyncSignal[]>};
 const groups:Record<string,SyncSignal[]>={};
 for(const [key,value] of signals){const [group]=JSON.parse(key);(groups[group]??=[]).push({...value});}
 return {active:true,overflow,groups};
}
export function summarizeSignals(values:SyncSignal[]=[]){
 const pending=values.filter(v=>!['synced','ready','realtime','observed'].includes(v.state));
 const lastOk=Math.max(0,...values.map(v=>v.lastSuccessAt||0));
 return {lastOk,pending:pending.length,conflicts:values.filter(v=>v.state==='conflict').length,quota:values.some(v=>v.error==='QUOTA'||v.state==='limited'), state:!values.length?'unknown':pending.length?'pending':'observed'};
}

export function compareHistoryIds(local:string[],remote:string[],count:number|null){
 const l=new Set(local.filter(Boolean)),r=new Set(remote.filter(Boolean));
 const complete=count!==null&&count===r.size;
 return {local:l.size,remote:count,missingLocal:complete?[...r].filter(x=>!l.has(x)).length:null,missingRemote:complete?[...l].filter(x=>!r.has(x)).length:null};
}
