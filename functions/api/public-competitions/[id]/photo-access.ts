// @ts-nocheck
/** P33 — Photo-only collaborator invites. Never exposes the publication key or writes competition results. */
import {readRecord,sha} from '../index';
import {MEDIA_PUBLIC_ID,MEDIA_GRANT_ID,mediaGrantKey,resolveMediaRole,resolveAccountMediaRole,bindMediaGrantToAccount,listMediaGrants} from '../../../../src/lib/server/evidenceAccess';
import {verifyEvidenceAccount} from '../../../../src/lib/server/evidenceAccount';
interface Env {USER_DATA_BUCKET?:R2Bucket;DC_SYNC?:KVNamespace;SUPABASE_URL?:string;SUPABASE_ANON_KEY?:string}
const headers={'cache-control':'no-store','content-type':'application/json; charset=utf-8','x-content-type-options':'nosniff','referrer-policy':'no-referrer'};
const reply=(data:any,status=200)=>new Response(JSON.stringify(data),{status,headers});
async function handler({request,env,params}:any){
  try{
    const id=String(params?.id||'');
    if(!MEDIA_PUBLIC_ID.test(id))return reply({ok:false,error:'Tournoi invalide.'},400);
    if(!env.USER_DATA_BUCKET)return reply({ok:false,error:'R2 non configuré.'},503);
    const raw=await readRecord(env,id);
    if(!raw)return reply({ok:false,error:'Publication introuvable.'},404);
    const record=JSON.parse(raw);
    const ownerKey=request.headers.get('x-competition-publish-key')||'';
    const owner=Boolean(ownerKey.length>=60 && await sha(ownerKey)===record.secretHash);
    const bucket=env.USER_DATA_BUCKET;
    const method=request.method.toUpperCase();
    const verified=owner?null:await verifyEvidenceAccount(env,request);
    if(method==='GET'){
      if(owner){
        const grants=await listMediaGrants(bucket,id);
        return reply({ok:true,owner:true,grants:grants.map(({id,label,role,createdAt,expiresAt,accountRequired,boundUserId})=>({id,label,role,createdAt,expiresAt,accountRequired:!!accountRequired,boundUserId:boundUserId||null}))});
      }
      const token=request.headers.get('x-competition-evidence-key')||'';
      // Prefer claiming a new personal invitation even when this user already has an older grant.
      // Otherwise upgrading from reader to contributor would silently ignore the new code.
      const match=/^mssphoto\.([\da-f-]{36})\.[\da-f]{64}$/i.exec(token);
      if(match){
        const row=await bucket.get(mediaGrantKey(id,match[1].toLowerCase()));
        if(row){try{
          const grant=await row.json();
          if(grant.accountRequired && !grant.boundUserId && grant.expiresAt>Date.now() && grant.tokenHash===await sha(token))return reply({ok:true,requiresAccount:true});
        }catch{/* malformed grant denied below */}}
      }
      const role=await resolveMediaRole(bucket,id,token,sha);
      const accountRole=verified?await resolveAccountMediaRole(bucket,id,verified.id):null;
      if(!role && !accountRole)return reply({ok:false,error:'Accès invalide, expiré, révoqué ou réservé à un autre compte.'},403);
      return reply({ok:true,owner:false,role:accountRole||role,account:!!accountRole});
    }
    if(!['POST','DELETE'].includes(method))return reply({ok:false,error:'Méthode non autorisée.'},405);
    const text=await request.text();
    if(text.length>1000)return reply({ok:false,error:'Demande trop volumineuse.'},413);
    let body:any;
    try{body=JSON.parse(text);}catch{return reply({ok:false,error:'JSON invalide.'},400);}
    if(method==='POST' && body?.action==='claim'){
      if(!verified)return reply({ok:false,error:'Connecte-toi à ton compte MSS avant d’activer cette invitation.'},401);
      const role=await bindMediaGrantToAccount(bucket,id,String(body?.token||''),verified.id,sha);
      if(!role)return reply({ok:false,error:'Invitation déjà utilisée, expirée ou attribuée à un autre compte.'},403);
      return reply({ok:true,role,account:true});
    }
    if(!owner)return reply({ok:false,error:'Seul le propriétaire peut gérer les invitations.'},403);
    if(method==='DELETE'){
      const grantId=String(body?.id||'');
      if(!MEDIA_GRANT_ID.test(grantId))return reply({ok:false,error:'Invitation invalide.'},400);
      await bucket.delete(mediaGrantKey(id,grantId));
      return reply({ok:true,revoked:true});
    }
    const role=body?.role;
    if(role!=='reader'&&role!=='contributor')return reply({ok:false,error:'Rôle invalide.'},400);
    const duration=Number(body?.days);
    if(![1,7,30].includes(duration))return reply({ok:false,error:'Durée invalide (1, 7 ou 30 jours).'},400);
    const label=String(body?.label||'').trim().replace(/[\x00-\x1f<>]/g,'').slice(0,50);
    if(!label)return reply({ok:false,error:'Nom du collaborateur obligatoire.'},400);
    const grants=await listMediaGrants(bucket,id);
    // Expired grants are purged during creation to keep the access registry bounded.
    await Promise.all(grants.filter(g=>g.expiresAt<=Date.now()).map(g=>bucket.delete(mediaGrantKey(id,g.id))));
    if(grants.filter(g=>g.expiresAt>Date.now()).length>=16)return reply({ok:false,error:'Limite de 16 accès actifs atteinte. Révoque un accès existant.'},409);
    const grantId=crypto.randomUUID();
    const bytes=crypto.getRandomValues(new Uint8Array(32));
    const token=`mssphoto.${grantId}.${Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')}`;
    const createdAt=Date.now();
    const accountRequired=body?.accountRequired!==false;
    const grant={id:grantId,label,role,createdAt,expiresAt:createdAt+duration*86400000,tokenHash:await sha(token),accountRequired};
    await bucket.put(mediaGrantKey(id,grantId),JSON.stringify(grant),{httpMetadata:{contentType:'application/json'}});
    return reply({ok:true,token,grant:{id:grantId,label,role,createdAt,expiresAt:grant.expiresAt,accountRequired}},201);
  }catch(e:any){return reply({ok:false,error:String(e?.message||'Accès indisponible').slice(0,180)},500);}
}
export const onRequestGet:PagesFunction<Env>=handler;
export const onRequestPost:PagesFunction<Env>=handler;
export const onRequestDelete:PagesFunction<Env>=handler;
