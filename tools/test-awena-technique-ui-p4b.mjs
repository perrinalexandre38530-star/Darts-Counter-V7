// Standalone regression test; run from project root with Node 22 + TypeScript.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
const require=createRequire(import.meta.url);
let ts;try{ts=require('typescript');}catch{ts=require(resolve(execFileSync('npm',['root','-g'],{encoding:'utf8'}).trim(),'typescript'));}
const root=resolve(import.meta.dirname,'..');
const dir='src/training/academy/';
const read=f=>readFileSync(resolve(root,dir+f),'utf8');
for(const mode of ['Grip','Stance']){
 const guide=read(`Academy${mode}Guide.tsx`),practice=read(`Academy${mode}Practice.tsx`);
 assert(!guide.includes('<figcaption>'));assert(!guide.includes('Illustration 3D MSS'));
 for(const token of ['mssTechniqueNav','mssTechniqueActions','mssTechniqueDetail','!correct||!applied','historyOnly={view==="history"}','onHistory={()=>changeView("history")}'])assert(guide.includes(token),`${mode}: ${token}`);
 for(const detail of ['steps','exercise','quiz','settings'])assert(guide.includes(`detail==="${detail}"`));
 assert(practice.includes('onHistory?.()'));assert(practice.includes('{historyOnly&&'));assert(!practice.includes('(historyOnly||!draft)'));
}
const css=read('academyStance.css');assert(css.includes('.mssAcademyFloatingBackdrop.mssTechniqueBackdrop{z-index:30080'));assert(css.includes('.mssTechniqueLesson figure img'));assert(css.includes('object-fit:contain'));
const ui=read('TrainingAwenaAcademy.tsx');assert(ui.includes('<AcademyFloatingPanel technique title="GRIP'));assert(ui.includes('<AcademyFloatingPanel technique title="STANCE'));
for(const f of ['AcademyGripGuide.tsx','AcademyStanceGuide.tsx','AcademyTechniqueIcons.tsx','AcademyGripPractice.tsx','AcademyStancePractice.tsx','TrainingAwenaAcademy.tsx']){
 const r=ts.transpileModule(read(f),{fileName:f,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});
 assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,f);
}
console.log('PASS P4B technique UI : navigation, sous-vues, validation, bilan, légendes supprimées, portail au-dessus de TopNav, syntaxe TSX.');
