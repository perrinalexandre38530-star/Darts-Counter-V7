import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
const base=resolve(import.meta.dirname,'..'),dir=await mkdtemp(resolve(tmpdir(),'live-v280-'));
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
 const {officialPlayerId,distinctOfficialPlayers,appendDartsArchiveMonth}=await import(pathToFileURL(await compile('src/sportsLive/dartsArchiveV254.ts')).href);
 const {verifiedDartsSummary}=await import(pathToFileURL(await compile('src/sportsLive/officialIdentityResultsModel.ts')).href);
 const {onRequestGet}=await import(pathToFileURL(await compile('functions/api/sports-live/[[path]].ts')).href);
 assert.equal(officialPlayerId('a'.repeat(121)),null);assert.equal(officialPlayerId('a'.repeat(120)),'a'.repeat(120));assert.equal(officialPlayerId({}),null);
 assert.equal(distinctOfficialPlayers({id:'p1',name:'Alex'},{id:'p2',name:'Alex'}),true);
 assert.equal(distinctOfficialPlayers({id:'p1',name:'Alex'},{id:'p1',name:'Alias'}),false);
 assert.equal(distinctOfficialPlayers({name:'Alex'},{name:'Alex'}),false);
 const row=(id,a,b)=>({id,competition:'Open',round:'Final',playedOn:'2025-01-01',winner:{id:a,name:'Alex',score:6},loser:{id:b,name:'Alex',score:0}});
 const items=[row('m1','p1','p2'),row('m2','p1','p1'),row('m3','p1',null),row('m4','p1'+'x'.repeat(120),'p2')];
 const saved=new Map();const bucket={get:async k=>saved.has(k)?{etag:'1',json:async()=>JSON.parse(saved.get(k))}:null,put:async(k,v)=>{saved.set(k,v);return {etag:'1'};}};
 const archive=await appendDartsArchiveMonth(bucket,'2025-01','dartup',items.map(x=>({...x,sourceName:'DartUP'})));assert.equal(archive.accepted,1);
 const origFetch=globalThis.fetch,origCaches=globalThis.caches;globalThis.caches={default:{match:async()=>null,put:async()=>{}}};
 try {
 for(const [provider,env] of [['dartup',{DARTUP_PARTNER_FEED_URL:'https://www.dartup.fr/feed',DARTUP_PARTNER_FEED_TOKEN:'test'}],['dartconnect',{DARTCONNECT_PARTNER_FEED_URL:'https://tv.dartconnect.com/feed',DARTCONNECT_PARTNER_FEED_TOKEN:'test'}]]){
 globalThis.fetch=async()=>Response.json({source:provider,schemaVersion:1,results:items});
 const req=new Request(`https://example.test/api/sports-live/darts/results-search?source=${provider}&playerId=p1`);
 const page=await(await onRequestGet({params:{path:['darts','results-search']},env,waitUntil:()=>{},request:req})).json();
 assert.equal(page.results.length,1,JSON.stringify(page));assert.equal(page.results[0].loser.id,'p2');
 const s=verifiedDartsSummary({status:'verified',sport:'darts',provider,external_id:'p1'},page.results);assert.equal(s.wins,1);assert.equal(s.competitions[0].finalWins,1);
 }
 globalThis.fetch=async()=>Response.json({data:[{id:'m1',played_on:'2025-01-01',competition:'Open',players:[{id:'p2',name:'Alex',score:0},{id:'p1',name:'Alex',score:6}],winner:{id:'p1',name:'Alex'},loser:{id:'p2',name:'Alex'}}]});
 const page=await(await onRequestGet({params:{path:['darts','results-search']},env:{DARTS_API_KEY:'test'},waitUntil:()=>{},request:new Request('https://example.test/api/sports-live/darts/results-search?source=dartsapi&playerId=p1')})).json();
 assert.equal(page.results[0].winner.score,6);assert.equal(page.results[0].loser.score,0);
 }finally{globalThis.fetch=origFetch;globalThis.caches=origCaches;}
 const sql=await readFile(resolve(base,'supabase/migrations/20261129211000_sport_identity_disputes_v280.sql'),'utf8');
 for(const guard of [/ENABLE ROW LEVEL SECURITY/,/REVOKE ALL ON public.mss_sport_identity_disputes/,/c.account_id=u/,/auth.uid\(\) IS DISTINCT FROM p_expected_account/,/pg_advisory_xact_lock/,/WHERE status='pending'/,/FOR SHARE/,/FOR UPDATE OF d/,/target=u/,/conflict_of_interest/,/dispute_rate_limit/])assert.match(sql,guard);
 assert.doesNotMatch(sql,/UPDATE public\.mss_sport_identity_claims/i);
 for(const file of ['SportIdentityDisputes','SportIdentityPanel','SportIdentityAdmin','OfficialIdentityResults']){
 const r=ts.transpileModule(await readFile(resolve(base,`src/sportsLive/${file}.tsx`),'utf8'),{fileName:file+'.tsx',reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}});assert.equal(r.diagnostics?.length||0,0,file);}
 console.log('V280 OK — strict identifiers, partner homonyms, archive, DartsAPI score fallback, observed finals, static dispute guards and TSX syntax.');
}finally{await rm(dir,{recursive:true,force:true});}
