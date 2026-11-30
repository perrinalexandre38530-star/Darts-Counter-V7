import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {videoHandler,validateProject} from './mss-ai-video-studio/control.mjs';
import {awenaCatalog} from './mss-ai-video-studio/awena.mjs';
import {clipCatalog} from './mss-ai-video-studio/clips.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'), outputRoot=mkdtempSync(join(tmpdir(),'mss-p5-'));
const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port,base=`http://127.0.0.1:${port}`;server.on('request',videoHandler({root,port,outputRoot}));
try{
 const page=await (await fetch(base+'/video/')).text();new Function(page.match(/<script nonce="[^"]+">([\s\S]*)<\/script>/)[1]);const token=page.match(/const token="([a-f0-9]{64})"/)[1];const headers={'X-MSS-Token':token,Origin:base,'Content-Type':'application/json'};
 const get=async p=>{const r=await fetch(base+p,{headers});assert.equal(r.status,200);return r.json()};const post=body=>fetch(base+'/video/render',{method:'POST',headers,body:JSON.stringify(body)});
 const a=awenaCatalog(root),aw={id:a.id,sha:a.sha,seconds:4,motion:'static',title:'AWENA',caption:'Bienvenue',script:'Bienvenue sur MSS !'};
 const clips=await get('/video/clips');assert.ok(clips.some(x=>x.id==='clip/killer'));assert.ok(clips.every(x=>!('path' in x)));assert.equal((await fetch(base+'/video/clips')).status,403);
 const c=clips.find(x=>x.id==='clip/killer'),clip={id:c.id,sha:c.sha,start:5,seconds:2,keepAudio:true};const p={format:'9:16',scenes:[aw,clip],transition:'dissolve',confirm:true};
 for(const body of [{...p,voice:'cloud'},{...p,scenes:[{...aw,engine:'wan',seconds:6}]},{...p,scenes:[{...clip,start:999}]},{...p,scenes:[{...clip,sha:'bad'}]}]) assert.throws(()=>validateProject(body,root));
 const ready=await get('/video/readiness');assert.equal(typeof ready.wan.ready,'boolean');assert.equal(typeof ready.audio.espeak,'boolean');if(!ready.audio.espeak)console.log('SKIP eSpeak absent');
 const r=await post({...p,voice:ready.audio.espeak?'espeak':'none'});assert.equal(r.status,202,await r.clone().text());const j=await r.json();let record;for(let i=0;i<240;i++){record=(await get('/video/jobs')).find(x=>x.id===j.id);if(record.status!=='RUNNING')break;await new Promise(r=>setTimeout(r,500))}assert.equal(record.status,'READY',record.message);assert.equal(record.duration,5.6);if(ready.audio.espeak)assert.equal(record.narration.status,'SYNTHESIZED_ESPEAK');const file=join(outputRoot,j.id,'video.mp4');const probe=spawnSync('ffprobe',['-v','error','-show_entries','stream=codec_name,codec_type,width,height,nb_frames:format=duration','-of','json',file],{encoding:'utf8'});assert.equal(probe.status,0);const m=JSON.parse(probe.stdout);assert.equal(m.streams.find(x=>x.codec_type==='video').nb_frames,'168');assert.equal(m.streams.find(x=>x.codec_type==='audio').codec_name,'aac');assert.ok(Math.abs(Number(m.format.duration)-5.6)<.06);console.log('PASS audio + extrait réel + fondu',m.format.duration);
}finally{await new Promise(r=>server.close(r));rmSync(outputRoot,{recursive:true,force:true})}
