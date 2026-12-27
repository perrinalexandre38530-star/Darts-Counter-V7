import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require=createRequire(import.meta.url);
const ts=require('typescript');
// Validate the real source layout, including the assets that Vite must resolve.
// This catches misplaced files before a browser tries to load the X01 route.
const root = fileURLToPath(new URL('../', import.meta.url));
for (const relative of [
  'src/components/X01FloatingStats.tsx',
  'src/components/ShoveFloatingHeader.tsx',
  'src/lib/x01FloatingStats.ts',
  'src/lib/x01v3/x01LogicV3.ts',
  'src/lib/x01v3/x01CheckoutV3.ts',
]) {
  const file = path.join(root, relative);
  const source = fs.readFileSync(file, 'utf8');
  const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  assert.equal(parsed.parseDiagnostics.length, 0, `Syntax error: ${relative}`);
  for (const node of parsed.statements) {
    if (!(ts.isImportDeclaration(node) || ts.isExportDeclaration(node))) continue;
    const specifier = node.moduleSpecifier;
    if (!specifier || !ts.isStringLiteral(specifier) || !specifier.text.startsWith('.')) continue;
    const base = path.resolve(path.dirname(file), specifier.text);
    const candidates = [base, ...['.ts', '.tsx', '.js', '.jsx', '.json'].map(ext => base + ext), ...['index.ts', 'index.tsx', 'index.js'].map(name => path.join(base, name))];
    assert.ok(candidates.some(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile()),
      `Unresolved local import: ${relative} -> ${specifier.text}`);
  }
}
console.log('X01 floating stats: source syntax and relative imports/assets — OK');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {buildFloatingStats,summarizeFloatingVisits,summarizeOpeningNine}=require('../src/lib/x01FloatingStats.ts');
const player=id=>({id,name:id});
const config={startScore:301,outMode:'double',inMode:'single',gameMode:'multi',players:['A','B'].map(player),legsPerSet:3,setsToWin:2};
const state=(scores,set=1,leg=1,status='playing')=>({scores,currentSet:set,currentLeg:leg,status});
const parse=d=>({segment:d.segment,multiplier:d.multiplier});
let tsCounter=0;
const v=(pid,hits,set=1,leg=1,source='manual')=>{const ts=++tsCounter;return hits.map(([segment,multiplier])=>({segment,multiplier,playerId:pid,setNo:set,legInSet:leg,source,ts}));};
const s=(segment,mult=1)=>[segment,mult];
let data=[...v('A',[s(20,3),s(20,3),s(20,3)]),...v('B',[s(20),s(20),s(20)]),...v('A',[s(20,3),s(19,3),s(20,3)]),...v('A',[s(20,3),s(19),s(20,2)])];
let m=buildFloatingStats(config,state({A:3,B:241}),data,parse);
assert.equal(m.incomplete,true); // mismatch is exposed, not silently accepted
// Real sequence: 301 -> 121 -> 4 -> bust -> 0. Bust tail is not a second visit.
data=[...v('A',[s(20,3),s(20,3),s(20,3)]),...v('B',[s(20),s(20),s(20)]),...v('A',[s(20,3),s(19,3),s(0,0)]),...v('B',[s(1),s(2),s(3)]),...v('A',[s(5),s(20),s(20)]),...v('B',[s(0,0),s(25),s(25,2)]),...v('A',[s(2,2)])];
m=buildFloatingStats(config,state({A:0,B:160},1,1,'leg_end'),data,parse);
assert.equal(m.incomplete,false);assert.deepEqual(m.legs[0].visits.filter(x=>x.playerId==='A').map(x=>[x.score,x.darts.length,x.bust,x.finish]),[[180,3,false,false],[117,3,false,false],[0,1,true,false],[4,1,false,true]]);
let a=summarizeFloatingVisits(m.legs[0].visits.filter(x=>x.playerId==='A'),'double');assert.equal(a.points,301);assert.equal(a.darts,8);assert.equal(a.best,180);assert.equal(a.busts,1);assert.equal(a.finishes,1);assert.equal(a.opportunities,3);assert.equal(a.hits[0],1);
// Set progression, new leg starts with 301, no phantom legs for unused slots.
data.push(...v('A',[s(20),s(20),s(20)],2,1));m=buildFloatingStats(config,state({A:241,B:301},2,1),data,parse);assert.equal(m.incomplete,false);assert.deepEqual(m.legs.map(l=>l.key),['1:1','2:1']);
// Undo by replay replacement, no persistent aggregate.
m=buildFloatingStats(config,state({A:301,B:301},2,1),data.slice(0,-3),parse);assert.equal(m.incomplete,false);assert.equal(m.legs[1].visits.length,0);
// Shared team score with actual thrower attribution.
const teams={...config,gameMode:'teams',players:['A','B','C','D'].map(player),teams:[{id:'X',name:'X',players:['A','C']},{id:'Y',name:'Y',players:['B','D']}]};
m=buildFloatingStats(teams,state({A:121,C:121,B:241,D:241}),[...v('A',[s(20),s(20),s(20)]),...v('B',[s(20),s(20),s(20)]),...v('C',[s(20,2),s(20,2),s(20,2)])],parse);assert.equal(m.incomplete,false);assert.deepEqual(m.legs[0].visits.map(x=>[x.playerId,x.before,x.after]),[['A',301,241],['B',301,241],['C',241,121]]);
// A total-score visit contains synthetic impacts; exclude them from hit distributions.
m=buildFloatingStats(config,state({A:241,B:301}),v('A',[s(20),s(20),s(20)],1,1,'visit_score'),parse);a=summarizeFloatingVisits(m.legs[0].visits,'double');assert.equal(a.estimated,true);assert.equal(a.knownDarts,0);assert.equal(a.points,60);assert.equal(a.avg,60);
// Partial external visit is not counted; current score comparison uses its pending remainder.
m=buildFloatingStats(config,state({A:281,B:301}),v('A',[s(20)],1,1,'external'),parse);assert.equal(m.incomplete,false);assert.equal(m.legs[0].visits.length,0);
// Straight out permits remaining 1 and a 1-point finish; master out permits triple finish.
const straight={...config,outMode:'single',startScore:21};m=buildFloatingStats(straight,state({A:0,B:21}),v('A',[s(20),s(1)]),parse);assert.equal(m.incomplete,false);assert.equal(m.legs[0].visits[0].score,21);
const master={...config,outMode:'master',startScore:180};m=buildFloatingStats(master,state({A:0,B:180}),v('A',[s(20,3),s(20,3),s(20,3)]),parse);assert.equal(m.incomplete,false);assert.equal(summarizeFloatingVisits(m.legs[0].visits,'master').opportunities,1);
const opening=summarizeOpeningNine([{visits:[{score:60,darts:[{segment:20,multiplier:1},{segment:20,multiplier:1},{segment:20,multiplier:1}]},{score:60,darts:[{segment:20,multiplier:1},{segment:20,multiplier:1},{segment:20,multiplier:1}]},{score:60,darts:[{segment:20,multiplier:1},{segment:20,multiplier:1},{segment:20,multiplier:1}]}]}],()=>true);assert.equal(opening.avg,60);
console.log('X01 floating stats: replay, bust, finish, score-only, teams, sets, undo, partial, straight/master — OK');
const {buildFloatingRanking,filterFloatingLog,summarizeLegPerformance}=require('../src/lib/x01FloatingStats.ts');
const live=[{id:'C',name:'C',score:0},{id:'A',name:'A',score:0},{id:'B',name:'B',score:60}];
const rankConfig={...config,players:['A','B','C'].map(player),multiFinishMode:'continue_ranking'};
let ranked=buildFloatingRanking(rankConfig,{...state({A:0,B:60,C:0}),finishOrder:['A','C'],legsWon:{A:1},setsWon:{}},live,'leg');
assert.deepEqual(ranked.map(r=>[r.id,r.rank,r.arrival]),[['A',1,1],['C',2,2],['B',3,0]]);
ranked=buildFloatingRanking(config,{...state({A:10,B:20}),legsWon:{A:1,B:2},setsWon:{A:1,B:0}},[{id:'A',name:'A',score:10},{id:'B',name:'B',score:20}],'match');assert.deepEqual(ranked.map(r=>r.id),['A','B']);
ranked=buildFloatingRanking(teams,{...state({A:100,B:100}),teamLegsWon:{X:1,Y:2},teamSetsWon:{X:0,Y:0}},[{id:'X',name:'X',score:100},{id:'Y',name:'Y',score:100}],'match');assert.equal(ranked[0].id,'Y');assert.equal(ranked[0].legs,2);
ranked=buildFloatingRanking(rankConfig,{...state({A:0,B:60,C:0},1,1,'match_end'),summary:{rankings:[{id:'C'},{id:'A'},{id:'B'}]}},live,'match');assert.deepEqual(ranked.map(r=>r.id),['C','A','B']);
const played=buildFloatingStats(config,state({A:301,B:301},2,1),data.slice(0,-3),parse).legs;
assert.equal(filterFloatingLog(played,null,'A','bust',true).length,1);
assert.deepEqual(filterFloatingLog(played,'1:1','A','power',false).map(v=>v.score),[180,117]);
assert.equal(filterFloatingLog(played,'2:1',null,'all',true).length,0);
assert.equal(filterFloatingLog(played,null,null,'finish',true)[0].score,4);
assert.equal(summarizeLegPerformance(played,'player:A').bestDarts,8);
assert.equal(summarizeFloatingVisits(played[0].visits.filter(v=>v.playerId==='A'),'double').avgFinish,4);
console.log('X01 ranking/log: arrival order, final engine order, team standings, filters, leg/finish metrics — OK');

