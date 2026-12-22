import './register-typescript-relative-imports.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const {getJdcSetup, orderJdcPlayers, jdcStartOrder}=await import('../src/lib/scoreRace/jdcSetup.ts');
const {emptyRace,commitRaceVisit,deriveRace,undoRace}=await import('../src/lib/scoreRace/jdcEngine.ts');
const {readJdcMatch}=await import('../src/lib/scoreRace/jdcHistory.ts');
const {encodeCompactMatch}=await import('../src/lib/matchCompactCodec.ts');
const players=['a','b','c','d'].map(id=>({id,name:id,profileId:id}));
const fresh=()=>'fresh';
const darts=[{v:10,mult:1},{v:10,mult:2},{v:10,mult:3}];

for(const [format,count] of [['duel',2],['multi',3],['multi',4],['teams',4]]){
  for(const order of ['manual','random','alternate']){
    for(const rng of [()=>0,()=>0.45,()=>0.99]){
      const ordered=orderJdcPlayers(players.slice(0,count),format,order,rng);
      assert.equal(new Set(ordered.map(p=>p.id)).size,count);
      if(format==='teams'){
        assert.equal(ordered.find(p=>p.id==='a').teamId,'A');
        assert.equal(ordered.find(p=>p.id==='c').teamId,'A');
        assert.equal(ordered.find(p=>p.id==='b').teamId,'B');
        assert.equal(ordered[0].teamId,ordered[2].teamId);
        assert.equal(ordered[1].teamId,ordered[3].teamId);
        assert.notEqual(ordered[0].teamId,ordered[1].teamId);
      }
      const setup=getJdcSetup({config:{format,startOrderMode:order,players:ordered,rounds:2,turnTimerSec:45}},fresh,100);
      assert.equal(setup.valid,true);assert.equal(setup.rules.rounds,19);assert.equal(setup.rules.alternate,order==='alternate');assert.equal(setup.raw.turnTimerSec,45);
    }
  }
}
assert.equal(jdcStartOrder('bull'),'alternate');
const ordered=orderJdcPlayers(players,'teams','alternate');
const config={format:'teams',rounds:19,objective:0,alternate:true,startOrderMode:'alternate',players:ordered,quickParty:false,turnTimerSec:30};
let state=emptyRace();
for(let i=0;i<27;i++)state=commitRaceVisit('jdc',config,ordered,state,darts,i+100);
state={...state,currentThrow:[{v:1,mult:2},{v:2,mult:2}],multiplier:2};
const snap={mode:'jdc',matchId:'live',players:ordered,raceState:state,startedAt:100};
const result=deriveRace('jdc',config,ordered,state.visits);
const summary={mode:'jdc',status:'in_progress',perPlayer:result.stats,scores:result.stats.map(s=>s.score)};
const rec={id:'live',matchId:'live',status:'in_progress',kind:'jdc',createdAt:100,updatedAt:500,players:ordered,summary,payload:{mode:'jdc',config,players:ordered,summary,stateSnapshot:snap}};
for(const input of [{rec,resumeId:'live'},{rec:{id:'live',kind:'jdc',compact:encodeCompactMatch(rec)},resumeId:'live'},{resumeId:'live',config,snapshot:snap}]){
 const setup=getJdcSetup(input,fresh,1000);
 assert.equal(setup.valid,true);assert.equal(setup.id,'live');assert.deepEqual(setup.state,state);
 assert.deepEqual(deriveRace('jdc',setup.rules,setup.players,setup.state.visits),result);
 const undo=undoRace(setup.state,setup.players);assert.equal(undo.currentThrow.length,1);
}
const preview=getJdcSetup({rec,preview:true},fresh);assert.equal(preview.valid,true);
assert.equal(getJdcSetup({config,resumeId:'missing'},fresh).valid,false);
assert.equal(getJdcSetup({config,preview:true},fresh).valid,false);
for(const corrupt of [{...snap,mode:'x01'},{...snap,raceState:{...state,currentThrow:[{v:25,mult:3}]}},{...snap,raceState:{...state,visits:state.visits.map((v,i)=>i===1?{...v,visitIndex:7}:v)}}]){
 assert.equal(getJdcSetup({config,snapshot:corrupt,resumeId:'live'},fresh).valid,false);
}
const badScore={...snap,raceState:{...state,visits:state.visits.map((v,i)=>i===0?{...v,score:999}:v)}};
assert.equal(getJdcSetup({config,snapshot:badScore,resumeId:'live'},fresh).state.visits[0].score,160);
// Old journal may contain visits that were undone: current snapshot wins, even if shorter.
const shortened={...snap,raceState:{...state,visits:state.visits.slice(0,23),currentThrow:[]}};
assert.equal(readJdcMatch({...rec,payload:{...rec.payload,stateSnapshot:shortened,visitHistory:state.visits}}).visits.length,23);
const quick=getJdcSetup({config:{...config,quickParty:true}},fresh);assert.equal(quick.valid,true);assert.ok(quick.players.every(p=>p.isTemporary&&p.profileId===null));
const root=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const history=readFileSync(new URL('../src/pages/HistoryPage.tsx',import.meta.url),'utf8');
const quickUi=readFileSync(new URL('../src/pages/JdcQuickConfig.tsx',import.meta.url),'utf8');
assert.match(root,/case "jdc_play"/);assert.match(root,/case "jdc_config"/);
assert.match(history,/jdc: "jdc_play"/);assert.match(history,/isJdc \? await hydrateSavedEntry\(e\) : e/);
assert.match(quickUi,/orderJdcPlayers\(players,format/);assert.match(quickUi,/modeId==="jdc"&&<><MssQuickChoices label="Chrono volée/);
console.log('OK — JDC P4: 36 configurations, équipes stables, reprise compacte, brouillon, annulation, invalidation sécurisée et chemins Historique.');
