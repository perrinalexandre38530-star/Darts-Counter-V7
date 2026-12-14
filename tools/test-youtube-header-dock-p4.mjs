import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {placeYoutubeHeaderDock as place,YOUTUBE_DOCK_WIDTH as W,YOUTUBE_DOCK_HEIGHT as H} from '../src/lib/youtubeHeaderDock.ts';
const rect=(left,top,right,bottom)=>({left,top,right,bottom});
const portrait=rect(0,44,390,760), header=rect(0,48,390,142);
const back=rect(10,73,52,115), awena=rect(334,72,382,120);
function contained(p,r,v,obstacles){
 assert.ok(p); assert.ok(p.left>=Math.max(r.left,v.left)+4);assert.ok(p.top>=Math.max(r.top,v.top)+4);
 assert.ok(p.left+p.width<=Math.min(r.right,v.right)-4);assert.ok(p.top+p.height<=Math.min(r.bottom,v.bottom)-4);
 for(const o of obstacles)assert.ok(p.left+p.width+4<=o.left||p.left-4>=o.right||p.top+p.height+4<=o.top||p.top-4>=o.bottom);
}
const p=place(header,[back,awena],portrait);contained(p,header,portrait,[back,awena]);assert.equal(p.mode,'preview');assert.equal(p.width,104);assert.equal(p.height,59);assert.equal(p.left+p.width,330);
const big=rect(0,50,390,300);const q=place(big,[back,awena],portrait);contained(q,big,portrait,[back,awena]);assert.equal(q.mode,'video');assert.equal(q.width,W);assert.equal(q.height,H);
const narrow=rect(0,48,210,120), controls=[rect(0,58,65,112),rect(155,58,210,112)];const small=place(narrow,controls,portrait);contained(small,narrow,portrait,controls);assert.equal(small.mode,'preview');assert.ok(small.width<104);
const land=rect(120,50,1200,155), v=rect(110,44,1280,720), obs=[rect(1130,70,1190,130)];const l=place(land,obs,v);contained(l,land,v,obs);assert.equal(l.mode,'preview');assert.equal(l.left+l.width,1126);
assert.equal(place(rect(0,-100,390,20),[],portrait),null);
assert.equal(place(rect(0,48,390,70),[],portrait),null);
assert.equal(place(header,[header],portrait),null);
for(let h=34;h<280;h++)for(const width of [160,240,320,390,800,1280]){
 const r=rect(0,48,width,48+h), v=rect(0,44,width,700);const ob=[rect(4,50,48,48+h),rect(width-54,50,width-4,48+h)];const p=place(r,ob,v);if(p){contained(p,r,v,ob);if(p.mode==='video')assert.ok(p.width>=208&&p.height>=234);else assert.ok(p.width<=104&&p.height<=59);}
}
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const nav=read('src/components/NavigationBackgroundMusic.tsx'), top=read('src/components/GlobalTopNav.tsx'), css=read('src/styles/global-top-nav.css');
assert.match(nav,/headerVideoPosition=useYoutubeHeaderDock\(route,/);
assert.match(nav,/const compactVideo=[^;]+&&headerVideoPosition\?\.mode==="video";/);
assert.match(nav,/videoAllowed=\{panelVisible\}/);
assert.match(top,/headerVideoPosition\?\.mode==="preview"/);
assert.match(top,/style=\{!open&&compactVideo&&headerVideoPosition\?\{top:headerVideoPosition.top,left:headerVideoPosition.left,width:headerVideoPosition.width,height:headerVideoPosition.height\}/);
assert.match(css,/\.is-video-dock \.mss-external-video-area\{width:100%!important;min-width:200px!important;height:200px!important;/);
assert.equal((nav.match(/<ExternalPlaylistPlayer /g)||[]).length,1,'single stable player');
console.log('TOPNAV P4.1: 1476 geometry combinations, strict header bounds, collisions, official iframe and preview contracts OK');
