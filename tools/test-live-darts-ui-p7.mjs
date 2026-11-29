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
for(const f of ['SportLiveHub','DartsResultsExplorer','DartsPlayerDirectory','DartsOrganizationDirectory','DartsFollowing','DartsCoverageAudit','CompetitionDashboard','LiveUiP7'])compile(`src/sportsLive/${f}.tsx`);
assert.match(read('src/sportsLive/SportLiveHub.tsx'),/import DartsFollowing/);assert.match(read('src/sportsLive/DartsResultsExplorer.tsx'),/row\.competitionMeta\?\.logoUrl/);assert.match(read('src/sportsLive/liveP7.css'),/orientation:landscape/);console.log('PASS P7 — 22 locale tables, primary labels, source names, country and flag helpers, TSX, restored P6 wiring');
