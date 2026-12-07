/**
 * SPIDER / MSS — moteur de finish indépendant de toute UI.
 * Inspiration: le jeu SPIDER des cibles GRAN DARTS (8 objectifs, 15 tours,
 * combo, arrange et clear). Les nombres de départ et le score DE BASE ne sont
 * pas publiés par GRAN; ils sont donc définis explicitement pour cette adaptation MSS.
 */
export type SpiderDart = { v: number; mult: 1 | 2 | 3 };
export type SpiderOut = 'straight' | 'double' | 'master';
export type SpiderDifficulty = 'normal' | 'hard';
export type SpiderInput = 'keypad' | 'dartboard';
export type SpiderParticipant = { id: string; name: string; avatarDataUrl?: string | null; avatarUrl?: string | null; avatar?: string | null; dartSetId?: string | null; isBot?: boolean; botLevel?: string; teamId?: string | null };
export type SpiderTeam = { id: string; name: string; color: string; playerIds: string[] };
export type SpiderConfig = {
  selectedIds: string[]; playersList: SpiderParticipant[]; participantMode: 'players' | 'teams';
  challengeId?: 'precision' | 'double' | 'expert';
  challengeReturn?: 'games' | 'training' | 'lab';
  launchMode?: 'quick' | 'arcade';
  teamConfigs: SpiderTeam[]; difficulty: SpiderDifficulty; outRule: SpiderOut;
  bullRule: 'split' | 'full'; scoreInputMethod: SpiderInput;
  randomOrder: boolean; botLevel: 'easy' | 'normal' | 'hard';
  playerDartSets: Record<string, string | null>;
};
export type SpiderVisit = { playerId: string; round: number; darts: SpiderDart[]; bust: boolean; cleared: number; points: number; bonusClear: number; remaining: number; combo: number; startSpider: number; endSpider: number; scoredDarts: number; message: string };
export type SpiderPlayerState = {
  id: string; spiderIndex: number; remaining: number; rounds: number; score: number;
  combo: number; bestCombo: number; cleared: number; clearBonus: number;
  darts: number; visits: number; dartPoints: number; busts: number;
  misses: number; singles: number; doubles: number; triples: number; bulls: number; dbulls: number;
  perfectRounds: number; finished: boolean;
};
export type SpiderState = {
  config: SpiderConfig; targets: number[]; players: SpiderParticipant[];
  perPlayer: Record<string, SpiderPlayerState>; activePlayerIndex: number;
  history: SpiderVisit[]; finished: boolean; startedAt: number; finishedAt?: number;
};

export const SPIDER_MAX_ROUNDS = 15;
export const SPIDER_COUNT = 8;
export const SPIDER_BASE_POINTS = 100; // adaptation MSS, PAS un barème officiel GRAN DARTS.
export const SPIDER_CLEAR_PER_ROUND = 500;
export const SPIDER_NORMAL_TARGETS = [41, 52, 63, 74, 85, 96, 107, 118] as const;
export const SPIDER_HARD_TARGETS = [91, 99, 107, 115, 123, 131, 139, 151] as const;

