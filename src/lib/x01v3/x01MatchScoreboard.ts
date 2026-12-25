export type X01BoardMember = { id: string; name: string; avatarUrl?: string | null; color?: string };
export type X01BoardRow = X01BoardMember & {
  sets: number;
  legs: number;
  remaining: number;
  color?: string;
  members?: X01BoardMember[];
};
type TeamView = {
  id: string;
  name: string;
  avatarUrl?: string | null;
  logoDataUrl?: string | null;
  color?: string;
  players: Array<{ id: string; name: string; avatar?: string | null }>;
};
type Counters = Record<string, number>;
type Input = {
  isTeamsMode: boolean;
  players: X01BoardMember[];
  teams: TeamView[] | null;
  scores: Counters;
  setsWon?: Counters;
  legsWon?: Counters;
  teamSetsWon?: Counters;
  teamLegsWon?: Counters;
  startScore: number;
  activePlayerId?: string | null;
  playing: boolean;
};

/** Read-only projection. In doubles the engine stores the same remaining
 * score on every member of a team; never sum member scores or leg counters. */
export function projectX01MatchBoard(input: Input): { rows: X01BoardRow[]; activeRowId: string | null } {
  const { isTeamsMode, players, teams, scores, startScore } = input;
  const activePlayerId = input.playing && input.activePlayerId != null ? String(input.activePlayerId) : null;
  if (isTeamsMode) {
    if (!teams || teams.length !== 2 || teams.some(team => !team.players.length)) return { rows: [], activeRowId: null };
    const rows = teams.map(team => ({
      id: String(team.id),
      name: team.name || "—",
      avatarUrl: team.avatarUrl || team.logoDataUrl,
      color: team.color,
      members: team.players.map(p => ({ id: String(p.id), name: p.name || "—", avatarUrl: p.avatar })),
      sets: input.teamSetsWon?.[team.id] ?? 0,
      legs: input.teamLegsWon?.[team.id] ?? 0,
      remaining: team.players.map(p => scores[p.id]).find(score => score != null && Number.isFinite(score)) ?? startScore,
    }));
    return { rows, activeRowId: rows.find(row => row.members.some(p => p.id === activePlayerId))?.id ?? null };
  }
  if (players.length !== 2) return { rows: [], activeRowId: null };
  const rows = players.map(p => ({
    ...p, id: String(p.id),
    sets: input.setsWon?.[p.id] ?? 0,
    legs: input.legsWon?.[p.id] ?? 0,
    remaining: scores[p.id] ?? startScore,
  }));
  return { rows, activeRowId: rows.find(row => row.id === activePlayerId)?.id ?? null };
}
