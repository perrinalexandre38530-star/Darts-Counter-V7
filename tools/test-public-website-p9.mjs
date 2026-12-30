import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const pub=path.join(root,'public');
const base='https://multisports-scoring.pages.dev';
const read=p=>fs.readFile(path.join(root,p),'utf8');
const cat=JSON.parse(await read('public/seo/p9-catalog.json'));
const appCatalog=await read('src/config/sportCatalog.ts');
const active=[...appCatalog.matchAll(/\{ id: "(\w+)", label: "[^"]+", accent: "[^"]+", enabled: true \}/g)].map(m=>m[1]).sort();
assert.deepEqual(cat.enabled.map(s=>s.id).sort(),active);
const android=JSON.parse((await read('src/config/androidStoreV1.ts')).match(/ANDROID_STORE_V1_SPORT_IDS = (\[.*?\])/)[1]);
assert.deepEqual(cat.enabled.filter(s=>s.androidStoreV1Allowed).map(s=>s.id).sort(),android.sort());
const sitemap=[...(await read('public/sitemap.xml')).matchAll(/<loc>(.*?)<\/loc>/g)].map(x=>x[1]);
const plain=(await read('public/sitemap-google.txt')).trim().split(/\r?\n/);
assert.equal(new Set(sitemap).size,sitemap.length);
assert.deepEqual([...sitemap].sort(),[...plain].sort());
const pages=sitemap.filter(u=>/^https:\/\/multisports-scoring\.pages\.dev\/(fr|en)\//.test(u));
let count=0,images=new Set(), links=0;
for(const u of pages){
 const url=new URL(u), local=path.join(pub,url.pathname,'index.html');
 const html=await fs.readFile(local,'utf8');
 if(!html.includes('class="mss-p9"'))continue;
 count++;
 assert.equal([...html.matchAll(/<h1(?:\s|>)/g)].length,1,u);
 assert.ok(html.includes('href="'+u+'"'),u);
 assert.ok(html.includes('rel="canonical" href="'+u+'"'),u);
 const alt=[...html.matchAll(/hreflang="(fr|en)" href="([^"]+)"/g)];
 assert.equal(alt.length,2,u);
 assert.ok(html.includes('name="viewport"'));
 assert.ok(html.includes('/seo/p9.css'));
 assert.ok(html.includes('SoftwareApplication'));
 assert.ok(!/adsbygoogle|googletagmanager|pagead2\.googlesyndication/.test(html),'No new trackers without consent');
 for(const m of html.matchAll(/\b(?:href|src)="(\/[^"]+)"/g)){
  const target=new URL(m[1],base);
  if(target.origin!==base)continue;
  const file=path.join(pub,target.pathname);
  const st=await fs.stat(file);
  if(st.isDirectory())await fs.access(path.join(file,'index.html'));
  if(m[1].startsWith('/seo/p9/')&&m[1].endsWith('.webp')){
   images.add(m[1]);
   const bytes=await fs.readFile(file);assert.equal(bytes.subarray(0,4).toString(),'RIFF');assert.equal(bytes.subarray(8,12).toString(),'WEBP');
  }
  links++;
 }
}
assert.equal(count,44);
const alias=await read('public/landing/index.html');
assert.ok(alias.includes("location.hash.startsWith('#/')"));
assert.ok(alias.includes('rel="canonical" href="'+base+'/fr/"'));
assert.ok(alias.includes('https://apps.microsoft.com/detail/9pn8bkg7q0xn'));
assert.ok(alias.includes('https://play.google.com/store/apps/details?id=com.multisportsscoring.app'));
const css=await read('public/seo/p9.css');
for(const rule of ['max-width:600px','max-width:1050px','min-width:1800px','prefers-reduced-motion','focus-visible'])assert.ok(css.includes(rule));
console.log(`P9 PASS: ${count} FR/EN pages, ${links} local link/image references, ${images.size} WebP used, ${sitemap.length} sitemap URLs, ${active.length} active sports, ${android.length} Android-allowed. Responsive CSS rules present (not a browser render).`);
