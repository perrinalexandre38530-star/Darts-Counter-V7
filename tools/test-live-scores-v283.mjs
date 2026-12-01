import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
const base=resolve(import.meta.dirname,'..'),dir=await mkdtemp(resolve(tmpdir(),'live-v283-'));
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
 const {liveEndpoint}=await import(pathToFileURL(await compile('src/sportsLive/liveEndpoint.ts')).href);
 const {openFootballRows,openDotaRows,sportsDbRows,collectOpenFootballHistory,collectPublicScores}=await import(pathToFileURL(await compile('src/sportsLive/publicScoreProviders.ts')).href);
 const {sourceResultsKey}=await import(pathToFileURL(await compile('src/sportsLive/sourceResultsKey.ts')).href);
 const {isEditorialRecord}=await import(pathToFileURL(await compile('src/sportsLive/liveDataQuality.ts')).href);
 assert.equal(sourceResultsKey({id:'dartconnect',shortName:'DCTV',name:'DartConnect TV'}),'DartConnect');
 assert(isEditorialRecord({id:'pdc-result-1-title'}));
 assert.equal(liveEndpoint('/api/test',{hostname:'localhost',protocol:'https:'}),'https://multisports-scoring.pages.dev/api/test');
 assert.equal(liveEndpoint('/api/test',{hostname:'example.org',protocol:'https:'}),'/api/test');
 const date=new Date(Date.now()-86400000).toISOString().slice(0,10);
 const file={name:'League test',matches:[{date,team1:'A',team2:'B',score:{ft:[0,0]}},{date,team1:'C',team2:'D',score:[2,1]},{date,team1:'E',team2:'F',score:{ht:[1,0]}},{date,team1:'G',team2:'H',score:[null,0]}]};
 const dota=[{match_id:1234,radiant_name:'A',dire_name:'B',league_name:'Test',radiant_score:10,dire_score:20,radiant_win:true,start_time:Math.floor(Date.now()/1000)-5000,duration:1800}];
 assert.equal(openFootballRows(file,'fr.1','FR','2026-27').length,2);
 assert.equal(openFootballRows(file,'fr.2','FR','2026-27')[0].competitionMeta.level,'pro');
 const supplemental=await collectPublicScores('foot',{},async()=>Response.json(file),Date.now(),25);
 assert(supplemental.results.length>0,'A primary score must not block other sources');
 assert.equal(openDotaRows(dota)[0].winner.name,'A');
 assert.equal(sportsDbRows({events:[null,{strSport:'Soccer',strHomeTeam:'A',strAwayTeam:'B',strLeague:'L',dateEvent:date,idEvent:'1',intHomeScore:'0',intAwayScore:'0',strStatus:'Match Finished'}]},'Soccer').length,1);
 globalThis.caches={default:{match:async()=>null,put:async()=>{}}};
 const sports=['darts','petanque','pingpong','babyfoot','molkky','foot','running','fit','esports','tossit','dicegame'];
 const feed=(sport)=>({sport,competition:'Championnat test',country:'FR',season:'2026',sourceName:'Federation test',sourceUrl:'https://example.org/results',competitionMeta:{level:'amateur',family:'regional',regionLabel:'Isère',tier:'District'},tables:[],bracket:[],matches:[{id:'m1',status:'finished',scoreA:3,scoreB:0,startsAt:date,participantA:'Club A',participantB:'Club B',stage:'Finale'},{id:'m2',status:'finished',scoreA:null,scoreB:0,startsAt:date,participantA:'Club C',participantB:'Club D'}],updatedAt:new Date().toISOString()});
 globalThis.fetch=async (input,init)=>{const u=new URL(String(input));if(u.hostname==='raw.githubusercontent.com')return Response.json(file);if(u.hostname==='api.opendota.com')return Response.json(dota);if(u.hostname==='relay.example'){assert.equal(new Headers(init.headers).get('authorization'),'Bearer test');const sport=u.searchParams.get('sport');return Response.json({sport,competitions:[feed(sport),feed('invalid')]});}return new Response('',{status:503});};
 async function request(sport,env={},action='overview',query='phase=fast') {const res=await onRequestGet({params:{path:[sport,action]},env,waitUntil:()=>{},request:new Request(`https://example.test/api/sports-live/${sport}/${action}?${query}&lang=fr&v=282`)});assert.equal(res.status,200,`${sport}/${action}`);return res.json();}
 const foot=await request('foot');assert(foot.results.some(r=>r.winner.score===0&&r.loser.score===0));assert.equal(foot.results.length,18);assert(foot.scoreDiagnostics.some(d=>d.id==='OpenFootball'&&d.count===18));
 const defaultFoot=await request('foot',{},'overview','');assert.equal(defaultFoot.results.length,18);
 const fullFoot=await request('foot',{},'overview','phase=full');assert.equal(fullFoot.results.length,18);
 const health=await request('foot',{FOOTBALL_DATA_API_KEY:'secret-not-for-client'},'health','');
 assert(health.revision>=283);assert.equal(health.configured.footballData,true);assert(!JSON.stringify(health).includes('secret-not-for-client'));
 const oldCache=globalThis.caches;globalThis.caches={default:{match:async()=>{throw Error('cache failed')},put:async()=>{throw Error('cache failed')}}};
 assert.equal((await request('foot')).results.length,18);globalThis.caches=oldCache;
 const historicalGet=async (url)=>Response.json({name:'League history',matches:[{date:url.includes('2024-25')?'2024-09-10':'2025-03-10',team1:'History A',team2:'History B',score:[0,0]}]});
 const h1=await collectOpenFootballHistory({year:'2025',country:'FR',source:''},'',historicalGet);
 assert.equal(h1.results.length,2);assert.equal(h1.nextCursor,'of:2025:previous');
 const h2=await collectOpenFootballHistory({year:'2025',country:'FR',source:''},h1.nextCursor,historicalGet);
 assert.equal(h2.results.length,2);assert.equal(h2.nextCursor,null);
 const historyFetch=globalThis.fetch;
 globalThis.fetch=async (input,init)=>{const u=new URL(String(input));if(u.hostname==='raw.githubusercontent.com')return Response.json({name:'League history',matches:[{date:u.pathname.includes('2024-25')?'2025-03-10':'2025-10-10',team1:'History A',team2:'History B',score:[0,0]}]});return historyFetch(input,init);};
 const firstHistory=await request('foot',{},'results-search','year=2025&country=FR&source=OpenFootball');
 assert.equal(firstHistory.results.length,2);assert.equal(firstHistory.nextProviderCursor,'of:2025:previous');
 const nextHistory=await request('foot',{},'results-search','year=2025&country=FR&source=OpenFootball&cursor=of%3A2025%3Aprevious&skipLegacy=1&skipManaged=1');
 assert.equal(nextHistory.results.length,2);assert.equal(nextHistory.nextProviderCursor,null);
 globalThis.fetch=historyFetch;
 const es=await request('esports');assert(es.results.some(r=>r.sourceName==='OpenDota'));
 const search=await request('foot',{},'results-search','offset=0');assert(search.results.length>0);
 const env={LIVE_MULTISPORT_FEED_URL:'https://relay.example/results',LIVE_MULTISPORT_FEED_TOKEN:'test',LIVE_MULTISPORT_FEED_SPORTS:sports.join(',')};
 for(const sport of sports){const response=await request(sport,env);assert.equal(response.sport,sport);assert.equal(response.results.filter(r=>r.sourceName==='Federation test').length,1,sport);assert.equal(response.results.find(r=>r.sourceName==='Federation test').competitionMeta.level,'amateur',sport);assert(!JSON.stringify(response).includes('Bearer test'));assert(response.scoreDiagnostics.some(d=>d.id==='Relais fédérations/partenaires'&&d.count===1),sport); const standard=await request(sport,env,'overview','');assert.equal(standard.results.filter(r=>r.sourceName==='Federation test').length,1,sport);const amateur=await request(sport,env,'results-search','source=Federation%20test&level=amateur');assert(amateur.results.some(r=>r.competitionMeta.level==='amateur'&&r.sourceName==='Federation test'),sport);}
 let ttCalls=0;
 const oldFetch=globalThis.fetch;
 globalThis.fetch=async (input,init)=>{const u=new URL(String(input));if(u.hostname!=='api.tabletennisapi.com')return oldFetch(input,init);ttCalls++;assert.equal(new Headers(init.headers).get('authorization'),'Bearer test');if(u.pathname.endsWith('/usage'))return Response.json({data:{plan:{key:'free'}}});if(u.pathname.endsWith('/results/yesterday'))return Response.json({data:{results:[{id:'tt-test',date,competition:'Test TT',sides:[{id:'a',name:'A'},{id:'b',name:'B'}],score:[3,0],status:'finished'}]}});return Response.json({data:[]});};
 const tt=await request('pingpong',{TABLE_TENNIS_API_KEY:'test'});assert(tt.results.some(r=>r.id==='tt-test'));
 await request('pingpong',{TABLE_TENNIS_API_KEY:'test'});assert.equal(ttCalls,3);
 console.log('V283 OK: native routing, strict public parsers, cold results search, relay scores for 11 runtime sports, missing scores and wrong sport rejected.');
} finally {await rm(dir,{recursive:true,force:true});}
