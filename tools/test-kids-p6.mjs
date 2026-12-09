import { register } from 'node:module';
register('./kids-test-loader.mjs', import.meta.url);
import assert from 'node:assert/strict';
const { beginFamily, playFamilyThrow, familyObjective, rivalLabel } = await import('../src/kids/family.ts');

let coop = beginFamily('coop', 'discovery', 'adult', 'Léo');
assert.match(familyObjective(coop, true), /Ensemble/);
for (let i = 0; i < 6; i++) coop = playFamilyThrow(coop, true);
assert.equal(coop.complete, true);
assert.equal(coop.winner, 'team');

let race = beginFamily('race', 'numbers', 'child', 'Mia');
assert.equal(race.players[0].progress, 1);
race = playFamilyThrow(race, true);
race = playFamilyThrow(race, false);
race = playFamilyThrow(race, true);
race = playFamilyThrow(race, false);
race = playFamilyThrow(race, true);
race = playFamilyThrow(race, false);
race = playFamilyThrow(race, true);
assert.equal(race.complete, true);
assert.equal(race.winner, 0);

let x01 = beginFamily('x01', 'discovery', 'bot', 'Noa');
assert.equal(x01.players[0].score, 31);
assert.equal(rivalLabel('bot', true), 'Bot Junior');
for (let i = 0; i < 7; i++) x01 = playFamilyThrow(x01, true);
assert.equal(x01.complete, true);
assert.equal(x01.winner, 0);
console.log('MSS KIDS P6: OK');
