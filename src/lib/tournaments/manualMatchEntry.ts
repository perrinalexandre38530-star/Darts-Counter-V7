/**
 * Admin competition result entry. A result score alone never implies throws,
 * checkouts or per-leg statistics. Only explicitly entered evidence is stored.
 */
export type ManualLegInput = {
  winner: "a" | "b" | "";
  visitsA: string;
  visitsB: string;
  dartsA: string;
  dartsB: string;
};

export type ManualResultInput = {
  aId: string;
  bId: string;
  scoreA: number;
  scoreB: number;
  unit?: "legs" | "sets";
  legs: ManualLegInput[];
  overallVisitsA: string;
  overallVisitsB: string;
  fastestA: string;
  fastestB: string;
};

export function parseManualVisits(raw: string): number[] {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return [];
  return trimmed.split(/[\s,;/|]+/).filter(Boolean).map(token => {
    if (!/^\d{1,3}$/.test(token)) throw new Error(`Volée « ${token} » invalide : indique des points entiers entre 0 et 180.`);
    const value = Number(token);
    if (value > 180) throw new Error(`Volée ${value} impossible : maximum 180 points.`);
    return value;
  });
}

function enteredDarts(raw: string, label: string): number | null {
  const t = String(raw || "").trim();
  if (!t) return null;
  if (!/^\d+$/.test(t) || Number(t) < 1 || Number(t) > 500) throw new Error(`${label} : nombre de fléchettes invalide.`);
  return Number(t);
}

