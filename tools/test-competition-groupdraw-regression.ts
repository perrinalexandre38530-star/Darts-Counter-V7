import assert from "node:assert/strict";
import { createCompetitionPots, drawCompetitionGroups, validateGroupAssignments } from "../src/lib/tournaments/groupDraw";
import { buildInitialMatches, createTournamentDraft } from "../src/lib/tournaments/engine";
import type { TournamentPlayer } from "../src/lib/tournaments/types";

const players: TournamentPlayer[] = [
  { id: "p1", name: "One", rating: 90 },
  { id: "p2", name: "Two", rating: 80 },
  { id: "p3", name: "Three", rating: 60 },
  { id: "p4", name: "Four", rating: 45 },
];

const manualGroups = [["p1", "p3"], ["p2", "p4"]];
assert.deepEqual(validateGroupAssignments(players.map(p => p.id), manualGroups, 2), []);
assert.ok(validateGroupAssignments(players.map(p => p.id), [["p1", "p2"], ["p1", "p4"]], 2).some(x => x.includes("plusieurs fois")));
assert.ok(validateGroupAssignments(players.map(p => p.id), [["p1", "p2", "p3"], ["p4"]], 2).some(x => x.includes("équilibrées")));
assert.ok(validateGroupAssignments(players.map(p => p.id), [["p1", "p2"], ["p3"]], 2).some(x => x.includes("non affecté")));
const manual = drawCompetitionGroups(players, 2, "manual", { manualGroups });
assert.deepEqual(manual.groups, manualGroups);
assert.throws(() => drawCompetitionGroups(players, 2, "manual", { manualGroups: [["p1"], ["p2"]] }));
const pots = createCompetitionPots(players, 2, { p1: 90, p2: 80, p3: 60, p4: 45 });
assert.equal(pots.length, 2);
assert.deepEqual(pots[0].playerIds, ["p1", "p2"]);
const seeded = drawCompetitionGroups(players, 2, "by_level", { pots, random: () => 0.33 });
assert.deepEqual(validateGroupAssignments(players.map(p => p.id), seeded.groups, 2), []);
const random = drawCompetitionGroups(players, 2, "random", { random: () => 0.2 });
assert.deepEqual(validateGroupAssignments(players.map(p => p.id), random.groups, 2), []);

// Regression: groups_ko used to reference undefined `st` instead of `stRR`.
// Creation must generate the exact player pairings provided in the manual group draw.
const tournament = createTournamentDraft({
  name: "Competition guided draw regression",
  source: "local",
  players,
  game: { mode: "x01", rules: { start: 501, doubleOut: true } },
  stages: [
    { id: "rr", type: "round_robin", role: "groups", groups: 2, qualifiersPerGroup: 1, drawMode: "manual", groupAssignments: manualGroups },
    { id: "ko", type: "single_elim", role: "ko", name: "Finale" },
  ],
  viewKind: "groups_ko",
});
const matches = buildInitialMatches(tournament);
const playedGroupMatches = matches.filter(m => m.stageIndex === 0 && m.status === "pending");
assert.equal(playedGroupMatches.length, 2);
for (let index = 0; index < 2; index++) {
  const match = playedGroupMatches.find(m => m.groupIndex === index);
  assert.ok(match, `Poule ${index + 1} missing`);
  assert.deepEqual([match.aPlayerId, match.bPlayerId].sort(), manualGroups[index].slice().sort());
}
assert.ok(matches.some(m => m.stageIndex === 1 && m.groupIndex === -1));
console.log("✅ Competition draw regression passed — manual groups, seeded draw and groups_ko engine.");
