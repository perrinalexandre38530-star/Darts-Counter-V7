const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
process.env.TZ = 'Europe/Paris';
const source = fs.readFileSync('src/pages/HistoryPage.tsx', 'utf8');
const ast = ts.createSourceFile('HistoryPage.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
assert.equal(ast.parseDiagnostics.length, 0);
const fn = name => ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name).getText(ast);
const compile = s => ts.transpileModule(s, {compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020},reportDiagnostics:true}).outputText;
const ctx = vm.createContext({Date, Math, Number, Set, String, matchLink:()=>undefined});
vm.runInContext(compile(['startOf','inRange','historyPageSize','historyPageWindow','asHistoryTs','historyPlayedAt','historyCompactKey'].map(fn).join('\n')),ctx);
const date = (d,h=0,m=0) => new Date(2026,11,d,h,m);
const now = date(11,8);
assert.equal(ctx.inRange(+date(11), 'today', now), true);
assert.equal(ctx.inRange(+date(10,23,59), 'today', now), false);
assert.equal(ctx.inRange(+date(12), 'today', now), false);
assert.equal(ctx.inRange(+date(6,12), 'week', now), true); // dimanche précédent
assert.equal(ctx.inRange(+date(5), 'week', now), true);
assert.equal(ctx.inRange(+date(4,23,59), 'week', now), false);
assert.equal(ctx.inRange(+date(12), 'week', now), false);
assert.equal(ctx.inRange(+date(1), 'month', now), true);
assert.equal(ctx.inRange(+new Date(2026,10,30,23,59), 'month', now), false);
assert.equal(ctx.inRange(+new Date(2026,0,1), 'year', now), true);
assert.equal(ctx.inRange(+new Date(2025,11,31,23,59), 'archives', now), true);
assert.equal(ctx.inRange(+new Date(2026,0,1), 'archives', now), false);
for (const missing of [0, NaN, Infinity, -1]) {assert.equal(ctx.inRange(missing,'today',now),false);assert.equal(ctx.inRange(missing,'all',now),true);}
assert.equal(ctx.inRange(+new Date(2026,2,23), 'week', new Date(2026,2,29,12)),true); // DST
assert.equal(ctx.inRange(+new Date(2026,2,22,23,59), 'week', new Date(2026,2,29,12)),false);
assert.equal(ctx.historyPageSize(0),1);
assert.equal(ctx.historyPageSize(10000),16);
for(const height of [110,168,250,330,480,800]) {const size=ctx.historyPageSize(height);assert.ok(52 + size*52 +(size-1)*6 <= height || size===1);}
const rows = process.argv[2] ? Object.values(JSON.parse(fs.readFileSync(process.argv[2],'utf8')).history.rows) : Array.from({length:157},(_,i)=>({id:`m${i}`,createdAt:+date(1+i%10),status:i%3===0?'in_progress':'finished'}));
for(const size of [1,3,5,8,16]) {
  const visited=[]; const pages=ctx.historyPageWindow(rows.length,0,size).pageCount;
  for(let page=0;page<pages;page++) {const w=ctx.historyPageWindow(rows.length,page,size);const slice=rows.slice(w.start,w.end);assert.ok(slice.length<=size);visited.push(...slice);}
  assert.deepEqual(visited,rows);
  assert.equal(ctx.historyPageWindow(0,19,size).page,0);
  assert.equal(ctx.historyPageWindow(2,19,size).page,Math.ceil(2/size)-1);
}
// Evaluate the actual callbacks used in the page for the date scope and counters.
function memo(name) { let found;function walk(n){if(ts.isVariableDeclaration(n)&&n.name.getText(ast)===name&&n.initializer&&ts.isCallExpression(n.initializer))found=n.initializer.arguments[0];ts.forEachChild(n,walk);}walk(ast);assert.ok(found,name);return found.getText(ast);}
Object.assign(ctx,{rawAllItems:rows,filterDay:+date(11),sub:'week',gameFilter:'all',cargoParticipantFilter:'all',playerFilter:'all',sport:'darts',allSports:true,inferSportKey:e=>e.kind==='babyfoot'?'babyfoot':'darts',entryHasPlayer:()=>true,quickItems:[],competitionIds:new Set(),done:rows.filter(e=>e.status==='finished')});
vm.runInContext(compile('this.scope='+memo('scopedHistory')+';this.kpis='+memo('kpiCounts')+';this.visible='+memo('filtered')),ctx);
for(const sub of ['all','today','week','month','year','archives']) {ctx.sub=sub;ctx.scopedHistory=ctx.scope();ctx.scopedEntries=new Set(ctx.scopedHistory.map(ctx.historyCompactKey));ctx.sportSource=rows;const k=ctx.kpis();assert.equal(k.all,ctx.visible().length);assert.equal(k.done+k.running,k.all);}
ctx.sub='week';ctx.scopedHistory=ctx.scope();const week=ctx.scopedHistory.length;assert.ok(week>0);ctx.sub='today';const today=ctx.scope().length;
assert.doesNotMatch(source,/IntersectionObserver|historyLoadMoreRef|TOTAL HISTORIQUE JOUÉ/);
assert.match(source,/visibleFiltered\.map\(historyCompactSummary\)/);
assert.match(source,/filtered\.slice\(pageWindow\.start, pageWindow\.end\)/);
assert.match(source,/aria-label="Aller à la page"/);
assert.match(source,/expanded \? createPortal\(/);
assert.match(source,/scopedIds\.has\(String\(id\)\)/);
const css=fs.readFileSync('src/pages/historyCompactList.css','utf8');assert.match(css,/grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
console.log(`PASS pagination and dates: ${rows.length} original rows reachable without duplication, J=${today}, S=${week} at 2026-12-11 (raw archive, before app exclusions), date boundaries and DST, KPI scope, clamp, syntax.`);
