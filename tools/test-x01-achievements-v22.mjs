import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(s.startsWith('.')&&!/\.(ts|tsx|js|mjs)$/.test(s))return n(s+'.ts',c);throw e;}}});
const {detectLegAchievements:detect,countAchievementEvents,achievementsFromLegs,readX01Achievements,mergeAchievementCounts}=await import('../src/lib/x01v3/x01Achievements.ts');
const {buildFloatingStats}=await import('../src/lib/x01FloatingStats.ts');
const T=s=>({segment:s,multiplier:3}),D=s=>({segment:s,multiplier:2}),S=s=>({segment:s,multiplier:1}),bull=D(25);
const rules={startScore:501,outMode:'double',inMode:'single',gameMode:'solo'};
function v(id,before,darts,opts={}){const points=darts.reduce((n,d)=>n+d.segment*d.multiplier,0);const after=opts.bust?before:before-points;return {id,playerId:'A',before,after,score:before-after,darts,finish:after===0,...opts};}
const a=v(1,501,[T(20),T(20),T(20)]), b=v(2,321,[T(20),T(20),T(20)]), c=v(3,141,[T(20),T(19),D(12)]);
const ids=(events)=>events.map(e=>e.id);
assert.deepEqual(ids(detect([a,b,c],rules)),['max180','max180','nine']);
assert.deepEqual(ids(detect([a,b],rules)),['max180','max180']);
for(const darts of [[S(20),T(20),T(20)],[T(20),S(20),T(20)],[T(20),T(19),S(12)]]){
 const failed=v(3,141,darts);assert.deepEqual(ids(detect([a,b,failed],rules)),['max180','max180','nineMiss']);
}
assert.deepEqual(ids(detect([a,b,v(3,141,[T(20),T(19),T(8)],{bust:true})],rules)),['max180','max180','nineMiss']);
assert.deepEqual(ids(detect([a,b,{...c,scoreOnly:true,enteredScore:141}],rules)),['max180','max180']);
assert.equal(detect([a,{...b,scoreOnly:true,enteredScore:180},c],rules).some(e=>e.id==='nine'),false);
assert.equal(detect([a,b,c],{...rules,gameMode:'teams'}).some(e=>e.id==='nine'),false);
assert.equal(detect([a,b,c],{...rules,outMode:'master'}).some(e=>e.id==='nine'),false);
const b170=v(2,321,[T(20),T(18),T(19)]); // 171, remainder 150
assert.deepEqual(ids(detect([a,b170,v(3,150,[bull,bull,bull])],rules)),['max180','score171','tripleBull','nine']);
assert.deepEqual(ids(detect([v(1,501,[T(20),T(20),bull])],rules)),['score170']);
assert.deepEqual(ids(detect([v(1,170,[T(20),T(20),bull])],rules)),['bigFish']);
assert.deepEqual(ids(detect([v(1,501,[T(20),T(20),T(19)])],rules)),['score177']);
assert.deepEqual(ids(detect([v(1,501,[T(20),T(19),T(19)])],rules)),['score174']);
assert.deepEqual(ids(detect([v(1,501,[T(19),T(19),T(19)])],rules)),['score171']);
assert.deepEqual(ids(detect([v(1,501,[T(18),T(18),T(18)])],rules)),['score162']);
assert.deepEqual(ids(detect([v(1,501,[T(20),T(20),D(15)])],rules)),['score150']);
assert.deepEqual(ids(detect([v(1,167,[T(20),T(19),bull])],rules)),['highCheckout']);
assert.deepEqual(ids(detect([a,b,v(3,141,[S(20),{...S(1),autoFilled:true},{...S(1),autoFilled:true}])],rules)),['max180','max180','nineMiss']);
const legs=[{set:1,leg:1,visits:[a,b,c]},{set:2,leg:1,visits:[a,b,v(3,141,[S(20),T(20),T(20)])]}];
const counts=countAchievementEvents(achievementsFromLegs(legs,rules));
assert.deepEqual(counts.A,{max180:4,nine:1,nineMiss:1});
assert.deepEqual(readX01Achievements({summary:{x01AchievementsV1:{version:1,byPlayer:counts}}}).byPlayer.A,counts.A);
assert.equal(readX01Achievements({summary:{bestVisit:180}}),undefined);
assert.deepEqual(mergeAchievementCounts([counts.A,{nine:2}]),{nine:3,max180:4,nineMiss:1});
// Test the actual replay projection used in live and archival integration.
const config={...rules,players:[{id:'A',name:'A'}],legsPerSet:1,setsToWin:1};
const raw=[a,b,c].flatMap((visit,i)=>visit.darts.map(d=>({...d,playerId:'A',setNo:1,legInSet:1,source:'manual',ts:i+1})));
const model=buildFloatingStats(config,{currentSet:1,currentLeg:1,scores:{A:0},status:'match_end'},raw,d=>d);
assert.deepEqual(ids(achievementsFromLegs(model.legs,config)),['max180','max180','nine']);
const old={payload:{variant:'x01_v3',config,visitHistory:[a,b,c].map(v=>({...v,setNo:1,legInSet:1}))}};
assert.equal(readX01Achievements(old).byPlayer.A.nine,1);
console.log('X01 achievements: scores, high checkouts, nine hit/miss, bust, synthetic, score-only, set boundaries, stored plus historical data and real replay projection OK');
const {normalizeX01HistoryRecord}=await import('../src/lib/normalizeX01HistoryRecord.ts');
const archived={kind:'x01',status:'finished',matchId:'m1',startScore:501,x01StartScore:501,x01Variant:'solo',outMode:'double',players:[{id:'A',name:'A'}],summary:{x01AchievementsV1:{version:1,byPlayer:counts}}};
assert.deepEqual(normalizeX01HistoryRecord(archived).participants[0].achievements,counts.A);
const legacyHeader={...archived,summary:{},visitHistory:old.payload.visitHistory};
assert.equal(readX01Achievements(legacyHeader)?.byPlayer.A.nine,1);
console.log('Canonical participant projection and header-only recovery OK');
