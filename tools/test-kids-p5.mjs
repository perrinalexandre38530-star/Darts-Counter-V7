import {register} from 'node:module';
register('./kids-test-loader.mjs',import.meta.url);
import assert from 'node:assert/strict';
const {progression}=await import('../src/kids/progression.ts');
const p={id:'a',nickname:'Test',level:'discovery',attempts:0,hits:0,sessions:0};
assert.equal(progression(p).xp,0);assert.equal(progression(p).accuracy,null);assert.equal(progression(p).medals.filter(m=>m.earned).length,0);
const q={...p,attempts:50,hits:25,sessions:6};assert.equal(progression(q).xp,130);assert.equal(progression(q).level,2);assert.equal(progression(q).accuracy,50);assert.equal(progression(q).medals.filter(m=>m.earned).length,3);
assert.ok(progression({...q,attempts:51,sessions:7}).xp>progression(q).xp);console.log('MSS KIDS P5: OK');
