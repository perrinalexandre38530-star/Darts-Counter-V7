import { register } from 'node:module';
register('./kids-test-loader.mjs', import.meta.url);
import assert from 'node:assert/strict';
const { start, throwResult, record, load, save } = await import('../src/kids/engine.ts');
let s=start('numbers');
for(let i=0;i<9;i++){assert.equal(s.target,i%5+1);s=throwResult(s,i%2===0);}
assert.equal(s.hits,5);assert.equal(s.attempts,9);assert.equal(throwResult(s,true),s);
const j={id:'a',nickname:'Test',level:'numbers',attempts:0,hits:0,sessions:0};
assert.equal(record(j,start('numbers')),j);assert.equal(record({...j,level:'precision'},s).sessions,0);
const result=record(j,s);assert.equal(result.sessions,1);assert.equal(result.hits,5);
let raw='';globalThis.localStorage={getItem:()=>raw,setItem:(_,v)=>{raw=v;}};
save([result]);assert.deepEqual(load(),[result]);raw='{bad';assert.deepEqual(load(),[]);raw=JSON.stringify([{...result,hits:99}]);assert.deepEqual(load(),[]);
console.log('MSS KIDS P1: OK');
