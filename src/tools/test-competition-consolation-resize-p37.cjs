const assert = require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {mkdtempSync, rmSync}=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const out=mkdtempSync(path.join(os.tmpdir(),'mss-p29-test-'));
const root=path.resolve(__dirname,'..');
try {
  execFileSync('tsc',['--target','es2022','--module','commonjs','--outDir',out,'--lib','es2022,dom','--skipLibCheck','--esModuleInterop','src/lib/tournaments/adminStructure.ts','src/lib/tournaments/engine.ts'],{cwd:root,stdio:'pipe'});
} catch(error) {console.error(String(error?.stdout||error));process.exit(1);}

const {
 createTournamentDraft, buildInitialMatches, submitResult, reseedConsolation,
} = require(path.join(out,'engine.js'));
const {
 defaultQualifiedSeedCodes,swapQualifiedSeedCodes,swapBracketFeeders,swapOpeningParticipants,
 effectiveMatchRules,withRoundVictoryRules, eligibleConsolationPlayers,
} = require(path.join(out,'adminStructure.js'));
function tournament17(){
 const players=Array.from({length:17},(_,i)=>({id:`p${i+1}`,name:`J${i+1}`}));
 const groupAssignments=[players.slice(0,5),players.slice(5,9),players.slice(9,13),players.slice(13,17)].map(g=>g.map(p=>p.id));
 return createTournamentDraft({name:'Test 17',source:'local',players,viewKind:'groups_ko',game:{mode:'x01',rules:{bestOf:3}},
  stages:[{id:'pools',type:'round_robin',groups:4,qualifiersPerGroup:2,drawMode:'manual',groupAssignments,rounds:1},{id:'final',type:'single_elimination',role:'ko'}],
  repechage:{enabled:true,entryMode:'all',draw:'by_group',format:'single_elim'},meta:{}});
}
function run() {
 let tour=tournament17();let ms=buildInitialMatches(tour);
 console.log('Initial counts',ms.filter(m=>m.phase==='groups').length,ms.filter(m=>m.phase==='ko').length,ms.filter(m=>m.phase==='repechage').length);
 assert.equal(ms.filter(m=>m.phase==='repechage'&&m.roundIndex===0).length,8);
 assert.deepEqual(defaultQualifiedSeedCodes(4,2),['A1','B2','B1','C2','C1','D2','D1','A2']);
 const swapped=swapQualifiedSeedCodes(tour,ms,ms.find(m=>m.phase==='ko'&&m.roundIndex===0).id,'b','D2');
 assert.equal(swapped.tournament.meta.openingDraw.ko[1],'D2');tour=swapped.tournament;ms=swapped.matches;
 let step=0;
 for(const row of ms.filter(m=>m.phase==='groups'&&m.aPlayerId!=='__BYE__'&&m.bPlayerId!=='__BYE__')){
   const result=submitResult({tournament:tour,matches:ms,matchId:row.id,winnerId:row.aPlayerId,historyMatchId:null,scoreA:2,scoreB:0});
   tour=result.tournament;ms=result.matches;
   if(++step>60)break;
 }
 assert.equal(ms.filter(m=>m.phase==='groups').filter(m=>m.status!=='done').length,0);
 const repIn=new Set(ms.filter(m=>m.phase==='repechage'&&m.roundIndex===0).flatMap(m=>[m.aPlayerId,m.bPlayerId]).filter(p=>p!=='__BYE__'&&p!=='__TBD__'));
 assert.equal(repIn.size,9,'9 eliminated including 5th player in group of five');
 // The fifth-place player is the one absent from the eight pool qualifiers.
 const rr=ms.filter(m=>m.phase==='groups');
 const firstGroupIds=tour.stages[0].groupAssignments[0];
 const qualifiedInFirst=new Set(ms.filter(m=>m.phase==='ko'&&m.roundIndex===0).flatMap(m=>[m.aPlayerId,m.bPlayerId]));
 const fifth=firstGroupIds.filter(id=>!qualifiedInFirst.has(id));
 assert.equal(fifth.length,3); assert.ok(fifth.every(id=>repIn.has(id)));
 console.log('Consolation entrants:',repIn.size,'first group unqualified:',fifth.join(','));
 const newTour={...tour,repechage:{...tour.repechage,entryMode:'ranks',rankSelection:[3,5]}};
 const newMatches=reseedConsolation(newTour,ms);
 const newRepIn=new Set(newMatches.filter(m=>m.phase==='repechage'&&m.roundIndex===0).flatMap(m=>[m.aPlayerId,m.bPlayerId]).filter(p=>p!=='__BYE__'&&p!=='__TBD__'));
 assert.equal(newRepIn.size,5,'four third places + the fifth-place entrant of 5-player group');
 const eightTour={...tour,repechage:{...tour.repechage,entryMode:'ranks',rankSelection:[3,4]}};
 const eight=reseedConsolation(eightTour,ms);
 const bracket=eight.filter(m=>m.phase==='repechage');
 assert.equal(bracket.length,7);
 assert.deepEqual([0,1,2].map(r=>bracket.filter(m=>m.roundIndex===r).length),[4,2,1]);
 assert.equal(new Set(bracket.filter(m=>m.roundIndex===0).flatMap(m=>[m.aPlayerId,m.bPlayerId])).size,8);
 assert.ok(bracket.every(m=>m.aPlayerId!=='__BYE__'&&m.bPlayerId!=='__BYE__'));
 assert.deepEqual(eight.filter(m=>m.phase!=='repechage'),ms.filter(m=>m.phase!=='repechage'));
 assert.ok(bracket.every(m=>!ms.some(old=>old.id===m.id)));
 const played=submitResult({tournament:eightTour,matches:eight.map(m=>({...m})),matchId:bracket[0].id,winnerId:bracket[0].aPlayerId,scoreA:2,scoreB:0}).matches;
 assert.throws(()=>reseedConsolation(eightTour,played),/joués/);
 const back=reseedConsolation(tour,eight);
 assert.equal(back.filter(m=>m.phase==='repechage').length,15);
 const empty=reseedConsolation({...eightTour,repechage:{...eightTour.repechage,rankSelection:[]}},eight);
 assert.equal(empty.filter(m=>m.phase==='repechage').length,0);
 console.log('P37 PASS: 9→8→9, 4/2/1, no BYE, preservation, played guard, zero entrants');
 tour=withRoundVictoryRules(tour,'ko',1,{bestOf:5,unit:'legs',finishMode:'double',timerMode:'custom',timerSeconds:600,timerUnit:'leg'});
 assert.deepEqual({...effectiveMatchRules(tour,{phase:'ko',roundIndex:1})}, {bestOf:5,unit:'legs',finishMode:'double',timerMode:'custom',timerSeconds:600,timerUnit:'leg'});
 assert.equal(effectiveMatchRules(tour,{phase:'ko',roundIndex:0}).bestOf,3);
 const semi=ms.filter(m=>m.phase==='ko'&&m.roundIndex===1).sort((a,b)=>a.orderIndex-b.orderIndex);
 const prev=ms.filter(m=>m.phase==='ko'&&m.roundIndex===0).sort((a,b)=>a.orderIndex-b.orderIndex);
 const other=prev.find(m=>m.id===semi[1].aFromMatchId);
 const rewired=swapBracketFeeders(ms,'ko',1,semi[0].id,'a',other.id);
 const changed=rewired.find(m=>m.id===semi[0].id);
 assert.equal(changed.aFromMatchId,other.id);assert.equal(rewired.find(m=>m.id===other.id).nextMatchId,semi[0].id);
 // No duplication in the previous-round sources.
 const sources=rewired.filter(m=>m.phase==='ko'&&m.roundIndex===1).flatMap(m=>[m.aFromMatchId,m.bFromMatchId]);
 assert.equal(sources.length,new Set(sources).size);
 assert.throws(()=>swapQualifiedSeedCodes(tour,[...ms.map(m=>m.phase==='ko'&&m.roundIndex===0?{...m,status:'done',winnerId:m.aPlayerId}:m)],prev[0].id,'a','B1'),/débuté/);
 console.log('P29 tournament advanced admin tests PASS');
 rmSync(out,{recursive:true,force:true});
}
run();
