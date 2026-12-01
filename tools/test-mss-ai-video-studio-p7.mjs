import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createServer} from 'node:http';
import {locales,campaignProjects} from './mss-ai-video-studio/multilingual.mjs';
import {videoHandler,validateProject} from './mss-ai-video-studio/control.mjs';
import {command} from './mss-ai-video-studio/manager.mjs';
import {studioPage} from './mss-ai-video-studio/page.mjs';
const root=resolve('.');
const all=campaignProjects({locales});assert.equal(all.length,22);assert.equal(all.flatMap(p=>p.scenes).length,66);
for(const p of all){const v=validateProject(p,root);assert.equal(v.locale,p.locale);assert.ok(v.scenes.every(s=>s.id.startsWith(p.locale+'/')&&s.script));}
assert.throws(()=>campaignProjects({locales:['fr','fr']}));assert.throws(()=>campaignProjects({locales:['xx']}));assert.throws(()=>campaignProjects({locales:['fr'],voice:'piper'}));
assert.throws(()=>validateProject({...all[0],locale:'fr'},root));
new Function(studioPage('test','nonce').match(/<script nonce="[^"]+">([\s\S]*)<\/script>/)[1]);
const dir=mkdtempSync(join(tmpdir(),'mss-p7-'));let server;
try{
 server=createServer();await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const port=server.address().port,base='http://127.0.0.1:'+port;server.on('request',videoHandler({root,port,outputRoot:dir}));
 const html=await (await fetch(base+'/video/')).text(),token=JSON.parse(html.match(/const token=("[^"]+")/)[1]);assert.ok(html.includes('STUDIO MULTILINGUE'));
 const api=(path,p,origin=base,t=token)=>fetch(base+'/video/'+path,{method:p?'POST':'GET',headers:{'X-MSS-Token':t,Origin:origin,...(p?{'Content-Type':'application/json'}:{})},...(p?{body:JSON.stringify(p)}:{})});
 const options={confirm:true,locales:['fr','ja'],campaign:'campaign_01',seconds:1,preset:'simple',format:'9:16'};
 assert.equal((await api('campaign-plan',options,'http://evil.example')).status,403);assert.equal((await api('campaign-plan',options,base,'bad')).status,403);
 const res=await api('campaign-plan',options);assert.equal(res.status,200);const plan=await res.json();assert.equal(plan.length,2);assert.notEqual(plan[0].scenes[0].script,plan[1].scenes[0].script);
 const expected=p=>p.scenes.map(({id,sha,script})=>({id,sha,script}));
 assert.equal((await api('campaign',{...options,locales:['fr'],expected:expected(plan[1])})).status,400);
 async function render(opt,p){const res=await api('campaign',{...opt,locales:[p.locale],expected:expected(p)});assert.equal(res.status,202,await res.clone().text());const j=await res.json();let state=j;for(let i=0;i<240&&state.status==='RUNNING';i++){await new Promise(r=>setTimeout(r,500));state=await (await api('job/'+j.id)).json();}assert.equal(state.status,'READY',state.message);assert.equal(state.locale,p.locale);assert.equal(state.publication,'NOT_PUBLISHED');const probe=await command('ffprobe',['-v','error','-show_entries','stream=codec_name,codec_type,width,height,nb_frames','-of','json',join(dir,j.id,'video.mp4')]);assert.ok(probe.ok);return {state,streams:JSON.parse(probe.stdout).streams};}
 for(const p of plan){const {state,streams}=await render(options,p);assert.equal(state.narration.locale,p.locale);assert.ok(streams.some(s=>s.codec_name==='h264'&&s.width===1080&&s.height===1920&&Number(s.nb_frames)===30));assert.ok(!streams.some(s=>s.codec_type==='audio'));console.log('PASS export réel '+p.locale+' H.264 30 images');}
 if((await command('espeak',['--version'])).ok){const opt={...options,locales:['en'],seconds:10,voice:'espeak',format:'1:1'};const p=(await (await api('campaign-plan',opt)).json())[0];const {state,streams}=await render(opt,p);assert.equal(state.narration.status,'SYNTHESIZED_ESPEAK');assert.ok(streams.some(s=>s.codec_name==='aac'));assert.ok(streams.some(s=>s.codec_name==='h264'&&Number(s.nb_frames)===300));console.log('PASS narration EN + AAC réelle, 300 images');}
 console.log('PASS 22 langues, 66 sources, validation des empreintes et contrôles HTTP');
}finally{server?.closeAllConnections();server?.close();rmSync(dir,{recursive:true,force:true});}
