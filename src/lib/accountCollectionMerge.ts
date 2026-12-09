// P3: collection absence is never a deletion. A tombstone is explicit and
// survives an empty cache, old backup or reconnect.
export type CollectionDeletions = Record<string, number>;
export type PrivateCollection = { items: any[]; deletions: CollectionDeletions };
export function collectionItemRevision(item: any): number {
  return Math.max(0, ...[item?.updatedAt, item?.updated_at, item?.avatarUpdatedAt, item?.createdAt, item?.created_at].map(v => Number(v) || Date.parse(String(v || '')) || 0));
}
export function mergeCollectionDeletions(...sources: unknown[]): CollectionDeletions {
  const out: CollectionDeletions = Object.create(null);
  for (const source of sources) if (source && typeof source === 'object' && !Array.isArray(source)) {
    for (const [id, stamp] of Object.entries(source)) if (id && typeof stamp === 'number' && Number.isFinite(stamp) && stamp > 0) out[id] = Math.max(out[id] || 0, stamp);
  }
  return out;
}
export function collectionItems(payload: any): any[] {
  return Array.isArray(payload) ? payload : Array.isArray(payload?.items) ? payload.items : [];
}
export function mergePrivateCollection(local: any, remote: any): PrivateCollection {
  const deletions = mergeCollectionDeletions(local?.deletions, remote?.deletions);
  const rows = new Map<string, any>();
  for (const row of [...collectionItems(local), ...collectionItems(remote)]) {
    const id = String(row?.id || '').trim();
    if (!id || deletions[id]) continue; // IDs of deleted entities are not reused.
    const old = rows.get(id);
    // Last (server) version wins ties: do not generate fresh timestamps for old snapshots.
    if (!old || collectionItemRevision(row) >= collectionItemRevision(old)) rows.set(id, row);
  }
  return { items: [...rows.values()].sort((a,b) => String(a.id).localeCompare(String(b.id))), deletions };
}
