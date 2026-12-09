// Pure reconciliation. Absence is never a deletion; only explicit tombstones are.
export type CompetitionDocument = {
  tournament: any | null;
  matches: any[];
  deletedAt?: number;
  matchDeleted?: Record<string, number>;
};
export function syncStamp(value: any): number {
  const time = (v: any) => typeof v === 'number' ? v : Number(v) || Date.parse(v || '') || 0;
  return Math.max(0, time(value?.updatedAt), time(value?.updated_at), time(value?.createdAt), time(value?.created_at));
}
export function stableCompetitionJson(value: any): string {
  return JSON.stringify(value, (_key, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
}
export function normalizeCompetitionDocument(value: CompetitionDocument): CompetitionDocument {
  const deletedAt = Number(value.deletedAt || 0);
  if (deletedAt) return { tournament: null, matches: [], deletedAt };
  const matchDeleted = Object.fromEntries(Object.entries(value.matchDeleted || {}).filter(([,v]) => Number(v) > 0));
  const byId = new Map<string, any>();
  for (const match of value.matches || []) {
    const id = String(match?.id || '');
    if (!id || Object.prototype.hasOwnProperty.call(matchDeleted, id)) continue;
    if (!byId.has(id) || syncStamp(match) >= syncStamp(byId.get(id))) byId.set(id, match);
  }
  return { tournament: value.tournament || null, matches: [...byId.values()].sort((a,b) => (Number(a.stageIndex || 0)-Number(b.stageIndex || 0)) || (Number(a.groupIndex || 0)-Number(b.groupIndex || 0)) || (Number(a.roundIndex || 0)-Number(b.roundIndex || 0)) || (Number(a.orderIndex || 0)-Number(b.orderIndex || 0)) || (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0)), matchDeleted };
}
export function mergeCompetitionDocuments(local: CompetitionDocument, remote: CompetitionDocument): CompetitionDocument {
  // An old offline device/backup must never resurrect a deliberately removed tournament.
  const deletedAt = Math.max(Number(local.deletedAt || 0), Number(remote.deletedAt || 0));
  if (deletedAt) return { tournament: null, matches: [], deletedAt };
  const pick = (a: any, b: any) => !a ? b : !b ? a : syncStamp(a) > syncStamp(b) ? a : b;
  const matchDeleted = Object.fromEntries([...new Set([...Object.keys(local.matchDeleted || {}), ...Object.keys(remote.matchDeleted || {})])]
    .map(id => [id, Math.max(Number(local.matchDeleted?.[id] || 0), Number(remote.matchDeleted?.[id] || 0))]));
  const matches = new Map<string, any>();
  for (const m of [...(local.matches || []), ...(remote.matches || [])]) {
    if (m?.id) matches.set(String(m.id), pick(matches.get(String(m.id)), m));
  }
  return normalizeCompetitionDocument({ tournament: pick(local.tournament, remote.tournament), matches: [...matches.values()], matchDeleted });
}
export async function competitionDigest(value: CompetitionDocument): Promise<string> {
  const bytes = new TextEncoder().encode(stableCompetitionJson(normalizeCompetitionDocument(value)));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), x => x.toString(16).padStart(2, '0')).join('');
}
