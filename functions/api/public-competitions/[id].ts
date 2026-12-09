// @ts-nocheck
import {publicData,sha,reply,readRecord,writeRecord,storageAvailable,safeRequestJson} from './index';
import {visibleLiveEntries} from '../../../src/lib/matchConnect/live';
interface Env {USER_DATA_BUCKET?:R2Bucket;DC_SYNC?:KVNamespace}
export const onRequestOptions: PagesFunction<Env>=async()=>new Response(null,{status:204,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'GET,PUT,OPTIONS','access-control-allow-headers':'content-type,x-competition-publish-key'}});
const validId=(id:string)=>/^tour-public-[\da-f-]{36}$/.test(id);
export const onRequestGet: PagesFunction<Env>=async({env,params})=>{
 if(!storageAvailable(env))return reply({ok:false,error:'Stockage spectateur non configuré : liaison R2 USER_DATA_BUCKET absente'},503);
 const id=String(params.id||'');if(!validId(id))return reply({ok:false,error:'Identifiant invalide'},400);
 try{
   const raw=await readRecord(env,id);
   if(!raw)return reply({ok:false,error:'Tournoi introuvable'},404);
   const {secretHash,...record}=JSON.parse(raw);
   // LIVE is a separate, optional read-only overlay; failure must not hide official scores.
   let externalLive=[];
   try{if(env.USER_DATA_BUCKET){const obj=await env.USER_DATA_BUCKET.get(`public-competitions/v1/${id}/match-connect-live-v1.json`);if(obj){const ledger=JSON.parse(await obj.text());if(ledger.version===1&&Array.isArray(ledger.entries))externalLive=visibleLiveEntries(ledger,record.matches||[]);}}}catch{}
   return reply({ok:true,record:{...record,externalLive}});
 }catch(e:any){return reply({ok:false,error:String(e?.message||'Lecture R2 impossible').slice(0,200)},503)}
};
export const onRequestPut: PagesFunction<Env>=async({request,env,params})=>{
 if(!storageAvailable(env))return reply({ok:false,error:'Stockage spectateur non configuré'},503);
 const id=String(params.id||'');if(!validId(id))return reply({ok:false,error:'Identifiant invalide'},400);
 try{
   const raw=await readRecord(env,id);
   if(!raw)return reply({ok:false,error:'Publication introuvable'},404);
   const old=JSON.parse(raw);
   const secret=request.headers.get('x-competition-publish-key')||'';
   if(!secret || await sha(secret)!==old.secretHash)return reply({ok:false,error:'Clé de publication invalide'},403);
   const next=publicData(await safeRequestJson(request));
   if(!next.tournament.name || !next.tournament.players.length)return reply({ok:false,error:'Nom et participants obligatoires'},400);
   const updated={...next,publicId:id,secretHash:old.secretHash};
   await writeRecord(env,id,JSON.stringify(updated));
   return reply({ok:true,id,updatedAt:updated.updatedAt});
 }catch(e:any){return reply({ok:false,error:String(e?.message||'Mise à jour impossible').slice(0,200)},Number(e?.statusCode)||500)}
};
