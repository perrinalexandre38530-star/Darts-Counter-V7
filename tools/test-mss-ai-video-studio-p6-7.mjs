import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createServer} from 'node:http';
import {configurationStore,validateConfig,smokeTest} from './mss-ai-video-studio/manager.mjs';
import {videoHandler,validateProject} from './mss-ai-video-studio/control.mjs';
import {studioPage} from './mss-ai-video-studio/page.mjs';
import {VIDEO_STUDIO_VERSION} from './mss-ai-video-studio/version.mjs';
const dir=mkdtempSync(join(tmpdir(),'mss-p67-'));const env=process.env.MSS_VIDEO_CLIPS;
let server,blocker;
try{
 const clips=join(dir,'clips');mkdirSync(clips);const configPath=join(dir,'config.json');
 assert.throws(()=>validateConfig({PATH:'bad'}));assert.throws(()=>validateConfig({MSS_VIDEO_CLIPS:'relative'}));assert.throws(()=>validateConfig({MSS_VIDEO_CLIPS:join(dir,'missing')}));
 assert.throws(()=>validateConfig({MSS_VIDEO_BLENDER:clips}));
 const config=configurationStore(configPath);config.save({MSS_VIDEO_CLIPS:clips});assert.equal(process.env.MSS_VIDEO_CLIPS,clips);assert.equal(JSON.parse(readFileSync(configPath)).values.MSS_VIDEO_CLIPS,clips);assert.equal(configurationStore(configPath).get().values.MSS_VIDEO_CLIPS,clips);config.save({});assert.equal(process.env.MSS_VIDEO_CLIPS,env);
 assert.match(VIDEO_STUDIO_VERSION,/^(?:P6\.(?:[7-9]|[1-9]\d+)|P(?:[7-9]|[1-9]\d+)(?:\.\d+)?)$/);const page=studioPage('test','nonce');assert.match(page,/MSS AI ENGINE MANAGER/);new Function(page.match(/<script nonce="[^"]+">([\s\S]*)<\/script>/)[1]);
 assert.deepEqual(validateProject({format:'9:16',scenes:[{id:'cinema/blender',preset:'logo',seconds:1}]},process.cwd()).post,{rife:false,upscale:false,grade:'none'});
 const real=await smokeTest();assert.equal(real.ok,true,real.message);console.log('PASS configuration, syntaxe navigateur, H.264 réel : '+real.message);
 // HTTP boundary and concurrency. The local ComfyUI stub intentionally waits.
 blocker=createServer((req,res)=>setTimeout(()=>{if(!res.destroyed){res.writeHead(503);res.end('{}');}},2500));
 try{await new Promise((ok,no)=>{blocker.once('error',no);blocker.listen(8188,'127.0.0.1',ok);});}catch{blocker=null;}
 server=createServer();await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const port=server.address().port,base='http://127.0.0.1:'+port,handler=videoHandler({root:resolve('.'),port,outputRoot:join(dir,'jobs')});server.on('request',handler);
 const html=await (await fetch(base+'/video/')).text(),token=JSON.parse(html.match(/const token=("[^"]+")/)[1]);
 const get=path=>fetch(base+'/video/'+path,{headers:{'X-MSS-Token':token}});const post=(path,data,origin=base)=>fetch(base+'/video/'+path,{method:'POST',headers:{'X-MSS-Token':token,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)});
 assert.equal((await fetch(base+'/video/manager')).status,403);assert.equal((await post('manager',{confirm:true,values:{}},'http://evil.example')).status,403);assert.equal((await post('manager',{values:{}})).status,400);assert.equal((await post('manager',{confirm:true,values:{PATH:'x'}})).status,400);
 assert.equal((await post('manager',{confirm:true,values:{MSS_VIDEO_CLIPS:clips}})).status,200);assert.equal((await (await get('manager')).json()).values.MSS_VIDEO_CLIPS,clips);
 const basic=await (await get('base')).json();assert.equal(basic.ready,true);assert.equal(basic.ffprobe,true);
 const pending=get('readiness');await new Promise(r=>setTimeout(r,200));const t=Date.now();assert.equal((await get('manager')).status,200);assert.ok(Date.now()-t<1500,'diagnostic bloquant');assert.equal((await post('manager',{confirm:true,values:{}})).status,400);const full=await (await pending).json();assert.ok(full.hardware.ram>0);assert.equal(full.ready,true);assert.equal((await post('smoke',{confirm:true})).status,200);
 console.log('PASS HTTP : session, origine, sauvegarde, diagnostic parallèle, MP4 réel');
}finally{server?.closeAllConnections();server?.close();blocker?.closeAllConnections();blocker?.close();if(env===undefined)delete process.env.MSS_VIDEO_CLIPS;else process.env.MSS_VIDEO_CLIPS=env;rmSync(dir,{recursive:true,force:true});}
