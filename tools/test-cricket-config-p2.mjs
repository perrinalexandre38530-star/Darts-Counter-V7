// MSS CRICKET P2 — structural non-regression checks for the active configurators.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const cricket = fs.readFileSync(new URL('../src/pages/CricketPlay.tsx', import.meta.url), 'utf8');
const scram = fs.readFileSync(new URL('../src/pages/ScramConfig.tsx', import.meta.url), 'utf8');
const quick = fs.readFileSync(new URL('../src/pages/QuickScramConfig.tsx', import.meta.url), 'utf8');
for (const step of ['Awena vous explique','Joueurs ou équipes','Format','Sélection','Scoring','Volées','Départ','Saisie','Récapitulatif']) {
  assert.ok(cricket.includes(`"${step}"`), `Cricket step missing: ${step}`);
}
assert.ok(cricket.includes('...(hasVariantRulesStep ? ["Règles de la variante"] : [])'));
assert.ok(cricket.includes('const canStartLocal = canStart;'), 'Recap must use same start guard as the engine');
assert.ok(cricket.includes('&& variantTargetsValid;'), 'Pick-It guard must be checked when starting');
assert.ok(cricket.includes('new Set(pickItNumbers).size === 6'), 'Pick-It targets must be distinct');
for (const phrase of ['Cibles Pick-It','Validation','Impacts spéciaux','Mort subite','Joker']) assert.ok(cricket.includes(phrase), `Recap field missing: ${phrase}`);
for (const step of ['Awena vous explique','Joueurs ou équipes','Sélection','Règles','Saisie','Récapitulatif']) assert.ok(scram.includes(`"${step}"`));
assert.ok(quick.includes('Volées de 3 fléchettes / phase'));
assert.ok(quick.includes('MssScramAwenaTip step={3} quick'));
console.log('OK — Cricket/Scram P2 structural checks passed');
