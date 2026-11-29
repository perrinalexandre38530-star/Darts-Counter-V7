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
 const {footballSearchPlan,footballFinalRows,footballProviderCountry}=await import(pathToFileURL(await compile('src/sportsLive/footballHistorySearch.ts')).href);
 const {dartsIdentityCandidate,validIdentityCandidate,isVerifiedIdentity,SPORT_IDENTITY_PROVIDERS}=await import(pathToFileURL(await compile('src/sportsLive/sportIdentityModel.ts')).href);
 const {onRequestGet}=await import(pathToFileURL(await compile('functions/api/sports-live/[[path]].ts')).href);
 const now=new Date('2026-11-29T12:00:00Z');
 const filters={year:'2025',competition:'Ligue 1',country:'FR',source:''};
 const p=footballSearchPlan(filters,'',now);assert.equal(p.season,'2025');assert.equal(footballSearchPlan(filters,p.nextCursor,now).season,'2024');assert.equal(footballSearchPlan(filters,'fd:PL:2025:previous',now),null);assert.equal(footballSearchPlan({...filters,country:'DE'},'',now),null);assert.equal(footballSearchPlan({...filters,competition:''},'',now),null);assert.match(footballSearchPlan({...filters,year:'',competition:''},'',now).path,/dateTo=2026-11-30/);
 const m=(id,status,home,away,date='2025-09-01')=>({id,status,utcDate:date+'T12:00:00Z',homeTeam:{name:'Home '+id,id:100+id},awayTeam:{name:'Away '+id,id:200+id},competition:{code:'FL1',name:'Ligue 1'},score:{fullTime:{home,away}}});
 const input=[m(1,'FINISHED',0,0),m(2,'FINISHED',null,1),m(3,'TIMED',0,0),m(4,'CANCELLED',2,0),m(5,'FINISHED',1,3),m(5,'FINISHED',1,3),m(6,'FINISHED',3,1,'2026-01-01')];
 assert.deepEqual(footballFinalRows({matches:input},p).map(x=>x.id),[1,5,6]);assert.equal(footballProviderCountry(input[0],null),'FR');assert.throws(()=>footballFinalRows({competition:{code:'PL'},matches:input},p));
 const candidate=dartsIdentityCandidate({key:JSON.stringify(['dartconnect','id','abc-123','']),source:'DartConnect',name:'Test',verifiedId:true});assert.ok(candidate);assert.ok(validIdentityCandidate(candidate));assert.equal(dartsIdentityCandidate({key:JSON.stringify(['dartconnect','name','test','FR']),source:'DartConnect',name:'Test',verifiedId:true}),null);assert.equal(validIdentityCandidate({...candidate,provider:'ffpjp'}),false);assert.equal(isVerifiedIdentity({status:'pending'}),false);assert.equal(isVerifiedIdentity({status:'verified'}),true);
 const sql=await readFile(resolve(base,'supabase/migrations/20261129193000_sport_identity_claims_v278.sql'),'utf8');
 for(const [sport,provider] of SPORT_IDENTITY_PROVIDERS)assert.ok(sql.includes(`('${sport}','${provider}')`));
 assert.match(sql,/UNIQUE INDEX mss_sport_identity_one_owner[^;]+WHERE status='verified'/);assert.match(sql,/account_id=auth.uid\(\)/);assert.match(sql,/u IS DISTINCT FROM p_expected_account/);assert.match(sql,/pg_advisory_xact_lock/);assert.match(sql,/mss_sport_identity_review\(uuid,text,text,text,text\) TO service_role/);assert.doesNotMatch(sql,/GRANT EXECUTE[^;]*mss_sport_identity_review[^;]*TO authenticated/);assert.match(sql,/REVOKE ALL ON public.mss_sport_identity_claims/);
 const origFetch=globalThis.fetch,origCaches=globalThis.caches;globalThis.caches={default:{match:async()=>null,put:async()=>{}}};
 const ctx=(sport,query,env)=>({params:{path:[sport,'results-search']},env,waitUntil:()=>{},request:new Request(`https://example.test/api/sports-live/${sport}/results-search?${query}`)});
 try {
  let calls=0;globalThis.fetch=async url=>{calls++;assert.match(String(url),/football-data\.org\/v4\/competitions\/FL1\/matches/);const season=new URL(String(url)).searchParams.get('season');return Response.json({competition:{code:'FL1',name:'Ligue 1'},filters:{season},matches:season==='2025'?input:[m(8,'FINISHED',2,1,'2025-03-01')]});};
  const query='year=2025&competition=Ligue%201&country=FR';
  const first=await(await onRequestGet(ctx('foot',query,{FOOTBALL_DATA_API_KEY:'test'}))).json();assert.equal(first.results.length,2);assert.equal(first.results.find(x=>x.id==='1').winner.score,0);assert.equal(first.results.find(x=>x.id==='5').winner.score,3);assert.equal(first.nextProviderCursor,'fd:FL1:2025:previous');
  const second=await(await onRequestGet(ctx('foot',query+'&cursor='+encodeURIComponent(first.nextProviderCursor),{FOOTBALL_DATA_API_KEY:'test'}))).json();assert.equal(second.results.length,1);assert.equal(second.nextProviderCursor,null);assert.equal(calls,2);
  await onRequestGet(ctx('petanque',query,{FOOTBALL_DATA_API_KEY:'test'}));await onRequestGet(ctx('foot',query+'&skipProviders=1',{FOOTBALL_DATA_API_KEY:'test'}));assert.equal(calls,2);
  const missing=await(await onRequestGet(ctx('foot',query,{}))).json();assert.equal(missing.providers.find(p=>p.id==='football-data').state,'unconfigured');
  globalThis.fetch=async()=>new Response('',{status:403});const forbidden=await(await onRequestGet(ctx('foot',query,{FOOTBALL_DATA_API_KEY:'test'}))).json();assert.equal(forbidden.providers.find(p=>p.id==='football-data').state,'restricted');assert.ok(forbidden.nextProviderCursor);
 }finally{globalThis.fetch=origFetch;globalThis.caches=origCaches;}
 for(const file of ['src/pages/Profiles.tsx','src/sportsLive/SportIdentityPanel.tsx','src/sportsLive/DartsPlayerDirectory.tsx','src/sportsLive/DartsResultsExplorer.tsx','src/sportsLive/dartsResultsSearch.ts']) {const result=ts.transpileModule(await readFile(resolve(base,file),'utf8'),{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}});assert.equal(result.diagnostics?.length||0,0,file);}
 console.log('V278 OK — football provider route (mock), seasons, filters, true 0-0, no cross-sport, candidate model, static SQL permissions, TS syntax.');
}finally{await rm(dir,{recursive:true,force:true});}
