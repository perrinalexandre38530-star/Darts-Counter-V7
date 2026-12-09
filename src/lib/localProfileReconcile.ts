// Absence in a legacy collection is NOT a deletion. Only explicit tombstones are.
export type ProfileDeletions = Record<string, number>;
const key = (scope: string | null) => `mss_profile_deletions_v1:${encodeURIComponent(scope || 'guest')}`;
const memory = new Map<string, ProfileDeletions>();
export function mergeProfileDeletions(a: ProfileDeletions, b: unknown): ProfileDeletions {
  const out = Object.assign(Object.create(null), a) as ProfileDeletions;
  if (b && typeof b === 'object' && !Array.isArray(b)) for (const [id, value] of Object.entries(b)) {
    if (id && typeof value === 'number' && Number.isFinite(value) && value > 0) out[id] = Math.max(out[id] || 0, value);
  }
  return out;
}
export function readProfileDeletions(scope: string | null): ProfileDeletions {
  const k = key(scope);
  let stored: unknown;
  try { stored = JSON.parse(localStorage.getItem(k) || '{}'); } catch {}
  return mergeProfileDeletions(memory.get(k) || {}, stored);
}
export function rememberProfileDeletions(scope: string | null, incoming: unknown): ProfileDeletions {
  const result = mergeProfileDeletions(readProfileDeletions(scope), incoming);
  memory.set(key(scope), result);
  try { localStorage.setItem(key(scope), JSON.stringify(result)); } catch {}
  return result;
}
export function profileRevision(p: any): number {
  return Math.max(0, ...[p?.createdAt, p?.updatedAt, p?.updated_at, p?.avatarUpdatedAt].map(v => Number(v) || Date.parse(String(v || '')) || 0));
}
export function filterDeletedProfiles<T>(rows: T[], deleted: ProfileDeletions): T[] {
  return rows.filter((p: any) => {
    const stamp = deleted[String(p?.id)] || 0;
    return p?.id && (!stamp || profileRevision(p) > stamp);
  });
}
export function reconcileLocalProfiles<T>(local: T[], remote: T[], deleted: ProfileDeletions, preferRemoteOnTie = false): T[] {
  const map = new Map<string, T>();
  for (const p of filterDeletedProfiles(local, deleted)) map.set(String((p as any).id), p);
  for (const p of filterDeletedProfiles(remote, deleted)) {
    const id = String((p as any).id), old = map.get(id);
    if (!old) map.set(id, p);
    else {
      const newer = profileRevision(p) > profileRevision(old) || (preferRemoteOnTie && profileRevision(p) === profileRevision(old));
      const first: any = newer ? old : p, last: any = newer ? p : old;
      map.set(id, { ...first, ...last, ...(first.privateInfo || last.privateInfo ? { privateInfo: { ...first.privateInfo, ...last.privateInfo } } : {}), ...(first.preferences || last.preferences ? { preferences: { ...first.preferences, ...last.preferences } } : {}) });
    }
  }
  return [...map.values()];
}
