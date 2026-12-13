import {register} from 'node:module';
register('./kids-test-loader.mjs',import.meta.url);
import assert from 'node:assert/strict';
const {appendSession,restoreMissing,newSessionId}=await import('../src/kids/journal.ts');
const {exportJunior,importJunior}=await import('../src/kids/engine.ts');
const p={id:'a',nickname:'Test',level:'discovery',sessions:3,attempts:27,hits:12};
const e={id:newSessionId(),kind:'free',activity:'discovery',attempts:9,hits:5,at:Date.now()};
const apply=p=>({...p,sessions:p.sessions+1,attempts:p.attempts+9,hits:p.hits+5});
const next=appendSession(p,e,apply);assert.equal(next.sessions,4);assert.equal(next.hits,17);assert.equal(next.journal.length,1);assert.equal(appendSession(next,e,apply),next);assert.deepEqual(importJunior(exportJunior([next])),[next]);assert.deepEqual(restoreMissing([next],[p]),[next]);assert.deepEqual(restoreMissing([next],[]),[next]);assert.equal(restoreMissing([next],[{...p,id:'b'}]).length,2);assert.throws(()=>exportJunior([{...next,journal:[e,e]}]));assert.throws(()=>exportJunior([{...next,journal:[{...e,hits:10}]}]));assert.notEqual(newSessionId(),newSessionId());console.log('P13 OK');
