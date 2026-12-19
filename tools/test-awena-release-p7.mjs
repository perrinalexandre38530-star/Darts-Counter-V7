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
const g=load(resolve(root,dir+'academyRelease.ts'));
const p=load(resolve(root,dir+'academyReleasePracticeModel.ts'));
const stance=load(resolve(root,dir+'academyStancePracticeModel.ts'));
assert.equal(g.RELEASE_STEPS.length,6);assert.equal(new Set(g.RELEASE_STEPS.map(s=>s.title)).size,6);
for(const [i,s] of g.RELEASE_STEPS.entries()){assert(s.title&&s.alt&&s.lesson&&s.drill&&s.question&&s.explanation);assert.equal(s.options.length,3);assert.equal(new Set(s.options).size,3);assert(Number.isInteger(s.correct)&&s.correct>=0&&s.correct<3);const image=readFileSync(resolve(root,'public'+g.releaseImage(i)));assert.equal(image.subarray(8,12).toString(),'WEBP');}
assert.equal(p.RELEASE_BLOCKS.length,3);for(const b of p.RELEASE_BLOCKS)assert(b.image>=0&&b.image<g.RELEASE_STEPS.length);
const data=new Map();const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
const grip=load(resolve(root,dir+'academyGripPracticeModel.ts'));const gripOld=grip.startGripPractice(grip.emptyGripPractice(),true,'grip-draft');grip.saveGripPractice('alice',gripOld,storage);
const old=stance.startStancePractice(stance.emptyStancePractice(),false,'stance-draft');stance.saveStancePractice('alice',old,storage);data.set('mss_academy_stance_v1:alice','{"done":[1],"left":true}');
const previousThrow=load(resolve(root,dir+'academyThrowPracticeModel.ts'));const previousThrowState=previousThrow.startThrowPractice(previousThrow.emptyThrowPractice(),true,'previous-throw');previousThrow.saveThrowPractice('alice',previousThrowState,storage);
const aim=load(resolve(root,dir+'academyAimPracticeModel.ts'));const aimOld=aim.startAimPractice(aim.emptyAimPractice(),false,'aim-existing');aim.saveAimPractice('alice',aimOld,storage);
let s=p.startReleasePractice(p.emptyReleasePractice(),true,'release-draft');assert(s.draft.left);assert.equal(p.rateReleaseBlock(s,3,100),s);s=p.countReleaseVisit(s);assert(p.saveReleasePractice('alice',s,storage));assert.deepEqual(p.loadReleasePractice('alice',storage),s);assert.deepEqual(p.loadReleasePractice('bob',storage),p.emptyReleasePractice());assert.deepEqual(stance.loadStancePractice('alice',storage),old);assert.equal(data.get('mss_academy_stance_v1:alice'),'{"done":[1],"left":true}');
s=p.countReleaseVisit(p.countReleaseVisit(s));assert.equal(p.countReleaseVisit(s),s);assert.equal(p.rateReleaseBlock(s,4,100),s);s=p.rateReleaseBlock(s,3,100);assert.equal(s.draft.visits,0);assert.equal(s.sessions.length,0);
for(const r of [1,2]){for(let v=0;v<3;v++)s=p.countReleaseVisit(s);s=p.rateReleaseBlock(s,r,100);}
assert.equal(s.draft,null);assert.deepEqual(s.sessions[0].ratings,[3,1,2]);assert.match(p.releasePracticeAdvice(s.sessions[0].ratings),/libération/);assert(p.saveReleasePractice('alice',s,storage));assert.deepEqual(p.loadReleasePractice('alice',storage),s);
for(let i=0;i<15;i++){s=p.startReleasePractice(s,false,`later-${i}`);for(let b=0;b<3;b++){for(let v=0;v<3;v++)s=p.countReleaseVisit(s);s=p.rateReleaseBlock(s,3,200+i);}}
assert.deepEqual(grip.loadGripPractice('alice',storage),gripOld);assert.deepEqual(aim.loadAimPractice('alice',storage),aimOld);assert.deepEqual(previousThrow.loadThrowPractice('alice',storage),previousThrowState);assert.equal(s.sessions.length,12);assert.equal(s.sessions[0].id,'later-14');assert.match(p.releasePracticeAdvice([3,3,3]),/réguliers/);assert.deepEqual(p.parseReleasePractice({draft:{id:'bad',left:false,ratings:[1,9],visits:2}}),p.emptyReleasePractice());assert.equal(p.saveReleasePractice('alice',s,{getItem(){return null},setItem(){throw Error('quota')}}),false);assert.deepEqual(p.loadReleasePractice('alice',{getItem(){throw Error('blocked')},setItem(){}}),p.emptyReleasePractice());data.set(p.releasePracticeKey('broken'),'{');assert.deepEqual(p.loadReleasePractice('broken',storage),p.emptyReleasePractice());
for(const f of ['AcademyReleaseGuide.tsx','AcademyReleasePractice.tsx','TrainingAwenaAcademy.tsx'])transpile(resolve(root,dir+f));
const ui=readFileSync(resolve(root,dir+'TrainingAwenaAcademy.tsx'),'utf8');const workspace=readFileSync(resolve(root,dir+'AcademyTechniqueWorkspace.tsx'),'utf8');assert(ui.includes('<AcademyTechniqueWorkspace key={participantId || "guest"}'));assert(ui.includes('setTechniqueView(screen==="practice"?"practice":"guide")'));assert(ui.includes('TECHNIQUE · MON BILAN'));assert(ui.includes('initialView={techniqueView}'));assert(workspace.includes('id:"release",label:"LÂCHER",Guide:AcademyReleaseGuide'));assert(workspace.includes('initialView={overrides[id]?.view??initialView}'));
const guide=readFileSync(resolve(root,dir+'AcademyReleaseGuide.tsx'),'utf8');for(const t of ['mss_academy_release_v1:','!correct||!applied','releaseImage(index)','historyOnly={view==="history"}'])assert(guide.includes(t));
assert.equal(g.releaseMirror(1),true);assert.equal(g.releaseMirror(2),false);assert.equal(g.releaseMirror(3),true);assert.equal(g.releaseMirror(4),true);assert.equal(g.releaseMirror(5),false);
transpile(resolve(root,dir+'AcademyTechniqueIcons.tsx'));
console.log('PASS RELEASE P7: 6 leçons, 6 quiz, 6 illustrations, atelier 9 volées, reprise, bilan, stockage isolé, historique borné, syntaxe TSX et points d’entrée.');
