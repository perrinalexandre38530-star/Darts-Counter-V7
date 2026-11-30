import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
const base=resolve(import.meta.dirname,'..'),dir=await mkdtemp(resolve(tmpdir(),'live-v281-'));
const seen=new Set();
async function compile(file){
  const src=resolve(base,file); const out=resolve(dir,file.replace(/\.tsx?$/,'.mjs'));
  if(seen.has(src))return out;seen.add(src);
  const result=ts.transpileModule(await readFile(src,'utf8'),{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}});
  assert.equal(result.diagnostics?.length||0,0,file);
  let code=result.outputText;
  for(const m of [...code.matchAll(/from\s+['"](\.[^'"]+)['"]/g)]){
    const dep=resolve(dirname(src),m[1]+'.ts').slice(base.length+1);
    const built=await compile(dep);code=code.replace(m[0],`from '${pathToFileURL(built).href}'`);
  }
  await mkdir(dirname(out),{recursive:true});await writeFile(out,code);return out;
}
try {
 const {onRequestGet}=await import(pathToFileURL(await compile('functions/api/sports-live/[[path]].ts')).href);
 const oldFetch=globalThis.fetch,oldCaches=globalThis.caches;
 globalThis.caches={default:{match:async()=>null,put:async()=>{}}};
 const date=new Date(Date.now()+86400000*5).toISOString();
 const fixtures=Array.from({length:85},(_,i)=>({id:`m${i}`,competition:'Test Open',startsAt:date,players:[{id:`p${i}`,name:'Alex'},{id:`q${i}`,name:'Alex'}]}));
 fixtures.push({...fixtures[0],id:'cancelled',status:'cancelled'},{...fixtures[0],id:'same',players:[{id:'a',name:'Alex'},{id:'a',name:'Alias'}]});
 globalThis.fetch=async url=>String(url).includes('tv.dartconnect.com/feed')?Response.json({source:'dartconnect',schemaVersion:1,generatedAt:new Date().toISOString(),fixtures}):new Response('',{status:503});
 const env={DARTCONNECT_PARTNER_FEED_URL:'https://tv.dartconnect.com/feed',DARTCONNECT_PARTNER_FEED_TOKEN:'test'};
 try {
 const response=await onRequestGet({params:{path:['darts','overview']},env,waitUntil:()=>{},request:new Request('https://example.test/api/sports-live/darts/overview?phase=calendar&lang=fr&v=19')});
 assert.equal(response.status,200);const body=await response.json();const rows=body.fixtures.filter(r=>r.sourceName==='DartConnect');assert.equal(rows.length,85);assert.equal(rows[84].players[0].id,'p84');
 }finally{globalThis.fetch=oldFetch;globalThis.caches=oldCaches;}
 for(const file of ['src/pages/agenda/MultisportAgendaPage.tsx','src/sportsLive/useVerifiedSportIdentities.ts','src/sportsLive/liveApi.ts','src/sportsLive/SportIdentityPanel.tsx']){
 const r=ts.transpileModule(await readFile(resolve(base,file),'utf8'),{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}});assert.equal(r.diagnostics?.length||0,0,file);}
 console.log('V281 route OK — 85 fixtures, cancellation and same ID rejected, TS/TSX syntax.');
}finally{await rm(dir,{recursive:true,force:true});}
