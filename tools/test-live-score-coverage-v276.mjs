import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
const base=resolve(import.meta.dirname,'..'),dir=await mkdtemp(resolve(tmpdir(),'live-v276-'));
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
try{
 const {readManagedOverview}=await import(pathToFileURL(await compile('src/sportsLive/managedOverview.ts')).href);
 const {managedCompetitionKey,parseManagedCompetitionFeed}=await import(pathToFileURL(await compile('src/sportsLive/officialCompetitionFeed.ts')).href);
 const {sourceScoreAudit}=await import(pathToFileURL(await compile('src/sportsLive/scoreAuditModel.ts')).href);
 const {onRequestGet}=await import(pathToFileURL(await compile('functions/api/sports-live/[[path]].ts')).href);
 const now=Date.parse('2026-11-29T12:00:00Z'),day='2026-11-29';
 const m=(id,status,scoreA,scoreB,startsAt=day)=>({id,status,scoreA,scoreB,startsAt,participantA:'Club A',participantB:'Club B',stage:'Finale'});
 const raw={sport:'petanque',competition:'Open régional',country:'France',season:'2026',sourceName:'Fédération test',sourceUrl:'https://example.org/results',tables:[],bracket:[],matches:[m('a','finished',0,0),m('b','finished',null,6),m('c','live',1,2),m('d','scheduled',0,0,'2026-11-30'),m('e','cancelled',5,3),m('f','finished',false,' ')]};
 const parsed=parseManagedCompetitionFeed(raw,'petanque');assert.ok(parsed);
 assert.equal(parsed.matches[0].startsAt,null);assert.equal(parsed.matches[0].dateOnly,day);
 assert.equal(parsed.matches[5].scoreA,null);assert.equal(parsed.matches[5].scoreB,null);
 const key=managedCompetitionKey('petanque','France','Open régional','2026');
 const data={...parsed,updatedAt:new Date(now-60000).toISOString()};
 const store={list:async({prefix,limit})=>{assert.equal(limit,24);return {objects:key.startsWith(prefix)?[{key}]:[],truncated:false};},get:async k=>k===key?{json:async()=>data}:null};
 const p=await readManagedOverview(store,'petanque',now);
 assert.equal(p.read,1);assert.equal(p.results.length,3);assert.equal(p.live.length,1);assert.equal(p.fixtures.length,1);
 assert.equal(p.results.find(r=>r.id.endsWith('-a')).winner.score,0);assert.equal(p.results.find(r=>r.id.endsWith('-b')).winner.score,null);assert.equal(p.fixtures[0].players[0].score,null);assert.equal(p.results[0].competitionMeta.countryCode,'FR');
 assert.equal((await readManagedOverview(store,'babyfoot',now)).results.length,0);
 assert.equal((await readManagedOverview(store,'petanque',now+11*60000)).live.length,0);
 const rows=sourceScoreAudit({...p,events:[],news:[{title:'fake result'}]},now);assert.equal(rows[0].complete,1);assert.equal(rows[0].incomplete,2);assert.equal(rows[0].live,1);
 const originalFetch=globalThis.fetch,originalCaches=globalThis.caches;
 globalThis.caches={default:{match:async()=>null,put:async()=>{}}};
 const match=(id,status,home,away)=>({id,status,utcDate:'2026-11-29T10:00:00Z',homeTeam:{name:'Home '+id},awayTeam:{name:'Away '+id},competition:{name:'League'},score:{fullTime:{home,away},halfTime:{home:5,away:5}}});
 const ctx=(sport,env)=>({params:{path:[sport,'overview']},env,waitUntil:()=>{},request:new Request(`https://example.test/api/sports-live/${sport}/overview?phase=fast&v=18`)});
 try {
  const importedKey=managedCompetitionKey("esports","France","Open régional","2026");
  const importedStore={list:async()=>({objects:[{key:importedKey}],truncated:true}),get:async()=>({json:async()=>({...data,sport:"esports"})})};
  const importedOverview=await(await onRequestGet(ctx("esports",{LIVE_OFFICIAL_BUCKET:importedStore}))).json();
  assert.equal(importedOverview.results.length,3);assert.equal(importedOverview.configured,true);assert.equal(importedOverview.managedCoverage.partial,true);
  globalThis.fetch=async url=>{assert.match(String(url),/football-data\.org/);return Response.json({matches:[match(1,'FINISHED',0,0),match(2,'FINISHED',null,null),match(3,'CANCELLED',0,0),match(4,'TIMED',0,0),match(5,'POSTPONED',null,null)]});};
  const res=await (await onRequestGet(ctx('foot',{FOOTBALL_DATA_API_KEY:'test'}))).json();assert.equal(res.results.length,2);assert.equal(res.events.length,0);assert.equal(res.results[0].winner.score,0);assert.equal(res.results[1].winner.score,null);assert.equal(res.fixtures.length,1);
  globalThis.fetch=async url=>{assert.match(String(url),/thesportsdb\.com/);return Response.json({events:[{idEvent:'1',strHomeTeam:'A',strAwayTeam:'B',strStatus:'Match Finished',intHomeScore:'0',intAwayScore:'0',dateEvent:day},{idEvent:'2',strHomeTeam:'C',strAwayTeam:'D',strStatus:'Not Started',intHomeScore:'0',intAwayScore:'0',dateEvent:day},{idEvent:'3',strHomeTeam:'E',strAwayTeam:'F',strStatus:'Cancelled',intHomeScore:'0',intAwayScore:'0',dateEvent:day}]});};
  const fallback=await(await onRequestGet(ctx('foot',{}))).json();assert.equal(fallback.results.length,1);assert.equal(fallback.results[0].winner.score,0);assert.equal(fallback.fixtures.length,1);assert.equal(fallback.results[0].playedOn,day);
 } finally{globalThis.fetch=originalFetch;globalThis.caches=originalCaches;}
 console.log('V276 OK: managed imports, source counts, stale LIVE, sport isolation, dates, true zero, unknown scores, football status & draws.');
} finally {await rm(dir,{recursive:true,force:true});}
