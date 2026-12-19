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
const p=load(resolve(root,dir+'academyTechniqueProgramModel.ts'));
const data=new Map();const storage={getItem:k=>data.get(k)??null};
let r=p.readTechniqueProgram('a',storage);assert.equal(r.total,38);assert.equal(r.done,0);assert.equal(r.rows.length,6);assert.equal(r.rows[0].rating,null);
data.set('mss_academy_stance_v1:a',JSON.stringify({done:[0,0,1,-1,99]}));
data.set('mss_academy_grip_practice_v1:a',JSON.stringify({sessions:[{id:'one',date:10,left:false,ratings:[1,2,3]},{id:'two',date:5,left:false,ratings:[1,1,1]}]}));
data.set('mss_academy_follow_practice_v1:a',JSON.stringify({draft:{id:'draft',left:false,ratings:[],visits:2}}));
r=p.readTechniqueProgram('a',storage);assert.equal(r.done,2);assert.equal(r.sessions,2);assert.equal(r.rows[1].rating,2);assert.equal(r.rows[1].trend,1);assert.equal(r.priority[0].id,'follow');assert.equal(p.readTechniqueProgram('b',storage).done,0);assert.equal(p.readTechniqueProgram('b',storage).sessions,0);assert(p.readTechniqueProgram('a',{getItem(){throw Error('blocked')}}).unavailable);data.set('mss_academy_stance_v1:a','{');assert(p.readTechniqueProgram('a',storage).unavailable);
for(const f of ['AcademyTechniqueProgram.tsx','AcademyTechniqueWorkspace.tsx'])transpile(resolve(root,dir+f));
console.log('PASS P9: aggregation, priority, trend, isolation, corrupted storage, syntax');
