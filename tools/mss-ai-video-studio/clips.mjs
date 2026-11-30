import {createHash} from 'node:crypto';
import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
const maxBytes=256*1024*1024;
export function clipCatalog(root){
 const paths=[['clip/x01','X01 — vidéo officielle',join(root,'src/assets/videos/x01_awena_rules.mp4')],['clip/killer','KILLER — vidéo officielle',join(root,'src/assets/videos/killer_awena_rules.mp4')]];
 const inbox=process.env.MSS_VIDEO_CLIPS;
 if(inbox){try{for(const entry of readdirSync(resolve(inbox),{withFileTypes:true}).filter(x=>x.isFile()&&/^[a-zA-Z0-9 _.-]{1,100}\.mp4$/i.test(x.name)).slice(0,20)){paths.push(['clip/import-'+createHash('sha256').update(entry.name).digest('hex').slice(0,24),entry.name,join(resolve(inbox),entry.name)]);}}catch{}}
 return paths.flatMap(([id,label,path])=>{try{const st=lstatSync(path);if(!st.isFile()||st.size>maxBytes)return [];const p=spawnSync('ffprobe',['-v','error','-show_entries','stream=codec_type:format=duration','-of','json',path],{encoding:'utf8',timeout:5000,windowsHide:true});if(p.status!==0)return [];const m=JSON.parse(p.stdout),duration=Number(m.format.duration);if(!Number.isFinite(duration)||duration<1||!m.streams.some(x=>x.codec_type==='video'))return [];return [{id,label,path,sha:createHash('sha256').update(readFileSync(path)).digest('hex'),duration,audio:m.streams.some(x=>x.codec_type==='audio')}];}catch{return [];}});
}
export function clipScene(s,root){const c=clipCatalog(root).find(x=>x.id===s.id);if(!c||s.sha!==c.sha)throw Error('Clip absent ou modifié : actualiser.');const start=s.start??0,keepAudio=s.keepAudio??false;if(typeof start!=='number'||!Number.isFinite(start)||start<0||start+Math.round(s.seconds*30)/30>c.duration||typeof keepAudio!=='boolean'||(keepAudio&&!c.audio))throw Error('Extrait vidéo ou piste audio invalide.');return {...c,kind:'clip',start,keepAudio,seconds:Math.round(s.seconds*30)/30,motion:'static'};}
