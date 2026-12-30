/*
 * X01 Teams P1 regression against real reducer/replay and canonical history.
 * Run: node tools/test-x01-teams-p1.mjs [optional match export JSON]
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
const {previewX01Darts}=await import(new URL('../src/lib/x01v3/x01LogicV3.ts',import.meta.url));
const {getDraftDoubleCandidates,summarizeDoubleAttempts,summarizeFloatingVisits}=await import(new URL('../src/lib/x01FloatingStats.ts',import.meta.url));
const {recoverSharedTeamVisits,projectX01SharedVisits}=await import(new URL('../src/lib/x01TeamReplay.ts',import.meta.url));
const {normalizeX01HistoryRecord}=await import(new URL('../src/lib/normalizeX01HistoryRecord.ts',import.meta.url));
const dart=(segment,multiplier=1,extra={})=>({segment,multiplier,...extra});
const cfg={id:'teams-p1',startScore:40,inMode:'simple',outMode:'double',gameMode:'teams',serveMode:'alternate',setsToWin:1,legsPerSet:1,setFormat:{type:'best_of',target:1,unit:'sets'},legFormat:{type:'best_of',target:1,unit:'legs'},players:['A','C','B','D'].map(id=>({id,name:id})),teams:[{id:'T1',name:'One',players:['A','C']},{id:'T2',name:'Two',players:['B','D']}]};
for(const before of [16,20,40]) {
  const bust=previewX01Darts(cfg,before,'double',[dart(before<=20?before:20,before<=20?1:3),dart(0),dart(0)]);
  assert.deepEqual([bust.bust,bust.count,bust.remaining,bust.visitScore],[true,1,before,0]);
  const finish=previewX01Darts(cfg,before,'double',[dart(before/2,2),dart(0)]);
  assert.deepEqual([finish.isFinish,finish.count,finish.remaining],[true,1,0]);
}
assert.equal(previewX01Darts(cfg,16,'double',[dart(15)]).bust,true);
assert.equal(previewX01Darts(cfg,1,'simple',[dart(1)]).isFinish,true);
assert.equal(previewX01Darts(cfg,18,'master',[dart(6,3)]).isFinish,true);
console.log('OK terminal preview: immediate overshoot/invalid zero/one, double, master, straight');
const candidates=getDraftDoubleCandidates([dart(8,1,{x01DoubleIntent:true}),dart(4,1,{x01DoubleIntent:false}),dart(2,2)],16,'double',cfg);
assert.deepEqual(candidates.map(x=>[x.target,x.intent,x.success]),[[8,true,false],[4,false,false],[2,true,true]]);
assert.equal(getDraftDoubleCandidates([dart(8,1)],16,'double',cfg)[0].intent,undefined);
console.log('OK target per dart, intentional / not intentional / unknown / success');
const engine=useX01EngineV3({config:cfg}); const raw=[]; let time=0;
function play(ds,source='manual') {const s=engine.getCurrentEngineState();const input=ds.map(d=>({...d,playerId:s.activePlayer,setNo:s.currentSet,legInSet:s.currentLeg,source,ts:++time}));const stamp=++time;input.forEach(d=>d.ts=stamp);const res=engine.throwVisit(input);raw.push(...input.slice(0,res.acceptedDarts));return res;}
let actor=engine.getCurrentEngineState().activePlayer;
assert.equal(play([dart(20,3,{x01DoubleIntent:true}),dart(0),dart(0)]).acceptedDarts,1);
assert.equal(engine.getCurrentEngineState().scores[actor],40);
play([dart(4),dart(4),dart(4)]);const live=engine.getCurrentEngineState(); const opponent=cfg.teams.find(t=>!t.players.includes(actor)); assert.ok(opponent.players.every(id=>live.scores[id]===28));
const rebuilt=engine.rebuildFromDarts(raw,{target:live});assert.deepEqual(rebuilt.state.scores,live.scores);
assert.equal(play([dart(20,2,{x01DoubleIntent:true}),dart(0)],'bot').acceptedDarts,1);
const final=engine.getCurrentEngineState();assert.equal(final.status,'match_end');
const projection=projectX01SharedVisits(cfg,final,raw,d=>d);assert.equal(projection.model.incomplete,false);assert.deepEqual(projection.visits.map(v=>[v.score,v.bust,v.finish,v.darts.length]),[[0,true,false,1],[12,false,false,3],[40,false,true,1]]);
const totals=summarizeDoubleAttempts(projection.model.legs[0].visits,'double');assert.equal(totals.successes,1);assert.equal(totals.attempts,2);assert.ok(totals.unknown>0);
const fixture={id:final.matchId,kind:'x01',status:'finished',players:cfg.players,payload:{matchId:final.matchId,config:cfg,state:final,darts:raw,x01Diagnostics:{dartCount:raw.length,cursor:final}}};const before=JSON.stringify(fixture);const recovered=recoverSharedTeamVisits(fixture);assert.ok(recovered);assert.equal(JSON.stringify(fixture),before);
const n=normalizeX01HistoryRecord(fixture);assert.equal(n.participants.reduce((a,p)=>a+p.darts,0),5);assert.equal(n.participants.filter(p=>p.win).length,2);assert.equal(n.participants.reduce((a,p)=>a+p.checkoutHits,0),1);
const corrupt=structuredClone(fixture);corrupt.payload.x01Diagnostics.cursor.scores[actor]=99; assert.equal(recoverSharedTeamVisits(corrupt),null);
console.log('OK real engine: shared score, manual bust, bot finish, replay cursor, history and canonical winners, reject inconsistent archive');
if(process.argv[2]) {
 const r=JSON.parse(readFileSync(process.argv[2],'utf8')).match;const p=recoverSharedTeamVisits(r);assert.ok(p);assert.deepEqual([p.visits.length,p.visits.reduce((n,v)=>n+v.darts.length,0),p.visits.filter(v=>v.bust).length,p.visits.filter(v=>v.finish).map(v=>v.score)],[65,188,5,[16,4]]);
 assert.equal(normalizeX01HistoryRecord(r).participants.filter(v=>v.win).length,2); console.log('OK supplied archive: 65 visits, 188 darts, 5 busts, 2 finishes; canonical winners');
}
