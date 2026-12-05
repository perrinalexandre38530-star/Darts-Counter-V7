import type { CompetitionPot } from "./groupDraw";

/** An immutable, atomic pot reassignment. Never duplicates or loses a participant. */
export function reassignPotPlayer(
  pots: CompetitionPot[],
  playerId: string,
  destination: number,
  options: { swapWith?: string; maxTargetSize?: number } = {},
): CompetitionPot[] {
  if (!pots[destination]) throw new Error("Chapeau de destination introuvable.");
  const source = pots.findIndex(p => p.playerIds.includes(playerId));
  if (source < 0) throw new Error("Le joueur n'est affecté à aucun chapeau.");
  if (source === destination) return pots.map(p => ({ ...p, playerIds: [...p.playerIds] }));
  if (pots.some((p, i) => p.playerIds.includes(playerId) && i !== source)) {
    throw new Error("Le joueur apparaît plusieurs fois.");
  }
  const swapWith = options.swapWith;
  if (swapWith) {
    if (swapWith === playerId || !pots[destination].playerIds.includes(swapWith)) {
      throw new Error("Choisis un joueur du chapeau de destination à échanger.");
    }
  } else if (options.maxTargetSize !== undefined &&
             pots[destination].playerIds.length >= options.maxTargetSize) {
    throw new Error("Ce chapeau est complet : choisis un joueur à échanger.");
  }
  const next = pots.map(p => ({ ...p, playerIds: [...p.playerIds] }));
  const sourcePos = next[source].playerIds.indexOf(playerId);
  next[source].playerIds.splice(sourcePos, 1);
  if (swapWith) {
    const targetPos = next[destination].playerIds.indexOf(swapWith);
    next[destination].playerIds[targetPos] = playerId;
    next[source].playerIds.splice(sourcePos, 0, swapWith);
  } else {
    next[destination].playerIds.push(playerId);
  }
  return next;
}


/** Immediately assign an available player to a chapeau that still has room. */
export function addPotPlayer(
  pots: CompetitionPot[], playerId: string, destination: number, capacity: number,
): CompetitionPot[] {
  if (!pots[destination]) throw new Error("Chapeau introuvable.");
  if (pots.some(pot => pot.playerIds.includes(playerId))) {
    throw new Error("Ce joueur est déjà attribué à un chapeau.");
  }
  if (pots[destination].playerIds.length >= capacity) {
    throw new Error("Ce chapeau est complet. Remplace un joueur pour modifier sa composition.");
  }
  return pots.map((pot, index) => ({
    ...pot, playerIds: index === destination ? [...pot.playerIds, playerId] : [...pot.playerIds],
  }));
}

/** Remove one participant from its current chapeau without changing any other assignment. */
export function removePotPlayer(pots: CompetitionPot[], playerId: string): CompetitionPot[] {
  if (!pots.some(pot => pot.playerIds.includes(playerId))) {
    throw new Error("Ce joueur n'est affecté à aucun chapeau.");
  }
  return pots.map(pot => ({
    ...pot, playerIds: pot.playerIds.filter(id => id !== playerId),
  }));
}

/**
 * One-click replacement.
 * - Available candidate: takes the incumbent's slot; incumbent becomes available.
 * - Candidate in a different chapeau: swaps their positions, preserving both capacities.
 * The original arrays are never mutated.
 */
export function replacePotPlayer(
  pots: CompetitionPot[], incumbentId: string, candidateId: string,
): CompetitionPot[] {
  if (incumbentId === candidateId) throw new Error("Choisis un autre joueur.");
  const source = pots.findIndex(pot => pot.playerIds.includes(incumbentId));
  if (source < 0) throw new Error("Le joueur à remplacer n'a plus de chapeau.");
  const destination = pots.findIndex(pot => pot.playerIds.includes(candidateId));
  if (source === destination) throw new Error("Ce joueur est déjà dans le même chapeau.");
  if (pots.some((pot, index) => index !== source && pot.playerIds.includes(incumbentId)) ||
      pots.some((pot, index) => index !== destination && pot.playerIds.includes(candidateId))) {
    throw new Error("Un joueur apparaît plusieurs fois.");
  }
  const next = pots.map(pot => ({ ...pot, playerIds: [...pot.playerIds] }));
  const incumbentPosition = next[source].playerIds.indexOf(incumbentId);
  next[source].playerIds[incumbentPosition] = candidateId;
  if (destination >= 0) {
    const candidatePosition = next[destination].playerIds.indexOf(candidateId);
    next[destination].playerIds[candidatePosition] = incumbentId;
  }
  return next;
}
