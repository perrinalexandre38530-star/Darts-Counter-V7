// Optional recognition: explicit operator opt-in, server token and persistent budgets required.
// Audio only, no video, no recording storage or music history in MSS.
type Statement = { bind(...args: unknown[]): Statement; first<T=unknown>(): Promise<T|null>; run(): Promise<unknown> };
type QuotaDb = {prepare(sql:string):Statement};
type Env = { MSS_MUSIC_RECOGNITION_PUBLIC?: string; MSS_AUDD_TOKEN?: string; MSS_MUSIC_RECOGNITION_DAILY_LIMIT?: string; MSS_MUSIC_RECOGNITION_TOTAL_LIMIT?: string; MSS_MUSIC_RECOGNITION_TRIAL_END?: string; MSS_MUSIC_RECOGNITION_PROVIDER_RESET?: string; MSS_MUSIC_RECOGNITION_QUOTA?: QuotaDb; CHALLENGE_DB?: QuotaDb };
type Context = {request:Request;env:Env};
const REVISION='P22-V46';
// AudD's documented demonstration URL; never accept an arbitrary URL from a client.
const SAMPLE_URL='https://audd.tech/example1.mp3';
const SAMPLE_TYPE='application/x-mss-audd-test';
const MAX_BYTES=384*1024;
const MAX_WAV_BYTES=2304*1024;
const ORIGIN='https://multisports-scoring.pages.dev';
const response=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-mss-music-revision':REVISION}});
// A dedicated binding wins. When explicitly enabled, reuse the existing MSS D1
// binding if needed, in an isolated table; never touch challenge records.
const database=(env:Env)=>env.MSS_MUSIC_RECOGNITION_QUOTA||env.CHALLENGE_DB;
const numericLimit=(raw:string|undefined,fallback:number,max:number)=>{const n=raw===undefined?fallback:Number(raw);return Number.isSafeInteger(n)&&n>=1&&n<=max?n:0;};
const limit=(env:Env)=>numericLimit(env.MSS_MUSIC_RECOGNITION_DAILY_LIMIT,20,1000);
const totalLimit=(env:Env)=>numericLimit(env.MSS_MUSIC_RECOGNITION_TOTAL_LIMIT,250,100000);
const LIFE_DAY='9999-12-31';
const LIFE_BUCKET='lifetime';
// An explicit operator reset is needed only after AudD credit has really been restored.
const providerBlock=(env:Env)=>'audd-blocked:'+(/^[A-Za-z0-9._-]{1,64}$/.test(env.MSS_MUSIC_RECOGNITION_PROVIDER_RESET||'')?env.MSS_MUSIC_RECOGNITION_PROVIDER_RESET:'initial');
const schema='CREATE TABLE IF NOT EXISTS music_recognition_quota (day TEXT NOT NULL, bucket TEXT NOT NULL, used INTEGER NOT NULL CHECK (used >= 0), PRIMARY KEY(day,bucket))';
const initialized=new WeakMap<QuotaDb,Promise<unknown>>();
function ensureSchema(db:QuotaDb){
  const existing=initialized.get(db);if(existing)return existing;
  const work=Promise.resolve().then(()=>db.prepare(schema).bind().run());
  initialized.set(db,work);void work.catch(()=>{if(initialized.get(db)===work)initialized.delete(db);});return work;
}
function configuration(env:Env){
  if(env.MSS_MUSIC_RECOGNITION_PUBLIC!=='true')return 'disabled';
  // Optional operator-set trial cutoff, fail closed for an invalid date.
  if(env.MSS_MUSIC_RECOGNITION_TRIAL_END!==undefined){
    const cutoff=env.MSS_MUSIC_RECOGNITION_TRIAL_END;
    const stamp=Date.parse(cutoff);
    if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(cutoff)||!Number.isFinite(stamp)||new Date(stamp).toISOString()!==cutoff.replace('Z','.000Z'))return 'not-configured';
    if(Date.now()>=stamp)return 'disabled';
  }
  if(!env.MSS_AUDD_TOKEN?.trim()||!database(env)||!limit(env)||!totalLimit(env))return 'not-configured';
  return 'ready';
}
const today=()=>new Date().toISOString().slice(0,10);
async function count(db:QuotaDb,day:string,bucket:string){const row=await db.prepare('SELECT used FROM music_recognition_quota WHERE day=?1 AND bucket=?2').bind(day,bucket).first<{used:number}>();return row?.used??0;}
export async function onRequestGet({env}:Context){
  const config=configuration(env);if(config!=='ready')return response({revision:REVISION,enabled:false,provider:'AudD',status:config});
  try{
    const db=database(env)!;await ensureSchema(db);
    if(await count(db,LIFE_DAY,providerBlock(env)))return response({revision:REVISION,enabled:false,provider:'AudD',status:'provider-quota',providerCode:902});
    if(await count(db,LIFE_DAY,LIFE_BUCKET)>=totalLimit(env))return response({revision:REVISION,enabled:false,provider:'AudD',status:'budget-exhausted'});
    if(await count(db,today(),'global')>=limit(env))return response({revision:REVISION,enabled:false,provider:'AudD',status:'daily-quota'});
    return response({revision:REVISION,enabled:true,provider:'AudD',status:'ready',sampleTest:true});
  }catch{return response({revision:REVISION,enabled:false,provider:'AudD',status:'quota-unavailable'});}
}
const text=(v:unknown)=>typeof v==='string'?v.trim().slice(0,300):'';
export function mapRecognition(body:any){
  if(body?.status!=='success')throw new Error('provider');
  const r=body.result;if(r===null||(Array.isArray(r)&&r.length===0))return null;
  if(!r||typeof r!=='object'||Array.isArray(r))throw new Error('provider');
  const title=text(r.title);if(!title)throw new Error('provider');
  const images=Array.isArray(r.spotify?.album?.images)?r.spotify.album.images:[];
  const image=images.map((i:any)=>i?.url).find((s:unknown)=>typeof s==='string'&&/^https:\/\/i\.scdn\.co\/image\/[a-zA-Z0-9]+$/.test(s));
  return {title,artist:text(r.artist),album:text(r.album),albumImage:image||undefined};
}
async function boundedBody(request:Request,max=MAX_BYTES,min=1024){
  const reader=request.body?.getReader();if(!reader)return null;
  let length=0;const chunks:Uint8Array[]=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;if(!value)continue;length+=value.length;if(length>max){await reader.cancel();return null;}chunks.push(value);}}
  finally{reader.releaseLock();}
  if(length<min)return null;
  const bytes=new Uint8Array(length);let off=0;for(const c of chunks){bytes.set(c,off);off+=c.length;}
  return bytes;
}
export async function onRequestPost({request,env}:Context){
  const config=configuration(env);if(config!=='ready')return response({error:config},503);
  if(new URL(request.url).origin!==ORIGIN||request.headers.get('origin')!==ORIGIN)return response({error:'origin'},403);
  const ip=request.headers.get('cf-connecting-ip');if(!ip||ip.length>100)return response({error:'origin'},403);
  const type=(request.headers.get('content-type')||'').split(';')[0];
  const sample=type===SAMPLE_TYPE;
  if(sample&&new URL(request.url).searchParams.get('test')!=='sample')return response({error:'format'},415);
  if(!sample&&!['audio/webm','audio/ogg','audio/mp4','audio/wav'].includes(type))return response({error:'format'},415);
  const maxBytes=type==='audio/wav'?MAX_WAV_BYTES:MAX_BYTES;
  const declared=Number(request.headers.get('content-length'));if(declared>maxBytes)return response({error:'size'},413);
  try{
    if(sample){const marker=await boundedBody(request,6,6);if(!marker||String.fromCharCode(...marker)!=='sample')return response({error:'format'},415);}
    const audio=sample?null:await boundedBody(request,maxBytes);if(!sample&&!audio)return response({error:'size'},413);
    // Reject obvious non-audio data before spending quota; container is decoded by AudD.
    const valid=sample||!!audio&&(type==='audio/wav'?audio.length>=44&&String.fromCharCode(...audio.subarray(0,4))==='RIFF'&&String.fromCharCode(...audio.subarray(8,12))==='WAVE':type==='audio/webm'?audio[0]===0x1a&&audio[1]===0x45&&audio[2]===0xdf&&audio[3]===0xa3:type==='audio/ogg'?String.fromCharCode(...audio.subarray(0,4))==='OggS':String.fromCharCode(...audio.subarray(4,8))==='ftyp');
    if(!valid)return response({error:'format'},415);
    // Only canonical bounded PCM from P21 may exceed the legacy 384 KiB cap.
    if(audio&&audio.length>MAX_BYTES){
      const v=new DataView(audio.buffer,audio.byteOffset,audio.byteLength),channels=v.getUint16(22,true),data=v.getUint32(40,true);
      if(type!=='audio/wav'||v.getUint32(4,true)!==audio.length-8||v.getUint32(12)!==0x666d7420||v.getUint32(16,true)!==16||v.getUint16(20,true)!==1||(channels!==1&&channels!==2)||v.getUint32(24,true)!==44100||v.getUint16(34,true)!==16||v.getUint16(32,true)!==channels*2||v.getUint32(28,true)!==44100*channels*2||v.getUint32(36)!==0x64617461||data!==audio.length-44||data%(channels*2)!==0||data<44100*channels*2*8||data>44100*channels*2*12)return response({error:'format'},415);
    }
    const day=today();
    // A daily keyed hash avoids storing raw IPs. Only counters are stored, not music or clips.
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.MSS_AUDD_TOKEN!),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    const id=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(day+'|'+ip))),x=>x.toString(16).padStart(2,'0')).join('');
    const db=database(env)!;await ensureSchema(db);
    if(await count(db,LIFE_DAY,providerBlock(env)))return response({error:'provider-quota',providerCode:902},429);
    const consume=(day:string,bucket:string,cap:number)=>db.prepare('INSERT INTO music_recognition_quota(day,bucket,used) VALUES (?1,?2,1) ON CONFLICT(day,bucket) DO UPDATE SET used=used+1 WHERE used<?3 RETURNING used').bind(day,bucket,cap).first();
    if(!await consume(day,'client:'+id,12))return response({error:'quota'},429);
    if(!await consume(day,'global',limit(env)))return response({error:'daily-quota'},429);
    // Reserve a lifetime request before sending any audio. Failed attempts count too.
    // Sequential reservations can conservatively consume daily quota but cannot exceed either budget.
    if(!await consume(LIFE_DAY,LIFE_BUCKET,totalLimit(env)))return response({error:'budget-exhausted'},429);
    // Daily global budget is atomically consumed before the provider call, including failed attempts.
    await db.prepare('DELETE FROM music_recognition_quota WHERE day < ?1').bind(day).run();
    const form=new FormData();form.set('api_token',env.MSS_AUDD_TOKEN!.trim());form.set('return','spotify');if(sample)form.set('url',SAMPLE_URL);else form.set('file',new Blob([audio!],{type}),'clip.'+(type==='audio/webm'?'webm':type==='audio/ogg'?'ogg':type==='audio/wav'?'wav':'m4a'));
    try{
      const finalConfig=configuration(env);if(finalConfig!=='ready')return response({error:finalConfig},503);
      if(await count(db,LIFE_DAY,providerBlock(env)))return response({error:'provider-quota',providerCode:902},429);
      const upstream=await fetch('https://api.audd.io/',{method:'POST',body:form,redirect:'manual',signal:AbortSignal.timeout(15000)});
      // Workers with the project's compatibility date do not support redirect:'error'.
      // Manual mode never follows a redirect; reject it before parsing, without forwarding secrets.
      if([301,302,303,307,308].includes(upstream.status))return response({error:'provider',providerStage:'redirect',providerHttp:upstream.status},502);
      // Never return upstream messages, credentials, request data or arbitrary JSON.
      let body:any;try{body=await upstream.json();}catch{return response({error:'provider',providerStage:'response',providerHttp:upstream.status},502);}
      if(body?.status==='error'){
        const code=Number(body.error?.error_code);
        if(code===902){try{await consume(LIFE_DAY,providerBlock(env),1);}catch{/* retain provider diagnostic if D1 write fails */}}
        return response({error:'provider',providerStage:'api',providerHttp:upstream.status,...(Number.isSafeInteger(code)&&code>0&&code<=99999?{providerCode:code}:{})},502);
      }
      if(!upstream.ok||body?.status!=='success')return response({error:'provider',providerStage:'response',providerHttp:upstream.status},502);
      let track;try{track=mapRecognition(body);}catch{return response({error:'provider',providerStage:'response',providerHttp:upstream.status},502);}
      return response({track,...(sample?{sampleTest:true}: {})});
    }catch(e){return response({error:'provider',providerStage:e instanceof Error&&e.name==='TimeoutError'?'timeout':'transport'},502);}
  }catch{return response({error:'unavailable'},503);}
}
