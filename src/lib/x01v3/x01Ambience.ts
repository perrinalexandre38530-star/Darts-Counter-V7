// The stadium bed is deliberately independent of the existing score, speaker
// and victory channels. Only this player is stopped on the recap screen.
export const X01_AMBIENCE_GAIN = 0.26;
export const X01_AMBIENCE_CLIPS = Array.from({length:12},(_,i)=>
  `/sounds/x01-ambient/crowd-${String(i+1).padStart(2,'0')}.mp3`);
export function x01AmbiencePlaying(status:string,summaryOpen:boolean,blocked=false) {
  return status==='playing'&&!summaryOpen&&!blocked;
}
export function x01AmbienceVolume(prefs:{masterEnabled:boolean;gameplaySfxVolume:number}) {
  return prefs.masterEnabled ? X01_AMBIENCE_GAIN*Math.max(0,Math.min(1,Number(prefs.gameplaySfxVolume)||0)) : 0;
}
export const X01_CHANT_CLIPS = ['/sounds/x01-ambient/chant-sweet-caroline.mp3','/sounds/x01-ambient/chant-crowd-10.mp3'];
type BedAudio = Pick<HTMLAudioElement,'volume'|'onended'|'onerror'|'play'|'pause'|'preload'|'currentTime'|'duration'|'paused'>;
type Slot = { audio:BedAudio; started:boolean; ready:boolean };
export function createX01Ambience(makeAudio:(src:string)=>BedAudio, random=Math.random, clips:readonly string[]=X01_AMBIENCE_CLIPS) {
  let running=false, volume=0, duck=1;
  let timer:ReturnType<typeof setInterval>|null=null;
  function layer(sources:readonly string[], gain:number, overlap:number, warmup=4, tail=0.8) {
    let  current:Slot|null=null, next:Slot|null=null;
    let blocked=false, errors=0, fadeStart:number|null=null;
    let index=0;
    const pick=()=>{const pool=sources===X01_CHANT_CLIPS&&index++%2===1&&clips.length?clips:sources;return pool[Math.min(pool.length-1,Math.floor(random()*pool.length))];};
    const release=(s:Slot|null)=>{if(!s)return;s.audio.onended=null;s.audio.onerror=null;try{s.audio.pause();}catch{}};
    const level=()=>Math.min(1,volume*duck*gain);
    const promote=()=>{release(current);current=next;next=null;fadeStart=null;if(current){current.audio.volume=level();if(!current.started&&!blocked)start(current);}};
    const fail=(s:Slot)=>{if(s!==current&&s!==next)return;errors++;if(s===current)promote();else{release(next);next=null;fadeStart=null;}if(errors>=sources.length)blocked=true;};
    const make=()=>{const src=pick();if(!src)return null;try{const audio=makeAudio(src);audio.preload='auto';audio.volume=0;const s:Slot={audio,started:false,ready:false};audio.onerror=()=>fail(s);audio.onended=()=>{if(current===s)promote();else if(next===s){release(next);next=null;fadeStart=null;}};return s;}catch{blocked=true;return null;}};
    const start=(s:Slot)=>{if(s.started)return;s.started=true;const reject=()=>{if(s!==current&&s!==next)return;blocked=true;fail(s);};try{void s.audio.play().then(()=>{if(s!==current&&s!==next){release(s);return;}s.ready=true;errors=0;}).catch(reject);}catch{reject();}};
    const tick=()=>{
      if(!running||!volume)return;
      if(!current&&!blocked){current=make();if(current){current.audio.volume=level();start(current);}}
      if(!current)return;
      if(!current.started&&!blocked)start(current);
      if(!current)return;
      if(!next&&!blocked)next=make();
      const a=current.audio;
      const remaining=a.duration-a.currentTime;
      if(next&&!blocked&&current.ready&&Number.isFinite(remaining)&&remaining<=overlap+warmup+tail+.6)start(next);
      if(!current||current.audio!==a)return;
      if(next?.ready&&!next.audio.paused&&next.audio.currentTime>0&&current.ready){
        if(fadeStart===null&&(remaining>overlap+tail||(next.audio.currentTime<warmup+.6&&remaining>tail+1))){a.volume=level();next.audio.volume=level()*.18*Math.min(1,next.audio.currentTime/.6);return;}
        if(fadeStart===null)fadeStart=a.currentTime;
        const span=Math.max(.05,Math.min(overlap,a.duration-tail-fadeStart));
        const p=Math.max(0,Math.min(1,(a.currentTime-fadeStart)/span));
        a.volume=level()*Math.cos(p*Math.PI/2);next.audio.volume=level()*(.18+.82*Math.sin(p*Math.PI/2));
        if(p>=1)promote();
      }else{a.volume=level();if(next)next.audio.volume=0;}
    };
    return {tick, reset(){release(current);release(next);current=next=null;fadeStart=null;blocked=false;errors=0;},retry(){blocked=false;errors=0;tick();}};
  }
  // Ten audible seconds: four seconds of pre-overlap, then six seconds of crossfade.
  const bed=layer(clips,1,6,4,.8), chants=layer(X01_CHANT_CLIPS,1.65,6,4,2.5);
  const tick=()=>{bed.tick();chants.tick();};
  const stop=()=>{if(timer!==null){clearInterval(timer);timer=null;}bed.reset();chants.reset();};
  return {
    update(shouldRun:boolean,nextVolume:number){running=shouldRun;volume=Math.max(0,Math.min(1,Number(nextVolume)||0));if(!running||!volume){stop();return;}tick();if(timer===null)timer=setInterval(tick,40);},
    retry(){if(running&&volume){bed.retry();chants.retry();}},
    setDuck(factor:number){duck=Math.max(0,Math.min(1,Number(factor)||0));if(running&&volume)tick();},
    stop(){running=false;stop();},
  };
}
