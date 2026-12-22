/**
 * MSS — Paramétrage avancé des phases d'un tournoi.
 * Les changements de tirage se font par échange de places et jamais par
 * duplication d'un joueur ou d'un vainqueur de rencontre.
 */
import type { Tournament, TournamentMatch } from './types';

export type BracketPhase = 'ko' | 'repechage';
export type RoundVictoryRules = {
  bestOf: number;
  unit: 'legs' | 'sets';
  finishMode: 'inherit' | 'simple' | 'double';
  timerMode: 'inherit' | 'off' | 'custom';
  timerSeconds: number;
  timerUnit: 'leg' | 'set' | 'match';
};

export function roundRuleFor(tour: Tournament | null | undefined, match: any): Partial<RoundVictoryRules> {
  if(match?.phase==='classification')return (tour?.stages?.[match.stageIndex] as any)?.matchFormat||{};
  const phase = String(match?.phase || '') as BracketPhase;
  const round = Math.max(0, Number(match?.roundIndex || 0));
  if (phase as string === 'placement') {
    const custom = (tour as any)?.meta?.placementVictoryRules?.[String(match?.id || '')];
    if (custom && typeof custom === 'object') return custom;
  }
  const individual = (tour as any)?.meta?.bracketMatchVictoryRules?.[String(match?.id || '')];
  if ((phase === 'ko' || phase === 'repechage') && individual) return individual;
  const value = (tour as any)?.meta?.roundVictoryRules?.[phase]?.[String(round)];
  return value && typeof value === 'object' ? value : {};
}

export function effectiveMatchRules(tour: Tournament | null | undefined, match: any): RoundVictoryRules {
  const rules = (tour as any)?.game?.rules || {};
  const consolation = (String(match?.phase || '') === 'repechage' || match?.placementPhase === 'repechage') && (tour as any)?.viewKind !== 'double_ko'
    ? (tour as any)?.repechage || {} : {};
  const override = roundRuleFor(tour, match);
  const time = consolation.timeVictory || {};
  const inheritedTime = rules.timeVictory || {};
  const timeMode = time.mode || 'inherit';
  const baseTime = timeMode === 'custom'
    ? { enabled: true, durationSeconds: time.durationSeconds, unit: time.unit }
    : timeMode === 'off' ? { enabled: false } : inheritedTime;
  const bestOf = Number(override.bestOf || consolation.bestOf || rules.bestOf || (tour as any)?.game?.bestOf || 1);
  const timerUnit = (override.timerUnit || baseTime.unit || (baseTime.enabled?'leg':'match')) === 'set' ? 'set' : (override.timerUnit || baseTime.unit || (baseTime.enabled?'leg':'match')) === 'leg' ? 'leg' : 'match';
  const timerMode = timerUnit==='match' && bestOf!==1 ? 'off' : override.timerMode || (baseTime.enabled ? 'custom' : 'off');
  const fm = String(override.finishMode || consolation.finishMode || 'inherit');
  const unit = String(override.unit || rules.roundUnit || 'sets');
  return {
    bestOf: [1,3,5,7,9,11,13,15].includes(bestOf) ? bestOf : 1,
    unit: unit === 'legs' ? 'legs' : 'sets',
    finishMode: fm === 'simple' || fm === 'double' ? fm : 'inherit',
    timerMode: timerMode === 'custom' || timerMode === 'off' ? timerMode : 'inherit',
    timerSeconds: Math.max(60, Math.min(7200, Number(override.timerSeconds || baseTime.durationSeconds || 600))),
    timerUnit,
  };
}

export function withRoundVictoryRules(tour: Tournament, phase: BracketPhase, round: number, patch: Partial<RoundVictoryRules>): Tournament {
  const oldMeta = (tour as any)?.meta || {};
  const config = oldMeta.roundVictoryRules || {};
  const section = config[phase] || {};
  const next = { ...effectiveMatchRules(tour, {phase,roundIndex:round}), ...patch };
  if (!Number.isInteger(next.bestOf) || next.bestOf < 1 || next.bestOf > 15 || next.bestOf % 2 !== 1)
    throw new Error('Choisis un BO impair entre 1 et 15.');
  if (!['sets','legs'].includes(next.unit)) throw new Error('Unité de rencontre inconnue.');
  if (!['inherit','simple','double'].includes(next.finishMode)) throw new Error('Condition de sortie invalide.');
  if(next.timerUnit==='match' && next.bestOf!==1)next.timerMode='off';
  if (!['inherit','off','custom'].includes(next.timerMode)) throw new Error('Condition de chrono invalide.');
  if (next.timerMode === 'custom' && (!Number.isFinite(next.timerSeconds) || next.timerSeconds < 60 || next.timerSeconds > 7200))
    throw new Error('Durée comprise entre 1 et 120 minutes.');
  return {
    ...tour,
    meta: { ...oldMeta, roundVictoryRules: {...config, [phase]: {...section, [String(round)]: next}} },
    updatedAt: Date.now(),
  };
}

