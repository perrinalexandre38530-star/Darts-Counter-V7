import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, "..");
const { buildOrganizationPlayerPool } = await import(join(root, "src/lib/tournaments/organizationPlayerPool.ts"));
const localProfiles = [
  { id: "local-mine", name: "Léa locale", avatar: null, raw: { id: "local-mine" }, origin: "local" },
  { id: "guest", name: "Invité", avatar: null, raw: { id: "guest" }, origin: "local" },
  { id: "other", name: "Hors club", avatar: null, raw: { id: "other" }, origin: "local" },
];
const members = [
  { entityType: "local_profile", ownerUserId: "user-a", localProfileId: "local-mine", displayName: "Léa locale", status: "active" },
  { entityType: "user", userId: "user-b", displayName: "Camille MSS", status: "active" },
  { entityType: "user", userId: "user-c", displayName: "Suspendu", status: "suspended" },
  { entityType: "local_profile", ownerUserId: "user-z", localProfileId: "other", displayName: "Autre local distant", status: "active" },
];
function pool(m = members, guests = []) {
  return buildOrganizationPlayerPool({ organizationId: "club-1", currentUserId: "user-a", members: m, localProfiles, invitedLocalIds: guests });
}
assert.deepEqual(pool().map(p => p.id), ["local-mine", "org:club-1:user:user-b", "org:club-1:profile:user-z:other"]);
assert.equal(pool().some(p => p.name === "Suspendu"), false, "suspended members never offered");
assert.equal(pool().some(p => p.id === "guest"), false, "local guest not visible by default");
assert.equal(pool([], []).length, 0, "offline / absent roster must not fall back to all local profiles");
assert.deepEqual(pool(members, ["guest"]).map(p => p.id), ["local-mine", "org:club-1:user:user-b", "org:club-1:profile:user-z:other", "guest"]);
assert.equal(pool(members, ["guest", "guest"]).filter(p => p.id === "guest").length, 1, "no duplicate guest");
assert.equal(pool(members, ["local-mine"]).filter(p => p.id === "local-mine").length, 1, "local member cannot be duplicated as guest");
const different = buildOrganizationPlayerPool({ organizationId: "club-2", currentUserId: "user-a", members: [members[1]], localProfiles, invitedLocalIds: [] });
assert.deepEqual(different.map(p => p.id), ["org:club-2:user:user-b"], "organization identity is isolated");

// Integration checks prevent reintroducing the old unrestricted carousel.
const createPage = readFileSync(join(root, "src/pages/TournamentCreate.tsx"), "utf8");
assert.match(createPage, /listOrganizationMembers\(userId, id\)/);
assert.match(createPage, /const profiles = React\.useMemo\(\(\) => \{\s*if \(competitionScope !== "team"\) return localProfiles/);
assert.match(createPage, /setTournamentGuestIds\(\[\]\)/);
assert.match(createPage, /<MssSelectorIconButton icon="plus" label="Ajouter ou créer un joueur extérieur à l’organisation"/);
assert.match(createPage, /<MssKillerCreateParticipantDialog/);
console.log("P25 ✓ organisation seule, membres actifs, invités explicites, ID stable, changement d'organisation, UI + et création");
