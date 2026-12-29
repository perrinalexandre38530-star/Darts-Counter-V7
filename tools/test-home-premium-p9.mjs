import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import {registerHooks} from "node:module";
import {homeInfoAction,modeAction,isPatchNote} from "../src/components/home/homeActions.ts";
import {resolveDartsGameEntry,resolveDartsHomeEntry} from "../src/games/dartsGameEntry.ts";
import {HOME_ROTATION_MS} from "../src/components/home/homeCarousel.ts";
registerHooks({resolve(s,c,next){if(s.startsWith(".")&&!s.endsWith(".ts")&&c.parentURL&&existsSync(new URL(s+".ts",c.parentURL)))return next(s+".ts",c);return next(s,c)}});
const {DARTS_GAMES}=await import("../src/games/dartsGameRegistry.ts");
const read=p=>readFileSync(p,"utf8");
const app=read("src/App.tsx");
const routes=new Set([...app.matchAll(/case\s+"([^"]+)"\s*:/g)].map(m=>m[1]));
let checked=0;
function valid(dest,id){assert.ok(dest,id);assert.ok(routes.has(dest.tab),id+": "+dest.tab);if(dest.params?.destination)assert.ok(routes.has(dest.params.destination),id+": "+dest.params.destination);checked++;}
for(const g of DARTS_GAMES.filter(g=>g.ready)){
 valid(resolveDartsGameEntry(g,g.label),g.id);
 const target=resolveDartsHomeEntry(g,g.label);valid(target,g.id);
 if(g.tab==="training"){assert.notEqual(target.tab,"training");if(target.tab==="training_mode")assert.equal(target.params.modeId,g.id);}
 if(g.tab==="wave61_config")assert.equal(target.params.destinationParams.gameId,g.id);
}
assert.equal(resolveDartsHomeEntry({...DARTS_GAMES[0],ready:false},"disabled"),null);
for(const [sport,ids] of Object.entries({
 bowling:["bowling_classic","bowling_no_tap_8","bowling_no_tap_9","bowling_baker","bowling_handicap"],
 axethrowing:["axethrowing_sport"],tossit:["tossit-classic","tossit-colors","tossit-battle","tossit-river","tossit_football_pitch","tossit_thief_cop"],
 dicegame:["dice_duel","dice_race","dice_10k","dice_421","dice_yams","dice_farkle","dice_poker"],
 foot:["foot_penalty","foot_1v1","foot_2v2","foot_3v3","foot_5v5","foot_7v7","foot_8v8","foot_11v11"],
 babyfoot:["babyfoot_1v1","babyfoot_2v2","babyfoot_2v1"],petanque:["petanque_1v1","petanque_2v2","petanque_3v3","petanque_4v4","petanque_free_for_all"],
 pingpong:["pingpong_match_1v1","pingpong_match_2v2","pingpong_match_2v1","pingpong_tournante","pingpong_training"],molkky:["molkky_classic","molkky_rapide","molkky_custom"],running:["running_free","running_easy","running_intervals","running_long","running_pacer"],fit:["fit_free","fit_push","fit_pull","fit_legs","fit_full"]
}))for(const id of ids)valid(modeAction(sport,id),id);
assert.equal(modeAction("bowling","bowling_no_tap_9").params.bowlingVariant,"no-tap-9");
assert.equal(modeAction("dicegame","dice_10k").params.preset,"tenk");
assert.equal(modeAction("tossit","tossit-colors").params.mode,"conquest");
assert.equal(modeAction("molkky","molkky_rapide").params.preset,"fast");
assert.equal(modeAction("babyfoot","babyfoot_2v1").params.meta.teamSizeB,1);
assert.equal(modeAction("petanque","petanque_1v1").params.mode,"simple");
assert.equal(modeAction("pingpong","pingpong_match_2v2").params.mode,"match_2v2");
assert.equal(modeAction("foot","foot_11v11").params.format,"11v11");
assert.equal(modeAction("tossit","tossit_missing"),undefined);
const cases={
 darts:["last-records","last-local-match","last-online-match","online-leader","training-summary","killer-summary","month-summary","tip-of-day","tip-training","tip-clock","tip-news","tip-stats","ctx-start-p","ctx-training-p","ctx-clock-p","ctx-online-p","ctx-killer-p","ctx-fav-p","feed-dartsets-stats","feed-tournaments-local","global","records","cricket","x01multi","clock","online"],
 babyfoot:["bf-news-tournament","bf-news-league","bf-news-match","bf-news-finished","bf-news-tip-angles","bf-news-fun","bf-news-winrate","bf-home-results-0","bf-home-league-0","global"],
 petanque:["petanque-news","petanque-new","petanque-results","petanque-events","petanque-tip","global"],
 pingpong:["pp-resume","pp-tip","pp-news","pp-new","pp-tips","pp-events","pp-results","global"],
 running:["running-performance","running-coach","running-week-goal","running-records","running-streak","running-recovery","running-plan","running-next-workout","running-routes","running-gps","running-community","running-devices","running-pacer","running-journal","global"],
 fit:["fit-score","fit-week","fit-records","fit-activity","fit-goal","global"],foot:["foot-summary","foot-discipline","foot-tip-config","foot-tip-next","global"],
 bowling:["global"],axethrowing:["global"],dicegame:["global"],molkky:["global"],tossit:["global","tossit-classic"],esports:["global"]
};
for(const [sport,ids] of Object.entries(cases))for(const id of ids)valid(homeInfoAction(sport,id,"profile-test"),sport+"/"+id);
assert.equal(homeInfoAction("darts","killer-summary","p").params.initialStatsSubTab,"killer");
assert.equal(homeInfoAction("darts","killer-summary","p").params.playerId,"p");
assert.equal(homeInfoAction("darts","last-local-match").params.tab,"history");
assert.equal(homeInfoAction("fit","fit-activity").params.fitView,"history");
assert.equal(homeInfoAction("running","running-pacer").params.runningPresetId,"pacer");
assert.ok(isPatchNote({id:"changelog-rc20"}));assert.ok(isPatchNote({title:"PATCH NOTES — 29/12"}));assert.ok(isPatchNote({id:"feed-patch-notes-rc20"}));assert.ok(!isPatchNote({id:"feed-tournaments-local",title:"Tournois"}));
const home=read("src/pages/Home.tsx"),shell=read("src/components/home/PremiumHome.tsx"),css=read("src/components/home/premiumHome.css"),ticker=read("src/components/home/ArcadeTicker.tsx"),modes=read("src/components/home/HomeModesTicker.tsx");
assert.ok(!home.includes("/content/changelog.json")&&!home.includes("buildChangelogSlides"));
assert.ok(home.includes("isPatchNote(s)")&&home.includes('s.kind === "ad"'));
assert.match(shell,/HomeNavigation.Provider/);assert.match(ticker,/!current.monetizedAd && <HomeInfoAction/);
assert.match(ticker,/\[len, intervalMs\]/);assert.equal(HOME_ROTATION_MS,8000);
assert.match(shell,/mss-home-portrait-event-modes/);assert.match(shell,/mss-home-p4-profile/);
assert.match(css,/grid-template-rows:minmax\(0, 2fr\) minmax\(0, 3fr\)/);
assert.match(css,/grid-template-areas:"welcome welcome" "modes top" "modes events" "profile carousel" "news news" "bottom right-bottom"/);
assert.match(css,/\.mss-p9-mode img.*object-fit:contain/);
assert.match(css,/\.mss-p9-action img.*object-fit:contain/);
const stage=shell.slice(shell.indexOf('<div className="mss-premium-stage">'),shell.indexOf('</section>'));
assert.ok(!/HomeHousePromo|InlineAdBanner|PageAdBanner/.test(stage));
assert.match(modes,/go\(current.target.tab,current.target.params\)/);
assert.match(modes,/selectEsportsGame\(current.id\)/);
assert.match(read("src/pages/Games.tsx"),/resolveDartsGameEntry\(g, localizedGameLabel/);
for(const path of ["src/assets/tickers/ticker_statistics_center_universal.webp","src/assets/tickers/ticker_menu_games_fr.png","src/assets/tickers/ticker_history.png"])assert.ok(existsSync(path),path);
console.log("PASS P9: "+checked+" résolutions réelles de route (84 modes Darts, chemin Games + Home), paramètres, filtrage, assets et contrats H/V. Aucun rendu navigateur.");