const liveResult = (match: any) => ['playing','running'].includes(String(match?.status)) ||
  (String(match?.status) === 'done' && !['__BYE__',''].includes(String(match?.winnerId || '')) &&
   String(match?.aPlayerId) !== '__BYE__' && String(match?.bPlayerId) !== '__BYE__');

function hasPlayedSuccessor(all: TournamentMatch[], rootId: string): boolean {
  const queue = [rootId], seen = new Set<string>();
  while (queue.length) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    const match = all.find(m=>String(m.id) === id);
    if (id !== rootId && match && liveResult(match)) return true;
    if (match?.nextMatchId) queue.push(String(match.nextMatchId));
    for (const row of all) {
      if ([row.aFromMatchId,row.bFromMatchId,row.aFromLoserMatchId,row.bFromLoserMatchId].some(value=>String(value||'')===id)) queue.push(String(row.id));
    }
  }
  return false;
}

/** Swap two opening slots. No participant can be registered twice. */
export function swapOpeningParticipants(matches: TournamentMatch[], phase: BracketPhase, destId: string, side: 'a' | 'b', requestedPlayerId: string): TournamentMatch[] {
  const rows = matches.map(row => ({...row}));
  const open = rows.filter(row => row.phase === phase && Number(row.roundIndex) === 0);
  const target = open.find(row => String(row.id) === destId);
  if (!target) throw new Error('Rencontre du premier tour introuvable.');
  if (open.some(liveResult) || open.some(row=>hasPlayedSuccessor(rows,String(row.id))))
    throw new Error('Le tableau est déjà joué ou a des tours suivants commencés : il faut d’abord corriger ou rouvrir les rencontres dépendantes.');
  const key = side === 'a' ? 'aPlayerId' : 'bPlayerId';
  const old = String(target[key] || '__TBD__');
  if (old === requestedPlayerId) return rows;
  const occupant = open.flatMap(row=>[ {row,key:'aPlayerId' as const}, {row,key:'bPlayerId' as const} ])
    .find(point=>String(point.row[point.key])===requestedPlayerId);
  if (!occupant) throw new Error('Le joueur doit déjà appartenir à ce tableau. Utilise le réglage des admissions pour ajouter un participant.');
  if (String(occupant.row.id)===destId && occupant.key===key) return rows;
  (target as any)[key] = requestedPlayerId;
  (occupant.row as any)[occupant.key] = old;
  target.updatedAt = occupant.row.updatedAt = Date.now();
  return rows;
}

/** Swap the two feed lines of one round. The bracket is rewired, not merely relabelled. */
export function swapBracketFeeders(matches: TournamentMatch[], phase: BracketPhase, round: number, destId: string, side: 'a' | 'b', sourceId: string): TournamentMatch[] {
  if (round <= 0) throw new Error('Utilise les joueurs pour modifier le premier tour.');
  const next = matches.map(row=>({...row}));
  const target = next.find(row=>String(row.id)===destId && row.phase===phase && row.roundIndex===round);
  const source = next.find(row=>String(row.id)===sourceId && row.phase===phase && row.roundIndex===round-1);
  if (!target || !source) throw new Error('Un des matchs du tirage est introuvable.');
  const k = side==='a' ? 'aFromMatchId' : 'bFromMatchId';
  const currentSourceId = String((target as any)[k] || '');
  if (currentSourceId===sourceId) return next;
  const currentSource=next.find(row=>String(row.id)===currentSourceId);
  const occupied=next.flatMap(row=>row.phase===phase && row.roundIndex===round ? [
    {row,slot:'a' as const,id:String(row.aFromMatchId||'')},{row,slot:'b' as const,id:String(row.bFromMatchId||'')}] : [])
    .find(item=>item.id===sourceId);
  if (!occupied || !currentSource || currentSource.phase!==phase || currentSource.roundIndex!==round-1)
    throw new Error('Le tirage est incomplet. Les sources doivent être échangées, pas dupliquées.');
  if ([target,occupied.row].some(liveResult) || [target,occupied.row].some(row=>hasPlayedSuccessor(next,String(row.id))))
    throw new Error('Le match ou un tour suivant est déjà joué : modification impossible sans réinitialiser les résultats dépendants.');
  const oldTarget = next.find(row=>String(row.id)===destId)!;
  // Rewire both feeder matches (M1 → finale slot B etc.)
  (oldTarget as any)[k] = sourceId;
  (occupied.row as any)[occupied.slot==='a' ? 'aFromMatchId':'bFromMatchId'] = currentSourceId;
  source.nextMatchId=destId; source.nextSlot=side;
  currentSource.nextMatchId=String(occupied.row.id); currentSource.nextSlot=occupied.slot;
  (oldTarget as any)[side==='a'?'aPlayerId':'bPlayerId'] = source.status==='done' ? source.winnerId || '__TBD__' : '__TBD__';
  (occupied.row as any)[occupied.slot==='a'?'aPlayerId':'bPlayerId'] = currentSource.status==='done' ? currentSource.winnerId || '__TBD__' : '__TBD__';
  for (const row of [oldTarget, occupied.row, source, currentSource]) row.updatedAt=Date.now();
  return next;
}

