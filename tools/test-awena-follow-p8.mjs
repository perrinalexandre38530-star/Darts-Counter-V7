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
const g=load(resolve(root,dir+'academyFollow.ts'));
const p=load(resolve(root,dir+'academyFollowPracticeModel.ts'));
const stance=load(resolve(root,dir+'academyStancePracticeModel.ts'));
assert.equal(g.FOLLOW_STEPS.length,6);assert.equal(new Set(g.FOLLOW_STEPS.map(s=>s.title)).size,6);
for(const [i,s] of g.FOLLOW_STEPS.entries()){assert(s.title&&s.alt&&s.lesson&&s.drill&&s.question&&s.explanation);assert.equal(s.options.length,3);assert.equal(new Set(s.options).size,3);assert(Number.isInteger(s.correct)&&s.correct>=0&&s.correct<3);const image=readFileSync(resolve(root,'public'+g.followImage(i)));assert.equal(image.subarray(8,12).toString(),'WEBP');}
assert.equal(p.FOLLOW_BLOCKS.length,3);for(const b of p.FOLLOW_BLOCKS)assert(b.image>=0&&b.image<g.FOLLOW_STEPS.length);
const data=new Map();const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
const grip=load(resolve(root,dir+'academyGripPracticeModel.ts'));const gripOld=grip.startGripPractice(grip.emptyGripPractice(),true,'grip-draft');grip.saveGripPractice('alice',gripOld,storage);
const old=stance.startStancePractice(stance.emptyStancePractice(),false,'stance-draft');stance.saveStancePractice('alice',old,storage);data.set('mss_academy_stance_v1:alice','{"done":[1],"left":true}');
const previousThrow=load(resolve(root,dir+'academyThrowPracticeModel.ts'));const previousThrowState=previousThrow.startThrowPractice(previousThrow.emptyThrowPractice(),true,'previous-throw');previousThrow.saveThrowPractice('alice',previousThrowState,storage);
const aim=load(resolve(root,dir+'academyAimPracticeModel.ts'));const aimOld=aim.startAimPractice(aim.emptyAimPractice(),false,'aim-existing');aim.saveAimPractice('alice',aimOld,storage);
const release=load(resolve(root,dir+'academyReleasePracticeModel.ts'));const oldRelease=release.startReleasePractice(release.emptyReleasePractice(),false,'release-existing');release.saveReleasePractice('alice',oldRelease,storage);
let s=p.startFollowPractice(p.emptyFollowPractice(),true,'follow-draft');assert(s.draft.left);assert.equal(p.rateFollowBlock(s,3,100),s);s=p.countFollowVisit(s);assert(p.saveFollowPractice('alice',s,storage));assert.deepEqual(p.loadFollowPractice('alice',storage),s);assert.deepEqual(p.loadFollowPractice('bob',storage),p.emptyFollowPractice());assert.deepEqual(stance.loadStancePractice('alice',storage),old);assert.equal(data.get('mss_academy_stance_v1:alice'),'{"done":[1],"left":true}');
s=p.countFollowVisit(p.countFollowVisit(s));assert.equal(p.countFollowVisit(s),s);assert.equal(p.rateFollowBlock(s,4,100),s);s=p.rateFollowBlock(s,3,100);assert.equal(s.draft.visits,0);assert.equal(s.sessions.length,0);
for(const r of [1,2]){for(let v=0;v<3;v++)s=p.countFollowVisit(s);s=p.rateFollowBlock(s,r,100);}
assert.equal(s.draft,null);assert.deepEqual(s.sessions[0].ratings,[3,1,2]);assert.match(p.followPracticeAdvice(s.sessions[0].ratings),/relâchement/);assert(p.saveFollowPractice('alice',s,storage));assert.deepEqual(p.loadFollowPractice('alice',storage),s);
for(let i=0;i<15;i++){s=p.startFollowPractice(s,false,`later-${i}`);for(let b=0;b<3;b++){for(let v=0;v<3;v++)s=p.countFollowVisit(s);s=p.rateFollowBlock(s,3,200+i);}}
assert.deepEqual(grip.loadGripPractice('alice',storage),gripOld);assert.deepEqual(aim.loadAimPractice('alice',storage),aimOld);assert.deepEqual(previousThrow.loadThrowPractice('alice',storage),previousThrowState);assert.deepEqual(release.loadReleasePractice('alice',storage),oldRelease);assert.equal(s.sessions.length,12);assert.equal(s.sessions[0].id,'later-14');assert.match(p.followPracticeAdvice([3,3,3]),/réguliers/);assert.deepEqual(p.parseFollowPractice({draft:{id:'bad',left:false,ratings:[1,9],visits:2}}),p.emptyFollowPractice());assert.equal(p.saveFollowPractice('alice',s,{getItem(){return null},setItem(){throw Error('quota')}}),false);assert.deepEqual(p.loadFollowPractice('alice',{getItem(){throw Error('blocked')},setItem(){}}),p.emptyFollowPractice());data.set(p.followPracticeKey('broken'),'{');assert.deepEqual(p.loadFollowPractice('broken',storage),p.emptyFollowPractice());
for(const f of ['AcademyFollowGuide.tsx','AcademyFollowPractice.tsx','TrainingAwenaAcademy.tsx'])transpile(resolve(root,dir+f));
const ui=readFileSync(resolve(root,dir+'TrainingAwenaAcademy.tsx'),'utf8');const workspace=readFileSync(resolve(root,dir+'AcademyTechniqueWorkspace.tsx'),'utf8');assert(ui.includes('<AcademyTechniqueWorkspace key={participantId || "guest"}'));assert(ui.includes('setTechniqueView(screen==="practice"?"practice":"guide")'));assert(ui.includes('TECHNIQUE · MON BILAN'));assert(ui.includes('initialView={techniqueView}'));assert(workspace.includes('id:"follow",label:"SUIVI",Guide:AcademyFollowGuide'));assert(workspace.includes('initialView={overrides[id]?.view??initialView}'));
const guide=readFileSync(resolve(root,dir+'AcademyFollowGuide.tsx'),'utf8');for(const t of ['mss_academy_follow_v1:','!correct||!applied','followImage(index)','historyOnly={view==="history"}'])assert(guide.includes(t));
assert.equal(g.followMirror(1),true);assert.equal(g.followMirror(2),true);assert.equal(g.followMirror(3),false);assert.equal(g.followMirror(4),true);assert.equal(g.followMirror(5),true);
transpile(resolve(root,dir+'AcademyTechniqueIcons.tsx'));
console.log('PASS FOLLOW P8: 6 leçons, 6 quiz, 6 illustrations, atelier 9 volées, reprise, bilan, stockage isolé, historique borné, syntaxe TSX et points d’entrée.');
