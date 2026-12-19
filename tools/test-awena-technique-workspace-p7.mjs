import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
const require=createRequire(import.meta.url);let ts;try{ts=require('typescript');}catch{ts=require(resolve(execFileSync('npm',['root','-g'],{encoding:'utf8'}).trim(),'typescript'));}
const root=resolve(import.meta.dirname,'..');const dir='src/training/academy/';
const read=name=>readFileSync(resolve(root,dir+name),'utf8');
const ui=read('TrainingAwenaAcademy.tsx'), workspace=read('AcademyTechniqueWorkspace.tsx'),css=read('academyStance.css');
for(const file of ['TrainingAwenaAcademy.tsx','AcademyTechniqueWorkspace.tsx','AcademyTechniqueIcons.tsx','AcademyAimGuide.tsx','AcademyThrowGuide.tsx','AcademyReleaseGuide.tsx','AcademyReleasePractice.tsx','academyRelease.ts','academyReleasePracticeModel.ts','academyAim.ts','academyThrow.ts']){const result=ts.transpileModule(read(file),{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}});assert.equal(result.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);}
assert.equal((ui.match(/<AcademyTechniqueWorkspace /g)||[]).length,1);assert.equal((ui.match(/<span>TECHNIQUE<\/span>/g)||[]).length,1);assert(ui.includes('<span>CATALOGUE</span>'));assert(!/set(?:Stance|Grip|Aim|Throw)View/.test(ui));assert(!/floatingPanel === "(?:stance|grip|aim|throw)"/.test(ui));
for(const [id,label] of [['stance','POSTURE'],['grip','GRIP'],['aim','VISÉE'],['throw','LANCER'],['release','LÂCHER']])assert(workspace.includes(`id:"${id}",label:"${label}"`));
for(const token of ['role="tablist"','role="tabpanel"','aria-selected','ArrowRight','ArrowLeft','visited.includes(id)','hidden={id!==active}','onTabChange()'])assert(workspace.includes(token),token);
assert(css.includes('.mssTechniqueTabPanel[hidden]{display:none!important}'));assert(css.includes('grid-template-columns:repeat(2,minmax(0,1fr))!important'));
for(const file of ['academyAim.ts','academyThrow.ts','academyRelease.ts'])assert(!read(file).includes('.svg'));
for(const path of ['aim/eye','aim/target','throw/elbow','throw/forearm','throw/rhythm','release/advance','release/follow']){const b=readFileSync(resolve(root,'public/awena/academy',path+'.webp'));assert.equal(b.subarray(8,12).toString(),'WEBP');assert(b.length>10000);}
console.log('PASS workspace P7: entrée unique, cinq onglets, accès atelier/bilan, ressources WebP et syntaxe.');
