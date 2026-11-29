import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {saveTrainingArcadeDraft,loadTrainingArcadeDraft,clearTrainingArcadeDraft} from '../src/training/profile/trainingArcadeDraft.ts';
import {challengeRulesFingerprint,summarizeComparableChallengeSessions} from '../src/training/profile/trainingChallengeCoach.ts';
import {CHAIN_ID,evaluateChains} from '../src/lib/challengeChains.ts';
// Exercise the actual detailed-session writer, isolating only network/event adapters.
const stubs={
 '../sync/trainingEventStore':'export function saveTrainingEvent(e){globalThis.testEvents.push(e)}',
 '../sync/trainingNormalize':'export function normalizeTrainingMetrics(mode,darts,score,meta){return {score,durationMs:0,meta}}',
 '../sync/trainingSyncNow':'export async function trainingSyncNowBestEffort(){}',
 '../sync/trainingGoalSync':'export async function syncGoalSessions(){}',
};
const hooks=registerHooks({resolve(specifier,context,next){if(context.parentURL?.endsWith('/trainingStatsHub.ts')&&Object.hasOwn(stubs,specifier))return {url:'data:text/javascript,'+encodeURIComponent(stubs[specifier]),shortCircuit:true};return next(specifier,context)}});
const {recordTrainingDetailedSession,getTrainingDetailedSessions}=await import('../src/training/stats/trainingStatsHub.ts');
const storage=new Map();let failDetail=false;
globalThis.testEvents=[];
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>storage.get(k)??null,setItem(k,v){if(failDetail&&k==='dc_training_sessions_v3')throw new Error('quota');storage.set(k,v)}}});
globalThis.window=new EventTarget();
const config={catalogChallengeId:CHAIN_ID,chainVariant:'hybrid',chainFormat:'free',chainEnded:true,trainingOrigin:'training_lab',trainingCatalogPresetId:'chain'};
const hits=Array.from({length:12},()=>({pid:'p',zone:'T',segment:20}));
const draft={participantId:'p',presetId:'chain',sessionId:'stable-id',createdAt:10,savedAt:20,hits,config};
const row={id:'stable-id-training-p',modeId:'training_challenges',participantId:'p',participantType:'player',startedAt:10,endedAt:20,durationMs:10,darts:12,hits:12,misses:0,points:12,accuracyPct:100,success:true,config,metrics:{trainingPerformancePct:100},telemetry:{hits}};
try {
 assert.equal(saveTrainingArcadeDraft(draft),true);
 failDetail=true;
 assert.throws(()=>recordTrainingDetailedSession(row,{requireDurableSave:true}),/stockage local/);
 assert.equal(getTrainingDetailedSessions().length,0);
 assert.equal(testEvents.length,0);
 assert.equal(storage.has('dc_training_stats_v2'),false);
 const restored=loadTrainingArcadeDraft('p','chain');
 assert.equal(restored.sessionId,'stable-id');assert.equal(restored.config.chainEnded,true);
 assert.equal(evaluateChains(restored.hits,restored.config).complete,true);
 assert.equal(evaluateChains(restored.hits,restored.config).primary.best,12);
 failDetail=false;
 recordTrainingDetailedSession(row,{requireDurableSave:true});
 assert.equal(getTrainingDetailedSessions().length,1);assert.equal(testEvents.length,1);
 recordTrainingDetailedSession(row,{requireDurableSave:true});
 assert.equal(getTrainingDetailedSessions().length,1);assert.equal(testEvents.length,1);
 clearTrainingArcadeDraft('p','chain');assert.equal(loadTrainingArcadeDraft('p','chain'),null);
 // The fingerprint must ignore hidden/irrelevant fields but distinguish actual chain rules.
 assert.equal(challengeRulesFingerprint(config),challengeRulesFingerprint({...config,catalogLine:5,chainDarts:500,chainGoal:50,visits:90,catalogRounds:100,chainEnded:false}));
 assert.notEqual(challengeRulesFingerprint(config),challengeRulesFingerprint({...config,chainVariant:'triples'}));
 assert.notEqual(challengeRulesFingerprint({...config,chainFormat:'rounds',chainDarts:30}),challengeRulesFingerprint({...config,chainFormat:'rounds',chainDarts:60}));
 assert.equal(challengeRulesFingerprint({...config,chainVariant:'triple-fixed',catalogLine:20})===challengeRulesFingerprint({...config,chainVariant:'triple-fixed',catalogLine:19}),false);
 const comparison=summarizeComparableChallengeSessions('chain',[row,{...row,id:'old',endedAt:15,points:15,config:{...config,catalogLine:1,chainDarts:30}},{...row,id:'other',endedAt:12,points:100,config:{...config,chainVariant:'triples'}}],'p');
 assert.equal(comparison.comparableAttempts,2);assert.equal(comparison.bestPoints,15);assert.equal(comparison.comparisonExcluded,1);
 const play=readFileSync('src/pages/ChallengeArcadePlay.tsx','utf8');
 const start=play.indexOf('if(!fromTrainingLab||isHistoryView||!trainingOwnerId');const end=play.indexOf('if(!isHistoryView&&!fromTrainingLab&&ready',start);const lifecycle=play.slice(start,end);
 assert.ok(!lifecycle.includes('if(finished){clearTrainingArcadeDraft'));
 assert.match(lifecycle,/config:\{\.\.\.game,chainEnded\}/);
 assert.match(lifecycle,/requireDurableSave:true/);
 assert.match(lifecycle,/if\(allSaved\)\{\s*trainingSavedRef.current=sessionId;\s*if\(trainingOwnerId&&trainingPresetId\)clearTrainingArcadeDraft/);
 assert.match(play,/RELANCER L’ENREGISTREMENT/);
 console.log('✅ V33 : échec quota sans fausse séance ni compteur, reprise libre terminée, relance idempotente et comparaison canonique.');
} finally {hooks.deregister();}
