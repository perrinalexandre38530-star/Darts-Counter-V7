import { strict as assert } from 'node:assert';
import { SEGMENTS, summarizePerfectVisits, type PerfectVisit } from '../src/lib/perfectSegments';
import { masteryIndex,masterySummary,comparisonRows,MASTERY_LEVELS } from '../src/lib/perfectSegmentsMastery';
import { perfectOnlineSubmission,perfectOnlineObjective,isPerfectOnlineTarget,perfectOnlineMin } from '../src/lib/perfectSegmentsOnline';
const v=(segment:string|null,key='profile:a'):PerfectVisit=>({segment,key,playerId:key,mode:'x01',date:1,matchId:'m',dartSetId:''});
for(const [i,l] of MASTERY_LEVELS.entries()){assert.equal(masteryIndex(l.min),i);if(i)assert.equal(masteryIndex(l.min-1),i-1);}
assert.equal(masterySummary(summarizePerfectVisits(SEGMENTS.map(s=>v(s)))).earned,62);
assert.equal(masterySummary(summarizePerfectVisits(SEGMENTS.map(s=>v(s)))).families[4]?.level,1);
assert.equal(masterySummary(summarizePerfectVisits(Array.from({length:500},()=>v('T20')))).earned,7);
assert.equal(masterySummary(summarizePerfectVisits([])).earned,0);
const cmp=comparisonRows([v('T20'),v(null),v('S20','profile:b'),v('D20','profile:b')],[{id:'a',name:'A'},{id:'b',name:'B'},{id:'a',name:'alias'},{id:'c',name:'C'}]);
assert.deepEqual(cmp.map(r=>r.id),['b','a','c']);assert.equal(cmp[1]?.rate,.5);assert.equal(cmp[2]?.rate,null);
const row=(v:number,mult:number,offset:number)=>({offset,darts:Array.from({length:3},()=>({v,mult}))});
const singles=Array.from({length:20},(_,i)=>row(i+1,1,i));
const base={challenge:'singles',minutes:5,elapsedMs:100,visits:singles,score:999};
assert.equal(perfectOnlineSubmission(base).score,20);assert.equal(perfectOnlineSubmission(base).darts,60);
assert.throws(()=>perfectOnlineSubmission({...base,visits:singles.slice(0,-1)}));assert.throws(()=>perfectOnlineSubmission({...base,visits:[...singles,row(1,1,20)]}));
assert.throws(()=>perfectOnlineSubmission({...base,visits:[...singles.slice(0,-1),row(25,3,19)]}));
assert.throws(()=>perfectOnlineSubmission({...base,visits:[...singles.slice(0,-1),row(20,1,-1)]}));
const bull={challenge:'bull',minutes:5,elapsedMs:100,visits:Array.from({length:30},(_,i)=>row(i%2?25:1,1,i))};assert.equal(perfectOnlineSubmission(bull).score,15);assert.throws(()=>perfectOnlineSubmission({...bull,visits:bull.visits.slice(1)}));
const rush={challenge:'rush',minutes:5,elapsedMs:300000,visits:[row(20,3,10),row(20,3,20),row(25,2,30)]};assert.equal(perfectOnlineSubmission(rush).score,2);assert.throws(()=>perfectOnlineSubmission({...rush,elapsedMs:299999}));assert.throws(()=>perfectOnlineSubmission({...rush,visits:[row(20,3,300000)]}));
assert.notEqual(perfectOnlineObjective('rush',5).target,perfectOnlineObjective('rush',10).target);assert.equal(perfectOnlineMin('perfect-v1-bull'),false);assert.equal(isPerfectOnlineTarget('perfect-v1-rush-2'),false);
console.log('Perfect Segments P6/P7 OK');
for(const [challenge,mult] of [['doubles',2],['triples',3]] as const){const r=perfectOnlineSubmission({...base,challenge,visits:singles.map((_,i)=>row(i+1,mult,i))});assert.equal(r.score,20);}
const ultimate=SEGMENTS.map((s,i)=>s==='B25'?row(25,1,i):s==='B50'?row(25,2,i):row(Number(s.slice(1)),['S','D','T'].indexOf(s[0]!)+1,i));assert.equal(perfectOnlineSubmission({...base,challenge:'ultimate',visits:ultimate}).score,62);
