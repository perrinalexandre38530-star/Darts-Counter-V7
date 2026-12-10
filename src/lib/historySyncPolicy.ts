// History V4 is authoritative; sync only actual finished matches, never conflict copies.
export const HISTORY_SYNC_MAX_BYTES = 512 * 1024;
export function historySyncEligible(record: any): boolean {
  const status = String(record?.status || "").toLowerCase();
  return !!record && !record.conflictOf && !["in_progress", "in-progress", "running", "active", "draft", "cancelled", "canceled"].includes(status);
}
export function historySyncDeletion(record: any): boolean {
  return !!record?.id && Number.isFinite(Number(record.deletedAt)) && Number(record.deletedAt) > 0 &&
    ["user_delete", "user_delete_fallback", "user_clear"].includes(String(record.reason));
}
export function historySyncDecision(localRevision: number | null, remoteRevision: number | null, remoteDeleted: boolean): "push" | "pull" | "none" {
  if (remoteDeleted) return "none"; // quarantine: never delete or overwrite a remote tombstone automatically
  if (localRevision == null) return remoteRevision == null ? "none" : "pull";
  if (remoteRevision == null || localRevision > remoteRevision) return "push";
  if (remoteRevision > localRevision) return "pull";
  return "none";
}
