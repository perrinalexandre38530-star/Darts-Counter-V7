import assert from 'node:assert/strict';
import {
  createManualPlacementMatch, defaultThirdPlaceSources, removeManualPlacementMatch, syncPlacementLosers,
} from '../src/lib/tournaments/manualPlacement.ts';

let assertions=0;
const ok=(condition,message)=>{assert.ok(condition,message);assertions++};
const throws=(f,pattern)=>{assert.throws(f,pattern);assertions++};
const tournament={id:'tour-p36',status:'running',stages:[{role:'ko'}],players:'abcdefgh'.split('').map(id=>({id,name:id.toUpperCase()}))};
const match=(id,a,b,round,order)=>({id,tournamentId:tournament.id,phase:'ko',stageIndex:1,groupIndex:-1,roundIndex:round,orderIndex:order,aPlayerId:a,bPlayerId:b,status:'pending',winnerId:null,createdAt:100,updatedAt:100});
const source=[
  match('q1','a','b',0,0),match('q2','c','d',0,1),match('q3','e','f',0,2),match('q4','g','h',0,3),
  match('semi1','a','c',1,4),match('semi2','e','g',1,5),match('final','__TBD__','__TBD__',2,6),
];
ok(defaultThirdPlaceSources(source).map(m=>m.id).join(',')==='semi1,semi2','demi-finales identifiées');
let matches=createManualPlacementMatch(tournament,source,3,{type:'loser',id:'semi1'},{type:'loser',id:'semi2'},1000);
const placement=matches.at(-1);
ok(matches.length===source.length+1 && placement.phase==='placement','création réelle sans suppression des matchs');
ok(placement.stageIndex===tournament.stages.length+3 && placement.placementRank===3,'phase et classement persistables');
ok(placement.aPlayerId==='__TBD__' && placement.bPlayerId==='__TBD__','attente des demi-finales');
ok(placement.aFromLoserMatchId==='semi1' && placement.bFromLoserMatchId==='semi2','traçabilité des provenances');
ok(source.every((m,i)=>matches[i]===m),'aucun score existant réinitialisé');
throws(()=>createManualPlacementMatch(tournament,matches,3,{type:'loser',id:'semi2'},{type:'loser',id:'semi1'},1001),/existe déjà/);
throws(()=>createManualPlacementMatch(tournament,matches,4,{type:'loser',id:'semi1'},{type:'loser',id:'semi1'},1001),/différents/);
throws(()=>createManualPlacementMatch(tournament,matches,2,{type:'player',id:'a'},{type:'player',id:'b'},1001),/entre 3 et 128/);
throws(()=>createManualPlacementMatch(tournament,matches,5,{type:'loser',id:'missing'},{type:'loser',id:'semi1'},1001),/source/);
throws(()=>createManualPlacementMatch(tournament,matches,5,{type:'player',id:'unknown'},{type:'player',id:'b'},1001),/partie du tournoi/);
matches=matches.map(row=>({...row}));
matches.find(m=>m.id==='semi1').status='done';matches.find(m=>m.id==='semi1').winnerId='a';
matches.find(m=>m.id==='semi2').status='done';matches.find(m=>m.id==='semi2').winnerId='e';
syncPlacementLosers(matches);
ok(matches.at(-1).aPlayerId==='c' && matches.at(-1).bPlayerId==='g','adversaires calculés depuis les perdants');
matches.find(m=>m.id==='semi1').winnerId='c';syncPlacementLosers(matches);
ok(matches.at(-1).aPlayerId==='a','correction d’une demi-finale propagée');
matches.at(-1).status='done';matches.at(-1).winnerId='a';
matches.find(m=>m.id==='semi1').winnerId='a';syncPlacementLosers(matches);
ok(matches.at(-1).aPlayerId==='a','match de classement terminé protégé');
throws(()=>removeManualPlacementMatch(matches,placement.id),/résultat ou est en cours/);
let extra=createManualPlacementMatch(tournament,matches,5,{type:'player',id:'b'},{type:'player',id:'d'},1002);
ok(extra.at(-1).aPlayerId==='b' && extra.at(-1).bPlayerId==='d','match de 5e place avec joueurs manuels');
ok(extra.at(-1).placementRank===5 && extra.at(-1).stageIndex!==placement.stageIndex,'classements indépendants');
extra=removeManualPlacementMatch(extra,extra.at(-1).id);
ok(extra.length===matches.length && extra.at(-1).id===placement.id,'suppression du match non joué');
throws(()=>removeManualPlacementMatch(matches,'semi1'),/Seuls les matchs de classement/);
const pending=createManualPlacementMatch(tournament,matches,7,{type:'player',id:'b'},{type:'player',id:'h'},1003);
pending.at(-1).status='playing';throws(()=>removeManualPlacementMatch(pending,pending.at(-1).id),/résultat ou est en cours/);
console.log(`MSS P36 — ${assertions} contrôles OK (3e place, 5e place, provenance, correction, suppression).`);
