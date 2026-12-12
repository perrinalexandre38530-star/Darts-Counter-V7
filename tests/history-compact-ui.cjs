const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync('src/pages/HistoryPage.tsx', 'utf8');
const ast = ts.createSourceFile('HistoryPage.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
assert.equal(ast.parseDiagnostics.length, 0);
const find = (name) => ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name).getText(ast);
let map;
function walk(n) {
  if (ts.isCallExpression(n) && n.expression.getText(ast) === 'visibleFiltered.map') map = n;
  ts.forEachChild(n, walk);
}
walk(ast); assert.ok(map);
const compile = s => ts.transpileModule(s, {compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020},reportDiagnostics:true}).outputText;
const sentinel = new Error('detailed card requested');
let detailCalls = 0;
const ctx = vm.createContext({
  React:{createElement:(type, props, ...children)=>({type,props,children})},
  createPortal:child=>child, document:{body:{}}, theme:{bg:'#000',text:'#fff'}, setExpandedHistoryKey(){},
  HistoryCompactRow:'compact', toggleHistoryCard(){}, lang:'fr', expandedHistoryLoading:false,
  matchLink:()=>undefined, isQuickPartyRecord:e=>!!e.quick, quickPartyParticipants:e=>e.quickPlayers||[],
  getAllEntryPlayers:e=>e.players||[], modeLabel:e=>e.kind||'X01', getModeColor:()=> '#fff', historyPlayedAt:e=>e.createdAt||0,
  historyMedallionProfile:(_entry,p)=>({id:p?.id||'',name:p?.name||'Joueur'}),
  quickPartyProfileLinks:()=>({}), compactTickerBackground:()=>null,
  expandedHistoryKey:null, expandedHistoryEntry:null,
  statusOf(){detailCalls++;throw sentinel;},
});
vm.runInContext(compile(find('historyCompactKey')+'\n'+find('historyCompactSummary')+'\nthis.summary=historyCompactSummary; this.render=(row,index)=>('+map.arguments[0].getText(ast)+')(row,index);'),ctx);
assert.equal(ctx.summary({id:'m',matchId:'canonical',players:[{},{}],kind:'X01',createdAt:1700000000000}).key,'canonical');
assert.equal(ctx.summary({id:'m',players:[{},{}]}).players,2);
assert.equal(ctx.summary({id:'m',quick:true,quickPlayers:[{},{},{}]}).players,3);
assert.equal(ctx.summary({id:'m',playersCount:4}).players,4);
assert.equal(ctx.summary({id:'m'}).date,'—');
assert.equal(ctx.summary({id:'m'}).players,0);
const entries = process.argv[2] ? Object.values(JSON.parse(fs.readFileSync(process.argv[2],'utf8')).history.rows) : Array.from({length:157},(_,i)=>({id:`m${i}`,players:[{},{}],createdAt:1700000000000+i}));
ctx.compactSummaries=entries.map(e=>ctx.summary(e));
for(const [i,e] of entries.entries()) {
  const row=ctx.render(e,i); assert.equal(row.children[0].type,'compact'); assert.equal(row.children[1],null);
}
assert.equal(detailCalls,0,'collapsed rows must never compute detailed card');
ctx.expandedHistoryKey=ctx.compactSummaries[0].key;
for(const [i,e] of entries.entries()) {
  if(i===0) assert.throws(()=>ctx.render(e,i),err=>err===sentinel);
  else ctx.render(e,i);
}
assert.equal(detailCalls,1);
assert.match(source,/expandedHistoryVisits && canShowVisits \? buildX01HistoryVisits/);
for(const handler of ['goStats(e)','handleShare(e)','handleDelete(row)','goResume(e, false)','handleExportMatchFile(e)','handleSendToFriend(e)','handleHistoryCardReport(e, format)']) assert.ok(map.getText(ast).includes(handler),handler);
const css=fs.readFileSync('src/pages/historyCompactList.css','utf8'); assert.match(css,/box-shadow: none; filter: none; backdrop-filter: none/);
console.log(`PASS compact UI: ${entries.length} rows, zero detailed renders while collapsed, one selected detail, action handlers, metadata and TSX syntax. React/DOM and mobile FPS not tested.`);
