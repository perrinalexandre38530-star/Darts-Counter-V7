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