export function normalizeSpiderConfig(raw: any): SpiderConfig {
  const selectedIds = Array.isArray(raw?.selectedIds) ? Array.from(new Set(raw.selectedIds.map(String).filter(Boolean))).slice(0, 8) as string[] : [];
  return {
    selectedIds, playersList: Array.isArray(raw?.playersList) ? raw.playersList : [],
    challengeId: ['precision','double','expert'].includes(raw?.challengeId) ? raw.challengeId : undefined,
    challengeReturn: ['games','training','lab'].includes(raw?.challengeReturn) ? raw.challengeReturn : undefined,
    launchMode: raw?.launchMode === 'quick' ? 'quick' : 'arcade',
    participantMode: raw?.participantMode === 'teams' ? 'teams' : 'players',
    teamConfigs: Array.isArray(raw?.teamConfigs) ? raw.teamConfigs : [],
    difficulty: raw?.difficulty === 'hard' ? 'hard' : 'normal',
    outRule: raw?.outRule === 'double' || raw?.outRule === 'master' ? raw.outRule : 'straight',
    bullRule: raw?.bullRule === 'full' ? 'full' : 'split',
    scoreInputMethod: raw?.scoreInputMethod === 'dartboard' ? 'dartboard' : 'keypad',
    randomOrder: Boolean(raw?.randomOrder),
    botLevel: raw?.botLevel === 'easy' || raw?.botLevel === 'hard' ? raw.botLevel : 'normal',
    playerDartSets: raw?.playerDartSets && typeof raw.playerDartSets === 'object' ? raw.playerDartSets : {},
  };
}
export function spiderTargets(difficulty: SpiderDifficulty): number[] {
  return [...(difficulty === 'hard' ? SPIDER_HARD_TARGETS : SPIDER_NORMAL_TARGETS)];
}
export function spiderDartScore(dart: SpiderDart, bullRule: 'split' | 'full' = 'split'): number {
  if (dart.v === 25) return dart.mult === 2 || bullRule === 'full' ? 50 : 25;
  return Math.max(0, Math.min(20, Math.trunc(Number(dart.v) || 0))) * ([1, 2, 3].includes(dart.mult) ? dart.mult : 1);
}
export function spiderDartLabel(dart: SpiderDart): string {
  if (dart.v === 0) return 'MISS';
  if (dart.v === 25) return dart.mult === 2 ? 'BULL' : '1/2 BULL';
  return `${dart.mult === 1 ? 'S' : dart.mult === 2 ? 'D' : 'T'}${dart.v}`;
}
export function spiderOutValid(dart: SpiderDart, rule: SpiderOut): boolean {
  if (rule === 'straight') return true;
  if (rule === 'double') return dart.mult === 2;
  return dart.mult === 2 || dart.mult === 3;
}
export function createSpiderState(rawPlayers: SpiderParticipant[], rawConfig: SpiderConfig): SpiderState {
  const config = normalizeSpiderConfig(rawConfig);
  const targets = spiderTargets(config.difficulty);
  const lookup = new Map(rawPlayers.map(p => [String(p.id), p]));
  const chosen = (config.selectedIds.length ? config.selectedIds : ['spider-guest']).map((id, i) => {
    const p = lookup.get(id);
    return { id, name: String(p?.name || `Joueur ${i + 1}`), ...(p || {}), id };
  });
  const players = config.randomOrder ? [...chosen] : chosen;
  // L'ordre a été configuré et sérialisé par l'écran Config: aucune permutation
  // aléatoire pendant une restauration, un replay ou un premier rendu React.
  const perPlayer: Record<string, SpiderPlayerState> = {};
  for (const p of players) perPlayer[p.id] = {
    id: p.id, spiderIndex: 0, remaining: targets[0], rounds: 0, score: 0, combo: 0,
    bestCombo: 0, cleared: 0, clearBonus: 0, darts: 0, visits: 0,
    dartPoints: 0, busts: 0, misses: 0, singles: 0, doubles: 0, triples: 0,
    bulls: 0, dbulls: 0, perfectRounds: 0, finished: false,
  };
  return { config, targets, players, perPlayer, activePlayerIndex: 0, history: [], finished: false, startedAt: Date.now() };
}
export function spiderActivePlayer(state: SpiderState): SpiderParticipant | null {
  return state.players[state.activePlayerIndex] || null;
}
/** Teste une volée entière (1..3 fléchettes). Un bust annule ses effets sur l'objectif.
 * Les darts lancées et la volée comptent quand même dans la statistique. */
