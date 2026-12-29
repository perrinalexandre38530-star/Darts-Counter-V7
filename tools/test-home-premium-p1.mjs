import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { belongsToSport } from "../src/sportsLive/sportIsolation.ts";
const read = p => readFileSync(p,"utf8");
const shell=read("src/components/home/PremiumHome.tsx");
const css=read("src/components/home/premiumHome.css");
const app=read("src/App.tsx");
const homes=[
 "Home","petanque/PetanqueHome","babyfoot/BabyFootHome","pingpong/PingPongHome","molkky/MolkkyHome",
 "dice/DiceHome","tossit/TossitHome","running/RunningHome","fit/FitPerfHome","esports/EsportsHub","precisionSports/PrecisionSportPage"
];
for(const home of homes){
 const page=read(`src/pages/${home}.tsx`);
 assert.ok(page.includes("<PremiumHome"),home);
 assert.ok(page.includes("SportHomeWelcomeHeader"),home+" header");
}
assert.match(app,/PrecisionSportPage sport=\{activeSport\} section="home"/);
assert.match(read("src/components/home/homeCarousel.ts"),/HOME_ROTATION_MS = 8000/);
assert.match(shell,/placement="home"/);
assert.match(shell,/placement="home_secondary"/);
assert.ok(shell.indexOf("mss-premium-ad-top")<shell.indexOf("mss-premium-news"));
assert.ok(shell.indexOf("mss-premium-ad-bottom")>shell.indexOf("mss-premium-carousel"));
assert.match(css,/height:100dvh!important/);
assert.match(css,/grid-template-rows:auto auto auto minmax\(0,1fr\) auto/);
assert.match(css,/orientation:landscape/);
const nav=read("src/components/BottomNav.tsx");
assert.match(nav,/mss_global_bottomnav_collapsed_v1/);
assert.match(nav,/hidden=\{collapsed\}/);
assert.match(nav,/aria-expanded=\{!collapsed\}/);
const select=read("src/pages/GameSelect.tsx");
for(const [id,logo] of [["bowling","logoBowling"],["axethrowing","logoAxeThrowing"],["tossit","logoTossit"]]){
 assert.ok(!select.includes(`agenda-icon-${id}.webp`));
 assert.ok(existsSync(`src/assets/games/logo-${id}.webp`));
 assert.match(select,new RegExp(`case "${id}":[\\s\\S]{0,80}src=\\{${logo}\\}`));
}
const titles={
 darts:"Darts championship",foot:"Football championship",babyfoot:"Table soccer championship",
 petanque:"Pétanque championship",pingpong:"Table tennis championship",molkky:"Mölkky championship",
 dicegame:"Dice game championship",tossit:"Tossit championship",running:"Running championship",
 fit:"Fitness championship",esports:"Esports championship",bowling:"Bowling championship",axethrowing:"Axe throwing championship"
};
for(const [sport,title] of Object.entries(titles)){
 assert.equal(belongsToSport({title},sport,true),true,sport);
 for(const other of Object.keys(titles).filter(x=>x!==sport))assert.equal(belongsToSport({title},other,true),false,`${sport} -> ${other}`);
}
const news=read("src/components/home/LiveSportsHomeCard.tsx");
assert.match(news,/body\.sport!==sport/);
assert.match(news,/controller\.abort\(\)/);
assert.match(news,/home-news\?lang/);
assert.match(read("functions/api/sports-live/[[path]].ts"),/action === "home-news"/);
console.log("PASS: 11 pages / 13 disciplines, architecture home, navigation rétractable, 3 ressources dédiées GameSelect, 169 contrôles d’isolation sportive, contrat flux ciblé.");
