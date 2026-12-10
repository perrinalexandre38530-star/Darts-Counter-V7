const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {canLinkFixture,blockedHistoryIds,assertRelinkScore,replaceFixtureHistoryLinks}=require('../src/lib/tournaments/relinkPolicy.ts');
const {parseNativeMatchPack,readSavedX01Score}=require('../src/lib/tournaments/nativeMatchImport.ts');
const {x01LinkedSummary}=require('../src/lib/tournaments/linkedX01Summary.ts');
const old='manual-tour_61-linked_original-1796899727769';
const target={id:'fixture',status:'done',winnerId:'a',scoreA:2,scoreB:0,historyMatchId:old};
assert(canLinkFixture(target));assert(canLinkFixture({status:'pending'}));assert(!canLinkFixture({status:'playing'}));assert(!canLinkFixture({...target,resultData:{meta:{matchConnectSharedClaim:'reserved'}}}));
assert.doesNotThrow(()=>assertRelinkScore(target,{winnerId:'a',scoreA:2,scoreB:0}));assert.throws(()=>assertRelinkScore(target,{winnerId:'b',scoreA:0,scoreB:2}));
const links=[{historyMatchId:'original'},{historyMatchId:'other'}];
assert(!blockedHistoryIds([target],links,target).has('original'));assert(blockedHistoryIds([target,{id:'otherFixture',historyMatchId:'original'}],links,target).has('original'));assert(blockedHistoryIds([target],links,target).has('other'));
assert.deepEqual(replaceFixtureHistoryLinks(links,[target],target,{historyMatchId:'new'}).map(x=>x.historyMatchId),['other','new']);
assert.equal(replaceFixtureHistoryLinks(links,[target],target,{historyMatchId:'original'}).filter(x=>x.historyMatchId==='original').length,1);
if(process.argv[2]){const r=parseNativeMatchPack(fs.readFileSync(process.argv[2],'utf8'));const [a,b]=r.players.map(p=>p.id);const sc=readSavedX01Score(r,a,b,'sets',3);assert.equal(sc.scoreA,2);assert.equal(sc.scoreB,0);assertRelinkScore({...target,winnerId:a},sc);const s=x01LinkedSummary(r);assert.equal(s.legs.length,2);assert.equal(s.legs.reduce((n,l)=>n+l.visits.length,0),59);console.log('JSON original : 2–0, 59 volées');}
const src=fs.readFileSync(require('node:path').join(__dirname,'../src/pages/TournamentView.tsx'),'utf8');const d=ts.transpileModule(src,{reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).diagnostics;assert.equal(d.filter(x=>x.category===ts.DiagnosticCategory.Error).length,0);console.log('P53.1 policy + TSX OK');
