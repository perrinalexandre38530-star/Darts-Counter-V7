import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const config = JSON.parse(fs.readFileSync(new URL('./b15c8-media-manifests.json', import.meta.url), 'utf8'));
const root = process.cwd();
const out = path.join(root,'.mss-content-packs-build','b15c8');
const base = String(process.env.MSS_CONTENT_PACK_PUBLIC_URL || process.env.VITE_CONTENT_PACK_BASE_URL || 'https://mss-content-packs.perrin-alexandre38530.workers.dev/mss-content-packs/v1').replace(/\/+$/,'');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const url = (m,p) => `${base}/${m.id}/${m.version}/${p.split('/').map(encodeURIComponent).join('/')}`;
function check(b,f) { if(b.length!==f.bytes || hash(b)!==f.sha256) throw Error(`Media differs: ${f.path}`); }
function source(m,f) { return path.join(root,config.roots[m.id],f.path); }
async function verify() {
 for(const m of Object.values(config.packs)) {
  const response=await fetch(url(m,'manifest.json'),{cache:'no-store',signal:AbortSignal.timeout(30000)});
  if(!response.ok) throw Error(`${m.id}: manifest HTTP ${response.status}; publish B15C8 first`);
  const remote=await response.json();
  if(remote.version!==m.version || remote.files?.length!==m.files.length) throw Error(`Invalid manifest: ${m.id}`);
  const byPath=new Map(remote.files.map(f=>[f.path,f]));
  for(const f of m.files) if(byPath.get(f.path)?.sha256!==f.sha256 || byPath.get(f.path)?.bytes!==f.bytes) throw Error(`Manifest mismatch: ${m.id}/${f.path}`);
  for(let i=0;i<m.files.length;i+=6) await Promise.all(m.files.slice(i,i+6).map(async f=>{
   const res=await fetch(url(m,f.path),{cache:'no-store',signal:AbortSignal.timeout(60000)});
   if(!res.ok) throw Error(`${m.id}/${f.path}: HTTP ${res.status}`);
   check(Buffer.from(await res.arrayBuffer()),f);
  }));
  console.log(`OK ${m.id}: ${m.files.length} files verified SHA-256`);
 }
}
const mode=process.argv[2];
if(mode==='prepare') {
 for(const m of Object.values(config.packs)) for(const f of m.files) check(fs.readFileSync(source(m,f)),f);
 fs.rmSync(out,{recursive:true,force:true});
 for(const m of Object.values(config.packs)) {
  for(const f of m.files) { const dest=path.join(out,m.id,f.path); fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(source(m,f),dest); }
  fs.writeFileSync(path.join(out,m.id,'manifest.json'),JSON.stringify(m,null,2));
  console.log(`${m.id}: ${m.files.length} files, ${(m.totalBytes/1048576).toFixed(2)} MiB`);
 }
} else if(mode==='verify') await verify();
else if(mode==='strip') {
 if(!fs.existsSync(path.join(root,'dist','index.html'))) throw Error('Build dist missing');
 for(const m of Object.values(config.packs)) for(const f of m.files) check(fs.readFileSync(source(m,f)),f);
 await verify(); // all remote bytes checked BEFORE any new deletion
 let saved=0;
 for(const m of Object.values(config.packs)) {
  const dir=config.roots[m.id]; if(!dir.startsWith('public/')) continue;
  for(const f of m.files) {
   const dest=path.join(root,'dist',dir.slice(7),f.path);
   if(!fs.existsSync(dest)) continue;
   saved+=fs.statSync(dest).size; fs.rmSync(dest);
  }
 }
 console.log(`B15C8 public media removed: ${(saved/1048576).toFixed(2)} MiB; navigation imports already remote`);
} else throw Error('Use prepare, verify or strip');
