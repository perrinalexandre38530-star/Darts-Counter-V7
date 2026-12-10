/** Administrative and synthetic results belong to the fixture, not played history. */
export function isNonPlayedCompetitionHistory(row: any): boolean {
  const id = String(row?.id || row?.matchId || '');
  const summaries = [row, row?.meta, row?.summary, row?.payload, row?.payload?.summary];
  if (/^sim-/i.test(id) || summaries.some(s => s?.simulated === true)) return true;
  // Match Connect is an actual externally played match, not a score-only entry.
  if (row?.meta?.matchConnect || row?.payload?.meta?.matchConnect) return false;
  return /^manual-tour[_-]/i.test(id) || (summaries.some(s => s?.manualEntry === true) && summaries.some(s => s?.tournamentId || s?.tournamentMatchId));
}

/** Legacy copies created by score editing a linked fixture encode the original ID. */
export function legacyLinkedOriginalId(id: any): string {
  const match = /^manual-tour[_-].*?-linked_([\s\S]+)-\d{10,}$/.exec(String(id || ''));
  return match?.[1] || '';
}

export type CompetitionHistoryGroup = { id: string; name: string; historyIds: Set<string> };
export function buildCompetitionHistoryGroups(tournaments: any[], fixturesById: Record<string, any[]>, rows: any[]): CompetitionHistoryGroup[] {
  const groups = new Map<string, CompetitionHistoryGroup>();
  const add = (id: any, name: any, hid: any) => {
    const tid = String(id || '').trim(), matchId = String(hid || '').trim();
    if (!tid || !matchId) return;
    const current = groups.get(tid) || { id: tid, name: String(name || 'Compétition'), historyIds: new Set<string>() };
    if (name) current.name = String(name);
    current.historyIds.add(matchId);
    groups.set(tid, current);
  };
  for (const tour of tournaments || []) {
    const tid = String(tour?.id || '');
    if (!tid) continue;
    const links = [...(Array.isArray(tour.linkedMatches) ? tour.linkedMatches : []), ...(Array.isArray(tour.meta?.linkedMatches) ? tour.meta.linkedMatches : [])];
    for (const row of [...(fixturesById[tid] || []), ...links]) {
      const hid = String(row?.historyMatchId || (links.includes(row) ? row?.matchId : '') || '');
      const original = legacyLinkedOriginalId(hid) || legacyLinkedOriginalId(row?.resultData?.id);
      if (original) add(tid, tour.name, original);
      if (hid && !isNonPlayedCompetitionHistory({ ...row?.resultData, id: hid })) add(tid, tour.name, hid);
    }
  }
  for (const row of rows || []) {
    if (isNonPlayedCompetitionHistory(row)) continue;
    const scopes = [row?.competition, row?.meta?.competition, row?.payload?.competition, row?.payload?.config?.competition, row?.summary?.competition, row?.payload?.summary?.competition, row?.game?.competition, row?.meta, row?.summary, row?.payload?.summary, row?.game, row];
    for (const scope of scopes) {
      const tid = scope?.tournamentId || scope?.competitionId;
      if (tid) add(tid, groups.get(String(tid))?.name || scope?.tournamentName || scope?.competitionName || (scope !== row && scope !== row?.meta && scope !== row?.summary ? scope?.name : undefined), row?.id || row?.matchId);
    }
  }
  const available = new Set((rows || []).filter(r => !isNonPlayedCompetitionHistory(r)).map(r => String(r?.id || r?.matchId || '')));
  return Array.from(groups.values()).map(g => ({ ...g, historyIds: new Set([...g.historyIds].filter(id => available.has(id))) })).filter(g => g.historyIds.size > 0);
}
