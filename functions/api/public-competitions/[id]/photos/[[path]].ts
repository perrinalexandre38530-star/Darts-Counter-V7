// @ts-nocheck
/** P32 — Match photographic evidence. Published photos only are readable from the spectator QR.
 * All writes and private reads require the unpublished tournament capability (never the QR).
 * Images remain separate R2 objects, never included in the public tournament JSON.
 */
import { readRecord, sha } from '../../index';
import { resolveMediaRole, resolveAccountMediaRole } from '../../../../../src/lib/server/evidenceAccess';
import {verifyEvidenceAccount} from '../../../../../src/lib/server/evidenceAccount';

interface Env { USER_DATA_BUCKET?: R2Bucket; DC_SYNC?: KVNamespace; SUPABASE_URL?:string;SUPABASE_ANON_KEY?:string }
const ROOT = 'public-competitions/v1/';
const MAX_BYTES = 4 * 1024 * 1024;
const MAX_COUNT = 12;
const VALID_PUBLIC_ID = /^tour-public-[\da-f-]{36}$/i;
const VALID_PHOTO_ID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const RESPONSE_HEADERS = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};
function result(data:any,status=200){return new Response(JSON.stringify(data),{status,headers:{...RESPONSE_HEADERS,'content-type':'application/json; charset=utf-8'}});}
function pathParts(params:any):string[]{const val=params?.path;return (Array.isArray(val)?val:val?[String(val)]:[]).flatMap((v:string)=>v.split('/')).filter(Boolean);}
function storageKey(tournamentId:string,matchId:string,photoId:string){return `${ROOT}${tournamentId}/evidence/${encodeURIComponent(matchId)}/${photoId}`;}
function matchPrefix(tournamentId:string,matchId:string){return `${ROOT}${tournamentId}/evidence/${encodeURIComponent(matchId)}/`;}
function safeName(raw:any){let name=String(raw||'photo-score');try{name=decodeURIComponent(name);}catch{}return name.replace(/[\x00-\x1f<>\\/]/g,'').slice(0,100) || 'photo-score';}
function meta(object:any){return {id:String(object.key||'').split('/').pop(),name:safeName(object.customMetadata?.name),capturedAt:Number(object.customMetadata?.capturedAt)||0,size:Number(object.size)||0,mime:String(object.httpMetadata?.contentType||'image/jpeg'),published:object.customMetadata?.published==='1'};}
async function context(request:Request,env:Env,params:any){
  const id=String(params?.id||'');
  if(!VALID_PUBLIC_ID.test(id))throw Object.assign(new Error('Identifiant de tournoi invalide.'),{status:400});
  if(!env.USER_DATA_BUCKET)throw Object.assign(new Error('Stockage R2 des photos non configuré.'),{status:503});
  const raw=await readRecord(env,id);
  if(!raw)throw Object.assign(new Error('Publication spectateur introuvable.'),{status:404});
  const record=JSON.parse(raw);
  const key=request.headers.get('x-competition-publish-key')||'';
  const owner=Boolean(key && key.length>=60 && await sha(key)===record.secretHash);
  const verified=owner?null:await verifyEvidenceAccount(env,request);
  const role=owner ? 'owner' : (verified?await resolveAccountMediaRole(env.USER_DATA_BUCKET,id,verified.id):null) || await resolveMediaRole(env.USER_DATA_BUCKET,id,request.headers.get('x-competition-evidence-key')||'',sha);
  return {id,owner,role,record,bucket:env.USER_DATA_BUCKET};
}
function ensureOwner(owner:boolean){if(!owner)throw Object.assign(new Error('Clé de publication requise : seul l’organisateur peut gérer les photos.'),{status:403});}
function ensureMatch(record:any,matchId:string){
  if(!matchId || matchId.length>120 || !Array.isArray(record.matches) || !record.matches.some((match:any)=>String(match.id)===matchId)){
    throw Object.assign(new Error('Rencontre absente de la publication spectateur.'),{status:404});
  }
}
function matchIdFrom(request:Request){return String(new URL(request.url).searchParams.get('matchId')||'');}
function photoIdFrom(params:any){const parts=pathParts(params);if(parts.length>1 || (parts.length===1 && !VALID_PHOTO_ID.test(parts[0])))throw Object.assign(new Error('Identifiant photo invalide.'),{status:400});return parts[0]||'';}
async function entries(bucket:R2Bucket,id:string,matchId:string){
  const prefix=matchPrefix(id,matchId);
  const resultRows:any[]=[];
  let cursor:string|undefined;
  do {
    const page=await bucket.list({prefix,limit:100,cursor,include:['customMetadata','httpMetadata']});
    resultRows.push(...page.objects);
    if(resultRows.length>MAX_COUNT+2)break;
    cursor=page.truncated?page.cursor:undefined;
  }while(cursor);
  return resultRows;
}
async function dispatch(request:Request,env:Env,params:any){
  const method=request.method.toUpperCase();
  const {id,owner,role,record,bucket}=await context(request,env,params);
  const privateReader=Boolean(owner || role==='reader' || role==='contributor');
  const matchId=matchIdFrom(request);
  ensureMatch(record,matchId);
  const photoId=photoIdFrom(params);
  if(method==='GET' && !photoId){
    const rows=await entries(bucket,id,matchId);
    return result({ok:true,photos:rows.filter(r=>privateReader || r.customMetadata?.published==='1').map(meta).sort((a:any,b:any)=>b.capturedAt-a.capturedAt)});
  }
  if(!photoId)throw Object.assign(new Error('Identifiant photo obligatoire.'),{status:400});
  const objectKey=storageKey(id,matchId,photoId);
  if(method==='GET'){
    const object=await bucket.get(objectKey);
    if(!object)return result({ok:false,error:'Photo introuvable.'},404);
    if(!privateReader && object.customMetadata?.published!=='1')return result({ok:false,error:'Photo non publiée.'},403);
    return new Response(object.body,{status:200,headers:{...RESPONSE_HEADERS,'content-type':String(object.httpMetadata?.contentType||'image/jpeg'),'content-disposition':'inline'}});
  }
  if(method==='PUT') {
    if(!owner && role!=='contributor')return result({ok:false,error:'Seul un contributeur ou le propriétaire peut déposer une photo.'},403);
    const declared=Number(request.headers.get('content-length')||0);
    if(declared>MAX_BYTES)return result({ok:false,error:'Photo supérieure à 4 Mo.'},413);
    const mime=(request.headers.get('content-type')||'').toLowerCase().split(';')[0];
    if(!['image/webp','image/jpeg','image/png'].includes(mime))return result({ok:false,error:'Format photo non autorisé (WebP/JPEG/PNG).'},415);
    const existing=await bucket.head(objectKey);
    if(!existing){const all=await entries(bucket,id,matchId);if(all.length>=MAX_COUNT)return result({ok:false,error:'Limite de 12 photos synchronisées par match atteinte.'},409);}
    const bytes=await request.arrayBuffer();
    if(!bytes.byteLength||bytes.byteLength>MAX_BYTES)return result({ok:false,error:'Photo vide ou supérieure à 4 Mo.'},413);
    const signature=new Uint8Array(bytes.slice(0,16));
    const isJpeg=signature[0]===0xff && signature[1]===0xd8 && signature[2]===0xff;
    const isPng=signature.slice(0,8).every((n:number,i:number)=>n===[137,80,78,71,13,10,26,10][i]);
    const isWebp=String.fromCharCode(...signature.slice(0,4))==='RIFF' && String.fromCharCode(...signature.slice(8,12))==='WEBP';
    if(!(mime==='image/jpeg'&&isJpeg || mime==='image/png'&&isPng || mime==='image/webp'&&isWebp))return result({ok:false,error:'Signature du fichier image invalide.'},415);
    // A contributor may not replace an existing object or alter a published photo.
    if(!owner && existing)return result({ok:false,error:'Seul le propriétaire peut remplacer une photo déjà synchronisée.'},403);
    const customMetadata={name:safeName(request.headers.get('x-mss-photo-name')),capturedAt:String(existing?.customMetadata?.capturedAt || Date.now()),published:owner?String(existing?.customMetadata?.published||'0'):'0'};
    await bucket.put(objectKey,bytes,{httpMetadata:{contentType:mime},customMetadata});
    return result({ok:true,photo:{...meta({key:objectKey,size:bytes.byteLength,httpMetadata:{contentType:mime},customMetadata})}},existing?200:201);
  }
  ensureOwner(owner);
  const previous=await bucket.get(objectKey);
  if(!previous)return result({ok:false,error:'Photo introuvable.'},404);
  if(method==='DELETE'){
    await bucket.delete(objectKey);
    return result({ok:true,deleted:true});
  }
  if(method==='PATCH'){
    const payload=await request.text();
    if(payload.length>100)return result({ok:false,error:'Requête trop longue.'},413);
    let desired:any;try {desired=JSON.parse(payload);}catch{return result({ok:false,error:'JSON invalide.'},400);}
    if(typeof desired.published!=='boolean')return result({ok:false,error:'Le statut public doit être un booléen.'},400);
    await bucket.put(objectKey,await previous.arrayBuffer(),{httpMetadata:{contentType:previous.httpMetadata?.contentType||'image/jpeg'},customMetadata:{...previous.customMetadata,published:desired.published?'1':'0'}});
    return result({ok:true,published:desired.published});
  }
  return result({ok:false,error:'Méthode non autorisée.'},405);
}
async function handle(ctx:any){try{return await dispatch(ctx.request,ctx.env,ctx.params);}catch(error:any){return result({ok:false,error:String(error?.message||'Photos indisponibles').slice(0,220)},Number(error?.status)||500);}}
export const onRequestGet:PagesFunction<Env>=handle;
export const onRequestPut:PagesFunction<Env>=handle;
export const onRequestPatch:PagesFunction<Env>=handle;
export const onRequestDelete:PagesFunction<Env>=handle;
