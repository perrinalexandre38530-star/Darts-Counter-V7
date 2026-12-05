import type { TournamentPlayer } from "./types";

/**
 * Competition group draw. Pure functions: can be used by creation, previews
 * and the tournament engine without regenerating or silently moving players.
 */
export type GroupDrawMode = "random" | "by_level" | "manual";
export type CompetitionPot = { id: string; name: string; playerIds: string[] };
export type GroupDrawPlan = {
  mode: GroupDrawMode;
  groupCount: number;
  groups: string[][];
  pots?: CompetitionPot[];
};

function shuffled<T>(values: T[], random: () => number): T[] {
  const result = values.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.min(0.999999999, Math.max(0, random())) * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function validateGroupAssignments(
  playerIds: string[],
  groups: string[][],
  groupCount: number,
  pots?: CompetitionPot[] | null,
): string[] {
  const errors: string[] = [];
  if (!Number.isInteger(groupCount) || groupCount < 1 || groups.length !== groupCount) {
    errors.push("Nombre de poules invalide.");
    return errors;
  }
  const eligible = new Set(playerIds);
  const seen = new Set<string>();
  if (eligible.size !== playerIds.length) errors.push("Des identifiants de joueurs sont en double.");
  for (const [index, group] of groups.entries()) {
    if (!Array.isArray(group)) { errors.push(`Poule ${index + 1} invalide.`); continue; }
    for (const rawId of group) {
      const id = String(rawId);
      if (!eligible.has(id)) errors.push(`Joueur inconnu dans la poule ${index + 1} : ${id}`);
      if (seen.has(id)) errors.push(`Joueur affecté plusieurs fois : ${id}`);
      seen.add(id);
    }
  }
  for (const id of eligible) if (!seen.has(id)) errors.push(`Joueur non affecté : ${id}`);
  const sizes = groups.map(group => group.length);
  if (sizes.length && Math.max(...sizes) - Math.min(...sizes) > 1) {
    errors.push("Les poules doivent avoir des tailles équilibrées (écart maximum : un joueur).");
  }
  if (pots?.length) {
    if (pots.length !== groupCount) errors.push("Le nombre de chapeaux doit correspondre au nombre de poules.");
    const potByPlayer = new Map<string, number>();
    for (let p = 0; p < pots.length; p++) {
      if (pots[p].playerIds.length > groupCount) {
        errors.push(`${pots[p].name} contient ${pots[p].playerIds.length} joueurs pour ${groupCount} poules : impossible d'en placer un seul par poule. Augmente le nombre de poules.`);
      }
      for (const id of pots[p].playerIds) {
        if (potByPlayer.has(id)) errors.push(`Joueur présent dans plusieurs chapeaux : ${id}`);
        potByPlayer.set(id, p);
      }
    }
    for (const id of playerIds) if (!potByPlayer.has(id)) errors.push(`Joueur sans chapeau : ${id}`);
    for (const [g, group] of groups.entries()) {
      const seenPots = new Set<number>();
      for (const id of group) {
        const pot = potByPlayer.get(id);
        if (pot === undefined) continue;
        if (seenPots.has(pot)) {
          errors.push(`Poule ${g + 1} : deux joueurs du même chapeau. Remplace un joueur par celui d'un autre chapeau.`);
          break;
        }
        seenPots.add(pot);
      }
    }
  }
  return errors;
}

/** Balanced maximum number of participants in each chapeau (extra places in the first pots). */
export function competitionPotCapacities(playerCount: number, potCount: number): number[] {
  const count = Math.max(1, Math.floor(potCount) || 1);
  const total = Math.max(0, Math.floor(playerCount) || 0);
  const min = Math.floor(total / count);
  const remainder = total % count;
  return Array.from({ length: count }, (_, index) => min + (index < remainder ? 1 : 0));
}

export function createCompetitionPots(
  players: TournamentPlayer[],
  potCount: number,
  ratings: Record<string, number> = {},
): CompetitionPot[] {
  const count = Math.max(1, Math.min(players.length || 1, Math.floor(potCount) || 1));
  const sorted = players.slice().sort((a, b) => {
    const ar = Number.isFinite(ratings[a.id]) && ratings[a.id] > 0 ? ratings[a.id] : Number.NEGATIVE_INFINITY;
    const br = Number.isFinite(ratings[b.id]) && ratings[b.id] > 0 ? ratings[b.id] : Number.NEGATIVE_INFINITY;
    return br - ar || (a.seed ?? Infinity) - (b.seed ?? Infinity) || a.id.localeCompare(b.id);
  });
  const pots = Array.from({ length: count }, (_, i) => ({
    id: `pot-${i + 1}`, name: `Chapeau ${i + 1}`, playerIds: [] as string[],
  }));
  const capacities = competitionPotCapacities(players.length, count);
  let current = 0;
  for (const player of sorted) {
    while (current < count - 1 && pots[current].playerIds.length >= capacities[current]) current++;
    pots[current].playerIds.push(player.id);
  }
  return pots;
}

export function drawCompetitionGroups(
  players: TournamentPlayer[],
  groupCount: number,
  mode: GroupDrawMode,
  options: { ratings?: Record<string, number>; pots?: CompetitionPot[]; manualGroups?: string[][]; random?: () => number } = {},
): GroupDrawPlan {
  const ids = players.map(player => String(player.id));
  const count = Math.max(1, Math.min(Math.max(1, ids.length), Math.floor(groupCount) || 1));
  if (new Set(ids).size !== ids.length) throw new Error("Un participant apparaît plusieurs fois.");
  if (mode === "manual") {
    const groups = options.manualGroups?.map(g => g.slice()) || [];
    const errors = validateGroupAssignments(ids, groups, count, options.pots);
    if (errors.length) throw new Error(errors.join(" "));
    return { mode, groupCount: count, groups, pots: options.pots };
  }
  const groups = Array.from({ length: count }, () => [] as string[]);
  const random = options.random || Math.random;
  if (mode === "random") {
    shuffled(ids, random).forEach((id, index) => groups[index % count].push(id));
  } else {
    const pots = options.pots || createCompetitionPots(players, count, options.ratings);
    const allPotIds = pots.flatMap(p => p.playerIds);
    if (allPotIds.length !== ids.length || new Set(allPotIds).size !== ids.length ||
      allPotIds.some(id => !ids.includes(id))) throw new Error("Les chapeaux ne couvrent pas exactement les inscrits.");
    if (pots.length !== count) throw new Error("Un chapeau par poule est obligatoire pour ce tirage.");
    // Strict invariant: no pot may contribute twice to one group. Every pot must have
    // at most one participant per group, otherwise the request is impossible.
    for (const pot of pots) {
      if (pot.playerIds.length > count) throw new Error(
        `${pot.name} contient ${pot.playerIds.length} joueurs pour ${count} poules. Choisis au moins ${pot.playerIds.length} poules pour un tirage par chapeaux.`,
      );
      const order = shuffled(Array.from({ length: count }, (_, i) => i), random)
        .sort((a, b) => groups[a].length - groups[b].length);
      shuffled(pot.playerIds, random).forEach((id, index) => {
        groups[order[index]].push(id);
      });
    }
  }
  const errors = validateGroupAssignments(ids, groups, count, mode === "by_level" ? options.pots || createCompetitionPots(players, count, options.ratings) : null);
  if (errors.length) throw new Error(errors.join(" "));
  return { mode, groupCount: count, groups, pots: options.pots };
}
