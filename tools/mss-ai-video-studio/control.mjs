// MSS AI VIDEO STUDIO P2 — local, no external service or publishing.
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,statSync,createReadStream,renameSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {entries,approvals,locate} from '../mss-social-content/graphic-designer/media-gate.mjs';
import {clipCatalog,clipScene} from './clips.mjs';
import {studioPage} from './page.mjs';
import {AWENA_ID,awenaAsset,awenaCatalog,awenaScene,narrationPlan} from './awena.mjs';
const formats=['9:16','16:9','1:1'];
const motions=['static','zoom_in','zoom_out','pan_left','pan_right','pan_up'];
const transitions=['cut','fade_black','fade_gold','dissolve'];
export const timelineDuration=(scenes,transition)=>Math.round((scenes.reduce((n,s)=>n+Math.round(s.seconds*30),0)-(transition==='dissolve'?12*(scenes.length-1):0))/30*1000)/1000;

const digest=b=>createHash('sha256').update(b).digest('hex');
const idPattern=/^[a-f0-9-]{36}$/;
export function campaignCatalog(){
 const a=approvals();return entries().map(e=>{try{const v=locate(e.id),decision=a[e.id]?.sha256===v.sha256?a[e.id].decision:'pending';return {id:v.id,locale:v.locale,campaign:v.campaign,sha:v.sha256,state:decision,valid:decision!=='rejected'};}catch{return {id:e.id,locale:e.locale,campaign:e.campaign,state:'invalid',valid:false};}});
}
export function validateProject(p,root){
 if(!p||!formats.includes(p.format)||!Array.isArray(p.scenes)||p.scenes.length<1||p.scenes.length>12)throw Error('Choisir un format et 1 à 12 scènes.');
 const transition=p.transition??'cut';if(!transitions.includes(transition))throw Error('Transition inconnue.');
 for(const field of ['intro','outro'])if(p[field]!==undefined&&typeof p[field]!=='boolean')throw Error('Option logo invalide.');
 const voice=p.voice??'none',local_music=p.local_music??false,music_volume=p.music_volume??0.25;if(!['none','piper','espeak'].includes(voice)||typeof local_music!=='boolean'||typeof music_volume!=='number'||!Number.isFinite(music_volume)||music_volume<0||music_volume>1)throw Error('Paramètres audio invalides.');
 const scenes=p.scenes.map(s=>{if(typeof s.seconds!=='number'||!Number.isFinite(s.seconds)||s.seconds<1||s.seconds>30)throw Error('Durée de 1 à 30 s par scène.');const motion=s.motion??'static';if(!motions.includes(motion))throw Error('Animation inconnue.');if(typeof s.id==='string'&&s.id.startsWith('clip/'))return clipScene(s,root);if(s.id===AWENA_ID){const engine=s.engine??'2d',quality=s.quality??'draft',prompt=s.prompt??'';if(!['2d','wan','animate'].includes(engine)||!(engine==='animate'?['draft','quality','studio']:['draft','quality']).includes(quality)||typeof prompt!=='string'||prompt.length>1000||/[\x00-\x1f\x7f]/.test(prompt)||(engine!=='2d'&&s.seconds>5))throw Error('Paramètres Wan invalides (1 à 5 s).');const scene=awenaScene(s,root),reference=s.reference??'portrait';if(!['portrait','stage'].includes(reference)||reference==='stage'&&engine==='2d')throw Error('Référence Awena inconnue.');if(reference==='stage'){const path=join(root,'public','awena','awena-video-stage.webp'),bytes=readFileSync(path),sha=digest(bytes);if(s.referenceSha!==sha)throw Error('Référence plateau modifiée : actualiser.');Object.assign(scene,{path,sha});}const driver=engine==='animate'?clipScene({id:s.driverId,sha:s.driverSha,start:s.driverStart,seconds:s.seconds,keepAudio:false},root):null;if(engine==='animate'&&reference!=='stage')throw Error('Animate nécessite le plateau Awena (buste et mains).');return {...scene,seconds:Math.round(s.seconds*30)/30,motion,engine,quality,prompt,reference,...(driver?{driverPath:driver.path,driverSha:driver.sha,driverId:driver.id,driverStart:driver.start}:{})};}if(s.engine&&s.engine!=='2d')throw Error('Wan réservé à Awena.');const e=locate(s.id);if(s.sha!==e.sha256)throw Error('Affiche modifiée : actualiser la bibliothèque.');const a=approvals()[e.id];if(a?.sha256===e.sha256&&a.decision==='rejected')throw Error('Affiche rejetée : '+e.id);return {id:e.id,sha:e.sha256,seconds:Math.round(s.seconds*30)/30,path:e.absolute_path,motion};});
 if(scenes.reduce((n,s)=>n+Math.round(s.seconds*30),0)+(Number(p.intro===true)+Number(p.outro===true))*60>3600)throw Error('Durée totale maximale : 120 s.');
 return {format:p.format,scenes,transition,voice,local_music,music_volume,intro:p.intro===true,outro:p.outro===true};
}
function pythonCommand(){
 const candidates=process.env.MSS_VIDEO_PYTHON?[[process.env.MSS_VIDEO_PYTHON,[]]]:process.platform==='win32'?[['py',['-3']],['python',[]]]:[['python3',[]],['python',[]]];
 for(const [cmd,args] of candidates){const p=spawnSync(cmd,[...args,'-c','import sys; sys.exit(0 if sys.version_info >= (3,10) else 1)'],{timeout:4000,windowsHide:true});if(p.status===0)return {cmd,args};}return null;
}
function readiness(root,needWan=true,needAnimate=true){
 const py=pythonCommand(),ff=spawnSync('ffmpeg',['-version'],{timeout:4000,windowsHide:true});
 const unavailable={ready:false,message:'Diagnostic indisponible ou délai dépassé'};
 const check=(module,fn,fallback,timeout=6000)=>{if(!py)return fallback;const r=spawnSync(py.cmd,[...py.args,'-c',`import json,${module}; print(json.dumps(${module}.${fn}()))`],{cwd:join(root,'tools','mss-ai-video-studio'),encoding:'utf8',timeout,windowsHide:true});try{return JSON.parse(r.stdout)}catch{return fallback;}};
 return {python:!!py,ffmpeg:ff.status===0,ready:!!py&&ff.status===0,audio:check('audio','readiness',{}),wan:needWan?check('wan','diagnose',unavailable):unavailable,animate:needAnimate?check('animate','diagnose',unavailable,12000):unavailable};
}
export function videoHandler({root,host='127.0.0.1',port=4184,outputRoot=resolve(root,'..','MSS_AI_CONTROL_REPORTS','VIDEO_STUDIO')}={}){
 const token=randomBytes(32).toString('hex'),origin=`http://${host}:${port}`;let active=null;
 const jobDir=id=>join(outputRoot,id);
 const writeJob=j=>{const dest=join(jobDir(j.id),'job.json');writeFileSync(dest+'.tmp',JSON.stringify(j,null,2));renameSync(dest+'.tmp',dest);};
 function readJob(id){if(!idPattern.test(id))throw Error('Projet inconnu.');const j=JSON.parse(readFileSync(join(jobDir(id),'job.json'),'utf8'));if(j.id!==id)throw Error('Projet incohérent.');if(j.status==='RUNNING'&&active!==id)return {...j,status:'INTERRUPTED',message:'Serveur arrêté avant confirmation du rendu.'};return j;}
 function history(){if(!existsSync(outputRoot))return [];return readdirSync(outputRoot,{withFileTypes:true}).filter(x=>x.isDirectory()&&idPattern.test(x.name)).map(x=>{try{return readJob(x.name);}catch{return null;}}).filter(Boolean).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,30);}
 function start(p){if(active)throw Error('Un export est déjà en cours.');const project=validateProject(p,root),py=pythonCommand();if(!py)throw Error('Python 3.10+ introuvable.');if(spawnSync('ffmpeg',['-version'],{timeout:4000,windowsHide:true}).status!==0)throw Error('FFmpeg introuvable dans PATH.');
  if(project.voice!=='none'||project.local_music||project.scenes.some(s=>s.engine==='wan'||s.engine==='animate')){const r=readiness(root,project.scenes.some(s=>s.engine==='wan'),project.scenes.some(s=>s.engine==='animate'));if(project.voice!=='none'&&!r.audio[project.voice])throw Error('Moteur vocal non disponible.');if(project.local_music&&!r.audio.music)throw Error('Musique locale non configurée.');if(project.scenes.some(s=>s.engine==='wan')&&!r.wan.ready)throw Error('Wan indisponible : '+r.wan.message);if(project.scenes.some(s=>s.engine==='animate')&&!r.animate?.ready)throw Error('Animate indisponible : '+(r.animate?.message||'diagnostic indisponible'));}
  const id=randomUUID(),dir=jobDir(id);mkdirSync(dir,{recursive:true});const localScenes=project.scenes.map((s,i)=>{const bytes=readFileSync(s.path);if(digest(bytes)!==s.sha)throw Error('Affiche modifiée pendant la préparation.');const image=`scene-${i+1}.${s.kind==='awena'?'webp':s.kind==='clip'?'mp4':'png'}`;writeFileSync(join(dir,image),bytes,{flag:'wx'});let driver;if(s.engine==='animate'){const b=readFileSync(s.driverPath);if(digest(b)!==s.driverSha)throw Error('Vidéo de mouvement modifiée.');driver=`driver-${i+1}.mp4`;writeFileSync(join(dir,driver),b,{flag:'wx'});}return {image,seconds:s.seconds,caption:s.caption??'',motion:s.motion,...(s.kind==='awena'?{kind:s.kind,title:s.title,script:s.script,engine:s.engine,quality:s.quality,prompt:s.prompt,reference:s.reference,...(driver?{driver,driverStart:s.driverStart}:{})}:s.kind==='clip'?{kind:'clip',start:s.start,keepAudio:s.keepAudio}:{})};});
  let brandSha=null;
  if(project.intro||project.outro){const bytes=readFileSync(join(root,'tools','mss-social-content','graphic-designer','art','mss.jpg'));brandSha=digest(bytes);writeFileSync(join(dir,'brand.jpg'),bytes,{flag:'wx'});if(project.intro)localScenes.unshift({image:'brand.jpg',seconds:2,motion:'zoom_in'});if(project.outro)localScenes.push({image:'brand.jpg',seconds:2,motion:'zoom_out'});}
  const plan=narrationPlan(localScenes,project.transition);if(plan.cues.length)writeFileSync(join(dir,'narration.json'),JSON.stringify(plan,null,2));
  const source={format:project.format,scenes:localScenes,transition:project.transition,voice:project.voice,local_music:project.local_music,music_volume:project.music_volume};writeFileSync(join(dir,'project.json'),JSON.stringify(source,null,2));
  let j={id,createdAt:new Date().toISOString(),format:project.format,scenes:project.scenes.map(({path,driverPath,...s})=>s),narration:plan.cues.length?plan:null,transition:project.transition,intro:project.intro,outro:project.outro,brandSha,duration:timelineDuration(localScenes,project.transition),audio:{voice:project.voice,music:project.local_music},status:'RUNNING',message:'Préparation du rendu local…',publication:'NOT_PUBLISHED'};writeJob(j);active=id;
  const update=(patch)=>{j={...j,...patch};try{writeJob(j);}catch(e){console.error('MSS VIDEO journal:',e.message);}};
  const child=spawn(py.cmd,[...py.args,'-u',join(root,'tools','mss-ai-video-studio','studio.py'),join(dir,'project.json'),join(dir,'video.mp4')],{cwd:dir,windowsHide:true,stdio:['ignore','pipe','pipe']});let stderr='',tail='',finished=false;
  const finish=(ok,message)=>{if(finished)return;finished=true;if(ok&&project.voice!=='none'&&plan.cues.length){try{plan.status='SYNTHESIZED_'+project.voice.toUpperCase();writeFileSync(join(dir,'narration.json'),JSON.stringify(plan,null,2));}catch(e){ok=false;message='Journal narration : '+e.message;}}update({status:ok?'READY':'FAILED',message,narration:plan.cues.length?plan:null,finishedAt:new Date().toISOString()});active=null;};
  child.stdout.setEncoding('utf8');child.stdout.on('data',d=>{tail+=d;const lines=tail.split(/\r?\n/);tail=lines.pop();for(const line of lines)if(line.startsWith('Scène')||line.startsWith('Assemblage'))update({message:line.slice(0,200)});});child.stderr.setEncoding('utf8');child.stderr.on('data',d=>stderr=(stderr+d).slice(-2000));child.on('error',e=>finish(false,e.message));child.on('close',code=>{const file=join(dir,'video.mp4');finish(code===0&&existsSync(file)&&statSync(file).size>0,code===0&&existsSync(file)&&statSync(file).size>0?'MP4 disponible — à contrôler avant diffusion.':(stderr.trim()||'Échec du moteur : '+code).slice(-500));});return j;
 }
 return async(req,res)=>{const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};try{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  if(req.headers.host!==`${host}:${port}`||req.headers['sec-fetch-site']==='cross-site')return json(403,{error:'Hôte refusé'});
  const path=new URL(req.url,origin).pathname;
  if(req.method==='GET'&&path==='/video/'){const nonce=randomBytes(16).toString('base64');res.setHeader('Content-Security-Policy',`default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; media-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`);res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(studioPage(token,nonce));}
  // Random job ID is a local capability for browser playback/download. No directory paths accepted.
  const media=path.match(/^\/video\/(play|download)\/([a-f0-9-]{36})$/);
  if(req.method==='GET'&&media){const j=readJob(media[2]);if(j.status!=='READY')return json(409,{error:'Vidéo indisponible'});const f=join(jobDir(j.id),'video.mp4'),size=statSync(f).size;let start=0,end=size-1,status=200;const range=req.headers.range;if(range){const m=/^bytes=(\d+)-(\d*)$/.exec(range);if(!m||Number(m[1])>=size||Number(m[2]||end)<Number(m[1])){res.writeHead(416,{'Content-Range':`bytes */${size}`});return res.end();}start=Number(m[1]);end=Math.min(Number(m[2]||end),end);status=206;res.setHeader('Content-Range',`bytes ${start}-${end}/${size}`);}res.writeHead(status,{'Content-Type':'video/mp4','Content-Length':end-start+1,'Accept-Ranges':'bytes','Content-Disposition':`${media[1]==='download'?'attachment':'inline'}; filename="MSS-${j.id}.mp4"`});const stream=createReadStream(f,{start,end});stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());return stream.pipe(res);}
  if(req.method==='GET'&&path==='/video/awena/portrait'){const a=awenaAsset(root);res.writeHead(200,{'Content-Type':'image/webp','Content-Length':a.bytes.length});return res.end(a.bytes);}
  if(req.headers['x-mss-token']!==token)return json(403,{error:'Session refusée'});
  if(req.method==='GET'&&path==='/video/stage'){const bytes=readFileSync(join(root,'public','awena','awena-video-stage.webp'));return json(200,{sha:digest(bytes)});}
  if(req.method==='GET'&&path==='/video/awena')return json(200,awenaCatalog(root));
  if(req.method==='GET'&&path==='/video/clips')return json(200,clipCatalog(root).map(({path,...c})=>c));
  if(req.method==='GET'&&path==='/video/catalog')return json(200,campaignCatalog());
  if(req.method==='GET'&&path==='/video/readiness')return json(200,readiness(root));
  if(req.method==='GET'&&path==='/video/jobs')return json(200,history());
  if(req.method==='POST'&&path==='/video/render'){if(req.headers.origin!==origin)return json(403,{error:'Origine refusée'});let body='';for await(const chunk of req){body+=chunk;if(body.length>32000)throw Error('Requête trop grande.');}const p=JSON.parse(body);if(p.confirm!==true)throw Error('Confirmation requise.');return json(202,start(p));}
  return json(404,{error:'Route absente'});
 }catch(e){if(!res.headersSent)return json(400,{error:String(e.message||e).slice(0,500)});res.destroy();}};
}
