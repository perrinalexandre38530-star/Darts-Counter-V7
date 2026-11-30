import assert from 'node:assert/strict';
import {evaluateFish,fishNextAim,fishCheckoutRoute,fishAimLabel,fishConfigKey} from '../src/lib/challengeFishTheFish.ts';
import {challengeConfigDisplay,challengeRecordConfigKey} from '../src/lib/challengeArchiveCore.ts';
import {buildChallengeModeDiagnostics} from '../src/lib/challengeModeDiagnostics.ts';
import {loadTrainingArcadeDraft,saveTrainingArcadeDraft,clearTrainingArcadeDraft} from '../src/training/profile/trainingArcadeDraft.ts';
const config={catalogChallengeId:'fish-the-fish',catalogLine:20,catalogVariant:'classic',catalogRounds:5,fishDarts:21,fishMinutes:10,fishAttempts:0};
const val=h=>h.zone==='DBULL'?50:h.zone==='BULL'?25:h.zone==='MISS'?0:h.segment*(h.zone==='D'?2:h.zone==='T'?3:1);
assert.deepEqual(fishCheckoutRoute(170,3).map(fishAimLabel),['T20','T20','DBULL']);
assert.deepEqual(fishCheckoutRoute(169,3),[]);
assert.deepEqual(fishCheckoutRoute(50,1).map(fishAimLabel),['DBULL']);
// All playable scores, all remaining volley sizes: a successful aim never busts.
for(let n=2;n<=170;n++)for(let slots=1;slots<=3;slots++){
 const route=fishCheckoutRoute(n,slots),aim=fishNextAim(n,slots),left=n-val(aim);
 assert.ok(left>=2||left===0&&['D','DBULL'].includes(aim.zone),`${n}/${slots}: ${fishAimLabel(aim)}`);
 if(route.length){assert.ok(route.length<=slots);assert.equal(route.reduce((s,h)=>s+val(h),0),n);assert.ok(['D','DBULL'].includes(route.at(-1).zone));}
}
const h=(zone,segment=null)=>({pid:'A',zone,segment});
// A bust at the first dart of a new visit must not consume two imaginary darts.
const entries=[h('T',20),h('T',20),h('G',10),h('T',20),h('D',20),h('G',1)];
const c={...config,fishElapsed:{A:600}};
const result=evaluateFish(entries,c,'A');
assert.equal(result.busts,1);assert.deepEqual(result.visits.map(v=>v.darts),[3,1,1,1]);
assert.deepEqual(result.visits.map(v=>v.points),[130,0,40,1]);
assert.equal(result.bestDarts,5);assert.equal(result.attempts.length,2);
const rec={id:'a',kind:'challenge',status:'finished',game:{catalogChallengeId:'fish-the-fish'},summary:{perPlayer:[{id:'A',name:'A'}]},payload:{config:c,entries}};
assert.equal(challengeRecordConfigKey(rec),'arcade:fish-the-fish:'+fishConfigKey(c));
assert.match(challengeConfigDisplay(rec),/170 DO · 21 FL\.\/ESSAI · 10 MIN/);
assert.notEqual(challengeRecordConfigKey(rec),challengeRecordConfigKey({...rec,payload:{config:{...c,fishMinutes:5},entries}}));
const item={id:'a',modeId:'arcade:fish-the-fish',title:'Fish',status:'finished',playerId:'A',playerName:'A',record:rec,playedAt:1000,score:150,darts:6,successful:5,accuracy:83,bestStreak:0,configKey:challengeRecordConfigKey(rec),configLabel:challengeConfigDisplay(rec)};
const report=buildChallengeModeDiagnostics([item],item.modeId);
assert.equal(report.totalVisits,4);assert.equal(report.penalties,1);assert.equal(report.sessions[0].fish.bestDarts,5);
assert.equal(report.cards.find(x=>x.label==='TAUX DE FINISH').value,'50 %');
assert.equal(report.recordCards.find(x=>x.label==='MEILLEUR FINISH').value,'5 fl.');
const db=new Map();globalThis.localStorage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)};
const draft={participantId:'A',presetId:'challenge_arcade_fish-the-fish',savedAt:1,hits:[],config:{...config,fishElapsed:{A:12}}};
assert.ok(saveTrainingArcadeDraft(draft));assert.equal(loadTrainingArcadeDraft('A',draft.presetId).config.fishElapsed.A,12);
assert.equal(loadTrainingArcadeDraft('B',draft.presetId),null);
clearTrainingArcadeDraft('A',draft.presetId);assert.equal(loadTrainingArcadeDraft('A',draft.presetId),null);
assert.equal(saveTrainingArcadeDraft({...draft,config:{...config,fishElapsed:{A:0}}}),false);
assert.equal(saveTrainingArcadeDraft({...draft,config:{...draft.config,catalogChallengeId:'perfect-line'}}),false);
console.log('OK FISH P2 — 507 états de visée, volées réelles, diagnostics, configurations distinctes, reprise du chrono sans impact.');
