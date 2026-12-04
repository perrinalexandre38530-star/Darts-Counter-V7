import assert from "node:assert/strict";
import { createCompetitionPots, competitionPotCapacities, drawCompetitionGroups, validateGroupAssignments } from "../src/lib/tournaments/groupDraw";
import { buildInitialMatches, createTournamentDraft } from "../src/lib/tournaments/engine";
import { reassignPotPlayer, addPotPlayer, removePotPlayer, replacePotPlayer } from "../src/lib/tournaments/potAssignments";
import { editCompetitionGroup } from "../src/lib/tournaments/groupEdits";
import { computePoolStandings, normalizePoolStandingsRules } from "../src/lib/tournaments/poolStandings";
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

// Strict seed-pots: each pool receives at most ONE player from each hat.
const sixteen = Array.from({length:16}, (_, i) => ({ id: `seed-${i}`, name: `Joueur ${i+1}`, rating: 100 - i }));
const seedPots = createCompetitionPots(sixteen, 4);
const seededGroups = drawCompetitionGroups(sixteen, 4, "by_level", { pots: seedPots, random: () => .48 }).groups;
assert.equal(seededGroups.length, 4);
assert.ok(seededGroups.every(g=>g.length===4));
assert.deepEqual(validateGroupAssignments(sixteen.map(p=>p.id), seededGroups, 4, seedPots), []);
for(const group of seededGroups){
  assert.equal(new Set(group.map(id=>seedPots.findIndex(p=>p.playerIds.includes(id)))).size,4);
}
const invalidSeedGroups = seededGroups.map(g=>g.slice());
const sameSeedDifferentPool = seedPots[0].playerIds[1];
const holder = invalidSeedGroups.findIndex(g=>g.includes(sameSeedDifferentPool));
const copySeed0 = seedPots[0].playerIds[0];
const origin = invalidSeedGroups.findIndex(g=>g.includes(copySeed0));
assert.notEqual(origin,holder);
const targetId = invalidSeedGroups[holder].find(id => !seedPots[0].playerIds.includes(id))!;
invalidSeedGroups[holder][invalidSeedGroups[holder].indexOf(targetId)]=copySeed0;
invalidSeedGroups[origin][invalidSeedGroups[origin].indexOf(copySeed0)]=targetId;
assert.ok(validateGroupAssignments(sixteen.map(p=>p.id), invalidSeedGroups,4,seedPots).some(e=>e.includes("même chapeau")));
assert.throws(()=>drawCompetitionGroups(sixteen,4,"manual",{manualGroups:invalidSeedGroups,pots:seedPots}),/même chapeau/);
// 18 entrants in 4 hats cannot obey the one-per-pot rule; fail explicitly.
assert.throws(()=>drawCompetitionGroups(eighteen,4,"by_level",{pots:fourPots}),/Choisis au moins 5 poules/);
assert.deepEqual(validateGroupAssignments(eighteen.map(p=>p.id),
  drawCompetitionGroups(eighteen,4,"random").groups,4),[]);
const seed0a = seedPots[0].playerIds[0], seed0b=seedPots[0].playerIds[1];
const otherPotId = seedPots[1].playerIds.find(id=>!seededGroups[origin].includes(id))!;
const validSwap=editCompetitionGroup(seededGroups,{kind:"replace",incumbentId:seed0a,candidateId:seed0b},
 {playerIds:sixteen.map(p=>p.id),pots:seedPots});
assert.deepEqual(validateGroupAssignments(sixteen.map(p=>p.id),validSwap,4,seedPots),[]);
assert.deepEqual(validateGroupAssignments(sixteen.map(p=>p.id),seededGroups,4,seedPots),[], "Original draw unchanged");
assert.throws(()=>editCompetitionGroup(seededGroups,{kind:"replace",incumbentId:seed0a,candidateId:otherPotId},
 {playerIds:sixteen.map(p=>p.id),pots:seedPots}),/même chapeau/);
// A removed player can be added back; an incomplete schedule is never accepted at creation.
const partial=editCompetitionGroup(seededGroups,{kind:"remove",playerId:seed0a},
 {playerIds:sixteen.map(p=>p.id),pots:seedPots});
assert.ok(validateGroupAssignments(sixteen.map(p=>p.id),partial,4,seedPots).some(e=>e.includes("non affecté")));
const reinstated=editCompetitionGroup(partial,{kind:"add",playerId:seed0a,groupIndex:origin},
 {playerIds:sixteen.map(p=>p.id),pots:seedPots});
