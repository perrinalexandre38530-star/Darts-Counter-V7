// Run after Vite build, or against a published Cloudflare origin.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const arg = process.argv[2] || 'dist';
const remote = /^https?:\/\//i.test(arg);
const base = remote ? new URL(arg) : null;
if (remote && (base.pathname !== '/' || base.search || base.hash)) throw new Error('Provide the site origin, without a path.');
const marker = 'MSS_GLOBAL_TOPNAV_P41_HEADER_FIT';
const get = async (file) => {
  if (!file || file.startsWith('/') || file.split('/').includes('..')) throw new Error('Invalid manifest path');
  if (!remote) return readFile(resolve(arg, file), 'utf8');
  const url = new URL(file, base);
  if (url.origin !== base.origin) throw new Error('Unexpected manifest origin');
  url.searchParams.set('mss_music_revision_check', String(Date.now()));
  const response = await fetch(url, {cache:'no-store', signal:AbortSignal.timeout(20000)});
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  return response.text();
};
try {
  const manifest = JSON.parse(await get('manifest.json'));
  const html = await get('index.html');
  const entryFiles = Object.values(manifest).filter(entry => entry.isEntry && /\.m?js$/.test(entry.file || '')).map(entry => entry.file);
  if (!entryFiles.length || !entryFiles.some(file => html.includes(`/${file}`))) throw new Error('index.html does not reference a current manifest entry. Check deployment consistency.');
  const roots = Object.keys(manifest).filter(key => manifest[key].isEntry && entryFiles.includes(manifest[key].file) && html.includes(`/${manifest[key].file}`));
  const visited = new Set(), js = new Set(), css = new Set();
  const walk = key => {
    if (visited.has(key)) return;
    visited.add(key);
    const entry = manifest[key];
    if (!entry) return;
    if (/\.m?js$/.test(entry.file || '')) js.add(entry.file);
    for (const file of entry.css || []) css.add(file);
    for (const dep of [...(entry.imports || []), ...(entry.dynamicImports || [])]) walk(dep);
  };
  for (const root of roots) walk(root);
  // CSS can also be attached to the Vite main entry, so include its static imports.

  let found = null, styleFound = false;
  for (const file of js) {
    const source = await get(file);
    if (source.includes(marker) && source.includes('mss-music-nav-button') && source.includes('mss-music-dock-controls') && source.includes('mss-top-track') && !source.includes('mss-music-dock-heading')) { found = file; break; }
  }
  for (const file of css) {
    const source = await get(file);
    if (source.includes('.mss-music-nav-button') && source.includes('.mss-control-center') && source.includes('.mss-topnav-row')) { styleFound = true; break; }
  }
  if (!found || !styleFound) throw new Error(`TOPNAV P4.1 not found in reachable application build (JS=${!!found}, CSS=${styleFound}). Check the deployed commit and output directory.`);
  console.log(`OK ${marker}: ${found} — global control center CSS verified (${remote ? base.origin : resolve(arg)}).`);
} catch (error) {
  console.error(`MSS music build check: ${error.message}`);
  process.exitCode = 1;
}
