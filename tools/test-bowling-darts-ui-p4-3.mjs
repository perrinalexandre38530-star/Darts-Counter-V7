import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { precisionGamesSection } from "../src/config/precisionSports.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const page=read("src/pages/precisionSports/PrecisionSportPage.tsx"), quick=read("src/pages/bowling/BowlingQuick.tsx"), entry=read("src/components/GameModeEntryChoice.tsx");
for(const [component,original] of [["MssGamesHubCard","Games"],["StatsShellCard","StatsShell"],["CompetitionCard","TournamentsHome"],["MssTrainingMenuCard","TrainingMenu"],["MssFavoriteCard","Games"]]) {
  assert(page.includes('components/menus/'+component));
  assert(read("src/pages/"+original+".tsx").includes('components/menus/'+component));
}
for(const cls of ["msc-games-layout","mss-games-hub-p26","msc-home-layout","msc-stats-layout","msc-competitions-layout","mss-training-menu-responsive"]) assert(page.includes(cls),cls);
for(const name of ["menu_games_fr","menu_favorites_fr","menu_all_games_fr","menu_training_fr","partie_rapide","arcade"]) assert(existsSync(new URL("../src/assets/tickers/ticker_"+name+".png",import.meta.url)),name);
for(const section of ["favorites","all","entry","quick","arcade","academy","challenges"])assert.equal(precisionGamesSection(section),section);
assert(page.includes('<GameModeEntryChoice title={bowlingVariantName(variant).toUpperCase()}'));
assert(page.includes('onQuick={()=>nav("quick")} onArcade={()=>nav("arcade")} onBack={()=>nav(origin)}'));
assert(page.includes('precisionReturn:section==='));
assert(read("src/App.tsx").includes('returnSection={routeParams?.precisionReturn}'));
for(const component of ["MssParticipantModeIcon","MssClassicConfigFlow","MssClassicRecap","MssSelectorIconButton","PlayerPagedSelector","TeamPagedSelector"]) assert(quick.includes("<"+component),component);
assert(quick.includes('showSelectedSummary={true}'));
assert(quick.includes('showStep(0)')&&quick.includes('showStep(1)')&&quick.includes('showStep(2)'));
assert(entry.includes("modeTickerSrc")&&entry.includes("hideDifficulty"));
assert(!page.includes("precision-menu-grid"));
assert(!page.includes('go("x01'));
assert(!quick.includes("PageAdBanner")&&!quick.includes("InlineAdBanner"));
console.log("PASS: shared DARTS menus, native tickers, route/back contracts, guided/complete config, participant selectors and ad-free scoring (static source checks).");
assert(quick.includes('bq-classic-ticker-frame') && quick.includes('bq-header-back') && quick.includes('bq-header-info'));
