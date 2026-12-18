import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {webcrypto} from 'node:crypto';
const ts=createRequire(import.meta.url)('typescript');
const compile=p=>ts.transpileModule(readFileSync(new URL('../'+p,import.meta.url),'utf8'),{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const lib={};runInNewContext(compile('src/lib/webMusicRecognition.ts'),{exports:lib,Blob});
const generated=lib.encodeRecognitionWav({sampleRate:16000,numberOfChannels:2,length:160000,getChannelData:i=>new Float32Array(160000).fill(i===0?.1:.3)});
const wav=new Uint8Array(await generated.arrayBuffer()),header=new DataView(wav.buffer);assert.equal(generated.type,'audio/wav');assert.equal(wav.length,320044);assert.equal(Buffer.from(wav.slice(0,4)).toString(),'RIFF');assert.equal(header.getUint32(4,true),wav.length-8);assert.equal(header.getUint16(22,true),1);assert.equal(header.getUint32(24,true),16000);assert.equal(header.getUint16(34,true),16);assert.equal(header.getUint32(40,true),320000);assert.equal(header.getInt16(44,true),6553);assert.throws(()=>lib.encodeRecognitionWav({sampleRate:16000,numberOfChannels:1,length:2}),/recording/);
const audio=process.argv[2]?new Uint8Array(readFileSync(process.argv[2])):wav;
const db=new DatabaseSync(':memory:');const binding={prepare(sql){const stmt=db.prepare(sql);return{bind(...params){const bindings=Object.fromEntries(params.map((v,i)=>[String(i+1),v]));return{first:async()=>stmt.get(bindings)??null,run:async()=>stmt.run(bindings)};}};}};
const secret='test-secret-not-real';const env={MSS_MUSIC_RECOGNITION_PUBLIC:'true',MSS_AUDD_TOKEN:' '+secret+' ',CHALLENGE_DB:binding};const origin='https://multisports-scoring.pages.dev';let calls=0,reply,thrown;
const ex={};runInNewContext(compile('functions/api/music/recognize.ts'),{exports:ex,Response,Request,URL,Blob,FormData,crypto:webcrypto,TextEncoder,AbortSignal,Error,fetch:async(url,opts)=>{calls++;assert.equal(url,'https://api.audd.io/');if(opts.redirect==='error')throw new TypeError('Invalid redirect value. Use follow or manual.');assert.equal(opts.redirect,'manual');assert.equal(opts.body.get('api_token'),secret);const file=opts.body.get('file');assert.equal(file.name,'clip.wav');assert.equal(file.type,'audio/wav');assert.deepEqual(new Uint8Array(await file.arrayBuffer()),audio);if(thrown)throw thrown;return reply;}});
const send=(bytes=audio)=>ex.onRequestPost({request:new Request(origin+'/api/music/recognize',{method:'POST',headers:{origin,'cf-connecting-ip':calls<9?'192.0.2.1':'192.0.2.2','content-type':'audio/wav'},body:bytes}),env});
let bad=await send(new Uint8Array(2048));assert.equal(bad.status,415);assert.equal(calls,0);
reply=Response.json({status:'success',result:{title:'Track',artist:'Artist'}});assert.equal((await (await send()).json()).track.title,'Track');
reply=Response.json({status:'success',result:null});assert.equal((await (await send()).json()).track,null);
for(const code of [900,902,904,500,700]){reply=Response.json({status:'error',error:{error_code:code,error_message:secret}});const r=await send();assert.equal(r.status,502);const payload=await r.json();assert.equal(payload.providerCode,code);assert.equal(payload.providerStage,'api');assert.ok(!JSON.stringify(payload).includes(secret));if(code===902){assert.equal((await send()).status,429);assert.equal((await (await ex.onRequestGet({env})).json()).status,'provider-quota');env.MSS_MUSIC_RECOGNITION_PROVIDER_RESET='test-restored';}}
reply=new Response('<html>bad gateway</html>',{status:503});let result=await (await send()).json();assert.deepEqual(result,{error:'provider',providerStage:'response',providerHttp:503});
for(const status of [301,302,303,307,308]){reply=new Response(null,{status,headers:{location:'https://example.invalid/never-forward'}});const before=calls;const r=await send();assert.equal(r.status,502);assert.deepEqual(await r.json(),{error:'provider',providerStage:'redirect',providerHttp:status});assert.equal(calls,before+1);}
thrown=new Error('private network details');result=await (await send()).json();assert.deepEqual(result,{error:'provider',providerStage:'transport'});assert.equal(calls,14);
console.log('P17: PCM WAV header, mono downmix, clip length, WAV multipart transport, success/no match, 5 AudD errors, gateway and network failure, no secret exposure passed. AudD mocked.');

console.log('P18: legacy Workers redirect-mode regression and five blocked redirects passed; no forwarding or retry.');

const health=await ex.onRequestGet({env});assert.equal(health.headers.get('x-mss-music-revision'),'P22-V46');assert.equal((await health.json()).revision,'P22-V46');
const disabled=await ex.onRequestGet({env:{}});assert.equal((await disabled.json()).revision,'P22-V46');
console.log('P20-V42: recognition readiness revision verified for enabled and disabled service.');
