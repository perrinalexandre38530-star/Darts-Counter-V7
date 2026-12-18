/*
 * X01 multi-leg regression against the REAL reducer and replay implementation.
 * Run: node tools/test-x01-multileg-undo.mjs [optional JSON exports directory]
 * Node 22.15+ (registerHooks); UI modules are stubbed, no scoring rules mocked.
 */
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, dirname } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const stub = code => "data:text/javascript," + encodeURIComponent(code);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "react") return { url: stub(`
      export const useState = initial => [typeof initial === "function" ? initial() : initial, () => {}];
      export const useRef = initial => ({ current: initial });
      export const useMemo = f => f();
      export const useCallback = f => f;
      export const useEffect = () => {};
    `), shortCircuit: true };
    if (specifier.endsWith("/contexts/DevModeContext")) return { url: stub("export const useDevMode = () => ({enabled:false})"), shortCircuit: true };
    if (specifier.endsWith("/lib/history")) return { url: stub("export const History = { upsert: async () => {} }"), shortCircuit: true };
    if (specifier.endsWith("/lib/x01v3/x01DevSim")) return { url: stub("export const setX01DevSimEnabled = () => {}"), shortCircuit: true };
    if (specifier.startsWith(".") && context.parentURL?.startsWith("file:")) {
      const file = new URL(specifier, context.parentURL);
      if (!existsSync(file) && existsSync(new URL(file.href + ".ts"))) return next(file.href + ".ts", context);
    }
    return next(specifier, context);
  }
});
const { useX01EngineV3, rebuildMatchFromHistory, assertUndoCandidate } = await import(new URL("../src/hooks/useX01EngineV3.ts", import.meta.url));
let checks = 0;
const config = (overrides = {}) => ({
  id: "test", startScore: 40, inMode: "simple", outMode: "double",
  gameMode: "solo", serveMode: "alternate", setsToWin: 3, legsPerSet: 1,
  setFormat: { type: "best_of", target: 3, unit: "sets" },
  legFormat: { type: "best_of", target: 1, unit: "legs" },
  players: [{ id: "A", name: "A" }, { id: "B", name: "B" }], ...overrides
});
const hit = (v, m, p) => ({ segment: v, multiplier: m, playerId: p });
const visit = (player, ...darts) => darts.map(([v,m]) => hit(v,m,player));
function test(name, fn) { fn(); checks++; console.log("OK", name); }
const score = e => e.getCurrentEngineState().scores;
const state = e => e.getCurrentEngineState();
function tracked(s, p, v, m, ts) {
  return { v,m,p, playerId:p, segment:v, multiplier:m, setNo:s.currentSet, legInSet:s.currentLeg, ts };
}
for (const mode of ["simple", "double", "master"]) {
  test(mode + ": undo first visit of set 2, preserve won set and match ID", () => {
    const cfg = config({outMode: mode});
    const e = useX01EngineV3({config:cfg});
    const first = tracked(state(e),"A",20,2,1);
    e.throwVisit([first]); assert.equal(state(e).status,"set_end");
    e.startNextLeg(); const before = state(e); assert.equal(before.currentSet,2);
    assert.equal(before.activePlayer,"B");
    const ds = [tracked(before,"B",5,1,2),tracked(before,"B",0,1,2),tracked(before,"B",0,1,2)];
    e.throwVisit(ds); assert.equal(score(e).B,35);
    const rebuilt=e.rebuildFromDarts([first],{undo:true,activePlayerId:"B"});
    assert.equal(rebuilt.state.currentSet,2); assert.equal(rebuilt.state.status,"playing");
    assert.equal(rebuilt.state.matchId,before.matchId);
    assert.equal(rebuilt.state.setsWon.A,1); assert.equal(score(e).B,40);
    assert.equal(rebuilt.liveStatsByPlayer.A.totalScore,40);
    assert.equal(rebuilt.liveStatsByPlayer.B.totalScore,0);
    e.throwVisit(visit("B",[20,2])); assert.equal(state(e).status,"set_end");
    e.startNextLeg(); assert.equal(state(e).currentSet,3); assert.equal(state(e).activePlayer,"A");
    e.throwVisit(visit("A",[20,2])); assert.equal(state(e).status,"match_end");
  });
}
test("wrong replay candidate cannot mutate live match", () => {
  const e=useX01EngineV3({config:config()});
  e.throwVisit(visit("A",[20,2])); e.startNextLeg();
  const before=structuredClone(state(e));
  assert.throws(()=>e.rebuildFromDarts([],{undo:true}), /X01_/);
  assert.deepEqual(state(e),before);
  assert.equal(e.undoLastDart(),null);
  assert.deepEqual(state(e),before);
});
test("BUST truncates a batch, preserves score and gives turn to opponent", () => {
  const e=useX01EngineV3({config:config()});
  const result=e.throwVisit(visit("A",[20,3],[20,1],[20,1]));
  assert.equal(result.acceptedDarts,1); assert.equal(score(e).A,40);
  assert.equal(state(e).activePlayer,"B"); assert.equal(score(e).B,40);
});
test("BO3 legs, early sets: actual alternate order + team leg counter reset", () => {
  const cfg=config({gameMode:"teams", players:[{id:"A",name:"A"},{id:"C",name:"C"},{id:"B",name:"B"},{id:"D",name:"D"}],
    teams:[{id:"T1",players:["A","C"]},{id:"T2",players:["B","D"]}],legsPerSet:3,legFormat:{type:"best_of",target:3,unit:"legs"}});
  const e=useX01EngineV3({config:cfg});
  const raw=[];
  const checkout = p=>{const x=tracked(state(e),p,20,2,raw.length+1);raw.push(x);e.throwVisit([x]);};
  checkout("A"); assert.equal(state(e).status,"leg_end"); e.startNextLeg();
  assert.equal(state(e).activePlayer,"B");
  e.throwVisit(visit("B",[0,1],[0,1],[0,1])); // C follows B
  checkout("C"); assert.equal(state(e).status,"set_end");
  e.startNextLeg(); assert.equal(state(e).currentSet,2); assert.equal(state(e).activePlayer,"C");
  assert.deepEqual(state(e).teamLegsWon,{T1:0,T2:0});
  assert.equal(state(e).teamSetsWon.T1,1);
});
test("first-to 2 sets / 2 legs, no clamped index at deciding set", ()=>{
  const cfg=config({setsToWin:2,legsPerSet:2,setFormat:{type:"first_to",target:2,unit:"sets"},legFormat:{type:"first_to",target:2,unit:"legs"}});
  const e=useX01EngineV3({config:cfg});
  for(const p of ["A","B","A","B","B","A"]) {
    e.throwVisit(visit(p,[20,2]));
    if(state(e).status!=="match_end") e.startNextLeg();
  }
  assert.equal(state(e).currentSet,3);
  assert.equal(state(e).currentLeg,2);
  assert.equal(state(e).status,"playing");
});
test("resume empty next leg with saved cursor; reject mismatched leg",()=>{
  const cfg=config();
  const dart={v:20,m:2,p:"A",setNo:1,legInSet:1,ts:1};
  const r=rebuildMatchFromHistory(cfg,[dart],{target:{currentSet:2,currentLeg:1}});
  assert.equal(r.newState.status,"playing");assert.equal(r.newState.activePlayer,"B");
  assert.equal(r.newState.setsWon.A,1);assert.equal(r.newState.scores.A,40);
  assert.throws(()=>rebuildMatchFromHistory(cfg,[{...dart,setNo:2}]), /X01_REPLAY_LEG_MISMATCH/);
});
test("rebuild after last visit in leg 3 matches exact live score and counters",()=>{
  const cfg=config();const e=useX01EngineV3({config:cfg});
  let raw=[];
  for(const p of ["A","B"]) {
    const d=tracked(state(e),p,20,2,raw.length+1);raw.push(d);e.throwVisit([d]);e.startNextLeg();
  }
  const b=state(e);const ds=[5,0,0].map(v=>tracked(b,"A",v,1,5));raw.push(...ds);
  e.throwVisit(ds); const snapshot=structuredClone(state(e));
  const result=e.rebuildFromDarts(raw.slice(0,-3),{undo:true,activePlayerId:"A"});
  assert.equal(result.state.currentSet,3);assert.deepEqual(result.state.setsWon,{A:1,B:1});
  assert.equal(result.state.scores.A,40);
  e.throwVisit(ds);assert.deepEqual(state(e).scores,snapshot.scores);
});
test("SOLO: bust closes turn even when active player does not change, undo remains in set 2",()=>{
  const cfg=config({players:[{id:"A",name:"A"}],setFormat:{type:"first_to",target:3,unit:"sets"}});
  const e=useX01EngineV3({config:cfg});
  const finish=tracked(state(e),"A",20,2,1);e.throwVisit([finish]);e.startNextLeg();
  const bust=tracked(state(e),"A",20,3,2);
  assert.equal(e.throwVisit([bust,tracked(state(e),"A",1,1,2)]).acceptedDarts,1);
  assert.equal(score(e).A,40);
  e.rebuildFromDarts([finish],{undo:true,activePlayerId:"A"});
  assert.equal(state(e).currentSet,2);assert.equal(state(e).setsWon.A,1);
  assert.equal(state(e).status,"playing");
});
test("saved cursor mismatch is rejected without changing the engine",()=>{
  const e=useX01EngineV3({config:config()}); const before=structuredClone(state(e));
  assert.throws(()=>e.rebuildFromDarts([], {target:{currentSet:1,currentLeg:1,status:"playing",scores:{A:10,B:40}}}), /X01_RESUME_CURSOR_DIVERGENCE/);
  assert.deepEqual(state(e),before);
});
const {formDoublesTeams, resolveDoublesLeaders, resolveDoublesStart, advanceDoublesSetup, normalizeDoublesSetup, fixedDoublesThrowOrder, isDoublesRoster} = await import(new URL("../src/lib/x01v3/x01DoublesOrder.ts",import.meta.url));
const doubles = (overrides={})=>config({
  gameMode:"teams",players:["A1","A2","B1","B2"].map(id=>({id,name:id})),
  teams:[{id:"TA",name:"Team A",players:["A1","A2"]},{id:"TB",name:"Team B",players:["B1","B2"]}],
  doublesOrderVersion:1,...normalizeDoublesSetup({}),legsPerSet:3,legFormat:{type:"best_of",target:3,unit:"legs"},...overrides
});
for(const [formation,pairs,partner] of [
  ["bull_14_23",[["B2","A1"],["A2","B1"]]],
  ["bull_13_24",[["B2","B1"],["A2","A1"]]],
  ["bull_12_34",[["B2","A2"],["B1","A1"]]],
  ["bull_captain",[["B2","A1"],["A2","B1"]],"A1"]
]){
  test("doubles: "+formation+" and reuse initial bull for both choices",()=>{
    const c=doubles({doublesFormation:formation,doublesLeaderMode:"formation",doublesStartMode:"formation"}),old=structuredClone(c);
    const formed=formDoublesTeams(c,["B2","A2","B1","A1"],partner);
    assert.deepEqual(formed.teams.map(t=>t.players),pairs);
    assert.deepEqual(c,old);
    assert.ok(formed.teams.every(t=>!c.teams.some(x=>x.id===t.id)));
    const ready=advanceDoublesSetup(formed); assert.equal(ready.stage,"review");
    assert.equal(ready.config.doublesStartApplied,true);
    assert.deepEqual(ready.config.chosenStartOrder,[pairs[0][0],pairs[1][0],pairs[0][1],pairs[1][1]]);
  });
}
test("doubles: separate bull for openers and for first team; no swap within teams",()=>{
  const c=doubles({doublesStartMode:"bull_leaders"});
  assert.equal(advanceDoublesSetup(c).stage,"leaders");
  const lead=resolveDoublesLeaders(c,["B2","A2","B1","A1"]);
  assert.deepEqual(lead.teams.map(t=>t.players),[["A2","A1"],["B2","B1"]]);
  assert.equal(advanceDoublesSetup(lead).stage,"start");
  const ready=resolveDoublesStart(lead,"TA",["A2","B2"]);
  assert.deepEqual(fixedDoublesThrowOrder(ready,0),["A2","B2","A1","B1"]);
  assert.deepEqual(fixedDoublesThrowOrder(ready,1),["B2","A2","B1","A1"]);
  assert.deepEqual(fixedDoublesThrowOrder(ready,2),["A2","B2","A1","B1"]);
  assert.throws(()=>resolveDoublesStart(lead,"TB",["A2","B2"]));
  assert.throws(()=>resolveDoublesStart(lead,"TA",["A1","B2"]));
});
test("doubles: starting team can use formation ranking independently of a new opener ranking",()=>{
  const c=formDoublesTeams(doubles({doublesFormation:"bull_14_23",doublesLeaderMode:"bull_all",doublesStartMode:"formation"}),["A1","B1","A2","B2"]);
  const lead=resolveDoublesLeaders(c,["B1","B2","A2","A1"]);
  const ready=advanceDoublesSetup(lead);
  assert.equal(ready.stage,"review");assert.equal(ready.config.doublesStartingTeamId,c.teams[0].id);
  assert.deepEqual(ready.config.chosenStartOrder,["B2","B1","A1","A2"]);
});
test("doubles: reject duplicate, foreign rank and invalid partner without mutation",()=>{
  const c=doubles({doublesFormation:"bull_captain"}),old=structuredClone(c);
  assert.throws(()=>formDoublesTeams(c,["A1","A1","B1","B2"],"B1"));
  assert.throws(()=>formDoublesTeams(c,["A1","A2","B1","Z"],"B1"));
  assert.throws(()=>formDoublesTeams(c,["A1","A2","B1","B2"],"A1"));
  assert.deepEqual(c,old);
  assert.equal(isDoublesRoster({...c,teams:[...c.teams,{id:"TC",players:[]}]}),false);
  assert.deepEqual(normalizeDoublesSetup({doublesFormation:"configured",doublesLeaderMode:"formation",doublesStartMode:"formation"}),normalizeDoublesSetup({}));
});
test("doubles: manual/configured/random setup, legacy non-doubles version unaffected",()=>{
  const c=doubles({doublesLeaderMode:"configured",doublesStartMode:"configured"});
  assert.deepEqual(advanceDoublesSetup(c).config.chosenStartOrder,["A1","B1","A2","B2"]);
  assert.equal(advanceDoublesSetup({...c,doublesLeaderMode:"manual"}).stage,"leaders");
  assert.equal(advanceDoublesSetup({...c,doublesStartMode:"manual"}).stage,"start");
  assert.equal(advanceDoublesSetup({...c,doublesLeaderMode:"random",doublesStartMode:"random"},()=>0).stage,"review");
  assert.equal(fixedDoublesThrowOrder({...c,doublesOrderVersion:undefined}),null);
});
test("doubles: real engine, four-player cycle, early set, fixed openers, UNDO and exact resume",()=>{
  const cfg=advanceDoublesSetup(resolveDoublesLeaders(doubles(),["A2","B2","A1","B1"])).config;
  const e=useX01EngineV3({config:cfg}),raw=[];
  function play(p,...darts){const ds=darts.map(([v,m])=>tracked(state(e),p,v,m,raw.length+1));e.throwVisit(ds);raw.push(...ds);}
  const miss=p=>play(p,[0,1],[0,1],[0,1]);
  const win=p=>play(p,[20,2]);
  assert.deepEqual(state(e).throwOrder,["A2","B2","A1","B1"]);
  for(const p of state(e).throwOrder){assert.equal(state(e).activePlayer,p);miss(p);}
  assert.equal(state(e).activePlayer,"A2"); win("A2");
  e.startNextLeg();assert.deepEqual(state(e).throwOrder,["B2","A2","B1","A1"]);
  miss("B2");win("A2");assert.equal(state(e).status,"set_end");
  e.startNextLeg();assert.equal(state(e).currentSet,2);
  assert.deepEqual(state(e).teamLegsWon,{TA:0,TB:0});
  assert.deepEqual(state(e).teamSetsWon,{TA:1,TB:0});
  assert.deepEqual(state(e).throwOrder,["A2","B2","A1","B1"]);
  const before=structuredClone(state(e)); const cut=raw.length;
  play("A2",[5,1],[0,1],[0,1]);
  assert.equal(state(e).scores.A1,35);
  const resumed=useX01EngineV3({config:cfg});
  resumed.rebuildFromDarts(raw,{matchId:before.matchId,target:state(e)});
  assert.deepEqual(state(resumed).throwOrder,state(e).throwOrder);
  assert.deepEqual(state(resumed).scores,state(e).scores);
  e.rebuildFromDarts(raw.slice(0,cut),{undo:true,activePlayerId:"A2"});
  assert.deepEqual(state(e).throwOrder,before.throwOrder);
  assert.deepEqual(state(e).scores,before.scores);
  assert.deepEqual(state(e).teamSetsWon,before.teamSetsWon);
  assert.equal(state(e).matchId,before.matchId);
  assert.throws(()=>e.rebuildFromDarts(raw.slice(0,cut),{undo:true,activePlayerId:"B1"}),/DOUBLES_UNDO_PLAYER_MISMATCH/);
  assert.equal(state(e).activePlayer,"A2");
  raw.length=cut;win("A2");e.startNextLeg();assert.deepEqual(state(e).throwOrder,["B2","A2","B1","A1"]);
  miss("B2");win("A2");assert.equal(state(e).status,"match_end");
});
test("doubles: three-leg set and wrong-player rejection are atomic",()=>{
  const cfg=advanceDoublesSetup(resolveDoublesLeaders(doubles(),["A1","B1","A2","B2"])).config;
  const e=useX01EngineV3({config:cfg});
  const before=structuredClone(state(e));
  assert.throws(()=>e.throwVisit(visit("A2",[20,2])),/DOUBLES_WRONG_PLAYER/);
  assert.deepEqual(state(e),before);
  e.throwVisit(visit("A1",[20,2]));e.startNextLeg();
  e.throwVisit(visit("B1",[20,2]));e.startNextLeg();
  e.throwVisit(visit("A1",[20,2]));assert.equal(state(e).status,"set_end");
  e.startNextLeg();assert.equal(state(e).currentSet,2);
  assert.deepEqual(state(e).throwOrder,["B1","A1","B2","A2"]);
  assert.throws(()=>fixedDoublesThrowOrder(doubles()),/X01_DOUBLES_SETUP_INCOMPLETE/);
  assert.throws(()=>fixedDoublesThrowOrder({...cfg,doublesStartingTeamId:"UNKNOWN"}),/X01_DOUBLES_INVALID_START/);
});
if(process.argv[2]) {
  const dir=resolve(process.argv[2]);
  const expected=[
    {set:1,leg:1,scores:[420,420,501,501],sets:[0,0,0,0]},
    {set:2,leg:1,scores:[8,122],sets:[1,0]},
    {set:3,leg:1,scores:[2,202],sets:[1,1]}
  ];
  for(const [i,file] of readdirSync(dir).filter(x=>x.endsWith(".json")).sort().entries()){
    test("actual incident export "+(i+1),()=>{
      const {payload:p,matchId}=JSON.parse(readFileSync(resolve(dir,file),"utf8"));
      const r=rebuildMatchFromHistory(p.config,p.darts,{matchId});
      const ex=expected[i],s=r.newState;
      assert.equal(s.status,"playing");assert.equal(s.currentSet,ex.set);assert.equal(s.currentLeg,ex.leg);
      assert.deepEqual(p.players.map(p=>s.scores[p.id]),ex.scores);
      assert.deepEqual(p.players.map(p=>s.setsWon[p.id]),ex.sets);
      console.log("  verified scores",p.players.map(p=>s.scores[p.id]));
      const last=p.darts.at(-1),cut=p.darts.findLastIndex(d=>d.ts!==last.ts)+1;
      const e=useX01EngineV3({config:p.config});
      e.rebuildFromDarts(p.darts,{matchId});
      const undo=e.rebuildFromDarts(p.darts.slice(0,cut),{undo:true,activePlayerId:last.playerId});
      assert.equal(undo.state.currentSet,ex.set);assert.equal(undo.state.status,"playing");
      assert.deepEqual(undo.state.setsWon,s.setsWon);
    });
  }
}
console.log("Passed",checks,"regression scenarios");
