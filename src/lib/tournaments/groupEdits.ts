import type { CompetitionPot } from "./groupDraw";

/** Pure group editor used before tournament creation. Partial edits are allowed, but duplicate
 * players, oversized groups and two entrants from one seeding pot are never permitted. */
export function editCompetitionGroup(
  groups: string[][],
  action: { kind: "remove"; playerId: string } |
          { kind: "add"; playerId: string; groupIndex: number } |
          { kind: "replace"; incumbentId: string; candidateId: string },
  options: { playerIds: string[]; pots?: CompetitionPot[] | null },
): string[][] {
  const validIds = new Set(options.playerIds);
  const next = groups.map(group => group.slice());
  const find = (id: string) => next.findIndex(group => group.includes(id));
  const assertId = (id: string) => {
    if (!validIds.has(id)) throw new Error("Ce joueur n'est pas inscrit au tournoi.");
    if (next.reduce((n, group) => n + group.filter(item => item === id).length, 0) > 1)
      throw new Error("Ce joueur figure plusieurs fois dans les poules.");
  };
  if (action.kind === "remove") {
    assertId(action.playerId);
    const groupIndex = find(action.playerId);
    if (groupIndex < 0) throw new Error("Joueur absent des poules.");
    next[groupIndex] = next[groupIndex].filter(id => id !== action.playerId);
  } else if (action.kind === "add") {
    assertId(action.playerId);
    if (find(action.playerId) !== -1) throw new Error("Ce joueur est déjà dans une poule.");
    if (!next[action.groupIndex]) throw new Error("Poule introuvable.");
    if (next[action.groupIndex].length >= Math.ceil(options.playerIds.length / groups.length)) {
      throw new Error("Cette poule est complète. Utilise Remplacer.");
    }
    next[action.groupIndex].push(action.playerId);
  } else {
    assertId(action.incumbentId);
    assertId(action.candidateId);
    if (action.incumbentId === action.candidateId) throw new Error("Choisis un autre joueur.");
    const source = find(action.incumbentId);
    if (source < 0) throw new Error("Joueur à remplacer absent de la poule.");
    const candidateGroup = find(action.candidateId);
    if (source === candidateGroup) throw new Error("Le joueur est déjà dans cette poule.");
    const incumbentPosition = next[source].indexOf(action.incumbentId);
    next[source][incumbentPosition] = action.candidateId;
    if (candidateGroup !== -1) {
      next[candidateGroup][next[candidateGroup].indexOf(action.candidateId)] = action.incumbentId;
    }
  }

  if (options.pots?.length) {
    const potById = new Map<string, number>();
    options.pots.forEach((pot, index) => pot.playerIds.forEach(id => potById.set(id, index)));
    for (const [index, group] of next.entries()) {
      const usedPots = new Set<number>();
      for (const id of group) {
        const seed = potById.get(id);
        if (seed === undefined) throw new Error("Tous les joueurs doivent avoir un chapeau pour utiliser les têtes de série.");
        if (usedPots.has(seed)) throw new Error(`Poule ${index + 1} : deux joueurs du même chapeau. Choisis un joueur d'un autre chapeau.`);
        usedPots.add(seed);
      }
    }
  }
  return next;
}
