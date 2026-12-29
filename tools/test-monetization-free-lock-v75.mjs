import fs from "node:fs";
import assert from "node:assert/strict";

const read = (p) => fs.readFileSync(p, "utf8");
const prefs = read("src/monetization/prefs.ts");
const manager = read("src/monetization/MonetizationManager.ts");
const slot = read("src/monetization/AdSlot.tsx");
const home = read("src/pages/Home.tsx");
const panel = read("src/monetization/MonetizationSettingsPanel.tsx");

assert.ok(prefs.includes('getAdMobRuntimeConfig().mode === "production"'));
assert.ok(prefs.includes("next.adsEnabled = true"));
assert.ok(prefs.includes("next.bannersEnabled = true"));
assert.ok(prefs.includes("if (getVerifiedAdFreeState().active) return false"));
assert.ok(manager.includes("canRequestPaidAds(prefs)"));
assert.ok(slot.includes("canRequestBannerAds(prefs)"));
// P2: no ad in the ticker; paid placements remain gated by AdSlot above.
assert.ok(home.includes(".filter(item => !item.monetizedAd)"));
assert.ok(home.includes('slotKey="home-top"') && home.includes('slotKey="home-player"'));
const homePromo = read("src/components/home/HomeHousePromo.tsx");
assert.ok(homePromo.includes("!prefs.houseAdsEnabled || adFree") && homePromo.includes("getVerifiedAdFreeState().active"));
assert.ok(!homePromo.includes("InlineAdBanner") && !homePromo.includes("showInlineGoogleAd"));
assert.ok(panel.includes("disabled={productionAdsLocked}"));
assert.ok(panel.includes("1 PUB / 1 PARTIE"));
assert.ok(panel.includes("TECHNIQUE PRÊTE · ID À CRÉER"));

console.log("✅ MONETIZATION FREE LOCK V75 OK");
console.log("   FREE production : pubs non désactivables localement");
console.log("   Premium/Sans pub vérifié : garde conservée");
console.log("   Interstitiel/Rewarded : statuts exposés sans activation sauvage");
