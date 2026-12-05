/* Self-contained regression scenarios: no Jest/Vite/dependencies required beyond TypeScript compiler. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const loaded = new Map();
function loadTs(file){
  const resolved=path.resolve(file);
  if(loaded.has(resolved))return loaded.get(resolved).exports;
  const src=fs.readFileSync(resolved,'utf8');
  const transpiled=ts.transpileModule(src,{fileName:resolved,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}});
  if(transpiled.diagnostics?.length)throw new Error(`Syntaxe invalide ${resolved}`);
  const mod={exports:{}};loaded.set(resolved,mod);
  new Function('require','exports','module',transpiled.outputText)((ref)=>ref.startsWith('.')?loadTs(path.resolve(path.dirname(resolved),ref+'.ts')):require(ref),mod.exports,mod);
  return mod.exports;
}
const engine=loadTs(path.join(__dirname,'../src/lib/tournaments/engine.ts'));
const p=(count)=>Array.from({length:count},(_,i)=>({id:`player_${i+1}`,name:`Joueur ${i+1}`,rating:count-i}));
function draft(kind,count,{classifications=[],reentry=false,groupCount=4,qualifiers=2}={}){
 const st=kind==='groups_ko'?[{type:'round_robin',role:'groups',groups:groupCount,rounds:1,qualifiersPerGroup:qualifiers},{type:'single_elim',role:'ko'}]:[{type:'single_elim',role:'ko'}];
 const tour=engine.createTournamentDraft({name:'Test P18',source:'local',players:p(count),game:{mode:'X01',rules:{}},stages:st,viewKind:kind,repechage:{enabled:reentry,format:'single_elim',entryMode:'all',reentryFromMain:reentry?'first_round':'none'},meta:{placementPlaces:classifications}});
 assert.deepEqual(tour.meta.placementPlaces,classifications,'La configuration de classement doit survivre à createTournamentDraft');
 return tour;
}
function win(match,tour,matches,choice='a'){
 const winner=String(choice==='a'?match.aPlayerId:match.bPlayerId);
 assert.ok(!winner.startsWith('__'),`Match non prêt: ${match.id} ${match.aPlayerId}/${match.bPlayerId}`);
 const res=engine.submitResult({tournament:tour,matches,matchId:match.id,winnerId:winner,historyMatchId:null,scoreA:choice==='a'?2:1,scoreB:choice==='b'?2:1});
 return {tour:res.tournament,matches:res.matches,winner};
}
function scenarioKO(){
 let tour=draft('single_ko',8,{classifications:[3,5]});let matches=engine.buildInitialMatches(tour);
 assert.equal(matches.filter(m=>m.phase==='ko').length,7);
 assert.equal(matches.filter(m=>m.phase==='placement').length,4);
 const q=matches.filter(m=>m.phase==='ko'&&m.roundIndex===0).sort((a,b)=>a.orderIndex-b.orderIndex);
 const w=[];
 for(const m of q){const result=win(m,tour,matches,m.orderIndex%2?'b':'a');tour=result.tour;matches=result.matches;w.push(result.winner);}
 const next=matches.filter(m=>m.phase==='ko'&&m.roundIndex===1).sort((a,b)=>a.orderIndex-b.orderIndex);
 assert.deepEqual(next.flatMap(m=>[m.aPlayerId,m.bPlayerId]),w,'Gagnants des quarts qualifiés, pas les perdants');
 const match5=matches.filter(m=>m.phase==='placement'&&m.placementRank===5&&m.roundIndex===0);
 assert.equal(match5.length,2);
 assert.ok(match5.every(m=>!m.aPlayerId.startsWith('__')&&!m.bPlayerId.startsWith('__')),'Les perdants des quarts alimentent le match 5e place');
 for(const m of next){const result=win(m,tour,matches,'b');tour=result.tour;matches=result.matches;}
 const match3=matches.filter(m=>m.phase==='placement'&&m.placementRank===3&&m.roundIndex===0);
 assert.equal(match3.length,1);
 assert.ok(!match3[0].aPlayerId.startsWith('__')&&!match3[0].bPlayerId.startsWith('__'));
 assert.throws(()=>engine.submitResult({tournament:tour,matches,matchId:match3[0].id,winnerId:'not-in-match',historyMatchId:null}),/vainqueur/i);
 return 'KO + classement 3e/5e + contrôle vainqueur';
}
function scenarioGroupsAndReentry(){
 let tour=draft('groups_ko',16,{reentry:true,classifications:[3,5],groupCount:4,qualifiers:2});let matches=engine.buildInitialMatches(tour);
 const koR0=matches.filter(m=>m.phase==='ko'&&m.roundIndex===0).sort((a,b)=>a.orderIndex-b.orderIndex);
 assert.equal(koR0.length,4);
 assert.equal(koR0[0].aSeedLabel,'1er poule A');assert.equal(koR0[0].bSeedLabel,'2e poule B');
 const rr=matches.filter(m=>m.phase==='groups').sort((a,b)=>a.orderIndex-b.orderIndex);
 for(const m of rr){if(m.status==='done')continue;const result=win(m,tour,matches,'a');tour=result.tour;matches=result.matches;}
 const eligible=new Set(matches.filter(m=>m.phase==='ko'&&m.roundIndex===0).flatMap(m=>[m.aPlayerId,m.bPlayerId]));
 assert.equal(eligible.size,8,'8 joueurs qualifiés, sans doublons');
 const prelim=matches.filter(m=>m.phase==='repechage'&&m.roundIndex===0);
 assert.equal(prelim.length,4);
 for(const m of prelim){assert.ok(!eligible.has(m.aPlayerId)&&!eligible.has(m.bPlayerId),'Pas de qualifié en préliminaire consolante');}
 const winMain=[];const loseMain=[];
 for(const m of koR0){const loser=m.bPlayerId; const result=win(m,tour,matches,'a');tour=result.tour;matches=result.matches;winMain.push(result.winner);loseMain.push(loser);}
 const winRep=[];
 for(const m of prelim){const result=win(m,tour,matches,'a');tour=result.tour;matches=result.matches;winRep.push(result.winner);}
 const crossing=matches.filter(m=>m.phase==='repechage'&&m.roundIndex===1).sort((a,b)=>a.orderIndex-b.orderIndex);
 assert.equal(crossing.length,4);
 for(let i=0;i<4;i++){
   assert.equal(crossing[i].aPlayerId,winRep[i],`Vainqueur consolante tour 1 dans croisement #${i}`);
   assert.equal(crossing[i].bPlayerId,loseMain[i],`Éliminé KO tour 1 dans croisement #${i}`);
   assert.ok(!winMain.includes(crossing[i].bPlayerId),'Gagnant main KO dans consolante');
 }
 const semis=matches.filter(m=>m.phase==='ko'&&m.roundIndex===1);
 assert.ok(semis.every(m=>winMain.includes(m.aPlayerId)&&winMain.includes(m.bPlayerId)),'Les 4 vainqueurs KO avançaient');
 return 'Poules A/B/C/D + croisement KO + consolante réintégrée';
}
for(const run of [scenarioKO,scenarioGroupsAndReentry]){
 try{console.log('PASS',run());}catch(e){console.error('FAIL',run.name,e?.stack||e);process.exitCode=1;}
}
async function scenarioPublicSnapshot(){
 const api=loadTs(path.join(__dirname,'../functions/api/public-competitions/index.ts'));
 const detail=loadTs(path.join(__dirname,'../functions/api/public-competitions/[id].ts'));
 const records=new Map();
 const env={DC_SYNC:{get:async key=>records.get(key)||null,put:async(key,value)=>{records.set(key,value);}}};
 const tour=draft('groups_ko',8,{groupCount:2,qualifiers:2});
 const matches=engine.buildInitialMatches(tour);
 const req=new Request('https://example.test/api/public-competitions',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({tournament:tour,matches})});
 const created=await api.onRequestPost({request:req,env});assert.equal(created.status,201);
 const json=await created.json();assert.match(json.id,/^tour-public-/);
 const found=await detail.onRequestGet({request:new Request(`https://example.test/api/public-competitions/${json.id}`),params:{id:json.id},env});
 assert.equal(found.status,200);const obj=await found.json();
 assert.equal(obj.record.tournament.name,'Test P18');assert.ok(!obj.record.secretHash,'Secret not exposed by GET');
 assert.equal(obj.record.matches.length,matches.length);
 assert.equal(obj.record.matches.find(m=>m.phase==='ko'&&m.roundIndex===0).aSeedLabel,'1er poule A');
 const wrong=await detail.onRequestPut({request:new Request('https://example.test/api/public-competitions/'+json.id,{method:'PUT',headers:{'content-type':'application/json','x-competition-publish-key':'WRONG'},body:JSON.stringify({tournament:tour,matches})}),params:{id:json.id},env});
 assert.equal(wrong.status,403,'Un spectateur ne peut pas écraser les résultats');
 const updated=await detail.onRequestPut({request:new Request('https://example.test/api/public-competitions/'+json.id,{method:'PUT',headers:{'content-type':'application/json','x-competition-publish-key':json.key},body:JSON.stringify({tournament:tour,matches})}),params:{id:json.id},env});
 assert.equal(updated.status,200);
 console.log('PASS QR public: POST, GET, PUT protégé, seeds visibles');
}
scenarioPublicSnapshot().catch(e=>{console.error('FAIL scenarioPublicSnapshot',e?.stack||e);process.exitCode=1;});
