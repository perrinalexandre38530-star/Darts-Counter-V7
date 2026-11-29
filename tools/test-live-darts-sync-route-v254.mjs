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
const metadataModule={exports:{}};
vm.runInNewContext(transpile(fs.readFileSync(new URL('../src/sportsLive/dartsOrganizationMetadata.ts',import.meta.url),'utf8'),'metadata.ts'),{module:metadataModule,exports:metadataModule.exports,URL,Set,Array});
const localModules=new Map();
function loadLocal(name){if(localModules.has(name))return localModules.get(name).exports;const m={exports:{}};localModules.set(name,m);vm.runInNewContext(transpile(fs.readFileSync(new URL(`../src/sportsLive/${name}.ts`,import.meta.url),'utf8'),`${name}.ts`),{module:m,exports:m.exports,require:id=>loadLocal(id.split('/').at(-1)),URL,Date,Map,Set,Number,String,console});return m.exports;}
const source=fs.readFileSync(new URL('../functions/api/sports-live/[[path]].ts',import.meta.url),'utf8')+'\nexport {DARTS_P9_DISCOVERY_QUERIES, intelligenceFeedPlansFor,coreIntelligenceFeedPlansFor};';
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
const upstream=async(uri)=>{
  const url=new URL(String(uri));calls.push(url);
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
  module,exports:module.exports,require:(id)=>id.endsWith('dartsArchiveV254')?archiveModule.exports:id.endsWith('dartsOrganizationMetadata')?metadataModule.exports:loadLocal(id.split('/').at(-1)),
  fetch:upstream,Request,Response,URL,URLSearchParams,TextEncoder,TextDecoder,AbortController,Buffer,Date,Map,Set,console,setTimeout,clearTimeout,crypto,
  caches:{default:{match:async()=>null,put:async()=>undefined}},
},{filename:'backend.cjs'});
const {onRequestGet,onRequestPost}=module.exports;
const env={LIVE_OFFICIAL_INGEST_TOKEN:'test-secret',DARTS_API_KEY:'fixture-api-key',USER_DATA_BUCKET:bucket};
const get=(uri,opts=env)=>onRequestGet({params:{path:uri.split('?')[0].split('/')},request:new Request(`https://mss.test/api/sports-live/${uri}`),env:opts,waitUntil:()=>{}});
const post=(uri,body,auth='Bearer test-secret')=>onRequestPost({params:{path:uri.split('/')},request:new Request(`https://mss.test/api/sports-live/${uri}`,{method:'POST',headers:{Authorization:auth},body:JSON.stringify(body)}),env,waitUntil:()=>{}});
assert.equal((await post('darts/results-sync',{mode:'recent'},'')).status,401);
assert.equal((await post('darts/results-sync',{mode:'recent'})).status,200);
assert.ok([...fakeR2.keys()].some(x=>x.includes('sports-live-results/v2/darts/2026/')));
const view=await (await get('darts/results-search?year=2026&source=DartsAPI')).json();
assert.ok(view.results.length>0,'scheduled results searchable in LIVE');
assert.ok(view.archivePartitions>0,'actual persisted months visible');
assert.ok(view.syncStatus?.recent?.updatedAt,'last recent sync shown');
assert.equal(view.results[0].sourceName,'DartsAPI');
const backfill=await (await post('darts/results-sync',{mode:'backfill'})).json();
assert.equal(backfill.ok,true);
assert.equal(backfill.runs[0].completed,true,'two-page fixture completes with cursor');
assert.ok((await (await bucket.get('sports-live-results/v2/jobs/dartsapi/backfill.json')).json()).period<'2026-10');
const importData={schemaVersion:1,rightsConfirmed:true,sourceId:'ligue-test',sourceName:'Ligue Test',sourceUrl:'https://ligue.test/results',results:[{id:'match1',competition:'Club Open',playedOn:'2024-09-08',winner:{name:'Team A',score:6},loser:{name:'Team B',score:2}}]};
assert.equal((await post('darts/results-import',{...importData,rightsConfirmed:false})).status,422);
assert.equal((await post('darts/results-import',importData)).status,200);
const partner=(await (await get('darts/results-search?year=2024&source=Ligue%20Test',{USER_DATA_BUCKET:bucket})).json());
assert.deepEqual(partner.results.map(x=>x.competition),['Club Open']);
assert.equal(partner.archivePersistent,true);
assert.equal((await (await get('darts/results-search?country=WRONG')).json()).error,'invalid_country');
console.log('PASS V254 — secure scheduled POST, DartsAPI pages, R2 partitions, sync telemetry, import rights and searchable provider records');

