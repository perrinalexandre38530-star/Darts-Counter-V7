import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
const require=createRequire(import.meta.url);
let ts;try{ts=require('typescript');}catch{ts=require(resolve(execFileSync('npm',['root','-g'],{encoding:'utf8'}).trim(),'typescript'));}
const root=resolve(import.meta.dirname,'..');
function transpile(file){const path=resolve(root,file);const result=ts.transpileModule(readFileSync(path,'utf8'),{fileName:path,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);return result.outputText;}
const dir='src/training/academy/';
const mod={exports:{}};new Function('module','exports',transpile(dir+'academyStancePracticeModel.ts'))(mod,mod.exports);
const {STANCE_BLOCKS,emptyStancePractice,startStancePractice,countStanceVisit,rateStanceBlock,saveStancePractice,loadStancePractice,parseStancePractice,stancePracticeAdvice,stancePracticeKey}=mod.exports;
const data=new Map();const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
const original='mss_academy_stance_v1:alice';data.set(original,JSON.stringify({done:[0,1,2],left:true}));
let s=startStancePractice(emptyStancePractice(),true,'first');assert.equal(s.draft.left,true);assert.equal(s.sessions.length,0);assert.equal(startStancePractice(s,false,'second'),s);assert.equal(rateStanceBlock(s,3,100),s);
s=countStanceVisit(s);assert(saveStancePractice('alice',s,storage));assert.deepEqual(loadStancePractice('alice',storage),s);assert.deepEqual(loadStancePractice('bob',storage),emptyStancePractice());
s=countStanceVisit(countStanceVisit(s));assert.equal(countStanceVisit(s),s);assert.equal(rateStanceBlock(s,4,100),s);s=rateStanceBlock(s,2,100);assert.deepEqual(s.draft.ratings,[2]);assert.equal(s.draft.visits,0);assert.equal(s.sessions.length,0);assert.equal(rateStanceBlock(s,2,100),s);
for(const rating of [1,3]){for(let i=0;i<3;i++)s=countStanceVisit(s);s=rateStanceBlock(s,rating,100);}
assert.equal(s.draft,null);assert.deepEqual(s.sessions[0].ratings,[2,1,3]);assert.equal(s.sessions[0].left,true);assert.equal(rateStanceBlock(s,3,100),s);assert.match(stancePracticeAdvice(s.sessions[0].ratings),/équilibre/);assert(saveStancePractice('alice',s,storage));assert.deepEqual(loadStancePractice('alice',storage),s);assert.deepEqual(JSON.parse(data.get(original)),{done:[0,1,2],left:true});
for(let n=0;n<20;n++){s=startStancePractice(s,false,`later-${n}`);for(let b=0;b<3;b++){for(let i=0;i<3;i++)s=countStanceVisit(s);s=rateStanceBlock(s,3,200+n);}}assert.equal(s.sessions.length,12);assert.equal(s.sessions[0].id,'later-19');assert.equal(s.sessions[11].id,'later-8');
assert.deepEqual(parseStancePractice({draft:{id:'bad',left:false,ratings:[1,2,3],visits:2},sessions:[null,{}, {id:'x',date:1,left:false,ratings:[1,2,9]}]}),emptyStancePractice());assert.deepEqual(parseStancePractice({sessions:[s.sessions[0],s.sessions[0]]}).sessions,[s.sessions[0]]);
assert.equal(saveStancePractice('alice',s,{getItem(){return null},setItem(){throw Error('QuotaExceededError')}}),false);assert.deepEqual(loadStancePractice('alice',{getItem(){throw Error('blocked')},setItem(){}}),emptyStancePractice());data.set(stancePracticeKey('broken'),'{');assert.deepEqual(loadStancePractice('broken',storage),emptyStancePractice());
assert.equal(STANCE_BLOCKS.length,3);for(const block of STANCE_BLOCKS)assert(block.image>=0&&block.image<8);
for(const file of ['AcademyStancePractice.tsx','AcademyStanceGuide.tsx','TrainingAwenaAcademy.tsx'])transpile(dir+file);
const ui=readFileSync(resolve(root,dir+'TrainingAwenaAcademy.tsx'),'utf8');const workspace=readFileSync(resolve(root,dir+'AcademyTechniqueWorkspace.tsx'),'utf8');assert(ui.includes('<AcademyTechniqueWorkspace key={participantId || "guest"}'));assert(ui.includes('setTechniqueView(screen==="practice"?"practice":"guide")'));assert(ui.includes('TECHNIQUE · MON BILAN'));assert(ui.includes('initialView={techniqueView}'));assert(workspace.includes('id:"stance",label:"POSTURE",Guide:AcademyStanceGuide'));assert(workspace.includes('initialView={overrides[id]?.view??initialView}'));
for(let i=1;i<=8;i++){const webp=readFileSync(resolve(root,`public/awena/academy/stance/${String(i).padStart(2,'0')}.webp`));assert.equal(webp.subarray(8,12).toString(),'WEBP');}
console.log('PASS STANCE P3 : 9 volées, 3 évaluations, reprise, isolation profils, historique borné, stockage indisponible, conservation P1/P2, syntaxe TSX, 8 WebP.');
