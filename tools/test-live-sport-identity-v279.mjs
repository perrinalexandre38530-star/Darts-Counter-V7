import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
const base=resolve(import.meta.dirname,'..'),dir=await mkdtemp(resolve(tmpdir(),'live-v278-'));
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
 const {verifiedDartsSummary}=await import(pathToFileURL(await compile('src/sportsLive/officialIdentityResultsModel.ts')).href);
 const {prepareDartsArchiveMatcher}=await import(pathToFileURL(await compile('src/sportsLive/dartsArchiveV254.ts')).href);
 const {onRequestGet}=await import(pathToFileURL(await compile('functions/api/sports-live/[[path]].ts')).href);
 const claim={status:'verified',sport:'darts',provider:'dartsapi',external_id:'id1',player_name:'Alex'};
 const r=(id,player,source='DartsAPI')=>({id,playedOn:'2025-01-01',competition:'Test',sourceName:source,winner:{id:player,name:'Alex',score:3},loser:{id:'other',name:'Opponent',score:0}});
 const input=[r('m1','id1'),r('m2','id2'),r('m3',null),r('m4','id1','DartUP'),r('m1','id1')];
 assert.equal(verifiedDartsSummary(claim,input).matches,1);assert.equal(verifiedDartsSummary({...claim,status:'pending'},input).matches,0);assert.equal(verifiedDartsSummary(claim,[{...r('m5','id1'),winner:{id:'id1',name:'Alex',score:null}}]).matches,0);
 const match=prepareDartsArchiveMatcher({q:'',year:'',competition:'',country:'',level:'',source:'dartsapi',playerId:'id1'});assert.deepEqual(input.filter(match).map(x=>x.id),['m1','m1']);
 const sql=await readFile(resolve(base,'supabase/migrations/20261129203000_sport_identity_review_v279.sql'),'utf8');assert.match(sql,/REVOKE ALL ON public.mss_sport_identity_operators/);assert.match(sql,/auth.uid\(\)/);assert.match(sql,/target=u/);assert.match(sql,/FOR SHARE/);assert.match(sql,/independent_proof_required/);assert.match(sql,/mss_sport_identity_review\(p_claim_id/);assert.match(sql,/proof_method=p_proof_method/);
 const origFetch=globalThis.fetch,origCaches=globalThis.caches;globalThis.caches={default:{match:async()=>null,put:async()=>{}}};
 const ctx=(sport,query,env)=>({params:{path:[sport,'results-search']},env,waitUntil:()=>{},request:new Request(`https://example.test/api/sports-live/${sport}/results-search?${query}`)});
 try {
 const event={id:'ev_abc123',name:'Open Test',start_date:'2025-01-01'};
 const row=(id,status,a,b,event_id='ev_abc123')=>({id,event_id,status,date:'2025-01-02',sides:[{name:'A'},{name:'B'}],score:[a,b]});
 let calls=0;globalThis.fetch=async url=>{calls++;const u=String(url);assert.match(u,/tabletennisapi.com/);return Response.json({data:u.includes('/events?')?[event]:[row('tt1','finished',0,3),row('tt2','finished',null,3),row('tt3','live',2,1),row('tt4','finished',false,3),row('tt5','finished',3,0,'ev_other'),row('tt6','finished',2,2)]});};
 const q='year=2025&competition=Open%20Test';const tt=await(await onRequestGet(ctx('pingpong',q,{TABLE_TENNIS_API_KEY:'test'}))).json();assert.equal(tt.results.length,1);assert.equal(tt.results[0].winner.name,'B');assert.equal(tt.results[0].loser.score,0);assert.equal(calls,2);
 await onRequestGet(ctx('petanque',q,{TABLE_TENNIS_API_KEY:'test'}));assert.equal(calls,2);
 const no=await(await onRequestGet(ctx('pingpong',q,{}))).json();assert.equal(no.providers.find(p=>p.id==='tabletennisapi').state,'unconfigured');
 const darts=await(await onRequestGet(ctx('darts','playerId=id1&source=dartsapi',{}))).json();assert.ok(Array.isArray(darts.results));
 assert.equal((await onRequestGet(ctx('darts','playerId=id1',{}))).status,400);
 globalThis.fetch=async url=>{const u=new URL(String(url));assert.equal(u.pathname,'/v1/results');assert.equal(u.searchParams.get('player_id'),'id1');return Response.json({data:[{id:'m1',played_on:'2025-01-01',competition:'Test',winner:{id:'id1',name:'Alias',score:3},loser:{id:'other',name:'B',score:0}},{id:'m2',played_on:'2025-01-01',competition:'Test',winner:{id:'id2',name:'Alex',score:3},loser:{id:'other',name:'B',score:0}}]});};
 const exact=await(await onRequestGet(ctx('darts','playerId=id1&source=dartsapi',{DARTS_API_KEY:'test'}))).json();assert.equal(exact.results.length,1);assert.equal(exact.results[0].winner.name,'Alias');
 }finally{globalThis.fetch=origFetch;globalThis.caches=origCaches;}
 for(const file of ['src/sportsLive/SportIdentityPanel.tsx','src/sportsLive/SportIdentityAdmin.tsx','src/sportsLive/OfficialIdentityResults.tsx']){const result=ts.transpileModule(await readFile(resolve(base,file),'utf8'),{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}});assert.equal(result.diagnostics?.length||0,0,file);}
 console.log('V279 OK — strict provider ID, homonyms, alias, pending, archive filter, darts route, TT final scores and SQL static guards.');
}finally{await rm(dir,{recursive:true,force:true});}