/** Pick the exact places allowed into the consolation; 5th of a five-player group can be included. */
export function eligibleConsolationPlayers(
  standings: Array<Array<{id:string}>>,
  qualifiersPerGroup: number,
  config: {entryMode?:string; bottomPerGroup?:number; rankSelection?:number[]; extraPlayerIds?:string[]; excludedPlayerIds?:string[]},
): string[] {
  const qualified = new Set(standings.flatMap(group=>group.slice(0,qualifiersPerGroup).map(row=>String(row.id))));
  const extra = new Set(config.extraPlayerIds || []);
  const excluded = new Set(config.excludedPlayerIds || []);
  const rankSet = new Set((config.rankSelection || []).map(Number));
  const entrants:string[]=[];
  standings.forEach(group=>group.forEach((row,index)=>{
    const id=String(row.id || '');
    const rank=index+1;
    if (!id || qualified.has(id) || excluded.has(id)) return;
    const selected = config.entryMode==='last_per_group'
      ? rank > group.length - Math.max(1,Number(config.bottomPerGroup||1))
      : config.entryMode==='ranks' ? rankSet.has(rank) : true;
    if (selected || extra.has(id)) entrants.push(id);
  }));
  return [...new Set(entrants)];
}

/** Whether the consolation can be reset and rescheduled without losing a real result. */
export function canReseedConsolation(matches:TournamentMatch[]): boolean {
  return !matches.some(row=>row.phase==='repechage' && liveResult(row));
}

export function defaultQualifiedSeedCodes(groupCount:number, qualified:number): string[] {
  const out:string[]=[];
  if (qualified===2 && groupCount>1) {
    for (let group=0;group<groupCount;group++) {
      out.push(`${String.fromCharCode(65+group)}1`);
      out.push(`${String.fromCharCode(65+(group+1)%groupCount)}2`);
    }
  } else {
    for (let rank=1;rank<=qualified;rank++) {
      for(let group=0;group<groupCount;group++) out.push(`${String.fromCharCode(65+group)}${rank}`);
    }
  }
  const size=2**Math.ceil(Math.log2(Math.max(2,out.length)));
  while(out.length<size)out.push('BYE');
  return out;
}

/** Assign one seed code by swapping it with the current holder. Safe before the first KO result. */
export function swapQualifiedSeedCodes(tour:Tournament, matches:TournamentMatch[], destMatchId:string, side:'a'|'b', selectedCode:string):{tournament:Tournament,matches:TournamentMatch[]} {
  if(tour.viewKind!=='groups_ko') throw new Error('Ce tirage de qualifications est réservé au format poules + élimination.');
  const first=matches.filter(m=>m.phase==='ko' && m.roundIndex===0).sort((a,b)=>a.orderIndex-b.orderIndex);
  if(!first.length) throw new Error('Aucun premier tour de phase finale.');
  const allKo=matches.filter(m=>m.phase==='ko');
  if(allKo.some(liveResult)) throw new Error('La phase finale a débuté : il faut réouvrir les matchs déjà disputés avant de changer son tirage.');
  const groups=Math.max(1,Number(tour.stages?.[0]?.groups||1));
  const qualified=Math.max(1,Number(tour.stages?.[0]?.qualifiersPerGroup||1));
  const defaultCodes=defaultQualifiedSeedCodes(groups,qualified);
  const oldCodes=(tour.meta as any)?.openingDraw?.ko;
  const codes=(Array.isArray(oldCodes) && oldCodes.length===first.length*2 ? oldCodes : defaultCodes).slice();
  const targetIndex=first.findIndex(m=>String(m.id)===destMatchId)*2+(side==='b'?1:0);
  if(targetIndex<0) throw new Error('Rencontre introuvable.');
  const sourceIndex=codes.findIndex(code=>code===selectedCode);
  if(sourceIndex<0) throw new Error('Place de poule non disponible.');
  if(targetIndex===sourceIndex)return {tournament:tour,matches};
  [codes[targetIndex],codes[sourceIndex]]=[codes[sourceIndex],codes[targetIndex]];
  const tournament={...tour, meta:{...(tour.meta||{}),openingDraw:{...((tour.meta as any)?.openingDraw||{}),ko:codes}},updatedAt:Date.now()};
  const next=matches.map(m=>({...m}));
  const updatedFirst=next.filter(m=>m.phase==='ko' && m.roundIndex===0).sort((a,b)=>a.orderIndex-b.orderIndex);
  // When pools are complete, resolve the new placements to the true players.
  const groupsDone=matches.filter(m=>m.phase==='groups').every(m=>m.status==='done');
  const priorByCode:Record<string,string>={};
  first.forEach((m,index)=>{
    const old=(Array.isArray(oldCodes) && oldCodes.length===first.length*2 ? oldCodes : defaultCodes);
    priorByCode[old[index*2]]=String(m.aPlayerId||'__TBD__');
    priorByCode[old[index*2+1]]=String(m.bPlayerId||'__TBD__');
  });
  updatedFirst.forEach((m,index)=>{
    for(const sideName of ['a','b'] as const){
      const code=codes[index*2+(sideName==='b'?1:0)];
      (m as any)[`${sideName}SeedLabel`]=code==='BYE'?'Exempt':`${Number(code.slice(1))===1?'1er':`${code.slice(1)}e`} poule ${code.slice(0,1)}`;
      if(groupsDone)(m as any)[`${sideName}PlayerId`]=priorByCode[code]||'__TBD__';
    }
    m.updatedAt=Date.now();
  });
  return {tournament,matches:next};
}

