/*
 * X01 PRO P9 — actual double aims regression.
 * Run: node tools/test-x01-p9-real-double-aim.mjs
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

const {useX01EngineV3}=await import('../src/hooks/useX01EngineV3.ts');
const {getDraftAimedDoubles,summarizeAimedDoubles,buildArchivedDoubleStats,readArchivedDoubleStats,buildFloatingStats}=await import('../src/lib/x01FloatingStats.ts');
const {buildX01FinishPressure}=await import('../src/lib/x01FinishPressure.ts');
const {buildX01ProMatchReport}=await import('../src/lib/x01ProMatchReport.ts');
const {normalizeOnlineX01Replay}=await import('../src/lib/x01OnlinePro.ts');
const d=(segment,multiplier,aim)=>({segment,multiplier,x01AimedDouble:aim});
const cfg={id:'p9',startScore:164,inMode:'simple',outMode:'double',gameMode:'multi',serveMode:'alternate',setsToWin:1,legsPerSet:1,players:['A','B'].map(id=>({id,name:id}))};
const visit=(before,darts,finish=false,bust=false,extra={})=>({id:1,playerId:'A',sideId:'player:A',before,after:finish?0:before,score:0,bust,finish,darts,aimedDouble:darts.map(d=>d.x01AimedDouble),scoreOnly:false,...extra});
const rows=getDraftAimedDoubles([d(20,3,null),d(18,3,null),d(25,2,undefined)],164,'double',cfg);
assert.deepEqual(rows.map(r=>[r.before,r.aim,r.success]),[[164,null,false],[104,null,false],[50,25,true]]);
const a=summarizeAimedDoubles([visit(164,[d(20,3,null),d(18,3,null),d(25,2)],true)],'double');
assert.deepEqual([a.attempts,a.successes,a.finishing.attempts,a.preparation.attempts,a.rate],[1,1,1,0,100]);
const list=[visit(80,[d(20,2,20)]),visit(50,[d(18,1,null)]),visit(50,[d(25,1,25)]),visit(40,[d(20,1,20),d(5,1,10),d(3,1,null)]),visit(40,[d(20,3,20)],false,true),visit(20,[d(10,2,10)],true)];
const b=summarizeAimedDoubles(list,'double');
assert.deepEqual([b.attempts,b.successes,b.preparation.attempts,b.preparation.successes,b.finishing.attempts,b.finishing.successes,b.unknown],[6,2,1,1,5,1,0]);
assert.equal(b.targets.find(t=>t.target===20).attempts,3);
assert.equal(b.targets.find(t=>t.target===25).rate,0);
assert.deepEqual(getDraftAimedDoubles([d(20,3,20),d(0,0),d(0,0)],40,'double',cfg).map(x=>x.index),[0]);
const legacy=summarizeAimedDoubles([visit(40,[d(20,1),d(10,1),d(5,1)],false,false,{doubleIntent:[true,false,undefined]})],'double');
assert.equal(legacy.attempts,1);assert.equal(legacy.unknown,2);assert.equal(legacy.rate,null);
const padding=summarizeAimedDoubles([visit(40,[d(0,0,20)],false,false,{syntheticDartIndices:[0]}),visit(40,[d(20,2,20)],true,false,{scoreOnly:true})],'double');
assert.deepEqual([padding.attempts,padding.syntheticDarts,padding.scoreOnly],[0,1,1]);
const engine=useX01EngineV3({config:cfg});
const state0=engine.getCurrentEngineState();
const raw=[d(20,3,null),d(18,3,null),d(25,2,25)].map(x=>({...x,playerId:state0.activePlayer,setNo:1,legInSet:1,source:'manual',ts:1}));
assert.equal(engine.throwVisit(raw).acceptedDarts,3);
const state=engine.getCurrentEngineState();
const model=buildFloatingStats(cfg,state,raw,x=>x);
assert.equal(model.incomplete,false);
const archived=buildArchivedDoubleStats(cfg,state,raw,x=>x);
assert.ok(readArchivedDoubleStats(JSON.parse(JSON.stringify(archived))));
assert.equal(archived.players.find(x=>x.id===state0.activePlayer).aimed.rate,100);
const invalid=structuredClone(archived);invalid.players[0].aimed=null;assert.equal(readArchivedDoubleStats(invalid),undefined);
const old=structuredClone(archived);old.players.forEach(p=>delete p.aimed);assert.ok(readArchivedDoubleStats(old));
assert.equal(engine.rebuildFromDarts(raw,{target:state}).state.status,state.status);
const report=buildX01ProMatchReport(cfg,state,model);
assert.ok(report.report.details.some(x=>x.title==='DOUBLES VISÉS — TOUS'));
const pressure=buildX01FinishPressure(cfg,state,model);
assert.equal(pressure.rows.find(x=>x.id===`player:${state0.activePlayer}`).level.leg.successes,1);
const online=normalizeOnlineX01Replay(raw,raw.length,['A','B']);
assert.deepEqual(online.map(x=>x.x01AimedDouble),[null,null,25]);
assert.equal(normalizeOnlineX01Replay([{...raw[0],source:'visit_score',x01AimedDouble:20}],1,['A','B'])[0].x01AimedDouble,undefined);
const corrected=raw.map((x,i)=>i===0?{...x,x01AimedDouble:20}:x);
const rebuilt=engine.rebuildFromDarts(corrected,{target:state});
assert.deepEqual(rebuilt.state.scores,state.scores);
assert.equal(buildArchivedDoubleStats(cfg,rebuilt.state,corrected,x=>x).players.find(x=>x.id===state0.activePlayer).aimed.attempts,2);
const {encodeCompactMatch,decodeCompactMatch}=await import('../src/lib/matchCompactCodec.ts');
const compact=encodeCompactMatch({id:'p9',kind:'x01',status:'finished',createdAt:Date.now(),players:cfg.players,summary:{proDoubleStatsV1:archived},payload:{config:cfg}});
assert.deepEqual(decodeCompactMatch(JSON.parse(JSON.stringify(compact))).summary.proDoubleStatsV1,archived);
const {aggregateProSamples}=await import('../src/lib/x01ProLongitudinal.ts');
const sample={aimed:a,estimated:false,won:true,points:164,darts:3,first9Points:0,first9Legs:0,scoringPoints:0,scoringDarts:0,finishPoints:164,finishDarts:3,finishes:1,opportunities:1,bestVisit:164,bestCheckout:164,max180:0,bestLeg:3,milestones:null,doubleComplete:true,doubleAttempts:1,doubleSuccesses:1,doubleTargets:[],pressure:null,hold:null};
assert.equal(aggregateProSamples([sample,{...sample,aimed:legacy}]).aimedRate,100);
assert.equal(aggregateProSamples([sample,{...sample,aimed:legacy}]).aimedMatches,1);
const source=readFileSync(new URL('../src/pages/X01End.tsx',import.meta.url),'utf8');
assert.ok(source.includes('matchScoreboard={matchScoreboard}')&&source.includes('tvStats.legSnapshots.filter')&&source.includes('remainingAverage'));
const overlay=readFileSync(new URL('../src/components/EndOfLegOverlay.tsx',import.meta.url),'utf8');
assert.ok(overlay.includes('hasAvatar ? "" : playerName')&&overlay.includes('summaryScope === "match" ? "—"'));
console.log('PASS P9: scoring/aim separation, BULL, preparation, miss, bust stop, legacy unknown, synthetic/score-only, real engine, persistence, pressure/report and history summary source contracts.');
