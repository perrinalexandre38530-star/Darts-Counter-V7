/*
 * X01 decisive darts / pressure tests against real reducer.
 * Run: node tools/test-x01-finish-pressure.mjs
 * Node 22.15+ (registerHooks); UI modules are stubbed, no scoring rules mocked.
 */
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, dirname } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const stub = code => "data:text/javascript," + encodeURIComponent(code);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "react") return { url: stub(`
      export const useState = initial => [typeof initial === "function" ? initial() : initial, () => {}];
      export const useRef = initial => ({ current: initial });
      export const useMemo = f => f();
      export const useCallback = f => f;
      export const useEffect = () => {};
    `), shortCircuit: true };
    if (specifier.endsWith("/contexts/DevModeContext")) return { url: stub("export const useDevMode = () => ({enabled:false})"), shortCircuit: true };
    if (specifier.endsWith("/lib/history")) return { url: stub("export const History = { upsert: async () => {} }"), shortCircuit: true };
    if (specifier.endsWith("/lib/x01v3/x01DevSim")) return { url: stub("export const setX01DevSimEnabled = () => {}"), shortCircuit: true };
    if (specifier.startsWith(".") && context.parentURL?.startsWith("file:")) {
      const file = new URL(specifier, context.parentURL);
      if (!existsSync(file) && existsSync(new URL(file.href + ".ts"))) return next(file.href + ".ts", context);
    }
    return next(specifier, context);
  }
});
const { useX01EngineV3, rebuildMatchFromHistory, assertUndoCandidate } = await import(new URL("../src/hooks/useX01EngineV3.ts", import.meta.url));
const {buildFloatingStats}=await import(new URL('../src/lib/x01FloatingStats.ts',import.meta.url));
const {buildX01FinishPressure,getDraftFinishCandidates,oneDartFinishTargets,readX01FinishPressure}=await import(new URL('../src/lib/x01FinishPressure.ts',import.meta.url));
const {buildX01ProMatchReport,readX01ProMatchReport}=await import(new URL('../src/lib/x01ProMatchReport.ts',import.meta.url));
const {normalizeOnlineX01Replay}=await import(new URL('../src/lib/x01OnlinePro.ts',import.meta.url));
const cfg={id:'decisive',startScore:40,inMode:'simple',outMode:'double',gameMode:'multi',serveMode:'alternate',setsToWin:3,legsPerSet:3,setFormat:{type:'best_of',target:3,unit:'sets'},legFormat:{type:'best_of',target:3,unit:'legs'},players:['A','B'].map(id=>({id,name:id}))};
const dart=(segment,multiplier=1,extra={})=>({segment,multiplier,...extra});
function simulate(config,winners){
  const engine=useX01EngineV3({config});const raw=[];let ts=0;
  const play=(ds,source='manual')=>{const s=engine.getCurrentEngineState();const entries=ds.map(d=>({...d,playerId:s.activePlayer,setNo:s.currentSet,legInSet:s.currentLeg,source,ts:++ts}));entries.forEach(d=>d.ts=ts);const result=engine.throwVisit(entries);raw.push(...entries.slice(0,result.acceptedDarts));return result;};
  const snap=()=>{const state=engine.getCurrentEngineState();return {state,model:buildFloatingStats(config,state,raw,d=>d),raw};};
  for(const [i,win] of winners.entries()){
    const actor=()=>engine.getCurrentEngineState().activePlayer;
    if(config.gameMode==='teams'){const side=()=>config.teams.find(t=>t.players.includes(actor())).id; if(side()!==win)play([dart(0,1,{x01DoubleIntent:true}),dart(0,1,{x01DoubleIntent:false}),dart(0,1,{x01DoubleIntent:false})]);}
    else if(actor()!==win)play([dart(0,1,{x01DoubleIntent:true}),dart(0,1,{x01DoubleIntent:false}),dart(0,1,{x01DoubleIntent:false})]);
    const result=play([dart(20,2),dart(0)]);assert.equal(result.acceptedDarts,1);
    if(i<winners.length-1){assert.notEqual(engine.getCurrentEngineState().status,'match_end');engine.startNextLeg();}
  }
  return snap();
}
const x=simulate(cfg,['A','A','B','B','A','B','A']);
assert.equal(x.state.status,'match_end'); const p=buildX01FinishPressure(cfg,x.state,x.model);assert.equal(p.complete,true);const a=p.rows.find(r=>r.id==='player:A'),b=p.rows.find(r=>r.id==='player:B');
assert.equal(a.level.leg.successes,4);assert.equal(b.level.leg.successes,3);assert.equal(a.level.set.successes,2);assert.equal(b.level.set.successes,1);assert.equal(a.level.match.successes,1);assert.equal(b.level.match.successes,0);assert.ok(a.level.leg.attempts>=a.level.set.attempts&&a.level.set.attempts>=a.level.match.attempts);
assert.equal(a.level.leg.unknown,0);assert.equal(a.finishLengths[0],4);assert.equal(a.pressure.successes,4);assert.equal(readX01FinishPressure(JSON.parse(JSON.stringify(p))).complete,true);
const onlyLeg=buildX01FinishPressure(cfg,x.state,x.model,{set:3,leg:3});assert.equal(onlyLeg.rows[0].level.match.successes,1);
const firstSet=buildX01FinishPressure(cfg,x.state,x.model,{set:1});assert.equal(firstSet.rows[0].level.match.successes,0);assert.equal(firstSet.rows[0].level.set.successes,1);
console.log('OK: BO3 leg/set/match chances, nested counts, scope, physical darts, pressure');
const tieCfg={...cfg,setTieBreak:{scope:'deciding',extraPairs:1}};
const y=simulate(tieCfg,['A','A','B','B','A','B','A','B','A']);const ty=buildX01FinishPressure(tieCfg,y.state,y.model);assert.equal(ty.complete,true);assert.equal(ty.rows[0].level.set.successes,2);assert.equal(ty.rows[0].level.match.successes,1);
const at21=buildX01FinishPressure(tieCfg,y.state,y.model,{set:3,leg:3});assert.equal(at21.rows[0].level.match.successes,0);assert.equal(at21.rows[0].level.set.successes,0);
const death=buildX01FinishPressure(tieCfg,y.state,y.model,{set:3,leg:5});assert.equal(death.rows[0].level.match.successes,1);
console.log('OK: deciding set extension and sudden death use engine rules');
const teamCfg={...cfg,gameMode:'teams',players:['A','C','B','D'].map(id=>({id,name:id})),teams:[{id:'T1',name:'One',players:['A','C']},{id:'T2',name:'Two',players:['B','D']}]};
const t=simulate(teamCfg,['T1','T1','T1','T1']);const tp=buildX01FinishPressure(teamCfg,t.state,t.model);assert.equal(tp.complete,true);assert.equal(tp.rows.find(r=>r.id==='team:T1').level.match.successes,1);assert.equal(tp.rows.filter(r=>['player:A','player:C'].includes(r.id)).reduce((n,r)=>n+r.level.match.successes,0),1);
console.log('OK: shared team score, attempts credited to actual shooter and aggregate team');
const unknownRaw=x.raw.map(d=>({...d,x01DoubleIntent:undefined}));const unknown=buildX01FinishPressure(cfg,x.state,buildFloatingStats(cfg,x.state,unknownRaw,d=>d));assert.ok(unknown.rows.some(r=>r.level.leg.unknown>0&&r.level.leg.rate===null));
const aggRaw=x.raw.map(d=>({...d,source:'visit_score',scoreInputMode:'visit_score'}));const agg=buildX01FinishPressure(cfg,x.state,buildFloatingStats(cfg,x.state,aggRaw,d=>d));assert.ok(agg.rows.every(r=>r.level.leg.rate===null));assert.equal(agg.rows[0].level.leg.successes,4);assert.equal(agg.rows[0].finishLengths[0],0);
assert.equal(buildX01FinishPressure(cfg,x.state,{...x.model,incomplete:true}).rows[0].level.leg.rate,null);
assert.equal(oneDartFinishTargets(60,'double').length,0);assert.equal(oneDartFinishTargets(60,'master')[0].multiplier,3);assert.equal(oneDartFinishTargets(50,'single')[0].segment,25);
assert.equal(getDraftFinishCandidates([dart(20,1,{x01FinishIntent:true})],60,'master',cfg)[0].intent,true);assert.equal(getDraftFinishCandidates([dart(0,1)],18,'single',cfg)[0].intent,undefined);
assert.equal(normalizeOnlineX01Replay([{...dart(0,1,{x01FinishIntent:true}),playerId:'A'}],1,['A'])[0].x01FinishIntent,true);
assert.equal(normalizeOnlineX01Replay([{...dart(0,1,{x01FinishIntent:true}),playerId:'A',autoFilled:true}],1,['A'])[0].x01FinishIntent,undefined);
const report=buildX01ProMatchReport(cfg,x.state,x.model);assert.ok(readX01ProMatchReport(report));assert.ok(report.report.details.some(d=>d.title==='FLÉCHETTES DÉCISIVES'));
console.log('OK: unknown, aggregate, incomplete, Master & Straight targets, online provenance, report validation');

