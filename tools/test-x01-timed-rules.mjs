/* X01 clocks and PDC deciding-set integration, real engine and replay. */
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
const { syncX01Clock, x01TimeLabel, normalizeX01TimerSeconds } = await import("../src/lib/x01v3/x01TimedRules.ts");
const { decidingSetScores, checkSetWinV3, checkMatchWinV3, applyLegWinV3, applySetWinV3 }=await import("../src/lib/x01v3/x01FlowV3.ts");
const { goToNextLeg }=await import("../src/hooks/useX01EngineV3.ts");
const { resolveDoublesLeaders,resolveDoublesStart }=await import("../src/lib/x01v3/x01DoublesOrder.ts");
const cfg=(extra={})=>({id:"test",startScore:40,inMode:"simple",outMode:"double",gameMode:"solo",serveMode:"alternate",
  players:["A","B"].map(id=>({id,name:id})),setsToWin:3,legsPerSet:5,
  setFormat:{type:"best_of",target:3,unit:"sets"},legFormat:{type:"best_of",target:5,unit:"legs"},...extra});
const teamCfg=extra=>resolveDoublesStart(resolveDoublesLeaders(cfg({...extra,gameMode:"teams",
  players:["A","C","B","D"].map(id=>({id,name:id})),teams:[{id:"TA",name:"Team A",players:["A","C"]},{id:"TB",name:"Team B",players:["B","D"]}],
  doublesOrderVersion:1,doublesFormation:"configured"}),["A","B","C","D"]),"TA");
