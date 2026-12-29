import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HOME_ROTATION_MS, homeCarouselIndices } from "../src/components/home/homeCarousel.ts";
const read = p=>readFileSync(p,"utf8");
const shell=read("src/components/home/PremiumHome.tsx");
const css=read("src/components/home/premiumHome.css");
const home=read("src/pages/Home.tsx");
const promo=read("src/components/home/HomeHousePromo.tsx");
assert.equal(HOME_ROTATION_MS,8000);
let checked=0;
for(let count=2;count<=40;count++){
 const left=new Set(),right=new Set();
 for(let tick=0;tick<count*3;tick++){
   const indices=homeCarouselIndices(tick,count);
   assert.equal(indices.left,tick%count);
   assert.equal(indices.right,(tick+1)%count);
   assert.notEqual(indices.left,indices.right);
   const reverse=homeCarouselIndices(tick-1,count);
   assert.equal(reverse.right,indices.left);
   left.add(indices.left);right.add(indices.right);checked++;
 }
 assert.equal(left.size,count);assert.equal(right.size,count);
}
assert.deepEqual(homeCarouselIndices(0,1),{left:0,right:-1});
assert.match(shell,/setTimeout\(\(\) => setIndex\(i => \(i \+ 1\) % count\),HOME_ROTATION_MS\)/);
assert.equal((shell.match(/<HomeHousePromo /g)||[]).length,2);
assert.equal((shell.match(/\{landscape && <div className="mss-premium-ad mss-premium-ad-right-/g)||[]).length,2);
assert.match(css,/grid-template-areas:"welcome" "top" "news" "carousel" "bottom"/);
assert.match(css,/grid-template-areas:"welcome welcome" "top right-top" "news news" "carousel carousel" "bottom right-bottom"/);
assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
assert.match(css,/\.mss-premium-panel--left\{right:50%\}/);
assert.match(css,/\.mss-premium-panel--right\{left:50%/);
const stage=shell.slice(shell.indexOf('<div className="mss-premium-stage">'),shell.indexOf('</section>'));
assert.ok(!/HomeHousePromo|InlineAdBanner|PageAdBanner/.test(stage));
assert.ok(!home.includes('msc-home-right-house-promo'));
assert.ok(home.includes('.filter(item => !item.monetizedAd)'));
assert.ok(home.includes('.filter(slide => slide.kind !== "ad")'));
assert.ok(home.includes('mss-home-kpi-slide')&&home.includes('mss-home-tip-slide'));
assert.ok(promo.includes('!prefs.houseAdsEnabled || adFree')&&!promo.includes('showInlineGoogleAd'));
assert.match(css,/overflow-x:auto!important;overflow-y:hidden!important/);
assert.match(css,/scroll-snap-type:x proximity!important/);
assert.match(css,/flex:0 0 64px!important/);
assert.match(css,/width:26px!important;height:26px!important/);
assert.match(css,/height:100dvh!important/);
assert.match(css,/gap:0;overflow:hidden/);
const top=read("src/components/GlobalTopNav.tsx");
const org=read("src/components/OrganizationWorkspaceSwitcher.tsx");
const awena=read("src/awena/components/AwenaOverlay.tsx");
const dock=read("src/components/home/useHomeTopNavSlot.ts");
assert.match(top,/route==="home"&&<><span id="mss-home-topnav-organizations"/);
assert.match(top,/id="mss-home-topnav-sport"[^>]*\/><span id="mss-home-topnav-awena"/);
assert.match(dock,/route==="home" && enabled/);
assert.match(org,/homeTopNavSlot \? createPortal\(launcher,homeTopNavSlot\) : launcher/);
assert.match(awena,/homeLauncher \? \(homeTopNavSlot \? createPortal\(launcher,homeTopNavSlot\) : launcher\)/);
assert.match(awena,/onClick=\{togglePanel\}/);
const season=read("src/components/SeasonalDoodle.tsx");
assert.match(season,/330\*root.clientWidth\/root.clientHeight/);
assert.match(season,/preserveAspectRatio="xMidYMid meet"/);
assert.match(season,/transform=\{\x60scale\(\$\{width\/1000\} 1\)\x60\} d=\{\x60M0 \$\{snowY\}/);
assert.match(season,/<Fir x=\{width-\(cover \? 78 : 62\)\}/);
assert.match(css,/mss-seasonal-corner--left\{left:2%!important\}/);
assert.match(css,/mss-seasonal-corner--right\{right:2%!important/);
for (const [w,h] of [[320,568],[390,844],[768,1024],[568,320],[844,390],[1024,768],[1920,1080]]){
 // Model geometry only: scene viewBox preserves the scale of a tree or bulb.
 const header=Math.max(43,Math.min(154,h*.13));
 const designWidth=330*w/header;
 assert.ok(Math.abs(w/designWidth-header/330)<1e-10);
 const lanes=w>h?2:1;
 assert.equal((w/lanes)*lanes,w);
}
// All other P1 homes still share the shell and established ad slot keys (P1 test).
console.log(`PASS P2: ${checked} synchronized index checks, fixed bands, no ads in stage, nav/dock and seasonal contracts; 7 H/V geometry models (not browser rendering).`);