const ftCfg={...cfg,setsToWin:2,legsPerSet:2,setFormat:{type:'first_to',target:2,unit:'sets'},legFormat:{type:'first_to',target:2,unit:'legs'}};
const ft=simulate(ftCfg,['A','A','A','A']);const ftp=buildX01FinishPressure(ftCfg,ft.state,ft.model);assert.equal(ftp.complete,true);assert.equal(ftp.rows[0].level.set.successes,2);assert.equal(ftp.rows[0].level.match.successes,1);
const eng=useX01EngineV3({config:cfg});const s0=eng.getCurrentEngineState();const raw0=[{...dart(20,3,{x01DoubleIntent:true}),playerId:s0.activePlayer,setNo:1,legInSet:1,source:'bot',ts:1}];assert.equal(eng.throwVisit(raw0).acceptedDarts,1);const after=eng.getCurrentEngineState();let proj=buildX01FinishPressure(cfg,after,buildFloatingStats(cfg,after,raw0,d=>d));assert.equal(proj.rows[0].level.leg.attempts,1);assert.equal(proj.rows[0].checkoutBusts,1);
const resumed=rebuildMatchFromHistory(cfg,raw0.map(d=>({...d,v:d.segment,m:d.multiplier,p:d.playerId})),{target:after});assert.deepEqual(resumed.newState.scores,after.scores);assert.equal(buildX01FinishPressure(cfg,resumed.newState,buildFloatingStats(cfg,resumed.newState,raw0,d=>d)).rows[0].level.leg.attempts,1);
const undo=eng.rebuildFromDarts([],{undo:true,activePlayerId:s0.activePlayer});assert.equal(buildX01FinishPressure(cfg,undo.state,buildFloatingStats(cfg,undo.state,[],d=>d)).rows[0].level.leg.attempts,0);
console.log('OK: First-to, bot bust, undo and replay-resume exact analytics');

