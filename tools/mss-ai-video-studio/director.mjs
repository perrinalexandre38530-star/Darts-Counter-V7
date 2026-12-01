// P8: deterministic local brief-to-storyboard planner. No external API or automatic publishing.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {awenaCatalog} from './awena.mjs';
import {clipCatalog} from './clips.mjs';
import {locate,approvals} from '../mss-social-content/graphic-designer/media-gate.mjs';
const themes={
 x01:{title:'X01',dialogue:['Découvre le X01.','Ramène ton score à zéro.','En Double Out, termine par un double.'],visual:'a cinematic indoor darts arena, regulation dartboard, dramatic tracking camera'},
 killer:{title:'KILLER',dialogue:['Découvre le mode Killer.','Protège tes vies.','Vise les numéros adverses.'],visual:'a dramatic darts competition arena, neon lighting, intense atmosphere, camera orbit around a dartboard'},
 training:{title:'TRAINING',dialogue:['Bienvenue à l’entraînement.','Travaille ta précision.','Suis tes progrès.'],visual:'a modern darts practice room, dartboard and sports equipment, smooth cinematic camera movement'},
 mss:{title:'MULTISPORTS SCORING',dialogue:['Bienvenue sur Multisports Scoring.','Choisis ton sport.','Joue et progresse.'],visual:'a futuristic multisports arena, courts and sports equipment, dynamic golden and blue lighting, sweeping camera'}
};
function infer(brief){const hits=[];if(/\bx\s?0?1\b|\b501\b|double\s*out/i.test(brief))hits.push('x01');if(/\bkiller\b/i.test(brief))hits.push('killer');if(/entra[iî]n|training|acad[ée]mie|pr[ée]cision/i.test(brief))hits.push('training');return hits.length===1?hits[0]:'mss';}
function poster(){for(const id of ['fr/campaign_01','fr/campaign_02','fr/campaign_03']){try{const e=locate(id),a=approvals()[id];if(a?.sha256===e.sha256&&a.decision==='rejected')continue;return {id,sha:e.sha256};}catch{}}throw Error('Aucune affiche française intacte et non rejetée.');}
function split(seconds,max){const count=Math.ceil(seconds/max),base=Math.floor(seconds/count),extra=seconds%count;return Array.from({length:count},(_,i)=>base+Number(i<extra));}
export function directorPlan(raw,root){
 if(!raw||typeof raw.brief!=='string')throw Error('Mission requise.');const brief=raw.brief.trim().replace(/\s+/gu,' ');if(brief.length<10||brief.length>1000||/[\x00-\x1f\x7f]/.test(brief))throw Error('Mission : 10 à 1000 caractères.');
 const theme=raw.theme??'auto',topic=theme==='auto'?infer(brief):theme,mode=raw.mode??'neural',format=raw.format??'9:16',duration=raw.duration??30,voice=raw.voice??'none',quality=raw.quality??'draft',lipSync=raw.lipSync??false;
 if(!Object.hasOwn(themes,topic)||!['auto',...Object.keys(themes)].includes(theme)||!['neural','official','graphic'].includes(mode)||!['9:16','16:9','1:1'].includes(format)||!Number.isInteger(duration)||duration<8||duration>60||!['none','piper','espeak'].includes(voice)||!['draft','quality'].includes(quality)||typeof lipSync!=='boolean'||(lipSync&&(mode!=='neural'||voice==='none')))throw Error('Paramètres réalisateur invalides. Durée : 8 à 60 s.');
 if(mode==='official'&&(!['x01','killer'].includes(topic)||voice!=='none'))throw Error('Extraits officiels : choisir X01 ou KILLER, sans nouvelle voix.');
 const t=themes[topic],scenes=[],notes=[],add=(s,label)=>{scenes.push(s);notes.push(label);};const end=Math.min(5,duration-3);const body=duration-end;
 if(mode==='official'){
  const c=clipCatalog(root).find(x=>x.id==='clip/'+topic);if(!c||c.duration<body)throw Error('Vidéo officielle trop courte ou indisponible : réduire la durée ou choisir un autre mode.');let offset=0;
  for(const seconds of split(body,25)){add({id:c.id,sha:c.sha,start:offset,seconds,keepAudio:c.audio,motion:'static'},'Extrait officiel existant — '+t.title);offset+=seconds;}
 }else{
  const a=awenaCatalog(root);if(!a.valid)throw Error('Portrait officiel Awena indisponible.');let referenceSha;if(mode==='neural')referenceSha=createHash('sha256').update(readFileSync(join(root,'public','awena','awena-video-stage.webp'))).digest('hex');
  split(body,mode==='neural'?5:15).forEach((seconds,i)=>{
   if(mode==='neural'&&i%2===1){add({id:'cinema/ltx',engine:'ltx',quality,seconds,motion:'static',prompt:t.visual+', smooth natural motion, no text, no logos, no subtitles.'},'Nouveau plan cinématique LTX — '+t.title);return;}
   const sentence=t.dialogue[Math.floor(i/2)%t.dialogue.length];const script=sentence.split(/\s+/).length<=seconds*2.5?sentence:'Découvre MSS.';
   add({id:a.id,sha:a.sha,title:t.title,caption:'',script,seconds,motion:mode==='neural'?'static':'zoom_in',engine:mode==='neural'?'wan':'2d',quality,...(mode==='neural'?{reference:'stage',referenceSha,prompt:'Same official stylized female sports presenter, preserve face, outfit and studio. Natural blinking, expressive but subtle explanatory hand gesture, stable camera, no text.',lipSync}:{})},mode==='neural'?'Nouveau plan Awena — Wan'+(lipSync?' + MuseTalk':''):'Portrait officiel animé en 2D');
  });
 }
 add({...poster(),seconds:end,motion:'static'},'Conclusion : affiche publicitaire MSS existante, à contrôler');
 return {version:1,planner:'local_templates',brief,topic,mode,duration,notes,project:{locale:'fr',format,transition:'cut',intro:false,outro:false,voice,local_music:false,music_volume:.25,post:{rife:false,upscale:false,grade:'none'},scenes}};
}
