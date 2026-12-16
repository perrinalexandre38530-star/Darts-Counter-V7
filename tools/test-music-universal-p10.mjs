import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {webcrypto} from 'node:crypto';
const ts=createRequire(import.meta.url)('typescript');
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const compile=p=>{const r=ts.transpileModule(read(p),{fileName:p,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,esModuleInterop:true}});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,p);return r.outputText;};
const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE challenge_results (id INTEGER PRIMARY KEY, score INTEGER); INSERT INTO challenge_results VALUES (1,180);');
const wrap=db=>({prepare(sql){const stmt=db.prepare(sql);return{bind(...params){const bindings=Object.fromEntries(params.map((v,i)=>[String(i+1),v]));return{first:async()=>stmt.get(bindings)??null,run:async()=>stmt.run(bindings)};}};}});
const binding=wrap(db),origin='https://multisports-scoring.pages.dev';
const env={MSS_MUSIC_RECOGNITION_PUBLIC:'true',MSS_AUDD_TOKEN:'fake-not-a-real-token',CHALLENGE_DB:binding,MSS_MUSIC_RECOGNITION_TOTAL_LIMIT:'2'};
let upstream=0,fail=false,refuse=false;
const ex={};runInNewContext(compile('functions/api/music/recognize.ts'),{exports:ex,Response,Request,URL,Blob,FormData,crypto:webcrypto,TextEncoder,AbortSignal,fetch:async(url,opts)=>{upstream++;assert.equal(url,'https://api.audd.io/');assert.equal(opts.body.get('api_token'),env.MSS_AUDD_TOKEN);return fail?new Response(null,{status:500}):refuse?Response.json({status:'error',error:{error_code:900,error_message:'private upstream details'}}):Response.json({status:'success',result:{title:'Track',artist:'Artist'}});}});
const probe=async env=>(await ex.onRequestGet({env})).json();
const request=(ip)=>{const bytes=new Uint8Array(2048);bytes.set([0x1a,0x45,0xdf,0xa3]);return new Request(origin+'/api/music/recognize',{method:'POST',headers:{origin,'cf-connecting-ip':ip,'content-type':'audio/webm'},body:bytes});};
assert.equal((await probe({...env,MSS_MUSIC_RECOGNITION_PUBLIC:'false'})).status,'disabled');
// P14: trial deadline blocks GET and POST without spending quota or sending audio.
const expired={...env,MSS_MUSIC_RECOGNITION_TRIAL_END:'2000-01-01T00:00:00Z'};
assert.equal((await probe(expired)).status,'disabled');
assert.equal((await ex.onRequestPost({request:request('192.0.2.1'),env:expired})).status,503);
assert.equal(upstream,0);
assert.equal((await probe({...env,MSS_MUSIC_RECOGNITION_TRIAL_END:'invalid'})).status,'not-configured');
assert.equal((await probe({...env,MSS_MUSIC_RECOGNITION_TRIAL_END:'2026-02-31T00:00:00Z'})).status,'not-configured');

