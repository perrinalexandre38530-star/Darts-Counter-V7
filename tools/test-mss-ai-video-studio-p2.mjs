import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtempSync,rmSync,existsSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {videoHandler,campaignCatalog,validateProject} from './mss-ai-video-studio/control.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),outputRoot=mkdtempSync(join(tmpdir(),'mss-video-test-'));
const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port,base=`http://127.0.0.1:${port}`;server.on('request',videoHandler({root,port,outputRoot}));
try{
 const page=await (await fetch(base+'/video/')).text();assert.match(page,/MSS AI VIDEO STUDIO/);const token=page.match(/const token="([a-f0-9]{64})"/)[1];new Function(page.match(/<script nonce="[^"]+">([\s\S]*)<\/script>/)[1]);
 const headers={'X-MSS-Token':token,Origin:base,'Content-Type':'application/json'};const get=async p=>{const r=await fetch(base+p,{headers});assert.equal(r.status,200);return r.json()};const post=body=>fetch(base+'/video/render',{method:'POST',headers,body:JSON.stringify(body)});
 assert.equal((await fetch(base+'/video/catalog')).status,403);const cat=await get('/video/catalog');assert.equal(cat.length,66);assert.equal(new Set(cat.map(x=>x.locale)).size,22);const a=cat.find(x=>x.locale==='fr'&&x.valid);assert.ok(a);assert.deepEqual(cat,campaignCatalog());
 const scene={id:a.id,sha:a.sha,seconds:1};const project={format:'9:16',scenes:[scene],confirm:true};assert.throws(()=>validateProject({...project,scenes:[{...scene,id:'../foo'}]}));assert.throws(()=>validateProject({...project,scenes:[{...scene,sha:'bad'}]}));assert.throws(()=>validateProject({...project,scenes:[{...scene,seconds:31}]}));assert.equal((await post({...project,confirm:false})).status,400);assert.equal((await fetch(base+'/video/render',{method:'POST',headers:{...headers,Origin:'https://example.org'},body:JSON.stringify(project)})).status,403);
 const ready=await get('/video/readiness');assert.ok(ready.ready,'Python and FFmpeg required for end-to-end test');const r=await post(project);assert.equal(r.status,202);const j=await r.json();assert.equal((await post(project)).status,400);let done;
 for(let i=0;i<120;i++){done=(await get('/video/jobs')).find(x=>x.id===j.id);if(done.status!=='RUNNING')break;await new Promise(r=>setTimeout(r,500));}assert.equal(done.status,'READY',done.message);assert.equal(done.publication,'NOT_PUBLISHED');const path=join(outputRoot,j.id,'video.mp4');assert.ok(existsSync(path));assert.equal(readFileSync(join(outputRoot,j.id,'scene-1.png')).length>0,true);
 const probe=spawnSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=codec_name,width,height','-show_entries','format=duration','-of','json',path],{encoding:'utf8'});assert.equal(probe.status,0,probe.stderr);const p=JSON.parse(probe.stdout);assert.equal(p.streams[0].codec_name,'h264');assert.equal(p.streams[0].width,1080);assert.equal(p.streams[0].height,1920);assert.ok(Math.abs(Number(p.format.duration)-1)<0.1);
 const media=await fetch(base+'/video/play/'+j.id,{headers:{Range:'bytes=0-63'}});assert.equal(media.status,206);assert.equal((await media.arrayBuffer()).byteLength,64);const download=await fetch(base+'/video/download/'+j.id);assert.equal(download.status,200);assert.equal(Buffer.from(await download.arrayBuffer()).length,readFileSync(path).length);
 for(const [format,width,height] of [['16:9',1920,1080],['1:1',1080,1080]]){
  const second=cat.find(x=>x.locale==='fr'&&x.valid&&x.id!==a.id);assert.ok(second);const resp=await post({format,scenes:[scene,{id:second.id,sha:second.sha,seconds:1}],confirm:true});assert.equal(resp.status,202);const next=await resp.json();let record;
  for(let i=0;i<120;i++){record=(await get('/video/jobs')).find(x=>x.id===next.id);if(record.status!=='RUNNING')break;await new Promise(r=>setTimeout(r,500));}assert.equal(record.status,'READY',record.message);
  const inspect=spawnSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=codec_name,width,height','-show_entries','format=duration','-of','json',join(outputRoot,next.id,'video.mp4')],{encoding:'utf8'});assert.equal(inspect.status,0,inspect.stderr);const meta=JSON.parse(inspect.stdout);assert.deepEqual([meta.streams[0].codec_name,meta.streams[0].width,meta.streams[0].height],['h264',width,height]);assert.ok(Math.abs(Number(meta.format.duration)-2)<0.1);
 }
 assert.equal((await get('/video/jobs')).filter(x=>x.status==='READY').length,3);
 console.log('PASS : 66 affiches / 22 langues, jeton et origine, validation, trois rendus H264 (9:16, 16:9, 1:1), montage multi-scènes, lecture partielle et téléchargement.');
}finally{await new Promise(r=>server.close(r));rmSync(outputRoot,{recursive:true,force:true});}
