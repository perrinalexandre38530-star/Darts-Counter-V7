// @ts-nocheck
import {effectiveMatchRules,roundRuleFor} from '../../../src/lib/tournaments/adminStructure';
/**
 * MSS — Public competition snapshots.
 * R2 is the primary store: USER_DATA_BUCKET already exists on Pages.
 * Legacy KV DC_SYNC is accepted only for previously deployed projects.
 * Public GET is read-only. PUT requires a 256-bit capability that never enters QR URLs.
 */
interface Env { USER_DATA_BUCKET?: R2Bucket; DC_SYNC?: KVNamespace }
const ttl = 60 * 60 * 24 * 90;
const MAX_INPUT_BYTES = 12 * 1024 * 1024;
const PREFIX = 'public-competitions/v1/';
const headers = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,PUT,OPTIONS',
  'access-control-allow-headers': 'content-type,x-competition-publish-key',
  'x-content-type-options': 'nosniff',
};
const reply = (data:any, code=200)=>new Response(JSON.stringify(data),{status:code,headers});
export const onRequestOptions: PagesFunction<Env> = async ()=>new Response(null,{status:204,headers});
const clean = (x:any,max=100)=>String(x??'').slice(0,max);
const publicData = (incoming:any)=>{
  const t=incoming?.tournament||{};
  const players=Array.isArray(t.players)?t.players.slice(0,512):[];
  const matches=Array.isArray(incoming?.matches)?incoming.matches.slice(0,5000):[];
  const safeTournament={
    id:clean(t.id,100),name:clean(t.name,180),status:clean(t.status,30),
    source:'online',competitionScope:'online',kind:clean(t.kind||'tournament',30),
    viewKind:clean(t.viewKind||'groups_ko',30),createdAt:Number(t.createdAt)||Date.now(),
    updatedAt:Date.now(),publicView:{enabled:true,showParticipants:true,showStandings:true,showStats:true},
    game:{mode:clean(t.game?.mode||'x01',60),rules:t.game?.rules||{}},
    meta:{poolStandingsRules:t.meta?.poolStandingsRules||null,placementPlaces:t.meta?.placementPlaces||[],qualifiersPerGroup:t.meta?.qualifiersPerGroup||2},
    stages:Array.isArray(t.stages)?t.stages.map((s:any)=>({id:clean(s.id,40),role:clean(s.role,40),type:clean(s.type,30),groups:Number(s.groups)||0,qualifiersPerGroup:Number(s.qualifiersPerGroup)||0,standingsRules:s.standingsRules||null,rounds:Number(s.rounds)||1})):[],
    repechage:t.repechage?{enabled:!!t.repechage.enabled,name:clean(t.repechage.name,80),format:clean(t.repechage.format,50),reentryFromMain:clean(t.repechage.reentryFromMain,30)}:{enabled:false},
    players:players.map((p:any)=>({id:clean(p.id,100),name:clean(p.name,100),avatarUrl:typeof p.avatarUrl==='string' && /^https:\/\//.test(p.avatarUrl)?p.avatarUrl.slice(0,800):null,
      avatarDataUrl:typeof p.avatarDataUrl==='string' && /^data:image\/(?:png|jpeg|webp);base64,/.test(p.avatarDataUrl) && p.avatarDataUrl.length<45000?p.avatarDataUrl:null}))
  };
  const liveFormat=(m:any)=>{
    if(String(t.game?.mode||'').toLowerCase()!=='x01')return null;
    const rules=t.game?.rules||{};
    const advanced=Object.keys(roundRuleFor(t,m)).length>0||(String(m?.phase||'')==='repechage'&&t.viewKind!=='double_ko'&&Number(t.repechage?.bestOf)>0);
    const effective=effectiveMatchRules(t,m);
    const unit=advanced?effective.unit:rules.x01v3?.matchFormat?.unit||rules.roundUnit||rules.matchFormat?.unit;
    if(unit==='sets'||unit==='set')return null;
    return {bestOf:effective.bestOf,unit:'legs'};
  };
  const safeMatches=matches.map((m:any)=>({id:clean(m.id,120),tournamentId:clean(m.tournamentId,120),stageIndex:Number(m.stageIndex)||0,phase:clean(m.phase,24),groupIndex:Number.isInteger(m.groupIndex)?m.groupIndex:-1,
    roundIndex:Number(m.roundIndex)||0,orderIndex:Number(m.orderIndex)||0,aPlayerId:clean(m.aPlayerId,120),bPlayerId:clean(m.bPlayerId,120),status:clean(m.status,24),winnerId:clean(m.winnerId,120)||null,
    scoreA:m.scoreA??null,scoreB:m.scoreB??null,legsA:m.legsA??null,legsB:m.legsB??null,setsA:m.setsA??null,setsB:m.setsB??null,
    aFromMatchId:clean(m.aFromMatchId,120)||null,bFromMatchId:clean(m.bFromMatchId,120)||null,aFromLoserMatchId:clean(m.aFromLoserMatchId,120)||null,bFromLoserMatchId:clean(m.bFromLoserMatchId,120)||null,
    nextMatchId:clean(m.nextMatchId,120)||null,nextSlot:m.nextSlot||null,placementRank:m.placementRank||null,
    aSeedLabel:clean(m.aSeedLabel,100)||null,bSeedLabel:clean(m.bSeedLabel,100)||null,
    matchConnectLiveFormat:liveFormat(m),
    updatedAt:Number(m.updatedAt)||0,resultData:m.resultData?{summary:m.resultData.summary||m.resultData.payload?.summary||null}:null}));
  return {tournament:safeTournament,matches:safeMatches,updatedAt:Date.now()};
};
const sha=async(raw:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)))).map(x=>x.toString(16).padStart(2,'0')).join('');