assert.equal(db.prepare("SELECT count(*) n FROM sqlite_master WHERE name='music_recognition_quota'").get().n,0,'no writes while disabled');
assert.equal((await probe({...env,MSS_AUDD_TOKEN:undefined})).status,'not-configured');
assert.equal((await probe({...env,MSS_MUSIC_RECOGNITION_DAILY_LIMIT:'0'})).status,'not-configured');
assert.equal((await probe({...env,CHALLENGE_DB:undefined})).status,'not-configured');
const broken={prepare(){throw Error('offline');}};
assert.equal((await probe({...env,CHALLENGE_DB:broken})).status,'quota-unavailable');
assert.equal((await probe({...env,MSS_MUSIC_RECOGNITION_TRIAL_END:'2099-01-01T00:00:00Z'})).status,'ready');
const ready=await probe(env);assert.equal(ready.enabled,true);assert.equal(ready.status,'ready');assert.ok(!JSON.stringify(ready).includes(env.MSS_AUDD_TOKEN));
assert.equal((await ex.onRequestPost({request:request('192.0.2.1'),env})).status,200);
fail=true;assert.equal((await ex.onRequestPost({request:request('192.0.2.2'),env})).status,502,'failure consumes budget');fail=false;
assert.equal((await probe(env)).status,'budget-exhausted');
assert.equal((await ex.onRequestPost({request:request('192.0.2.3'),env})).status,429);assert.equal(upstream,2);
assert.equal(db.prepare("select used from music_recognition_quota where day='9999-12-31' and bucket='lifetime'").get().used,2);
assert.equal(db.prepare('select score from challenge_results where id=1').get().score,180);
// Dedicated DB takes precedence over existing MSS DB and retains original isolation.
const dedicated=new DatabaseSync(':memory:');const env2={...env,MSS_MUSIC_RECOGNITION_QUOTA:wrap(dedicated),MSS_MUSIC_RECOGNITION_TOTAL_LIMIT:'10',MSS_MUSIC_RECOGNITION_DAILY_LIMIT:'1'};
assert.equal((await probe(env2)).enabled,true);assert.equal((await ex.onRequestPost({request:request('192.0.2.4'),env:env2})).status,200);assert.equal((await probe(env2)).status,'daily-quota');assert.equal(upstream,3);
// Parallel attempts cannot exceed a hard lifetime budget.
const concurrent=new DatabaseSync(':memory:');const env3={...env,MSS_MUSIC_RECOGNITION_QUOTA:wrap(concurrent),MSS_MUSIC_RECOGNITION_TOTAL_LIMIT:'3'};const before=upstream;
const results=await Promise.all(Array.from({length:8},(_,i)=>ex.onRequestPost({request:request('192.0.2.'+(10+i)),env:env3})));
assert.equal(results.filter(r=>r.status===200).length,3);assert.equal(upstream-before,3);
assert.equal((await probe(env3)).status,'budget-exhausted');
// P13: distinguish setup, global daily quota, and upstream rejection without leaking details.
const db13=new DatabaseSync(':memory:');const env13={...env,MSS_MUSIC_RECOGNITION_QUOTA:wrap(db13),MSS_MUSIC_RECOGNITION_TOTAL_LIMIT:'10',MSS_MUSIC_RECOGNITION_DAILY_LIMIT:'1'};
let r13=await ex.onRequestPost({request:request('192.0.2.31'),env:{...env13,MSS_AUDD_TOKEN:undefined}});
assert.equal(r13.status,503);assert.equal((await r13.json()).error,'not-configured');
refuse=true;r13=await ex.onRequestPost({request:request('192.0.2.31'),env:env13});refuse=false;
assert.equal(r13.status,502);assert.deepEqual(await r13.json(),{error:'provider',providerStage:'api',providerHttp:200,providerCode:900});
r13=await ex.onRequestPost({request:request('192.0.2.32'),env:env13});assert.equal(r13.status,429);assert.equal((await r13.json()).error,'daily-quota');
// Release discovery: numeric version, exclude drafts/missing assets, honor explicit pin.
const release={};const repo='owner/mss';let answer,urls=[];
const item=(v,opts={})=>({draft:false,prerelease:true,tag_name:'mss-desktop-v'+v,assets:[{name:'MSS-Desktop-Windows-x64.exe',state:'uploaded',size:1024,browser_download_url:`https://github.com/${repo}/releases/download/mss-desktop-v${v}/MSS-Desktop-Windows-x64.exe`}],...opts});
runInNewContext(compile('functions/api/music/desktop-download.ts'),{exports:release,Response,AbortSignal,fetch:async url=>{urls.push(url);return Response.json(answer);}});
const discover=async env=>(await release.onRequestGet({env})).json();
assert.equal((await discover({})).status,'not-configured');assert.equal(urls.length,0);
answer=[item('0.2.9'),item('0.2.10'),item('0.9.9',{draft:true}),item('1.0.0',{assets:[]}),item('0.3.0',{assets:[{name:'MSS-Desktop-Windows-x64.exe',state:'uploaded',size:1024,browser_download_url:'https://example.com/evil.exe'}]})];
assert.equal((await discover({MSS_DESKTOP_RELEASE_REPO:repo})).version,'0.2.10');assert.ok(urls.at(-1).endsWith('/releases?per_page=30'));
answer=item('0.2.9');assert.equal((await discover({MSS_DESKTOP_RELEASE_REPO:repo,MSS_DESKTOP_RELEASE_TAG:'mss-desktop-v0.2.9'})).version,'0.2.9');
assert.equal((await discover({MSS_DESKTOP_RELEASE_REPO:repo,MSS_DESKTOP_RELEASE_TAG:'mss-desktop-v0.2.8'})).status,'not-published');
answer=[];assert.equal((await discover({MSS_DESKTOP_RELEASE_REPO:repo})).status,'not-published');
for(const p of ['src/hooks/useWebMusicRecognition.ts','src/components/settings/WebMusicRecognitionPanel.tsx','src/components/settings/DesktopDownload.tsx'])compile(p);
assert.match(read('src/components/settings/WebMusicRecognitionPanel.tsx'),/r.refreshService/);
console.log('P10: existing D1 fallback, isolated challenge table, persistent budget, concurrent limit, safe readiness, release discovery and syntax passed. Provider and GitHub simulated.');
