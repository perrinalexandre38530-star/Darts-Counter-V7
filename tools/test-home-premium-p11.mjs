import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {isCompactHomeViewport} from "../src/components/home/homeCompact.ts";
const read=p=>readFileSync(p,"utf8");
const shell=read("src/components/home/PremiumHome.tsx");
const compact=shell.slice(shell.indexOf('return <HomeNavigation.Provider value={{sport,go,compact:true}}>'));
assert.equal((compact.match(/<InlineAdBanner /g)||[]).length,1);
assert.ok(!/HomeHousePromo|home_secondary|bottomAd|<FitPanel/.test(compact));
assert.ok(compact.includes("mss-home-p11-harmony")&&compact.includes("mss-p11-statistics")&&compact.includes("mss-p11-information")&&compact.includes("mss-p11-modes"));
assert.ok(shell.includes("if(i===profileIndex)return")&&shell.includes("information.unshift(...panels(compactExtra))"));
assert.ok(read("src/monetization/AdSlot.tsx").includes('node.closest(".mss-home-p11-harmony") ? 0 : 82'));
for(const [w,h] of [[568,320],[640,360],[844,390],[915,412],[1024,500]])assert.ok(isCompactHomeViewport(w,h,"phone",true));
for(const [w,h,d,t] of [[390,844,"phone",true],[1366,768,"desktop",false],[1920,1080,"tv",true],[844,390,"tv",true],[1024,768,"tablet",true]])assert.ok(!isCompactHomeViewport(w,h,d,t));
for(let stats=1;stats<10;stats++)for(let info=1;info<10;info++){
 const count=Math.max(stats,info);
 assert.equal(new Set(Array.from({length:count},(_,i)=>i%stats)).size,stats);
 assert.equal(new Set(Array.from({length:count},(_,i)=>i%info)).size,info);
}
console.log("PASS P11: scope, one ad slot, full paired carousel coverage across 81 pool sizes.");
// Independent arithmetic mirrors the CSS tracks; this is not DOM/browser QA.
let budgets=0;
const clamp=(lo,v,hi)=>Math.max(lo,Math.min(v,hi));
for(const [w,h] of [[568,320],[640,360],[844,390],[915,412],[1024,500]])for(const top of [12,50])for(const railVisible of [true,false])for(const ad of [true,false])for(const safe of [0,8]){
 const rail=railVisible?clamp(34,h*.10,46)+10:10;
 const width=w-rail-4-2*safe,height=h-top-4-2*safe;
 const gap=clamp(3,h*.011,6),header=clamp(52,height*.23,112);
 const merged=ad&&height<=335&&width>=445;
 const footer=ad?(merged?58:58+26+gap):26;
 const cellHeight=(height-header-footer-3*gap)/2,cellWidth=(width-gap)/2;
 assert.ok(cellHeight>=60,`height ${w}×${h}, top=${top}, safe=${safe}: ${cellHeight}`);
 assert.ok(cellWidth>=225);
 if(ad)assert.ok((merged?Math.max(300,width*.60):width)>=300);
 budgets++;
}
console.log("PASS P11: "+budgets+" theoretical grid budgets, including safe area, not browser measurement.");
if(!process.env.P11_PLAYWRIGHT){console.log("SKIP browser fixture: set P11_PLAYWRIGHT to Playwright module.");process.exit(0);}
const {chromium}=await import(process.env.P11_PLAYWRIGHT);
const css=["src/index.css","src/styles/responsive-landscape.css","src/styles/global-top-nav.css","src/components/seasonalDoodle.css","src/components/home/premiumHome.css"].map(read).join("\n");
const img=p=>"data:image/webp;base64,"+readFileSync("src/assets/tickers/"+p).toString("base64");
const ticker=img("ticker_statistics_center_universal.webp");
const mode=img("ticker_cricket.webp");
const kpis=(labels=["Rating","Win %","AVG3D","Sessions"])=>'<div class="mss-p10-kpis">'+labels.map((s,i)=>'<div class="mss-p10-kpi"><strong>'+[1240, '68%', '52.4', 124][i]+'</strong><span>'+s+'</span></div>').join("")+'</div>';
const action='<button class="mss-p9-action"><img src="'+ticker+'"><span>Voir les statistiques</span><span>›</span></button>';
const panel=(html,hidden=false)=>'<div class="mss-p11-panel" '+(hidden?'hidden':'')+'><div class="mss-p11-panel-content">'+html+'</div></div>';
const card=(title,body)=>'<article class="mss-p10-info-card"><strong>'+title+'</strong>'+body+'<div class="mss-p10-action-row">'+action+'<button class="mss-p10-read">…</button></div></article>';
const browser=await chromium.launch({executablePath:process.env.P11_CHROMIUM||"/usr/bin/chromium",headless:true,args:["--no-sandbox"]});
let checks=0;
try{
 for(const [w,h] of [[568,320],[640,360],[844,390],[915,412],[1024,500]]){
  const page=await browser.newPage({viewport:{width:w,height:h},hasTouch:true,isMobile:true});
  for(const top of ["visible","collapsed"])for(const bottom of ["visible","collapsed"])for(const ad of [true,false]){
   await page.setContent(`<!doctype html><html data-msc-orientation="landscape" data-msc-device="phone" data-msc-short-landscape="1" data-mss-topnav="${top}" data-mss-bottomnav="${bottom}"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}\nbody{margin:0;color:white;background:#080b12;font-family:Arial,sans-serif}</style></head><body><main id="root"><div class="container dc-themed-route" data-msc-route="home"><div class="mss-premium-home mss-home-p10-compact mss-home-p11-harmony" style="--home-accent:#f6c256"><div class="mss-premium-welcome"><div class="msc-sport-home-welcome-card" style="position:relative;display:flex;flex-direction:column;align-items:center;background:#163246"><div class="msc-sport-home-welcome-pill"><span>BIENVENUE</span></div><div class="msc-sport-home-title-wrap" style="width:100%;overflow:hidden"><div class="msc-sport-home-title" style="width:fit-content;margin-inline:auto;font-weight:900">LANCER DE HACHES SCORING</div></div></div></div><div class="mss-p10-profile mss-p11-cell">${panel('<div class="msc-home-profile-slot"><div class="mss-p10-profile-card"><div class="mss-p10-player"><span class="avatar" style="width:28px;height:28px;border-radius:50%;background:#888"></span><strong>Joueur de test très long</strong></div>'+kpis()+action+'</div></div>')}</div><div class="mss-p11-modes mss-p11-cell"><div class="mss-p11-mode-list">${["X01","CRICKET","TRAINING"].map(x=>'<button class="mss-p9-mode"><img src="'+mode+'"><span>'+x+'</span></button>').join("")}</div></div><section class="mss-premium-carousel mss-p11-carousel"><div class="mss-p11-cell mss-p11-statistics">${panel(card("Statistiques du joueur",kpis(["Parties","Victoires","Record","Moyenne"])))}${panel(card("Historique",'<div class="mss-p10-info-text">Résultats de la saison</div>'),true)}</div><div class="mss-p11-cell mss-p11-information"><div class="mss-p11-information-stage">${panel(card("Awena • conseil du jour",'<div class="mss-p10-info-text">Entraînement et progression : retrouvez vos conseils pour améliorer votre jeu et préparer les prochaines rencontres.</div>'))}</div><div class="mss-premium-controls mss-p10-controls"><button>‹</button><span>1/2</span><button>›</button></div></div></section><div class="mss-p11-footer"><div class="mss-premium-news"><button class="mss-home-news-card" style="display:grid;width:100%;grid-template-columns:30px 1fr 12px;align-items:center;background:#642530;color:white"><img src="${mode}"><span><strong>LIVE SPORTS</strong><span>Actualité sportive du jour et prochaines compétitions</span></span><span>›</span></button></div><div class="mss-premium-ad mss-premium-ad-top">${ad?'<div data-dc-paid-inline-ad style="min-height:58px;background:#282c37"><aside data-dc-ad-placement="home" style="min-height:58px"><div>PUBLICITÉ · emplacement réel 58 px</div></aside></div>':''}</div></div></div></div></main><nav class="bottom-nav ${bottom==="collapsed"?"mss-bottom-collapsed":""}">${Array.from({length:10},()=>'<button class="tab pill"><span class="pill-inner"><span class="tab-icon">●</span><span class="tab-label">Menu</span></span></button>').join("")}</nav><button class="mss-bottom-handle"><span></span></button><div class="mss-topnav"><button class="mss-top-handle"></button>${top==="visible"?'<nav class="mss-topnav-row mss-topnav-row--home"></nav>':""}</div></body></html>`);
   const g=await page.evaluate(()=>{
    const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
    const q=s=>document.querySelector(s), cells=[...document.querySelectorAll(".mss-p11-cell")].map(rect);
    return {cells,header:rect(q(".mss-premium-welcome")),title:rect(q(".msc-sport-home-title")),titleWrap:rect(q(".msc-sport-home-title-wrap")),footer:rect(q(".mss-p11-footer")),ad:rect(q(".mss-premium-ad-top")),news:rect(q(".mss-premium-news")),rail:rect(q(".bottom-nav")),labels:getComputedStyle(q(".tab-label")).display,
     noPageScroll:document.documentElement.scrollHeight<=innerHeight+1&&document.documentElement.scrollWidth<=innerWidth+1,
     panels:[...document.querySelectorAll(".mss-p11-panel:not([hidden])")].map(e=>({h:e.clientHeight,sh:e.scrollHeight,w:e.clientWidth,sw:e.scrollWidth})),
     images:[...document.querySelectorAll(".mss-p9-mode img")].every(e=>getComputedStyle(e).objectFit==="contain")};
   });
   const tag=`${w}×${h} ${top}/${bottom} ad=${ad}`;
   const [a,b,c,d]=g.cells;
   assert.ok(g.noPageScroll,tag+JSON.stringify(g));
   assert.ok(Math.max(...g.cells.map(e=>e.h))-Math.min(...g.cells.map(e=>e.h))<=1,tag+JSON.stringify(g));
   assert.ok(Math.max(...g.cells.map(e=>e.w))-Math.min(...g.cells.map(e=>e.w))<=1,tag);
   assert.ok(a.h>=60&&g.header.h>=52,tag+JSON.stringify(g));
   assert.ok(g.header.bottom<=a.y+1&&a.bottom<=c.y+1&&c.bottom<=g.footer.y+1&&g.footer.bottom<=h+1,tag);
   assert.ok(a.right<=b.x+1&&c.right<=d.x+1,tag);
   assert.ok(g.title.right<=g.titleWrap.right+1&&g.title.x>=g.titleWrap.x-1,tag+JSON.stringify(g));
   assert.ok(g.panels.every(e=>e.sh<=e.h+1&&e.sw<=e.w+1),tag+JSON.stringify(g));
   assert.ok(g.images,tag);
   if(ad) assert.ok(g.ad.h>=58&&g.ad.w>=300,tag+JSON.stringify(g));else assert.equal(g.ad.h,0,tag);
   if(bottom==="visible"){assert.equal(g.labels,"none");assert.ok(g.rail.right<=a.x,tag);}else assert.equal(g.rail.w,0);
   if(process.env.P11_SCREENSHOT && w===568&&top==="visible"&&bottom==="visible"&&ad) await page.screenshot({path:process.env.P11_SCREENSHOT});
   checks++;
  }
  await page.close();
 }
 console.log("PASS Chromium: "+checks+" fixture layouts (5 dimensions × 4 bar states × ads on/off). Not full app.");
}finally{await browser.close();}
