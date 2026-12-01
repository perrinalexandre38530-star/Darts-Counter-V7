import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createServer} from 'node:http';
import {trialProject,trials} from './mss-ai-video-studio/trials.mjs';
import {videoHandler,validateProject} from './mss-ai-video-studio/control.mjs';
import {studioPage} from './mss-ai-video-studio/page.mjs';
import {command} from './mss-ai-video-studio/manager.mjs';
const root=resolve('.');
for(const engine of trials){const p=validateProject(trialProject(engine,root),root);assert.ok(p.scenes.length===1);assert.ok(p.scenes[0].seconds<=3);}
assert.throws(()=>trialProject('other',root));
assert.equal(trialProject('rife',root).scenes[0].engine,'wan');
assert.equal(trialProject('musetalk',root).voice,'piper');
new Function(studioPage('test','nonce').match(/<script nonce="[^"]+">([\s\S]*)<\/script>/)[1]);
const dir=mkdtempSync(join(tmpdir(),'mss-p68-'));let server;
try{
 server=createServer();await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const port=server.address().port,base='http://127.0.0.1:'+port;server.on('request',videoHandler({root,port,outputRoot:dir}));
 const html=await (await fetch(base+'/video/')).text(),token=JSON.parse(html.match(/const token=("[^"]+")/)[1]);
 const post=(p,origin=base,t=token)=>fetch(base+'/video/trial',{method:'POST',headers:{'X-MSS-Token':t,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(p)});
 assert.equal((await post({confirm:true,engine:'espeak'},'http://evil.example')).status,403);
 assert.equal((await post({confirm:true,engine:'espeak'},base,'wrong')).status,403);
 assert.equal((await post({engine:'espeak'})).status,400);
 assert.equal((await post({confirm:true,engine:'bad'})).status,400);
 if((await command('espeak',['--version'])).ok){
  const r=await post({confirm:true,engine:'espeak'});assert.equal(r.status,202,await r.clone().text());const j=await r.json();assert.equal(j.trial,'espeak');
  assert.equal((await post({confirm:true,engine:'espeak'})).status,400);
  let status;for(let i=0;i<120;i++){await new Promise(r=>setTimeout(r,500));status=JSON.parse(readFileSync(join(dir,j.id,'job.json')));if(status.status!=='RUNNING')break;}
  assert.equal(status.status,'READY',status.message);const check=await command('ffprobe',['-v','error','-show_entries','stream=codec_name,codec_type,width,height,nb_frames','-of','json',join(dir,j.id,'video.mp4')]);const streams=JSON.parse(check.stdout).streams;assert.ok(streams.some(s=>s.codec_name==='aac'));assert.ok(streams.some(s=>s.codec_name==='h264'&&s.width===1080&&s.height===1920&&Number(s.nb_frames)===90));console.log('PASS essai eSpeak réel : H.264 + AAC, 90 images, 3 s');
 }else console.log('SKIP eSpeak absent');
 console.log('PASS 10 presets, validation, sécurité HTTP, syntaxe navigateur');
}finally{server?.closeAllConnections();server?.close();rmSync(dir,{recursive:true,force:true});}