const {getDoubleCandidates,summarizeDoubleAttempts,summarizeHoldBreak,summarizeProPerformance}=require('../src/lib/x01FloatingStats.ts');
// 40 -> MISS -> S20 -> D10; only the last successful double is proven.
const doublesConfig={...config,startScore:40};
const doublesRaw=v('A',[s(0,0),s(20),s(10,2)]);
let doublesModel=buildFloatingStats(doublesConfig,state({A:0,B:40},1,1,'leg_end'),doublesRaw,parse);
assert.equal(doublesModel.incomplete,false);
let doubles=summarizeDoubleAttempts(doublesModel.legs[0].visits,'double');
assert.deepEqual([doubles.attempts,doubles.successes,doubles.unknown,doubles.rate],[1,1,2,null]);
assert.deepEqual(getDoubleCandidates(doublesModel.legs[0].visits,'double').map(d=>[d.target,d.rawIndex,d.success]),[[20,0,false],[20,1,false],[10,2,true]]);
const annotated=doublesRaw.map((d,i)=>i===0?{...d,x01DoubleIntent:true}:i===1?{...d,x01DoubleIntent:false}:d);
doublesModel=buildFloatingStats(doublesConfig,state({A:0,B:40},1,1,'leg_end'),annotated,parse);
doubles=summarizeDoubleAttempts(doublesModel.legs[0].visits,'double');
assert.deepEqual([doubles.attempts,doubles.successes,doubles.unknown,doubles.rate],[2,1,0,50]);
assert.equal(doubles.targets.find(d=>d.target===20).rate,0);
assert.equal(doubles.targets.find(d=>d.target===10).rate,100);
assert.equal(summarizeDoubleAttempts(doublesModel.legs[0].visits.map(d=>({...d,scoreOnly:true})),'double').rate,null);
assert.equal(getDoubleCandidates(doublesModel.legs[0].visits,'single').length,0);
// Score total must not fabricate doubles. Bull50 is a distinct finishing double.
const bullRaw=v('A',[s(25,2)]);const bullModel=buildFloatingStats({...config,startScore:50},state({A:0,B:50},1,1,'leg_end'),bullRaw,parse);
assert.equal(summarizeDoubleAttempts(bullModel.legs[0].visits,'double').targets.find(d=>d.target===25).successes,1);
// Hold/break: first recorded side and first finisher, including shared team score.
const holdLegs=[{visits:[{sideId:'team:X'},{sideId:'team:Y',finish:true}]},{visits:[{sideId:'team:Y'},{sideId:'team:Y',finish:true}]},{visits:[{sideId:'team:X'}]}];
assert.deepEqual(summarizeHoldBreak(holdLegs,'team:Y',2,false),{holds:1,breaks:1,started:1,receiving:1,holdRate:100,breakRate:100});
assert.equal(summarizeHoldBreak(holdLegs,'team:Y',3,false),null);
assert.equal(summarizeHoldBreak(holdLegs,'team:Y',2,true),null);
const perf=summarizeProPerformance(played[0].visits.filter(v=>v.playerId==='A'),'double');
assert.equal(perf.scoring.points,180);assert.equal(perf.finishing.points,121);
assert.equal(perf.progression.at(-1),301*3/8);
assert.equal(perf.progression[0],180);
assert.equal(perf.deviation,31.5);
console.log('X01 PRO: confirmed attempts, unknowns, per-double rates, bull, hold/break, phase averages, consistency — OK');