assert.deepEqual(validateGroupAssignments(sixteen.map(p=>p.id),reinstated,4,seedPots),[]);
const noSeedSwap=editCompetitionGroup(seededGroups,{kind:"replace",incumbentId:seed0a,candidateId:otherPotId},
 {playerIds:sixteen.map(p=>p.id)});
assert.deepEqual(validateGroupAssignments(sixteen.map(p=>p.id),noSeedSwap,4),[]);
console.log("✅ Competition strict seed-group invariant & editable pools passed.");

// Regression P7: a purely manual composition starts empty and builds one entrant
// per pot and per group; impossible hat collisions are rejected while editing.
const completelyEmpty = Array.from({ length: 4 }, () => [] as string[]);
assert.ok(validateGroupAssignments(sixteen.map(p => p.id), completelyEmpty, 4, seedPots).some(e => e.includes("non affecté")));
const seedFirst = editCompetitionGroup(completelyEmpty,
 {kind:"add",playerId:seedPots[0].playerIds[0],groupIndex:0},
 {playerIds:sixteen.map(p=>p.id),pots:seedPots});
assert.throws(() => editCompetitionGroup(seedFirst,
 {kind:"add",playerId:seedPots[0].playerIds[1],groupIndex:0},
 {playerIds:sixteen.map(p=>p.id),pots:seedPots}), /même chapeau/);
let composedManual = completelyEmpty;
for (const pot of seedPots) {
  pot.playerIds.forEach((id, groupIndex) => {
    composedManual = editCompetitionGroup(composedManual,
      {kind:"add",playerId:id,groupIndex},
      {playerIds:sixteen.map(p=>p.id),pots:seedPots});
  });
}
assert.deepEqual(validateGroupAssignments(sixteen.map(p=>p.id), composedManual,4,seedPots),[]);
assert.deepEqual(drawCompetitionGroups(sixteen,4,"manual",{
 manualGroups:composedManual,pots:seedPots,
}).groups,composedManual);
console.log("✅ Competition P7 manual composition — empty groups, hats constraint and final validation.");

// P8: points, rankings and direct confrontations are real match engine inputs,
// and are shared between the display and the qualifying slots.
const standingsMatches: any[] = [
  {status:"done",aPlayerId:"p1",bPlayerId:"p2",winnerId:"p1",scoreA:2,scoreB:1},
  {status:"done",aPlayerId:"p3",bPlayerId:"p4",winnerId:"p3",scoreA:1,scoreB:0},
  {status:"done",aPlayerId:"p2",bPlayerId:"p3",winnerId:"p2",scoreA:8,scoreB:0},
];
const defaultRank=computePoolStandings(["p1","p2","p3","p4"],standingsMatches);
assert.equal(defaultRank.find(row=>row.id==="p1")?.points,2);
assert.equal(defaultRank.find(row=>row.id==="p2")?.points,2);
const customPoints=computePoolStandings(["p1","p2","p3","p4"],standingsMatches,
  {winPoints:3,drawPoints:1,lossPoints:1,ranking:"points",tieBreak:"scored"});
assert.equal(customPoints.find(row=>row.id==="p2")?.points,4);
assert.equal(customPoints.find(row=>row.id==="p4")?.points,1);
assert.deepEqual(customPoints.slice(0,2).map(row=>row.id),["p2","p1"]);
const byGoals=computePoolStandings(["p1","p2","p3","p4"],standingsMatches,
  {ranking:"difference",tieBreak:"scored",winPoints:3,drawPoints:1,lossPoints:0});
assert.equal(byGoals[0].id,"p2");
const direct=computePoolStandings(["p1","p2"],[standingsMatches[0]], {
  winPoints:0,lossPoints:0,ranking:"points",tieBreak:"head_to_head",
});
assert.equal(direct[0].id,"p1");
const drawn=computePoolStandings(["p1","p2"],[
  {status:"done",aPlayerId:"p1",bPlayerId:"p2",winnerId:null,scoreA:1,scoreB:1},
], {drawPoints:2});
assert.equal(drawn[0].points,2);
assert.equal(drawn[1].draws,1);
assert.equal(normalizePoolStandingsRules({winPoints:999}).winPoints,20);
console.log("✅ Competition P8 standings: configurable points, ranking, head-to-head and draws.");

console.log("✅ Competition draw regression passed — manual groups, seeded draw and groups_ko engine.");