export function playSpiderVisit(state: SpiderState, dartsInput: SpiderDart[]): SpiderState {
  if (state.finished || dartsInput.length < 1 || dartsInput.length > 3) return state;
  const active = spiderActivePlayer(state);
  if (!active) return state;
  const old = state.perPlayer[active.id];
  if (!old || old.finished) return state;
  const darts = dartsInput.map(d => ({ v: d.v === 25 ? 25 : Math.max(0, Math.min(20, Math.trunc(Number(d.v) || 0))), mult: ([1, 2, 3].includes(d.mult) ? d.mult : 1) as 1 | 2 | 3 }));
  let working = { ...old };
  let points = 0;
  let killed = 0;
  let bust = false;
  let scoredDarts = 0;
  let bonusClear = 0;
  let preciseDarts = 0;
  let roundCombo = old.combo;
  for (const dart of darts) {
    const val = spiderDartScore(dart, state.config.bullRule);
    if (dart.v === 0) working.misses++;
    else if (dart.v === 25 && dart.mult === 2) working.dbulls++;
    else if (dart.v === 25) working.bulls++;
    else if (dart.mult === 3) working.triples++;
    else if (dart.mult === 2) working.doubles++;
    else working.singles++;
    working.darts++;
    if (bust || working.spiderIndex >= SPIDER_COUNT) continue;
    if (val > working.remaining || (val === working.remaining && !spiderOutValid(dart, state.config.outRule)) ||
      (val > 0 && state.config.outRule === 'double' && working.remaining - val === 1)) { bust = true; continue; }
    working.remaining -= val;
    working.dartPoints += val;
    scoredDarts += val;
    if (val > 0) preciseDarts++;
    if (working.remaining === 0) {
      killed++;
      working.spiderIndex++;
      roundCombo++;
      // MSS explicite : 100 points par araignée × combo courant × arrange (D/T).
      points += SPIDER_BASE_POINTS * roundCombo * (dart.mult >= 2 ? 2 : 1);
      working.remaining = state.targets[working.spiderIndex] ?? 0;
    }
  }
  if (bust) {
    const attempts = { darts: working.darts, misses: working.misses, singles: working.singles,
      doubles: working.doubles, triples: working.triples, bulls: working.bulls, dbulls: working.dbulls };
    working = { ...old, ...attempts, busts: old.busts + 1, combo: 0 };
    points = 0; killed = 0; scoredDarts = 0;
  } else {
    working.combo = killed > 0 ? roundCombo : 0;
    working.bestCombo = Math.max(old.bestCombo, working.combo);
    working.cleared = working.spiderIndex;
    if (preciseDarts === 3 && darts.length === 3) working.perfectRounds++;
  }
  working.rounds++;
  working.visits++;
  if (working.cleared >= SPIDER_COUNT) {
    working.finished = true;
    bonusClear = Math.max(0, SPIDER_MAX_ROUNDS - working.rounds) * SPIDER_CLEAR_PER_ROUND;
    working.clearBonus = bonusClear;
  }
  if (working.rounds >= SPIDER_MAX_ROUNDS) working.finished = true;
  working.score += points + bonusClear;
  const visit: SpiderVisit = {
    playerId: active.id, round: working.rounds, darts, bust,
    cleared: killed, points: points + bonusClear, bonusClear,
    remaining: working.remaining, combo: working.combo,
    startSpider: old.spiderIndex, endSpider: working.spiderIndex,
    scoredDarts, message: bust ? 'BUST' : killed ? `${killed} araignée${killed > 1 ? 's' : ''} éliminée${killed > 1 ? 's' : ''}` : 'Aucune araignée éliminée',
  };
  const perPlayer = { ...state.perPlayer, [active.id]: working };
  const finished = state.players.every(p => perPlayer[p.id]?.finished);
  let activePlayerIndex = state.activePlayerIndex;
  if (!finished) {
    for (let i = 1; i <= state.players.length; i++) {
      const idx = (state.activePlayerIndex + i) % state.players.length;
      if (!perPlayer[state.players[idx].id]?.finished) { activePlayerIndex = idx; break; }
    }
  }
  return { ...state, perPlayer, history: [...state.history, visit], activePlayerIndex,
    finished, ...(finished ? { finishedAt: Date.now() } : {}) };
}
export function spiderStandings(state: SpiderState) {
  const byPlayer = state.players.map(p => ({
    id: p.id, name: p.name, score: state.perPlayer[p.id]?.score || 0,
    cleared: state.perPlayer[p.id]?.cleared || 0,
    rounds: state.perPlayer[p.id]?.rounds || 0,
    playerIds: [p.id],
  }));
  if (state.config.participantMode !== 'teams') return byPlayer.sort((a,b) => b.score-a.score || b.cleared-a.cleared || a.rounds-b.rounds);
  return state.config.teamConfigs.map(t => {
    const members = byPlayer.filter(p => t.playerIds.includes(p.id));
    return { id: t.id, name: t.name, score: members.reduce((s,p)=>s+p.score,0),
      cleared: members.reduce((s,p)=>s+p.cleared,0), rounds: members.reduce((s,p)=>s+p.rounds,0),
      playerIds: members.map(p=>p.id) };
  }).sort((a,b)=>b.score-a.score || b.cleared-a.cleared || a.rounds-b.rounds);
}

