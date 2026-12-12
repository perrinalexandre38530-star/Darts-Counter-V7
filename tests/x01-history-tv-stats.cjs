// Run from the project root: node tests/x01-history-tv-stats.cjs [NAS JSON]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
function transpile(file) {
  const source=fs.readFileSync(path.join(root,file),'utf8');
  const output=ts.transpileModule(source,{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});
  assert.equal(output.diagnostics.length,0,file);return output.outputText;
}
const mod={exports:{}};
new Function('module','exports',transpile('src/lib/x01HistoryTvStats.ts'))(mod,mod.exports);
const {readX01HistoryTvStats:read}=mod.exports;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const hit=(v,m=1)=>({v,mult:m,source:'manual'});
const h60=[hit(20),hit(20),hit(20)],h80=[hit(20,3),hit(10),hit(10)],h40=[hit(20),hit(10),hit(10)],h100=[hit(20,3),hit(20),hit(20)];
const h121=[hit(20,3),hit(19,3),hit(2,2)],h61=[hit(15,3),hit(8,2)],h41=[hit(1),hit(20,2)];
function fixture(){
  const rows=[];
  function leg(set,winner,a,b,checkout){
    const remaining={a:301,b:301};
    function push(pid,darts){const before=remaining[pid],score=darts.reduce((n,d)=>n+d.v*d.mult,0);const after=before-score;rows.push({setNo:set,legInSet:1,matchLegNo:set,playerId:pid,scoreBefore:before,scoreAfter:after,darts,bust:false,finish:after===0,score});remaining[pid]=after;}
    for(let i=0;i<3;i++){push('a',a[i]);push('b',b[i]);}push(winner,checkout);
  }
  leg(1,'a',[h60,h60,h60],[h60,h60,h60],h121);
  leg(2,'b',[h40,h40,h40],[h80,h80,h80],h61);
  leg(3,'a',[h100,h100,h60],[h60,h60,h60],h41);
  return {kind:'x01',status:'finished',summary:{game:{startScore:301,outMode:'double',legsPerSet:1,setsToWin:2},legsPlayedByPlayer:{a:3,b:3},legsByPlayer:{a:2,b:1},visitHistory:rows}};
}
const record=fixture(), before=JSON.stringify(record);
const stats=read(record,['a','b'],[],n=>n<=170&&n>1);
assert.equal(stats.complete,true);assert.equal(stats.legs,3);close(stats.players.a.remainingAverage,181/3);close(stats.players.b.remainingAverage,242/3);
close(stats.players.a.first9Average,560/9);close(stats.players.b.first9Average,600/9);
assert.equal(stats.players.a.bestFirst9,260);assert.equal(stats.players.b.bestFirst9,240);
assert.equal(stats.players.a.bestWinningDarts,11);assert.equal(stats.players.b.bestWinningDarts,11);close(stats.players.a.averageWinningDarts,11.5);
assert.equal(stats.players.a.checkouts100,1);assert.equal(stats.players.a.checkoutSuccesses,2);assert.equal(stats.players.a.total100,3);close(stats.players.a.averageCheckout,81);assert.equal(stats.players.a.holds,2);assert.equal(stats.players.b.breaks,1);close(stats.players.a.winRate,200/3);
assert.equal(JSON.stringify(record),before,'read-only');
close(stats.players.a.bestLegAverage,903/11);
close(stats.players.a.lostLegAverage,40);close(stats.players.b.lostLegAverage,60);
assert.equal(stats.players.a.longestWinStreak,1);assert.equal(stats.players.b.longestWinStreak,1);
assert.equal(stats.players.a.legs9,0);assert.equal(stats.players.a.legs12,2);assert.equal(stats.players.a.legs15,2);
close(stats.players.a.holdRate,200/3);close(stats.players.b.breakRate,100/3);
assert.equal(stats.players.a.breakRate,undefined);assert.equal(stats.players.b.holdRate,undefined);
assert.equal(stats.players.a.pressureCheckouts,2);assert.equal(stats.players.b.pressureCheckouts,0);
close(stats.players.a.first9BySet[1],60);close(stats.players.a.first9BySet[2],40);close(stats.players.a.first9BySet[3],260/3);
assert.equal(stats.players.a.legAverages.length,3);close(stats.players.a.legAverages[0],903/12);
assert.ok(stats.players.a.visitDeviation>0);close(stats.players.b.visitDeviation,Math.sqrt(800/9));
let missing=fixture();missing.summary.visitHistory=missing.summary.visitHistory.filter(v=>v.setNo!==2);assert.equal(read(missing,['a','b']).complete,false);
let compact=fixture();delete compact.summary.visitHistory;compact.summary.detailedByPlayer={a:{scorePerVisit:[100,100,101]}};assert.equal(read(compact,['a','b']).players.a.remainingAverage,undefined);
let invalid=fixture();invalid.summary.visitHistory[3].scoreBefore=1;assert.equal(read(invalid,['a','b']).complete,false);
let score=fixture();score.summary.visitHistory.forEach(v=>{v.scoreInputMode='visit_score';});const estimated=read(score,['a','b']);assert.equal(estimated.complete,true);assert.equal(estimated.players.a.first9Average,560/9);assert.equal(estimated.estimatedOpening,true);assert.equal(estimated.players.a.bestWinningDarts,undefined);assert.equal(estimated.players.a.scoringAverage,undefined);assert.equal(estimated.players.a.legs12,undefined);assert.equal(estimated.players.a.bestLegAverage,undefined);assert.equal(estimated.players.a.visitDeviation,undefined);assert.equal(estimated.players.a.first9BySet,undefined);
const noThrow={kind:'x01',status:'finished',summary:{game:{startScore:101,legsPerSet:1,setsToWin:1},visitHistory:[{playerId:'a',scoreBefore:101,scoreAfter:0,finish:true,darts:[hit(20,3),hit(1),hit(20,2)]}]}};
const one=read(noThrow,['a','b']);assert.equal(one.complete,true);assert.equal(one.players.b.remainingAverage,101);assert.equal(one.players.a.remainingAverage,0);assert.equal(one.players.a.first9Average,undefined);
const team={kind:'x01',status:'finished',summary:{game:{startScore:101,legsPerSet:1,setsToWin:1},visitHistory:[{playerId:'a',scoreBefore:101,scoreAfter:41,darts:h60},{playerId:'c',scoreBefore:101,scoreAfter:41,darts:h60},{playerId:'b',scoreBefore:41,scoreAfter:0,finish:true,darts:h41}]}};
const t=read(team,['a','b','c','d'],[{id:'1',playerIds:['a','b']},{id:'2',playerIds:['c','d']}]);assert.equal(t.complete,true);assert.equal(t.players.a.remainingAverage,0);assert.equal(t.players.b.remainingAverage,0);assert.equal(t.players.c.remainingAverage,41);assert.equal(t.players.d.remainingAverage,41);assert.equal(t.players.b.bestWinningDarts,undefined);
// Opening window crosses a short bust visit: 3+3+2+1 darts, not four entire visits.
const h120=[hit(20,3),hit(20,2),hit(20)];
const split={kind:'x01',status:'finished',summary:{game:{startScore:301,legsPerSet:1,setsToWin:1},visitHistory:[
  {playerId:'a',scoreBefore:301,scoreAfter:181,darts:h120},
  {playerId:'a',scoreBefore:181,scoreAfter:61,darts:h120},
  {playerId:'a',scoreBefore:61,scoreAfter:61,bust:true,darts:[hit(20),hit(20,3)]},
  {playerId:'a',scoreBefore:61,scoreAfter:0,finish:true,darts:h61},
]}};
const sp=read(split,['a']);assert.equal(sp.complete,true);assert.equal(sp.players.a.bestFirst9,285);assert.equal(sp.players.a.bestWinningDarts,10);
const page=fs.readFileSync(path.join(root,'src/pages/X01End.tsx'),'utf8');
assert.ok(page.includes('Score restant moyen'));assert.ok(page.includes('label: "Score restant", get: (m) => (m.remaining != null ? f0(m.remaining) : "—")'),'leg detail still uses its own remaining score');
assert.ok(page.includes('First 9 · AVG3D'));assert.ok(!page.includes('manche(s) vérifiée(s)'));assert.ok(!page.includes('title="Statistiques TV — départ & manches"'));assert.ok(page.includes('tvValue(m.first9, 2)'));assert.ok(page.includes('label: "100–139 · Tons", get: (m) => f0(m.t100)'));assert.ok(page.includes('...volumeTvRows'));assert.ok(page.includes('...matchTvRows'));assert.ok(page.includes('Sorties sous pression'));assert.ok(page.includes('Meilleure descente · fl.'));transpile('src/pages/X01End.tsx');
console.log('PASS: match remaining average, First 9 / best opening, exact winning darts, checkout metrics, holds/breaks, score-only, incomplete archive, team shared score, no-throw side, split opening, read-only and TS/TSX syntax.');
if(process.argv[2]){
  const backup=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
  let count=0,complete=0,first9=0,exact=0;
  for(const r of Object.values(backup.history?.rows||{})){
    if(r.kind!=='x01')continue;count++;
    const ids=(r.players||[]).map(p=>typeof p==='string'?p:p.id).filter(Boolean);
    const teams=r.summary?.teams||r.teams||[];
    const s=read(r,ids,Array.isArray(teams)?teams:[]);
    if(!s.complete)continue;complete++;
    for(const p of Object.values(s.players)){assert.ok(Number.isFinite(p.remainingAverage)&&p.remainingAverage>=0);if(p.bestFirst9!==undefined)assert.ok(p.bestFirst9>=0&&p.bestFirst9<=540);}
    if(Object.values(s.players).some(p=>p.first9Average!==undefined))first9++;
    if(Object.values(s.players).some(p=>p.bestWinningDarts!==undefined))exact++;
  }
  console.log(`Archive brute: ${count} X01, ${complete} matchs exploitables, ${first9} avec First 9, ${exact} avec descente confirmée (sans décompression).`);
}
