// Run after npm ci: node tools/test-training-adaptive-input-v54.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require('./test-training-adaptive-input-v48.cjs');
const {chainTrainingInput,academyTrainingInput,trainingVisitSlots,usefulTrainingDarts} = require('../src/training/lib/adaptiveTrainingInput.ts');
const {normalizeTrainingDart} = require('../src/training/lib/trainingDarts.ts');
const {CHAIN_VARIANTS,chainKey,chainImpactKeys,evaluateChains} = require('../src/lib/challengeChains.ts');
const {MSS_ACADEMY_CATALOGUE} = require('../src/training/academy/academyCatalogue.ts');
const {newAcademyRun,applyAcademyVisit} = require('../src/training/academy/academyCore.ts');
const d=(v,mult)=>({v,mult});
const all=[...Array.from({length:20},(_,i)=>[d(i+1,1),d(i+1,2),d(i+1,3)]).flat(),d(25,1),d(25,2)];
const impact=hit=>({zone:hit.v===25?(hit.mult===2?'DBULL':'BULL'):hit.v===0?'MISS':hit.mult===3?'T':hit.mult===2?'D':'G',segment:hit.v===0||hit.v===25?null:hit.v});
let chainCases=0;
for(const [variant] of CHAIN_VARIANTS){
 for(const line of [1,12,20]){
  const config={chainVariant:variant,catalogLine:line};
  const key=chainKey(config),profile=chainTrainingInput(key);
  if(variant==='hybrid'){assert.equal(profile,undefined);continue;}
  const keys=usefulTrainingDarts(profile,[]);
  const expected=all.filter(hit=>chainImpactKeys(impact(hit)).includes(key));
  const sort=hits=>hits.map(h=>`${h.v}:${h.mult}`).sort();
  assert.deepEqual(sort(keys),sort(expected),`${variant}:${line}`);
  assert.ok(keys.every(h=>evaluateChains([impact(h)],config).primary.successes===1));
  assert.equal(evaluateChains([impact(d(0,1))],config).primary.successes,0);
  const short={...config,chainFormat:'single'};
  assert.equal(evaluateChains([impact(d(0,1))],short).complete,true);
  const goal={...config,chainFormat:'goal',chainGoal:1};
  assert.equal(evaluateChains([impact(keys[0])],goal).complete,true);
  assert.equal(evaluateChains([impact(keys[0]),impact(keys[0])],{...config,chainFormat:'rounds',chainDarts:2}).complete,true);
  chainCases++;
 }
}
let targets=0,full=0;
for(const lesson of MSS_ACADEMY_CATALOGUE){
 const p=lesson.practice,profile=academyTrainingInput(p);
 if(p.kind!=='target'){assert.equal(profile,undefined);full++;continue;}
 const keys=usefulTrainingDarts(profile,[]);
 assert.equal(keys.length,1,lesson.id);
 const hit=keys[0]; assert.equal(normalizeTrainingDart(hit).label,p.target);
 assert.deepEqual(usefulTrainingDarts(profile,[d(0,1)]),keys);
 assert.deepEqual(usefulTrainingDarts(profile,[hit]),[]);
 assert.deepEqual(usefulTrainingDarts(profile,[]),keys); // undo
 assert.equal(applyAcademyVisit(p,newAcademyRun(p),[normalizeTrainingDart(hit)]).won,true);
 targets++;
}
assert.deepEqual([0,1,2,3,4,99,Infinity].map(trainingVisitSlots),[1,1,2,3,3,3,3]);
// Check the actual integration, not only the isolated profile helper.
const read=p=>fs.readFileSync(require('node:path').join(__dirname,'..',p),'utf8');
const chain=read('src/pages/ChallengeArcadePlay.tsx');
assert.ok(chain.includes('chainTrainingInput(chainKey(rules))'));
assert.ok(chain.includes('validateReady={chainCanValidate}'));
assert.ok(chain.includes('inputLocked={Boolean(liveChain?.complete)}'));
assert.ok(chain.includes('setChainExact(false)'));
assert.ok(read('src/training/academy/TrainingAwenaAcademy.tsx').includes('inputProfile={academyTrainingInput(lesson.practice)}'));
assert.ok(read('src/training/ui/TrainingDartPad.tsx').includes('slots={visitSlots}'));
console.log(`PASS: ${chainCases} chain variant/sector cases, ${targets} target lessons, ${full} scoring/checkout lessons, visit sizes and integration guards.`);
// Render the actual pure keypad with a minimal JSX runtime (no browser needed).
const path=require('node:path');
const uiPath=path.join(__dirname,'../src/training/ui/AdaptiveTrainingKeypad.tsx');
const js=ts.transpileModule(fs.readFileSync(uiPath,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
const react={createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)})};
const uiModule={exports:{}};
const uiRequire=name=>name==='react'?react:name.endsWith('.svg')?'dart.svg':name.endsWith('.css')?{}:require(path.resolve(path.dirname(uiPath),name+'.ts'));
new Function('require','module','exports',js)(uiRequire,uiModule,uiModule.exports);
const render=uiModule.exports.default;
const find=(node,pred)=>node&&typeof node==='object'?[...(pred(node)?[node]:[]),...(node.children||[]).flatMap(child=>find(child,pred))]:[];
let picked=null,undone=0,validated=0;
const base={profile:chainTrainingInput('D20'),pending:[],slots:2,disabled:false,requireFullVisit:true,onDart:x=>picked=x,onUndo:()=>undone++,onValidate:()=>validated++,onOther:()=>{}};
const btns=(tree)=>find(tree,n=>n.type==='button');
const button=(tree,text)=>btns(tree).find(n=>n.children.includes(text));
let tree=render(base);
assert.equal(find(tree,n=>n.type==='img').length,2);
assert.ok(button(tree,'D20'));assert.ok(button(tree,'MISS'));assert.ok(!button(tree,'T20'));
button(tree,'D20').props.onClick();assert.deepEqual(picked,d(20,2));
assert.equal(button(tree,'VALIDER').props.disabled,true);
tree=render({...base,pending:[d(20,2),d(0,1)]});
assert.ok(!button(tree,'D20'));assert.ok(!button(tree,'MISS'));assert.equal(button(tree,'VALIDER').props.disabled,false);
button(tree,'VALIDER').props.onClick();assert.equal(validated,1);
button(tree,'↶').props.onClick();assert.equal(undone,1);
tree=render({...base,pending:[d(0,1)],inputLocked:true,validateReady:true,hideVisit:true});
assert.equal(find(tree,n=>n.type==='img').length,0);assert.ok(!button(tree,'MISS'));assert.equal(button(tree,'VALIDER').props.disabled,false);
tree=render({...base,pending:[d(20,2)],immediate:true});assert.ok(button(tree,'D20'));assert.ok(!button(tree,'VALIDER'));
console.log('PASS: rendered keypad controls, two-dart visits, exact target, validation, early termination and immediate mode.');
