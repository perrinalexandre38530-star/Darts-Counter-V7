/** Safe changes to results that have already propagated into a bracket. */
const TBD = "__TBD__";
const BYE = "__BYE__";
const isPlayed = (m: any) => ["done", "playing", "running"].includes(String(m?.status || "")) &&
  String(m?.winnerId || "") !== BYE && String(m?.aPlayerId || "") !== BYE && String(m?.bPlayerId || "") !== BYE;

/**
 * Returns copies; never mutates the input. Rejects corrections that would
 * silently invalidate an already-played downstream match.
 */
export function prepareMatchResultCorrection(all: any[], matchId: string, newWinnerId: string, viewKind: string, groupScoreChanged = false) {
  const matches = all.map(m => ({ ...m }));
  const original = matches.find(m => String(m.id) === String(matchId));
  if (!original) throw new Error("Rencontre introuvable.");
  const previous = String(original.winnerId || "");
  if ((previous === newWinnerId && !groupScoreChanged) || String(original.status || "") !== "done") return matches;

  const groupCorrection = String(original.phase || "") === "groups" ||
    (Number(original.stageIndex) === 0 && String(viewKind) === "groups_ko");
  if (groupCorrection && String(viewKind) === "groups_ko") {
    const later = matches.filter(m => ["ko", "repechage", "placement"].includes(String(m.phase)) || Number(m.stageIndex) > 0);
    if (later.some(isPlayed)) {
      if (previous !== newWinnerId) throw new Error("Cette correction modifierait les qualifications alors qu'un match de la phase finale ou de la consolante a déjà commencé. Corrige d'abord les matchs dépendants, ou reconstruis le tableau avec sauvegarde.");
      // A score-only correction remains possible after downstream play. It
      // updates standings but must not silently rewrite an already played KO.
      return matches;
    }
    // Phase finale/consolante non commencées: recalculate all first-round
    // qualification seeds from the newly corrected group standings.
    for (const match of later) {
      if (String(match.status || "pending") !== "pending") continue;
      if (Number(match.roundIndex ?? 0) === 0 &&
          !(match.aFromMatchId || match.bFromMatchId || match.aFromLoserMatchId || match.bFromLoserMatchId)) {
        match.aPlayerId = TBD;
        match.bPlayerId = TBD;
      }
    }
  }
  // BFS over direct winners/losers. Prevent correction when even a distant
  // downstream fixture was started, and release only the affected pending slot.
  if (previous === newWinnerId) return matches;
  const queue = [String(matchId)];
  const visited = new Set<string>();
  while (queue.length) {
    const source = queue.shift()!;
    if (visited.has(source)) continue;
    visited.add(source);
    for (const next of matches) {
      if (String(next.id) === source) continue;
      const aWinner = String(next.aFromMatchId || "") === source;
      const bWinner = String(next.bFromMatchId || "") === source;
      const aLoser = String(next.aFromLoserMatchId || "") === source;
      const bLoser = String(next.bFromLoserMatchId || "") === source;
      const sourceMatch = matches.find(m => String(m.id) === source);
      const routed = String(sourceMatch?.nextMatchId || "") === String(next.id);
      const slot = sourceMatch?.nextSlot;
      if (!(aWinner || bWinner || aLoser || bLoser || routed)) continue;
      if (isPlayed(next)) throw new Error("Impossible de corriger le vainqueur : un match dépendant est déjà joué ou en cours.");
      if (String(next.status || "pending") === "pending") {
        if (aWinner || aLoser || (routed && slot === "a")) next.aPlayerId = TBD;
        if (bWinner || bLoser || (routed && slot === "b")) next.bPlayerId = TBD;
      }
      queue.push(String(next.id));
    }
  }
  return matches;
}
