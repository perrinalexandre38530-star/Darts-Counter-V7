// Optional recognition, never enabled unless the operator configures both a token and a quota DB.
// Audio only, no video, no recording storage or music history in MSS.
type Statement = { bind(...args: unknown[]): Statement; first<T=unknown>(): Promise<T|null>; run(): Promise<unknown> };
type Env = { MSS_MUSIC_RECOGNITION_PUBLIC?: string; MSS_AUDD_TOKEN?: string; MSS_MUSIC_RECOGNITION_DAILY_LIMIT?: string; MSS_MUSIC_RECOGNITION_QUOTA?: {prepare(sql:string):Statement} };
type Context = {request:Request;env:Env};
const MAX_BYTES=384*1024;
const ORIGIN='https://multisports-scoring.pages.dev';
const response=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const limit=(env:Env)=>{const n=Number(env.MSS_MUSIC_RECOGNITION_DAILY_LIMIT);return Number.isInteger(n)&&n>=1&&n<=1000?n:0;};
const configured=(env:Env)=>env.MSS_MUSIC_RECOGNITION_PUBLIC==='true'&&!!env.MSS_AUDD_TOKEN?.trim()&&!!env.MSS_MUSIC_RECOGNITION_QUOTA&&limit(env)>0;
export function onRequestGet({env}:Context){return response({enabled:configured(env),provider:'AudD'});}
const text=(v:unknown)=>typeof v==='string'?v.trim().slice(0,300):'';
export function mapRecognition(body:any){
  if(body?.status!=='success')throw new Error('provider');
  const r=body.result;if(!r)return null;
  const title=text(r.title);if(!title)return null;
  const images=Array.isArray(r.spotify?.album?.images)?r.spotify.album.images:[];
  const image=images.map((i:any)=>i?.url).find((s:unknown)=>typeof s==='string'&&/^https:\/\/i\.scdn\.co\/image\/[a-zA-Z0-9]+$/.test(s));
  return {title,artist:text(r.artist),album:text(r.album),albumImage:image||undefined};
}
async function boundedBody(request:Request){
  const reader=request.body?.getReader();if(!reader)return null;
  let length=0;const chunks:Uint8Array[]=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;if(!value)continue;length+=value.length;if(length>MAX_BYTES){await reader.cancel();return null;}chunks.push(value);}}
  finally{reader.releaseLock();}
  if(length<1024)return null;
  const bytes=new Uint8Array(length);let off=0;for(const c of chunks){bytes.set(c,off);off+=c.length;}
  return bytes;
}
export async function onRequestPost({request,env}:Context){
  if(!configured(env))return response({error:'disabled'},503);
  if(new URL(request.url).origin!==ORIGIN||request.headers.get('origin')!==ORIGIN)return response({error:'origin'},403);
  const ip=request.headers.get('cf-connecting-ip');if(!ip||ip.length>100)return response({error:'origin'},403);
  const type=(request.headers.get('content-type')||'').split(';')[0];
  if(!['audio/webm','audio/ogg','audio/mp4'].includes(type))return response({error:'format'},415);
  const declared=Number(request.headers.get('content-length'));if(declared>MAX_BYTES)return response({error:'size'},413);
  try{
    const audio=await boundedBody(request);if(!audio)return response({error:'size'},413);
    // Reject obvious non-audio data before spending quota; container is decoded by AudD.
    const valid=type==='audio/webm'?audio[0]===0x1a&&audio[1]===0x45&&audio[2]===0xdf&&audio[3]===0xa3:type==='audio/ogg'?String.fromCharCode(...audio.subarray(0,4))==='OggS':String.fromCharCode(...audio.subarray(4,8))==='ftyp';
    if(!valid)return response({error:'format'},415);
    const day=new Date().toISOString().slice(0,10);
    // A daily keyed hash avoids storing raw IPs. Only counters are stored, not music or clips.
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.MSS_AUDD_TOKEN!),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    const id=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(day+'|'+ip))),x=>x.toString(16).padStart(2,'0')).join('');
    const db=env.MSS_MUSIC_RECOGNITION_QUOTA!;
    const consume=(bucket:string,cap:number)=>db.prepare('INSERT INTO music_recognition_quota(day,bucket,used) VALUES (?1,?2,1) ON CONFLICT(day,bucket) DO UPDATE SET used=used+1 WHERE used<?3 RETURNING used').bind(day,bucket,cap).first();
    if(!await consume('client:'+id,12)||!await consume('global',limit(env)))return response({error:'quota'},429);
    // Daily global budget is atomically consumed before the provider call, including failed attempts.
    await db.prepare('DELETE FROM music_recognition_quota WHERE day < ?1').bind(day).run();
    const form=new FormData();form.set('api_token',env.MSS_AUDD_TOKEN!);form.set('return','spotify');form.set('file',new Blob([audio],{type}),'clip.'+(type==='audio/webm'?'webm':type==='audio/ogg'?'ogg':'m4a'));
    const upstream=await fetch('https://api.audd.io/',{method:'POST',body:form,redirect:'error',signal:AbortSignal.timeout(15000)});
    if(!upstream.ok)return response({error:'provider'},502);
    return response({track:mapRecognition(await upstream.json())});
  }catch{return response({error:'unavailable'},503);}
}
