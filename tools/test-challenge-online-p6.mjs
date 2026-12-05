import assert from 'node:assert/strict';
import {adaptiveImpactRules,DEFAULT_IMPACT_CUSTOM,parseImpactCustom,impactKey,impactRules,evaluateImpact,impactConfigFromKey} from '../src/lib/challengeTripleImpact.ts';
import {impactSubmission} from '../src/lib/challengeImpactSubmission.ts';
import {onlineReplayRules,onlineReplayCode,replayGameConfig,onlineReplaySubmission,compareOnlineBenchmark} from '../src/lib/challengeOnlineReplay.ts';
import {arcadeOnlineMin} from '../src/lib/challengeArcadeOnline.ts';
import {evaluateArcadeProgress} from '../src/lib/challengeArcadeEngine.ts';
import {fishCheckoutRoute} from '../src/lib/challengeFishTheFish.ts';
const custom='0.17_3.12_32.50.170_1_3', other='0.18_3.12_32.50.170_1_3';
const target=impactKey('classic',custom),otherTarget=impactKey('classic',other);
assert.notEqual(target,otherTarget);assert.notEqual(impactKey('classic',DEFAULT_IMPACT_CUSTOM),impactKey('classic'));assert.equal(impactConfigFromKey(target).impactCustom,custom);
for(const bad of ['','0.0_1_32_1_3','0_0_32_1_3','0_1_169_1_3','0_1_1_1_3','0_1_32_4_3','0_1_32_1_5','00_1_32_1_3','0_1_32_0_3','0_1_32_1_0','0_1_32.32_1_3']){assert.equal(parseImpactCustom(bad),null,bad);assert.equal(onlineReplayRules('arcade-triple-impact-v2-custom-'+bad),null,bad);}
assert.ok(parseImpactCustom(DEFAULT_IMPACT_CUSTOM));
const r=impactRules('classic',custom),hits=[];const hit=(zone,segment=null)=>({pid:'p',zone,segment});
for(let round=0;round<r.block/3;round++)for(const n of r.precision)for(let i=0;i<3;i++)hits.push(hit(n?'T':'DBULL',n||null));
for(const n of r.doubles){if(n===12)hits.push(hit('MISS'),hit('MISS'),hit('MISS'));for(let i=0;i<r.threshold;i++)hits.push(hit('D',n));}
for(const n of r.finishes)hits.push(...fishCheckoutRoute(n,3).map(h=>hit(h.zone,h.segment)));
const config=replayGameConfig(target,'p','duel');assert.equal(config.impactCustom,custom);assert.deepEqual(onlineReplayRules(onlineReplayCode(target)),onlineReplayRules(target));assert.ok(arcadeOnlineMin(target));
const progress=evaluateArcadeProgress(hits,config);assert.equal(progress.complete,true);assert.equal(progress.attempts,hits.length);assert.equal(progress.impact.targetStats.D12.attempts,4);assert.equal(progress.impact.targetStats.D12.successes,1);assert.equal(progress.impact.targetStats.F170.successes,1);
const verified=impactSubmission({target,entries:hits,score:1});assert.equal(verified.score,hits.length);assert.equal(verified.stats.exerciseConfig.impactCustom,custom);assert.equal(onlineReplaySubmission(target,{target,entries:hits}).score,hits.length);assert.throws(()=>onlineReplaySubmission(otherTarget,{target,entries:hits}));assert.throws(()=>impactSubmission({target:otherTarget,entries:hits}));assert.throws(()=>impactSubmission({target,entries:hits.slice(0,-1)}));assert.throws(()=>impactSubmission({target,entries:[...hits,hit('MISS')]}));assert.ok(compareOnlineBenchmark(target,{score:10,darts:10,accuracy:90,bestStreak:2},{score:20,darts:20,accuracy:99,bestStreak:4})<0);
const session={config,telemetry:{hits},telemetryCoverage:'exact'};
assert.equal(adaptiveImpactRules([]),null);assert.equal(adaptiveImpactRules([{...session,telemetryCoverage:'partial'}]),null);assert.equal(adaptiveImpactRules([{...session,telemetry:{hits:hits.slice(0,-1)}}]),null);
const adaptive=adaptiveImpactRules([session,session]);assert.equal(adaptive.samples,2);const adapted=parseImpactCustom(adaptive.custom);assert.equal(adapted.doubles[0],12);assert.ok(adapted.precision.includes(17));assert.ok(adapted.finishes.includes(170));assert.equal(onlineReplayRules(impactKey('classic',adaptive.custom)).config.impactCustom,adaptive.custom);
assert.deepEqual(adaptiveImpactRules([session,session]),adaptive);
console.log('P6 : règlements personnalisés stricts, parcours, cibles impossibles, rejeu, classement minimum, isolation, télémétrie et adaptation déterministe OK.');
