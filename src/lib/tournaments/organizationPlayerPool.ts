/**
 * Participants offered by a competition hosted by an organization.
 *
 * Important: a tournament guest is NOT an organization member. Membership
 * comes only from the organization roster, never a name match or a local
 * profile's mere presence on the device.
 */
export type CompetitionProfileChoice = {
  id: string;
  name: string;
  avatar: string | null;
  raw: any;
  origin: "member" | "guest" | "local";
};

export type CompetitionOrganizationMember = {
  membershipId?: string;
  entityType?: "user" | "local_profile";
  userId?: string;
  ownerUserId?: string;
  localProfileId?: string;
  displayName?: string;
  avatarUrl?: string;
  status?: string;
};

/** Stable IDs for cloud members who don't have a profile on this device. */
export function tournamentOrganizationMemberId(
  member: CompetitionOrganizationMember,
  organizationId: string,
  localProfiles: CompetitionProfileChoice[],
  currentUserId: string,
): string {
  const profileId = String(member.localProfileId || "").trim();
  const ownerId = String(member.ownerUserId || "").trim();
  const localMatch = member.entityType === "local_profile" && profileId
    && ownerId === currentUserId
    && localProfiles.some((profile) => profile.id === profileId);
  if (localMatch) return profileId;
  if (member.entityType === "local_profile") {
    return `org:${organizationId}:profile:${ownerId}:${profileId || member.membershipId || "unknown"}`;
  }
  return `org:${organizationId}:user:${String(member.userId || member.membershipId || "unknown")}`;
}

export function buildOrganizationPlayerPool({
  organizationId, currentUserId, members, localProfiles, invitedLocalIds,
}: {
  organizationId: string;
  currentUserId: string;
  members: CompetitionOrganizationMember[];
  localProfiles: CompetitionProfileChoice[];
  invitedLocalIds: string[];
}): CompetitionProfileChoice[] {
  const output: CompetitionProfileChoice[] = [];
  const seen = new Set<string>();
  for (const member of members) {
    if (member.status !== "active") continue;
    const id = tournamentOrganizationMemberId(member, organizationId, localProfiles, currentUserId);
    if (!id || seen.has(id)) continue;
    const local = localProfiles.find((profile) => profile.id === id);
    output.push({
      id,
      name: String(member.displayName || local?.name || "Membre MSS").trim() || "Membre MSS",
      avatar: member.avatarUrl || local?.avatar || null,
      raw: local?.raw || member,
      origin: "member",
    });
    seen.add(id);
  }
  // Only guests explicitly added for THIS tournament appear beside members.
  for (const id of invitedLocalIds) {
    if (seen.has(id)) continue;
    const local = localProfiles.find((profile) => profile.id === id);
    if (local) {
      output.push({ ...local, origin: "guest" });
      seen.add(id);
    }
  }
  return output;
}