export function storageAvailable(env:Env){ return Boolean(env?.USER_DATA_BUCKET || env?.DC_SYNC); }
export async function readRecord(env:Env,id:string):Promise<string|null>{
  // Check R2 first (current infrastructure); KV only for legacy publications.
  if(env?.USER_DATA_BUCKET){
    const obj=await env.USER_DATA_BUCKET.get(PREFIX+id+'.json');
    if(obj) return await obj.text();
  }
  if(env?.DC_SYNC) return await env.DC_SYNC.get('competition:'+id);
  return null;
}
export async function writeRecord(env:Env,id:string,value:string):Promise<void>{
  if(!storageAvailable(env))throw new Error('Stockage Cloudflare indisponible : liaison R2 USER_DATA_BUCKET absente.');
  if(env?.USER_DATA_BUCKET){
    await env.USER_DATA_BUCKET.put(PREFIX+id+'.json',value,{httpMetadata:{contentType:'application/json'}});
    return;
  }
  await env.DC_SYNC.put('competition:'+id,value,{expirationTtl:ttl});
}
export async function safeRequestJson(request:Request):Promise<any>{
  const declared=Number(request.headers.get('content-length')||0);
  if(declared>MAX_INPUT_BYTES)throw Object.assign(new Error('Tournoi trop volumineux (12 Mo maximum).'),{statusCode:413});
  const body=await request.text();
  if(new TextEncoder().encode(body).length>MAX_INPUT_BYTES)throw Object.assign(new Error('Tournoi trop volumineux (12 Mo maximum).'),{statusCode:413});
  return JSON.parse(body);
}
export const onRequestPost: PagesFunction<Env> = async ({request,env})=>{
  if(!storageAvailable(env)) return reply({ok:false,error:'Publication indisponible : liaison R2 USER_DATA_BUCKET absente sur Cloudflare Pages.'},503);
  try {
    const data=await safeRequestJson(request);
    const snapshot=publicData(data);
    if(!snapshot.tournament.name || !snapshot.tournament.players.length) return reply({ok:false,error:'Nom et participants obligatoires'},400);
    const id='tour-public-'+crypto.randomUUID();
    const key=crypto.randomUUID()+crypto.randomUUID();
    const record={...snapshot,secretHash:await sha(key),publicId:id};
    const value=JSON.stringify(record);
    if(new TextEncoder().encode(value).length>MAX_INPUT_BYTES) return reply({ok:false,error:'Publication supérieure à 12 Mo'},413);
    await writeRecord(env,id,value);
    if(!await readRecord(env,id))return reply({ok:false,error:'La publication ne peut pas être relue dans R2'},503);
    return reply({ok:true,id,key,updatedAt:record.updatedAt},201);
  }catch(e:any){return reply({ok:false,error:clean(e?.message||'Publication impossible',250)},Number(e?.statusCode)||500)}
};
export {publicData,sha,reply,ttl};
