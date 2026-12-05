// Run after compiling src/lib/tournaments/descentStats.ts to JS, for example:
// tsc --target es2020 --module commonjs --outDir /tmp/mss-descent src/lib/tournaments/descentStats.ts
// MSS_DESCENT_JS=/tmp/mss-descent/descentStats.js node tools/test-competition-descent-p24.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { computeDescentStats: compute } = require(process.env.MSS_DESCENT_JS || '/tmp/mss-descent/descentStats.js');
const visit = (total, dartsThrown = 3, checkout = false) => ({ total, dartsThrown, checkout, remainAfter: checkout ? 0 : 100 });
const summary = { legs: [
  { winnerId: 'a', summary: { visitsHistoryByPlayer: { a: [visit(120), visit(100), visit(140), visit(111, 2, true)], b: [visit(100), visit(99), visit(90)] }, perPlayer: { a: { darts: 11 }, b: { darts: 9 } } } },
  { winnerId: 'b', summary: { visitsHistoryByPlayer: { a: [visit(140), visit(135), visit(95)], b: [visit(120), visit(120), visit(120), visit(141, 1, true)] }, perPlayer: { a: { darts: 9 }, b: { darts: 10 } } } },
  { winnerId: 'a', summary: { visitsHistoryByPlayer: { a: [visit(180), visit(140), visit(140), visit(41, 1, true)], b: [visit(90), visit(110), visit(130)] }, perPlayer: { a: { darts: 10 }, b: { darts: 9 } } } },
] };
const a = compute(summary, 'a'), b = compute(summary, 'b');
assert.equal(a.fastestLegDarts, 10);
assert.equal(a.fastestLegIndex, 3);
assert.equal(a.bestThreeVisits, 460);
assert.equal(b.fastestLegDarts, 10);
assert.equal(b.bestThreeVisits, 381);
const manual = compute({ manualVisitScores: { a: [100, 80, 150, 60, 130] } }, 'a');
assert.equal(manual.fastestLegDarts, null);
assert.equal(manual.bestThreeVisits, 340);
const empty = compute({ scoreA: 2, scoreB: 1 }, 'a');
assert.equal(empty.fastestLegDarts, null);
assert.equal(empty.bestThreeVisits, null);
const old = compute({ legs: [{ winnerId: 'a', summary: { perPlayer: { a: { darts: 13 } } } }, { winnerId: 'b', summary: { perPlayer: { b: { darts: 15 } } } }] }, 'a');
assert.equal(old.fastestLegDarts, 13);
const across = compute({ legs: [{ winnerId: 'a', summary: { visitsHistoryByPlayer: { a: [visit(180), visit(180)] } } }, { winnerId: 'a', summary: { visitsHistoryByPlayer: { a: [visit(180)] } } }] }, 'a');
assert.equal(across.bestThreeVisits, null);
const noDarts = compute({ legs: [{ winnerId: 'a', summary: { visitsHistoryByPlayer: { a: [100, 100, 100] } } }] }, 'a');
assert.equal(noDarts.fastestLegDarts, null);
const bust = compute({ manualVisitScores: { a: [{total:140},{total:180,bust:true},{total:80}] } }, 'a');
assert.equal(bust.bestThreeVisits, 220);
console.log('PASS : minimum darts, winning legs, 3 visits, manual scores, no fabricated data, no cross-leg series, bust');
