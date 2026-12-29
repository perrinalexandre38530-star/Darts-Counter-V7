import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const s = readFileSync(new URL("../src/monetization/inlineAdMob.ts", import.meta.url), "utf8");
assert.match(s, /slotEpochs\.set\(slotId, requestedEpoch\)/);
assert.match(s, /PROFILES_LOAD_GAP_MS = 120000/);
assert.match(s, /placement === "profiles" \? PROFILES_LOAD_GAP_MS/);
assert.ok(s.indexOf("if (!surface?.isConnected)") < s.indexOf("lastLoadByPlacement.set(placement, now)"));
console.log("OK P3 - protections statiques");
