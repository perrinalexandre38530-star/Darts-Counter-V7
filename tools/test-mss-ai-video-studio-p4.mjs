import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtempSync,rmSync,readFileSync,copyFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {videoHandler,campaignCatalog,validateProject} from './mss-ai-video-studio/control.mjs';
import {awenaCatalog,narrationPlan} from './mss-ai-video-studio/awena.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),outputRoot=mkdtempSync(join(tmpdir(),'mss-video-p4-'));
const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port,base=`http://127.0.0.1:${port}`;server.on('request',videoHandler({root,port,outputRoot}));
try{
 const page=await (await fetch(base+'/video/')).text();assert.match(page,/AWENA VIDEO STUDIO/);const token=page.match(/const token="([a-f0-9]{64})"/)[1];new Function(page.match(/<script nonce="[^"]+">([\s\S]*)<\/script>/)[1]);
 const headers={'X-MSS-Token':token,Origin:base,'Content-Type':'application/json'};const get=async p=>{const r=await fetch(base+p,{headers});assert.equal(r.status,200);return r.json()};const post=body=>fetch(base+'/video/render',{method:'POST',headers,body:JSON.stringify(body)});
 assert.equal((await fetch(base+'/video/awena')).status,403);const a=await get('/video/awena');assert.deepEqual(a,awenaCatalog(root));assert.equal(a.valid,true);const portrait=await fetch(base+'/video/awena/portrait');assert.equal(portrait.headers.get('content-type'),'image/webp');assert.deepEqual(Buffer.from(await portrait.arrayBuffer()),readFileSync(join(root,'public/awena/awena-voice-face.webp')));
 const aw={id:a.id,sha:a.sha,seconds:2,motion:'zoom_in',title:'Bienvenue sur MSS',caption:'Découvre le plaisir de jouer et de progresser.',script:'Bienvenue sur Multisports Scoring !'};
 const poster=campaignCatalog().find(x=>x.locale==='fr'&&x.valid);const p={id:poster.id,sha:poster.sha,seconds:1,motion:'static'};const project={format:'9:16',scenes:[aw],confirm:true};
 for(const invalid of [{sha:'bad'},{title:''},{title:'x'.repeat(33)},{caption:'x'.repeat(101)},{script:'x'.repeat(361)},{script:'a\nb'},{id:'awena/../../x'}]){assert.throws(()=>validateProject({...project,scenes:[{...aw,...invalid}]}));assert.equal((await post({...project,scenes:[{...aw,...invalid}]})).status,400)}
 const plan=narrationPlan([{seconds:2},{...aw,kind:'awena'},{seconds:1}],'dissolve');assert.deepEqual([plan.cues[0].startFrame,plan.cues[0].endFrame],[60,96]);
 for(const [format,w,h,transition,scenes,duration,intro] of [['9:16',1080,1920,'dissolve',[aw,p],4.2,true],['16:9',1920,1080,'cut',[{...aw,motion:'static'}],2,false],['1:1',1080,1080,'fade_gold',[{...aw,motion:'zoom_out'},p],3,false]]){
  const r=await post({format,scenes,transition,intro,confirm:true});assert.equal(r.status,202);const j=await r.json();let record;for(let i=0;i<240;i++){record=(await get('/video/jobs')).find(x=>x.id===j.id);if(record.status!=='RUNNING')break;await new Promise(r=>setTimeout(r,500))}assert.equal(record.status,'READY',record.message);assert.equal(record.duration,duration);assert.equal(record.publication,'NOT_PUBLISHED');assert.equal(record.narration.status,'SCRIPT_ONLY_NOT_SYNTHESIZED');const dir=join(outputRoot,j.id),path=join(dir,'video.mp4');assert.deepEqual(JSON.parse(readFileSync(join(dir,'narration.json'))),record.narration);const probe=spawnSync('ffprobe',['-v','error','-show_entries','stream=codec_name,width,height,nb_frames,r_frame_rate:format=duration','-of','json',path],{encoding:'utf8'});assert.equal(probe.status,0,probe.stderr);const meta=JSON.parse(probe.stdout);assert.equal(meta.streams.length,1);const v=meta.streams[0];assert.deepEqual([v.codec_name,v.width,v.height,v.r_frame_rate],['h264',w,h,'30/1']);assert.equal(Number(v.nb_frames),Math.round(duration*30));assert.ok(Math.abs(Number(meta.format.duration)-duration)<.04);if(format==='9:16'&&process.env.MSS_P4_DEMO)copyFileSync(path,process.env.MSS_P4_DEMO);console.log('PASS',format,transition,v.nb_frames,'frames',duration,'s');
 }
}finally{await new Promise(r=>server.close(r));rmSync(outputRoot,{recursive:true,force:true})}
