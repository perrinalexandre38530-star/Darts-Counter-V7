import { strict as assert } from 'node:assert';
import { readPerfectHistory } from '../src/lib/perfectSegmentsHistory';
import { extractPerfectVisits, summarizePerfectVisits,perfectProfileKey } from '../src/lib/perfectSegments';
const profiles=[{id:'current',name:'Ninja'},{id:'other',name:'Other'},{id:'bot_1',name:'CPU',isBot:true}];
const resolve=(id:string)=>id==='old'?'current':id;
const darts=(n:number,m=1)=>Array.from({length:3},()=>({v:n,mult:m}));
const visit=(playerId:string,n:number,m=1)=>({playerId,darts:darts(n,m)});
const match=(id:string,payload:any,extra:any={})=>({id,matchId:id,status:'finished',kind:'x01',sport:'darts',createdAt:100,updatedAt:200,players:[{id:'old',name:'Ninja'}],payload,...extra});
const rows=[
 match('x01',{visitHistory:[visit('old',20),visit('other',20,3),visit('bot_1',20,3),{...visit('old',20,3),scoreInputMode:'visit_score'}]}),
 match('legacy',{summary:{players:[{id:'old',visits:[{throw:darts(19,2)}]}]}}),
 match('mirror',{visitHistory:[visit('old',20)]},{kind:'training_repeat_master'}),
 match('recovery',{visitHistory:[]},{kind:'training_repeat_master'}),
 match('multi',{legs:[{id:'L1',visits:[{...visit('old',17,3),id:'1'}]},{id:'L2',visits:[{...visit('old',17,3),id:'1'}]}]}),
 match('old-replay',{replayDarts:darts(16,2).map(d=>({...d,playerId:'old',source:'manual',ts:42,legNo:1}))}),
 match('bad',{visitHistory:[{playerId:'old',darts:[60,60,60]},{playerId:'old',darts:darts(20).map(d=>({...d,meta:{perfectEvidenceUnknown:true}}))}]}),
];
const training=(id:string,n:number,extra:any={})=>({id,modeId:'training_lab',participantId:'current',participantName:'Ninja',participantType:'player',startedAt:100,endedAt:200,darts:3,visitHistory:[{darts:darts(n)}],dartSet:{id:'stored-dartset'},...extra});
const sessions=[training('lab',20),training('finish',18),training('mirror',20),training('recovery',15),training('copy',20,{metrics:{matchId:'mirror'}}),training('bot',20,{participantType:'bot'}),training('future',20,{endedAt:0}),training('challenge',13,{modeId:'training_challenges',visitHistory:darts(13).map(()=>({pid:'current',hit:'S',segment:13}))})];
const source={list:async()=>rows,getCanonicalV4:async(id:string)=>rows.find(r=>r.id===id),listTraining:async()=>sessions,resolveProfileId:resolve};
const snapshot=await readPerfectHistory(source,profiles,()=>true,()=>{},async()=>{});
assert(snapshot);
const own=snapshot.visits.filter(v=>v.key===perfectProfileKey(profiles[0]));
const stats=summarizePerfectVisits(own);
assert.equal(stats.segments.S20!.count,3); // x01 + one mirror + one lab, not six
assert.equal(stats.segments.D19!.count,1);
assert.equal(stats.segments.T17!.count,2);
assert.equal(stats.segments.D16!.count,1);
assert.equal(stats.segments.S18!.count,1);
assert.equal(stats.segments.S15!.count,1);
assert.equal(stats.segments.S13!.count,1);
assert.equal(stats.segments.T20!.count,0);
assert.equal(stats.total,10);
assert.equal(own.find(v=>v.matchId==='lab')?.dartSetId,'stored-dartset');
assert.equal(snapshot.visits.filter(v=>v.key===perfectProfileKey(profiles[1])).length,1);
assert.equal(await readPerfectHistory(source,profiles,()=>false),null);
assert.equal(extractPerfectVisits(match('link',{quickProfileLinks:{temp:'current'},visitHistory:[visit('temp',20)]}),profiles)[0]?.key,'profile:current');
assert.equal(extractPerfectVisits(match('explicit',{visitHistory:[visit('temp',20)]},{players:[{id:'temp',profileId:'current'}]}),profiles)[0]?.key,'profile:current');
assert.equal(extractPerfectVisits(match('no-flat',{replayDarts:darts(20).map(d=>({...d,playerId:'old'}))}),profiles).length,0);
console.log('PASS V82 cross-source: historical aliases, explicit profile links, matches + training, no duplicate, player/leg formats, score-only excluded.');