// P3: decisive series, double-only denominators, compact history round trip.
assert.equal(a.streaks.legs.best,2);
assert.equal(b.streaks.legs.best,2);
assert.equal(a.doubleFinishes.leg.successes,a.level.leg.successes);
assert.equal(a.doubleFinishes.set.successes,2);
assert.equal(a.doubleFinishes.match.successes,1);
const seriesCfg={...cfg,setsToWin:1,legsPerSet:5,legFormat:{type:'first_to',target:3,unit:'legs'},setFormat:{type:'first_to',target:1,unit:'sets'}};
const series=simulate(seriesCfg,['A','A','A']);
const ps=buildX01FinishPressure(seriesCfg,series.state,series.model);
assert.equal(ps.rows.find(r=>r.id==='player:A').streaks.legs.best,3);
assert.equal(ps.rows.find(r=>r.id==='player:A').streaks.doubles.leg.best,3);
const {encodeCompactMatch,decodeCompactMatch}=await import(new URL('../src/lib/matchCompactCodec.ts',import.meta.url));
const {readX01RecordFinishPressure}=await import(new URL('../src/lib/x01FinishPressure.ts',import.meta.url));
const archived={id:'decisive',kind:'x01',status:'finished',createdAt:Date.now(),players:cfg.players,summary:{proFinishPressureV1:p},payload:{config:cfg}};
const compact=encodeCompactMatch(archived);
assert.ok(compact?.d?.xp);
const decoded=decodeCompactMatch(JSON.parse(JSON.stringify(compact)));
assert.deepEqual(decoded.summary.proFinishPressureV1,p);
assert.deepEqual(readX01RecordFinishPressure({compact}),p);
assert.deepEqual(readX01RecordFinishPressure({summary:{proFinishPressureV1:{version:1,complete:false,rows:[]}},compact}),p);
const old=JSON.parse(JSON.stringify(p));for(const row of old.rows){delete row.streaks;delete row.doubleFinishes;}
assert.ok(readX01FinishPressure(old));
assert.deepEqual(readX01RecordFinishPressure({summary:{proFinishPressureV1:old},compact}),p);
console.log('OK: streaks, double finishing counts, compact history round trip and legacy snapshot fallback');
const missCfg={...seriesCfg,legsPerSet:3,legFormat:{type:'first_to',target:3,unit:'legs'}};
const missEngine=useX01EngineV3({config:missCfg});const missRaw=[];let stamp=0;
function playMiss(ds){const st=missEngine.getCurrentEngineState();const entries=ds.map(d=>({...d,playerId:st.activePlayer,setNo:st.currentSet,legInSet:st.currentLeg,source:'manual',ts:++stamp}));entries.forEach(d=>d.ts=stamp);const res=missEngine.throwVisit(entries);missRaw.push(...entries.slice(0,res.acceptedDarts));}
for(let i=0;i<3;i++){if(missEngine.getCurrentEngineState().activePlayer!=='A')playMiss([dart(0,1,{x01DoubleIntent:false}),dart(0,1,{x01DoubleIntent:false}),dart(0,1,{x01DoubleIntent:false})]);playMiss(i===1?[dart(0,1,{x01DoubleIntent:true}),dart(20,2)]:[dart(20,2)]);if(i<2)missEngine.startNextLeg();}
const missState=missEngine.getCurrentEngineState();const missed=buildX01FinishPressure(missCfg,missState,buildFloatingStats(missCfg,missState,missRaw,d=>d)).rows.find(r=>r.id==='player:A');
assert.equal(missed.streaks.legs.best,3);assert.equal(missed.streaks.doubles.leg.best,2);assert.equal(missed.doubleFinishes.leg.attempts,4);assert.equal(missed.doubleFinishes.leg.successes,3);assert.equal(missed.doubleFinishes.leg.rate,75);
console.log('OK: missed double interrupts consecutive finishing darts, 3/4 = 75%');
const archiveCfg={...seriesCfg,startScore:301,setsToWin:1,legsPerSet:1,legFormat:{type:'first_to',target:1,unit:'legs'}};
const arcEngine=useX01EngineV3({config:archiveCfg});const arcRaw=[];let arcTs=0;
function arcPlay(ds){const st=arcEngine.getCurrentEngineState();const entries=ds.map(d=>({...d,playerId:st.activePlayer,setNo:st.currentSet,legInSet:st.currentLeg,source:'manual',ts:++arcTs}));entries.forEach(d=>d.ts=arcTs);const res=arcEngine.throwVisit(entries);arcRaw.push(...entries.slice(0,res.acceptedDarts));}
const arcWinner=arcEngine.getCurrentEngineState().activePlayer;
arcPlay([dart(20,3),dart(20,3),dart(20,3)]);
arcPlay([dart(0),dart(0),dart(0)]);
arcPlay([dart(17,3),dart(10,3),dart(20,2)]);
const arcState=arcEngine.getCurrentEngineState();assert.equal(arcState.status,'match_end');
const {recoverX01ProReports}=await import(new URL('../src/lib/x01ProArchiveRecovery.ts',import.meta.url));
const arcRecord={id:arcState.matchId,kind:'x01',status:'finished',createdAt:Date.now(),payload:{config:archiveCfg,state:arcState,darts:arcRaw.slice(-3),x01Diagnostics:{dartCount:arcRaw.length,cursor:arcState}},resume:{darts:arcRaw}};
const recovered=recoverX01ProReports(arcRecord);
assert.equal(recovered.reason,'ok');assert.equal(recovered.pressure.complete,true);assert.equal(recovered.pressure.rows.find(r=>r.id===`player:${arcWinner}`).doubleFinishes.match.successes,1);
console.log('OK: historical truncated compact darts replaced only by diagnostic-count-matching replay');
const endSource=readFileSync(resolve(root,"src/pages/X01End.tsx"),"utf8");
const navSource=readFileSync(resolve(root,"src/pages/X01EndDashboard.tsx"),"utf8");
const appSource=readFileSync(resolve(root,"src/App.tsx"),"utf8");
const histSource=readFileSync(resolve(root,"src/pages/HistoryPage.tsx"),"utf8");
assert.ok(!endSource.includes('summarySections.push("decisive")'));
assert.ok(!endSource.includes('<X01DecisiveStats'));
assert.ok(!endSource.includes('decisiveContent='));
assert.ok(endSource.includes('...checkoutProRows'));
assert.ok(endSource.includes('...doubleProRows'));
assert.ok(endSource.includes('finishRows(scopedPressure,"checkout")'));
assert.ok(endSource.includes('finishRows(scopedPressure,"doubles")'));
assert.ok(endSource.includes('lightweight?.status === "finished" && detail?.status !== "finished"'));
assert.ok(!navSource.includes('item.key === "decisive"'));
assert.ok(appSource.includes('go("x01_end", { matchId, rec, showEnd: true'));
assert.ok(!histSource.includes('goStats(e,"decisive")'));
console.log('OK: native Checkout/Doubles tables only, no duplicate decisive section or overlay (source contract)');

