// P6.8: fixed short tests, independent of the current timeline. No fake fallback.
import {awenaCatalog} from './awena.mjs';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {clipCatalog} from './clips.mjs';
export const trials=['wan','animate','ltx','blender','liveportrait','musetalk','rife','upscale','piper','espeak'];
export function trialProject(engine,root){
 if(!trials.includes(engine))throw Error('Essai moteur inconnu.');
 const p={format:'9:16',transition:'cut',voice:'none',scenes:[],confirm:true};
 if(engine==='blender'||engine==='rife'||engine==='upscale'){
  // Use Blender generated footage for postprocessing, not a static poster.
  p.scenes=[{id:'cinema/blender',preset:'darts',camera:'dolly',quality:'draft',seconds:1}];
  // Blender is already 30 fps: RIFE would not run. Use Wan instead below.
  if(engine==='blender')return p;
  if(engine==='upscale'){p.post={upscale:true};return p;}
  p.post={rife:true};
 }
 if(engine==='ltx'){p.scenes=[{id:'cinema/ltx',quality:'draft',seconds:2,prompt:'A cinematic tracking shot through a neon indoor sports arena, gold and blue lights, smooth camera movement, no text.'}];return p;}
 const a=awenaCatalog(root);if(!a.valid)throw Error('Portrait Awena indisponible.');
 const voice=['piper','espeak'].includes(engine), lip=engine==='musetalk';
 const s={id:a.id,sha:a.sha,title:'AWENA',caption:'',script:voice||lip?'Bienvenue sur MSS !':'',seconds:voice||lip?3:2,quality:'draft',motion:'static',engine:voice?'2d':engine==='rife'?'wan':lip?'wan':engine,prompt:'Same stylized female sports presenter, natural blinking, subtle head movement and small explanatory hand gesture, steady camera, consistent identity, no text.'};
 if(['wan','animate','rife','musetalk'].includes(engine)){s.reference='stage';s.referenceSha=createHash('sha256').update(readFileSync(join(root,'public','awena','awena-video-stage.webp'))).digest('hex');}
 if(['animate','liveportrait'].includes(engine)){const d=clipCatalog(root).find(c=>c.id==='clip/killer');if(!d||d.duration<6)throw Error('Vidéo officielle KILLER indisponible.');Object.assign(s,{driverId:d.id,driverSha:d.sha,driverStart:3});}
 if(voice||lip)p.voice=voice?engine:'piper';if(lip)s.lipSync=true;
 p.scenes=[s];return p;
}
