const fs=require('fs');const ts=require('typescript');const assert=require('node:assert/strict');
require.extensions['.ts']=(mod,filename)=>{const src=fs.readFileSync(filename,'utf8');const js=ts.transpileModule(src,{fileName:filename,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;mod._compile(js,filename)};
const {createCompetitionPots}=require('../src/lib/tournaments/groupDraw.ts');
const {createTournamentDraft,buildInitialMatches,submitResult}=require('../src/lib/tournaments/engine.ts');
const ps=Array.from({length:64},(_,i)=>({id:`p${i}`,name:`Player ${i}`,rating:i<20?null:30+i}));
const ratings=Object.fromEntries(ps.map(p=>[p.id,p.rating]));
const pots=createCompetitionPots(ps,16,ratings);
assert.equal(pots.length,16);
assert.deepEqual(pots[0].playerIds,['p63','p62','p61','p60']);
assert.ok(pots.slice(0,11).flatMap(p=>p.playerIds).every(id=>Number(id.slice(1))>=20));
console.log('PASS chapeaux: 64 players, unknown ratings only in bottom pots');
function testDraw(draw){
 const players=Array.from({length:8},(_,i)=>({id:`p${i}`,name:`P${i}`}));
 const assignments=[['p0','p1','p2','p3'],['p4','p5','p6','p7']];
 const tour=createTournamentDraft({name:'Consolante test',source:'local',players,game:{mode:'x01',rules:{bestOf:3}},viewKind:'groups_ko',stages:[{id:'rr',type:'round_robin',role:'groups',groups:2,rounds:1,qualifiersPerGroup:1,groupAssignments:assignments},{id:'ko',type:'single_elim',role:'ko'},{id:'rep',type:'single_elim',role:'repechage'}],repechage:{enabled:true,entryMode:'all',format:'single_elim',draw,rounds:1,bestOf:5}});
 let matches=buildInitialMatches(tour);
 for(const m of matches.filter(m=>m.stageIndex===0 && m.status!=='done')){
  const r=submitResult({tournament:tour,matches,matchId:m.id,winnerId:m.aPlayerId,historyMatchId:null});matches=r.matches;
 }
 const rep=matches.filter(m=>m.stageIndex===2&&m.roundIndex===0);
 const groups=Object.fromEntries(assignments.flatMap((ids,g)=>ids.map(id=>[id,g])));
 assert.equal(rep.length,4);
 const valid=rep.filter(m=>groups[m.aPlayerId]!==undefined&&groups[m.bPlayerId]!==undefined);
 if(draw==='by_group')assert.ok(valid.every(m=>groups[m.aPlayerId]!==groups[m.bPlayerId]),'same pool pairing in cross-pool mode');
 if(draw==='same_group')assert.ok(valid.filter(m=>groups[m.aPlayerId]===groups[m.bPlayerId]).length>=2,'same pool pairs not prioritized');
 console.log('PASS consolation',draw,'matches',valid.length);
}
testDraw('by_group');testDraw('same_group');testDraw('by_rank');testDraw('random');