/** Cherche un finish exact possible en <=3 fléchettes, sans règle d'entrée.
 * Utilisé comme aide au checkout et visée du BOT; jamais comme score inventé. */
export function spiderCheckout(remaining: number, out: SpiderOut, bullRule: 'split'|'full', maxDarts = 3): SpiderDart[] | null {
  const candidates: SpiderDart[] = [];
  for (let v=1; v<=20; v++) for (const mult of [1,2,3] as const) candidates.push({v,mult});
  candidates.push({v:25,mult:1},{v:25,mult:2});
  const ordered = candidates.sort((a,b)=>spiderDartScore(b,bullRule)-spiderDartScore(a,bullRule));
  const search = (left: number, depth: number): SpiderDart[] | null => {
    if (depth <= 0) return null;
    for (const dart of ordered) if (spiderDartScore(dart,bullRule) === left && spiderOutValid(dart,out)) return [dart];
    if (depth === 1) return null;
    for (const dart of ordered) {
      const val = spiderDartScore(dart,bullRule);
      if (val >= left || (out === 'double' && left-val === 1)) continue;
      const rest = search(left-val, depth-1);
      if (rest) return [dart,...rest];
    }
    return null;
  };
  return maxDarts <= 0 || remaining <= 0 ? null : search(remaining,Math.min(3,maxDarts));
}
export function spiderBotVisit(state: SpiderState, level: string, random = Math.random): SpiderDart[] {
  const active = spiderActivePlayer(state);
  if (!active) return [];
  let remaining = state.perPlayer[active.id].remaining;
  let spiderIndex = state.perPlayer[active.id].spiderIndex;
  const accuracy = level === 'hard' ? .74 : level === 'easy' ? .28 : .52;
  const output: SpiderDart[] = [];
  for (let dartIndex=0; dartIndex<3; dartIndex++) {
    const plan = spiderCheckout(remaining,state.config.outRule,state.config.bullRule,3-dartIndex);
    const aimed = plan?.[0] || ({v:20,mult:remaining>80 ? 3 : 1} as SpiderDart);
    const shot = random() < accuracy ? aimed : random()<.45 ? {v:0,mult:1 as const} : {v:1+Math.floor(random()*20), mult:1 as const};
    output.push(shot);
    const after = remaining - spiderDartScore(shot,state.config.bullRule);
    if (after<0 || (after===0 && !spiderOutValid(shot,state.config.outRule)) || (state.config.outRule==='double' && after===1)) {
      for(let j=dartIndex+1;j<3;j++) output.push({v:0,mult:1});
      break;
    }
    remaining=after;
    if (!remaining) remaining=state.targets[++spiderIndex]||0;
    if (!remaining) break;
  }
  return output;
}
