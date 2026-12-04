import assert from "node:assert/strict";
import { createCompetitionPots, competitionPotCapacities, drawCompetitionGroups, validateGroupAssignments } from "../src/lib/tournaments/groupDraw";
import { buildInitialMatches, createTournamentDraft } from "../src/lib/tournaments/engine";
import { reassignPotPlayer, addPotPlayer, removePotPlayer, replacePotPlayer } from "../src/lib/tournaments/potAssignments";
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

// Group count determines pot count and hard per-pot capacities.
assert.deepEqual(competitionPotCapacities(16, 4), [4, 4, 4, 4]);
assert.deepEqual(competitionPotCapacities(18, 4), [5, 5, 4, 4]);
const eighteen = Array.from({ length: 18 }, (_, i) => ({ id: `test-${i}`, name: `Player ${i}`, rating: 100 - i }));
const fourPots = createCompetitionPots(eighteen, 4);
assert.equal(fourPots.length, 4);
assert.deepEqual(fourPots.map(p => p.playerIds.length), [5, 5, 4, 4]);

// Full chapeaux: an exchange must be atomic, balanced, and must preserve every participant.
const full = [
  { id: "c1", name: "Chapeau 1", playerIds: ["p1", "p2"] },
  { id: "c2", name: "Chapeau 2", playerIds: ["p3", "p4"] },
];
assert.throws(() => reassignPotPlayer(full, "p1", 1, { maxTargetSize: 2 }), /complet/);
assert.throws(() => reassignPotPlayer(full, "p1", 1, { swapWith: "p2" }), /destination/);
const swapped = reassignPotPlayer(full, "p1", 1, { swapWith: "p4", maxTargetSize: 2 });
assert.deepEqual(swapped[0].playerIds, ["p4", "p2"]);
assert.deepEqual(swapped[1].playerIds, ["p3", "p1"]);
assert.deepEqual(full[0].playerIds, ["p1", "p2"], "Original objects must not mutate");
assert.deepEqual(swapped.flatMap(p => p.playerIds).slice().sort(), ["p1","p2","p3","p4"]);
const moved = reassignPotPlayer([{ ...full[0] }, { ...full[1], playerIds: ["p3"] }], "p2", 1, { maxTargetSize: 2 });
assert.deepEqual(moved.map(p => p.playerIds), [["p1"], ["p3", "p2"]]);
assert.deepEqual(reassignPotPlayer(full, "p1", 0).map(p=>p.playerIds), full.map(p=>p.playerIds));
console.log("✅ Competition chapeau reassignment passed — full-pot swap, direct move, no duplicates.");


// Direct one-tap assignment: any free player can be inserted, and removal makes it free again.
const withOneFree = [
  { id: "c1", name: "Chapeau 1", playerIds: ["p1"] },
  { id: "c2", name: "Chapeau 2", playerIds: ["p3", "p4"] },
];
const added = addPotPlayer(withOneFree, "p2", 0, 2);
assert.deepEqual(added[0].playerIds, ["p1", "p2"]);
assert.throws(() => addPotPlayer(added, "p4", 0, 2), /déjà attribué/);
assert.throws(() => addPotPlayer(added, "p5", 0, 2), /complet/);
assert.deepEqual(removePotPlayer(added, "p2")[0].playerIds, ["p1"]);
assert.deepEqual(added[0].playerIds, ["p1", "p2"], "Add/remove must not mutate previous state");

// Replacing by an available player frees the incumbent and preserves the strict capacity.
const newFace = replacePotPlayer(full, "p2", "p5");
assert.deepEqual(newFace.map(p => p.playerIds), [["p1", "p5"], ["p3", "p4"]]);
assert.equal(newFace.flatMap(p => p.playerIds).includes("p2"), false, "Incumbent becomes available");
assert.deepEqual(full[0].playerIds, ["p1", "p2"], "Source not mutated");

// Replacing by a selected player from another full chapeau swaps the two positions, in one click.
const exchanged = replacePotPlayer(full, "p2", "p4");
assert.deepEqual(exchanged.map(p => p.playerIds), [["p1", "p4"], ["p3", "p2"]]);
assert.deepEqual(exchanged.flatMap(p => p.playerIds).slice().sort(), ["p1", "p2", "p3", "p4"]);
assert.throws(() => replacePotPlayer(full, "p1", "p2"), /même chapeau/);
assert.throws(() => replacePotPlayer(full, "p1", "p1"), /autre joueur/);
console.log("✅ Competition direct editing passed — add, remove, replace with free participant, one-click swap.");

console.log("✅ Competition draw regression passed — manual groups, seeded draw and groups_ko engine.");
