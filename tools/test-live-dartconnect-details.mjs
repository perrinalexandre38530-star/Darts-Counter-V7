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
const score={id:'match-1',competition:'Coupe test',playedOn:today,round:'Final',winner:{name:'A Test',score:6,organizations:[{kind:'club',id:'club-a',name:'Club A',logoUrl:'https://tv.dartconnect.com/club.png'},{kind:'club',name:'Bad',websiteUrl:'javascript:alert(1)'}],matchStats:{average3:78.25,count180:0,highestCheckout:170,checkoutHits:6,checkoutAttempts:10}},loser:{name:'B Test',score:3,matchStats:{average3:999,count180:-1,highestCheckout:171,checkoutHits:5,checkoutAttempts:2,legsWon:3}},competitionMeta:{countryCode:'FR',level:'amateur',organizations:[{kind:'league',id:'league-1',name:'Ligue test',countryCode:'FR',logoUrl:'https://evil.test/logo.png'}]},sourceUrl:'https://tv.dartconnect.com/'};
let snapshot={source:'dartconnect',schemaVersion:1,generatedAt:new Date().toISOString(),results:[score,{...score,id:'match-2'},{...score,id:'bad',winner:{name:'A',score:null}}],events:[{id:'cup',title:'Coupe test',startsAt:today,status:'live',competitionMeta:{countryCode:'FR'}}],live:[{id:'live-1',competition:'Coupe test',startsAt:today,players:[{name:'C',score:1},{name:'D',score:0}],competitionMeta:{countryCode:'FR'}}]};
const structure={country:'FR',season:today.slice(0,4),competition:'Coupe test',sourceUrl:'https://tv.dartconnect.com/',tables:[{name:'Poule A',rows:[{position:1,name:'A Test',won:2,points:4}]}],bracket:[{id:'semi',name:'Demi-finale',order:1,matches:[{id:'semi1',participantA:'A Test',participantB:'C Test',scoreA:4,scoreB:1,status:'finished',nextMatchId:'final1'}]},{id:'final',name:'Finale',order:2,matches:[{id:'final1',participantA:'A Test',participantB:'B Test',scoreA:1,scoreB:0,status:'live',nextMatchId:'semi1'}]}]};
snapshot.structures=[structure,{...structure,country:'BE'}];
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
assert.equal(feed.results[0].winner.matchStats.average3,78.25);
assert.equal(feed.results[0].winner.organizations[0].id,'club-a');
assert.equal(feed.results[0].winner.organizations[1].websiteUrl,undefined);
assert.equal(feed.results[0].competitionMeta.organizations[0].logoUrl,undefined);
assert.equal(feed.results[0].winner.matchStats.count180,0);
assert.equal(feed.results[0].loser.matchStats.average3,undefined);
assert.equal(feed.results[0].loser.matchStats.checkoutHits,undefined);
assert.equal(feed.results[0].loser.matchStats.legsWon,3);
assert.equal(feed.structures.length,2);
assert.equal(feed.structures[0].bracket[0].matches[0].nextMatchId,'final1');
assert.equal(feed.structures[0].bracket[1].matches[0].nextMatchId,null);
assert.equal(feed.structures[0].bracket[1].matches[0].scoreA,null);
assert.equal(feed.structures[0].bracket[1].matches[0].status,'unknown');
const standingsUrl=`darts/standings?competition=Coupe%20test&country=France&countryCode=FR&season=${today.slice(0,4)}`;
assert.equal((await (await get(standingsUrl,dcEnv)).json()).tables[0].name,'Poule A');
const merged=await module.exports.extendDartsWithPartners(dcEnv,{status:200,ttl:60,payload:{}});
assert.equal(merged.payload.events.filter(x=>x.id==='dartconnect-cup').length,1);
assert.equal(merged.payload.results.length,2);
assert.equal(merged.payload.live.length,1);
const competition=await module.exports.dartsCompetitionMatches(dcEnv,new URL('https://mss.test/?competition=Coupe%20test&country=FR'));
assert.equal(competition.payload.matches.length,3);
assert.equal(competition.payload.matches[0].statsA.average3,78.25);
const stale={...snapshot,generatedAt:'2000-01-01T00:00:00Z'};snapshot=stale;
const old=await module.exports.authorizedDartConnectScores(dcEnv);assert.equal(old.live.length,0);assert.equal(old.events[0].status,'info');
assert.equal((await module.exports.authorizedDartConnectScores({...dcEnv,DARTCONNECT_PARTNER_FEED_URL:'https://evil.test/feed'})).results.length,0);
const sync=await onRequestPost({params:{path:['darts','results-sync']},request:new Request('https://mss.test/api/sports-live/darts/results-sync',{method:'POST',headers:{Authorization:'Bearer test-secret'},body:JSON.stringify({mode:'recent'})}),env:dcEnv,waitUntil:()=>{}});
assert.equal(sync.status,200);assert.equal((await sync.json()).dartConnectImported,2);
const stored=await (await get('darts/results-search?source=DartConnect&country=FR&level=amateur',{USER_DATA_BUCKET:bucket})).json();
assert.equal(stored.results.length,2);assert.equal(stored.results[0].sourceName,'DartConnect');
assert.equal(stored.results[0].winner.matchStats.average3,78.25);
assert.equal(stored.results[0].winner.organizations[0].name,'Club A');
assert.equal(stored.results[0].competitionMeta.organizations[0].name,'Ligue test');
const offline={USER_DATA_BUCKET:bucket};
const details=await module.exports.dartsCompetitionMatches(offline,new URL(`https://mss.test/?competition=Coupe%20test&countryCode=FR&season=${today.slice(0,4)}`));
assert.equal(details.payload.matches.length,2);
assert.equal(details.payload.matches[0].statsA.count180,0);
const archived=await (await get(standingsUrl,offline)).json();
assert.equal(archived.tables[0].rows[0].name,'A Test');
assert.equal((await (await get(standingsUrl.replace('countryCode=FR','countryCode=DE'),offline)).json()).available,false);
assert.equal((await (await get(standingsUrl.replace(`season=${today.slice(0,4)}`,'season=1999'),offline)).json()).available,false);
assert.ok([...fakeR2.keys()].some(k=>k.endsWith('/dartconnect.json')));
console.log('PASS DartConnect P2 — stats, official structures, valid links, country/year isolation and R2 offline retrieval');