// P5: audit counts are independent of the result search and never include directory links.
const now=new Date().toISOString().slice(0,7);
const audit=await (await get(`darts/coverage?period=${now}`)).json();
assert.equal(audit.storage,true);assert.ok(audit.months.some(x=>x.period===now&&x.sources.includes('dartsapi')));
assert.equal(audit.partitions.find(x=>x.source==='dartsapi').count,1);
assert.equal(audit.partitions.find(x=>x.source==='dartsapi').countries.GB,1);
assert.equal(audit.runs.find(x=>x.source==='dartsapi'&&x.mode==='recent').state,'ok');
assert.equal(audit.providers.find(x=>x.id==='dartconnect').configured,false);
assert.ok(!JSON.stringify(audit).includes('fixture-api-key'));
const catalogOnly=await (await get('darts/coverage?period=2024-09',{USER_DATA_BUCKET:bucket,DARTCONNECT_API_KEY:'private-calendar'})).json();
assert.equal(catalogOnly.providers.find(x=>x.id==='dartconnect').calendarOnly,true);
assert.equal(catalogOnly.partitions.find(x=>x.source==='partner-ligue-test').count,1);
assert.equal(catalogOnly.partitions.find(x=>x.source==='partner-ligue-test').countries.unknown,1);
const checkpoint=fakeR2.get('sports-live-results/v2/jobs/dartsapi/backfill.json');
assert.equal((await post('darts/results-sync',{mode:'repair',period:'2024-08'},'')).status,401);
assert.equal((await post('darts/results-sync',{mode:'repair',period:'2024-13'})).status,400);
const repaired=await (await post('darts/results-sync',{mode:'repair',period:'2024-08'})).json();
assert.equal(repaired.mode,'repair');assert.equal(repaired.runs[0].completed,true);
assert.equal(fakeR2.get('sports-live-results/v2/jobs/dartsapi/backfill.json'),checkpoint);
const repairAudit=await (await get('darts/coverage?period=2024-08')).json();
assert.equal(repairAudit.partitions[0].count,1);assert.ok(repairAudit.runs.some(x=>x.mode==='repair'));
const disconnected=await (await get('darts/coverage?period=2024-08',{})).json();assert.equal(disconnected.storage,false);assert.equal(disconnected.indexComplete,false);
assert.equal((await get('darts/coverage?period=2024-13')).status,400);
const fixture={id:'m',competition:'Club Cup',playedOn:'2024-08-01',winner:{name:'A',score:2},loser:{name:'B',score:0},competitionMeta:{countryCode:'FR'}};
for(let i=0;i<7;i++)await archiveModule.exports.appendDartsArchiveMonth(bucket,'2024-08',`partner-test-${i}`,[fixture]);
await bucket.put('sports-live-results/v2/darts/2024/08/partner-corrupt.json','not-json');
const first=await (await get('darts/coverage?period=2024-08')).json();assert.equal(first.partitions.length,6);assert.ok(first.nextCursor);
const second=await (await get(`darts/coverage?period=2024-08&cursor=${first.nextCursor}`)).json();assert.equal(second.nextCursor,null);
const combined=[...first.partitions,...second.partitions];assert.equal(new Set(combined.map(x=>x.key)).size,9);assert.equal(combined.filter(x=>x.state==='unreadable').length,1);assert.equal(combined.filter(x=>x.state==='read').reduce((n,x)=>n+x.count,0),8);
console.log('PASS P5 — inventory, counts by source and country, unknown country, missing storage, pagination, corrupt archive, restricted calendar, authorized repair and preserved checkpoint');

// P9: new official directory references are discovered without creating match scores from headlines.
const {DARTS_P9_DISCOVERY_QUERIES,intelligenceFeedPlansFor,coreIntelligenceFeedPlansFor}=module.exports;
assert.equal(DARTS_P9_DISCOVERY_QUERIES.length,15);
for(const lang of ['fr','en','ja','de']){
 const deep=intelligenceFeedPlansFor('darts',lang),core=coreIntelligenceFeedPlansFor('darts',lang);
 assert.equal(deep.filter(p=>DARTS_P9_DISCOVERY_QUERIES.includes(p.query)).length,15);
 assert.equal(core.filter(p=>DARTS_P9_DISCOVERY_QUERIES.includes(p.query)).length,2);
 assert.equal(core.filter(p=>p.scope==='world').length,7);
}
const p9={schemaVersion:1,rightsConfirmed:true,sourceId:'hu_darts',sourceName:'Magyar Darts Szövetség',sourceUrl:'https://adatbank.magyardarts.hu/mdl/results',countryCode:'HU',countryName:'Hongrie',level:'amateur',results:[{id:'fixture-1',competition:'Sample test',playedOn:'2024-10-12',regionLabel:'Test region',winner:{id:'p1',name:'Test A',score:4,matchStats:{average3:75,count180:0}},loser:{id:'p2',name:'Test B',score:2,matchStats:{average3:999}}}]};
assert.equal((await post('darts/results-import',p9,'')).status,401);
assert.equal((await post('darts/results-import',{...p9,rightsConfirmed:false})).status,422);
assert.equal((await post('darts/results-import',{...p9,results:[{...p9.results[0],id:''}]})).status,422);
assert.equal((await post('darts/results-import',{...p9,results:[{...p9.results[0],playedOn:'2024-02-30'}]})).status,422);
assert.equal((await post('darts/results-import',p9)).status,200);
assert.equal((await post('darts/results-import',{...p9,results:[{...p9.results[0],winner:{...p9.results[0].winner,score:5}}]})).status,200);
const p9doc=JSON.parse(fakeR2.get('sports-live-results/v2/darts/2024/10/partner-hu_darts.json'));
assert.equal(p9doc.results.length,1);assert.equal(p9doc.results[0].winner.score,5);assert.equal(p9doc.results[0].winner.matchStats.count180,0);assert.equal(p9doc.results[0].loser.matchStats,undefined);assert.equal(p9doc.results[0].winner.id,'p1');assert.equal(p9doc.results[0].competitionMeta.regionLabel,'Test region');
const p9search=await (await get('darts/results-search?year=2024&country=HU&source=Magyar',{USER_DATA_BUCKET:bucket})).json();assert.equal(p9search.results.length,1);assert.equal(p9search.results[0].winner.score,5);
console.log('PASS P9 — discovery budgets, authorized federation import, stable IDs, validation, statistics and search after disconnect');
