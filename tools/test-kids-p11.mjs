import assert from 'node:assert/strict';
import { isKidsRouteActive } from '../src/kids/routePrivacy.ts';
assert.equal(isKidsRouteActive(), false);
globalThis.window = { __mscActiveTab: 'kids' };
assert.equal(isKidsRouteActive(), true);
window.__mscActiveTab = 'games';
assert.equal(isKidsRouteActive(), false);
console.log('MSS KIDS P11 route guard: OK');
