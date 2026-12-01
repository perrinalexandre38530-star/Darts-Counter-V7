import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createServer} from 'node:http';
import {directorPlan} from './mss-ai-video-studio/director.mjs';
import {videoHandler,validateProject,timelineDuration} from './mss-ai-video-studio/control.mjs';
import {studioPage} from './mss-ai-video-studio/page.mjs';
import {command} from './mss-ai-video-studio/manager.mjs';
const root=resolve('.');
for(const mode of ['neural','official','graphic'])for(const duration of [8,30,60]){
 const p=directorPlan({brief:'Présente le mode Killer',mode,duration},root),v=validateProject(p.project,root);
 assert.equal(p.topic,'killer');assert.equal(timelineDuration(v.scenes,v.transition),duration);assert.ok(v.scenes.length<=12);
 if(mode==='neural')assert.ok(v.scenes.some(s=>s.engine==='wan')&&!v.scenes.some(s=>s.engine==='2d'));
}
const p=directorPlan({brief:'Présenter le centre d’entraînement avec Awena',duration:30,voice:'piper',lipSync:true},root);
assert.equal(p.topic,'training');assert.ok(p.project.scenes.some(s=>s.engine==='wan'&&s.lipSync));assert.ok(p.project.scenes.some(s=>s.engine==='ltx'));validateProject(p.project,root);
for(const opts of [{mode:'bad'},{duration:61},{mode:'official'},{lipSync:true},{theme:'bad'}])assert.throws(()=>directorPlan({brief:'Présentation du centre training',...opts},root));
assert.throws(()=>directorPlan({brief:'X01 tutoriel complet',duration:60,mode:'official'},root));
new Function(studioPage('test','nonce').match(/<script nonce="[^"]+">([\s\S]*)<\/script>/)[1]);
const dir=mkdtempSync(join(tmpdir(),'mss-p8-'));let server;
try{
 server=createServer();await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const port=server.address().port,base='http://127.0.0.1:'+port;server.on('request',videoHandler({root,port,outputRoot:dir}));
 const html=await (await fetch(base+'/video/')).text(),token=JSON.parse(html.match(/const token=("[^"]+")/)[1]);assert.ok(html.includes('MSS AI DIRECTOR'));
 const api=(path,p,origin=base,t=token)=>fetch(base+'/video/'+path,{method:p?'POST':'GET',headers:{'X-MSS-Token':t,Origin:origin,...(p?{'Content-Type':'application/json'}:{})},...(p?{body:JSON.stringify(p)}:{})});
 const req={confirm:true,brief:'Présente le mode Killer',duration:8,mode:'official',format:'9:16'};
 assert.equal((await api('director-plan',req,'http://evil.example')).status,403);assert.equal((await api('director-plan',req,base,'bad')).status,403);assert.equal((await api('director-plan',{...req,confirm:false})).status,400);
 const res=await api('director-plan',req);assert.equal(res.status,200);const plan=await res.json();assert.equal((await (await api('jobs')).json()).length,0);
 const render=await api('render',{...plan.project,confirm:true});assert.equal(render.status,202,await render.clone().text());const j=await render.json();let state=j;
 for(let i=0;i<240&&state.status==='RUNNING';i++){await new Promise(r=>setTimeout(r,500));state=await (await api('job/'+j.id)).json();}
 assert.equal(state.status,'READY',state.message);assert.equal(state.publication,'NOT_PUBLISHED');assert.equal(state.duration,8);
 const probe=await command('ffprobe',['-v','error','-show_entries','stream=codec_name,codec_type,width,height,nb_frames','-of','json',join(dir,j.id,'video.mp4')]);assert.ok(probe.ok);const streams=JSON.parse(probe.stdout).streams;assert.ok(streams.some(s=>s.codec_name==='h264'&&s.width===1080&&s.height===1920&&Number(s.nb_frames)===240));assert.ok(streams.some(s=>s.codec_name==='aac'));
 console.log('PASS storyboard 8/30/60 s, limites, sécurité HTTP, export réel KILLER 240 images + AAC, aucune publication');
}finally{server?.closeAllConnections();server?.close();rmSync(dir,{recursive:true,force:true});}
