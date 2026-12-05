/** P8 server-only handlers. Authentication has already been resolved by the existing API. */
import {contextAssignment,contextRules,contextKey,contextDart,isContextMode,parseContextKey,replayContextMatch,CONTEXT_MAX_DARTS,type ContextDart,type ContextMode,type ContextRules,type ContextReport,type ContextRoomView,type ContextSource} from './challengeContextOnline.ts';
import {ONLINE_PERIODS,onlinePeriodBounds,type OnlinePeriod} from './challengeOnlinePeriods.ts';
type RoomStatus=ContextRoomView['status'];
type Member={uid:string;name:string};
type State={rules:ContextRules;members:Member[];contracts:(number[]|null)[];entries:ContextDart[]};
type Room={code:string;owner_user_id:string;mode:ContextMode;status:RoomStatus;revision:number;state_json:string;created_at:string;updated_at:string;expires_at:string};
const fail=(status:number,code:string,message:string):never=>{throw Object.assign(new Error(message),{status,code});};
const invalid=(message:string)=>fail(400,'context_invalid_request',message);
const forbidden=()=>fail(403,'context_forbidden','Action réservée aux participants autorisés.');
const conflict=(message='Le match a changé. Actualise la salle avant de continuer.')=>fail(409,'context_conflict',message);
const missing=()=>fail(404,'context_not_found','Salle ou résultat introuvable.');
const date=()=>new Date().toISOString();
const expires=()=>new Date(Date.now()+30*24*3600*1000).toISOString();
const alias=(v:unknown)=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,40)||'Joueur':'Joueur';
const sourceId=(v:unknown)=>{if(typeof v!=='string'||! /^[a-zA-Z0-9._-]{1,160}$/.test(v))return invalid('Identifiant de match invalide.');return v;};
const roomCode=(v:unknown)=>typeof v==='string'?v.trim().toUpperCase().replace(/^MSS[- ]?/,'').replace(/[- ]/g,''):'';
const newCode=()=>crypto.randomUUID().replace(/-/g,'').slice(0,20).toUpperCase();
const checkAccount=(body:any,uid:string)=>{if(body?.expectedUserId!==uid)forbidden();};
function stateOf(room:Room):State{return JSON.parse(room.state_json);}
async function loadRoom(db:any,code:unknown):Promise<Room>{const key=roomCode(code);if(!/^[A-F0-9]{20}$/.test(key))return missing();const row=await db.prepare('SELECT * FROM challenge_context_rooms WHERE code=?1 AND expires_at>?2').bind(key,date()).first();if(!row)return missing();return row;}
async function publicMatchForRoom(db:any,room:Room){return await db.prepare("SELECT id FROM challenge_context_matches WHERE source='room' AND owner_user_id=?1 AND source_id=?2").bind(room.owner_user_id,room.code).first();}
async function view(db:any,room:Room,uid:string,replayed?:ContextReport):Promise<ContextRoomView>{
 const s=stateOf(room),mySlot=s.members.findIndex(x=>x.uid===uid);if(mySlot<0)return forbidden();
 const report=room.status==='playing'||room.status==='finished'?(replayed||replayContextMatch(s.rules,s.entries,false).report):null;
 return {code:room.code,status:room.status,revision:room.revision,mode:room.mode,rules:s.rules,members:s.members.map((m,slot)=>({slot,name:m.name,assigned:Boolean(s.contracts[(slot+1)%s.rules.playerCount])})),mySlot,isHost:room.owner_user_id===uid,report,published:room.status==='finished'&&!!await publicMatchForRoom(db,room),updatedAt:room.updated_at,lastDarts:s.entries.slice(-6)};
}
async function mutate(db:any,room:Room,s:State,status:RoomStatus=room.status,joinUid?:string){
 const time=date();const write=db.prepare('UPDATE challenge_context_rooms SET state_json=?1,status=?2,revision=revision+1,updated_at=?3,expires_at=?4 WHERE code=?5 AND revision=?6 AND status=?7 AND expires_at>?3').bind(JSON.stringify(s),status,time,expires(),room.code,room.revision,room.status);
 // The membership index is updated in the same D1 batch as the optimistic lock.
 // If the lock loses a race, insert only if that account really exists in the stored state.
 const index=joinUid?db.prepare(`INSERT OR IGNORE INTO challenge_context_members(user_id,room_code) SELECT ?1,code FROM challenge_context_rooms WHERE code=?2 AND EXISTS(SELECT 1 FROM json_each(state_json,'$.members') AS m WHERE json_extract(m.value,'$.uid')=?1)`).bind(joinUid,room.code):null;
 const result=index?(await db.batch([write,index]))[0]:await write.run();
 if(!Number(result?.meta?.changes))return conflict();
 return {...room,state_json:JSON.stringify(s),status,revision:room.revision+1,updated_at:time,expires_at:expires()} as Room;
}
async function savePublic(db:any,uid:string,source:ContextSource,id:string,publisher:unknown,report:ContextReport){
 const serialized=JSON.stringify(report);const publicId=crypto.randomUUID();
 await db.prepare('INSERT OR IGNORE INTO challenge_context_matches(id,owner_user_id,source,source_id,mode,rule_key,publisher,report_json,darts,created_at) SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9,?10 WHERE ?3=\'local\' OR EXISTS(SELECT 1 FROM challenge_context_rooms WHERE code=?4 AND owner_user_id=?2 AND status=\'finished\')').bind(publicId,uid,source,id,report.rules.mode,report.key,alias(publisher),serialized,report.darts,date()).run();
 const row=await db.prepare('SELECT id,report_json FROM challenge_context_matches WHERE owner_user_id=?1 AND source=?2 AND source_id=?3').bind(uid,source,id).first();
 if(!row)return conflict('Publication non enregistrée.');
 if(row.report_json!==serialized)return conflict('Cette partie a déjà été publiée avec un résultat différent.');
 return {id:row.id,report};
}
const pageOf=(value:string|null)=>{const n=Number(value??0);return Number.isSafeInteger(n)?Math.min(10000,Math.max(0,n)):0;};
/** The public directory only returns anonymous, replayed summaries. Never expose room codes or account IDs. */
export async function contextMatchesRequest(db:any,uid:string,request:Request,parts:string[]){
 const method=request.method.toUpperCase();const url=new URL(request.url);
 if(method==='GET'&&parts.length===1){
  const mode=url.searchParams.get('mode');if(!isContextMode(mode))return invalid('Sélectionne un challenge multijoueur.');
  const key=url.searchParams.get('key')||'',rules=key?parseContextKey(key):null;if(key&&(!rules||rules.mode!==mode))return invalid('Règlement non reconnu.');
  const source=url.searchParams.get('source')||'room';if(source!=='local'&&source!=='room')return invalid('Origine non reconnue.');
  const period=url.searchParams.get('period')||'all';if(!ONLINE_PERIODS.includes(period as OnlinePeriod))return invalid('Période non reconnue.');
  const bounds=period==='all'?null:onlinePeriodBounds(period as Exclude<OnlinePeriod,'all'>);
  const country=(url.searchParams.get('country')||'').trim().toUpperCase();if(country&&!/^[A-Z]{2}$/.test(country))return invalid('Pays non reconnu.');
  const page=pageOf(url.searchParams.get('page')),size=4,ranked=mode==='perfect-relay'&&!!key;
  const list=await db.prepare(`WITH matches AS (SELECT m.*, (SELECT UPPER(b.country_code) FROM challenge_best_scores b WHERE b.user_id=m.owner_user_id AND b.scope_key='public' AND length(b.country_code)=2 ORDER BY b.updated_at DESC,b.objective_key LIMIT 1) AS country_code FROM challenge_context_matches m WHERE m.mode=?2 AND m.source=?3) SELECT id,source,publisher,report_json,created_at,country_code,owner_user_id=?1 AS mine FROM matches WHERE mode=?2 AND source=?3 AND (?7='' OR created_at>=?7) AND (?8='' OR created_at<=?8) AND (?4='' OR rule_key=?4) AND (?9='' OR country_code=?9) ORDER BY ${ranked?'darts ASC, created_at ASC, id ASC':'created_at DESC, id ASC'} LIMIT ?5 OFFSET ?6`).bind(uid,mode,source,key,size+1,page*size,bounds?.start||'',bounds?.end||'',country).all();
  const available=await db.prepare(`WITH matches AS (SELECT m.*, (SELECT UPPER(b.country_code) FROM challenge_best_scores b WHERE b.user_id=m.owner_user_id AND b.scope_key='public' AND length(b.country_code)=2 ORDER BY b.updated_at DESC,b.objective_key LIMIT 1) AS country_code FROM challenge_context_matches m WHERE m.mode=?1 AND m.source=?2 AND (?3='' OR m.rule_key=?3) AND (?4='' OR m.created_at>=?4) AND (?5='' OR m.created_at<=?5)) SELECT DISTINCT country_code FROM matches WHERE country_code GLOB '[A-Z][A-Z]' ORDER BY country_code`).bind(mode,source,key,bounds?.start||'',bounds?.end||'').all();
  const raw=list.results||[];return {ok:true,ranked,countries:(available.results||[]).map((r:any)=>r.country_code),hasMore:raw.length>size,rows:raw.slice(0,size).map((r:any,i:number)=>({id:r.id,source:r.source,publisher:r.publisher,createdAt:r.created_at,countryCode:r.country_code||null,report:JSON.parse(r.report_json),mine:Boolean(r.mine),...(ranked?{rank:page*size+i+1}:{})}))};
 }
 if(method==='POST'&&parts[1]==='publish-local'){
  const body:any=await request.json();checkAccount(body,uid);if(body?.publicConsent!==true)return invalid('Publication publique non autorisée.');
  const {report}=replayContextMatch(contextRules(body.rules),body.entries,true);
  return {ok:true,...await savePublic(db,uid,'local',sourceId(body.matchId),body.publisher,report)};
 }
 if(method==='POST'&&parts[1]==='remove'){
  const body:any=await request.json();checkAccount(body,uid);const id=sourceId(body.id);
  const result=await db.prepare('DELETE FROM challenge_context_matches WHERE id=?1 AND owner_user_id=?2').bind(id,uid).run();if(!Number(result?.meta?.changes))return forbidden();return {ok:true};
 }
 return missing();
}
// Only the latest meaningful state of a room is notified; shots never generate events.
function roomEventsSql(){return `WITH events AS (SELECT r.code,r.mode,r.updated_at,CASE WHEN r.status='waiting' THEN 'ready' ELSE r.status END AS kind FROM challenge_context_members m JOIN challenge_context_rooms r ON r.code=m.room_code WHERE m.user_id=?1 AND r.expires_at>?2 AND (r.status IN ('playing','finished','cancelled') OR (r.status='waiting' AND json_array_length(json_extract(r.state_json,'$.members'))=json_extract(r.state_json,'$.rules.playerCount'))))`;}
export async function contextRoomsRequest(db:any,uid:string,request:Request,parts:string[]){
 const method=request.method.toUpperCase(),action=parts[1]||'',url=new URL(request.url);
 if(action==='purge-account'&&parts.length===2&&method==='POST'){
  const body:any=await request.json();checkAccount(body,uid);if(body.confirm!==true)return invalid('Suppression non confirmée.');
  // Shared rooms store private names and account IDs inside the journal. Remove the
  // whole affected room, not just its membership index, to avoid retaining that data.
  const affected=`SELECT code FROM challenge_context_rooms r WHERE owner_user_id=?1 OR EXISTS(SELECT 1 FROM json_each(r.state_json,'$.members') m WHERE json_extract(m.value,'$.uid')=?1)`;
  await db.batch([
   db.prepare(`DELETE FROM challenge_context_matches WHERE owner_user_id=?1`).bind(uid),
   db.prepare(`DELETE FROM challenge_context_notification_reads WHERE user_id=?1 OR room_code IN (${affected})`).bind(uid),
   db.prepare(`DELETE FROM challenge_context_members WHERE user_id=?1 OR room_code IN (${affected})`).bind(uid),
   db.prepare(`DELETE FROM challenge_context_rooms WHERE code IN (${affected})`).bind(uid)
  ]);
  return {ok:true};
 }
 if(action==='notifications'&&parts.length===2&&method==='GET'){
  const events=roomEventsSql();
  const count=await db.prepare(events+` SELECT COUNT(*) AS n FROM events e WHERE NOT EXISTS(SELECT 1 FROM challenge_context_notification_reads n WHERE n.user_id=?1 AND n.room_code=e.code AND n.event_kind=e.kind)`).bind(uid,date()).first();
  const list=await db.prepare(events+` SELECT e.* FROM events e WHERE NOT EXISTS(SELECT 1 FROM challenge_context_notification_reads n WHERE n.user_id=?1 AND n.room_code=e.code AND n.event_kind=e.kind) ORDER BY updated_at DESC,code LIMIT 8`).bind(uid,date()).all();
  return {ok:true,userId:uid,unread:Number(count?.n||0),events:(list.results||[]).map((r:any)=>({code:r.code,mode:r.mode,kind:r.kind,updatedAt:r.updated_at}))};
 }
 if(action==='notifications'&&parts[2]==='read'&&parts.length===3&&method==='POST'){
  const body:any=await request.json();checkAccount(body,uid);const code=roomCode(body.code),kind=body.kind;
  if(!/^[A-F0-9]{20}$/.test(code)||!['ready','playing','finished','cancelled'].includes(kind))return invalid('Notification invalide.');
  await db.prepare(roomEventsSql()+` INSERT OR IGNORE INTO challenge_context_notification_reads(user_id,room_code,event_kind,read_at) SELECT ?1,code,kind,?2 FROM events WHERE code=?3 AND kind=?4`).bind(uid,date(),code,kind).run();
  return {ok:true};
 }
 if(method==='GET'&&!action){
  const page=pageOf(url.searchParams.get('page')),size=4;
  const status=url.searchParams.get('status')||'all';if(!['all','waiting','playing','finished','cancelled'].includes(status))return invalid('Statut de salle non reconnu.');
  const list=await db.prepare(`SELECT r.code,r.mode,r.status,r.updated_at,r.owner_user_id=?1 AS is_host,json_array_length(json_extract(r.state_json,'$.members')) AS joined,json_extract(r.state_json,'$.rules.playerCount') AS capacity FROM challenge_context_members m JOIN challenge_context_rooms r ON r.code=m.room_code WHERE m.user_id=?1 AND r.expires_at>?2 AND (?5='all' OR r.status=?5) ORDER BY r.updated_at DESC,r.code LIMIT ?3 OFFSET ?4`).bind(uid,date(),size+1,page*size,status).all();const rows=list.results||[];
  return {ok:true,rooms:rows.slice(0,size).map((r:any)=>({code:r.code,mode:r.mode,status:r.status,updatedAt:r.updated_at,isHost:Boolean(r.is_host),joined:r.joined,capacity:r.capacity})),hasMore:rows.length>size};
 }
 if(method==='GET'&&action==='detail'){const room=await loadRoom(db,url.searchParams.get('code'));return {ok:true,room:await view(db,room,uid)};}
 if(method!=='POST')return missing();
 const body:any=await request.json();checkAccount(body,uid);
 if(action==='create'){
  const creationId=sourceId(body.creationId),existing=await db.prepare('SELECT * FROM challenge_context_rooms WHERE owner_user_id=?1 AND creation_id=?2 AND expires_at>?3').bind(uid,creationId,date()).first();
  if(existing)return {ok:true,room:await view(db,existing,uid)};
  const rules=contextRules({...body.rules,assignments:undefined},true);
  const total=await db.prepare("SELECT COUNT(*) AS n FROM challenge_context_rooms WHERE owner_user_id=?1 AND status IN ('waiting','playing') AND expires_at>?2").bind(uid,date()).first();
  if(Number(total?.n||0)>=12)return conflict('12 salles actives maximum. Termine ou ferme une salle avant de continuer.');
  // Opportunistic bounded cleanup; expired rooms never reopen. Public reports have their own lifetime.
  const cutoff=date();await db.batch([db.prepare(`DELETE FROM challenge_context_notification_reads WHERE room_code IN (SELECT code FROM challenge_context_rooms WHERE expires_at<=?1 ORDER BY expires_at LIMIT 50)`).bind(cutoff),db.prepare(`DELETE FROM challenge_context_members WHERE room_code IN (SELECT code FROM challenge_context_rooms WHERE expires_at<=?1 ORDER BY expires_at LIMIT 50)`).bind(cutoff),db.prepare(`DELETE FROM challenge_context_rooms WHERE code IN (SELECT code FROM challenge_context_rooms WHERE expires_at<=?1 ORDER BY expires_at LIMIT 50)`).bind(cutoff)]);
  const code=newCode(),time=date(),s:State={rules,members:[{uid,name:alias(body.name)}],contracts:Array(rules.playerCount).fill(null),entries:[]};
  // Idempotent creation and membership index; no untrusted account ID is accepted.
  await db.batch([db.prepare(`INSERT OR IGNORE INTO challenge_context_rooms(code,owner_user_id,creation_id,mode,status,revision,state_json,created_at,updated_at,expires_at) SELECT ?1,?2,?3,?4,'waiting',0,?5,?6,?6,?7 WHERE (SELECT COUNT(*) FROM challenge_context_rooms WHERE owner_user_id=?2 AND status IN ('waiting','playing') AND expires_at>?6)<12`).bind(code,uid,creationId,rules.mode,JSON.stringify(s),time,expires()),db.prepare('INSERT OR IGNORE INTO challenge_context_members(user_id,room_code) SELECT ?1,code FROM challenge_context_rooms WHERE owner_user_id=?1 AND creation_id=?2').bind(uid,creationId)]);
  const room=await db.prepare('SELECT * FROM challenge_context_rooms WHERE owner_user_id=?1 AND creation_id=?2 AND expires_at>?3').bind(uid,creationId,date()).first();if(!room)return conflict('Création de salle non enregistrée.');
  return {ok:true,room:await view(db,room,uid)};
 }
 const room=await loadRoom(db,body.code),s=stateOf(room),slot=s.members.findIndex(m=>m.uid===uid),host=room.owner_user_id===uid;
 if(action==='join'){
  if(slot>=0)return {ok:true,room:await view(db,room,uid)};
  if(room.status!=='waiting'||s.members.length>=s.rules.playerCount)return conflict('Salle complète ou partie déjà commencée.');
  s.members.push({uid,name:alias(body.name)});const next=await mutate(db,room,s,'waiting',uid);return {ok:true,room:await view(db,next,uid)};
 }
 if(slot<0)return forbidden();
 if(action==='publish'){
  if(!host||room.status!=='finished')return forbidden();if(body.publicConsent!==true)return invalid('Publication publique non autorisée.');
  const {report}=replayContextMatch(s.rules,s.entries,true);const saved=await savePublic(db,uid,'room',room.code,s.members[0]?.name,report);return {ok:true,...saved,room:await view(db,room,uid)};
 }
 if(!Number.isInteger(body.revision)||body.revision!==room.revision)return conflict();
 if(action==='cancel'){
  if(room.status!=='waiting'&&room.status!=='playing')return conflict('Cette salle est déjà fermée.');
  // Any member can end an ongoing private session; only the host closes a waiting room.
  if(room.status==='waiting'&&!host)return forbidden();
  return {ok:true,room:await view(db,await mutate(db,room,s,'cancelled'),uid)};
 }
 if(action==='leave'){
  // A non-host can leave the lobby. Reindex membership and reset contracts since seats changed.
  if(room.status!=='waiting'||host)return forbidden();
  s.members.splice(slot,1);s.contracts=Array(s.rules.playerCount).fill(null);
  const next=await mutate(db,room,s,'waiting');
  // A concurrent rejoin cannot be removed: delete only if the stored JSON no longer contains uid.
  await db.prepare(`DELETE FROM challenge_context_members WHERE user_id=?1 AND room_code=?2 AND NOT EXISTS(SELECT 1 FROM challenge_context_rooms r,json_each(r.state_json,'$.members') m WHERE r.code=?2 AND json_extract(m.value,'$.uid')=?1)`).bind(uid,room.code).run();
  return {ok:true,left:true,revision:next.revision};
 }
 if(action==='assign'){
  if(room.status!=='waiting'||room.mode!=='architects-duel'||s.members.length!==s.rules.playerCount)return conflict('Tous les architectes doivent avoir rejoint la salle.');
  s.contracts[(slot+1)%s.rules.playerCount]=contextAssignment(body.targets);return {ok:true,room:await view(db,await mutate(db,room,s),uid)};
 }
 if(action==='start'){
  if(!host)return forbidden();if(room.status!=='waiting'||s.members.length!==s.rules.playerCount)return conflict('La salle doit être complète.');
  if(room.mode==='architects-duel'){if(s.contracts.some(x=>!x))return conflict('Chaque architecte doit avoir défini les trois cibles de son adversaire.');s.rules=contextRules({...s.rules,assignments:s.contracts});}
  else s.rules=contextRules(s.rules);
  return {ok:true,room:await view(db,await mutate(db,room,s,'playing'),uid)};
 }
 if(action==='undo'){
  // Only the author of the last dart may correct it before the next dart or finalisation.
  if(room.status!=='playing'||s.entries.at(-1)?.slot!==slot)return forbidden();
  s.entries.pop();const replay=replayContextMatch(s.rules,s.entries,false);
  return {ok:true,room:await view(db,await mutate(db,room,s),uid,replay.report)};
 }
 if(action==='hit'){
  if(room.status!=='playing')return conflict('Cette partie n’est pas en cours.');
  const current=replayContextMatch(s.rules,s.entries,false).report;if(current.activeSlot!==slot)return forbidden();
  if(s.entries.length>=CONTEXT_MAX_DARTS)return conflict('Limite technique de fléchettes atteinte. Ferme cette partie.');
  const hit=contextDart({...body.dart,slot},s.rules);const next=replayContextMatch(s.rules,[...s.entries,hit],false);s.entries=next.entries;
  return {ok:true,room:await view(db,await mutate(db,room,s,next.report.complete?'finished':'playing'),uid,next.report)};
 }
 return missing();
}
