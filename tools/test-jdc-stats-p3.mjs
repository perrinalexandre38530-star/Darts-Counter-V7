import './register-typescript-relative-imports.mjs';
import assert from 'node:assert/strict';
const {readJdcMatch,jdcProfileMatches,jdcProfileTotals,jdcOutcome}=await import('../src/lib/scoreRace/jdcHistory.ts');
const {assignJdcTeams,jdcObjectiveForDart}=await import('../src/lib/scoreRace/jdc.ts');
const {deriveRace,emptyRace,commitRaceVisit}=await import('../src/lib/scoreRace/jdcEngine.ts');
const {canonicalVisitFromUiDarts}=await import('../src/lib/dartsTelemetry.ts');
const {encodeCompactMatch,decodeCompactMatch}=await import('../src/lib/matchCompactCodec.ts');
function make(format='teams',name='one',perfect=p=>p.teamId==='A'||p.id==='a'){
 const players=assignJdcTeams(['a','b','c','d'].slice(0,format==='duel'?2:4).map(id=>({id,name:id,profileId:id})),format);
 const rules={format,rounds:19,objective:0,alternate:true};
 let state=emptyRace();
 for(let i=0;i<19*players.length;i++){
  const r=deriveRace('jdc',rules,players,state.visits),p=players[r.playerIdx],index=r.stats[r.playerIdx].visits;
  const darts=Array.from({length:3},(_,j)=>{const t=jdcObjectiveForDart(index*3+j);return !perfect(p)?{v:0,mult:1}:t.hit==='bull'?{v:25,mult:2}:t.hit==='double'?{v:t.sector,mult:2}:{v:t.sector,mult:j+1};});
  state=commitRaceVisit('jdc',rules,players,state,darts,i+100);
 }
 const result=deriveRace('jdc',rules,players,state.visits);
 const summary={mode:'jdc',status:'finished',perPlayer:result.stats,scores:result.stats.map(s=>s.score),winnerIds:result.winners,winnerTeamIds:result.winnerTeams.map(t=>t.id),teamStandings:result.teamStandings,draw:result.draw};
 const visitHistory=state.visits.map(v=>({...canonicalVisitFromUiDarts({playerId:v.playerId,darts:v.darts,visitIndex:v.visitIndex,startedAt:v.at}),jdcScore:v.score}));
 return {id:name,kind:'jdc',status:'finished',createdAt:100,players,summary,payload:{mode:'jdc',config:rules,players,summary,visitHistory,stateSnapshot:{mode:'jdc',players,raceState:state}}};
}
const rec=make(), m=readJdcMatch(rec), a=m.items.find(x=>x.id==='a');
assert.equal(a.score,3380);assert.deepEqual(a.phaseScores,[1050,1100,1230]);assert.equal(a.hits,57);assert.equal(a.doubles,20);assert.equal(a.bull,1);assert.equal(a.shanghai,12);assert.equal(jdcOutcome(m,a),'win');assert.equal(jdcOutcome(m,m.items.find(x=>x.id==='b')),'loss');
assert.equal(m.visits.length,76);
const canonical=structuredClone(rec);delete canonical.payload.stateSnapshot;assert.equal(readJdcMatch(canonical).items[0].score,3380);assert.equal(readJdcMatch(canonical).visits.length,76);
const compact=encodeCompactMatch(rec);const restored=decodeCompactMatch(compact);assert.equal(readJdcMatch(restored).items[0].score,3380);assert.equal(readJdcMatch({id:rec.id,kind:'jdc',status:'finished',compact}).visits.length,76);
const summaryOnly={...rec,payload:undefined};assert.equal(readJdcMatch(summaryOnly).items[0].score,3380);assert.equal(readJdcMatch(summaryOnly).visits.length,0);
const missing={id:'missing',kind:'jdc',status:'finished',players:rec.players,summary:{perPlayer:[{id:'a',points:999}]}};
assert.equal(readJdcMatch(missing).items[0].score,null);
const draw=make('duel','draw',()=>true),duel=make('duel','duel');
assert.equal(jdcOutcome(readJdcMatch(draw),readJdcMatch(draw).items[0]),'draw');
const list=jdcProfileMatches([rec,rec,draw,duel,{...rec,id:'quick',quickParty:true},{...rec,id:'training',kind:'training'},{...rec,id:'started',status:'in_progress'}],'a');
assert.equal(list.length,3);
const totals=jdcProfileTotals(list);assert.equal(totals.record,3380);assert.equal(totals.mean,3380);assert.equal(totals.wins,2);assert.equal(totals.draws,1);assert.equal(totals.doubleRate,100);assert.equal(totals.hitRate,100);assert.deepEqual(totals.phaseBest,[1050,1100,1230]);
assert.equal(jdcProfileTotals(jdcProfileMatches([missing],'a')).record,null);
console.log('OK — JDC P3: exact journals, canonical darts, compact restoration, legacy summary, unknown data, teams, draws, dedup and profile records.');
