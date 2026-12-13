const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const source = read('src/pages/X01End.tsx');
const sf = ts.createSourceFile('X01End.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function transpile(src, fileName) {
  const out = ts.transpileModule(src, {fileName, reportDiagnostics:true, compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});
  assert.equal(out.diagnostics.length, 0, fileName);
  return out.outputText;
}
const m = {exports:{}};
new Function('exports', transpile(read('src/pages/x01HistoryStatLabels.ts'), 'labels.ts'))(m.exports);
const {x01HistoryStatLabel: label, x01HistoryStatLegend: legend} = m.exports;
const keys = new Set();
function literals(node) {
  if(ts.isStringLiteral(node)) keys.add(node.text);
  else if(ts.isConditionalExpression(node)) {literals(node.whenTrue);literals(node.whenFalse);}
  else if(ts.isTemplateExpression(node)) {
    const text = node.getText(sf);
    if(text.includes('Legs gagnés ≤')) [9,12,15,18].forEach(n=>keys.add(`Legs gagnés ≤ ${n} fl.`));
    else if(text.includes('First 9')) [1,2,5,12].forEach(n=>keys.add(`Set ${n} · First 9`));
    else assert.fail(`Unhandled template ${text}`);
  } else assert.fail(`Unhandled label ${node.getText(sf)}`);
}
function visit(node) {
  if(ts.isPropertyAssignment(node) && node.name.getText(sf)==='label' && ts.isObjectLiteralExpression(node.parent) && node.parent.properties.some(p=>ts.isPropertyAssignment(p)&&p.name.getText(sf)==='get')) literals(node.initializer);
  ts.forEachChild(node,visit);
}
visit(sf);
assert.ok(keys.size>65);
for(const key of keys) for(const lang of ['fr','en']) {
  const info=label(key,lang);
  assert.ok(info.known, `${lang}: ${key}`);
  assert.ok(info.detail.length>15, `${key}: missing explanation`);
  assert.ok(info.short.length<=15, `${lang}: ${info.short} too long`);
}
assert.equal(label('Score restant moyen').short,'Reste moy.');
assert.equal(label('new future metric').short,'new future metric');
assert.equal(label('new future metric').known,false);
assert.notEqual(label('Dbl %').short,label('Réussite doubles').short);
assert.notEqual(label('CO %').short,label('Réussite · volées de sortie').short);
// Exercise actual JSX label, duel row and generic table with mocked React state and modal.
const names=['HistoryStatLabel','TableColMajor','DuelStatRow','Shell'];
const fn=name=>{const f=sf.statements.find(s=>ts.isFunctionDeclaration(s)&&s.name?.text===name);assert.ok(f,name);return f.getText(sf);};
const jsx=(type,props,key)=>({type,props:props||{},key});
let legendOpen=false;
let lang='fr';
const React={useState:()=>[legendOpen,v=>{legendOpen=v;}]};
const vars={React,useLangOptional:()=>({lang}),x01HistoryStatLabel:label,x01HistoryStatLegend:legend,btn:()=>({}),btnGold:()=>({}),InfoMini:'InfoMini',RulesModal:'RulesModal',DuelPlayerHeader:'DuelPlayerHeader',DuelStatsHeaderArt:'DuelStatsHeaderArt',PlayerColHeader:'PlayerColHeader',tableWrapStyle:()=>({}),tdStyle:()=>({}),thStyle:()=>({}),emptyMetrics:()=>({}),parseStatNumber:Number,isLowBetterRow:k=>k.includes('score restant')||k.includes('Score restant'),valueToneStyle:()=>({}),THEME_ACCENT:'#abc',D:{fsBody:12,padCellV:6,padCellH:10}};
const body=transpile(names.map(fn).join('\n')+'\nexport {HistoryStatLabel,TableColMajor,DuelStatRow,Shell};','extract.tsx');
const mod={exports:{}};
new Function('require','exports',...Object.keys(vars),body)(n=>{assert.equal(n,'react/jsx-runtime');return {jsx,jsxs:jsx,Fragment:'fragment'};},mod.exports,...Object.values(vars));
const {HistoryStatLabel,TableColMajor,DuelStatRow,Shell}=mod.exports;
function walk(node,out=[]){if(Array.isArray(node))node.forEach(v=>walk(v,out));else if(node&&node.type){out.push(node);walk(node.props.children,out);}return out;}
for(const count of [2,3,4]){
  const columns=Array.from({length:count},(_,i)=>({key:String(i),title:String(i)}));
  const props={columns,rowGroups:[{rows:[{label:'Score restant moyen',get:m=>m.value}]}],dataMap:Object.fromEntries(columns.map((c,i)=>[c.key,{value:i+1}]))};
  const tree=walk(TableColMajor(props));
  const duel=tree.find(n=>n.type===DuelStatRow);
  if(duel){assert.equal(duel.props.leftBest,true);assert.equal(duel.props.rightBest,false);}
  const labelNode=(duel?walk(DuelStatRow(duel.props)):tree).find(n=>n.type===HistoryStatLabel);
  assert.ok(labelNode);
  const display=HistoryStatLabel(labelNode.props);
  assert.equal(display.props.children.props.children,'Reste moy.');
  assert.equal(walk(display).filter(n=>n.type==='InfoMini').length,0);
  assert.equal(tree.filter(n=>n.type==='RulesModal').length,0);
}
for(lang of ['fr','en']) {
  const glossary=legend(lang,[1,2,5,12]);
  for(const key of keys) {
    const info=label(key,lang);
    assert.ok(glossary.some(e=>e.short===info.short && e.detail===info.detail),`Legend missing ${key}`);
  }
  assert.equal(new Set(glossary.map(e=>JSON.stringify([e.short,e.detail]))).size,glossary.length);
  const props={go:()=>{},legendSetNumbers:[1,2,5,12]};
  legendOpen=false;
  const tree=walk(Shell(props));
  const footer=tree.find(n=>n.props.className==='x01-end-footer');
  assert.ok(footer);
  const buttons=walk(footer).filter(n=>n.type==='InfoMini');assert.equal(buttons.length,1);
  assert.equal(buttons[0].props.title,lang==='fr'?'Légende':'Legend');
  assert.equal(tree.filter(n=>n.type==='RulesModal').length,0);
  buttons[0].props.onOpen();assert.equal(legendOpen,true);
  const modal=walk(Shell(props)).find(n=>n.type==='RulesModal');
  assert.equal(modal.props.open,true);
  assert.equal(walk(modal).filter(n=>n.type==='dt').length,glossary.length);
  modal.props.onClose();assert.equal(legendOpen,false);
  assert.equal(walk(Shell({go:()=>{}})).filter(n=>n.type==='InfoMini').length,0);
}
assert.equal((source.match(/<InfoMini\b/g)||[]).length,1);
transpile(source,'X01End.tsx');
console.log(`PASS: ${keys.size} metric labels in FR/EN, max 15 characters, glossary coverage, single footer legend opens/closes, no row info buttons in 2/3/4-player tables, canonical comparison key retained. JSX mocked; not a full app test.`);
