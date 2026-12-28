import assert from "node:assert/strict";
import {
  BowlingRuleError, createBowlingMatch, evaluateBowlingGame, getBowlingMatchView,
  playBowlingRoll, restoreBowlingMatch, undoBowlingRoll,
} from "../src/engine/bowling/bowlingEngine.ts";
const roll = count => ({ count });
const game = counts => evaluateBowlingGame(counts.map(roll));
const seq = (n, arr) => Array.from({length:n},()=>arr).flat();
const throws = (fn, code) => assert.throws(fn, e => e instanceof BowlingRuleError && e.code === code);
const groups = [];
function test(name, fn) { fn(); groups.push(name); console.log("PASS",name); }

test("known games and cumulative scoring",()=>{
  assert.equal(game(seq(10,[0,0])).finalScore,0);
  assert.equal(game(seq(10,[9,0])).finalScore,90);
  assert.equal(game([...seq(10,[5,5]),5]).finalScore,150);
  const perfect=game(seq(12,[10]));
  assert.equal(perfect.finalScore,300);
  assert.deepEqual(perfect.frames.map(f=>f.cumulative),[30,60,90,120,150,180,210,240,270,300]);
  assert.equal(perfect.stats.strikes,12);
  assert.equal(perfect.stats.strikeFrames,10);
  assert.equal(perfect.stats.longestStrikeStreak,12);
  assert.equal(perfect.stats.bonusRolls,2);
  assert.equal(perfect.stats.rolls,12);
  assert.equal(game([10,7,3,9,0,10,0,8,8,2,0,6,10,10,10,8,1]).finalScore,167);
});

test("incomplete strikes and spares remain unscored until their bonuses",()=>{
  let v=game([10]);
  assert.equal(v.frames[0].kind,"strike"); assert.equal(v.frames[0].complete,true);
  assert.equal(v.frames[0].score,null); assert.equal(v.frames[0].cumulative,null);
  assert.equal(v.confirmedTotal,0); assert.equal(v.finalScore,null);
  v=game([10,10]); assert.equal(v.frames[0].score,null);
  v=game([10,10,4]); assert.equal(v.frames[0].score,24); assert.equal(v.frames[1].score,null);
  v=game([10,10,4,5]); assert.equal(v.frames[1].score,19); assert.equal(v.confirmedTotal,52);
  v=game([2,8]); assert.equal(v.frames[0].score,null);
  v=game([2,8,0]); assert.equal(v.frames[0].score,10); assert.equal(v.frames[1].score,null);
  assert.deepEqual(game([0,10]).frames[0].rolls.map(r=>r.symbol),["-","/"]);
});

test("10th frame rack resets and notation",()=>{
  const prefix=seq(9,[0,0]);
  const check=(suffix,points,symbols,bonusRolls)=>{
    const v=game([...prefix,...suffix]);
    assert.equal(v.finalScore,points);
    assert.deepEqual(v.frames[9].rolls.map(r=>r.symbol),symbols);
    assert.equal(v.stats.bonusRolls,bonusRolls);
    assert.equal(v.turn,null);
    assert.equal(v.frames.length,10);
  };
  check([10,10,10],30,["X","X","X"],2);
  check([10,10,7],27,["X","X","7"],2);
  check([10,7,3],20,["X","7","/"],2);
  check([10,0,10],20,["X","-","/"],2);
  check([7,3,10],20,["7","/","X"],1);
  check([0,10,0],10,["-","/","-"],1);
  check([9,0],9,["9","-"],0);
  check([10,9,0],19,["X","9","-"],2);
  const p=game([...prefix,10,7]); assert.equal(p.turn.maxPins,3); assert.equal(p.finalScore,null);
  throws(()=>game([...prefix,10,7,4]),"TOO_MANY_PINS");
  throws(()=>game([...prefix,9,0,0]),"GAME_FINISHED");
  throws(()=>game([...prefix,7,3,10,0]),"INVALID_ROLL"); // 22 deliveries are impossible
  assert.equal(game([...prefix,10,10]).turn.maxPins,10);
  assert.equal(game([...prefix,7,3]).turn.maxPins,10);
});

