// Offline end-to-end Pages Function contract test: all match records are mock fixtures.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
const require=createRequire(import.meta.url);
const ts=(()=>{try{return require('typescript');}catch{return require(path.join(execFileSync(process.platform==='win32'?'npm.cmd':'npm',['root','-g'],{encoding:'utf8'}).trim(),'typescript'));}})();
function transpile(src,name){return ts.transpileModule(src,{fileName:name,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;}
const archiveModule={exports:{}};
vm.runInNewContext(transpile(fs.readFileSync(new URL('../src/sportsLive/dartsArchiveV254.ts',import.meta.url),'utf8'),'archive.ts'),{module:archiveModule,exports:archiveModule.exports,Date,Map,Set,Number,String,URL,console},{filename:'archive.cjs'});
const modules=new Map();
function loadLocal(name){
  if(modules.has(name))return modules.get(name).exports;
  const mod={exports:{}};modules.set(name,mod);
  vm.runInNewContext(transpile(fs.readFileSync(new URL(`../src/sportsLive/${name}.ts`,import.meta.url),'utf8'),`${name}.ts`),{module:mod,exports:mod.exports,require:id=>loadLocal(id.split('/').at(-1)),URL,Date,Map,Set,Number,String,console});
  return mod.exports;
}
const source=fs.readFileSync(new URL('../functions/api/sports-live/[[path]].ts',import.meta.url),'utf8')+'\nexport {authorizedDartConnectCalendar,authorizedDartConnectScores,extendDartsWithPartners,dartsCompetitionMatches,authorizedDartUpFeed,mergeCentralResults};';
const module={exports:{}};
const fakeR2=new Map();const etags=new Map();let etagSequence=0;
const bucket={
  async get(key){return fakeR2.has(key)?{etag:etags.get(key),text:async()=>fakeR2.get(key),json:async()=>JSON.parse(fakeR2.get(key))}:null;},
  async put(key,body,options={}){
    if(options.onlyIf?.etagMatches && options.onlyIf.etagMatches!==etags.get(key)) return null;
    if(options.onlyIf?.etagDoesNotMatch==='*' && fakeR2.has(key)) return null;
    fakeR2.set(key,String(body));const etag=`etag-${++etagSequence}`;etags.set(key,etag);return {etag};
  },
  async list({prefix='',limit=1000,cursor=''}){
    const names=[...fakeR2.keys()].filter(k=>k.startsWith(prefix)).sort();
    const index=cursor?Number(cursor):0;
    const set=names.slice(index,index+limit);
    return {objects:set.map(key=>({key})),truncated:index+limit<names.length,cursor:index+limit<names.length?String(index+limit):undefined};
  }
};
const calls=[];
const today=new Date().toISOString().slice(0,10);
const tournament={id:'cup',dctv_title:'Coupe test',start_date:today+'T00:00:00.000000Z',country_code:'FR',city:'Lyon',closed:'N'};
const score={id:'match-1',competition:'Coupe test',playedOn:today,round:'Final',winner:{name:'A Test',score:6},loser:{name:'B Test',score:3},competitionMeta:{countryCode:'FR',level:'amateur'},sourceUrl:'https://tv.dartconnect.com/'};
let snapshot={source:'dartconnect',schemaVersion:1,generatedAt:new Date().toISOString(),results:[score,{...score,id:'match-2'},{...score,id:'bad',winner:{name:'A',score:null}}],events:[{id:'cup',title:'Coupe test',startsAt:today,status:'live',competitionMeta:{countryCode:'FR'}}],live:[{id:'live-1',competition:'Coupe test',startsAt:today,players:[{name:'C',score:1},{name:'D',score:0}],competitionMeta:{countryCode:'FR'}}]};
let historyPage;
const upstream=async(uri,options)=>{
  const url=new URL(String(uri));calls.push(url);
  if(url.pathname==='/history') {assert.equal(options.redirect,'error');assert.equal(url.searchParams.get('from'),'2024-08-01');assert.equal(url.searchParams.get('to'),'2024-08-31');assert.equal(url.searchParams.get('limit'),'1000');assert.equal(options.headers.Authorization,url.hostname==='partner.dartconnect.com'?'Bearer scores-secret':'Bearer up-secret');return Response.json(historyPage);}
  if(url.hostname==='partner.dartconnect.com'){assert.equal(options.headers.Authorization,'Bearer scores-secret');return Response.json(snapshot);}
  if(url.hostname==='public-api.dartconnect.com'){
    assert.equal(options.headers.Authorization,'Bearer calendar-secret');
    if(url.pathname.endsWith('/tournaments')){
      if(url.searchParams.has('filter[active_on]'))return Response.json({data:[tournament]});
      if(url.searchParams.get('page[number]')==='1')return Response.json({data:Array.from({length:100},(_,i)=>({...tournament,id:'cup-'+i,dctv_title:'Cup '+i}))});
      return Response.json({data:[tournament]});
    }
    return Response.json({data:[]});
  }
  const from=url.searchParams.get('from');
  if(url.pathname.endsWith('/results')) {
    const date=from ? from.replace(/-01$/, '-16') : '2025-03-06';
    const rows=[{match_id:`fixture-${date}`,played_on:date,round:'final',event:{name:'World Sample Championship',country_code:'GB',tier:'major'},winner:{name:'Luke Sample',score:8},loser:{name:'Jane Sample',score:5}}];
    const cursor=url.searchParams.get('cursor');
    return new Response(JSON.stringify({data:cursor?[]:rows,meta:{next_cursor:cursor?null:(from?'page-2':null)}}),{status:200,headers:{'content-type':'application/json'}});
  }
  if(url.pathname.endsWith('/players')) return Response.json({data:[{player_id:'pl_1',name:'Luke Sample'}]});
  if(url.pathname.endsWith('/competitions')) return Response.json({data:[{competition_id:'cp_1',name:'World Sample Championship'}]});
  return Response.json({data:[]});
};
vm.runInNewContext(transpile(source,'backend.ts'),{
  module,exports:module.exports,require:(id)=>id.endsWith('dartsArchiveV254')?archiveModule.exports:loadLocal(id.split('/').at(-1)),
  fetch:upstream,Request,Response,URL,URLSearchParams,TextEncoder,TextDecoder,AbortController,Buffer,Date,Map,Set,console,setTimeout,clearTimeout,crypto,
  caches:{default:{match:async()=>null,put:async()=>undefined}},
},{filename:'backend.cjs'});
const {onRequestGet,onRequestPost}=module.exports;
const env={LIVE_OFFICIAL_INGEST_TOKEN:'test-secret',DARTS_API_KEY:'fixture-api-key',USER_DATA_BUCKET:bucket};
const get=(uri,opts=env)=>onRequestGet({params:{path:uri.split('?')[0].split('/')},request:new Request(`https://mss.test/api/sports-live/${uri}`),env:opts,waitUntil:()=>{}});
const post=(uri,body,auth='Bearer test-secret')=>onRequestPost({params:{path:uri.split('/')},request:new Request(`https://mss.test/api/sports-live/${uri}`,{method:'POST',headers:{Authorization:auth},body:JSON.stringify(body)}),env,waitUntil:()=>{}});

const dcEnv={USER_DATA_BUCKET:bucket,LIVE_OFFICIAL_INGEST_TOKEN:'test-secret',DARTCONNECT_API_KEY:'calendar-secret',DARTCONNECT_PARTNER_FEED_URL:'https://partner.dartconnect.com/feed',DARTCONNECT_PARTNER_FEED_TOKEN:'scores-secret'};

const historyEnv={...dcEnv,DARTCONNECT_PARTNER_HISTORY_URL:'https://partner.dartconnect.com/history',DARTUP_PARTNER_HISTORY_URL:'https://partner.dartup.fr/history',DARTUP_PARTNER_FEED_TOKEN:'up-secret'};
const repair=(body,env=historyEnv,auth='Bearer test-secret')=>onRequestPost({params:{path:['darts','results-sync']},request:new Request('https://mss.test/api/sports-live/darts/results-sync',{method:'POST',headers:{Authorization:auth},body:JSON.stringify({mode:'partner-repair',period:'2024-08',source:'dartconnect',...body})}),env,waitUntil:()=>{}});
const historical={...score,id:'hist-1',playedOn:'2024-08-10',winner:{name:'A Test',score:6,id:'player-1',matchStats:{average3:81}}};
historyPage={source:'dartconnect',schemaVersion:1,period:'2024-08',nextCursor:'page-2',results:[historical]};
assert.equal((await repair({},historyEnv,'')).status,401);
assert.equal((await repair({period:'2024-13'})).status,400);
assert.equal((await repair({},dcEnv)).status,503);
assert.equal((await repair({},{...historyEnv,DARTCONNECT_PARTNER_HISTORY_URL:'https://evil.test/history'})).status,503);
const first=await (await repair({})).json();assert.equal(first.completed,false);assert.equal(first.nextCursor,'page-2');assert.equal(first.stored,1);
assert.equal((await repair({cursor:'page-2'})).status,502,'cursor must advance');
historyPage={...historyPage,nextCursor:null,results:[{...historical,id:'hist-2'},{...historical,winner:{...historical.winner,score:7}}]};
const second=await (await repair({cursor:'page-2'})).json();assert.equal(second.completed,true);assert.equal(second.stored,2);
assert.equal((await (await repair({cursor:'page-2'})).json()).stored,2,'replay idempotent');
let stored=await (await get('darts/results-search?year=2024&source=DartConnect',{USER_DATA_BUCKET:bucket})).json();assert.equal(stored.results.length,2);assert.equal(stored.results.find(x=>x.id.endsWith('hist-1')).winner.score,7);assert.equal(stored.results[0].winner.matchStats.average3,81);
for(const bad of [{...historical,playedOn:'2024-09-01'},{...historical,id:''},{...historical,winner:{name:'A',score:true}}]) {historyPage={...historyPage,results:[bad]};assert.equal((await repair({})).status,502);}
historyPage={source:'dartup',schemaVersion:1,period:'2024-08',nextCursor:null,results:[{...historical,id:'up1'},{...historical,id:'up2'}]};
assert.equal((await (await repair({source:'dartup'})).json()).stored,2);
stored=await (await get('darts/results-search?year=2024&source=DartUP',{USER_DATA_BUCKET:bucket})).json();assert.equal(stored.results.length,2,'distinct same-score rematches preserved');
const audit=await (await get('darts/coverage?period=2024-08',historyEnv)).json();assert.equal(audit.providers.find(x=>x.id==='dartup').historyConfigured,true);assert.equal(audit.runs.find(x=>x.source==='dartup'&&x.mode==='repair').state,'ok');assert.ok(!JSON.stringify(audit).includes('up-secret'));assert.ok(!JSON.stringify(audit).includes('page-2'));
const live={id:'live1',competition:'Club Cup',startsAt:today,players:[{name:'A',score:1},{name:'B',score:0}]};
const up=await module.exports.authorizedDartUpFeed({}, {source:'dartup',schemaVersion:1,results:[],live:[live],generatedAt:'2000-01-01T00:00:00Z'});assert.equal(up.live.length,0);assert.ok(up.warnings.length);
const fresh=await module.exports.authorizedDartUpFeed({}, {source:'dartup',schemaVersion:1,live:[live],generatedAt:new Date().toISOString()});assert.equal(fresh.live.length,1);assert.ok(fresh.live[0].liveAsOf);
const over=await module.exports.authorizedDartUpFeed({}, {source:'dartup',schemaVersion:1,results:Array.from({length:1201},(_,i)=>({...historical,id:`x${i}`}))});assert.equal(over.results.length,1200);assert.ok(over.warnings.some(x=>x.includes('tronqué')));
const corruptKey='sports-live-results/v2/darts/2024/07/dartconnect.json';await bucket.put(corruptKey,'not-json');await assert.rejects(()=>archiveModule.exports.appendDartsArchiveMonth(bucket,'2024-07','dartconnect',[{...historical,playedOn:'2024-07-01'}]),/invalid_existing_archive/);assert.equal(fakeR2.get(corruptKey),'not-json');
// P11: DartsAPI continuation must not repeat independent partner snapshots.
const mixedEnv={...dcEnv,DARTS_API_KEY:'fixture-api-key',DARTUP_PARTNER_FEED_URL:'https://partner.dartup.fr/feed',DARTUP_PARTNER_FEED_TOKEN:'up-secret'};
const before=calls.length;
await get('darts/results-search?year=2024&skipPartnerFeeds=1&cursor=page-2',mixedEnv);
const continued=calls.slice(before);
assert.ok(continued.some(u=>u.pathname.endsWith('/results')),'DartsAPI cursor remains active');
assert.ok(!continued.some(u=>u.hostname==='partner.dartconnect.com'||u.hostname==='partner.dartup.fr'),'no partner snapshot requested during continuation');
const start=calls.length;
await get('darts/results-search?source=DartConnect',mixedEnv);
assert.ok(calls.slice(start).some(u=>u.hostname==='partner.dartconnect.com'),'fresh search still reads partner');
console.log('PASS P8 — partner authorization, pagination, correction, replay, month/score/ID validation, historical search, rematches, audit, DartUP freshness and truncation, corrupt archive preservation');
