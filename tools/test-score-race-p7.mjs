import './register-typescript-relative-imports.mjs';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const E=await import('../src/lib/scoreRace/engine.ts');
const C=await import('../src/lib/scoreRace/checkout170.ts');
const {readRaceProfileMatch,preferred170StatsVariant,raceProfileTotals}=await import('../src/lib/scoreRace/raceHistory.ts');
const {encodeCompactMatch,decodeCompactMatch}=await import('../src/lib/matchCompactCodec.ts');
const players=[{id:'a',name:'A',profileId:'a'},{id:'b',name:'B',profileId:'b'}];
// Snapshot-only BO3: A wins 2–1 despite fewer cumulative points.
const rules={rounds:1,objective:0,format:E.normalizeRaceFormat({legsTarget:3})};
let s=E.emptyRace();
for(const score of [30,20,0,180,30,20])s=E.commitRaceTotal('happy_mille',rules,players,s,score,100+s.visits.length);
const result=E.deriveRace('happy_mille',rules,players,s.visits);
assert.deepEqual(result.winners,['a']);
const rec={id:'bo3',kind:'happy_mille',status:'finished',players,summary:{ranking:[{playerId:'b',rank:1},{playerId:'a',rank:2}]},payload:{mode:'happy_mille',players,config:rules,stateSnapshot:{mode:'happy_mille',players,raceState:s}}};
const a=readRaceProfileMatch(rec,'happy_mille','a'),b=readRaceProfileMatch(rec,'happy_mille','b');
assert.equal(a.outcome,'win');assert.equal(b.outcome,'loss');assert.equal(a.legsWon,2);assert.equal(b.legsWon,1);
assert.deepEqual(a.rec.summary.ranking.map(r=>[r.playerId,r.rank]),[['a',1],['b',2]]);
assert.equal(a.rec.summary.perPlayer[0].legsWon,2);assert.equal(a.rec.summary.format.legsTarget,3);
assert.equal(a.rec.decoded.visitHistory.length,6);
assert.equal(raceProfileTotals([a]).legsWon,2);
assert.equal(readRaceProfileMatch(decodeCompactMatch(encodeCompactMatch(rec)),'happy_mille','a').legsWon,2);
// 170 DO: restored journal has player-local visit indexes, no duplicate attempt number.
const t={v:20,mult:3},bull={v:25,mult:2},m={v:0,mult:1};
const checkout170={target:2,carry:false};let c=C.emptyCheckout();
for(const darts of [[t,t,bull],[m,m,m],[t,t,bull]]){for(const d of darts)c=C.pushCheckout(players,checkout170,c,d);c=C.commitCheckout(players,checkout170,c,1);}
const checkout={id:'co',kind:'game_170',status:'finished',players,payload:{mode:'game_170',config:{variant170:'checkout',checkout170},stateSnapshot:{mode:'game_170',variant170:'checkout',players,raceState:c}}};
const entry=readRaceProfileMatch(checkout,'game_170','a');
assert.equal(entry.score,2);assert.equal(entry.fastestClosure,3);
assert.deepEqual(entry.rec.decoded.visitHistory.map(v=>[v.playerId,v.visitIndex]),[['a',0],['b',0],['a',1]]);
assert.equal(preferred170StatsVariant([entry],null),'checkout');
assert.equal(preferred170StatsVariant([entry],'exact'),'exact');
assert.equal(preferred170StatsVariant([{variant:'exact'},entry],null),'exact');
assert.equal(preferred170StatsVariant([],null),'exact');
// Static integration checks against the actual project sources and included assets.
const source=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const app=source('src/App.tsx'),registry=source('src/games/dartsGameRegistry.ts'),stats=source('src/pages/StatsHub.tsx');
for(const mode of ['game_170','happy_mille']){
 assert.ok(app.includes('case "'+mode+'_config"'));
 assert.ok(app.includes('case "'+mode+'_play"'));
 assert.ok(registry.includes('tab: "'+mode+'_config"'));
 assert.ok(stats.includes('currentMode === "'+mode+'"'));
}
for(const ticker of ['ticker_v170.png','ticker_happy_mille.png'])assert.ok(existsSync(new URL('../src/assets/tickers/'+ticker,import.meta.url)));
assert.match(source('src/components/ScoreRaceStatsPanel.tsx'),/preferred170StatsVariant\(all,variantChoice\)/);
console.log('P7 OK — historique BO3 restauré, rangs/legs réels, journal DO, sélection de variante, routes/centre de statistiques/tickers.');
