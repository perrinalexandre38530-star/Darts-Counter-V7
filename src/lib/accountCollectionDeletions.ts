import { accountScopedLocalStorageKey, getAccountScopeId } from './accountScope';
import { mergeCollectionDeletions, type CollectionDeletions } from './accountCollectionMerge';
export type PrivateDeletionType = 'bots' | 'dart_sets' | 'teams';
const key = (type: PrivateDeletionType, uid: string) => accountScopedLocalStorageKey(`mss_p3_deleted_${type}`, uid);
const cache = new Map<string, { raw: string | null; value: CollectionDeletions }>();
export function readCollectionDeletions(type: PrivateDeletionType, uid = getAccountScopeId()): CollectionDeletions {
  if (!uid) return {};
  const k = key(type, uid), old = cache.get(k);
  try {
    const raw = localStorage.getItem(k);
    if (old && old.raw === raw) return old.value;
    const value = mergeCollectionDeletions(old?.value, JSON.parse(raw || '{}'));
    cache.set(k, { raw, value });
    return value;
  } catch { return old?.value || {}; }
}
export function rememberCollectionDeletions(type: PrivateDeletionType, incoming: unknown, uid = getAccountScopeId()): CollectionDeletions {
  const result = mergeCollectionDeletions(readCollectionDeletions(type, uid), incoming);
  if (uid) {
    const k = key(type, uid), raw = JSON.stringify(result);
    try { localStorage.setItem(k, raw); cache.set(k, { raw, value: result }); }
    catch (error) { cache.set(k, { raw: cache.get(k)?.raw ?? null, value: result }); console.warn('[account-sync] deletion journal not durable', error); }
  }
  return result;
}
