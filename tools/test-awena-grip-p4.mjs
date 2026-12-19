import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
const require=createRequire(import.meta.url);
let ts;try{ts=require('typescript');}catch{ts=require(resolve(execFileSync('npm',['root','-g'],{encoding:'utf8'}).trim(),'typescript'));}
const root=resolve(import.meta.dirname,'..');
const dir='src/training/academy/';
function transpile(file){const result=ts.transpileModule(readFileSync(file,'utf8'),{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);return result.outputText;}
const cache=new Map();
function load(file){if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);new Function('require','module','exports',transpile(file))(name=>{assert(name.startsWith('.'));return load(resolve(dirname(file),name+'.ts'));},m,m.exports);return m.exports;}
const g=load(resolve(root,dir+'academyGrip.ts'));
const p=load(resolve(root,dir+'academyGripPracticeModel.ts'));
const stance=load(resolve(root,dir+'academyStancePracticeModel.ts'));
assert.equal(g.GRIP_STEPS.length,6);assert.equal(new Set(g.GRIP_STEPS.map(s=>s.title)).size,6);
for(const [i,s] of g.GRIP_STEPS.entries()){assert(s.title&&s.alt&&s.lesson&&s.drill&&s.question&&s.explanation);assert.equal(s.options.length,3);assert.equal(new Set(s.options).size,3);assert(Number.isInteger(s.correct)&&s.correct>=0&&s.correct<3);const image=readFileSync(resolve(root,'public'+g.gripImage(i)));assert.equal(image.subarray(8,12).toString(),'WEBP');}
assert.equal(p.GRIP_BLOCKS.length,3);for(const b of p.GRIP_BLOCKS)assert(b.image>=0&&b.image<g.GRIP_STEPS.length);
const data=new Map();const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
const old=stance.startStancePractice(stance.emptyStancePractice(),false,'stance-draft');stance.saveStancePractice('alice',old,storage);data.set('mss_academy_stance_v1:alice','{"done":[1],"left":true}');
let s=p.startGripPractice(p.emptyGripPractice(),true,'grip-draft');assert(s.draft.left);assert.equal(p.rateGripBlock(s,3,100),s);s=p.countGripVisit(s);assert(p.saveGripPractice('alice',s,storage));assert.deepEqual(p.loadGripPractice('alice',storage),s);assert.deepEqual(p.loadGripPractice('bob',storage),p.emptyGripPractice());assert.deepEqual(stance.loadStancePractice('alice',storage),old);assert.equal(data.get('mss_academy_stance_v1:alice'),'{"done":[1],"left":true}');
s=p.countGripVisit(p.countGripVisit(s));assert.equal(p.countGripVisit(s),s);assert.equal(p.rateGripBlock(s,4,100),s);s=p.rateGripBlock(s,3,100);assert.equal(s.draft.visits,0);assert.equal(s.sessions.length,0);
for(const r of [1,2]){for(let v=0;v<3;v++)s=p.countGripVisit(s);s=p.rateGripBlock(s,r,100);}
assert.equal(s.draft,null);assert.deepEqual(s.sessions[0].ratings,[3,1,2]);assert.match(p.gripPracticeAdvice(s.sessions[0].ratings),/pression/);assert(p.saveGripPractice('alice',s,storage));assert.deepEqual(p.loadGripPractice('alice',storage),s);
for(let i=0;i<15;i++){s=p.startGripPractice(s,false,`later-${i}`);for(let b=0;b<3;b++){for(let v=0;v<3;v++)s=p.countGripVisit(s);s=p.rateGripBlock(s,3,200+i);}}
assert.equal(s.sessions.length,12);assert.equal(s.sessions[0].id,'later-14');assert.match(p.gripPracticeAdvice([3,3,3]),/réguliers/);assert.deepEqual(p.parseGripPractice({draft:{id:'bad',left:false,ratings:[1,9],visits:2}}),p.emptyGripPractice());assert.equal(p.saveGripPractice('alice',s,{getItem(){return null},setItem(){throw Error('quota')}}),false);assert.deepEqual(p.loadGripPractice('alice',{getItem(){throw Error('blocked')},setItem(){}}),p.emptyGripPractice());data.set(p.gripPracticeKey('broken'),'{');assert.deepEqual(p.loadGripPractice('broken',storage),p.emptyGripPractice());
for(const f of ['AcademyGripGuide.tsx','AcademyGripPractice.tsx','TrainingAwenaAcademy.tsx'])transpile(resolve(root,dir+f));
const ui=readFileSync(resolve(root,dir+'TrainingAwenaAcademy.tsx'),'utf8');const workspace=readFileSync(resolve(root,dir+'AcademyTechniqueWorkspace.tsx'),'utf8');assert(ui.includes('<AcademyTechniqueWorkspace key={participantId || "guest"}'));assert(ui.includes('setTechniqueView(screen==="practice"?"practice":"guide")'));assert(ui.includes('TECHNIQUE · MON BILAN'));assert(ui.includes('initialView={techniqueView}'));assert(workspace.includes('id:"grip",label:"GRIP",Guide:AcademyGripGuide'));assert(workspace.includes('initialView={overrides[id]?.view??initialView}'));
const guide=readFileSync(resolve(root,dir+'AcademyGripGuide.tsx'),'utf8');for(const t of ['mss_academy_grip_v1:','!correct||!applied','gripImage(index)','historyOnly={view==="history"}'])assert(guide.includes(t));
console.log('PASS GRIP P4: 6 leçons, 6 quiz, 6 WebP, atelier 9 volées, reprise, bilan, stockage isolé, historique borné, syntaxe TSX et points d’entrée.');
