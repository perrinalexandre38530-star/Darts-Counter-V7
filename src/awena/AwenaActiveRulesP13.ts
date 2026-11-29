// Read-only, screen-scoped configuration snapshot. No player data or network.
export type ActiveSportRules = { sport: string; mode: string; lines: string[] };
let active: ActiveSportRules | undefined;
export function publishActiveSportRules(value: ActiveSportRules): () => void {
  active = value;
  return () => { if (active === value) active = undefined; };
}
export function getActiveSportRules(sport: string, route: string) {
  return active?.sport === sport && route === `${sport} config` ? active : undefined;
}
export const yesNo = (v: boolean) => v ? 'oui' : 'non';
export const specialRule = (v: string) => ({point:'but compté', forbidden_stat:'interdit, enregistré en statistique', stat_only:'statistique uniquement', plus_one_scoring_team:'+1 au camp qui marque', minus_one_conceding_team:'−1 au camp qui encaisse', forbidden:'interdit', cancel_goal:'annulation du but', suspend:'but suspendu'} as Record<string,string>)[v] ?? 'non précisé';
