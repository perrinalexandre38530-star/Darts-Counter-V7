import { collectionItems, mergePrivateCollection } from "./accountCollectionMerge";
import { accountOwnedTeams, isOrganizationManagedTeam } from "../data/organizationDataBoundary";

// Remote private documents cannot import collective authority or delete a projection.
export function normalizePrivateTeams(payload: any) {
  return mergePrivateCollection({ items: accountOwnedTeams(collectionItems(payload)), deletions: payload?.deletions }, null);
}

// Remove only projections belonging to the explicitly known revoked organizations.
export function removeRevokedOrganizationTeams<T>(teams: T[], revoked: Set<string>): T[] {
  return teams.filter((team: any) => !(isOrganizationManagedTeam(team) && revoked.has(String(team.clubId || ""))));
}

// A server refresh is authoritative for cloud groups, not for unsubmitted local drafts.
export function reconcileCloudGroups<T extends { id: string }>(remote: T[], cached: T[]): T[] {
  const ids = new Set(remote.map(group => group.id));
  return [...remote, ...cached.filter(group => group.id.startsWith("grp_") && !ids.has(group.id))];
}

// Preserve inline cache bytes only when they still describe the selected media version.
export function preserveTeamImageCache<T extends Record<string, any>>(incoming: T, previous?: T): T {
  if (!previous) return incoming;
  const next: Record<string, any> = { ...incoming };
  for (const prefix of ["logo", "cover"]) {
    const key = prefix + "MediaKey", revision = prefix + "UpdatedAt", data = prefix + "DataUrl";
    if (!next[data] && previous[data] && next[key] === previous[key] &&
        Number(next[revision] || 0) === Number(previous[revision] || 0) &&
        next[prefix + "Url"] === previous[prefix + "Url"] &&
        (prefix !== "logo" || next.logoLibraryId === previous.logoLibraryId)) next[data] = previous[data];
  }
  return next as T;
}

// Only the account's own local-profile IDs belong in the private Teams UI.
// A name match or another owner's profile ID is never a membership proof.
export function ownGroupPlayerIds(members: any[], owner: string, groupId: string): string[] {
  return [...new Set(members.filter(member => member?.status === "active" && member.entityType === "local_profile" && member.ownerUserId === owner && member.groupIds?.includes(groupId))
    .map(member => String(member.localProfileId || "").trim()).filter(Boolean))].sort();
}