test("fouls, exact pin sets, count-only uncertainty, illegal inputs",()=>{
  const v=evaluateBowlingGame([{count:0,foul:true},{count:10}]);
  assert.deepEqual(v.frames[0].rolls.map(r=>r.symbol),["F","/"]);
  assert.equal(v.stats.fouls,1);
  assert.equal(v.stats.creditedPinfall,10);
  const exact=evaluateBowlingGame([{count:7,knockedPins:[1,2,3,4,5,8,9]}]);
  assert.deepEqual(exact.turn.standingPins,[6,7,10]);
  assert.equal(evaluateBowlingGame([{count:7,knockedPins:[1,2,3,4,5,8,9]},{count:3,knockedPins:[10,6,7]}]).frames[0].kind,"spare");
  throws(()=>evaluateBowlingGame([{count:7,knockedPins:[1,2,3,4,5,8,9]},{count:1,knockedPins:[1]}]),"PIN_NOT_STANDING");
  assert.equal(game([7]).turn.standingPins,null);
  throws(()=>evaluateBowlingGame([{count:7},{count:2,knockedPins:[6,7]}]),"UNKNOWN_RACK");
  assert.equal(game([7,3]).turn.standingPins.length,10);
  assert.equal(game([0]).turn.standingPins.length,10);
  assert.equal(game([10]).turn.standingPins.length,10);
  throws(()=>game([8,3]),"TOO_MANY_PINS");
  for (const n of [-1,11,0.5,NaN,Infinity,"7",null]) throws(()=>game([n]),"INVALID_ROLL");
  throws(()=>evaluateBowlingGame([{count:1,foul:true}]),"INVALID_ROLL");
  throws(()=>evaluateBowlingGame([{count:2,knockedPins:[1,1]}]),"INVALID_ROLL");
  throws(()=>evaluateBowlingGame([{count:1,knockedPins:[11]}]),"INVALID_ROLL");
  throws(()=>evaluateBowlingGame([{count:1,knockedPins:new Array(1)}]),"INVALID_ROLL");
  throws(()=>evaluateBowlingGame([{count:2,knockedPins:[1]}]),"INVALID_ROLL");
});

test("multiplayer frame order, stable ID, immutable event log, ties and undo",()=>{
  const players=[{id:"A",name:"Même nom"},{id:"B",name:"Même nom"},{id:"C",name:"C"}];
  let m=createBowlingMatch(players);
  const view=()=>getBowlingMatchView(m);
  const add=(id,count)=>{m=playBowlingRoll(m,{playerId:id,roll:roll(count)});};
  assert.equal(view().activePlayerId,"A");
  throws(()=>playBowlingRoll(m,{playerId:"B",roll:roll(10)}),"OUT_OF_TURN");
  const original=JSON.stringify(m);
  const next=playBowlingRoll(m,{playerId:"A",roll:roll(10)});
  assert.equal(JSON.stringify(m),original);
  assert.deepEqual(undoBowlingRoll(next),m);
  add("A",7); assert.equal(view().activePlayerId,"A");
  add("A",3); assert.equal(view().activePlayerId,"B");
  add("B",10); assert.equal(view().activePlayerId,"C");
  add("C",0); add("C",0); assert.equal(view().activePlayerId,"A");
  assert.equal(view().turn.frame,2);
  m=undoBowlingRoll(m); assert.equal(view().activePlayerId,"C"); assert.equal(view().turn.delivery,2);
  add("C",0);
  const restored=restoreBowlingMatch(JSON.parse(JSON.stringify(m)));
  assert.deepEqual(restored,m);
  const tampered=JSON.parse(JSON.stringify(m)); tampered.events[1].playerId="B";
  throws(()=>restoreBowlingMatch(tampered),"OUT_OF_TURN");
  const seeded=createBowlingMatch(players);
  m=seeded;
  for(let f=1;f<=10;f++) for(const id of ["A","B","C"]) {
    assert.equal(view().activePlayerId,id); assert.equal(view().turn.frame,f);
    if(id==="C") { add(id,0); add(id,0); }
    else { add(id,10); if(f===10) { assert.equal(view().activePlayerId,id); add(id,10); add(id,10); } }
  }
  assert.equal(view().finished,true); assert.equal(view().activePlayerId,null);
  assert.deepEqual(view().winnerIds,["A","B"]);
  assert.deepEqual(view().players.map(p=>p.game.finalScore),[300,300,0]);
  throws(()=>add("A",10),"GAME_FINISHED");
  const completed=m;
  m=undoBowlingRoll(m);
  assert.equal(view().finished,false); assert.deepEqual(view().winnerIds,[]);
  assert.equal(view().activePlayerId,"C"); assert.equal(view().turn.frame,10); assert.equal(view().turn.delivery,2);
  add("C",0); assert.deepEqual(m,completed);
  while(m.events.length) m=undoBowlingRoll(m);
  assert.deepEqual(m,seeded);
  assert.deepEqual(undoBowlingRoll(m),m);
  throws(()=>createBowlingMatch([]),"INVALID_PLAYER");
  throws(()=>createBowlingMatch([{id:"a",name:"A"},{id:"a",name:"B"}]),"DUPLICATE_PLAYER");
  throws(()=>restoreBowlingMatch({...seeded,version:2}),"INVALID_STATE");
  throws(()=>restoreBowlingMatch({...seeded,mode:"no-tap"}),"INVALID_STATE");
  throws(()=>restoreBowlingMatch({...seeded,events:[{playerId:"A",roll:{count:11}}]}),"INVALID_ROLL");
});