// R9: qualification during draft, validated replay and archived projection.
const {getDraftDoubleCandidates,buildArchivedDoubleStats}=require('../src/lib/x01FloatingStats.ts');
const draft=[{v:0,mult:1,x01DoubleIntent:true},{v:20,mult:1,x01DoubleIntent:false},{v:10,mult:2}];
assert.deepEqual(getDraftDoubleCandidates(draft,40,'double').map(d=>[d.index,d.target,d.intent,d.success]),[[0,20,true,false],[1,20,false,false],[2,10,true,true]]);
assert.deepEqual(getDraftDoubleCandidates(draft.slice(0,1),40,'double').map(d=>d.intent),[true]);
assert.equal(getDraftDoubleCandidates([{v:20,mult:3},{v:0,mult:1}],40,'double').length,1); // bust stops further candidates
assert.equal(getDraftDoubleCandidates([{v:20,mult:2},{v:0,mult:1}],40,'double').length,1); // checkout stops further candidates
assert.equal(getDraftDoubleCandidates([{v:0,mult:1,source:'missing_dart_miss'}],40,'double').length,0);
assert.equal(getDraftDoubleCandidates([{v:20,mult:1,source:'visit_score'}],40,'double').length,0);
assert.equal(getDraftDoubleCandidates([{v:20,mult:1,visitScoreInput:20}],40,'double').length,0);
assert.equal(getDraftDoubleCandidates(draft,40,'single').length,0);
assert.deepEqual(getDraftDoubleCandidates([{v:25,mult:1},{v:0,mult:1}],50,'master').map(d=>d.target),[25]);
assert.deepEqual(getDraftDoubleCandidates([{v:20,mult:1},{v:20,mult:2}],60,'double').map(d=>[d.index,d.target]),[[1,20]]);
const savedDraft=JSON.parse(JSON.stringify(annotated));
const saved=buildArchivedDoubleStats(doublesConfig,state({A:0,B:40},1,1,'leg_end'),savedDraft,parse);
assert.equal(saved.incomplete,false);assert.equal(saved.players[0].rate,50);assert.equal(saved.players[0].targets.find(t=>t.target===20).rate,0);
assert.equal(saved.players[1].rate,null);assert.deepEqual(JSON.parse(JSON.stringify(saved)),saved);
const unqualified=buildArchivedDoubleStats(doublesConfig,state({A:0,B:40},1,1,'leg_end'),doublesRaw,parse);
assert.equal(unqualified.players[0].rate,null);assert.equal(unqualified.players[0].unknown,2);
const incomplete=buildArchivedDoubleStats(doublesConfig,state({A:1,B:40},1,1,'leg_end'),savedDraft,parse);
assert.equal(incomplete.incomplete,true);assert.equal(incomplete.players[0].rate,null);assert.ok(incomplete.players[0].targets.every(t=>t.rate===null));
const totalOnly=buildArchivedDoubleStats(doublesConfig,state({A:0,B:40},1,1,'leg_end'),savedDraft.map(d=>({...d,source:'visit_score'})),parse);
assert.equal(totalOnly.players[0].rate,null);assert.equal(totalOnly.players[0].scoreOnly,1);
const teamDoubleConfig={...teams,startScore:40};
const teamDoubleRaw=v('A',[s(0,0),s(0,0),s(0,0)]).map(d=>({...d,x01DoubleIntent:false})).concat(v('B',[s(20),s(0,0),s(0,0)]),v('C',[s(20,2)]));
const teamSaved=buildArchivedDoubleStats(teamDoubleConfig,state({A:0,C:0,B:20,D:20},1,1,'leg_end'),teamDoubleRaw,parse);
assert.equal(teamSaved.incomplete,false);assert.equal(teamSaved.players.find(p=>p.id==='C').rate,100);assert.equal(teamSaved.players.find(p=>p.id==='A').attempts,0);
assert.equal(buildArchivedDoubleStats(doublesConfig,state({A:40,B:40}),[],parse),undefined);
for(const f of ['src/pages/X01PlayV3.tsx','src/pages/X01End.tsx','src/types/x01v3.ts']) {
  const file=path.join(root,f);const sf=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);
  assert.equal(sf.parseDiagnostics.length,0,`Syntax error: ${f}`);
}
const play=fs.readFileSync(path.join(root,'src/pages/X01PlayV3.tsx'),'utf8');
assert.ok(play.includes('playersRowLeading={gameTools}'));
assert.ok(play.includes('x01DoubleIntent: verifiedDoubleIntents.find'));
assert.ok(play.includes('proDoubleStatsV1 = buildArchivedDoubleStats'));
assert.ok(play.includes('x01DoubleIntent: typeof raw?.x01DoubleIntent'));
const end=fs.readFileSync(path.join(root,'src/pages/X01End.tsx'),'utf8');
assert.ok(end.includes('proDoubleStatsV1'));assert.ok(end.includes('MSS_X01_Doubles_PRO.json'));
console.log('X01 R9: draft, bust, automatic checkout, undo slice, score-only exclusion, archived JSON, incomplete and team attribution — OK');

