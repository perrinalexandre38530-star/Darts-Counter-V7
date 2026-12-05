import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPublicCompetitionIdFromHash, isPublicCompetitionHash } from '../src/lib/tournaments/publicCompetitionRoute.ts';

const id = 'tour-public-551ff5ea-678b-4ca2-941a-7b55bb558530';
for (const url of [
  `#/competition/${id}`,
  `#/competition/${id}?source=qr`,
  `#/competition/${id}#watch`,
]) {
  assert.equal(getPublicCompetitionIdFromHash(url), id);
  assert.equal(isPublicCompetitionHash(url), true);
}
for (const hash of ['', '#/', '#/account/start', '#/auth/login', '#/competition/tour_local123', '#/gameSelect', '#/competition/']) {
  assert.equal(isPublicCompetitionHash(hash), false, `Not public: ${hash}`);
}

// Contract: boot must consider the route standalone BEFORE local profile gate.
const source = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
assert.match(source, /isStandalonePublicHash\(hash: string\)[\s\S]*?getPublicCompetitionIdFromHash\(hash\)/);
assert.match(source, /if \(getPublicCompetitionIdFromHash\(h\)\) return "tournament_view";/);
assert.match(source, /return publicId \? \{ id: publicId, sharedEntry: true, publicSpectator: true \} : null;/);
assert.match(source, /const publicCompetitionId = getPublicCompetitionIdFromHash\(h\);[\s\S]*?setTab\("tournament_view"\)/);
assert.match(source, /if \(!isAuthFlow && !isThemePreviewFrame\) \{/);
assert.match(source, /isStandalonePublicHash\(h\);/);
const view = readFileSync(new URL('../src/pages/TournamentView.tsx', import.meta.url), 'utf8');
assert.match(view, /const readOnlyPublishedLink = Boolean\(sharedEntry && String\(id \|\| ""\)\.startsWith\("tour-public-"\)\)/);
assert.match(view, /const publicSpectator = Boolean\(readOnlyPublicEntry/);
assert.match(view, /if \(readOnlyPublishedLink\) return false;/);
console.log('PASS : route QR publique initialisée avant le boot, sans compte ni sélecteur, en lecture seule.');
