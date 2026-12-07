import assert from 'node:assert/strict';
import {spiderSubmission,isSpiderOnlineTarget} from '../src/lib/spiderOnline.ts';
import {createSpiderState,normalizeSpiderConfig,playSpiderVisit} from '../src/lib/gameEngines/spiderEngine.ts';
for(const challengeId of ['precision','double','expert']){
 const visits=Array.from({length:15},()=>[{v:0,mult:1}]);
 const b={challengeId,visits,score:999999};
 assert.equal(spiderSubmission(b).score,0);assert.equal(spiderSubmission(b).darts,15);assert.ok(isSpiderOnlineTarget(spiderSubmission(b).target));
 assert.throws(()=>spiderSubmission({...b,visits:visits.slice(1)}));assert.throws(()=>spiderSubmission({...b,visits:[...visits,visits[0]]}));
 assert.throws(()=>spiderSubmission({...b,visits:[[{v:25,mult:3}],...visits.slice(1)]}));
 assert.throws(()=>spiderSubmission({...b,visits:[[{v:21,mult:1}],...visits.slice(1)]}));
}
const visits=[[{v:20,mult:2},{v:1,mult:1}],...Array.from({length:14},()=>[{v:0,mult:1}])];
assert.equal(spiderSubmission({challengeId:'precision',visits}).score,100);
assert.equal(spiderSubmission({challengeId:'double',visits}).score,0);
assert.throws(()=>spiderSubmission({challengeId:'fake',visits}));
console.log('SPIDER online replay OK');
