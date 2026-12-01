import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {buildFloatingStats,buildArchivedDoubleStats,readArchivedDoubleStats}=require('../src/lib/x01FloatingStats.ts');
const {buildArchivedX01ProMatchReport,readX01ProMatchReport}=require('../src/lib/x01ProMatchReport.ts');
const {projectProSample,proDefault}=require('../src/lib/x01ProLongitudinal.ts');
const {presentX01ProReport}=require('../src/lib/x01ProReportPresentation.ts');
const players=[{id:'A',name:'A',profileId:'a'},{id:'B',name:'B',profileId:'b'}];
const config={players,gameMode:'multi',startScore:501,inMode:'single',outMode:'double',legsPerSet:1,setsToWin:1};
let stamp=0;const visit=(playerId,hits,setNo=1,legInSet=1)=>{const ts=++stamp;return hits.map(([segment,multiplier])=>({playerId,segment,multiplier,source:'manual',setNo,legInSet,ts}));};
const ton=[[20,3],[20,3],[20,3]], finish=[[20,3],[19,3],[12,2]];
const raw=[...visit('A',ton),...visit('B',ton),...visit('A',ton),...visit('B',ton),...visit('A',finish)];
const state={status:'match_end',scores:{A:0,B:141},currentSet:1,currentLeg:1,setsWon:{A:1,B:0}};
const parse=d=>({segment:d.segment,multiplier:d.multiplier});
const model=(r=raw,s=state,c=config)=>buildFloatingStats(c,s,r,parse);
assert.equal(model().incomplete,false);
assert.equal(model([...raw,...visit('B',[[20,1],[20,1],[20,1]])],{...state,scores:{A:0,B:81}}).incomplete,true,'no duel darts after checkout');
assert.equal(model([...raw,...visit('B',ton,2,1)]).incomplete,true,'future leg rejected');
assert.equal(model(raw.slice(0,6),{...state,scores:{A:321,B:321}}).incomplete,true,'finished match must have checkout');
const next=visit('A',ton,2,1);assert.equal(model([...raw,...next,...visit('B',ton,1,1)],{...state,currentSet:2,status:'playing',scores:{A:321,B:501}}).incomplete,true,'no backwards leg');
const multi={...config,players:[...players,{id:'C',name:'C'}],multiFinishMode:'continue_ranking'};
const multiRaw=[...raw,...visit('B',finish)];assert.equal(model(multiRaw,{...state,scores:{A:0,B:0,C:501}},multi).incomplete,false,'continue ranking remains allowed');
const report=buildArchivedX01ProMatchReport(config,state,raw,parse);assert.ok(readX01ProMatchReport(JSON.parse(JSON.stringify(report))));
const broken=mutate=>{const r=structuredClone(report);mutate(r);assert.equal(readX01ProMatchReport(r),undefined);};
broken(r=>r.report.details[0].rows[0][0]={bad:1});broken(r=>r.report.details[0].rows[0].pop());broken(r=>r.report.players[0].metrics=[null]);broken(r=>r.report.highlight=null);broken(r=>r.report.configSummary=[{}]);broken(r=>r.incomplete='false');
const bad=buildArchivedX01ProMatchReport(config,{...state,scores:{A:1,B:141}},raw,parse);assert.equal(bad.report.players[0].metrics[0].value,'—');
const doubles=buildArchivedDoubleStats(config,state,raw,parse);assert.ok(readArchivedDoubleStats(JSON.parse(JSON.stringify(doubles))));
for(const mutate of [v=>v.players.push(v.players[0]),v=>v.players[0].targets.push(null),v=>v.players[0].rate=101,v=>v.players[0].successes=100,v=>v.players[0].targets[0].attempts++,v=>{v.incomplete=true;v.players[0].rate=100;}]){const v=structuredClone(doubles);mutate(v);assert.equal(readArchivedDoubleStats(v),undefined);}
const rec={id:'match',kind:'x01',status:'finished',createdAt:1700000000000,players,winnerId:'A',payload:{config,state,replayDarts:raw,setsWon:{A:1,B:0}}};
assert.equal(projectProSample(rec,'a',proDefault).sample.won,true);assert.equal(projectProSample({...rec,winnerId:'B'},'a',proDefault).sample.won,null);
const origin=structuredClone(report.report);origin.configSummary.push({label:'ORIGINE',value:'Replay historique vérifié'});assert.deepEqual(presentX01ProReport(origin,'en').configSummary.at(-1),{label:'ORIGIN',value:'Verified historical replay'});
// Load the real loader with in-memory History V4 fixtures, without IndexedDB.
const fakeHistory={listCanonicalHistoryV4:async()=>[
 {...rec,id:'bad',matchId:'same',createdAt:1700000000003}, {...rec,id:'good',matchId:'same',createdAt:1700000000002}, {...rec,id:'duplicate',matchId:'same',createdAt:1700000000001}, {...rec,id:'older',matchId:'older',createdAt:1700000000000}],getCanonicalHistoryV4:async id=>id==='bad'?{...rec,id:'bad',matchId:'same',payload:{...rec.payload,replayDarts:[{}]}}:{...rec,id,matchId:id==='older'?'older':'same'}};