export function buildManualMatchSummary(input: ManualResultInput) {
  const { aId, bId, scoreA, scoreB } = input;
  if (!aId || !bId || aId === bId) throw new Error("Deux joueurs différents sont nécessaires.");
  if (![scoreA, scoreB].every(n => Number.isSafeInteger(n) && n >= 0 && n < 100)) throw new Error("Score final invalide.");
  if (scoreA === scoreB) throw new Error("Le résultat doit désigner un vainqueur.");
  const winnerId = scoreA > scoreB ? aId : bId;
  const submitted = (input.legs || []).filter(leg => leg.winner || leg.visitsA.trim() || leg.visitsB.trim() || leg.dartsA.trim() || leg.dartsB.trim());
  const aggregate: Record<string, number[]> = { [aId]: [], [bId]: [] };
  const explicitDarts: Record<string, number[]> = { [aId]: [], [bId]: [] };
  const derivedLegs = submitted.map((raw, index) => {
    const visitsA = parseManualVisits(raw.visitsA);
    const visitsB = parseManualVisits(raw.visitsB);
    const dartsA = enteredDarts(raw.dartsA, `Leg ${index + 1}, joueur A`);
    const dartsB = enteredDarts(raw.dartsB, `Leg ${index + 1}, joueur B`);
    if (dartsA != null && visitsA.length && dartsA > visitsA.length * 3) throw new Error(`Leg ${index + 1} : le joueur A ne peut pas avoir plus de 3 fléchettes par volée renseignée.`);
    if (dartsB != null && visitsB.length && dartsB > visitsB.length * 3) throw new Error(`Leg ${index + 1} : le joueur B ne peut pas avoir plus de 3 fléchettes par volée renseignée.`);
    aggregate[aId]!.push(...visitsA);
    aggregate[bId]!.push(...visitsB);
    if (dartsA != null) explicitDarts[aId]!.push(dartsA);
    if (dartsB != null) explicitDarts[bId]!.push(dartsB);
    const legWinner = raw.winner === "a" ? aId : raw.winner === "b" ? bId : "";
    const legPerPlayer: Record<string, any> = {};
    for (const [id, visits, darts] of [[aId, visitsA, dartsA], [bId, visitsB, dartsB]] as const) {
      const total = visits.reduce((a, b) => a + b, 0);
      legPerPlayer[id] = {
        ...(visits.length ? { visits: visits.length, bestVisit: Math.max(...visits), pointsScored: total } : {}),
        ...(darts != null ? { darts, ...(visits.length ? { avg3: Math.round(total * 300 / darts) / 100 } : {}) } : {}),
      };
    }
    const summary: any = {
      winnerId: legWinner || null,
      manualVisitScores: { [aId]: visitsA, [bId]: visitsB },
      visitsHistoryByPlayer: {
        [aId]: visitsA.map((score, i) => ({ index: i, score })),
        [bId]: visitsB.map((score, i) => ({ index: i, score })),
      },
      perPlayer: legPerPlayer,
    };
    if (dartsA != null || dartsB != null) summary.dartsByPlayer = {
      ...(dartsA != null ? { [aId]: dartsA } : {}),
      ...(dartsB != null ? { [bId]: dartsB } : {}),
    };
    return { id: `manual-leg-${index + 1}`, label: `Leg ${index + 1}`, setNo: input.unit === "sets" ? undefined : 1, legNo: index + 1, winnerId: legWinner || null, summary };
  });
  const markedWinsA = submitted.filter(row => row.winner === "a").length;
  const markedWinsB = submitted.filter(row => row.winner === "b").length;
  // Partial leg logs are allowed, but must never contradict the official score.
  if (input.unit !== "sets" && (markedWinsA > scoreA || markedWinsB > scoreB)) throw new Error("Les vainqueurs des legs saisis dépassent le score final.");
  if (input.unit !== "sets" && submitted.length > scoreA + scoreB) throw new Error("Plus de legs renseignés que de manches jouées.");
  if (!submitted.length) {
    aggregate[aId] = parseManualVisits(input.overallVisitsA);
    aggregate[bId] = parseManualVisits(input.overallVisitsB);
  } else if (String(input.overallVisitsA || "").trim() || String(input.overallVisitsB || "").trim()) {
    throw new Error("Choisis soit les volées globales, soit les volées leg par leg pour éviter de les compter deux fois.");
  }
  const perPlayer: Record<string, any> = {};
  const bestVisitByPlayer: Record<string, number> = {};
  const pointsByPlayer: Record<string, number> = {};
  const visitsByPlayer: Record<string, number> = {};
  const dartsByPlayer: Record<string, number> = {};
  const avg3ByPlayer: Record<string, number> = {};
  for (const id of [aId, bId]) {
    const visits = aggregate[id] || [];
    const total = visits.reduce((sum, score) => sum + score, 0);
    perPlayer[id] = {};
    if (visits.length) {
      perPlayer[id].visits = visits.length;
      perPlayer[id].bestVisit = Math.max(...visits);
      perPlayer[id].pointsScored = total;
      bestVisitByPlayer[id] = Math.max(...visits);
      pointsByPlayer[id] = total;
      visitsByPlayer[id] = visits.length;
    }
    // Total darts is only complete if every leg has its explicitly recorded count.
    if (input.unit !== "sets" && submitted.length === scoreA + scoreB && submitted.length && (explicitDarts[id] || []).length === submitted.length) {
      const darts = (explicitDarts[id] || []).reduce((sum, n) => sum + n, 0);
      dartsByPlayer[id] = darts;
      const completeVisits = derivedLegs.every(leg => (leg.summary.manualVisitScores[id] || []).length > 0);
      if (completeVisits) avg3ByPlayer[id] = Math.round(total * 300 / darts) / 100;
      perPlayer[id].darts = darts;
      if (completeVisits) perPlayer[id].avg3 = avg3ByPlayer[id];
    }
  }
  const fastestLegByPlayer: Record<string, number> = {};
  const fastestA = enteredDarts(input.fastestA, "Meilleure descente A");
  const fastestB = enteredDarts(input.fastestB, "Meilleure descente B");
  if (fastestA != null) fastestLegByPlayer[aId] = fastestA;
  if (fastestB != null) fastestLegByPlayer[bId] = fastestB;
  const bestThreeVisitsByPlayer: Record<string, number> = {};
  // Never span a leg boundary to calculate the best run.
  for (const id of [aId, bId]) {
    const series = derivedLegs.length
      ? derivedLegs.map(leg => leg.summary.manualVisitScores[id] as number[])
      : []; // Global visits do not identify leg boundaries.
    for (const values of series) for (let i = 0; i + 2 < values.length; i++) {
      const sum = values[i]! + values[i + 1]! + values[i + 2]!;
      bestThreeVisitsByPlayer[id] = Math.max(bestThreeVisitsByPlayer[id] || 0, sum);
    }
  }
  return {
    winnerId,
    summary: {
      manualEntry: true,
      winnerId,
      scoreA, scoreB,
      ...(input.unit === "sets" ? {setsWon: { [aId]: scoreA, [bId]: scoreB }, ...(submitted.length && markedWinsA+markedWinsB===submitted.length ? {legsWon:{[aId]:markedWinsA,[bId]:markedWinsB}} : {})} : {legsWon: { [aId]: scoreA, [bId]: scoreB }}),
      legs: derivedLegs,
      manualVisitScores: aggregate,
      visitsHistoryByPlayer: {
        [aId]: aggregate[aId]!.map((score, index) => ({ index, score })),
        [bId]: aggregate[bId]!.map((score, index) => ({ index, score })),
      },
      perPlayer, bestVisitByPlayer, pointsByPlayer, visitsByPlayer,
      dartsByPlayer, avg3ByPlayer, fastestLegByPlayer, bestThreeVisitsByPlayer,
    },
  };
}