// R10: report from the same replay, exact records, archived data, and conservative gaps.
const {buildArchivedX01ProMatchReport,readX01ProMatchReport,exactWinningLegRecords}=require('../src/lib/x01ProMatchReport.ts');
const cfg501={...config,startScore:501};
const nineRaw=[...v('A',[s(20,3),s(20,3),s(20,3)]),...v('B',[s(20),s(20),s(20)]),...v('A',[s(20,3),s(20,3),s(20,3)]),...v('B',[s(20),s(20),s(20)]),...v('A',[s(20,3),s(19,3),s(12,2)])];
const final501={...state({A:0,B:381},1,1,'match_end'),setsWon:{A:1,B:0}};
const report=buildArchivedX01ProMatchReport(cfg501,final501,nineRaw,parse,'2026-01-01T00:00:00.000Z');
assert.ok(report);assert.equal(report.incomplete,false);assert.equal(report.estimated,false);
const section=(r,name)=>r.report.details.find(d=>d.title===name);
const records=section(report,'RECORDS DU MATCH · MANCHES GAGNÉES');
assert.deepEqual(records.rows[0],['A','9','1','0','0','0','0','1/1','0/0']);
assert.deepEqual(section(report,'COMPARATIF PAR MANCHE').rows[0],['1/1','A','501','9','167,00','167,00','1','141']);
assert.equal(section(report,'HISTORIQUE DES CHECKOUTS').rows[0][3],'T20 · T19 · D12');
assert.equal(report.report.players[0].metrics.find(m=>m.label==='LEGS REMPORTÉS').value,'1');
assert.deepEqual(readX01ProMatchReport(JSON.parse(JSON.stringify(report))),report);
assert.equal(readX01ProMatchReport({version:1,report:{players:[null],details:[]}}),undefined);
const estimatedReport=buildArchivedX01ProMatchReport(cfg501,final501,nineRaw.map(d=>({...d,source:'visit_score'})),parse);
assert.equal(estimatedReport.estimated,true);
assert.deepEqual(section(estimatedReport,'RECORDS DU MATCH · MANCHES GAGNÉES').rows[0].slice(1,7),['—','0','0','0','0','1']);
assert.equal(section(estimatedReport,'DOUBLES DE FINITION CONFIRMÉS').rows[0].at(-1),'—');
const paddedReport=buildArchivedX01ProMatchReport(cfg501,final501,nineRaw.map((d,i)=>i===0?{...d,autoFilled:true}:d),parse);
assert.equal(paddedReport.estimated,true);assert.equal(section(paddedReport,'RECORDS DU MATCH · MANCHES GAGNÉES').rows[0][6],'1');
const badReport=buildArchivedX01ProMatchReport(cfg501,{...final501,scores:{A:1,B:381}},nineRaw,parse);
assert.equal(badReport.incomplete,true);assert.equal(section(badReport,'RECORDS DU MATCH · MANCHES GAGNÉES').rows[0][1],'—');
const missingLegReport=buildArchivedX01ProMatchReport(cfg501,{...final501,currentSet:2,currentLeg:1},nineRaw.map(d=>({...d,setNo:2})),parse);
assert.equal(missingLegReport.incomplete,true);
assert.equal(buildArchivedX01ProMatchReport({...cfg501,inMode:'double'},final501,nineRaw,parse),undefined);
assert.equal(buildArchivedX01ProMatchReport(cfg501,final501,[],parse),undefined);
const nextRaw=nineRaw.concat(v('B',[s(20,3),s(20,3),s(20,3)],2,1),v('A',[s(20),s(20),s(20)],2,1));
const nextReport=buildArchivedX01ProMatchReport(cfg501,{...state({A:441,B:321},2,1),setsWon:{A:1,B:0}},nextRaw,parse);
assert.equal(nextReport.incomplete,false);assert.equal(section(nextReport,'COMPARATIF PAR SET').rows.length,4);
const teamReport=buildArchivedX01ProMatchReport(teamDoubleConfig,{...state({A:0,C:0,B:20,D:20},1,1,'match_end'),teamSetsWon:{X:1,Y:0}},teamDoubleRaw,parse);
assert.equal(teamReport.incomplete,false);assert.equal(teamReport.report.players.length,2);assert.equal(section(teamReport,'BILAN PRO · MATCH').rows.length,6);
// New files and integration paths: parse and resolve local imports against actual project.
for(const f of ['src/lib/x01ProMatchReport.ts','src/components/X01ProReportPanel.tsx','src/components/X01FloatingStats.tsx','src/pages/X01PlayV3.tsx','src/pages/X01End.tsx']) {
 const file=path.join(root,f), sf=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);
 assert.equal(sf.parseDiagnostics.length,0,`Syntax error: ${f}`);
}
assert.ok(fs.existsSync(path.join(root,'src/lib/challengeResultsExport.ts')));
assert.ok(fs.readFileSync(path.join(root,'src/pages/X01PlayV3.tsx'),'utf8').includes('proMatchReportV1 = buildArchivedX01ProMatchReport'));
assert.ok(fs.readFileSync(path.join(root,'src/pages/X01End.tsx'),'utf8').includes('proMatchReportV1'));
console.log('X01 R10: 9-dart records, score-only and padded exclusions, incomplete replay, set comparison, team/individual, JSON and integration — OK');

// Clock expiry freezes a real partial visit, without padding or checkout.
for (const reason of ['timer','timer_bull','timer_draw']) {
  const raw=v('A',[s(20),s(0,0)],1,1,'external');
  const timed={...state({A:281,B:301},1,1,'match_end'),timerEvent:{beforeStatus:'playing',currentSet:1,currentLeg:1,dartCount:2},timerResult:{reason,winnerSideId:reason==='timer_draw'?null:'A'}};
  const result=buildFloatingStats(config,timed,raw,parse);
  assert.equal(result.incomplete,false);
  const stats=summarizeFloatingVisits(result.legs[0].visits,'double');
  assert.equal(stats.darts,2);assert.equal(stats.points,20);assert.equal(stats.finishes,0);assert.equal(stats.hits[0],1);
  assert.equal(result.legs[0].timedWinnerSideId,reason==='timer_draw'?undefined:'player:A');
}
console.log('X01 timer: recorded partial visit, MISS, no phantom checkout — OK');