const Module=require('node:module'),originalLoad=Module._load;
Module._load=function(spec,parent,...rest){if(parent?.filename.endsWith('x01ProLongitudinalLoader.ts')){if(spec==='./historyV4')return fakeHistory;if(spec==='./onlineStatsExclusions')return {isOnlineStatsExcluded:()=>false};}return originalLoad.call(this,spec,parent,...rest);};
let load;try{({loadProLongitudinal:load}=require('../src/lib/x01ProLongitudinalLoader.ts'));}finally{Module._load=originalLoad;}
let progress=[];const loaded=await load('a',proDefault,new AbortController().signal,(n,t)=>progress.push([n,t]));assert.equal(loaded.rows.length,2);assert.equal(loaded.incomplete,1);assert.equal(loaded.scanned,4);assert.deepEqual(progress.at(-1),[4,4]);
// Regression: MatchLegDetails must call hooks before the empty-state return.
const end=fs.readFileSync('src/pages/X01End.tsx','utf8');const details=end.slice(end.indexOf('function MatchLegDetails'),end.indexOf('const pill =',end.indexOf('function MatchLegDetails')));assert.ok(details.indexOf('React.useEffect')<details.indexOf('if (!breakdown.length)'));assert.ok(details.indexOf('React.useMemo')<details.indexOf('if (!breakdown.length)'));
for(const file of ['src/lib/x01FloatingStats.ts','src/lib/x01ProMatchReport.ts','src/lib/x01ProLongitudinal.ts','src/lib/x01ProLongitudinalLoader.ts','src/lib/x01ProReportPresentation.ts','src/pages/X01End.tsx']){const sf=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);assert.equal(sf.parseDiagnostics.length,0,file);}
// Compare every mathematically possible 3-dart checkout with the actual assistant.
const {getAdaptiveCheckoutSuggestionV3}=require('../src/lib/x01v3/x01CheckoutV3.ts');
const {isX01Finishable}=require('../src/lib/x01FloatingStats.ts');
for(const mode of ['single','simple','double','master'])for(let score=0;score<=181;score++){
  const suggestion=getAdaptiveCheckoutSuggestionV3({score,dartsLeft:3,outMode:mode});
  assert.equal(!!suggestion,isX01Finishable(score,mode),`${mode}: ${score}`);
  if(suggestion){assert.equal(suggestion.total,score);assert.equal(suggestion.darts.reduce((n,d)=>n+d.segment*d.multiplier,0),score);assert.ok(suggestion.darts.length<=3);}
}
assert.equal(getAdaptiveCheckoutSuggestionV3({score:40,dartsLeft:0,outMode:'double'}),null);
assert.equal(getAdaptiveCheckoutSuggestionV3({score:1,dartsLeft:1,outMode:'single'}).darts[0].multiplier,1);
assert.equal(getAdaptiveCheckoutSuggestionV3({score:180,dartsLeft:3,outMode:'master'}).darts.length,3);
console.log('R18: replay boundaries, ranking, archive validation, contradictory winner, deduplication and recovery, English origin, stable React hook order, syntax — OK');
