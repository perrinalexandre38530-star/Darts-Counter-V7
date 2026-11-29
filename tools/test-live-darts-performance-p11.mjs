/** Offline synthetic load test, not a production Cloudflare benchmark. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {performance} from 'node:perf_hooks';
import {searchDartsV2Archive,prepareDartsArchiveMatcher,archivePartitionKey} from '../src/sportsLive/dartsArchiveV254.ts';
const req=createRequire(import.meta.url), ts=(()=>{try{return req('typescript');}catch{return req(path.join(execFileSync(process.platform==='win32'?'npm.cmd':'npm',['root','-g'],{encoding:'utf8'}).trim(),'typescript'));}})();
const data=new Map();let reads=0,active=0,peak=0;
const bucket={async list({prefix}){return {objects:[...data.keys()].filter(k=>k.startsWith(prefix)).sort().map(key=>({key})),truncated:false};},async get(key){reads++;active++;peak=Math.max(active,peak);return {json:async()=>{try{await Promise.resolve();const doc=data.get(key);if(doc==='corrupt')throw Error('corrupt');return structuredClone(doc);}finally{active--;}}};}};
const filters={q:'',year:'',competition:'',country:'',level:'',source:''};
function row(id,period,i){return {id,playedOn:`${period}-${String(1+i%28).padStart(2,'0')}`,competition:'Ligue locale',round:'Finale',sourceName:'DartConnect',winner:{name:i%1000===0?'Élodie Martin':'Autre joueur',score:6},loser:{name:'Adversaire',score:3},competitionMeta:{countryCode:i%2===0?'FR':'BE',level:'amateur'}};}
function add(period,source,count){data.set(archivePartitionKey(period,source),{version:2,sport:'darts',period,sourceId:source,results:Array.from({length:count},(_,i)=>row(`${period}-${source}-${String(i).padStart(5,'0')}`,period,i))});}
for(const period of ['2026-10','2026-11'])for(let s=0;s<5;s++)add(period,`source-${s}`,5000);
const q={...filters,q:'elodie martin',country:'FR'};
const expected=[...data.values()].flatMap(d=>d.results).filter(prepareDartsArchiveMatcher(q)).sort((a,b)=>b.playedOn.localeCompare(a.playedOn)||a.id.localeCompare(b.id));
assert.equal(expected.length,50);
let cursor='',found=[],pages=0;const t=performance.now();
do{const p=await searchDartsV2Archive(bucket,q,cursor,13,1);found.push(...p.results);cursor=p.nextCursor||'';assert.ok(++pages<20);}while(cursor);
assert.deepEqual(found.map(r=>r.id),expected.map(r=>r.id));assert.ok(peak<=4);assert.equal(new Set(found.map(r=>r.id)).size,50);
const first=await searchDartsV2Archive(bucket,filters,'',80,1);assert.equal(first.results.length,80);assert.match(first.nextCursor,/^2026\/11\./);
const second=await searchDartsV2Archive(bucket,filters,first.nextCursor,80,1);
add('2026-12','source-0',10);
const afterInsert=await searchDartsV2Archive(bucket,filters,first.nextCursor,80,1);
assert.deepEqual(afterInsert.results.map(r=>r.id),second.results.map(r=>r.id),'newer month must not shift cursor');
const legacy=await searchDartsV2Archive(bucket,filters,'1.80',80,1);assert.deepEqual(legacy.results.map(r=>r.id),second.results.map(r=>r.id));
const oldOrder=[...data.values()].filter(d=>d.period==='2026-11').flatMap(d=>d.results).sort((a,b)=>b.playedOn.localeCompare(a.playedOn)||a.id.localeCompare(b.id));
const legacyFiltered=await searchDartsV2Archive(bucket,q,'1.10000',3,1);assert.deepEqual(legacyFiltered.results.map(r=>r.id),oldOrder.slice(10000).filter(prepareDartsArchiveMatcher(q)).slice(0,3).map(r=>r.id));
const nextFiltered=await searchDartsV2Archive(bucket,q,legacyFiltered.nextCursor,3,1);assert.deepEqual(nextFiltered.results.map(r=>r.id),oldOrder.slice(10000).filter(prepareDartsArchiveMatcher(q)).slice(3,6).map(r=>r.id));
data.set(archivePartitionKey('2026-09','source-0'),'corrupt');
const corrupt=await searchDartsV2Archive(bucket,{...filters,q:'not-existing'},'2026/09.0',80,1);assert.equal(corrupt.archivePartial,true);assert.equal(corrupt.results.length,0);
const root=new URL('../',import.meta.url);
for(const file of ['src/sportsLive/dartsArchiveV254.ts','src/sportsLive/DartsResultsExplorer.tsx','src/sportsLive/DartsPlayerDirectory.tsx','src/sportsLive/DartsOrganizationDirectory.tsx','src/sportsLive/dartsResultsSearch.ts','functions/api/sports-live/[[path]].ts']){
 const source=fs.readFileSync(new URL(file,root),'utf8');const output=ts.transpileModule(source,{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}});assert.equal(output.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);
}
const ui=fs.readFileSync(new URL('src/sportsLive/DartsResultsExplorer.tsx',root),'utf8');assert.match(ui,/const PAGE_SIZE = 36/);assert.match(ui,/visibleRows\.map/);assert.match(ui,/continuation\.current\?\.abort\(\)/);assert.match(ui,/skipPartnerFeeds:sport === "darts"/);
console.log(`PASS P11 — 50,000 synthetic rows, 50 matches, ${pages} filtered pages, ${reads} total reads, peak ${peak} concurrent reads, stable month cursor, legacy cursor, corrupt partition, TS/TSX transpilation (${Math.round(performance.now()-t)} ms local harness including transpilation)`);
