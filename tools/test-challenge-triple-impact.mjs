import assert from 'node:assert/strict';
import {evaluateImpact,impactRules,impactKey} from '../src/lib/challengeTripleImpact.ts';
import {impactSubmission} from '../src/lib/challengeImpactSubmission.ts';
import {evaluateArcadeProgress,currentArcadePlayer} from '../src/lib/challengeArcadeEngine.ts';
import {fishCheckoutRoute} from '../src/lib/challengeFishTheFish.ts';
import {CHALLENGE_ARCADE_CATALOG} from '../src/lib/challengeArcadeCatalog.ts';
const hit=(zone,segment=null)=>({pid:'p',zone,segment});
for(const variant of ['classic','doubles','triples']){
 const r=impactRules(variant),hits=[];
 for(let k=0;k<r.block/3;k++)for(const n of r.precision)for(let j=0;j<3;j++)hits.push(hit(n?'T':j===1?'DBULL':'BULL',n||null));
 assert.equal(evaluateImpact(hits,variant).phase,2);
 for(const n of r.doubles)for(let j=0;j<r.threshold;j++)hits.push(hit('D',n));
 assert.equal(evaluateImpact(hits,variant).phase,3);
 for(const n of r.finishes){const route=fishCheckoutRoute(n,3);assert.ok(route.length);hits.push(...route.map(h=>hit(h.zone,h.segment)));}
 const p=evaluateImpact(hits,variant);assert.equal(p.complete,true);assert.equal(p.attempts,hits.length);assert.equal(p.phaseDarts.reduce((a,b)=>a+b,0),hits.length);
 const c={catalogChallengeId:'triple-impact',catalogVariant:variant,catalogLine:20,catalogRounds:5};assert.equal(evaluateArcadeProgress(hits,c).complete,true);assert.equal(currentArcadePlayer(hits,['p'],c),null);
 const submission=impactSubmission({target:impactKey(variant),entries:hits});assert.equal(submission.darts,hits.length);assert.equal(submission.score,hits.length);assert.throws(()=>impactSubmission({target:impactKey(variant),entries:hits.slice(0,-1)}));assert.throws(()=>impactSubmission({target:impactKey(variant),entries:[...hits,hit('MISS')]}));assert.equal(evaluateImpact(hits.slice(0,-1),variant).complete,false);
 console.log(variant,p.phaseDarts,p.attempts);
}
const r=impactRules('doubles'),h=[];for(let i=0;i<r.block;i++)h.push(hit('MISS'));assert.equal(evaluateImpact(h,'doubles').phase,1);assert.ok(CHALLENGE_ARCADE_CATALOG.some(c=>c.id==='triple-impact'));
console.log('TRIPLE IMPACT : OK');
