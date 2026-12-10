const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {projectLinkedPlayers}=require('../src/lib/tournaments/playerLinkMapping.ts');
const {parseNativeMatchPack,readSavedX01Score}=require('../src/lib/tournaments/nativeMatchImport.ts');
const {x01LinkedSummary}=require('../src/lib/tournaments/linkedX01Summary.ts');
const {assertRelinkScore}=require('../src/lib/tournaments/relinkPolicy.ts');
for(const filename of process.argv.slice(2)){
 const raw=fs.readFileSync(filename,'utf8'),source=parseNativeMatchPack(raw),before=JSON.stringify(source),[a,b]=source.players.map(p=>p.id);
 const mapped=projectLinkedPlayers(source,a,b,'local-A','local-B','Autre nom A','Autre nom B');
 assert.equal(mapped.id,source.id);assert.equal(JSON.stringify(source),before);
 const sc=readSavedX01Score(mapped,'local-A','local-B','sets',3);assert.equal(sc.scoreA,2);assert.equal(sc.scoreB,0);assert.equal(sc.winnerId,'local-A');
 assertRelinkScore({status:'done',winnerId:'local-A',scoreA:2,scoreB:0},sc);
 const summary=x01LinkedSummary(mapped);assert.equal(summary.legs.length,2);assert.equal(summary.visitsHistoryByPlayer['local-A'].length,30);assert.equal(summary.visitsHistoryByPlayer['local-B'].length,29);
 assert.equal(summary.legs[0].winnerId,'local-A');assert.equal(summary.legs[1].winnerId,'local-A');
 const reversed=projectLinkedPlayers(source,b,a,'local-A','local-B','Autre nom A','Autre nom B');const rs=readSavedX01Score(reversed,'local-A','local-B','sets',3);assert.equal(rs.scoreA,0);assert.equal(rs.scoreB,2);assert.equal(rs.winnerId,'local-B');
 assert.throws(()=>assertRelinkScore({status:'done',winnerId:'local-A',scoreA:2,scoreB:0},rs));
 assert.throws(()=>projectLinkedPlayers(source,a,a,'local-A','local-B','A','B'));
 console.log('OK fichier réel : '+filename+' · 2–0, 59 volées, correspondance inversée, original inchangé');
}
const src=fs.readFileSync(require('node:path').join(__dirname,'../src/pages/TournamentView.tsx'),'utf8');const d=ts.transpileModule(src,{reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).diagnostics;assert.equal(d.filter(x=>x.category===ts.DiagnosticCategory.Error).length,0);
assert(src.includes('!attachConfirmed || sourcePlayers.length!==2'));assert(src.includes('playerMapping:fixtureMapping'));assert(src.includes('Nom dans la partie : ${alias}'));assert(src.includes('await History.upsert(attachImported)'));console.log('OK P53.2 garde-fous UI / syntaxe TSX');
