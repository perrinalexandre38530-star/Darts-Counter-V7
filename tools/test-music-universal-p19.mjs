import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
const ts=createRequire(import.meta.url)('typescript');
const path='functions/api/music/desktop-download.ts';
const source=readFileSync(new URL('../'+path,import.meta.url),'utf8');
const repo='perrinalexandre38530-star/Darts-Counter-V7', tag='mss-desktop-v0.2.3';
const url=`https://github.com/${repo}/releases/download/${tag}/MSS-Desktop-Windows-x64.exe`;
const release={draft:false,prerelease:true,tag_name:tag,assets:[{name:'MSS-Desktop-Windows-x64.exe',state:'uploaded',size:2640481,browser_download_url:url}]};
let calls=0, reply;
const fetch=async (u,o)=>{calls++;assert.ok(u.startsWith(`https://api.github.com/repos/${repo}/releases`));if(o.redirect==='error')throw new TypeError('legacy Workers redirect mode');assert.equal(o.redirect,'manual');return reply;};
function load(s){const ex={};const compiled=ts.transpileModule(s,{fileName:path,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});assert.equal(compiled.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);runInNewContext(compiled.outputText,{exports:ex,Response,AbortSignal,fetch});return ex;}
const env={MSS_DESKTOP_RELEASE_REPO:repo};const previous=load(source.replace("redirect:'manual'","redirect:'error'"));reply=Response.json([release]);assert.equal((await (await previous.onRequestGet({env})).json()).available,false);
const fixed=load(source);const get=async (e=env)=>{const r=await fixed.onRequestGet({env:e});assert.equal(r.headers.get('cache-control'),'no-store');const result=await r.json();assert.equal(result.revision,'P20-V42');assert.equal(r.headers.get('x-mss-music-revision'),'P20-V42');return result;};
let result=await get();assert.equal(result.available,true);assert.equal(result.url,url);assert.equal(result.pilot,true);assert.equal(result.version,'0.2.3');
for(const status of [301,302,303,307,308]){reply=new Response(null,{status,headers:{location:'https://example.invalid'}});const before=calls;result=await get();assert.equal(result.available,false);assert.equal(result.reason,'github-redirect');assert.equal(calls,before+1);}
reply=Response.json([{...release,draft:true}]);assert.equal((await get()).status,'not-published');
reply=Response.json([{...release,assets:[{...release.assets[0],browser_download_url:'https://example.invalid/fake.exe'}]}]);assert.equal((await get()).available,false);
reply=new Response(null,{status:403});assert.equal((await get()).githubHttp,403);
const before=calls;assert.equal((await get({})).status,'not-configured');assert.equal(calls,before);
console.log('P19: legacy redirect failure reproduced, published pilot selected, no redirects followed, draft and foreign download rejected, diagnostics and revision passed. GitHub transport simulated.');
