import { register } from 'node:module';
register('./kids-test-loader.mjs', import.meta.url);
import assert from 'node:assert/strict';
const {MISSIONS,accessible,recommend,beginMission,missionThrow,recordMission}=await import('../src/kids/academy.ts');
const {load,save}=await import('../src/kids/engine.ts');
let a={}; assert.equal(recommend('precision',a),'target');assert.throws(()=>beginMission('numbers','precision',a));
function play(id,level,hits){let s=beginMission(id,level,a);assert.equal(recordMission(a,s),a);for(let i=0;i<9;i++)s=missionThrow(s,i<hits);assert.equal(missionThrow(s,true),s);a=recordMission(a,s);}
play('target','precision',2);assert.equal(beginMission('target','precision',a).goal,4);play('target','precision',9);assert.equal(a.target.mastered,false);play('target','precision',9);assert.equal(a.target.mastered,false);play('target','precision',9);assert.equal(a.target.mastered,true);
for(const m of MISSIONS.slice(1)){assert.equal(accessible(m.id,'precision',a),true);play(m.id,'precision',9);play(m.id,'precision',9);assert.equal(a[m.id].mastered,true);}
assert.equal(recommend('precision',a),undefined);assert.equal(accessible('numbers','discovery',a),false);
let raw='';globalThis.localStorage={getItem:()=>raw,setItem:(_,v)=>raw=v};const p={id:'a',nickname:'Test',level:'precision',attempts:0,hits:0,sessions:0,academy:a};save([p]);assert.deepEqual(load(),[p]);console.log('MSS KIDS P4: OK');
