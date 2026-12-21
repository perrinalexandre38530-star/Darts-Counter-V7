import {strict as assert} from 'node:assert';
import {readPerfectHistory,PERFECT_HISTORY_EVENTS} from '../src/lib/perfectSegmentsHistory';
import {summarizePerfectVisits,perfectProfileKey} from '../src/lib/perfectSegments';
const profile={id:'ninja-current',name:'Ninja'};
const darts=(v:number,mult=1)=>Array.from({length:3},()=>({v,mult}));
const records=Array.from({length:129},(_,i)=>({id:'storage-'+i,matchId:'match-'+i,kind:'x01',status:'finished',sport:'darts',createdAt:i+1,updatedAt:i+1,players:[{id:'ninja-old',name:'Ninja'}],payload:{visitHistory:[{playerId:'ninja-old',idx:1,legNo:1,darts:darts(i<3?20:19)}]}}));
const sessions=Array.from({length:38},(_,i)=>({id:'session-'+i,modeId:'training_lab',participantId:profile.id,participantType:'player',endedAt:1000+i,visitHistory:[{darts:darts(16,2)}]}));
let prepared=0,reads=0,legacyCalls=0,firstCount=0,lastDone=0;
const source={
  prepare:async()=>{prepared++;return{rows:records,get:async(id:string)=>{reads++;return records.find(r=>r.id===id);}};},
  list:async()=>{legacyCalls++;return[];},
  getCanonicalV4:async()=>{legacyCalls++;return null;},
  listTraining:async()=>sessions,
  resolveProfileId:(id:string)=>id==='ninja-old'?profile.id:id
};
const result=await readPerfectHistory(source,[profile],()=>true,(p,visits)=>{
  assert(p.done>=lastDone);lastDone=p.done;
  if(p.done===1){assert.equal(reads,1);firstCount=summarizePerfectVisits(visits).segments.S20!.count;}
},async()=>{});
assert(result);assert.equal(prepared,1);assert.equal(reads,129);assert.equal(legacyCalls,0);assert.equal(firstCount,1);assert.equal(lastDone,167);
const stats=summarizePerfectVisits(result.visits.filter(v=>v.key===perfectProfileKey(profile)));
assert.equal(stats.segments.S20!.count,3);assert.equal(stats.segments.S19!.count,126);assert.equal(stats.segments.D16!.count,38);assert.equal(stats.observed,167);assert.equal(result.unread,0);
assert(!PERFECT_HISTORY_EVENTS.includes('dc-x01-canonical-updated'));
let active=true;
const aborted=await readPerfectHistory(source,[profile],()=>active,(p)=>{if(p.done===1)active=false;},async()=>{});
assert.equal(aborted,null);
const failed=await readPerfectHistory({...source,prepare:async()=>({rows:records.slice(0,2),get:async(id:string)=>{if(id===records[0]!.id)throw Error('damaged');return records[1];}})},[profile],()=>true,()=>{},async()=>{});
assert.equal(failed?.unread,1);assert.equal(summarizePerfectVisits(failed!.visits).total,39);
console.log('PASS V91: 129 matches + 38 sessions, one prepared reader, progressive results, aliases and damaged-row recovery.');
