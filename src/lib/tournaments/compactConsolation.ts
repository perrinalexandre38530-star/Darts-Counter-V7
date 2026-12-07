import type { Tournament, TournamentMatch } from './types';
import { defaultThirdPlaceSources, syncPlacementLosers } from './manualPlacement';
const BYE='__BYE__', TBD='__TBD__';
const real=(id:unknown)=>Boolean(id)&&id!==BYE&&id!==TBD;
const automatic=(m:TournamentMatch)=>m.status==='done'&&(m.aPlayerId===BYE||m.bPlayerId===BYE)&&!m.historyMatchId&&!m.startedAt&&!m.sessionId&&[m.scoreA,m.scoreB,m.legsA,m.legsB,m.setsA,m.setsB].every(v=>v==null||v===0);
const repairable=(m:TournamentMatch)=>m.phase==='placement'&&m.placementPhase==='repechage'&&m.placementRank===3&&(m.status==='pending'||automatic(m));
/** Remove only completed automatic passes, not played encounters. Refuse ambiguous graphs. */
export function compactConsolation(tour:Tournament, input:TournamentMatch[]) {
  if(tour.viewKind!=='groups_ko'||tour.repechage?.format==='round_robin'||tour.repechage?.reentryFromMain==='first_round') throw new Error('Nettoyage réservé à la consolante à élimination directe sans réintégration.');
  const matches=input.map(m=>({...m}));
  const rep=matches.filter(m=>m.phase==='repechage');
  const removed=new Map(rep.filter(automatic).map(m=>[m.id,m]));
  if(!removed.size) throw new Error('Aucun passage automatique à nettoyer.');
  const kept=matches.filter(m=>!removed.has(m.id));
  const byId=new Map(matches.map(m=>[m.id,m]));
  function resolve(id:string,seen=new Set<string>()):{id:string|null;player:string} {
    if(seen.has(id))throw new Error('Dépendance circulaire.');seen.add(id);
    const m=removed.get(id);if(!m){const source=byId.get(id);if(!source||source.phase!=='repechage')throw new Error('Source externe non compatible.');return {id,player:String(source.winnerId||TBD)};}
    if(!real(m.winnerId))return {id:null,player:BYE};
    const side=m.aPlayerId===m.winnerId?'a':'b';
    if(m[`${side}FromLoserMatchId`])throw new Error('Passage dépendant d’un perdant : nettoyage impossible.');
    const feeder=m[`${side}FromMatchId`];return feeder?resolve(feeder,seen):{id:null,player:String(m.winnerId)};
  }
  for(const m of kept){
    for(const side of ['a','b'] as const){
      const key=`${side}FromMatchId` as const, playerKey=`${side}PlayerId` as const;
      const feeder=m[key];if(feeder&&removed.has(feeder)){
        if(m.phase!=='repechage')throw new Error('Une autre phase dépend d’un passage automatique.');
        const source=resolve(feeder);if(source.player!==m[playerKey])throw new Error('La provenance ne correspond pas au participant enregistré.');
        m[key]=source.id;
      }
      const loser=m[`${side}FromLoserMatchId`];if(loser&&removed.has(loser)&&!repairable(m))throw new Error('Une rencontre dépend d’un perdant inexistant.');
    }
  }
  for(const m of kept){
    if(m.nextMatchId&&removed.has(m.nextMatchId)){
      if(m.phase!=='repechage')throw new Error('Dépendance externe.');
      const targets=kept.flatMap(n=>(['a','b'] as const).filter(s=>n[`${s}FromMatchId`]===m.id).map(s=>({n,s})));
      if(targets.length>1)throw new Error('Plusieurs destinations pour un vainqueur.');
      m.nextMatchId=targets[0]?.n.id||null;m.nextSlot=targets[0]?.s||null;
    }
  }
  // Retain original round indices: existing round-specific BO/timer settings stay intact.
  const semis=defaultThirdPlaceSources(kept,'repechage');
  for(const m of kept.filter(repairable)){
    if([m.aFromLoserMatchId,m.bFromLoserMatchId].some(id=>id&&removed.has(id))){
      if(semis.length!==2)throw new Error('Impossible de retrouver deux demi-finales réelles.');
      m.status='pending';m.winnerId=null;m.scoreA=null;m.scoreB=null;m.aFromLoserMatchId=semis[0].id;m.bFromLoserMatchId=semis[1].id;m.aPlayerId=TBD;m.bPlayerId=TBD;
    }
  }
  // Never update unrelated pending placement matches as a side effect.
  const relevant=kept.filter(m=>m.phase==='repechage'||repairable(m));
  syncPlacementLosers(relevant);
  return {tournament:tour,matches:kept};
}
