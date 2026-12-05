// @ts-nocheck
import {publicData,sha,reply,ttl} from './index';
interface Env {DC_SYNC?:KVNamespace}
export const onRequestOptions: PagesFunction<Env>=async()=>new Response(null,{status:204,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'GET,PUT,OPTIONS','access-control-allow-headers':'content-type,x-competition-publish-key'}});
export const onRequestGet: PagesFunction<Env>=async({env,params})=>{
 if(!env?.DC_SYNC)return reply({ok:false,error:'Stockage spectateur non configuré'},503);
 const id=String(params.id||'');if(!/^tour-public-[\da-f-]{36}$/.test(id))return reply({ok:false,error:'Identifiant invalide'},400);
 const raw=await env.DC_SYNC.get('competition:'+id);
 if(!raw)return reply({ok:false,error:'Tournoi introuvable ou publication expirée'},404);
 const {secretHash,...record}=JSON.parse(raw);
 return reply({ok:true,record});
};
export const onRequestPut: PagesFunction<Env>=async({request,env,params})=>{
 if(!env?.DC_SYNC)return reply({ok:false,error:'Stockage spectateur non configuré'},503);
 const id=String(params.id||'');if(!/^tour-public-[\da-f-]{36}$/.test(id))return reply({ok:false,error:'Identifiant invalide'},400);
 const raw=await env.DC_SYNC.get('competition:'+id);
 if(!raw)return reply({ok:false,error:'Publication introuvable'},404);
 const old=JSON.parse(raw);
 const secret=request.headers.get('x-competition-publish-key')||'';
 if(!secret || await sha(secret)!==old.secretHash)return reply({ok:false,error:'Clé de publication invalide'},403);
 try{
   const next=publicData(await request.json());
   const updated={...next,publicId:id,secretHash:old.secretHash};
   await env.DC_SYNC.put('competition:'+id,JSON.stringify(updated),{expirationTtl:ttl});
   return reply({ok:true,id,updatedAt:updated.updatedAt});
 }catch(e:any){return reply({ok:false,error:String(e?.message||'Mise à jour impossible')},500)}
};
