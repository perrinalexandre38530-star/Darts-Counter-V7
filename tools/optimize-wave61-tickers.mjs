import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { wave61TickerFiles } from './wave61-ticker-files.mjs';
const sharp = createRequire(import.meta.url)('sharp');
sharp.cache(false);
const root = process.cwd();
const dir = path.join(root, 'src/assets/tickers');
const ids = [...fs.readFileSync(path.join(root,'src/games/dartsWave61.ts'),'utf8').matchAll(/\{ id: "([a-z0-9_]+)", label:/g)].map(m=>m[1]);
if (!ids.length) throw new Error('Catalogue vide');
const resolved = ids.map(id=>({id,...wave61TickerFiles(id,dir)}));
const missing = resolved.filter(x=>!x.complete);
if (missing.length) throw new Error('Tickers manquants: '+missing.map(x=>x.id).join(', '));
const files = [...new Set(resolved.flatMap(x=>x.files))];
const rows = await Promise.all(files.map(async file=>{
  const original=fs.readFileSync(file);
  const meta=await sharp(original).metadata();
  if(meta.format!=='webp'||meta.width!==800||meta.height!==230||(meta.pages||1)!==1) throw new Error('Format/dimensions inattendus: '+file);
  return {file,original,output:original};
}));
const total=()=>rows.reduce((s,r)=>s+r.output.length,0);
const before=total();
const limit=6*1024*1024, target= Math.floor(5.85*1024*1024), perFile=160*1024;
const mb=n=>(n/1048576).toFixed(2);
console.log(`${ids.length} modes, ${files.length} images, ${mb(before)} MiB`);
if(before>limit||rows.some(r=>r.output.length>perFile)) {
  for(const quality of [86,82,78,74,70,66,62,58,54,50,45,40]) {
    for(const r of rows) {
      if(r.original.length<=Math.floor(target/files.length)) continue;
      const candidate=await sharp(r.original).webp({quality,effort:5,alphaQuality:100}).toBuffer();
      if(candidate.length<r.output.length) r.output=candidate;
    }
    console.log(`Qualité ${quality}: ${mb(total())} MiB`);
    if(total()<=target&&rows.every(r=>r.output.length<=perFile)) break;
  }
  if(total()>limit||rows.some(r=>r.output.length>perFile)) throw new Error('Budget non atteint; aucun fichier modifié.');
}
const changed=rows.filter(r=>r.output!==r.original);
if(changed.length){
  const backup=fs.mkdtempSync(path.join(os.tmpdir(),'mss-wave61-originals-'));
  for(const r of changed) fs.writeFileSync(path.join(backup,path.basename(r.file)),r.original);
  console.log('Sauvegarde des originaux: '+backup);
  try {
    for(const r of changed) fs.writeFileSync(r.file,r.output);
    const check=spawnSync(process.execPath,['./tools/check-wave61-asset-budget.mjs'],{cwd:root,stdio:'inherit'});
    if(check.status!==0) throw new Error('Contrôle budget échoué');
  } catch(error){
    for(const r of changed) fs.writeFileSync(r.file,r.original);
    throw error;
  }
} else {
  const check=spawnSync(process.execPath,['./tools/check-wave61-asset-budget.mjs'],{cwd:root,stdio:'inherit'});
  if(check.status!==0) throw new Error('Contrôle budget échoué');
}
console.log(`OK: ${changed.length} images optimisées, ${mb(before)} -> ${mb(total())} MiB`);
