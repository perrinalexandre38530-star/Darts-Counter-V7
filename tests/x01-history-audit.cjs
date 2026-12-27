// Regression tests for the actual history page adapters, not duplicate algorithms.
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const ts=require('typescript');
const root=path.resolve(__dirname,'..');
const compile=(s,f)=>{const r=ts.transpileModule(s,{fileName:f,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});assert.equal(r.diagnostics.length,0,f);return r.outputText;};
const mod={exports:{}};new Function('module','exports',compile(fs.readFileSync(path.join(root,'src/lib/x01HistoryTvStats.ts'),'utf8'),'stats.ts'))(mod,mod.exports);
const {readX01HistoryTvStats:read,readX01RecordedVisits}=mod.exports;
const file=path.join(root,'src/pages/X01End.tsx');const page=fs.readFileSync(file,'utf8');const ast=ts.createSourceFile(file,page,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const names=['buildLegBreakdown','buildVisitHistory','emptyMetrics','applyVerifiedX01Core','getX01StartScore','getX01OutMode','getLegsPerSetFromRecord','getSetsToWinFromRecord','archivedMatchLegTotal','archivedMatchSets','x01EndRawTeams','x01EndTeamPlayerIds','pickFromAny','pick','n','parseHistoryDart','isVisitScoreInputRecord'];
const code=names.map(name=>{const f=ast.statements.find(s=>ts.isFunctionDeclaration(s)&&s.name?.text===name);assert.ok(f,name);return f.getText(ast);}).join('\n');
const available=new Set([0]);const doubles=new Set();for(let i=1;i<=20;i++){for(let m=1;m<=3;m++)available.add(i*m);doubles.add(2*i);}available.add(25);available.add(50);doubles.add(50);
const finishes=new Set();for(const a of available)for(const b of available)for(const d of doubles)finishes.add(a+b+d);
const isX01Finishable=n=>finishes.has(n);
const p={exports:{}};new Function('exports','readX01HistoryTvStats','readX01RecordedVisits','isX01Finishable',compile(code+'\nexport {buildLegBreakdown, buildVisitHistory, archivedMatchLegTotal, archivedMatchSets,applyVerifiedX01Core,emptyMetrics};','adapter.ts'))(p.exports,read,readX01RecordedVisits,isX01Finishable);
const a=p.exports;const ids=['a','b'];const players=ids.map(id=>({id,name:id}));
const hit=(v,mult=1)=>({v,mult,source:'manual'}),h180=[hit(20,3),hit(20,3),hit(20,3)],h141=[hit(20,3),hit(19,3),hit(12,2)];
const tails=[[hit(20),hit(15),hit(0,0)],[hit(20,2),hit(2),hit(0,0)],[hit(20,3),hit(13,2),hit(0,0)]];
function makeLeg(rows,set,within,global,winner,tail){const loser=winner==='a'?'b':'a',rem={a:501,b:501};const push=(pid,darts)=>{const before=rem[pid],score=darts.reduce((s,d)=>s+d.v*d.mult,0);const after=rem[pid]=before-score;rows.push({playerId:pid,setNo:set,legInSet:within,matchLegNo:global,scoreBefore:before,scoreAfter:after,darts,score,finish:after===0,bust:false});};for(let k=0;k<2;k++){push(loser,h180);push(winner,h180);}push(loser,tail);push(winner,h141);}
const rows=[];makeLeg(rows,1,1,1,'a',tails[0]);makeLeg(rows,1,2,2,'b',tails[1]);makeLeg(rows,1,3,3,'a',tails[2]);
const rec={kind:'x01',status:'finished',players,summary:{game:{startScore:501,outMode:'double',legsPerSet:3,setsToWin:1},legsPlayedByPlayer:{a:3,b:3},legsByPlayer:{a:2,b:1},finalScores:{a:0,b:55},legacy:{remaining:{a:0,b:55}},visitHistory:rows}};
const original=JSON.stringify(rec);const tv=read(rec,ids,[],isX01Finishable);assert.equal(tv.complete,true);
const breakdown=a.buildLegBreakdown(rec,players,a.buildVisitHistory(rec,players,null));assert.equal(breakdown.length,3);
assert.deepEqual(breakdown.map(l=>[l.metrics.a.remaining,l.metrics.b.remaining]),[[0,106],[99,0],[0,55]]);
assert.deepEqual(breakdown.map(l=>l.winnerId),['a','b','a']);
assert.deepEqual(breakdown.map(l=>[l.metrics.a.points,l.metrics.b.points]),[[501,395],[402,501],[501,446]]);
assert.equal(tv.players.a.wonLegs,2);assert.equal(tv.players.b.wonLegs,1);assert.equal(tv.players.a.remainingAverage,33);assert.ok(Math.abs(tv.players.b.remainingAverage-161/3)<1e-8);
assert.equal(tv.players.a.core.points,1404);assert.equal(tv.players.b.core.points,1342);
assert.equal(tv.players.a.core.avg3,1404/27*3);assert.equal(tv.players.a.core.coHits,2);assert.equal(tv.players.b.core.coHits,1);assert.equal(JSON.stringify(rec),original);
// Five sets, best-of-three legs. Current-set and historical fallback maps are intentionally stale.
const five=[];let global=0;[['a','b','a'],['b','b'],['a','a'],['b','a','b'],['a','b','a']].forEach((w,s)=>w.forEach((pid,l)=>makeLeg(five,s+1,l+1,++global,pid,tails[0])));
const long={...rec,summary:{...rec.summary,game:{...rec.summary.game,setsToWin:5},legsPlayedByPlayer:{a:13,b:13},legsByPlayer:{a:1,b:0},setsByPlayer:{a:3,b:2},visitHistory:five}};
const lt=read(long,ids,[],isX01Finishable);assert.equal(lt.complete,true);assert.equal(lt.legs,13);assert.deepEqual(ids.map(id=>lt.players[id].wonLegs),[7,6]);assert.deepEqual(ids.map(id=>lt.players[id].wonSets),[3,2]);assert.equal(a.archivedMatchLegTotal(long,'a',ids,[]),undefined);assert.equal(a.archivedMatchLegTotal({...long,summary:{...long.summary,legsWonTotal:{a:7,b:6}}},'a',ids,[]),7);
assert.equal(a.buildLegBreakdown(long,players,a.buildVisitHistory(long,players,null)).length,13);
const invalid=structuredClone(rec);invalid.summary.visitHistory[3].scoreBefore=50;assert.equal(read(invalid,ids,[],isX01Finishable).complete,false);const bad=a.buildLegBreakdown(invalid,players,a.buildVisitHistory(invalid,players,null));assert.equal(bad[0].metrics.a.remaining,undefined);assert.ok(Number.isNaN(bad[0].metrics.a.points));
const scoreOnly=structuredClone(rec);scoreOnly.summary.visitHistory.forEach(v=>{v.source='visit_score';v.dartsCount=3;});const st=read(scoreOnly,ids,[],isX01Finishable);assert.equal(st.complete,true);assert.equal(st.players.a.core.darts,27);assert.equal(st.players.a.core.singles,undefined);assert.equal(st.players.a.bestWinningDarts,9);
const m=a.emptyMetrics(players[0]);m.singles=99;m.coPct=100;a.applyVerifiedX01Core(m,st.players.a.core,true);assert.equal(m.singles,undefined);assert.equal(m.points,1404);assert.equal(m.avg3,1404/27*3);
const compact={...rec,summary:{game:rec.summary.game,detailedByPlayer:{a:{scorePerVisit:[100,100,100]}}}};assert.equal(read(compact,ids).complete,false);
compile(page,file);console.log('PASS actual history adapter: independent leg scores 0/106, 99/0, 0/55; totals 2/1 and 7/6 over five sets; weighted AVG; known zero; score-only; invalid archive; no mutation.');

// Explicit counts without impacts certify volume, never segment totals.
const countOnly=structuredClone(rec);countOnly.summary.visitHistory.forEach(v=>{v.dartsCount=v.darts.length;delete v.darts;});
const ct=read(countOnly,ids,[],isX01Finishable);assert.equal(ct.complete,true);assert.equal(ct.players.a.core.darts,27);assert.equal(ct.players.a.core.singles,undefined);assert.equal(ct.players.a.core.byNumber,undefined);assert.equal(ct.players.a.bestWinningDarts,9);
console.log('PASS explicit counts without impact fabrication');
