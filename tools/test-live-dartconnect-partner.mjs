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
const source=fs.readFileSync(new URL('../functions/api/sports-live/[[path]].ts',import.meta.url),'utf8')+'\nexport {authorizedDartConnectCalendar,authorizedDartConnectScores,extendDartsWithPartners,dartsCompetitionMatches};';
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
const upstream=async(uri,options)=>{
  const url=new URL(String(uri));calls.push(url);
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
const calendar=await module.exports.authorizedDartConnectCalendar(dcEnv);
assert.equal(calendar.events.length,101);assert.equal(calendar.events.find(x=>x.id==='dartconnect-cup').status,'info');
assert.equal(calendar.events[0].startsAt,today);
assert.equal(calendar.results.length,0);
const feed=await module.exports.authorizedDartConnectScores(dcEnv);
assert.equal(feed.results.length,2);assert.equal(feed.live.length,1);assert.equal(feed.events[0].status,'live');
assert.equal(feed.results[0].competitionMeta.countryCode,'FR');
const merged=await module.exports.extendDartsWithPartners(dcEnv,{status:200,ttl:60,payload:{}});
assert.equal(merged.payload.events.filter(x=>x.id==='dartconnect-cup').length,1);
assert.equal(merged.payload.results.length,2);
assert.equal(merged.payload.live.length,1);
const competition=await module.exports.dartsCompetitionMatches(dcEnv,new URL('https://mss.test/?competition=Coupe%20test&country=FR'));
assert.equal(competition.payload.matches.length,3);
const stale={...snapshot,generatedAt:'2000-01-01T00:00:00Z'};snapshot=stale;
const old=await module.exports.authorizedDartConnectScores(dcEnv);assert.equal(old.live.length,0);assert.equal(old.events[0].status,'info');
assert.equal((await module.exports.authorizedDartConnectScores({...dcEnv,DARTCONNECT_PARTNER_FEED_URL:'https://evil.test/feed'})).results.length,0);
const sync=await onRequestPost({params:{path:['darts','results-sync']},request:new Request('https://mss.test/api/sports-live/darts/results-sync',{method:'POST',headers:{Authorization:'Bearer test-secret'},body:JSON.stringify({mode:'recent'})}),env:dcEnv,waitUntil:()=>{}});
assert.equal(sync.status,200);assert.equal((await sync.json()).dartConnectImported,2);
const stored=await (await get('darts/results-search?source=DartConnect&country=FR&level=amateur',{USER_DATA_BUCKET:bucket})).json();
assert.equal(stored.results.length,2);assert.equal(stored.results[0].sourceName,'DartConnect');
assert.ok([...fakeR2.keys()].some(k=>k.endsWith('/dartconnect.json')));
console.log('PASS DartConnect — official pagination, date-only, licensed snapshot, score validation, stale live, exact competition, R2 sync and search after disconnect');

const audit=await (await get(`darts/coverage?period=${today.slice(0,7)}`,dcEnv)).json();
assert.equal(audit.partitions.find(x=>x.source==='dartconnect').count,2);
assert.equal(audit.partitions.find(x=>x.source==='dartconnect').countries.FR,2);
assert.equal(audit.runs.find(x=>x.source==='dartconnect').state,'partial');
assert.ok(!JSON.stringify(audit).includes('scores-secret'));
console.log('PASS P5 DartConnect — persisted country count and partial snapshot telemetry');
