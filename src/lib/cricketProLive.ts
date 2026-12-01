// CRICKET PRO P2 — read-only live projection, no replay of random/choice-dependent rules.
import { cricketTargets, type CricketState } from "./cricketEngine";
import { cricketPhysicalHit } from "./cricketProProjection";
import { summarizeCricketPerformance } from "./cricketProPerformance";
import { computeCricketLegStats, type CricketDartEvent } from "./cricketStats";

export type CricketLiveVisit = {
  key: number; playerId: string; round: number; hits: string[];
  complete: boolean; marks: number | null;
};

function eventHit(e: CricketDartEvent): string | null {
  if (e.ring === "MISS") return e.segment === "MISS" || e.segment === 0 ? "MISS" : null;
  if (e.ring === "SB" || e.ring === "DB") return e.segment === 25 ? e.ring === "SB" ? "SBULL" : "DBULL" : null;
  if (typeof e.segment !== "number" || e.segment < 1 || e.segment > 20 || !Number.isInteger(e.segment) || !["S","D","T"].includes(e.ring)) return null;
  return `${e.ring}${e.segment}`;
}

export function buildCricketLive(state: CricketState, events: readonly CricketDartEvent[], legId: string, teamMode = false) {
  const targets = cricketTargets(state);
  const visits: CricketLiveVisit[] = [];
  const byPlayer = new Map(state.players.map(p => [p.id, [] as CricketLiveVisit[]]));
  const journals = new Map(state.players.map(p => [p.id, [] as CricketDartEvent[]]));
  for (const e of events) if (e.legId === legId) journals.get(e.playerId)?.push(e);
  const valid = new Map(state.players.map(p => [p.id, true]));
  const offsets = new Map<string, number>();
  let incomplete = false;
  let previous: CricketLiveVisit | undefined;
  for (const [index, e] of state.history.entries()) {
    const p = state.players[e.playerIndex];
    if (!p) { incomplete = true; previous = undefined; continue; }
    const hit = cricketPhysicalHit(e.target, e.mult);
    const dart = 3 - e.prevRemainingDarts;
    const round = e.prevRoundNumber;
    const local = byPlayer.get(p.id)!;
    const continues = dart > 0 && previous?.playerId === p.id && previous.round === round && previous.hits.length === dart && !previous.complete;
    if (!continues) {
      if (dart !== 0 || !Number.isInteger(round) || round < 1) { valid.set(p.id, false); incomplete = true; }
      previous = { key: index, playerId: p.id, round, hits: [], complete: false, marks: 0 };
      visits.push(previous); local.push(previous);
    }
    const visit = previous!;
    if (!hit || !Number.isInteger(dart) || dart < 0 || dart > 2) { valid.set(p.id, false); incomplete = true; }
    visit.hits.push(hit ?? "?");
    const offset = offsets.get(p.id) ?? 0;
    offsets.set(p.id, offset + 1);
    const record = journals.get(p.id)![offset];
    if (!record || record.playerId !== p.id || record.visitIndex !== local.length - 1 || record.dartIndex !== dart ||
        eventHit(record) !== hit || !Number.isSafeInteger(record.marks) || record.marks < 0 ||
        (record.goalCredits !== undefined && (!Array.isArray(record.goalCredits) ||
          record.goalCredits.some(g=>!g || !Number.isSafeInteger(g.segment) ||
            !((g.segment>=1&&g.segment<=20)||(g.segment>=25&&g.segment<=28)) ||
            !Number.isSafeInteger(g.marks)||g.marks<=0) ||
          record.goalCredits.reduce((n,g)=>n+g.marks,0)!==record.marks)) ||
        !Number.isFinite(record.scoredPoints) || record.scoredPoints < 0) {
      valid.set(p.id, false);
    } else if (visit.marks !== null) visit.marks += record.marks;
    visit.complete = dart === 2;
  }
  // An early finishing throw ends a short visit; do not pad it with invented MISS.
  for (const [i, v] of visits.entries()) {
    if (i < visits.length - 1 || state.winnerId || (state as any).forcedFinished ||
        state.players[state.currentPlayerIndex]?.id !== v.playerId || state.remainingDarts === 3) v.complete = true;
  }
  const players = state.players.map((p, index) => {
    const journal = journals.get(p.id)!;
    const ownVisits = byPlayer.get(p.id)!;
    const darts = ownVisits.reduce((n, v) => n + v.hits.length, 0);
    const complete = !!valid.get(p.id) && journal.length === darts;
    if (!complete) { incomplete = true; ownVisits.forEach(v => { v.marks = null; }); }
    const stats = complete ? computeCricketLegStats(legId,p.id,journal) : null;
    const performance = summarizeCricketPerformance(ownVisits, complete ? journal : [], complete && state.variant !== "enculette");
    return {
      id:p.id, name:p.name, index, team:teamMode && state.players.length === 4 ? index % 2 + 1 : null,
      score:p.score, closed:targets.filter(t => (p.marks[t] ?? 0) >= 3).length,
      tableMarks:targets.reduce((sum,t) => sum + Math.min(3, Math.max(0,p.marks[t] ?? 0)),0),
      darts, visits:ownVisits.length, stats, performance, active:!state.winnerId && !(state as any).forcedFinished && state.currentPlayerIndex === index,
      eliminated:state.eliminatedIds?.includes(p.id) ?? false,
    };
  });
  // Actual arrival order always wins over a provisional comparison.
  const official = [...new Set([...(state.finishOrder ?? []), ...(state.winnerId ? [state.winnerId] : [])])].filter(id => players.some(p => p.id === id));
  const order = new Map(official.map((id,i)=>[id,i]));
  const ranking = [...players].sort((a,b) => {
    const ai = order.get(a.id), bi = order.get(b.id);
    if (ai !== undefined || bi !== undefined) return (ai ?? Infinity) - (bi ?? Infinity);
    if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
    if (state.variant === "enculette") return b.score-a.score;
    // Progress indicator, not an official prediction of who wins at the round limit.
    return b.closed-a.closed || b.tableMarks-a.tableMarks ||
      (state.withPoints ? (state.cutThroat ? a.score-b.score : b.score-a.score) : 0);
  });
  return { players, visits, ranking, official, targetCount:targets.length, incomplete };
}
