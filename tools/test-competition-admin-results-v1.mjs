import assert from 'node:assert/strict';
import { buildManualMatchSummary, parseManualVisits } from '../src/lib/tournaments/manualMatchEntry.ts';
import { prepareMatchResultCorrection } from '../src/lib/tournaments/correctMatchResult.ts';

let checks=0;
const check=(condition,message)=>{assert.ok(condition,message);checks++;};
const input=(overrides={})=>({aId:'a',bId:'b',scoreA:2,scoreB:1,legs:[],overallVisitsA:'',overallVisitsB:'',fastestA:'',fastestB:'',...overrides});
check(parseManualVisits('100 / 81; 0\n180').join(',')==='100,81,0,180','visit sequence');
for(const bad of ['181','150 / abc','-1','1.5']) {assert.throws(()=>parseManualVisits(bad));checks++;}
const minimal=buildManualMatchSummary(input());
check(minimal.summary.legs.length===0,'no artificial legs');
check(!Object.keys(minimal.summary.dartsByPlayer).length,'no artificial darts');
check(minimal.winnerId==='a','correct winner');
const byLeg=buildManualMatchSummary(input({
  legs:[{winner:'a',visitsA:'100 / 140 / 60',visitsB:'85 / 70',dartsA:'8',dartsB:'6'},
        {winner:'b',visitsA:'40 / 60',visitsB:'120 / 100 / 80',dartsA:'6',dartsB:'8'},
        {winner:'a',visitsA:'100 / 120',visitsB:'80 / 60',dartsA:'5',dartsB:'6'}],
  fastestA:'5'
}));
check(byLeg.summary.legs.length===3,'leg detail stored');
check(byLeg.summary.legs[1].winnerId==='b','leg winner');
check(byLeg.summary.dartsByPlayer.a===19,'dart totals');
check(byLeg.summary.bestThreeVisitsByPlayer.a===300,'streak stays within leg');
check(byLeg.summary.fastestLegByPlayer.a===5,'fastest explicit leg');
check(byLeg.summary.perPlayer.b.avg3>0,'avg is computed when actual darts given');
check(!Object.keys(buildManualMatchSummary(input({overallVisitsA:'100 / 120 / 80'})).summary.dartsByPlayer).length,'global visits do not imply darts');
assert.throws(()=>buildManualMatchSummary(input({legs:[{winner:'a',visitsA:'181',visitsB:'',dartsA:'',dartsB:''}]})),/180/);checks++;
assert.throws(()=>buildManualMatchSummary(input({legs:[{winner:'b',visitsA:'',visitsB:'',dartsA:'',dartsB:''},{winner:'b',visitsA:'',visitsB:'',dartsA:'',dartsB:''}]})),/dépassent/);checks++;
const matches=[{id:'m1',status:'done',phase:'ko',winnerId:'a',aPlayerId:'a',bPlayerId:'b',nextMatchId:'m3',nextSlot:'a'}, {id:'m3',status:'pending',aPlayerId:'a',bPlayerId:'c',aFromMatchId:'m1'}];
const revised=prepareMatchResultCorrection(matches,'m1','b','single_ko');
check(revised[1].aPlayerId==='__TBD__','reseed pending fixture');
check(matches[1].aPlayerId==='a','original immutable');
assert.throws(()=>prepareMatchResultCorrection([matches[0],{...matches[1],status:'done',winnerId:'a'}],'m1','b','single_ko'),/dépendant/);checks++;
const group=[{id:'rr1',phase:'groups',stageIndex:0,status:'done',winnerId:'a'}, {id:'k1',phase:'ko',stageIndex:1,roundIndex:0,status:'pending',aPlayerId:'a',bPlayerId:'b'}];
check(prepareMatchResultCorrection(group,'rr1','b','groups_ko')[1].aPlayerId==='__TBD__','reset qualification seed');
assert.throws(()=>prepareMatchResultCorrection([group[0],{...group[1],status:'done',winnerId:'a'}],'rr1','b','groups_ko'),/qualifications/);checks++;
console.log(`PASS ${checks} tournament admin result regression checks`);
