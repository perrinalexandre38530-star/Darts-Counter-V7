import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseScoreCaptureText, parseExternalScoreFile } from '../src/lib/tournaments/scoreCapture.ts';

let checks = 0;
function ok(condition, message) { assert.ok(condition, message); checks++; }

const printed = parseScoreCaptureText('FINAL SCORE 3-2\nLEG 1\nV1 | 100 | 85\nV2 | 140 | 60\nLEG 2\n80  95\n100  40', 92);
ok(printed.scoreA===3 && printed.scoreB===2, 'printed score parsed');
ok(printed.legs.length===2, 'leg boundaries parsed');
ok(printed.legs[0].visitsA.join(',')==='100,140', 'leg A visits parsed');
ok(printed.legs[1].visitsB.join(',')==='95,40', 'leg B visits parsed');
ok(printed.legs.every(l=>l.winner===''), 'OCR does not invent leg winners');

const unclear = parseScoreCaptureText('501\n80\nVolée mauvais\nTotal 310');
ok(unclear.scoreA===null && unclear.scoreB===null, 'unfounded winner not guessed');
ok(!unclear.legs.length, 'single-column remainder not misread as visits');

const high = parseScoreCaptureText('SCORE 2-1\nLEG 1\nV1 | 181 | 20\nV2 | 100 | 85', 41);
ok(high.legs[0].visitsA.join(',')==='100', 'volées above 180 rejected');
ok(high.warnings.some(w=>w.includes('incertaine')), 'low OCR confidence warning');

const imported = parseExternalScoreFile(JSON.stringify({format:'mss-score-import-v1',match:{scoreA:2,scoreB:1,legs:[{winner:'a',visitsA:[100,140],visitsB:[60,80]},{winner:'b',visitsA:[55],visitsB:[120]}]}}), 'external.json');
ok(imported.scoreA===2 && imported.scoreB===1, 'normalized import score');
ok(imported.legs[1].winner==='b', 'normalized import leg winner');
assert.throws(()=>parseExternalScoreFile('{"scoreA":3,"scoreB":1}', 'dartcounter-export.json'), /Format non reconnu/);checks++;
const csv = parseExternalScoreFile('leg;volee;joueur_a;joueur_b\n1;1;100;85\n1;2;140;60\n2;1;80;45', 'score.csv');
ok(csv.legs.length===2 && csv.legs[0].visitsA.join(',')==='100,140', 'normalized CSV visits');
ok(csv.scoreA===null && csv.scoreB===null, 'CSV does not invent match result');

const view = readFileSync(new URL('../src/pages/TournamentView.tsx',import.meta.url), 'utf8');
const details = readFileSync(new URL('../src/components/tournament/MatchDetailCard.tsx',import.meta.url), 'utf8');
const panel = readFileSync(new URL('../src/components/tournament/MatchEvidencePanel.tsx',import.meta.url), 'utf8');
ok(view.includes('applyRecognizedScore') && view.includes('onApplyScoreCapture'), 'scan wired to existing match result form');
ok(details.includes('Photos / Scan') && details.includes('MatchEvidencePanel'), 'photo tab wired to match sheet');
ok(panel.includes('capture="environment"') && panel.includes('recognizeScorePhoto'), 'camera and OCR enabled');
ok(panel.includes('onApply(edited)') && !panel.includes('submitResult('), 'scan never silently registers a result');
console.log(`✅ P30 — ${checks} contrôles photo / OCR / import scoring OK`);