const {readX01RecordedImpacts,readX01HistoryTvStats,parseRecordedX01Impact}=await import(new URL('../src/lib/x01HistoryTvStats.ts',import.meta.url));
const visit=(playerId,before,after,darts,extra={})=>({playerId,scoreBefore:before,scoreAfter:after,darts,setNo:1,legInSet:1,matchLegNo:1,...extra});
const rows=[
  visit('A',301,201,[dart(25,1),dart(25,2,{label:'BULL'}),{label:'1/2 BULL'}]),
  visit('B',301,121,[dart(20,3),dart(20,3),dart(20,3)]),
  visit('A',201,167,[dart(17,2),{label:'MISS'},dart(0,0,{autoFilled:true})]),
  visit('B',121,0,[{label:'T17'},{label:'T10'},{label:'D20'}],{finish:true}),
];
const impactRec={kind:'x01',status:'finished',summary:{game:{startScore:301,setsToWin:1,legsPerSet:1},visitHistory:rows}};
const hits=readX01RecordedImpacts(impactRec);
assert.equal(hits.A.observedImpacts,5);assert.equal(hits.A.impactsComplete,false);
assert.equal(hits.A.byNumber.bull,2);assert.equal(hits.A.byNumber.dbull,1);
assert.equal(hits.A.byNumber[17].double,1);assert.equal(hits.A.misses,1);
assert.equal(hits.B.impactsComplete,true);assert.equal(hits.B.observedImpacts,6);
assert.equal(hits.B.byNumber[20].triple,3);assert.equal(hits.B.byNumber[20].double,1);
const tvHits=readX01HistoryTvStats(impactRec,['A','B']);
assert.equal(tvHits.complete,true);
assert.deepEqual(tvHits.players.A.core.byNumber,hits.A.byNumber);
assert.equal(tvHits.players.B.core.byNumber[20].triple,3);
const otherLeg=[visit('A',301,241,[dart(20,3)],{setNo:1,legInSet:2,matchLegNo:2}),visit('B',301,201,[dart(20,3),dart(20,2)],{source:'visit_score',legInSet:2,matchLegNo:2})];
const mixed={...impactRec,statsDetailAvailable:false,summary:{...impactRec.summary,visitHistory:[...rows,...otherLeg]}};
assert.deepEqual(readX01RecordedImpacts(mixed,rows),hits);
assert.equal(readX01RecordedImpacts(mixed).A.byNumber[20].triple,1);
assert.equal(readX01RecordedImpacts(mixed).B.impactsComplete,false);
assert.equal(readX01RecordedImpacts({...impactRec,statsDetailAvailable:false}).A.byNumber,undefined);
assert.equal(parseRecordedX01Impact({score:50}),undefined);
assert.deepEqual(parseRecordedX01Impact({segment:25,multiplier:2,label:'BULL'}),{seg:25,mult:2});
console.log('OK: cumulative and scoped impacts, singles/doubles/triples/bulls, real vs synthetic MISS, mixed score input, no invented segments');
