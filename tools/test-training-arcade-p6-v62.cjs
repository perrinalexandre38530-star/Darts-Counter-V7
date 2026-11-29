const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
require('./test-training-p5-v54.cjs');
const {arcadeUsefulInputs}=require('../src/lib/challengeArcadeInput.ts');
const {arcadeRuleDetails,evaluateArcadeProgress,isArcadeObjectiveHit}=require('../src/lib/challengeArcadeEngine.ts');
const {CHALLENGE_ARCADE_CATALOG}=require('../src/lib/challengeArcadeCatalog.ts');
const cfg=(id,variant='classic')=>({catalogChallengeId:id,catalogLine:20,catalogVariant:variant,catalogRounds:3,catalogSeed:1});
const hit=(zone,segment=null,choice)=>({pid:'A',zone,segment,choice});
const keys=(c,h=[],choice=c.catalogVariant)=>arcadeUsefulInputs(c,evaluateArcadeProgress(h,c,h,'A'),h,choice,arcadeRuleDetails(c).kind);
const names=ks=>ks?.map(k=>k.zone+(k.segment??''));
let adapted=0,full=0;
for(const item of CHALLENGE_ARCADE_CATALOG){
 if(item.id==='dont-break-the-chain')continue;
 const c=cfg(item.id),ks=keys(c);
 if(ks===null){full++;continue;} adapted++;
 assert.equal(ks.filter(k=>k.zone==='MISS').length,1,item.id);
 assert.equal(new Set(names(ks)).size,ks.length,item.id);
 assert.ok(ks.every(k=>k.segment===null?['MISS','BULL','DBULL'].includes(k.zone):k.segment>=1&&k.segment<=20));
}
const c=cfg('perfect-line');let h=[];
for(const [zone,segment] of [['D',20],['G',20],['T',20],['P',20],['BULL',null],['DBULL',null]]){
 assert.deepEqual(names(keys(c,h)),[zone+(segment??''),'MISS']);
 assert.deepEqual(names(keys(c,[...h,hit('MISS')])),names(keys(c,h)));
 h.push(hit(zone,segment));
}
assert.deepEqual(keys(c,h),[]);assert.deepEqual(names(keys(c,h.slice(0,-1))),['DBULL','MISS']);
assert.deepEqual(names(keys(cfg('triple-precision'))),['T20','MISS']);
assert.deepEqual(names(keys(cfg('triple-precision'),[hit('MISS')])),['T19','MISS']);
assert.deepEqual(names(keys(cfg('razor-edge'))),['P20','MISS']);
assert.deepEqual(names(keys(cfg('snake'))),['G20','P20','MISS']);
assert.deepEqual(names(keys(cfg('forbidden-zone'))),['G20','P20','D20','T20','MISS']);
assert.equal(evaluateArcadeProgress([hit('D',20)],cfg('forbidden-zone')).lives,2);
assert.deepEqual(names(keys(cfg('rescue'))),['MISS']);
assert.deepEqual(names(keys(cfg('rescue'),[hit('MISS'),hit('MISS')])),['G20','P20','MISS']);
assert.equal(evaluateArcadeProgress([hit('MISS'),hit('MISS'),hit('G',20)],cfg('rescue')).score,100);
assert.equal(keys(cfg('double-impact')).length,21);
assert.ok(keys(cfg('kings-choice'),[],'triples').every(k=>['T','MISS'].includes(k.zone)));
assert.ok(keys(cfg('controlled-roulette'),[],'doubles').every(k=>['D','MISS'].includes(k.zone)));
assert.equal(keys(cfg('collector')).length,83);
assert.ok(keys(cfg('collector'),[hit('G',20)]).every(k=>k.zone!=='G'));
for(const id of ['exact-count','green-zone','minefield','revenge','territory-war','ghost-challenge','exact-copy'])assert.equal(keys(cfg(id)),null,id);
console.log(`PASS: arcade catalogue: ${adapted} adaptive, ${full} full; objective transitions, penalties, G/P evidence, rescue, choice and collector.`);
for(const file of ['src/lib/challengeArcadeInput.ts','src/pages/ChallengeArcadePlay.tsx','src/training/ui/ArcadeObjectiveKeypad.tsx','src/training/ui/AdaptiveTrainingKeypad.tsx']){
 const result=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.deepEqual(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error),[],file);
}
console.log('PASS: syntax checks for four TS/TSX files.');
// Test the actual keypad component with a minimal React renderer, not a screenshot.
const src=fs.readFileSync('src/training/ui/ArcadeObjectiveKeypad.tsx','utf8');
const compiled=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
let selected='G',lastHit=null,exact=0;
const react={useState:()=>[selected,v=>{selected=v;}],createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)})};
const mod={exports:{}};
new Function('require','module','exports',compiled)(name=>name==='react'?react:require('../src/lib/mssVisualCharter.ts'),mod,mod.exports);
const render=(keyList,disabled=false)=>mod.exports.default({keys:keyList,disabled,onHit:(...a)=>lastHit=a,onExact:()=>exact++});
const buttons=n=>n&&typeof n==='object'?[...(n.type==='button'?[n]:[]),...(n.children||[]).flatMap(buttons)]:[];
let bs=buttons(render(keys(cfg('snake'))));assert.deepEqual(bs.map(n=>n.children.join('')),['G20','P20','MISS','Autre impact · saisie exacte']);
bs[1].props.onClick();assert.deepEqual(lastHit,['P',20]);bs.at(-1).props.onClick();assert.equal(exact,1);
bs=buttons(render(keys(cfg('winning-trio'))));bs.find(b=>b.children.join('')==='PETIT SIMPLE').props.onClick();bs=buttons(render(keys(cfg('winning-trio'))));assert.ok(bs.some(b=>b.children.join('')==='P20'));assert.ok(!bs.some(b=>b.children.join('')==='G20'));
assert.ok(buttons(render(keys(cfg('snake')),true)).every(b=>b.props.disabled));
console.log('PASS: rendered direct and grouped keypad buttons, exact entry and disabled bot input.');
