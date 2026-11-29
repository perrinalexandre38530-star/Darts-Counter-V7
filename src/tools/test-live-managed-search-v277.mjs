import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
const base=resolve(import.meta.dirname,'..'),dir=await mkdtemp(resolve(tmpdir(),'live-v277-'));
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
 const {searchManagedResults}=await import(pathToFileURL(await compile('src/sportsLive/managedOverview.ts')).href);
 const {managedCompetitionKey,parseManagedCompetitionFeed}=await import(pathToFileURL(await compile('src/sportsLive/officialCompetitionFeed.ts')).href);
 const {onRequestGet}=await import(pathToFileURL(await compile('functions/api/sports-live/[[path]].ts')).href);
 const map=new Map();
 function add(sport,competition,n,country='France') {
   const raw={sport,competition,country,season:'2026',sourceName:'Ligue test',sourceUrl:'https://example.org/results',tables:[],bracket:[],matches:Array.from({length:n},(_,i)=>({id:`m${i}`,participantA:'Club A',participantB:'Club B',scoreA:0,scoreB:0,status:'finished',startsAt:'2026-11-29'}))};
   map.set(managedCompetitionKey(sport,country,competition,'2026'),parseManagedCompetitionFeed(raw,sport));
 }
 for(let i=0;i<33;i++)add('petanque',`Open ${String(i).padStart(2,'0')}`,1);
 add('petanque','Tournoi Z',181);add('darts','Tournoi D',1);add('petanque','Open Belgique',1,'Belgique');
 const store={list:async({prefix,limit,startAfter})=>{const all=[...map.keys()].filter(k=>k.startsWith(prefix)&&(!startAfter||k>startAfter)).sort();return{objects:all.slice(0,limit).map(key=>({key})),truncated:all.length>limit}},get:async key=>map.has(key)?{json:async()=>map.get(key)}:null};
 let cursor='',all=[],loops=0;
 do {const p=await searchManagedResults(store,'petanque',r=>r.competitionMeta.countryCode==='FR',cursor);assert.ok(p.results.length<=80);assert.ok(p.scanned<=8);assert.equal(p.warnings.length,0);all.push(...p.results);cursor=p.nextCursor||'';assert.ok(++loops<30);}while(cursor);
 assert.equal(all.length,214);assert.equal(new Set(all.map(r=>r.id)).size,214);assert.ok(all.some(r=>r.competition==='Open 32'));assert.equal(all.filter(r=>r.competition==='Tournoi Z').length,181);assert.ok(all.every(r=>r.winner.score===0&&r.loser.score===0));
 const first=await searchManagedResults(store,'petanque',r=>r.competition==='Tournoi Z');assert.ok(first.nextCursor);assert.ok(first.results.length===0); // sparse search must continue
 assert.equal((await searchManagedResults(store,'darts',()=>true)).results.length,1);
 assert.equal((await searchManagedResults(store,'darts',()=>true,JSON.stringify({key:[...map.keys()][0],offset:1}))).warnings.length,1);
 assert.equal((await searchManagedResults(store,'darts',()=>true,'',true)).results.length,0);
 globalThis.caches={default:{match:async()=>null,put:async()=>{}}};
 const ctx=(sport,query='')=>({params:{path:[sport,'results-search']},env:{LIVE_OFFICIAL_BUCKET:store},waitUntil:()=>{},request:new Request(`https://example.test/api/sports-live/${sport}/results-search?v=19${query}`)});
 const p=await(await onRequestGet(ctx('petanque','&country=FR'))).json();assert.ok(p.nextManagedCursor);assert.ok(p.results.length>0);assert.equal(p.nextArchiveOffset,null);
 const p2=await(await onRequestGet(ctx('petanque','&country=FR&skipLegacy=1&managedCursor='+encodeURIComponent(p.nextManagedCursor)))).json();assert.ok(p2.results.length>0);assert.ok(p2.results.every(r=>!p.results.some(x=>x.id===r.id)));
 const d=await(await onRequestGet(ctx('darts','&skipProviders=1&skipLegacy=1&skipV2=1'))).json();assert.equal(d.results.length,1);assert.equal(d.nextManagedCursor,null);
 const bracketKey=managedCompetitionKey('petanque','France','Coupe tableau','2026');
 map.set(bracketKey,parseManagedCompetitionFeed({sport:'petanque',country:'France',competition:'Coupe tableau',season:'2026',sourceName:'Ligue test',sourceUrl:'https://example.org/results',tables:[],bracket:[{name:'Finale',matches:[{id:'final',participantA:'A',participantB:'B',scoreA:13,scoreB:4,status:'finished',startsAt:'2026-11-29'}]}]},'petanque'));
 const br=await(await onRequestGet({params:{path:['petanque','matches']},env:{LIVE_OFFICIAL_BUCKET:store},waitUntil:()=>{},request:new Request('https://example.test/api/sports-live/petanque/matches?competition=Coupe%20tableau&country=France&season=2026')})).json();
 assert.equal(br.matches.length,1);assert.equal(br.matches[0].scoreA,13);assert.equal(br.matches[0].stage,'Finale');
 console.log('V277 OK: >24 competitions, 181-match pagination, country filter, sparse pages, independent cursor, sport isolation, both search routes.');
} finally {await rm(dir,{recursive:true,force:true});}
