import { normalizeCompetitionDocument, stableCompetitionJson, type CompetitionDocument } from './competitionSyncMerge';

// A delta is valid only against the exact server revision used to construct it.
export type CompetitionDelta = { tournament?: any; matches: any[]; matchDeleted: Record<string, number> };
const same = (a: any, b: any) => stableCompetitionJson(a) === stableCompetitionJson(b);
const bytes = (v: any) => new TextEncoder().encode(stableCompetitionJson(v)).length;
export function applyCompetitionDelta(base: CompetitionDocument, delta: CompetitionDelta): CompetitionDocument {
  const matches = new Map((base.matches || []).map(m => [String(m.id), m]));
  for (const m of delta.matches) matches.set(String(m.id), m);
  return normalizeCompetitionDocument({
    tournament: delta.tournament ?? base.tournament,
    matches: [...matches.values()],
    matchDeleted: { ...base.matchDeleted, ...delta.matchDeleted },
    deletedAt: base.deletedAt,
  });
}
export function buildCompetitionDelta(base: CompetitionDocument, next: CompetitionDocument): CompetitionDelta | null {
  base = normalizeCompetitionDocument(base);
  next = normalizeCompetitionDocument(next);
  // New documents and whole-competition tombstones use the original RPC.
  if (base.deletedAt || next.deletedAt || !base.tournament || !next.tournament || base.tournament.id !== next.tournament.id) return null;
  const previous = new Map(base.matches.map(m => [String(m.id),m]));
  const delta: CompetitionDelta = { matches: next.matches.filter(m => !same(previous.get(String(m.id)),m)), matchDeleted: {} };
  if (!same(base.tournament,next.tournament)) delta.tournament = next.tournament;
  delta.matchDeleted = Object.fromEntries(Object.entries(next.matchDeleted || {}).filter(([id,stamp]) => Number(stamp) > Number(base.matchDeleted?.[id] || 0)));
  // Never send an ambiguous delta; verify that it exactly reconstructs target.
  if (!same(applyCompetitionDelta(base,delta),next) || bytes(delta) >= bytes(next)) return null;
  return delta;
}

export function competitionRetryDelay(message: string, failures: number): number {
  if (/Local competitions changed|REVISION_CONFLICT/i.test(message)) return 1000;
  if (/429|quota|rate.?limit|too many requests|402|payment|usage limit|exceed/i.test(message)) return Math.min(900000, 120000 * 2 ** Math.min(3,Math.max(0,failures-1)));
  return Math.min(300000, 30000 * 2 ** Math.min(4,Math.max(0,failures-1)));
}
