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
const g=load(resolve(root,dir+'academyThrow.ts'));
const p=load(resolve(root,dir+'academyThrowPracticeModel.ts'));
const stance=load(resolve(root,dir+'academyStancePracticeModel.ts'));
assert.equal(g.THROW_STEPS.length,6);assert.equal(new Set(g.THROW_STEPS.map(s=>s.title)).size,6);
for(const [i,s] of g.THROW_STEPS.entries()){assert(s.title&&s.alt&&s.lesson&&s.drill&&s.question&&s.explanation);assert.equal(s.options.length,3);assert.equal(new Set(s.options).size,3);assert(Number.isInteger(s.correct)&&s.correct>=0&&s.correct<3);const image=readFileSync(resolve(root,'public'+g.throwImage(i)));assert.equal(image.subarray(8,12).toString(),'WEBP');}
assert.equal(p.THROW_BLOCKS.length,3);for(const b of p.THROW_BLOCKS)assert(b.image>=0&&b.image<g.THROW_STEPS.length);
const data=new Map();const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
const grip=load(resolve(root,dir+'academyGripPracticeModel.ts'));const gripOld=grip.startGripPractice(grip.emptyGripPractice(),true,'grip-draft');grip.saveGripPractice('alice',gripOld,storage);
const old=stance.startStancePractice(stance.emptyStancePractice(),false,'stance-draft');stance.saveStancePractice('alice',old,storage);data.set('mss_academy_stance_v1:alice','{"done":[1],"left":true}');
const aim=load(resolve(root,dir+'academyAimPracticeModel.ts'));const aimOld=aim.startAimPractice(aim.emptyAimPractice(),false,'aim-existing');aim.saveAimPractice('alice',aimOld,storage);
let s=p.startThrowPractice(p.emptyThrowPractice(),true,'throw-draft');assert(s.draft.left);assert.equal(p.rateThrowBlock(s,3,100),s);s=p.countThrowVisit(s);assert(p.saveThrowPractice('alice',s,storage));assert.deepEqual(p.loadThrowPractice('alice',storage),s);assert.deepEqual(p.loadThrowPractice('bob',storage),p.emptyThrowPractice());assert.deepEqual(stance.loadStancePractice('alice',storage),old);assert.equal(data.get('mss_academy_stance_v1:alice'),'{"done":[1],"left":true}');
s=p.countThrowVisit(p.countThrowVisit(s));assert.equal(p.countThrowVisit(s),s);assert.equal(p.rateThrowBlock(s,4,100),s);s=p.rateThrowBlock(s,3,100);assert.equal(s.draft.visits,0);assert.equal(s.sessions.length,0);
for(const r of [1,2]){for(let v=0;v<3;v++)s=p.countThrowVisit(s);s=p.rateThrowBlock(s,r,100);}
assert.equal(s.draft,null);assert.deepEqual(s.sessions[0].ratings,[3,1,2]);assert.match(p.throwPracticeAdvice(s.sessions[0].ratings),/fluidité/);assert(p.saveThrowPractice('alice',s,storage));assert.deepEqual(p.loadThrowPractice('alice',storage),s);
for(let i=0;i<15;i++){s=p.startThrowPractice(s,false,`later-${i}`);for(let b=0;b<3;b++){for(let v=0;v<3;v++)s=p.countThrowVisit(s);s=p.rateThrowBlock(s,3,200+i);}}
assert.deepEqual(grip.loadGripPractice('alice',storage),gripOld);assert.deepEqual(aim.loadAimPractice('alice',storage),aimOld);assert.equal(s.sessions.length,12);assert.equal(s.sessions[0].id,'later-14');assert.match(p.throwPracticeAdvice([3,3,3]),/réguliers/);assert.deepEqual(p.parseThrowPractice({draft:{id:'bad',left:false,ratings:[1,9],visits:2}}),p.emptyThrowPractice());assert.equal(p.saveThrowPractice('alice',s,{getItem(){return null},setItem(){throw Error('quota')}}),false);assert.deepEqual(p.loadThrowPractice('alice',{getItem(){throw Error('blocked')},setItem(){}}),p.emptyThrowPractice());data.set(p.throwPracticeKey('broken'),'{');assert.deepEqual(p.loadThrowPractice('broken',storage),p.emptyThrowPractice());
for(const f of ['AcademyThrowGuide.tsx','AcademyThrowPractice.tsx','TrainingAwenaAcademy.tsx'])transpile(resolve(root,dir+f));
const ui=readFileSync(resolve(root,dir+'TrainingAwenaAcademy.tsx'),'utf8');const workspace=readFileSync(resolve(root,dir+'AcademyTechniqueWorkspace.tsx'),'utf8');assert(ui.includes('<AcademyTechniqueWorkspace key={participantId || "guest"}'));assert(ui.includes('setTechniqueView(screen==="practice"?"practice":"guide")'));assert(ui.includes('TECHNIQUE · MON BILAN'));assert(ui.includes('initialView={techniqueView}'));assert(workspace.includes('id:"throw",label:"LANCER",Guide:AcademyThrowGuide'));assert(workspace.includes('initialView={overrides[id]?.view??initialView}'));
const guide=readFileSync(resolve(root,dir+'AcademyThrowGuide.tsx'),'utf8');for(const t of ['mss_academy_throw_v1:','!correct||!applied','throwImage(index)','historyOnly={view==="history"}'])assert(guide.includes(t));
assert.equal(g.throwMirror(1),true);assert.equal(g.throwMirror(3),false);assert.equal(g.throwMirror(4),false);assert.equal(g.throwMirror(5),true);
transpile(resolve(root,dir+'AcademyTechniqueIcons.tsx'));
console.log('PASS THROW P6: 6 leçons, 6 quiz, 6 illustrations, atelier 9 volées, reprise, bilan, stockage isolé, historique borné, syntaxe TSX et points d’entrée.');
