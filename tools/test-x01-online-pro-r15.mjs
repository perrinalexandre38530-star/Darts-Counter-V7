import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
const require=createRequire(import.meta.url),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const {canQualifyOnlineX01Draft,normalizeOnlineX01Replay,isX01OnlineRecord}=require('../src/lib/x01OnlinePro.ts');
const {buildFloatingStats,summarizeDoubleAttempts,getDraftDoubleCandidates}=require('../src/lib/x01FloatingStats.ts');
const {recoverX01ProReports}=require('../src/lib/x01ProArchiveRecovery.ts');
const {projectProSample,proDefault}=require('../src/lib/x01ProLongitudinal.ts');
assert.equal(canQualifyOnlineX01Draft(true,true,'A','A'),true);
assert.equal(canQualifyOnlineX01Draft(true,false,'A','A'),false);
assert.equal(canQualifyOnlineX01Draft(true,true,'A','B'),false);
assert.equal(canQualifyOnlineX01Draft(true,true,'',''),false);
assert.equal(canQualifyOnlineX01Draft(false,false,'',''),true);
const players=[{id:'A',name:'Alice',profileId:'P1'},{id:'B',name:'Bob',profileId:'P2'}];
const config={players,startScore:301,inMode:'single',outMode:'double',gameMode:'multi',legsPerSet:1,setsToWin:1,online:true};
let seq=0;
const visit=(pid,hits)=>{const ts=++seq;return hits.map(([segment,multiplier,x01DoubleIntent])=>({playerId:pid,segment,multiplier,x01DoubleIntent,source:'manual',setNo:1,legInSet:1,ts}));};
const raw=[...visit('A',[[20,3],[20,3],[20,3]]),...visit('B',[[20,1],[20,1],[20,1]]),...visit('A',[[20,3],[20,1],[1,1]]),...visit('B',[[20,1],[20,1],[20,1]]),...visit('A',[[0,0,true],[20,2,true]])];
const remote=normalizeOnlineX01Replay(JSON.parse(JSON.stringify(raw)),raw.length,['A','B']);
assert.ok(remote);assert.equal(remote.at(-2).x01DoubleIntent,true);assert.equal(remote.at(-2).multiplier,0);assert.equal(remote.at(-2).ts,raw.at(-2).ts);
const state={status:'match_end',scores:{A:0,B:181},currentSet:1,currentLeg:1,setsWon:{A:1,B:0}};
const model=buildFloatingStats(config,state,remote,d=>({segment:d.segment,multiplier:d.multiplier}));
assert.equal(model.incomplete,false);
const stats=summarizeDoubleAttempts(model.legs.flatMap(l=>l.visits).filter(v=>v.playerId==='A'),config.outMode);
assert.equal(stats.attempts,2);assert.equal(stats.successes,1);assert.equal(stats.rate,50);
const record={id:'online-1',kind:'x01',status:'finished',createdAt:1795900000000,players,winnerId:'A',online:true,x01Variant:'multi',payload:{config,state,replayDarts:remote,setsWon:{A:1,B:0}}};
const saved=JSON.stringify(record); const report=recoverX01ProReports(record);
assert.ok(report.report);assert.equal(report.report.report.configSummary.find(m=>m.label==='SOURCE').value,'ONLINE');
assert.equal(JSON.stringify(record),saved);
assert.equal(projectProSample(record,'P1',{...proDefault,startScore:301,scope:'online'}).sample.doubleAttempts,2);
assert.equal(projectProSample(record,'P1',{...proDefault,startScore:301,scope:'local'}).reason,'incompatible');
const missing=structuredClone(record);delete missing.payload.replayDarts.at(-2).x01DoubleIntent;
assert.equal(recoverX01ProReports(missing).doubles.players[0].rate,null);
const marked=normalizeOnlineX01Replay([{v:20,m:1,p:'A',x01DoubleIntent:false}],1,['A']);assert.equal(marked[0].x01DoubleIntent,false);
for(const extras of [{autoFilled:true},{missingAsMiss:true},{source:'visit_score'},{x01DoubleIntent:'true'}]){
  const row=normalizeOnlineX01Replay([{segment:0,multiplier:1,playerId:'A',x01DoubleIntent:true,...extras}],1,['A']);assert.equal(row[0].x01DoubleIntent,undefined);
}
for(const bad of [{segment:21,multiplier:1,playerId:'A'},{segment:25,multiplier:3,playerId:'A'},{segment:20,multiplier:0,playerId:'A'},{segment:20,multiplier:1,playerId:'C'},{segment:20,multiplier:1,playerId:'A',pid:'B'},null])assert.equal(normalizeOnlineX01Replay([...raw,bad],raw.length+1,['A','B']),null);
assert.equal(normalizeOnlineX01Replay(raw,raw.length+1,['A','B']),null);
assert.equal(isX01OnlineRecord({online:false,onlineMode:'x01'}),false);assert.equal(isX01OnlineRecord({payload:{config:{online:true}}}),true);
assert.equal(getDraftDoubleCandidates([{v:0,mult:1,x01DoubleIntent:true},{v:20,mult:2}],40,'double',config)[0].intent,true);
const source=fs.readFileSync('src/pages/X01PlayV3.tsx','utf8');
assert.ok(source.includes('canQualifyOnlineX01Draft(effectiveOnline, onlineCanScore, onlineActivePlayerId, String(pid))'));
assert.ok(source.includes('normalizeOnlineX01Replay(remoteDarts, remoteCount'));
assert.ok(source.includes('!effectiveOnline && state.status !== "match_end" ? (rawIndex, intent)'));
assert.ok(source.includes('getCurrentEngineState()?.status === "match_end" ? "ended" : "started"'));
for(const file of ['src/lib/x01OnlinePro.ts','src/lib/x01ProMatchReport.ts','src/lib/x01ProLongitudinal.ts','src/lib/x01ProArchiveRecovery.ts','src/pages/X01PlayV3.tsx']){
 const sf=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);assert.equal(sf.parseDiagnostics.length,0,file);
 for(const st of sf.statements){if(!ts.isImportDeclaration(st)||!ts.isStringLiteral(st.moduleSpecifier)||!st.moduleSpecifier.text.includes('x01OnlinePro'))continue;const base=path.resolve(path.dirname(file),st.moduleSpecifier.text);assert.ok(fs.existsSync(base+'.ts'));}
}
console.log('X01 R15: turn ownership, JSON round-trip, unknown/false preservation, malformed snapshot rejection, report source, Online legacy duel, cohort separation — OK');
