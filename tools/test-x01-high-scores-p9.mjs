import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(s.startsWith('.')&&!/\.(ts|tsx|js|mjs)$/.test(s))return n(s+'.ts',c);throw e;}}});
const {X01_HIGH_SCORES,X01_HIGH_SCORE_IDS,X01_ACHIEVEMENTS,x01HighScoreId,detectLegAchievements:detect,countAchievementEvents,readX01Achievements}=await import('../src/lib/x01v3/x01Achievements.ts');
const rules={startScore:501,outMode:'double',inMode:'single',gameMode:'solo'};
const hits=[{segment:25,multiplier:1},{segment:25,multiplier:2}];
for(let segment=1;segment<=20;segment++)for(let multiplier=1;multiplier<=3;multiplier++)hits.push({segment,multiplier});
hits.push({segment:0,multiplier:0});
const pts=d=>d.segment*d.multiplier;
const sum=arr=>arr.reduce((s,d)=>s+pts(d),0);
const achievable=new Set();
let tested=0;
const v=(score,darts,more={})=>({id:1,playerId:'A',before:501,after:501-score,score,darts,...more});
for(const a of hits)for(const b of hits)for(const c of hits){
 const darts=[a,b,c],score=sum(darts);
 if(score<150||score>180)continue;
 achievable.add(score);tested++;
 const events=detect([v(score,darts)],rules);
 const expected=darts.every(d=>d.segment===25&&d.multiplier===2)?'tripleBull':x01HighScoreId(score);
 assert.equal(events.length,1,JSON.stringify(darts));
 assert.equal(events[0].id,expected,JSON.stringify(darts));
 assert.equal(events[0].score,score);
}
assert.deepEqual(X01_HIGH_SCORES,[...achievable].sort((a,b)=>a-b));
assert.equal(achievable.size,22);
for(let score=150;score<=180;score++){
 const events=detect([v(score,[],{scoreOnly:true,enteredScore:score})],rules);
 assert.equal(events.length,achievable.has(score)?1:0,'direct total '+score);
 if(events.length)assert.equal(events[0].id,x01HighScoreId(score));
}
assert.deepEqual([...Array(31)].map((_,i)=>150+i).filter(n=>!achievable.has(n)),[163,166,169,172,173,175,176,178,179]);
for(const id of Object.values(X01_HIGH_SCORE_IDS))assert.ok(X01_ACHIEVEMENTS.some(d=>d.id===id));
const T=segment=>({segment,multiplier:3}), D=segment=>({segment,multiplier:2}), S=segment=>({segment,multiplier:1});
assert.deepEqual(detect([v(162,[T(20),T(20),T(14)])],rules).map(e=>e.id),['score162']);
assert.deepEqual(detect([v(150,[T(20),T(20),D(15)])],rules).map(e=>e.id),['score150']);
assert.equal(detect([v(150,[T(20),T(20),D(15)],{bust:true})],rules).length,0);
assert.equal(detect([v(150,[T(20),T(20),S(15),S(15)])],rules).length,0);
assert.equal(detect([v(150,[T(20),T(20),{...D(15),autoFilled:true}])],rules).length,0);
assert.equal(detect([v(170,[T(20),T(20),D(25)],{before:170,after:0,finish:true})],rules)[0].id,'bigFish');
assert.equal(detect([v(167,[T(20),T(19),D(25)],{before:167,after:0,finish:true})],rules)[0].id,'highCheckout');
const a={...v(168,[T(20),T(20),T(16)]),setNo:1,legInSet:1};
const b={...v(162,[T(20),T(20),T(14)]),id:2,setNo:1,legInSet:1};
const report={version:1,byPlayer:{A:{score162:3,max180:2}}};
const old={summary:{x01AchievementsV1:report},payload:{variant:'x01_v3',config:rules,visitHistory:[a,b]}};
assert.deepEqual(readX01Achievements(old).byPlayer.A,{score162:3,max180:2,score168:1});
assert.deepEqual(readX01Achievements(old).byPlayer.A,readX01Achievements(old).byPlayer.A);
assert.deepEqual(report.byPlayer.A,{score162:3,max180:2});
assert.deepEqual(readX01Achievements({...old,summary:{x01AchievementsV1:{...report,scoreRange:1}}}).byPlayer.A,report.byPlayer.A);
assert.deepEqual(countAchievementEvents(detect([a,b],rules)).A,{score168:1,score162:1});
const cards=readFileSync('src/components/X01AchievementCards.tsx','utf8');
for(const id of Object.values(X01_HIGH_SCORE_IDS)){
 const path='src/assets/x01-achievements/'+id+'.webp';
 assert.ok(cards.includes(id+'.webp'));
 const [w,h,min,max]=execFileSync('magick',[path,'-alpha','extract','-format','%w %h %[fx:minima] %[fx:maxima]','info:'],{encoding:'utf8'}).trim().split(/\s+/).map(Number);
 assert.deepEqual([w,h,min,max],[800,450,0,1],id);
 const corners=execFileSync('magick',[path,'-alpha','extract','-format','%[fx:p{0,0}] %[fx:p{w-1,0}] %[fx:p{0,h-1}] %[fx:p{w-1,h-1}]','info:'],{encoding:'utf8'}).trim().split(/\s+/).map(Number);
 assert.ok(corners.every(v=>v<.04),id+' opaque corner');
}
console.log('P9 OK: '+tested+' ordered legal high-score combinations; 22 possible totals, 9 impossible; score-only, special finishes, old reports, all 22 score stickers alpha verified.');
