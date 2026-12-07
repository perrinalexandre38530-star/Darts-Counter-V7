/** MSS P36 — Matches de classement ajoutés manuellement à un tournoi existant.
 * Contrairement à une régénération du bracket, cette opération n'efface aucun score.
 * Un participant peut être désigné directement ou provenir du PERDANT d'un match KO.
 */
import type { Tournament, TournamentMatch } from './types';

export type PlacementOrigin = { type: 'loser' | 'player'; id: string };
const TBD = '__TBD__';
const BYE = '__BYE__';

function loserFromMatch(match: TournamentMatch | undefined): string {
  if (!match || match.status !== 'done') return TBD;
  const winner = String(match.winnerId || '');
  const a = String(match.aPlayerId || '');
  const b = String(match.bPlayerId || '');
  if (!winner || winner === BYE || !a || !b || [a,b].includes(TBD) || [a,b].includes(BYE)) return TBD;
  if (winner !== a && winner !== b) return TBD;
  return winner === a ? b : a;
}

function originKey(origin: PlacementOrigin): string { return `${origin.type}:${origin.id}`; }
function originKeyOf(match:TournamentMatch, side:'a'|'b'): string {
  const feeder = String((match as any)[`${side}FromLoserMatchId`] || '');
  return feeder ? `loser:${feeder}` : `player:${String(side === 'a' ? match.aPlayerId : match.bPlayerId)}`;
}

export function canSupplyLoser(m:TournamentMatch):boolean { return m.aPlayerId!==BYE && m.bPlayerId!==BYE && m.winnerId!==BYE; }

export function defaultThirdPlaceSources(matches:TournamentMatch[], phase: "ko" | "repechage" = "ko"): TournamentMatch[] {
  const ko = matches.filter(m => m.phase === phase && canSupplyLoser(m));
  const rounds = Array.from(new Set(ko.map(m => Number(m.roundIndex)))).sort((a,b)=>a-b);
  if (rounds.length < 2) return [];
  const semifinal = ko.filter(m => Number(m.roundIndex) === rounds[rounds.length-2]);
  return semifinal.length === 2 ? semifinal.slice().sort((a,b)=>a.orderIndex-b.orderIndex) : [];
}

export function createManualPlacementMatch(
  tournament: Tournament, matches: TournamentMatch[], rank: number,
  a: PlacementOrigin, b: PlacementOrigin, stamp=Date.now(), phase: "ko" | "repechage" = "ko"
): TournamentMatch[] {
  if (!Number.isInteger(rank) || rank < 3 || rank > 128) throw new Error('Choisis une place comprise entre 3 et 128.');
  if (!a.id || !b.id || originKey(a) === originKey(b)) throw new Error('Sélectionne deux participants ou deux matchs sources différents.');
  const byId = new Map(matches.map(m => [String(m.id),m]));
  const playerIds = new Set((tournament.players||[]).map(p=>String(p.id)));
  const validate=(origin:PlacementOrigin)=>{
    if (origin.type === 'player') {
      if (!playerIds.has(origin.id)) throw new Error('Le participant choisi ne fait pas partie du tournoi.');
      return origin.id;
    }
    const source=byId.get(origin.id);
    if (!source || source.phase !== phase || !canSupplyLoser(source)) throw new Error('La source doit être une rencontre de la phase sélectionnée.');
    return loserFromMatch(source);
  };
  const idA=validate(a), idB=validate(b);
  if (idA !== TBD && idB !== TBD && idA === idB) throw new Error('Un joueur ne peut pas affronter lui-même.');
  const pair=[originKey(a),originKey(b)].sort().join('|');
  if (matches.some(m=>m.phase==='placement' && (m.placementPhase || 'ko')===phase && [originKeyOf(m,'a'),originKeyOf(m,'b')].sort().join('|')===pair))
    throw new Error('Ce match de classement existe déjà.');
  const stageIndex=tournament.stages.length + rank + (phase==='repechage'?128:0);
  const orderIndex=Math.max(-1,...matches.filter(m=>m.phase==='placement'&&m.stageIndex===stageIndex).map(m=>Number(m.orderIndex)||0))+1;
  const created: TournamentMatch & { manuallyAdded:boolean }={
    id:`placement_manual_${stamp.toString(36)}_${Math.random().toString(36).slice(2,9)}`,
    tournamentId:tournament.id,phase:'placement',placementRank:rank,placementPhase:phase,
    stageIndex,groupIndex:-1,roundIndex:0,orderIndex,
    aPlayerId:idA,bPlayerId:idB,aFromLoserMatchId:a.type==='loser'?a.id:null,
    bFromLoserMatchId:b.type==='loser'?b.id:null,
    status:'pending',winnerId:null,createdAt:stamp,updatedAt:stamp,manuallyAdded:true,
  };
  return [...matches,created];
}

export function removeManualPlacementMatch(matches:TournamentMatch[], matchId:string):TournamentMatch[] {
  const match=matches.find(m=>String(m.id)===matchId);
  if (!match || match.phase!=='placement' || (match as any).manuallyAdded!==true)
    throw new Error('Seuls les matchs de classement ajoutés manuellement peuvent être supprimés ici.');
  if (match.status!=='pending' || match.winnerId || match.historyMatchId)
    throw new Error('Cette rencontre contient un résultat ou est en cours : réinitialise-la avant suppression.');
  if (matches.some(m=>String(m.id)!==matchId && [m.aFromMatchId,m.bFromMatchId,m.aFromLoserMatchId,m.bFromLoserMatchId,m.nextMatchId].some(id=>String(id||'')===matchId)))
    throw new Error('Cette rencontre alimente un autre match : détache d’abord cette liaison.');
  return matches.filter(m=>String(m.id)!==matchId);
}

/** Réconcilie les perdants des demi-finales lorsque leurs résultats sont enregistrés
 * ou corrigés. Un match de classement déjà disputé reste STRICTEMENT inchangé. */
export function syncPlacementLosers(matches:TournamentMatch[]):void {
  const byId=new Map(matches.map(m=>[String(m.id),m]));
  for(const match of matches){
    if(match.phase!=='placement' || match.status!=='pending') continue;
    for(const side of ['a','b'] as const){
      const feeder=String((match as any)[`${side}FromLoserMatchId`]||'');
      if(!feeder) continue;
      const desired=loserFromMatch(byId.get(feeder));
      const key=side==='a'?'aPlayerId':'bPlayerId';
      if(match[key]!==desired){match[key]=desired;match.updatedAt=Date.now();}
    }
  }
}
