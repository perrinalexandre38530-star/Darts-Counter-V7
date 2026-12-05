import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { selectPhaseFixtures, sortedUniqueRounds } from '../src/lib/tournaments/poolPhaseFixtures.ts';

// Les matchs à déterminer de la finale/consolante doivent rester consultables.
const matches = [
  { id: 'm2', phase: 'ko', roundIndex: 1, orderIndex: 0, aPlayerId: '__TBD__', bPlayerId: '__TBD__' },
  { id: 'm1', phase: 'ko', roundIndex: 0, orderIndex: 1, aPlayerId: 'a', bPlayerId: 'b' },
  { id: 'm3', phase: 'ko', roundIndex: 0, orderIndex: 0, aPlayerId: 'c', bPlayerId: 'd' },
  { id: 'm1', phase: 'ko', roundIndex: 0, orderIndex: 1, aPlayerId: 'a', bPlayerId: 'b' },
];
assert.deepEqual(sortedUniqueRounds(matches), [0,1]);
assert.deepEqual(selectPhaseFixtures(matches).map(m => m.id), ['m3','m1','m2']);
assert.deepEqual(selectPhaseFixtures(matches,{roundIndex:0}).map(m=>m.id), ['m3','m1']);
assert.equal(selectPhaseFixtures(matches,{roundIndex:1})[0].aPlayerId, '__TBD__');
assert.deepEqual(selectPhaseFixtures(matches,{roundIndex:9}), []);
const groups = [
  {id:'a2',groupIndex:0,roundIndex:1},
  {id:'b1',groupIndex:1,roundIndex:0},
  {id:'a1',groupIndex:0,roundIndex:0},
];
assert.deepEqual(selectPhaseFixtures(groups,{groupIndex:0}).map(m=>m.id),['a1','a2']);
assert.deepEqual(selectPhaseFixtures(groups,{groupIndex:1}).map(m=>m.id),['b1']);
assert.deepEqual(selectPhaseFixtures(groups,{groupIndex:0,roundIndex:0}).map(m=>m.id),['a1']);
assert.deepEqual(sortedUniqueRounds([]), []);
console.log('PASS P28: phase filters, poules, KO pending, rounds and duplicate fixtures');

// Regression d'intégration : les trois sélecteurs partagent la carte administrable,
// la consolante ne s'affiche pas si elle est désactivée, et P27 reste en place.
const projectDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const view = readFileSync(resolve(projectDir, 'src/pages/TournamentView.tsx'), 'utf8');
const css = readFileSync(resolve(projectDir, 'src/styles/competition-experience-v1.css'), 'utf8');
assert.match(view, /aria-selected=\{poolFixtureStage === "groups"\}/);
assert.match(view, /aria-selected=\{poolFixtureStage === "ko"\}/);
assert.match(view, /\{repechageEnabled \? \(/);
assert.match(view, /renderMatchCard\(match, stage === "groups"[\s\S]*?\{manageActions:true\}\)/);
assert.match(view, /const pageSize = stage === "groups" \? 12 : 8/);
assert.match(view, /openMatchEditor\(m\)/);
assert.match(css, /mss-comp-fixture-phase-picker/);
assert.match(css, /mss-comp-fixture-match-grid/);
console.log('PASS P28 integration: conditional phase tabs, admin actions, pagination, responsive styles');
