import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
const read = p => readFileSync(p,"utf8");
const home=read("src/pages/Home.tsx"), ticker=read("src/components/home/ArcadeTicker.tsx"), css=read("src/components/home/eventTicker.css"), shell=read("src/components/home/PremiumHome.tsx");
function sourceBetween(start,end){const a=home.indexOf(start),b=home.indexOf(end,a+1);assert.ok(a>=0&&b>a);return home.slice(a,b);}
const source=sourceBetween("function fmtNumHome(","function buildTickerDetailRows(")+sourceBetween("function getRecordSnapshotFromStats(","function ensureKillerTickerItemFirst(");
const build=new Function("emptyActiveProfileStats","pickTickerImage","pickLegacyLocalizedText",stripTypeScriptTypes(source,{mode:"strip"})+"\nreturn buildArcadeItems;")(()=>({}),()=>"", (lang,fr,en,es)=>({fr,en,es}[lang]??fr));
const byId=(stats,lang="fr")=>Object.fromEntries(build({}, {id:"test"},stats,(_k,d)=>d,lang).map(item=>[item.id,item]));
let items=byId({recordBestVisitX01:180,recordBestCOX01:57,x01MultiSessions:2,x01MultiWinrate:1,x01MultiAvg3D:69.91,onlineMatches:3,onlineWinrate:0,killerSessions:4,killerKills:9,trainingHitsS:5,trainingHitsD:10,trainingGoalSuccessRate:.5,sessionsGlobal:12});
assert.deepEqual(items["last-records"].metrics.map(m=>m.value),[180,57,69.91.toFixed(2)]); // fallback avg uses the actual existing snapshot
assert.deepEqual(items["last-local-match"].metrics.map(m=>m.value),[2,"100%","69.91"]);
assert.deepEqual(items["last-online-match"].metrics.map(m=>m.value),[3,"0%"]);
assert.deepEqual(items["training-summary"].metrics.map(m=>m.value),[15,"50%"]);
assert.deepEqual(items["killer-summary"].metrics.map(m=>m.value),[4,9]);
assert.equal(items["month-summary"].metrics[0].value,12);
assert.equal(byId({recordBestVisitX01:180},"en")["last-records"].metrics[0].label,"Best visit");
assert.equal(byId({recordBestVisitX01:180},"es")["last-records"].metrics[0].label,"Mejor tirada");
items=byId({});
for(const id of ["last-records","last-local-match","last-online-match","online-leader","training-summary","killer-summary","month-summary"]){assert.equal(items[id].metrics.length,0,id);assert.ok(items[id].text);}
assert.equal(items["tip-of-day"].metrics,undefined);
assert.match(ticker,/const premiumEvent = !!homeNav && !current.monetizedAd && \(homeNav.desktopFooter \|\| homeNav.portrait\)/);
assert.ok(ticker.indexOf("if(homeNav?.compact)")<ticker.indexOf("const premiumEvent"));
assert.match(ticker,/\{metric.label\}/);assert.match(ticker,/\{metric.value\}/);
assert.match(ticker,/\{current.text\}/);assert.match(ticker,/\{current.detail\}/);
assert.match(ticker,/onClick=\{\(\) => setIndexSafe\(i\)\}/);
assert.match(ticker,/<HomeInfoAction id=\{current.id\} destination=\{current.action\}/);
assert.match(shell,/desktopFooter,portrait:!landscape/);
assert.match(css,/mss-p16-event-value[\s\S]*font-variant-numeric:tabular-nums/);
assert.match(css,/object-fit:contain;object-position:center/);
for(const rule of css.replace(/\/\*[\s\S]*?\*\//g,"").matchAll(/([^{}]+)\{[^{}]*\}/g))assert.match(rule[1],/mss-p16-event/);
console.log("PASS P16: real Darts data (including 0% and empty states), FR/EN/ES labels, preserved routes, rotation, P11 branch, event-only CSS. No browser rendering.");
