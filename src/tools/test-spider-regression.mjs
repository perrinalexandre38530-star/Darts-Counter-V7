import assert from 'node:assert/strict';
import { createSpiderState, playSpiderVisit, normalizeSpiderConfig, spiderDartScore, spiderDartLabel, spiderOutValid, spiderCheckout, spiderBotVisit, spiderStandings, SPIDER_CLEAR_PER_ROUND, SPIDER_MAX_ROUNDS, SPIDER_NORMAL_TARGETS } from '../src/lib/gameEngines/spiderEngine.ts';
const p = (id,name=id) => ({id,name});
const config = (other={}) => normalizeSpiderConfig({ selectedIds:['a','b'],playersList:[p('a'),p('b')],...other});
const d = (v,mult=1)=>({v,mult});
let s = createSpiderState([p('a'),p('b')],config());
assert.equal(s.players.length,2);
assert.equal(s.targets.length,8);
assert.equal(s.perPlayer.a.remaining,41);
assert.equal(spiderDartScore(d(25,1)),25);
assert.equal(spiderDartScore(d(25,2)),50);
assert.equal(spiderDartScore(d(25,1),'full'),50);
assert.equal(spiderDartLabel(d(25,1)),'1/2 BULL');
assert.equal(spiderDartLabel(d(25,2)),'BULL');
assert.equal(spiderOutValid(d(20,1),'double'),false);
assert.equal(spiderOutValid(d(20,2),'master'),true);
assert.deepEqual(spiderCheckout(41,'straight','split',2)?.map(x=>spiderDartScore(x)),[40,1]);
// 40 + 1 tue la premiere araignée en deux fléchettes, la troisième continue sur la suivante.
s=playSpiderVisit(s,[d(20,2),d(1,1),d(20,1)]);
assert.equal(s.perPlayer.a.cleared,1);
assert.equal(s.perPlayer.a.remaining,32);
assert.equal(s.perPlayer.a.score,100); // finish S1 => 100×1×1
assert.equal(s.activePlayerIndex,1);
// BUST efface les points ET les objectifs de la volée, pas les statistiques de fléchettes.
s=playSpiderVisit(s,[d(20,3),d(0,1)]);
assert.equal(s.perPlayer.b.score,0);
assert.equal(s.perPlayer.b.remaining,41);
assert.equal(s.perPlayer.b.busts,1);
assert.equal(s.perPlayer.b.darts,2);
// Miss sans capture casse le combo, sans annuler une réduction licite.
s=playSpiderVisit(s,[d(0),d(0),d(0)]);
assert.equal(s.perPlayer.a.combo,0);
assert.equal(s.perPlayer.a.remaining,32);
assert.equal(s.perPlayer.a.rounds,2);
let ds=createSpiderState([p('a')],normalizeSpiderConfig({selectedIds:['a'],outRule:'double'}));
ds=playSpiderVisit(ds,[d(20,2),d(1,1)]);
assert.equal(ds.perPlayer.a.busts,1); // 40 restant 1 ne peut pas finir en double
assert.equal(ds.perPlayer.a.remaining,41);
// Un finish non-double est un BUST à Double Out.
let dr=createSpiderState([p('a')],normalizeSpiderConfig({selectedIds:['a'],outRule:'double'}));
dr=playSpiderVisit(dr,[d(20,1),d(20,1),d(1,1)]);
assert.equal(dr.perPlayer.a.cleared,0);
assert.equal(dr.perPlayer.a.busts,1);
// 15 tours par participant, y compris les tours MISS.
let single=createSpiderState([p('a')],normalizeSpiderConfig({selectedIds:['a']}));
for(let r=1;r<=SPIDER_MAX_ROUNDS;r++) single=playSpiderVisit(single,[d(0),d(0),d(0)]);
assert.equal(single.finished,true);
assert.equal(single.perPlayer.a.rounds,15);
assert.equal(single.perPlayer.a.score,0);
// CLEAR avec le dernier spider détruit sur le second tour : bonus 13 × 500.
let clear=createSpiderState([p('a')],normalizeSpiderConfig({selectedIds:['a']}));
const starts=[...SPIDER_NORMAL_TARGETS];
// Forge seulement l'état de progression, et teste le finish via le moteur réel.
clear.perPlayer.a.spiderIndex=7;clear.perPlayer.a.cleared=7;clear.perPlayer.a.remaining=1;clear.perPlayer.a.rounds=1;
clear=playSpiderVisit(clear,[d(1)]);
assert.equal(clear.finished,true);
assert.equal(clear.perPlayer.a.clearBonus,13*SPIDER_CLEAR_PER_ROUND);
assert.equal(clear.perPlayer.a.cleared,8);
assert.equal(clear.perPlayer.a.rounds,2);
// Classement équipes = score agrégé des membres.
let teams=createSpiderState([p('a'),p('b')],config({participantMode:'teams',teamConfigs:[{id:'one',name:'One',color:'red',playerIds:['a']},{id:'two',name:'Two',color:'blue',playerIds:['b']}]}));
teams=playSpiderVisit(teams,[d(20,2),d(1)]);
assert.equal(spiderStandings(teams)[0].id,'one');
assert.equal(spiderBotVisit(teams,'hard',()=>.1).length>0,true);
console.log('SPIDER MSS regression ✓ (bust, checkout, combo, bull, 15 rounds, clear, teams, bot)');
assert.equal(spiderCheckout(20,'straight','split',0),null);
let multi=createSpiderState([p('a')],normalizeSpiderConfig({selectedIds:['a']}));
multi.targets=[1,2,3,4,5,6,7,8];multi.perPlayer.a.remaining=1;
assert.deepEqual(spiderBotVisit(multi,'hard',()=>0),[d(1),d(1,2),d(1,3)]);
console.log('SPIDER V2 checkout and successive bot targets ✓');
