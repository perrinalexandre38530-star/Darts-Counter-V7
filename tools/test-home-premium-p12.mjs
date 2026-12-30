import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { isDesktopHomeFooter } from "../src/components/home/homeDesktopFooter.ts";
const read=p=>readFileSync(p,"utf8");
const source=read("src/components/home/HomeInfoAction.tsx");
const shell=read("src/components/home/PremiumHome.tsx");
const css=read("src/components/home/premiumHome.css").split("/* P13 —")[1];
const base={landscape:true,compact:false,userAgent:"Mozilla/5.0 (Windows NT 10.0; Win64; x64)",platform:"Win32",touchPoints:0,device:"tablet",finePointer:true};
const checks=[
 ["Windows PC in iframe",{},true],
 ["Windows touch PC misclassified tablet",{touchPoints:10,finePointer:false},true],
 ["Windows narrow viewport labelled phone",{device:"phone"},true],
 ["Mac",{userAgent:"Macintosh",platform:"MacIntel"},true],
 ["Linux",{userAgent:"X11; Linux x86_64",platform:"Linux x86_64"},true],
 ["ChromeOS",{userAgent:"X11; CrOS x86_64",platform:"Linux x86_64",touchPoints:5},true],
 ["iPad desktop browsing",{userAgent:"Macintosh",platform:"MacIntel",touchPoints:5},false],
 ["Android tablet and mouse",{userAgent:"Linux; Android 15",platform:"Linux armv8l"},false],
 ["iPhone",{userAgent:"iPhone",platform:"iPhone"},false],
 ["TV dataset",{device:"tv"},false],
 ["TV user agent",{userAgent:"Linux; Tizen 7.0",platform:"Linux"},false],
 ["PC portrait",{landscape:false},false],
 ["P11 compact",{compact:true},false],
];
for(const [name,opts,expected] of checks)assert.equal(isDesktopHomeFooter({...base,...opts}),expected,name);
for(const name of ["statsImage","historyFr","historyEn","trainingFr","trainingEn","clockImage","trainingStatsImage","competitionsImage","gamesImage"]){
 const match=source.match(new RegExp('import '+name+' from "(../../assets/[^"]+)"'));
 assert.ok(match,name);
 assert.ok(existsSync("src/"+match[1].slice("../../".length)),match[1]);
}
assert.doesNotMatch(source,/import .*ticker_agenda_fr/); // absent from reference ZIP
assert.match(source,/stats: statsImage/);
assert.match(source,/history: lang === "fr" \? historyFr : historyEn/);
assert.match(source,/competitions: competitionsImage/);
const desktop=source.slice(source.indexOf("if(nav.desktopFooter)"),source.indexOf('  return <button type="button" className="mss-p9-action"'));
assert.match(desktop,/aria-label=\{label\}/);
assert.match(desktop,/nav.go\(target.tab,target.params\)/);
assert.equal((desktop.match(/<img /g)||[]).length,1);
assert.doesNotMatch(desktop,/<span|\{label\}<|›/);
assert.match(shell,/value=\{\{sport,go,desktopFooter\}\}/);
assert.match(shell,/desktopFooter\?" mss-home-p13-pc":""/);
assert.match(shell,/value=\{\{sport,go,compact:true\}\}/);
assert.match(css,/\.mss-home-p13-pc \.mss-home-footer-body/);
assert.match(css,/margin-top:auto!important/);
assert.match(css,/object-fit:contain;object-position:center bottom/);
assert.doesNotMatch(css,/data-msc-pointer|:has\(/);
for(const path of ["src/pages/Home.tsx","src/pages/petanque/PetanqueHome.tsx","src/pages/running/RunningHome.tsx"]){
 const file=read(path);
 assert.match(file,/mss-home-footer-shell/);
 assert.match(file,/mss-home-footer-body/);
}
for(const path of ["src/components/home/ActiveProfileCard.tsx","src/components/home/ArcadeTicker.tsx","src/pages/esports/EsportsHub.tsx"])assert.match(read(path),/mss-home-footer-body/);
console.log("PASS P13: "+checks.length+" classifications PC/mobile/TV, image unique, assets, accès, ancrages explicites et isolation P11. Aucun rendu navigateur.");
