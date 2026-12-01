// P6.7 — explicit local configuration only. No shell, installer or automatic download.
import {existsSync,statSync,readFileSync,writeFileSync,mkdirSync,renameSync,mkdtempSync,rmSync,statfsSync} from 'node:fs';
import {join,dirname,isAbsolute,basename,delimiter} from 'node:path';
import {tmpdir,totalmem,freemem,cpus} from 'node:os';
import {execFile} from 'node:child_process';
import {randomUUID} from 'node:crypto';
export const fields=[
 ['MSS_VIDEO_PYTHON','Python 3.10+','file','python'],['MSS_VIDEO_FFMPEG_DIR','Dossier FFmpeg (ffmpeg + ffprobe)','dir','ffmpeg'],
 ['MSS_VIDEO_BLENDER','Blender','file','blender'],['MSS_VIDEO_PIPER_MODEL','Piper : voix .onnx','file','onnx'],['MSS_VIDEO_MUSIC','Musique locale','file','audio'],['MSS_VIDEO_CLIPS','Dossier clips personnels','dir'],
 ['MSS_VIDEO_LIVEPORTRAIT_ROOT','LivePortrait : dépôt','dir'],['MSS_VIDEO_LIVEPORTRAIT_PYTHON','LivePortrait : Python dédié','file','python'],
 ['MSS_VIDEO_MUSETALK_ROOT','MuseTalk : dépôt','dir'],['MSS_VIDEO_MUSETALK_PYTHON','MuseTalk : Python dédié','file','python'],
 ['MSS_RIFE_EXE','RIFE : exécutable','file','rife'],['MSS_RIFE_MODEL','RIFE : dossier modèle','dir'],['MSS_ESRGAN_EXE','Real-ESRGAN : exécutable','file','esrgan'],['MSS_ESRGAN_MODELS','Real-ESRGAN : dossier modèles','dir']
].map(([key,label,kind,rule])=>({key,label,kind,rule}));
export const guides=[
 ['Python','https://www.python.org/downloads/windows/','Python 3.10+ ; installer le lanceur ou renseigner python.exe.'],
 ['FFmpeg','https://ffmpeg.org/download.html','Décompresser une distribution Windows ; renseigner le dossier bin.'],
 ['ComfyUI','https://docs.comfy.org/installation','Démarrer localement sur 127.0.0.1:8188. Installer les modèles Wan, Animate et LTX ci-dessous.'],
 ['Wan 2.2','https://docs.comfy.org/tutorials/video/wan/wan2_2','TI2V 5B ; fichiers exacts dans README_P5_P6.md.'],
 ['Wan Animate','https://github.com/Wan-Video/Wan2.2','14B + DWPose ; fichiers exacts dans README_P6_2.md.'],
 ['LTX Video','https://github.com/Lightricks/LTX-Video','Checkpoint 0.9.5 2B non distilled + T5 ; README_P6_4.md.'],
 ['Blender','https://www.blender.org/download/','4.5 LTS recommandé ; renseigner blender.exe si non détecté.'],
 ['Piper','https://github.com/OHF-Voice/piper1-gpl','Installer dans le Python du studio ; voix .onnx et .onnx.json. Vérifier la licence de la voix.'],
 ['LivePortrait','https://github.com/KwaiVGI/LivePortrait','Python séparé, poids officiels. InsightFace standard : essais internes uniquement.'],
 ['MuseTalk','https://github.com/TMElyralab/MuseTalk','Python séparé, modèles 1.5 ; README_P6_3.md.'],
 ['RIFE','https://github.com/nihui/rife-ncnn-vulkan/releases','Portable Vulkan ; modèle rife-v4.6 compatible.'],
 ['Real-ESRGAN','https://github.com/xinntao/Real-ESRGAN/releases','Portable Vulkan 20220424 ; modèle animevideov3 x2.']
].map(([name,url,note])=>({name,url,note}));
const exeSuffix=process.platform==='win32'?'.exe':'';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
export function validateConfig(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!fields.some(f=>f.key===k)))throw Error('Clés de configuration non autorisées.');
 const clean={};for(const f of fields){if(!own(value,f.key))continue;const v=value[f.key];if(typeof v!=='string'||v.length>1000||/[\x00-\x1f\x7f]/.test(v))throw Error(f.label+' : chemin invalide.');if(!v.trim())continue;const p=v.trim();if(!isAbsolute(p)||/^(\\\\|\/\/)/.test(p))throw Error(f.label+' : chemin local absolu requis.');let st;try{st=statSync(p)}catch{throw Error(f.label+' : chemin introuvable.');}if(f.kind==='dir'?!st.isDirectory():!st.isFile())throw Error(f.label+' : type de chemin incorrect.');const n=basename(p).toLowerCase();if(f.rule==='python'&&!/^python(?:[0-9.]+)?(?:\.exe)?$/.test(n)||f.rule==='blender'&&!/^blender(?:\.exe)?$/.test(n)||f.rule==='rife'&&!/^rife-ncnn-vulkan(?:\.exe)?$/.test(n)||f.rule==='esrgan'&&!/^realesrgan-ncnn-vulkan(?:\.exe)?$/.test(n)||f.rule==='onnx'&&(!n.endsWith('.onnx')||!existsSync(p+'.json'))||f.rule==='audio'&&!/\.(wav|mp3|m4a|ogg|flac|aac)$/i.test(n))throw Error(f.label+' : fichier non compatible.');if(f.rule==='ffmpeg'&&!['ffmpeg','ffprobe'].every(x=>{try{return statSync(join(p,x+exeSuffix)).isFile()}catch{return false}}))throw Error('Dossier FFmpeg : ffmpeg et ffprobe requis.');clean[f.key]=p;}
 return clean;
}
export function configurationStore(file){
 const initial=Object.fromEntries(fields.map(f=>[f.key,process.env[f.key]])),initialPath=process.env.PATH??'';let saved={},warning='';
 function apply(values){for(const f of fields){const v=values[f.key]??initial[f.key];if(v===undefined)delete process.env[f.key];else process.env[f.key]=v;}const ff=values.MSS_VIDEO_FFMPEG_DIR??initial.MSS_VIDEO_FFMPEG_DIR;process.env.PATH=ff?ff+delimiter+initialPath:initialPath;}
 try{if(existsSync(file)){const raw=JSON.parse(readFileSync(file,'utf8'));if(raw.schema!==1)throw Error('Version de configuration inconnue.');saved=validateConfig(raw.values);apply(saved);}else apply(saved);}catch(e){warning='Configuration locale non chargée : '+e.message;}
 return {get:()=>({fields, guides,values:saved,inherited:Object.fromEntries(fields.filter(f=>initial[f.key]!==undefined).map(f=>[f.key,initial[f.key]])),warning}),save(value){const next=validateConfig(value);mkdirSync(dirname(file),{recursive:true});const tmp=file+'.'+randomUUID()+'.tmp';try{writeFileSync(tmp,JSON.stringify({schema:1,values:next},null,2),{flag:'wx',mode:0o600});renameSync(tmp,file);}finally{rmSync(tmp,{force:true});}saved=next;apply(saved);warning='';return this.get();}};
}
export function command(cmd,args,options={}){return new Promise(resolve=>execFile(cmd,args,{encoding:'utf8',timeout:5000,maxBuffer:1024*1024,windowsHide:true,...options},(error,stdout,stderr)=>resolve({ok:!error,stdout:stdout||'',stderr:stderr||'',error:error?.message||''})));}
export async function machine(outputRoot){
 const n=await command('nvidia-smi',['--query-gpu=name,memory.total','--format=csv,noheader,nounits'],{timeout:3000});const gpu=n.ok?n.stdout.trim().split(/\r?\n/).flatMap(line=>{const i=line.lastIndexOf(','),name=line.slice(0,i).trim(),vramMiB=Number(line.slice(i+1).trim());return i>0&&name&&Number.isFinite(vramMiB)?[{name,vramMiB}]:[]}):[];
 let disk=null;try{const p=existsSync(outputRoot)?outputRoot:dirname(outputRoot);const s=statfsSync(existsSync(p)?p:tmpdir());disk=s.bavail*s.bsize;}catch{}return {gpu,ram:totalmem(),ramFree:freemem(),cores:cpus().length,disk,platform:process.platform};
}
export async function smokeTest(){
 const dir=mkdtempSync(join(tmpdir(),'mss-video-check-'));try{const file=join(dir,'test.mp4');const r=await command('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-f','lavfi','-i','testsrc2=size=320x180:rate=30','-t','1','-c:v','libx264','-threads','2','-pix_fmt','yuv420p',file],{timeout:20000});if(!r.ok)return {ok:false,message:'Encodage H.264 impossible : '+(r.stderr||r.error).slice(-250)};const p=await command('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=codec_name,width,height,nb_frames','-of','json',file]);let s;try{s=JSON.parse(p.stdout).streams[0]}catch{}const ok=p.ok&&s?.codec_name==='h264'&&s.width===320&&s.height===180&&Number(s.nb_frames)===30;return {ok,message:ok?'MP4 H.264 réel : 320 × 180, 30 images / 1 s.':'Vérification FFprobe échouée.'};}finally{rmSync(dir,{recursive:true,force:true});}
}
