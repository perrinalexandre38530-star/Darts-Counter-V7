import { jdcObjectiveForDart, JDC_TOTAL_VISITS, jdcVisitScore } from "./jdc";
import type { RacePlayer, RaceVisit } from "./jdcEngine";

export const JDC_PHASES = [
  { phase: 1, title: "SHANGHAI", range: "10–15", visits: 6 },
  { phase: 2, title: "DOUBLES", range: "D1–D20 + BULL", visits: 7 },
  { phase: 3, title: "SHANGHAI", range: "15–20", visits: 6 },
] as const;

export function jdcVisitTargets(index: number) {
  const targets = [0, 1, 2].map(i => jdcObjectiveForDart(index * 3 + i));
  return { phase: targets[0]!.phase, targets, label: targets[0]!.phase === 2 ? targets.map(t => t.label).join(" / ") : targets[0]!.label };
}

/** Validated visits only, indexed by participant and own visit, never by turn order. */
export function jdcTableRows(players: RacePlayer[], visits: RaceVisit[]) {
  const columns = players.map(p => new Map(visits.filter(v => v.playerId === p.id).map(v => [v.visitIndex, v])));
  return Array.from({length: JDC_TOTAL_VISITS}, (_, index) => ({
    index, ...jdcVisitTargets(index),
    cells: columns.map(column => {
      const visit = column.get(index);
      return visit ? { visit, ...jdcVisitScore(visit.darts, index) } : null;
    }),
  }));
}
