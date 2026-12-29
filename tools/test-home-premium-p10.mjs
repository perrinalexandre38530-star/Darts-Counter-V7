import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {isCompactHomeViewport} from "../src/components/home/homeCompact.ts";
const read=p=>readFileSync(p,"utf8");
const shell=read("src/components/home/PremiumHome.tsx");
const compact=shell.slice(shell.indexOf('return <HomeNavigation.Provider value={{sport,go,compact:true}}>'));
assert.equal((compact.match(/<InlineAdBanner /g)||[]).length,1);
assert.ok(!/HomeHousePromo|home_secondary|bottomAd/.test(compact));
assert.equal((compact.match(/<section className="mss-premium-carousel(?: mss-p11-carousel)?"/g)||[]).length,1);
assert.ok(shell.includes('...slides.filter((_,i)=>i!==profileIndex)') || shell.includes('if(i===profileIndex)return'));
assert.ok(shell.includes('HOME_ROTATION_MS'));
assert.ok(read("src/components/GlobalTopNav.tsx").includes('compactHome ? compactHidden : collapsed'));
assert.ok(read("src/components/GlobalTopNav.tsx").includes('else if(compactHome)setCompactHidden(next)'));
assert.ok(read("src/awena/components/AwenaOverlay.tsx").includes('data-mss-awena-mic="1"'));
assert.ok(read("src/components/BottomNav.tsx").includes('aria-label={t.label}'));
for(const [w,h] of [[568,320],[640,360],[844,390],[915,412],[1024,500]]) assert.equal(isCompactHomeViewport(w,h,"phone",true),true);
for(const [w,h,d,t] of [[390,844,"phone",true],[1366,768,"desktop",false],[1920,1080,"tv",true],[844,390,"tv",true],[844,390,"desktop",false],[1024,768,"tablet",true]]) assert.equal(isCompactHomeViewport(w,h,d,t),false);
// P11 retains P10's selection/navigation/ad contract, but replaces its
// two-cell geometry. Run the new fixture rather than testing obsolete markup.
if(shell.includes("mss-home-p11-harmony")){
 if(process.env.P10_PLAYWRIGHT&&!process.env.P11_PLAYWRIGHT)process.env.P11_PLAYWRIGHT=process.env.P10_PLAYWRIGHT;
 if(process.env.P10_CHROMIUM&&!process.env.P11_CHROMIUM)process.env.P11_CHROMIUM=process.env.P10_CHROMIUM;
 await import("./test-home-premium-p11.mjs");
 process.exit(0);
}
// Conservative space-budget model with both bars in all four combinations.
let budgets=0;
for(const [w,h] of [[568,320],[640,360],[844,390],[915,412],[1024,500]]){
 for(const top of [12,50])for(const rail of [12,60]){
  const welcome=Math.max(48,Math.min(75,h*.15));
  const usableWidth=w-rail;
  const stage=h-top-welcome-34-58-25;
  assert.ok(stage>=100,`stage ${w}×${h}: ${stage}`);
  assert.ok(usableWidth*.42>=200);
  budgets++;
 }
}
console.log(`PASS P10: ${budgets} theoretical height/width budgets, not DOM rendering.`);
console.log("PASS P10: device selection, one real advertising slot, single carousel, profile exclusion, compact TopNav isolation and Awena anchor.");
// Optional actual Chromium CSS fixture. This does not claim full React application
// coverage; the source app must also be tested after npm ci succeeds.
if(!process.env.P10_PLAYWRIGHT){console.log("SKIP browser fixture: set P10_PLAYWRIGHT to the Playwright module entry.");process.exit(0);}
const {chromium}=await import(process.env.P10_PLAYWRIGHT);
const css=read("src/components/home/premiumHome.css");
const topcss=read("src/styles/global-top-nav.css");
const browser=await chromium.launch({executablePath:process.env.P10_CHROMIUM||"/usr/bin/chromium",headless:true,args:["--no-sandbox"]});
let checks=0;
try{
 for(const [w,h] of [[568,320],[640,360],[844,390],[915,412],[1024,500]]){
  const page=await browser.newPage({viewport:{width:w,height:h},hasTouch:true,isMobile:true});
  for(const top of ["collapsed","visible"])for(const bottom of ["collapsed","visible"]){
   await page.setContent(`<!doctype html><html data-msc-orientation="landscape" data-msc-device="phone" data-mss-topnav="${top}" data-mss-bottomnav="${bottom}"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;color:white;background:#080b12;font-family:Arial,sans-serif}*{box-sizing:border-box}${topcss}\n${css}</style></head><body><main class="dc-themed-route" data-msc-route="home"><div class="mss-premium-home mss-home-p10-compact" style="--home-accent:#f6c256"><div class="mss-premium-welcome"><div class="msc-sport-home-welcome-card" style="display:flex;flex-direction:column;align-items:center"><span>BIENVENUE</span><strong>LANCER DE HACHES SCORING</strong></div></div><div class="mss-p10-profile"><div class="mss-premium-panel mss-premium-panel--left"><div class="mss-premium-panel-content"><div class="mss-p10-profile-card"><div class="mss-p10-player"><span style="width:34px;height:34px;border-radius:50%;background:#888"></span><strong>Joueur de test</strong></div><div class="mss-p10-kpis">${["Parties","Victoires","Record","Moyenne"].map(x=>`<div class="mss-p10-kpi"><strong>20</strong><span>${x}</span></div>`).join("")}</div><button class="mss-p9-action"><span></span><span>Voir les statistiques</span>›</button></div></div></div></div><section class="mss-premium-carousel"><div class="mss-premium-stage"><div class="mss-premium-panel mss-premium-panel--left"><div class="mss-premium-panel-content"><article class="mss-p10-info-card"><strong>Événement sportif</strong><div class="mss-p10-info-text">Résultats et prochaines rencontres de la discipline.</div><button class="mss-p9-action"><span></span><span>Voir les compétitions</span>›</button></article></div></div></div><div class="mss-premium-controls mss-p10-controls"><button>‹</button><span>1 / 4</span><button>›</button></div></section><div class="mss-premium-news"><button class="mss-home-news-card" style="display:grid;width:100%"><img alt="" style="height:26px"><span><strong>LIVE SPORTS</strong><span>Actualité sportive du jour</span></span><span>›</span></button></div><div class="mss-premium-ad mss-premium-ad-top"><div data-dc-paid-inline-ad style="min-height:58px;background:#282c37">Publicité</div></div></div></main><nav class="bottom-nav ${bottom==="collapsed"?"mss-bottom-collapsed":""}">${Array.from({length:10},()=>'<button class="tab pill"><span class="pill-inner"><span class="tab-icon">●</span><span class="tab-label">Menu</span></span></button>').join("")}</nav><button class="mss-bottom-handle"><span></span></button><div class="mss-topnav"><button class="mss-top-handle"></button>${top==="visible"?'<nav class="mss-topnav-row mss-topnav-row--home"></nav>':""}</div><div data-mss-home-awena="floating" style="position:fixed"><div class="mss-home-awena-anchor"><button data-mss-awena-avatar="1" style="position:absolute"></button><button data-mss-awena-mic="1" style="position:absolute"></button></div></div></body></html>`);
   const g=await page.evaluate(()=>{
    const rect=s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
    const rail=document.querySelector(".bottom-nav"), label=rail.querySelector(".tab-label");
    return {stage:rect(".mss-premium-stage"),profile:rect(".mss-p10-profile"),news:rect(".mss-premium-news"),ad:rect(".mss-premium-ad-top"),header:rect(".mss-premium-welcome"),mic:rect("[data-mss-awena-mic]"),anchor:rect(".mss-home-awena-anchor"),rail:rect(".bottom-nav"),scroll:rail.scrollHeight>rail.clientHeight,labels:getComputedStyle(label).display,pageScroll:document.documentElement.scrollHeight>innerHeight,contentFits:[...document.querySelectorAll(".mss-premium-panel")].every(e=>e.scrollHeight<=e.clientHeight+1)};
   });
   const tag=`${w}x${h} ${top}/${bottom}`;
   assert.ok(g.stage.h>=65,tag+JSON.stringify(g));assert.ok(g.ad.h>=58,tag);
   assert.ok(g.profile.right<=g.stage.x+1,tag);assert.ok(g.header.bottom<=g.profile.y+1,tag);
   assert.ok(g.news.bottom<=g.ad.y+1&&g.ad.bottom<=h+1,tag);
   assert.ok(!g.pageScroll,tag);assert.ok(g.contentFits,tag);
   assert.ok(g.mic.x>=g.anchor.x&&g.mic.right<=g.anchor.right+1&&g.mic.bottom<=g.anchor.bottom+1,tag);
   if(bottom==="visible"){assert.equal(g.labels,"none");assert.ok(g.scroll||h>=480,tag);assert.ok(g.rail.right<=g.profile.x,tag);}else assert.equal(g.rail.w,0);
   checks++;
  }
  await page.close();
 }
 console.log(`PASS Chromium: ${checks} compact CSS fixture layouts (5 dimensions × 4 bar states).`);
}finally{await browser.close();}
