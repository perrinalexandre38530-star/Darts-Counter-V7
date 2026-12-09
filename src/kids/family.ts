import type { Level } from './engine.js';

export const FAMILY_GAMES = [
  { id: 'coop', icon: '🤝', fr: 'Duo coopératif', en: 'Co-op duo' },
  { id: 'race', icon: '🏁', fr: 'Course en famille', en: 'Family race' },
  { id: 'x01', icon: '🎯', fr: 'Mon premier 101', en: 'My first 101' },
] as const;

export type FamilyGameId = typeof FAMILY_GAMES[number]['id'];
export type RivalKind = 'adult' | 'child' | 'bot';
export type FamilyPlayer = { name: string; kind: 'junior' | RivalKind; throws: number; hits: number; progress: number; score: number };
export type FamilyRun = {
  id: FamilyGameId;
  level: Level;
  rival: RivalKind;
  turn: 0 | 1;
  round: number;
  limit: number;
  teamGoal: number;
  players: [FamilyPlayer, FamilyPlayer];
  complete: boolean;
  winner?: 0 | 1 | 'team' | 'draw' | 'effort';
};

const rank: Record<Level, number> = { discovery: 0, numbers: 1, precision: 2 };
const juniorBonus: Record<Level, number> = { discovery: 2, numbers: 1, precision: 0 };
const juniorX01: Record<Level, number> = { discovery: 31, numbers: 51, precision: 101 };
const rivalX01: Record<RivalKind, number> = { adult: 101, child: 51, bot: 61 };
const rivalLabelMap: Record<RivalKind, string> = { adult: 'Adult', child: 'Child', bot: 'Junior bot' };

export function rivalLabel(kind: RivalKind, fr: boolean) {
  if (fr) return kind === 'adult' ? 'Adulte' : kind === 'child' ? 'Enfant' : 'Bot Junior';
  return rivalLabelMap[kind];
}

export function beginFamily(id: FamilyGameId, level: Level, rival: RivalKind, juniorName: string): FamilyRun {
  const p1: FamilyPlayer = { name: juniorName, kind: 'junior', throws: 0, hits: 0, progress: id === 'race' ? juniorBonus[level] : 0, score: id === 'x01' ? juniorX01[level] : 0 };
  const p2: FamilyPlayer = { name: rivalLabel(rival, false), kind: rival, throws: 0, hits: 0, progress: 0, score: id === 'x01' ? rivalX01[rival] : 0 };
  return {
    id,
    level,
    rival,
    turn: 0,
    round: 1,
    limit: id === 'coop' ? 12 : id === 'race' ? 10 : 24,
    teamGoal: id === 'coop' ? 8 - Math.min(2, juniorBonus[level]) : 0,
    players: [p1, p2],
    complete: false,
  };
}

export function finished(run: FamilyRun) {
  return run.complete;
}

export function familyObjective(run: FamilyRun, fr: boolean) {
  if (run.id === 'coop') return fr ? `Ensemble, marquez ${run.teamGoal} réussites en ${run.limit} lancers.` : `Together, score ${run.teamGoal} hits in ${run.limit} throws.`;
  if (run.id === 'race') return fr ? 'Premier à 5 étapes, bonus de départ inclus.' : 'First to 5 steps, including the starting bonus.';
  return fr ? 'Chaque réussite retire 10 points, sans dépasser zéro. Le premier à 0 gagne.' : 'Each hit removes 10 points, stopping at zero. First to 0 wins.';
}

export function playFamilyThrow(run: FamilyRun, hit: boolean): FamilyRun {
  if (run.complete) return run;
  const players = run.players.map((player) => ({ ...player })) as [FamilyPlayer, FamilyPlayer];
  const current = players[run.turn];
  current.throws += 1;
  if (hit) {
    current.hits += 1;
    if (run.id === 'coop' || run.id === 'race') current.progress += 1;
    if (run.id === 'x01') current.score = Math.max(0, current.score - 10);
  }

  let winner: FamilyRun['winner'];
  let complete = false;

  if (run.id === 'coop') {
    const total = players[0].progress + players[1].progress;
    if (total >= run.teamGoal) {
      complete = true;
      winner = 'team';
    } else if (players[0].throws + players[1].throws >= run.limit) {
      complete = true;
      winner = total >= run.teamGoal ? 'team' : 'effort';
    }
  } else if (run.id === 'race') {
    if (current.progress >= 5) {
      complete = true;
      winner = run.turn;
    } else if (players[0].throws + players[1].throws >= run.limit) {
      complete = true;
      if (players[0].progress === players[1].progress) winner = 'draw';
      else winner = players[0].progress > players[1].progress ? 0 : 1;
    }
  } else {
    if (current.score === 0) {
      complete = true;
      winner = run.turn;
    } else if (players[0].throws + players[1].throws >= run.limit) {
      complete = true;
      if (players[0].score === players[1].score) winner = 'draw';
      else winner = players[0].score < players[1].score ? 0 : 1;
    }
  }

  return {
    ...run,
    players,
    complete,
    winner,
    turn: complete ? run.turn : ((run.turn === 0 ? 1 : 0) as 0 | 1),
    round: run.round + (run.turn === 1 ? 1 : 0),
  };
}

export function botHit(run: FamilyRun) {
  const base = run.id === 'x01' ? 0.62 : run.id === 'race' ? 0.58 : 0.65;
  return Math.random() < base + rank[run.level] * 0.06;
}
