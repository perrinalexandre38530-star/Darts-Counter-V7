import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(s.startsWith('.')&&!/\.(ts|tsx|js|mjs)$/.test(s))return n(s+'.ts',c);throw e;}}});
const {crowdReaction,hasSixRealDarts,nineDarterCrowdReaction:r}=await import('../src/lib/x01v3/x01CrowdReactions.ts');
const config={startScore:501,inMode:'single'};
const T=n=>({v:n,mult:3}), D=n=>({v:n,mult:2}), S=n=>({v:n,mult:1}), bull=D(25);
function sequence(left,hits,expected){const actual=hits.map((_,i)=>r(hits.slice(0,i+1),left,config,true));assert.deepEqual(actual,expected,JSON.stringify({left,hits}));}
sequence(141,[T(20),T(19),D(12)],['t20','t20','yeah']);
sequence(141,[T(19),T(20),D(12)],['t20','t20','yeah']);
sequence(141,[T(17),T(20),D(15)],['t20','t20','yeah']);
sequence(170,[T(20),T(20),bull],['t20','t20','yeah']);
sequence(167,[T(20),T(19),bull],['t20','t20','yeah']);
sequence(161,[bull,T(19),T(18)],['disappointed',null,null]); // impossible to finish 111 in two double-out darts
sequence(161,[T(20),T(17),bull],['t20','t20','yeah']);
sequence(150,[bull,bull,bull],['t20','t20','yeah']);
sequence(141,[S(20),T(20),T(20)],['disappointed',null,null]);
sequence(141,[T(20),S(20),T(20)],['t20','disappointed',null]);
sequence(141,[T(20),T(19),S(12)],['t20','t20','disappointed']);
sequence(141,[T(20),T(19),T(8)],['t20','t20','disappointed']); // zero with a triple = bust
sequence(141,[T(20),T(20),S(20)],['t20','disappointed',null]);
for(const impossible of [159,162,163,165,166,168,169,171,180,140])assert.equal(r([T(20)],impossible,config,true),undefined);
assert.equal(r([T(20)],141,config,false),undefined);
assert.equal(r([T(20)],141,{...config,startScore:301},true),undefined);
assert.equal(crowdReaction([T(20)],false,false),'t20');
assert.equal(crowdReaction([T(20),S(20)],false,false),'disappointed');
assert.equal(crowdReaction([T(20),T(20),T(20)],false,false),'yeah');
const real=Array.from({length:6},()=>({playerId:'A',setNo:1,legInSet:2,segment:20,multiplier:3}));
assert.equal(hasSixRealDarts(real,'A',1,2),true);
assert.equal(hasSixRealDarts(real,'A',1,1),false);
assert.equal(hasSixRealDarts(real,'B',1,2),false);
assert.equal(hasSixRealDarts(real.slice(0,5),'A',1,2),false);
for(const invalid of [{scoreInputMode:'visit_score'},{source:'missing_dart_miss'},{autoFilled:true},{segment:25,multiplier:3},{segment:0,multiplier:0}])assert.equal(hasSixRealDarts([...real.slice(0,5),{...real[5],...invalid}],'A',1,2),false);
console.log('P5: 9-darter routes, alternative targets, bull, lost attempt once, invalid finish, bogey scores, replay eligibility, ordinary 180 — OK');

// Independent enumeration: every valid route between 141 and 170 must
// encourage both opening darts and celebrate the closing double, whether
// or not it is the engine's preferred checkout suggestion.
const all=[...Array.from({length:20},(_,i)=>[S(i+1),D(i+1),T(i+1)]).flat(),S(25),bull];
const finishers=all.filter(h=>h.mult===2);
const points=h=>h.v*h.mult;
let routes=0;
for(const a of all)for(const b of all)for(const c of finishers){
 const score=points(a)+points(b)+points(c);
 if(score<141||score>170)continue;
 sequence(score,[a,b,c],['t20','t20','yeah']);
 routes++;
}
assert.ok(routes>0);
console.log(routes+' valid double-out routes verified');
