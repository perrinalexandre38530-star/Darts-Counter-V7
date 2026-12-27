// A7: run from repository root with Node 18+; optional --live after deployment.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const origin = 'https://multisports-scoring.pages.dev';
const paths = ['fr','en'].flatMap(lang => ['', 'rules/', 'academy/', 'statistics/', 'competitions/'].map(p => `/${lang}/guides/${p}`));
const expected = 'google.com, pub-5323277022978157, DIRECT, f08c47fec0942fa0';
const live = process.argv.includes('--live');
async function read(path) {
  if (!live) return fs.readFile(`public${path.endsWith('/') ? path+'index.html' : path}`, 'utf8');
  const response = await fetch(origin+path, {signal: AbortSignal.timeout(20000), redirect:'follow'});
  assert.equal(response.status,200,path);
  assert.equal(new URL(response.url).origin,origin,path+' unexpected origin');
  if (path.endsWith('/')) assert.match(response.headers.get('content-type')||'', /text\/html/i);
  if (path==='/ads.txt') assert.match(response.headers.get('content-type')||'', /text\/plain/i);
  return response.text();
}
const ads = await read('/ads.txt');
assert.ok(ads.split(/\r?\n/).some(l=>l.trim()===expected),'ads.txt publisher mismatch');
const robots = await read('/robots.txt');
assert.match(robots,/User-agent:\s*Googlebot\s*\nAllow:\s*\//i);
const xml = await read('/sitemap.xml');
const txt = await read('/sitemap-google.txt');
for (const path of paths) {
  const html = await read(path);
  assert.match(html,/<h1\b[^>]*>[\s\S]+?<\/h1>/i,path);
  assert.ok(html.includes(`href="${origin+path}"`),path+' canonical missing');
  assert.ok(xml.includes(`<loc>${origin+path}</loc>`),path+' XML sitemap');
  assert.ok(txt.split(/\r?\n/).includes(origin+path),path+' text sitemap');
  assert.doesNotMatch(html,/<meta\b[^>]*content=["'][^"']*\bnoindex\b/i,path);
  assert.doesNotMatch(html,/pagead2\.googlesyndication\.com|class=["']adsbygoogle/i,path+' unexpected ads');
  console.log('OK',path);
}
console.log('PASS',live?'live HTTP checks':'local source checks','— not an AdSense approval or CMP test');
