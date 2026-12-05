/**
 * Sélection des rencontres pour le centre de matchs sous l'onglet POULES.
 * Les phases KO et consolante conservent leurs cases "à déterminer" : elles
 * doivent être visibles avant les qualifications. Aucun classement n'est recalculé ici.
 */
export type PoolFixtureStage = "groups" | "ko" | "repechage";

export type FixtureRow = {
  id?: string | number | null;
  groupIndex?: number | null;
  roundIndex?: number | null;
  orderIndex?: number | null;
  status?: string | null;
  aPlayerId?: string | null;
  bPlayerId?: string | null;
  [property: string]: unknown;
};

export function sortedUniqueRounds(matches: readonly FixtureRow[]): number[] {
  return Array.from(new Set(matches.map((m) => Number(m?.roundIndex ?? 0))
    .filter((round) => Number.isInteger(round) && round >= 0)))
    .sort((a, b) => a - b);
}

/** Préserve l'ordre poule, tour, numéro du match ; dédoublonne les IDs connus. */
export function selectPhaseFixtures(
  matches: readonly FixtureRow[],
  options: { groupIndex?: number | null; roundIndex?: number | null } = {},
): FixtureRow[] {
  const seen = new Set<string>();
  return matches.filter((m) => {
    if (!m || typeof m !== "object") return false;
    if (options.groupIndex != null && Number(m.groupIndex ?? -1) !== options.groupIndex) return false;
    if (options.roundIndex != null && Number(m.roundIndex ?? 0) !== options.roundIndex) return false;
    const id = m.id == null ? "" : String(m.id);
    if (id && seen.has(id)) return false;
    if (id) seen.add(id);
    return true;
  }).sort((a, b) =>
    Number(a.groupIndex ?? 0) - Number(b.groupIndex ?? 0) ||
    Number(a.roundIndex ?? 0) - Number(b.roundIndex ?? 0) ||
    Number(a.orderIndex ?? 0) - Number(b.orderIndex ?? 0));
}
