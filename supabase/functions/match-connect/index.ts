import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { providers, type Provider, loadConfig, httpsUrl, randomSecret, digest, keyFromSecret, seal, open, context, authorizeUrl, identity } from './core.ts';
import { loadHistoryConfig, historyURL, historyPage, parseHistorySelection, selectHistoryPage, refreshedToken, type Token } from './history.ts';
import { archiveRow } from './archive.ts';
const env=(k:string)=>Deno.env.get(k)||'';
const config=(p:Provider)=>loadConfig(env(`MSS_MC_${p.toUpperCase()}_OAUTH`));
const historyConfig=(p:Provider)=>loadHistoryConfig(env(`MSS_MC_${p.toUpperCase()}_HISTORY`));
const table='mss_match_connect_links';
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store','Referrer-Policy':'no-referrer'};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json'}});
const landing=(ok:boolean)=>new Response(`<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>MSS Match Connect</title><body><h1>${ok?'Compte associé':'Connexion non finalisée'}</h1><p>${ok?'Reviens dans MSS et actualise les connexions.':'Reviens dans MSS, actualise les connexions et réessaie si nécessaire.'}</p><p>Tu peux fermer cet onglet.</p></body></html>`,{status:200,headers:{...headers,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'",'X-Content-Type-Options':'nosniff'}});
const callback=()=>{const url=new URL(httpsUrl(env('MSS_MC_CALLBACK_URL')));if(!url.pathname.endsWith('/match-connect/callback')||url.search)throw Error('Invalid callback configuration');return url.toString();};
const key=()=>keyFromSecret(env('MSS_MC_ENCRYPTION_KEY'));
async function ready(p:Provider){try{if(!config(p))return false;callback();await key();return true;}catch{return false;}}
async function remote(url:string,init:RequestInit){const r=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('Provider request failed');const body=await r.text();if(body.length>1_000_000)throw Error('Response too large');return JSON.parse(body);}
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 const isCallback=req.method==='GET' && new URL(req.url).pathname.endsWith('/callback');
 try {
  const url=env('SUPABASE_URL'),service=env('SUPABASE_SERVICE_ROLE_KEY');
  if(!url||!service)return isCallback?landing(false):json({ok:false,code:'backend_unconfigured'},503);
  const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  if(isCallback){
   const q=new URL(req.url).searchParams,state=q.get('state')||'',code=q.get('code')||'';
   if(!/^[A-Za-z0-9_-]{43}$/.test(state))return landing(false);
   // Atomic claim: only one callback may consume a live state. No owner from URL.
   const {data:row,error}=await db.from(table).update({phase:'exchanging',state_hash:null,updated_at:new Date().toISOString()}).eq('state_hash',await digest(state)).eq('phase','pending').gt('pending_until',new Date().toISOString()).select('*').maybeSingle();
   if(error||!row)return landing(false);
   const where=(patch:Record<string,unknown>)=>db.from(table).update(patch).eq('owner_id',row.owner_id).eq('provider',row.provider).eq('attempt_id',row.attempt_id).eq('phase','exchanging');
   try{
    const c=config(row.provider as Provider);if(!c||q.has('error')||!code||code.length>8192)throw Error('Authorization not granted');
    const encryption=await key();const verifier=await open(encryption,row.verifier_box,context(row.owner_id,row.provider,row.attempt_id,'verifier'));
    const form=new URLSearchParams({grant_type:'authorization_code',code,redirect_uri:callback(),code_verifier:verifier});
    const h:Record<string,string>={'Content-Type':'application/x-www-form-urlencoded','Accept':'application/json'};
    if(c.tokenAuth==='basic'){const encode=(v:string)=>new URLSearchParams({v}).toString().slice(2);h.Authorization='Basic '+btoa(encode(c.clientId)+':'+encode(c.clientSecret));}else{form.set('client_id',c.clientId);form.set('client_secret',c.clientSecret);}
    const tokens=await remote(c.tokenUrl,{method:'POST',headers:h,body:form});
    if(typeof tokens.access_token!=='string'||!tokens.access_token||tokens.access_token.length>16000||!/^bearer$/i.test(String(tokens.token_type||'')))throw Error('Invalid token');
    if(tokens.refresh_token!=null&&(typeof tokens.refresh_token!=='string'||tokens.refresh_token.length>16000))throw Error('Invalid refresh token');
    if(typeof tokens.scope==='string'&&tokens.scope.split(/\s+/).some((s:string)=>s&&!c.scope.split(/\s+/).includes(s)))throw Error('Unexpected scope');
    const profile=await remote(c.identityUrl,{headers:{Authorization:`Bearer ${tokens.access_token}`,Accept:'application/json'}});
    const external=identity(profile,c.identityIdField);if(!external)throw Error('Missing verified external identity');
    const ttl=Number(tokens.expires_in),expires=Number.isFinite(ttl)&&ttl>0&&ttl<315360000?new Date(Date.now()+ttl*1000).toISOString():null;
    const tokenBox=await seal(encryption,JSON.stringify({access_token:tokens.access_token,refresh_token:typeof tokens.refresh_token==='string'?tokens.refresh_token:null,scope:typeof tokens.scope==='string'?tokens.scope:c.scope}),context(row.owner_id,row.provider,row.attempt_id,'token'));
    const {data:done,error:writeError}=await where({phase:'connected',external_user_id:external,display_name:c.identityNameField?identity(profile,c.identityNameField)||null:null,expires_at:expires,token_box:tokenBox,verifier_box:null,pending_until:null,updated_at:new Date().toISOString()}).select('provider').maybeSingle();
    if(writeError||!done)throw Error('Connection no longer valid');return landing(true);
   }catch{await where({phase:'failed',verifier_box:null,pending_until:null,token_box:null,updated_at:new Date().toISOString()});return landing(false);}
  }
  if(req.method!=='POST')return json({ok:false,code:'method_not_allowed'},405);
  const auth=req.headers.get('Authorization')||'';if(!auth.startsWith('Bearer '))return json({ok:false,code:'auth_required'},401);
  const {data:userData,error:userError}=await db.auth.getUser(auth.slice(7));
  if(userError||!userData.user)return json({ok:false,code:'auth_required'},401);
  const owner=userData.user.id;
  const raw=await req.text();if(raw.length>4096)return json({ok:false,code:'invalid_request'},400);
  const body=JSON.parse(raw);if(!body||typeof body!=='object'||body.ownerId!==owner)return json({ok:false,code:'account_mismatch'},403);
  if(body.action==='status'){
   const {error:cleanupError}=await db.from(table).update({phase:'failed',state_hash:null,verifier_box:null,pending_until:null,updated_at:new Date().toISOString()}).eq('owner_id',owner).in('phase',['pending','exchanging']).lt('pending_until',new Date().toISOString());
   if(cleanupError)throw Error('DB error');
   const {data,error}=await db.from(table).select('provider,phase,external_user_id,display_name,expires_at,pending_until,updated_at').eq('owner_id',owner);
   if(error)throw Error('DB error');
   const items=await Promise.all(providers.map(async p=>{const r=data?.find(x=>x.provider===p);const available=await ready(p);const expired=(r?.phase==='pending'||r?.phase==='exchanging')&&(!r.pending_until||Date.parse(r.pending_until)<=Date.now());return {provider:p,available,historyAvailable:available&&!!historyConfig(p),historySelection:available&&!!historyConfig(p),historyDateFilter:!!historyConfig(p)?.sinceParam,status:expired?'failed':r?.phase||'disconnected',externalUserId:r?.phase==='connected'?r.external_user_id:null,displayName:r?.phase==='connected'?r.display_name:null,expiresAt:r?.phase==='connected'?r.expires_at:null};}));
   return json({ok:true,ownerId:owner,items});
  }
  const p=body.provider as Provider;if(!providers.includes(p))return json({ok:false,code:'invalid_provider'},400);
  if(body.action==='history'||body.action==='history_selected'){
   let selected:string[]|undefined;
   if(body.action==='history_selected'){try{selected=parseHistorySelection(body.selectedIds);}catch{return json({ok:false,code:'invalid_history_selection'},400);}}
   const c=config(p), hc=historyConfig(p);
   if(!c||!hc||!await ready(p))return json({ok:false,code:'history_unavailable'},409);
   let target:string;try{target=historyURL(hc,body.cursor,body.since);}catch{return json({ok:false,code:'invalid_history_filter'},400);}
   const lease=crypto.randomUUID(), now=new Date().toISOString();
   // Atomic per-account lease prevents concurrent refresh of rotating tokens.
   const {data:row,error:claimError}=await db.from(table).update({sync_lease:lease,sync_until:new Date(Date.now()+90000).toISOString()}).eq('owner_id',owner).eq('provider',p).eq('phase','connected').or(`sync_until.is.null,sync_until.lt.${now}`).select('*').maybeSingle();
   if(claimError)throw Error('DB error');if(!row)return json({ok:false,code:'history_busy_or_disconnected'},409);
   const owned=()=>db.from(table).update({sync_lease:null,sync_until:null}).eq('owner_id',owner).eq('provider',p).eq('attempt_id',row.attempt_id).eq('sync_lease',lease).eq('phase','connected');
   try{
    const encryption=await key(), aad=context(owner,p,row.attempt_id,'token');
    let token=JSON.parse(await open(encryption,row.token_box,aad)) as Token;
    if(row.expires_at&&Date.parse(row.expires_at)<=Date.now()+30000){
     if(!token.refresh_token)return json({ok:false,code:'reauthorization_required'},409);
     const form=new URLSearchParams({grant_type:'refresh_token',refresh_token:token.refresh_token});
     const h:Record<string,string>={'Content-Type':'application/x-www-form-urlencoded','Accept':'application/json'};
     if(c.tokenAuth==='basic'){const encode=(v:string)=>new URLSearchParams({v}).toString().slice(2);h.Authorization='Basic '+btoa(encode(c.clientId)+':'+encode(c.clientSecret));}else{form.set('client_id',c.clientId);form.set('client_secret',c.clientSecret);}
     const fresh=refreshedToken(await remote(c.tokenUrl,{method:'POST',headers:h,body:form}),token,c);token=fresh.token;
     const {data:updated,error:writeError}=await db.from(table).update({token_box:await seal(encryption,JSON.stringify(token),aad),expires_at:fresh.expiresAt,updated_at:new Date().toISOString()}).eq('owner_id',owner).eq('provider',p).eq('attempt_id',row.attempt_id).eq('sync_lease',lease).eq('phase','connected').select('provider').maybeSingle();
     if(writeError||!updated)throw Error('Connection no longer valid');
    }
    const profile=await remote(c.identityUrl,{headers:{Authorization:`Bearer ${token.access_token}`,Accept:'application/json'}});
    if(identity(profile,c.identityIdField)!==row.external_user_id)throw Error('External identity changed');
    const page=historyPage(await remote(target,{headers:{Authorization:`Bearer ${token.access_token}`,Accept:'application/json'}}),hc,p,row.external_user_id);
    let archived:number|undefined;
    if(body.archive===true||selected){
     let chosen=page.matches;
     if(selected){try{chosen=selectHistoryPage(page.matches,selected);}catch{return json({ok:false,code:'history_selection_changed'},409);}}
     const rows=chosen.map(m=>archiveRow(m,row.external_user_id));
     const {data:count,error:archiveError}=await db.rpc('mss_mc_archive_page',{p_owner:owner,p_provider:p,p_attempt:row.attempt_id,p_lease:lease,p_rows:rows});
     if(archiveError||typeof count!=='number')return json({ok:false,code:'archive_unavailable'},503);
     archived=count;
    }
    const {data:done,error:releaseError}=await owned().select('provider').maybeSingle();if(releaseError||!done)throw Error('Connection no longer valid');
    return json({ok:true,ownerId:owner,provider:p,...page,...(archived!==undefined?{archived}: {}),...(selected?{archivedSelectionCount:selected.length}:{})});
   }finally{await owned();}
  }
  if(body.action==='disconnect'){
   const {error}=await db.from(table).delete().eq('owner_id',owner).eq('provider',p);if(error)throw Error('DB error');return json({ok:true,ownerId:owner});
  }
  if(body.action!=='start')return json({ok:false,code:'invalid_action'},400);
  const c=config(p);if(!c||!await ready(p))return json({ok:false,code:'partner_unavailable'},409);
  const state=randomSecret(),verifier=randomSecret(),attempt=crypto.randomUUID();
  const values={owner_id:owner,provider:p,attempt_id:attempt,phase:'pending',state_hash:await digest(state),verifier_box:await seal(await key(),verifier,context(owner,p,attempt,'verifier')),pending_until:new Date(Date.now()+10*60*1000).toISOString(),token_box:null,external_user_id:null,display_name:null,expires_at:null,updated_at:new Date().toISOString()};
  // Insert if absent, otherwise replace only a non-connected attempt. Never silently overwrite a live grant.
  const {error:insertError}=await db.from(table).upsert(values,{onConflict:'owner_id,provider',ignoreDuplicates:true});if(insertError)throw Error('DB error');
  const {data:pending,error:pendingError}=await db.from(table).update(values).eq('owner_id',owner).eq('provider',p).neq('phase','connected').select('attempt_id').maybeSingle();
  if(pendingError)throw Error('DB error');if(!pending)return json({ok:false,code:'already_connected'},409);
  return json({ok:true,ownerId:owner,authorizationUrl:await authorizeUrl(c,callback(),state,verifier)});
 }catch{return isCallback?landing(false):json({ok:false,code:'match_connect_unavailable'},503);}
});
