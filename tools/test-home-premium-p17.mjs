import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
const read=p=>readFileSync(p,"utf8");
const css=read("src/components/home/portraitHarmony.css");
const shell=read("src/components/home/PremiumHome.tsx");
const action=read("src/components/home/HomeInfoAction.tsx");
const modes=read("src/components/home/HomeModesTicker.tsx");
assert.match(shell,/landscape\?" mss-home-p4-landscape":" mss-home-p17-portrait"/);
assert.match(shell,/value=\{\{sport,go,compact:true\}\}/);
assert.match(shell,/import "\.\/portraitHarmony.css"/);
for (const rule of css.replace(/\/\*[\s\S]*?\*\//g,"").matchAll(/([^{}]+)\{[^{}]*\}/g)) {
 const selector=rule[1].trim();
 if (!selector.startsWith("@container")) assert.match(selector,/^\.mss-home-p17-portrait\b/);
}
assert.match(css,/mss-home-footer-shell[\s\S]*background:var\(--p17-surface\)/);
assert.match(css,/mss-p15-tip-content>\.mss-p15-copy\s*\{[^}]*flex:1/);
assert.match(css,/mss-p15-kpi>div:last-child\s*\{[^}]*color:var\(--home-accent\)/);
assert.match(css,/mss-p17-portrait-ticker\s*\{[^}]*margin-top:auto!important/);
assert.match(css,/mss-p17-portrait-ticker img\s*\{[^}]*object-fit:contain/);
const portrait=action.slice(action.indexOf("if(nav.portrait && !nav.compact)"),action.indexOf('  return <button type="button" className="mss-p9-action"'));
assert.equal((portrait.match(/<img /g)||[]).length,1);
assert.match(portrait,/src=\{desktopTicker\}/);
assert.match(portrait,/aria-label=\{label\}/);
assert.match(portrait,/nav.go\(target.tab,target.params\)/);
assert.doesNotMatch(portrait,/<span|›/);
assert.match(modes,/artworkOnly=desktopImageOnly\|\|portraitImageOnly/);
assert.match(modes,/!imageOnly&&<span>/);
const home=read("src/pages/Home.tsx");
const snippet=home.slice(home.indexOf("const TICKER_IMAGES = {"),home.indexOf("const FOOT_HOME_IMAGES"));
// P19 supersedes only the former remote fallback: all twenty variants ship locally.
const build=new Function("LOCAL_ARCADE_BACKGROUNDS",stripTypeScriptTypes(snippet,{mode:"strip"})+"\nreturn {pickTickerImage,TICKER_IMAGES};");
const empty=build({});
assert.doesNotMatch(snippet,/https?:|IMG_BASE|cdn\.jsdelivr/);
assert.equal(empty.pickTickerImage("tipAdvice","test-profile"),"");
const files=Object.values(empty.TICKER_IMAGES).flat();
assert.equal(files.length,20);
assert.equal(new Set(files).size,20);
const urls=Object.fromEntries(files.map(filename=>{
 const path="src/assets/home/arcade/"+filename;
 const bytes=readFileSync(path);
 assert.equal(bytes.subarray(0,4).toString(),"RIFF");
 assert.equal(bytes.subarray(8,12).toString(),"WEBP");
 return ["../assets/home/arcade/"+filename,"/assets/"+filename];
}));
const local=build(urls).pickTickerImage;
for(const [key,variants] of Object.entries(empty.TICKER_IMAGES)){
 const seen=new Set();
 for(let i=0;i<100;i++){
  const seed="test-profile-"+i;
  const url=local(key,seed);
  assert.ok(variants.some(name=>url==="/assets/"+name));
  assert.equal(local(key,seed),url);
  seen.add(url);
 }
 assert.equal(seen.size,2,"both original variants reachable for "+key);
}
const chosen=local("tipAdvice","test-profile").split("/").pop();
const jpg=build({...urls,["../assets/home/arcade/"+chosen.replace(/\.webp$/,".jpg")]:"/local.jpg"}).pickTickerImage;
assert.equal(jpg("tipAdvice","test-profile"),"/local.jpg");
const png=build({["../assets/home/arcade/"+chosen.replace(/\.webp$/,".png")]:"/local.png"}).pickTickerImage;
assert.equal(png("tipAdvice","test-profile"),"/local.png");
assert.ok(existsSync("src/assets/home/arcade/README.md"));
const rotation=read("src/monetization/housePromoRotation.ts");
const slots=read("src/monetization/AdSlot.tsx"), promo=read("src/components/home/HomeHousePromo.tsx");
assert.match(rotation,/HOUSE_PROMO_ROTATION_MS = 12000/);
assert.match(rotation,/if \(!document.hidden\) setIndex/);
assert.match(rotation,/window.clearInterval\(id\)/);
assert.doesNotMatch(rotation,/showInlineGoogleAd|loadAd\(|adsbygoogle|fetch\(/);
assert.match(slots,/useHousePromoIndex\(eligible &&/);
assert.match(slots,/\[native, paidEligible, placement, slotKey\]/);
assert.match(promo,/useHousePromoIndex\(prefs.houseAdsEnabled && !adFree/);
assert.doesNotMatch(promo,/showInlineGoogleAd|InlineAdBanner/);
assert.equal((shell.match(/<HomeHousePromo /g)||[]).length,1); // existing P4 geometry
const native=read("android/app/src/main/java/com/multisportsscoring/app/InlineAdMobPlugin.java");
assert.match(native,/if \(firstLoad\) applyRect\(holder, call\)/);
assert.match(native,/if \(firstLoad\) call.resolve\(\)/);
assert.match(native,/if \(holder.loaded\) return;\s*if \(slots.get\(slotId\) == holder\) destroySlot/);
assert.equal((native.match(/adView.loadAd\(/g)||[]).length,1);
console.log("PASS P17: portrait scope, image-only routes and mode fallback, actual background resolver priority, house-only rotation, native refresh lifecycle source contracts.");
