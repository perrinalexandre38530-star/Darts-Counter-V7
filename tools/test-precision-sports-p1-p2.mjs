import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { APP_SPORT_CATALOG, appSportMeta, isAppSportEnabled } from "../src/config/sportCatalog.ts";
import { PRECISION_SPORTS, isPrecisionSport, precisionGamesSection } from "../src/config/precisionSports.ts";
const read = p => readFileSync(new URL("../"+p,import.meta.url),"utf8");
assert.equal(new Set(APP_SPORT_CATALOG.map(s=>s.id)).size, APP_SPORT_CATALOG.length);
for (const id of ["bowling","axethrowing"]) {
  assert(isPrecisionSport(id)); assert(isAppSportEnabled(id)); assert.equal(appSportMeta(id).accent,PRECISION_SPORTS[id].accent);
  for (const f of ["src/pages/GameSelect.tsx","src/components/SportQuickSwitch.tsx","src/contexts/SportContext.tsx","src/pages/Settings.tsx","src/components/home/SportWelcomeWatermark.tsx","src/pages/agenda/agendaSportAssets.ts"]) assert(read(f).includes(id), f);
  for (const path of [`src/assets/games/logo-${id}.webp`,...["fr","en"].flatMap(lang=>["","_v"].map(v=>`src/assets/tickers/ticker_${id}_sport_${lang}${v}.webp`))]) {
    const data=readFileSync(new URL("../"+path,import.meta.url)); assert.equal(data.toString("ascii",0,4),"RIFF"); assert.equal(data.toString("ascii",8,12),"WEBP");
  }
  assert(!read("src/config/androidStoreV1.ts").match(new RegExp('"'+id+'"')));
}
for (const id of ["darts","babyfoot","petanque","pingpong","tossit"]) { assert(!isPrecisionSport(id)); assert(isAppSportEnabled(id)); }
for (const s of ["quick","arcade","challenges","academy","favorites","all","entry"]) assert.equal(precisionGamesSection(s),s);
for (const s of [null,undefined,"x01","training","home"]) assert.equal(precisionGamesSection(s),"games");
const app=read("src/App.tsx"); const ui=read("src/pages/precisionSports/PrecisionSportPage.tsx");
for (const section of ["home","stats","competitions","training"]) assert(app.includes(`<PrecisionSportPage sport={activeSport} section="${section}"`));
assert(app.includes("precisionGamesSection(routeParams?.precisionSection)"));
assert(ui.includes("PageAdBanner placement={placement}"));
assert(ui.includes('const playable=ready||mode==="Classic"') && ui.includes("unavailable(mode)"));
assert(!ui.includes('go("x01'));
assert(read("src/pages/Profiles.tsx").includes("return isPrecisionSport(sportKey) ? EMPTY_PROFILE_MINI_STATS : stats"));
assert(read("src/pages/precisionSports/precisionSport.css").match(/orientation:\s*landscape/));
console.log("PASS: new sport catalog, existing sport invariants, menu contracts, discipline-specific game launch, local WebP headers, Android whitelist unchanged, profile stats isolation, responsive CSS contract.");
