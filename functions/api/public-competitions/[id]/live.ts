// @ts-nocheck
import {readRecord,sha} from '../index';
import {applyLiveUpdate,emptyLiveLedger,visibleLiveEntries,isLiveEligible,sameLiveFixture,guestLiveBlock} from '../../../../src/lib/matchConnect/live';
const headers={'cache-control':'no-store','content-type':'application/json; charset=utf-8','x-content-type-options':'nosniff'};
const reply=(data:any,status=200)=>new Response(JSON.stringify(data),{status,headers});
const fail=(message:string,status=400)=>{throw Object.assign(Error(message),{status});};
const keyFor=(id:string)=>`public-competitions/v1/${id}/match-connect-live-v1.json`;
async function context(env:any,params:any){const id=String(params.id||'');if(!/^tour-public-[\da-f-]{36}$/.test(id))fail('Identifiant invalide.');if(!env.USER_DATA_BUCKET)fail('R2 indisponible.',503);const raw=await readRecord(env,id);if(!raw)fail('Tournoi introuvable.',404);return {id,bucket:env.USER_DATA_BUCKET,record:JSON.parse(raw)};}
async function readLedger(bucket:any,id:string){const old=await bucket.get(keyFor(id));const ledger=old?JSON.parse(await old.text()):emptyLiveLedger();if(ledger.version!==1||!Array.isArray(ledger.entries))fail('Registre LIVE invalide.',503);return {old,ledger};}
async function boundedJSON(request:Request){const max=4096;if(Number(request.headers.get('content-length')||0)>max)fail('Requête trop volumineuse.',413);const reader=request.body?.getReader();if(!reader)fail('Requête vide.');let size=0;const chunks=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();fail('Requête trop volumineuse.',413);}chunks.push(value);}const data=new Uint8Array(size);let offset=0;for(const c of chunks){data.set(c,offset);offset+=c.length;}return JSON.parse(new TextDecoder().decode(data));}
const error=(e:any)=>reply({ok:false,error:String(e?.status?e.message:e instanceof SyntaxError?'JSON invalide.':'Service LIVE indisponible.').slice(0,200)},e?.status||503);
// Invoked only by the authenticated guest portal, never by a public LIVE request.
// Both relays share the same ETag-protected ledger and revision counter.
export async function guestLive({bucket,id,fixture,body,side,recheck}:any){
 const relay=side==='a'?'guest-a':'guest-b',matchId=String(fixture.id);
 const format=fixture.matchConnectLiveFormat;
 if(!isLiveEligible(fixture)||format?.unit!=='legs'||!Number.isInteger(format.bestOf))fail('LIVE X01 en legs indisponible : demande à l’organisateur de republier la rencontre.',409);
 if(body.action==='live-state'){
  const {ledger}=await readLedger(bucket,id),entry=ledger.entries.find(e=>e.fixtureId===matchId);
  return {ok:true,revision:entry?.revision??0,entry:visibleLiveEntries(ledger,[fixture])[0]??null,blocked:guestLiveBlock(entry,fixture,relay)};
 }
 if(body.action!=='live-publish')fail('Action LIVE inconnue.');
 if(body.draft?.bestOf!==format.bestOf)fail('Format LIVE incompatible.',409);
 for(let retry=0;retry<4;retry++){
  const {old,ledger}=await readLedger(bucket,id);
  await recheck();
  let next;try{next=applyLiveUpdate(ledger,fixture,'publish',body.expectedRevision,body.draft,Date.now(),relay);}catch(e){fail(String(e.message),409);}
  const value=JSON.stringify(next);if(new TextEncoder().encode(value).length>3_000_000)fail('Registre LIVE plein.',409);
  const saved=await bucket.put(keyFor(id),value,{onlyIf:old?{etagMatches:old.etag}:{etagDoesNotMatch:'*'}});
  if(saved){const entry=next.entries.find(e=>e.fixtureId===matchId);return {ok:true,revision:entry.revision,entry,blocked:null};}
 }
 fail('Actualisation concurrente. Actualise le LIVE.',409);
}
export const onRequestGet=async({env,params}:any)=>{try{const {id,bucket,record}=await context(env,params);const {ledger}=await readLedger(bucket,id);return reply({ok:true,entries:visibleLiveEntries(ledger,record.matches||[])});}catch(e){return error(e);}};
export const onRequestPost=async({request,env,params}:any)=>{try{
 const {id,bucket,record}=await context(env,params);
 const key=request.headers.get('x-competition-publish-key')||'';if(key.length<60||key.length>100||await sha(key)!==record.secretHash)fail('Clé organisateur requise.',403);
 if(String(record.tournament?.game?.mode||'').toLowerCase()!=='x01')fail('Rencontre X01 requise.',409);
 const body=await boundedJSON(request);if(!body||typeof body!=='object'||!['state','publish','stop'].includes(body.action))fail('Action inconnue.');
 const matchId=body.matchId;if(typeof matchId!=='string'||!matchId||matchId.length>120)fail('Rencontre invalide.');
 const fixture=record.matches?.find(m=>String(m.id)===matchId);if(!fixture)fail('Rencontre introuvable.',404);
 const ids=[String(fixture.aPlayerId),String(fixture.bPlayerId)];if(!Array.isArray(body.playerIds)||body.playerIds.length!==2||body.playerIds.some((v,i)=>v!==ids[i]))fail('Adversaires modifiés : republie le tournoi.',409);
 if(body.action==='state'){const {ledger}=await readLedger(bucket,id);const entry=ledger.entries.find(e=>e.fixtureId===matchId);return reply({ok:true,revision:entry?.revision??0,entry:entry&&sameLiveFixture(entry,fixture)&&isLiveEligible(fixture)?entry:null});}
 // The published per-fixture format is computed from the actual tournament rules.
 if(body.action==='publish'&&(fixture.matchConnectLiveFormat?.unit!=='legs'||fixture.matchConnectLiveFormat.bestOf!==body.draft?.bestOf))fail('Format LIVE incompatible : republie le tournoi avec les règles actuelles.',409);
 for(let retry=0;retry<4;retry++){
  const {old,ledger}=await readLedger(bucket,id);let next;try{next=applyLiveUpdate(ledger,fixture,body.action,body.expectedRevision,body.draft);}catch(e){fail(String(e.message),409);}
  const value=JSON.stringify(next);if(new TextEncoder().encode(value).length>3_000_000)fail('Registre LIVE plein.',409);
  const saved=await bucket.put(keyFor(id),value,{onlyIf:old?{etagMatches:old.etag}:{etagDoesNotMatch:'*'}});
  if(saved){const entry=next.entries.find(e=>e.fixtureId===matchId);return reply({ok:true,revision:entry.revision,entry});}
 }
 fail('Actualisation concurrente. Réessaie.',409);
 }catch(e){return error(e);}};
