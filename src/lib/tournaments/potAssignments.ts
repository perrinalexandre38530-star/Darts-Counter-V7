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
