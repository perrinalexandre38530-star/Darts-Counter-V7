// Independent stadium bus: never controls the navigation music or speaker.
export const X01_AMBIENCE_GAIN = 0.26;
export const X01_AMBIENCE_CLIPS = Array.from({length:12},(_,i)=>
  `/sounds/x01-ambient/crowd-${String(i+1).padStart(2,'0')}.mp3`);
export const X01_CHANT_CLIPS = ['/sounds/x01-ambient/chant-sweet-caroline.mp3','/sounds/x01-ambient/chant-crowd-10.mp3'];
export const STADIUM_OVERLAP = 4;
export const STADIUM_CROSSFADE = 2;
const LEAD_GAIN = 0.25;
const LOOKAHEAD = 8;
export function x01AmbiencePlaying(status:string,summaryOpen:boolean,blocked=false) {
  return status==='playing'&&!summaryOpen&&!blocked;
}
export function x01AmbienceVolume(prefs:{masterEnabled:boolean;gameplaySfxVolume:number}) {
  return prefs.masterEnabled ? X01_AMBIENCE_GAIN*Math.max(0,Math.min(1,Number(prefs.gameplaySfxVolume)||0)) : 0;
}
const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,n));
type Clip={buffer:AudioBuffer;offset:number;duration:number;gain:number};
type Voice={source:AudioBufferSourceNode;envelope:GainNode;normalizer:GainNode;clip:Clip;end:number};
type Options={
  context?:()=>AudioContext;
  load?:(url:string,signal:AbortSignal)=>Promise<ArrayBuffer>;
  random?:()=>number;
  clips?:readonly string[];
  chants?:readonly string[];
};
function defaultContext(){
  const C=window.AudioContext || (window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
  if(!C)throw new Error('Web Audio unavailable');
  return new C();
}
async function defaultLoad(url:string,signal:AbortSignal){
  const res=await fetch(url,{signal});
  if(!res.ok)throw new Error(`Stadium audio: ${res.status}`);
  return res.arrayBuffer();
}
// Skip quiet, already baked fades at the edges without inventing audio.
// Use the central signal for loudness, so quiet tails don't raise the gain.
export function prepareStadiumClip(buffer:AudioBuffer):Clip {
  const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
  const rate=buffer.sampleRate;
  const rms=(from:number,to:number)=>{
    let sum=0,count=0;
    for(const ch of channels)for(let i=Math.max(0,Math.floor(from*rate));i<Math.min(ch.length,Math.floor(to*rate));i+=4){sum+=ch[i]*ch[i];count++;}
    return Math.sqrt(sum/Math.max(1,count));
  };
  const full=buffer.duration;
  const ref=rms(full*.2,full*.8);
  let offset=0,end=full;
  const limit=Math.min(4,Math.max(0,(full-9)/2));
  if(ref>0){
    while(offset+.2<=limit&&rms(offset,offset+.2)<ref*.55)offset+=.2;
    while(full-end+.2<=limit&&rms(end-.2,end)<ref*.55)end-=.2;
  }
  let peak=0;
  for(const ch of channels)for(let i=0;i<ch.length;i++)peak=Math.max(peak,Math.abs(ch[i]));
  const gain=Math.min(clamp(.15/Math.max(.001,ref),.5,2),.85/Math.max(.001,peak));
  return {buffer,offset,duration:end-offset,gain};
}
const curve=(incoming:boolean)=>Float32Array.from({length:65},(_,i)=>{
  const t=i/64*Math.PI/2;
  return incoming?Math.sqrt(LEAD_GAIN**2+(1-LEAD_GAIN**2)*Math.sin(t)**2):Math.cos(t);
});
const IN=curve(true),OUT=curve(false);
export function createX01Ambience(options:Options={}){
  const random=options.random??Math.random,load=options.load??defaultLoad;
  const clips=options.clips??X01_AMBIENCE_CLIPS,chants=options.chants??X01_CHANT_CLIPS;
  let ctx:AudioContext|null=null,master:GainNode|null=null;
  let running=false,disposed=false,volume=0,duck=1;
  let timer:ReturnType<typeof setInterval>|null=null;
  let abort:AbortController|null=null,resumePending=false;
  const voices=new Set<Voice>();
  const cache=new Map<string,Clip>();
  const pending=new Map<string,Promise<Clip>>();
  const pick=(pool:readonly string[])=>pool[Math.min(pool.length-1,Math.floor(random()*pool.length))];
  function getClip(url:string):Promise<Clip>{
    const known=cache.get(url);
    if(known){cache.delete(url);cache.set(url,known);return Promise.resolve(known);}
    const existing=pending.get(url);if(existing)return existing;
    const c=ctx!,session=abort!;
    const p:Promise<Clip>=load(url,session.signal).then(data=>c.decodeAudioData(data)).then(buffer=>{
      if(session.signal.aborted||ctx!==c)throw new Error('Stale stadium load');
      const clip=prepareStadiumClip(buffer);
      if(clip.duration<8)throw new Error('Stadium clip too short');
      cache.set(url,clip);
      while(cache.size>6)cache.delete(cache.keys().next().value!);
      return clip;
    }).finally(()=>{if(pending.get(url)===p)pending.delete(url);});
    pending.set(url,p);return p;
  }
  function forget(v:Voice){
    voices.delete(v);
    v.source.onended=null;
    try{v.source.disconnect();v.envelope.disconnect();v.normalizer.disconnect();}catch{}
  }
  function makeVoice(clip:Clip,at:number,layerGain:number,incoming:boolean):Voice{
    const c=ctx!,source=c.createBufferSource(),envelope=c.createGain(),normalizer=c.createGain();
    source.buffer=clip.buffer;normalizer.gain.value=clip.gain*layerGain;
    source.connect(envelope);envelope.connect(normalizer);normalizer.connect(master!);
    const end=at+clip.duration;
    const v={source,envelope,normalizer,clip,end};
    envelope.gain.setValueAtTime(0,at);
    envelope.gain.linearRampToValueAtTime(incoming?LEAD_GAIN:1,at+.08);
    if(incoming){
      envelope.gain.setValueAtTime(LEAD_GAIN,at+STADIUM_OVERLAP-STADIUM_CROSSFADE);
      envelope.gain.setValueCurveAtTime(IN,at+STADIUM_OVERLAP-STADIUM_CROSSFADE,STADIUM_CROSSFADE);
    }
    source.onended=()=>forget(v);
    voices.add(v);
    try{source.start(at,clip.offset,clip.duration);}catch(e){forget(v);throw e;}
    return v;
  }
  function layer(gain:number,overlay:boolean){
    let current:Voice|null=null,ready:Clip|null=null,loading=false;
    let sequence=0,epoch=0,retryAt=0;
    // Overlay alternates familiar chants and ordinary recordings. Chants cycle
    // rather than being consumed once; the bed remains independent.
    let chantIndex=chants.length?Math.floor(random()*chants.length):0;
    function nextUrl(){
      if(overlay&&chants.length&&(sequence++%2===0||!clips.length)){
        const url=chants[chantIndex%chants.length];chantIndex++;return url;
      }
      return pick(clips.length?clips:chants);
    }
    function preload(){
      if(loading||ready||!running||ctx!.currentTime<retryAt)return;
      const url=nextUrl();if(!url)return;
      const token=epoch;loading=true;
      void getClip(url).then(clip=>{if(token===epoch)ready=clip;}).catch(()=>{
        if(token===epoch)retryAt=ctx!.currentTime+1;
      }).finally(()=>{if(token===epoch){loading=false;tick();}});
    }
    function tick(){
      if(!running||!ctx||ctx.state!=='running')return;
      const now=ctx.currentTime;
      if(!current&&ready){
        try{current=makeVoice(ready,now+.03,gain,false);ready=null;}catch{return;}
      }
      if(current){
        const transition=current.end-STADIUM_OVERLAP;
        // Schedule in advance on the shared audio clock. If network/decode is
        // late, reuse the existing decoded sound; do not fade into silence.
        if(transition-now<=LOOKAHEAD&&(ready||transition-now<=1)){
          const nextClip=ready??current.clip;
          const at=Math.max(now+.03,transition);
          try{
            const next=makeVoice(nextClip,at,gain,at<current.end-STADIUM_CROSSFADE);
            if(at<current.end-STADIUM_CROSSFADE){
              const fadeAt=at+STADIUM_OVERLAP-STADIUM_CROSSFADE;
              // Normally exactly 2 seconds. Late timer recovery only.
              const span=Math.min(STADIUM_CROSSFADE,current.end-fadeAt);
              if(span>.01){
                current.envelope.gain.setValueAtTime(1,fadeAt);
                current.envelope.gain.setValueCurveAtTime(OUT,fadeAt,span);
              }
            }else if(at<current.end){
              current.envelope.gain.setValueAtTime(1,at);
              current.envelope.gain.linearRampToValueAtTime(0,current.end);
            }
            current=next;if(ready===nextClip)ready=null;
          }catch{}
        }
      }
      preload();
    }
    return {tick,reset(){epoch++;current=null;ready=null;loading=false;sequence=0;retryAt=0;}};
  }
  const bed=layer(1,false),overlay=layer(1.65,true);
  function tick(){bed.tick();overlay.tick();}
  function startContext(){
    if(!ctx){
      try{ctx=(options.context??defaultContext)();master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);}
      catch{return false;}
    }
    return true;
  }
  function setLevel(){
    if(!ctx||!master)return;
    const now=ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(running?volume*duck:0,now,.025);
  }
  function resume(fromGesture=false){
    if(!ctx||ctx.state==='running'||(resumePending&&!fromGesture))return;
    resumePending=true;
    try{void ctx.resume().then(()=>{if(running)tick();}).catch(()=>{}).finally(()=>{resumePending=false;});}
    catch{resumePending=false;}
  }
  function stop(){
    running=false;
    if(timer!==null){clearInterval(timer);timer=null;}
    abort?.abort();abort=null;pending.clear();
    bed.reset();overlay.reset();
    for(const v of voices){try{v.source.stop();}catch{}forget(v);}
    if(ctx&&master){master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setValueAtTime(0,ctx.currentTime);}
  }
  return {
    update(shouldRun:boolean,nextVolume:number){
      volume=clamp(Number(nextVolume)||0,0,1);
      if(!shouldRun||!volume){stop();return;}
      if(disposed||!startContext())return;
      if(!running){running=true;abort=new AbortController();}
      setLevel();resume();tick();
      if(timer===null)timer=setInterval(tick,200);
    },
    retry(){if(running&&!disposed){resume(true);tick();}},
    setDuck(factor:number){duck=clamp(Number(factor)||0,0,1);setLevel();},
    stop,
    dispose(){if(disposed)return;disposed=true;stop();cache.clear();try{master?.disconnect();void ctx?.close().catch(()=>{});}catch{}ctx=null;master=null;},
  };
}
