import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read=p=>readFileSync(p,"utf8");
const css=read("src/components/home/premiumHome.css");
const rules=css.slice(css.indexOf("/* P15 —"));
assert.ok(rules.startsWith("/* P15 —"));
const clean=rules.replace(/\/\*[\s\S]*?\*\//g,"");
for(const match of clean.matchAll(/([^{}]+)\{[^{}]*\}/g)){
 for(const selector of match[1].split(/,(?![^()]*\))/)){
  assert.match(selector.trim(),/^\.mss-home-p13-pc\s/,"PC scope: "+selector);
  assert.match(selector,/mss-premium-carousel|mss-home-p4-events|mss-home-p4-modes/,"right lanes or mode ticker: "+selector);
  assert.doesNotMatch(selector,/mss-home-p4-profile|active-profile-card|mss-premium-ad|mss-home-p11-/);
 }
}
assert.match(rules,/--p15-surface:linear-gradient\(135deg,color-mix\(in srgb,var\(--home-accent\)/);
assert.match(rules,/--p15-tile:radial-gradient/);
assert.match(rules,/mss-p15-title\s*\{[^}]*text-align:center/s);
assert.match(rules,/mss-p15-kpi>div:last-child\s*\{[^}]*color:var\(--home-accent\)/s);
assert.match(rules,/mss-p13-footer-ticker\s*\{[^}]*margin-top:auto!important;[^}]*width:100%/s);
assert.match(rules,/mss-p13-footer-ticker img\s*\{[^}]*width:100%;height:var\(--p15-strip-height\);object-fit:fill/s);
for(const [file,markers] of Object.entries({
 "src/pages/Home.tsx":["{statsTitle}","{statsText}","{detailRows.map","{currentTip?.title","{currentTip?.text","mss-p15-tip-content"],
 "src/pages/petanque/PetanqueHome.tsx":["{leftTitle}","{leftText}","{rightTitle}","{rightText}","{rightDetail}","String(kpis.ends)"],
 "src/pages/running/RunningHome.tsx":["{currentTicker.title}","{currentTicker.text}","value={weekLabel}","stats.activeWeekStreak"],
 "src/components/home/ArcadeTicker.tsx":["{current.title}","{current.text}","{current.detail}","homeNav && !current.monetizedAd","onClick={() => setIndexSafe(i)}"],
 "src/pages/esports/EsportsHub.tsx":["mss-p15-esports-kpi","counts.matches","activeRooms.map","recent.map"]
})){
 const s=read(file);
 for(const marker of markers)assert.ok(s.includes(marker),file+" "+marker);
 assert.ok(s.includes("mss-p15-"),file);
}
const modes=read("src/components/home/HomeModesTicker.tsx");
assert.match(modes,/desktopImageOnly=homeNav\?\.desktopFooter===true&&!compact/);
assert.match(modes,/imageOnly=artworkOnly&&!!current\?\.hasModeArtwork&&!failed/);
assert.match(modes,/\{!imageOnly&&<span>\{label\}/);
assert.match(modes,/aria-label=\{label\} title=\{label\}/);
assert.match(modes,/go\(current\.target\.tab,current\.target\.params\)/);
const hub=read("src/components/menus/MssGamesHubCard.tsx");
assert.match(hub,/mss-p15-hub-copy" style=\{\{display:"none"\}\}/);
assert.match(hub,/\{opts.infoBody\}/);
assert.match(hub,/onClick=\{opts.onClick\}/);
assert.match(hub,/<InfoDot/);
console.log("PASS P15: PC scope, right-only theme, genuine information, full-width actions, mode label fallback and existing navigation.");
if(!process.env.P15_PLAYWRIGHT){console.log("SKIP browser fixture: set P15_PLAYWRIGHT to Playwright module.");process.exit(0);}
const {chromium}=await import(process.env.P15_PLAYWRIGHT);
const browser=await chromium.launch({executablePath:process.env.P15_CHROMIUM||undefined,headless:true,args:["--no-sandbox"]});
const ticker="data:image/webp;base64,"+readFileSync("src/assets/tickers/ticker_statistics_center_universal.webp").toString("base64");
const mode="data:image/png;base64,"+readFileSync("src/assets/tickers/ticker_bastard.png").toString("base64");
try{
 for(const [w,h] of [[1024,600],[1280,720],[1440,900],[1920,1080]]){
  const page=await browser.newPage({viewport:{width:w,height:h}});
  const action='<button class="mss-p13-footer-ticker" aria-label="Statistics"><img src="'+ticker+'" alt=""></button>';
  const content='<div class="mss-home-footer-shell" style="background-image:url('+mode+');height:100%"><div aria-hidden style="position:absolute;inset:0;background:red"></div><div class="mss-home-footer-body"><div class="mss-p15-title">Derniers records</div><div class="mss-p15-copy">Deux résultats disponibles</div><div class="mss-p15-kpi-grid" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr))"><div class="mss-p15-kpi"><div>Record</div><div>180</div></div><div class="mss-p15-kpi"><div>Parties</div><div>2</div></div></div>'+action+'</div></div>';
  await page.setContent('<!doctype html><style>'+css+'\n.fixture{display:grid!important;grid-template:none!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;height:auto!important;gap:8px!important;padding:8px;box-sizing:border-box}.fixture>*{grid-area:auto!important;position:relative;container-type:size;height:290px}.fixture .mss-home-p4-modes{height:150px}.fixture .mss-home-p4-events{height:100px}.fixture .mss-premium-carousel{display:flex!important;flex-direction:column}.fixture .mss-home-footer-shell{position:relative}.fixture .mss-home-footer-body{flex:1;min-height:0}</style><main class="mss-premium-home mss-home-p13-pc fixture" style="--home-accent:#e4b85a"><section class="mss-home-p4-profile">'+content+'</section><section class="mss-premium-carousel">'+content+'</section><section class="mss-home-p4-modes"><button class="mss-p9-mode mss-p15-mode-image-only" aria-label="Bastard"><img src="'+mode+'" alt=""></button></section><section class="mss-home-p4-events"><div class="mss-p15-event-card" style="height:100%;display:flex;flex-direction:column"><div class="mss-home-footer-body"><div class="mss-p15-title">Événement</div><div class="mss-p15-copy">Dernier résultat</div>'+action+'</div></div></section></main>');
  const m=await page.evaluate(()=>{
   const right=document.querySelector(".mss-premium-carousel"),left=document.querySelector(".mss-home-p4-profile"),b=right.querySelector(".mss-home-footer-body"),img=right.querySelector(".mss-p13-footer-ticker img"),button=right.querySelector(".mss-p13-footer-ticker");
   const style=e=>getComputedStyle(e);
   return {rightImage:style(img).objectFit,leftImage:style(left.querySelector(".mss-p13-footer-ticker img")).objectFit,rightOverlay:style(right.querySelector("[aria-hidden]")).display,leftOverlay:style(left.querySelector("[aria-hidden]")).display,title:style(right.querySelector(".mss-p15-title")).textAlign,buttonWidth:button.getBoundingClientRect().width,bodyWidth:b.clientWidth-parseFloat(style(b).paddingLeft)-parseFloat(style(b).paddingRight),bottom:b.getBoundingClientRect().bottom-button.getBoundingClientRect().bottom-parseFloat(style(b).paddingBottom),modeLabels:document.querySelectorAll(".mss-p15-mode-image-only span").length};
  });
  assert.equal(m.rightImage,"fill");assert.equal(m.leftImage,"contain");assert.equal(m.rightOverlay,"none");assert.notEqual(m.leftOverlay,"none");assert.equal(m.title,"center");assert.ok(Math.abs(m.buttonWidth-m.bodyWidth)<=2);assert.ok(Math.abs(m.bottom)<=2);assert.equal(m.modeLabels,0);
  await page.close();
 }
 console.log("PASS P15 browser fixture: 4 PC dimensions; isolated fixture, not full app.");
}finally{await browser.close();}
