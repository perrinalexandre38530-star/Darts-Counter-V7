import assert from 'node:assert/strict';
import {makePin,verifyPin,validPin,readPreferences,writePreferences,defaults} from '../src/kids/parent.ts';
assert.equal(validPin('0123'),true);assert.equal(validPin('123'),false);assert.equal(validPin('abcd'),false);
const a=await makePin('0123'),b=await makePin('0123');assert.notEqual(a,b);assert.equal(await verifyPin('0123',a),true);assert.equal(await verifyPin('1234',a),false);assert.equal(await verifyPin('0123','bad'),false);await assert.rejects(makePin('1'));
const data=new Map();globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
assert.deepEqual(readPreferences(),defaults);writePreferences({voice:true,family:false,print:false});assert.deepEqual(readPreferences(),{voice:true,family:false,print:false});
console.log('MSS KIDS P7: OK');
