// Run from the repository after installing Playwright + Chromium.
// Optional MSS_CHROMIUM_PATH selects an installed Chromium executable.
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../public');
const {chromium}=await import('playwright');
const server=http.createServer(async(req,res)=>{
 try{
  const pathname=new URL(req.url,'http://localhost').pathname;
  const file=path.resolve(root,'.'+pathname+(pathname.endsWith('/')?'index.html':''));
  if(!file.startsWith(root+path.sep))throw Error('outside public');
  const bytes=await fs.readFile(file);
  const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.webp':'image/webp'}[path.extname(file)]||'application/octet-stream';
  res.writeHead(200,{'Content-Type':mime});res.end(bytes);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.MSS_CHROMIUM_PATH?{executablePath:process.env.MSS_CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 const xml=await fs.readFile(path.join(root,'sitemap.xml'),'utf8');
 const routes=[];
 for(const m of xml.matchAll(/<loc>https:\/\/multisports-scoring\.pages\.dev(\/(?:fr|en)\/.*?)<\/loc>/g)){
  if((await fs.readFile(path.join(root,m[1],'index.html'),'utf8')).includes('class="mss-p9'))routes.push(m[1]);
 }
 routes.push('/landing/');
 let checks=0;
 for(const [width,height] of [[360,800],[390,844],[844,390],[768,1024],[1366,768],[1920,1080]]){
  const page=await browser.newPage({viewport:{width,height}});
  for(const route of routes){
   await page.goto(base+route);
   const report=await page.evaluate(async()=>{
    for(const i of document.images)i.loading='eager';
    await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})));
    return {overflow:document.documentElement.scrollWidth>innerWidth+1,missing:[...document.images].filter(i=>!i.naturalWidth).map(i=>i.src),h1:document.querySelectorAll('h1').length};
   });
   assert.deepEqual(report,{overflow:false,missing:[],h1:1},width+'×'+height+' '+route);
   checks++;
  }
  await page.goto(base+'/fr/');
  await page.locator('.p9-nav nav details').nth(1).locator('summary').click();
  await page.locator('.p9-nav nav details').nth(1).locator('a').first().click();
  assert.ok(page.url().endsWith('/fr/univers/academy/'));
  await page.locator('.p9-lang').click();
  assert.ok(page.url().endsWith('/en/univers/academy/'));
  await page.close();
 }
 console.log('P9 responsive PASS: '+checks+' browser page checks + menu/language interactions.');
}finally{await browser?.close();server.close();}