export function withPlacementVictoryRules(tour: Tournament, match: TournamentMatch, patch: Partial<RoundVictoryRules>): Tournament {
  if (match.phase !== 'placement' || match.status !== 'pending' || match.winnerId || match.historyMatchId) throw new Error('Format protégé : rencontre commencée ou terminée.');
  const next = {...effectiveMatchRules(tour,match), ...patch};
  // Reuse the same validation as the standard round editor.
  withRoundVictoryRules(tour, 'ko', 0, next);
  const meta = (tour as any).meta || {};
  return {...tour, meta:{...meta, placementVictoryRules:{...meta.placementVictoryRules,[match.id]:next}}, updatedAt:Date.now()};
}

/** Override a single unplayed bracket fixture, without changing its feeders. */
export function withBracketMatchRules(tour: Tournament, match: TournamentMatch, patch: Partial<RoundVictoryRules> | null): Tournament {
  if (!['ko','repechage'].includes(String(match.phase)) || match.status !== 'pending' || match.winnerId || match.startedAt || match.startedBy || match.historyMatchId || match.sessionId || (match as any).resultData || [match.scoreA,match.scoreB,match.legsA,match.legsB,match.setsA,match.setsB].some(v=>v!=null)) throw new Error('Rencontre commencée ou résultat protégé.');
  const meta = tour.meta || {};
  const overrides = {...meta.bracketMatchVictoryRules};
  if (patch === null) delete overrides[match.id];
  else {
    const next = {...effectiveMatchRules(tour,match),...patch};
    withRoundVictoryRules(tour,'ko',0,next);
    overrides[match.id]=next;
  }
  return {...tour,meta:{...meta,bracketMatchVictoryRules:overrides},updatedAt:Date.now()};
}

/** An exemption exchange must never invalidate a played match or a dependent result. */
export function assertExemptionEditSafe(tour:Tournament, matches:TournamentMatch[], phase:BracketPhase):void {
  if(tour.viewKind==='double_ko'||(phase==='repechage'&&(tour.repechage?.format==='round_robin'||tour.repechage?.reentryFromMain==='first_round')))
    throw new Error('Déplacement des exempts réservé aux tableaux simples.');
  const rows=matches.filter(m=>m.phase===phase);
  const ids=new Set(rows.map(m=>m.id));
  const affected=matches.filter(m=>ids.has(m.id)||[m.aFromMatchId,m.bFromMatchId,m.aFromLoserMatchId,m.bFromLoserMatchId].some(id=>id&&ids.has(id)));
  for(const m of affected){
    const bye=m.aPlayerId==='__BYE__'||m.bPlayerId==='__BYE__';
    if(m.startedAt||m.startedBy||m.sessionId||m.historyMatchId||(m as any).resultData||
      ['playing','running'].includes(String(m.status))||
      (m.status==='done'&&!bye)||
      [m.scoreA,m.scoreB,m.legsA,m.legsB,m.setsA,m.setsB].some(v=>v!=null&&v!==0))
      throw new Error('Une rencontre ou un résultat dépendant est protégé.');
    if(!ids.has(m.id))throw new Error('Une autre phase ou un match de classement dépend déjà du tableau. Retire cette dépendance avant de déplacer un exempt.');
  }
}
