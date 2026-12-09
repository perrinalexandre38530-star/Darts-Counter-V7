import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const require=createRequire(import.meta.url);
const ts=(()=>{try{return require('typescript');}catch{return require(path.join(execFileSync(process.platform==='win32'?'npm.cmd':'npm',['root','-g'],{encoding:'utf8'}).trim(),'typescript'));}})();
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');
function compile(f){const r=ts.transpileModule(read(f),{fileName:f,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}});assert.equal(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,f);return r.outputText;}
const m={exports:{}};new Function('module','exports',compile('src/sportsLive/liveUiP7.ts'))(m,m.exports);
const {liveLabel,hasLiveLabel,liveFlag,liveCountry,LIVE_UI_LANGUAGES,LIVE_UI_KEYS}=m.exports;
const expected='fr en es de it pt nl pl ro sr hr da no sv is cs tr ru ar hi zh ja'.split(' ');
assert.deepEqual([...LIVE_UI_LANGUAGES].sort(),expected.sort());
for(const lang of expected)for(const key of LIVE_UI_KEYS){assert.ok(hasLiveLabel(key));assert.ok(liveLabel(lang,key).trim());if(lang!=='fr')assert.notEqual(liveLabel(lang,'Effacer les filtres'),'Effacer les filtres');}
assert.equal(liveLabel('en','RÉSULTATS'),'RESULTS');assert.equal(liveLabel('de','Répertoire'),'Verzeichnis');assert.equal(liveLabel('ja','Couverture'),'網羅状況');assert.equal(liveLabel('en','↻ ACTUALISER'),'↻ REFRESH');assert.equal(liveLabel('fr','Direct'),'Direct');assert.equal(liveLabel('en','DartConnect'),'DartConnect');assert.equal(liveFlag('FR'),'🇫🇷');assert.equal(liveFlag(''), '');assert.equal(liveCountry('en','FR'),'France');
for(const f of ['SportLiveHub','DartsResultsExplorer','DartsPlayerDirectory','DartsOrganizationDirectory','DartsFollowing','DartsCoverageAudit','CompetitionDashboard','liveUiHooksP7'])compile(`src/sportsLive/${f}.tsx`);
assert.match(read('src/sportsLive/SportLiveHub.tsx'),/import DartsFollowing/);assert.match(read('src/sportsLive/DartsResultsExplorer.tsx'),/row\.competitionMeta\?\.logoUrl/);assert.match(read('src/sportsLive/liveP7.css'),/orientation:landscape/);console.log('PASS P7 — 22 locale tables, primary labels, source names, country and flag helpers, TSX, restored P6 wiring');

// Windows/Vite regression: a .ts label module must never shadow the React hook.
const liveDir=path.resolve('src/sportsLive');
const files=fs.readdirSync(liveDir);
const byLower=new Map(files.map(f=>[f.toLowerCase(),f]));
const ciHost={...ts.sys, useCaseSensitiveFileNames:false, fileExists(f){
  if(path.dirname(path.resolve(f)).toLowerCase()===liveDir.toLowerCase())return byLower.has(path.basename(f).toLowerCase());
  return ts.sys.fileExists(f);
}};
const opts={moduleResolution:ts.ModuleResolutionKind.Bundler,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX};
const resolve=(file,spec,host)=>ts.resolveModuleName(spec,path.join(liveDir,file),opts,host).resolvedModule?.resolvedFileName;
let hookImports=0;
for(const file of files.filter(f=>f.endsWith('.tsx'))){
 const ast=ts.createSourceFile(file,read('src/sportsLive/'+file),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 for(const decl of ast.statements){
  if(!ts.isImportDeclaration(decl)||!ts.isStringLiteral(decl.moduleSpecifier))continue;
  const named=decl.importClause?.namedBindings;
  if(!named||!ts.isNamedImports(named))continue;
  const names=named.elements.map(x=>(x.propertyName||x.name).text);
  if(!names.includes('useLiveUi'))continue;
  hookImports++;
  assert.equal(decl.moduleSpecifier.text,'./liveUiHooksP7',file);
  for(const host of [ts.sys,ciHost])assert.equal(path.basename(resolve(file,decl.moduleSpecifier.text,host)||''),'liveUiHooksP7.tsx',file);
 }
}
assert.equal(hookImports,7,'all seven production hook imports');
const hookAst=ts.createSourceFile('liveUiHooksP7.tsx',read('src/sportsLive/liveUiHooksP7.tsx'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
assert.ok(hookAst.statements.some(x=>ts.isFunctionDeclaration(x)&&x.name?.text==='useLiveUi'&&x.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword)));
for(const host of [ts.sys,ciHost])assert.equal(path.basename(resolve('liveUiHooksP7.tsx','./liveUiP7',host)||''),'liveUiP7.ts');
console.log('PASS Live UI — 7 imports du hook, résolution normale et insensible à la casse, export useLiveUi');
