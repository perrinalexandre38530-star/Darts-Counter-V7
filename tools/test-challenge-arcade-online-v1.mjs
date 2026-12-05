import assert from 'node:assert/strict';
import {CHALLENGE_ARCADE_CATALOG} from '../src/lib/challengeArcadeCatalog.ts';
import {evaluateArcadeProgress,arcadeRuleDetails} from '../src/lib/challengeArcadeEngine.ts';
import {arcadeOnlineEligible,arcadeOnlineConfig,arcadeOnlineKey,parseArcadeOnlineKey,arcadeOnlineSubmission,arcadeOnlineMin} from '../src/lib/challengeArcadeOnline.ts';
let count=0;
for(const mode of CHALLENGE_ARCADE_CATALOG.filter(c=>arcadeOnlineEligible(c.id))){
 const c=arcadeOnlineConfig({catalogChallengeId:mode.id,catalogRounds:5,catalogLine:17,catalogVariant:'triples',catalogTarget:90,catalogStep:5,catalogMin:50,catalogMax:80,catalogLives:4,catalogSeed:24});
 const key=arcadeOnlineKey(c);assert.deepEqual(parseArcadeOnlineKey(key),c,mode.id);assert.equal(arcadeOnlineKey(parseArcadeOnlineKey(key)),key);
 const journal=[];let p=evaluateArcadeProgress(journal,c);const path=arcadeRuleDetails(c).kind==='path';
 for(let i=0;i<500&&!p.complete;i++){
  const o=p.current;let zone=path&&o?o.zone==='S'?'G':o.zone:'MISS';let segment=['G','P','T','D'].includes(zone)?o?.segment||20:null;
  journal.push({pid:'player',zone,segment,choice:'classic'});p=evaluateArcadeProgress(journal,c);
 }
 assert.ok(p.complete,mode.id);const s=arcadeOnlineSubmission({target:key,entries:journal});assert.equal(s.score,path?p.attempts:p.score,mode.id);assert.equal(s.darts,p.attempts);assert.equal(arcadeOnlineMin(key),path);assert.throws(()=>arcadeOnlineSubmission({target:key,entries:[...journal,{zone:'MISS',segment:null,choice:'classic'}]}));count++;
}
assert.equal(count,39);assert.equal(arcadeOnlineKey({catalogChallengeId:'perfect-line',catalogLine:20,catalogRounds:17,catalogTarget:30}),arcadeOnlineKey({catalogChallengeId:'perfect-line',catalogLine:20}));assert.notEqual(arcadeOnlineKey({catalogChallengeId:'perfect-line',catalogLine:20}),arcadeOnlineKey({catalogChallengeId:'perfect-line',catalogLine:19}));assert.notEqual(arcadeOnlineKey({catalogChallengeId:'crazy-wheel',catalogStep:3}),arcadeOnlineKey({catalogChallengeId:'crazy-wheel',catalogStep:4}));assert.notEqual(arcadeOnlineKey({catalogChallengeId:'safe',catalogSeed:1}),arcadeOnlineKey({catalogChallengeId:'safe',catalogSeed:2}));assert.throws(()=>arcadeOnlineSubmission({target:'arcade-v1-bad',entries:[{zone:'T',segment:20}]}));assert.equal(arcadeOnlineEligible('territory-war'),false);console.log(`${count} moteurs indépendants ONLINE testés.`);

const ghostConfig=arcadeOnlineConfig({catalogChallengeId:'ghost-challenge',catalogRounds:1});
const ghostLog=[{pid:'p',zone:'T',segment:20},{pid:'p',zone:'D',segment:20},{pid:'p',zone:'MISS',segment:null}];
assert.equal(arcadeOnlineEligible('ghost-challenge'),true);assert.equal(evaluateArcadeProgress(ghostLog,{...ghostConfig,catalogGhost:[999,999,999]}).score,evaluateArcadeProgress(ghostLog,{...ghostConfig,catalogGhost:[0,0,0]}).score);assert.equal(arcadeOnlineSubmission({target:arcadeOnlineKey(ghostConfig),entries:ghostLog}).score,100);