test("all legal 10th-frame sequences and invalid excess rack pinfall",()=>{
  // Independent enumeration of the rack rule, not using the engine to select valid input.
  // Use nine strike frames to also check bonuses received by frames 8 and 9.
  let legal=0, illegal=0;
  const prefix=Array(9).fill(10);
  for(let a=0;a<=10;a++) for(let b=0;b<=10;b++) {
    if(a<10 && a+b>10) { throws(()=>game([...prefix,a,b]),"TOO_MANY_PINS"); illegal++; continue; }
    if(a<10 && a+b<10) {
      const result=game([...prefix,a,b]);
      assert.equal(result.finalScore,240 + 3*a + 2*b);
      legal++;
      continue;
    }
    for(let c=0;c<=10;c++) {
      if(a===10 && b!==10 && b+c>10) { throws(()=>game([...prefix,a,b,c]),"TOO_MANY_PINS"); illegal++; continue; }
      const result=game([...prefix,a,b,c]);
      assert.equal(result.finalScore,240 + 3*a + 2*b + c);
      legal++;
    }
  }
  console.log("tenth frame cases:",legal,"legal;",illegal,"invalid");
});

// Independent standard scoring oracle over flat deliveries, for complete games.
function oracle(r) {
  let total=0,i=0;
  for(let f=0;f<10;f++){
    if(r[i]===10){ total+=10+r[i+1]+r[i+2]; i++; }
    else if(r[i]+r[i+1]===10){ total+=10+r[i+2]; i+=2; }
    else { total+=r[i]+r[i+1]; i+=2; }
  }
  return total;
}
test("5,000 deterministic random complete games vs independent scoring oracle",()=>{
  let seed=0x9E3779B9;
  const rnd=(max)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%(max+1);};
  for(let iter=0;iter<5000;iter++){
    const r=[];
    for(let f=1;f<=10;f++){
      const a=rnd(10);r.push(a);
      if(f<10 && a===10)continue;
      const b=rnd(a===10?10:10-a);r.push(b);
      if(f===10 && (a===10 || a+b===10))r.push(rnd(a===10&&b!==10?10-b:10));
    }
    const actual=game(r);
    assert.equal(actual.finalScore,oracle(r),r.join(","));
    assert(actual.finalScore>=0 && actual.finalScore<=300);
    assert.equal(actual.frames.every(f=>f.complete&&f.score!==null),true);
  }
});
console.log("PASS",groups.length,"test groups");