let checks=0;
function test(name,fn){fn();checks++;console.log("OK",name)}
const st=e=>e.getCurrentEngineState();
function play(e,raw,darts){
  const before=st(e), p=before.activePlayer,ts=raw.length+1;
  const inputs=darts.map(([v,m])=>({v,m,p,playerId:p,segment:v,multiplier:m,setNo:before.currentSet,legInSet:before.currentLeg,ts}));
  const r=e.throwVisit(inputs);raw.push(...inputs.slice(0,r.acceptedDarts));return r;
}
function restore(c,raw,target) {
  const e=useX01EngineV3({config:c});
  e.rebuildFromDarts(raw,{matchId:target.matchId,target:{...target,baseThrowOrder:target._baseThrowOrder}});
  assert.deepEqual(st(e).scores,target.scores);
  assert.deepEqual(st(e).timerEvent,target.timerEvent);
  assert.deepEqual(st(e).timerResult,target.timerResult);
  assert.equal(st(e).status,target.status);
  return e;
}
test("Duel: lowest remaining wins without checkout or fake set; finished replay exact",()=>{
  const c=cfg({matchTimerSeconds:300}),e=useX01EngineV3({config:c}),raw=[];
  play(e,raw,[[10,1],[0,1],[0,1]]);
  play(e,raw,[[5,1],[0,1],[0,1]]);
  const before=structuredClone(st(e));e.expireMatchTimer(1000,raw.length);
  assert.equal(st(e).status,"match_end");
  assert.equal(st(e).timerResult.winnerSideId,"A");
  assert.equal(st(e).timerResult.reason,"timer");
  assert.deepEqual(st(e).scores,before.scores);assert.deepEqual(st(e).legsWon,before.legsWon);assert.deepEqual(st(e).setsWon,before.setsWon);
  assert.equal(e.throwVisit([{segment:20,multiplier:2}]).acceptedDarts,0);
  restore(c,raw,st(e));
});
test("Doubles: shared remaining, winner by score even against previous legs, exact replay",()=>{
  const c=teamCfg({matchTimerSeconds:60}),e=useX01EngineV3({config:c}),raw=[];
  play(e,raw,[[20,2]]);e.startNextLeg();
  assert.equal(st(e).activePlayer,"B");
  play(e,raw,[[15,1],[0,1],[0,1]]);
  play(e,raw,[[5,1],[0,1],[0,1]]);
  e.expireMatchTimer(9,raw.length);
  assert.equal(st(e).timerResult.winnerSideId,"TB");assert.equal(st(e).teamLegsWon.TA,1);
  assert.deepEqual(st(e).timerResult.remainingAtExpiry,{TB:25,TA:35});
  restore(c,raw,st(e));
});
test("Match clock tie: current or next checkout decides, undo cannot cross recorded expiry",()=>{
  const c=cfg({matchTimerSeconds:60}),e=useX01EngineV3({config:c}),raw=[];
  play(e,raw,[[10,1],[0,1],[0,1]]);play(e,raw,[[10,1],[0,1],[0,1]]);
  e.expireMatchTimer(123,raw.length);const tied=structuredClone(st(e));
  assert.equal(tied.status,"playing");assert.equal(tied.timerEvent.tied,true);assert.equal(tied.timerResult,undefined);
  assert.throws(()=>e.rebuildFromDarts(raw.slice(0,-1),{undo:true}),/TIMER_EVENT_OUTSIDE_HISTORY/);assert.deepEqual(st(e),tied);
  restore(c,raw,tied);
  play(e,raw,[[15,2]]);
  assert.equal(st(e).status,"match_end");assert.equal(st(e).timerResult.reason,"timer_sudden_death");assert.equal(st(e).timerResult.winnerSideId,"A");
  assert.equal(st(e).legsWon.A,1);assert.equal(st(e).setsWon.A,0);
  restore(c,raw,st(e));
});
test("Expiry on empty leg 2 after earlier set: replay advances to event cursor",()=>{
  const c=cfg({matchTimerSeconds:60,legsPerSet:1,legFormat:{type:"best_of",target:1,unit:"legs"}}),e=useX01EngineV3({config:c}),raw=[];
  play(e,raw,[[20,2]]);e.startNextLeg();e.expireMatchTimer(42,raw.length);
  assert.equal(st(e).currentSet,2);assert.equal(st(e).timerEvent.tied,true);
  const resumed=restore(c,raw,st(e));
  play(resumed,raw,[[20,2]]);
  assert.equal(st(resumed).timerResult.winnerSideId,"B");restore(c,raw,st(resumed));
});
test("Expiry during set-end overlay chooses actual lowest score and does not advance",()=>{
  const c=cfg({matchTimerSeconds:60,legsPerSet:1,legFormat:{type:"best_of",target:1,unit:"legs"}}),e=useX01EngineV3({config:c}),raw=[];
  play(e,raw,[[20,2]]);assert.equal(st(e).status,"set_end");
  e.expireMatchTimer(42,raw.length);assert.equal(st(e).timerResult.winnerSideId,"A");restore(c,raw,st(e));
});
test("Corrupted timer event cannot mutate engine",()=>{
  const c=cfg({matchTimerSeconds:60}),e=useX01EngineV3({config:c}),raw=[];
  play(e,raw,[[1,1],[0,1],[0,1]]);e.expireMatchTimer(123,raw.length);
  const other=useX01EngineV3({config:c}),before=structuredClone(st(other)),target=structuredClone(st(e));target.timerEvent.remaining.A=10;
  assert.throws(()=>other.rebuildFromDarts(raw,{target}),/TIMER_REPLAY_DIVERGENCE/);assert.deepEqual(st(other),before);
});
test("Visit timer stable through external partial darts, resets on next turn and resume",()=>{
  const c=cfg({matchTimerSeconds:60,visitTimerSeconds:20}),e=useX01EngineV3({config:c});
  let clock=syncX01Clock(c,st(e),0,null,1000);assert.equal(clock.matchDeadline,61000);assert.equal(clock.visitDeadline,21000);
  e.throwDart({segment:5,multiplier:1,playerId:"A"});
  clock=syncX01Clock(c,st(e),1,clock,5000);assert.equal(clock.visitDeadline,21000);
  clock=syncX01Clock(c,st(e),1,JSON.parse(JSON.stringify(clock)),25000);assert.equal(clock.visitDeadline,21000);assert.equal(st(e).activePlayer,"A");
  e.throwDart({segment:0,multiplier:1,playerId:"A"});e.throwDart({segment:0,multiplier:1,playerId:"A"});
  clock=syncX01Clock(c,st(e),3,clock,30000);assert.equal(clock.visitDeadline,50000);assert.equal(clock.matchDeadline,61000);assert.equal(st(e).activePlayer,"B");
  assert.equal(x01TimeLabel(-10),"0:00");assert.equal(x01TimeLabel(61000),"1:01");assert.equal(normalizeX01TimerSeconds(Infinity),0);
});
test("Normal match win still ends before enabled match timer",()=>{
  const c=cfg({matchTimerSeconds:300,setsToWin:1,legsPerSet:1,setFormat:{type:"best_of",target:1,unit:"sets"},legFormat:{type:"best_of",target:1,unit:"legs"}}),e=useX01EngineV3({config:c}),raw=[];
  play(e,raw,[[20,2]]);assert.equal(st(e).status,"match_end");assert.equal(st(e).timerResult,undefined);
});
let finishes=0;
for(const teams of [false,true])for(const mode of ["best_of","first_to"]){
  const opts={decidingSetTieBreak:true,setFormat:{type:mode,target:mode==="first_to"?2:3,unit:"sets"},legFormat:{type:mode,target:mode==="first_to"?3:5,unit:"legs"}};
  const c=teams?teamCfg(opts):cfg(opts);
  const ids=teams?["TA","TB"]:["A","B"],lk=teams?"teamLegsWon":"legsWon",sk=teams?"teamSetsWon":"setsWon";
  const initial=structuredClone(st(useX01EngineV3({config:c})));
  initial.currentSet=3;initial[sk]={[ids[0]]:1,[ids[1]]:1};
  function walk(prev){
    for(const id of ids){
      const m=structuredClone(prev);
      const win=teams?{winnerTeamId:id}:{winnerPlayerId:id};
      applyLegWinV3(c,m,win);
      const [a,b]=ids.map(x=>m[lk][x]??0), w=checkSetWinV3(c,m);
      const end=Math.max(a,b)>=3&&(Math.abs(a-b)>=2||a+b===11);
      assert.equal(!!w,end);
      if(end){finishes++;assert.deepEqual(w,win);applySetWinV3(c,m,w);assert.deepEqual(checkMatchWinV3(c,m),w);}
      else{m.status="leg_end";const n=goToNextLeg(m,c);assert.equal(n.currentLeg,a+b+1);assert.notEqual(n.activePlayer,m.activePlayer);walk(n);}
    }
  }
  walk(initial);
}
test("Full engine 5-5 -> 11th leg, then undo and replay exactly, in duel and doubles",()=>{
  for(const teams of [false,true]){
    const c=teams?teamCfg({decidingSetTieBreak:true}):cfg({decidingSetTieBreak:true});
    const e=useX01EngineV3({config:c}),raw=[];
    const getSide=pid=>teams?c.teams.find(t=>t.players.includes(pid)).id:pid;
    const ids=teams?["TA","TB"]:["A","B"];
    const takeLeg=side=>{
      while(getSide(st(e).activePlayer)!==side)play(e,raw,[[0,1],[0,1],[0,1]]);
      play(e,raw,[[20,2]]);
    };
    for(let i=0;i<3;i++){takeLeg(ids[0]);e.startNextLeg();}
    for(let i=0;i<3;i++){takeLeg(ids[1]);e.startNextLeg();}
    assert.equal(st(e).currentSet,3);
    for(let i=0;i<10;i++){takeLeg(ids[i%2]);assert.equal(st(e).status,"leg_end");e.startNextLeg();}
    assert.equal(st(e).currentLeg,11);assert.deepEqual(decidingSetScores(c,st(e)),[5,5]);
    const baseline=raw.slice();const current=structuredClone(st(e));
    play(e,raw,[[1,1],[0,1],[0,1]]);
    e.rebuildFromDarts(baseline,{undo:true,activePlayerId:current.activePlayer});raw.splice(baseline.length);
    assert.deepEqual(st(e).scores,current.scores);assert.equal(st(e).currentLeg,11);
    takeLeg(ids[0]);assert.equal(st(e).status,"match_end");restore(c,raw,st(e));
  }
});
console.log("Passed",checks,"clock/integration scenarios and",finishes,"deciding-set completions");
