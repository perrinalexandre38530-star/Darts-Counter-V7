import { androidOptionalMedia } from "../androidOptionalMedia";
// The stadium bed is deliberately independent of the existing score, speaker
// and victory channels. Only this player is stopped on the recap screen.
export const X01_AMBIENCE_GAIN = 0.26;
export const X01_AMBIENCE_CLIPS = Array.from({length:32},(_,i)=>
  androidOptionalMedia(`/sounds/x01-ambient/crowd-${String(i+1).padStart(2,'0')}.mp3`));
export function x01AmbiencePlaying(status:string,summaryOpen:boolean,blocked=false) {
  return status==='playing'&&!summaryOpen&&!blocked;
}
export function x01AmbienceVolume(prefs:{masterEnabled:boolean;gameplaySfxVolume:number}) {
  return prefs.masterEnabled ? X01_AMBIENCE_GAIN*Math.max(0,Math.min(1,Number(prefs.gameplaySfxVolume)||0)) : 0;
}
export const X01_PDC_INTRO = androidOptionalMedia("/sounds/x01-ambient/chant-ambiance-pdc.mp3");
export const X01_CHANT_CLIPS = [
  X01_PDC_INTRO,
  androidOptionalMedia("/sounds/x01-ambient/chant-hey-jude.mp3"),
  androidOptionalMedia("/sounds/x01-ambient/chant-dont-take-me-home.mp3"),
  androidOptionalMedia("/sounds/x01-ambient/chant-allez.mp3"),
  androidOptionalMedia("/sounds/x01-ambient/chant-queen.mp3"),
  androidOptionalMedia("/sounds/x01-ambient/chant-wonderwall.mp3"),
  androidOptionalMedia("/sounds/x01-ambient/chant-yaya-kolo.mp3"),
  androidOptionalMedia('/sounds/x01-ambient/chant-sweet-caroline.mp3'),
  androidOptionalMedia('/sounds/x01-ambient/chant-mr-brightside.mp3'),
  androidOptionalMedia('/sounds/x01-ambient/chant-zombie.mp3'),
  androidOptionalMedia('/sounds/x01-ambient/chant-fear-of-the-dark.mp3'),
  androidOptionalMedia('/sounds/x01-ambient/chant-angels.mp3'),
  androidOptionalMedia('/sounds/x01-ambient/chant-hey-hey-hey.mp3'),
  androidOptionalMedia('/sounds/x01-ambient/chant-hey-baby-alt.mp3'),
  '/sounds/x01-leg-crowd.mp3', // HEY BABY — CHANT AMBIANCE
];
export const STADIUM_OVERLAP=4, STADIUM_CROSSFADE=2;
type Clip={buffer:AudioBuffer;offset:number;duration:number;gain:number;url?:string};
type Voice={source:AudioBufferSourceNode;env:GainNode;norm:GainNode;clip:Clip;start:number;end:number;chant:boolean};
type Options={introReady?:()=>boolean;context?:()=>AudioContext;load?:(url:string,signal:AbortSignal)=>Promise<ArrayBuffer>;random?:()=>number;clips?:readonly string[];chants?:readonly string[]};
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function prepareStadiumClip(buffer:AudioBuffer):Clip {
  const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
  const rms=(a:number,b:number)=>{let sum=0,n=0;for(const ch of channels)for(let i=Math.floor(a*buffer.sampleRate);i<Math.min(ch.length,Math.floor(b*buffer.sampleRate));i+=4){sum+=ch[i]*ch[i];n++;}return Math.sqrt(sum/Math.max(1,n));};
  const full=buffer.duration,ref=rms(full*.2,full*.8),limit=Math.min(4,Math.max(0,(full-9)/2));
  let offset=0,end=full,peak=0;
  if(ref>0){while(offset+.2<=limit&&rms(offset,offset+.2)<ref*.55)offset+=.2;while(full-end+.2<=limit&&rms(end-.2,end)<ref*.55)end-=.2;}
  for(const ch of channels)for(let i=0;i<ch.length;i++)peak=Math.max(peak,Math.abs(ch[i]));
  return {buffer,offset,duration:end-offset,gain:Math.min(clamp(.15/Math.max(.001,ref),.5,2),.85/Math.max(.001,peak))};
}
export function createX01Ambience(options:Options={}){
  const random=options.random??Math.random, clips=options.clips??X01_AMBIENCE_CLIPS,chants=options.chants??X01_CHANT_CLIPS;
  let ctx:AudioContext|null=null,master:GainNode|null=null,bedBus:GainNode|null=null,abort:AbortController|null=null;
  let bedTarget=1;
  let openingPending=!!options.introReady;
  let running=false,disposed=false,volume=0,duck=1,timer:ReturnType<typeof setInterval>|null=null;
  const cache=new Map<string,Clip>(),pending=new Map<string,Promise<Clip>>(),voices=new Set<Voice>();
  const load=options.load??(async(url,signal)=>{const r=await fetch(url,{signal});if(!r.ok)throw Error(String(r.status));return r.arrayBuffer();});
  function get(url:string){
    const hit=cache.get(url);if(hit)return Promise.resolve(hit);
    const old=pending.get(url);if(old)return old;
    const c=ctx!,session=abort!;
    const p=load(url,session.signal).then(b=>c.decodeAudioData(b)).then(b=>{
      if(session.signal.aborted)throw Error('aborted');
      const clip={...prepareStadiumClip(b),url};if(clip.duration<6)throw Error('short clip');
      cache.set(url,clip);while(cache.size>6)cache.delete(cache.keys().next().value!);return clip;
    }).finally(()=>{if(pending.get(url)===p)pending.delete(url);});
    pending.set(url,p);return p;
  }
  function forget(v:Voice){voices.delete(v);v.source.onended=null;try{v.source.disconnect();v.env.disconnect();v.norm.disconnect();}catch{}}
  function voice(clip:Clip,at:number,gain:number,overlap:number,overlay:boolean):Voice{
    const c=ctx!,source=c.createBufferSource(),env=c.createGain(),norm=c.createGain();
    const chant=overlay&&chants.includes(clip.url??'');
    // All chants share the same playback gain; Sweet Caroline is EQ'd and
    // level-matched in its asset, not boosted over the other chants.
    source.buffer=clip.buffer;norm.gain.value=clip.gain*(chant?gain:overlay?.8:gain);
    source.connect(env);env.connect(norm);norm.connect(chant?master!:bedBus!);
    const v={source,env,norm,clip,start:at,end:at+clip.duration,chant};
    const lead=overlap>2?.25:0;
    env.gain.setValueAtTime(0,at);env.gain.linearRampToValueAtTime(overlap>0?lead:1,at+.08);
    if(overlap>0){const fade=at+Math.max(.08,overlap-2);env.gain.setValueAtTime(lead,fade);env.gain.linearRampToValueAtTime(1,Math.max(fade+.01,at+overlap));}
    source.onended=()=>forget(v);voices.add(v);try{source.start(at,clip.offset,clip.duration);}catch(e){forget(v);throw e;}return v;
  }
  function layer(gain:number,overlay:boolean){
    let current:Voice|null=null,ready:Clip|null=null,loading=false,epoch=0,seq=0,retryAt=0;
    let chantDeck:string[]=[],lastChant:string|undefined;
    function family(url:string){return /hey-baby|x01-leg-crowd/.test(url)?'hey-baby':url;}
    function pick(){
      if(overlay&&openingPending&&chants.includes(X01_PDC_INTRO)){openingPending=false;seq++;lastChant=X01_PDC_INTRO;return X01_PDC_INTRO;}
      if(overlay&&chants.length&&(seq++%2===0||!clips.length)){
        if(!chantDeck.length){chantDeck=[...chants];for(let i=chantDeck.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[chantDeck[i],chantDeck[j]]=[chantDeck[j],chantDeck[i]];}}
        const index=lastChant?chantDeck.findIndex(url=>family(url)!==family(lastChant!)):0;
        lastChant=chantDeck.splice(Math.max(0,index),1)[0];return lastChant;
      }
      const pool=clips.length?clips:chants;return pool[Math.floor(random()*pool.length)];
    }
    function preload(){if(!running||ready||loading||ctx!.currentTime<retryAt)return;const url=pick();if(!url)return;loading=true;const token=epoch;
      void get(url).then(c=>{if(token===epoch)ready=c;}).catch(()=>{if(token===epoch)retryAt=ctx!.currentTime+1;}).finally(()=>{if(token===epoch){loading=false;tick();}});
    }
    function tick(){if(!running||!ctx||ctx.state!=='running')return;const now=ctx.currentTime;
      if(!current&&ready&&(!options.introReady||options.introReady())){current=voice(ready,now+.03,gain,0,overlay);ready=null;}
      if(current){const transition=current.end-4;
        if(transition-now<=8&&(ready||transition-now<=1)){
          const clip=ready??current.clip,at=Math.max(now+.03,transition),overlap=Math.max(0,current.end-at);
          const next=voice(clip,at,gain,overlap,overlay);
          if(overlap>.1){const fade=at+Math.max(.08,overlap-2);current.env.gain.setValueAtTime(1,fade);current.env.gain.linearRampToValueAtTime(0,current.end);}
          current=next;if(ready===clip)ready=null;
        }
      }preload();
    }
    return {tick,reset(){epoch++;current=null;ready=null;loading=false;seq=0;retryAt=0;chantDeck=[];lastChant=undefined;}};
  }
  const bed=layer(1,false),overlay=layer(1.65,true);
  function tick(){
    bed.tick();overlay.tick();
    if(!running||!ctx||!bedBus||ctx.state!=='running')return;
    const now=ctx.currentTime;
    const target=[...voices].some(v=>v.chant&&v.start<=now&&v.end>now)?.50:1;
    if(target!==bedTarget){bedTarget=target;bedBus.gain.cancelScheduledValues(now);bedBus.gain.setTargetAtTime(target,now,target<1?.35:1.0);}
  }
  function level(){if(ctx&&master){master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setTargetAtTime(running?volume*duck:0,ctx.currentTime,.025);}}
  function resume(){if(ctx&&ctx.state!=='running')void ctx.resume().then(tick).catch(()=>{});}
  function stop(){running=false;if(timer!==null)clearInterval(timer);timer=null;abort?.abort();abort=null;pending.clear();bed.reset();overlay.reset();bedTarget=1;if(ctx&&bedBus){bedBus.gain.cancelScheduledValues(ctx.currentTime);bedBus.gain.setValueAtTime(1,ctx.currentTime);}for(const v of voices){try{v.source.stop();}catch{}forget(v);}if(ctx&&master){master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setValueAtTime(0,ctx.currentTime);}}
  return {update(on:boolean,v:number){volume=clamp(Number(v)||0,0,1);if(!on||!volume){stop();return;}if(disposed)return;
    if(!ctx){try{if(options.context)ctx=options.context();else{const C=window.AudioContext||(window as Window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;if(!C)return;ctx=new C();}master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);bedBus=ctx.createGain();bedBus.gain.value=1;bedBus.connect(master);}catch{return;}}
    if(!running){running=true;abort=new AbortController();}level();resume();tick();if(timer===null)timer=setInterval(tick,200);
  },retry(){if(running){resume();tick();}},setDuck(v:number){duck=clamp(Number(v)||0,0,1);level();},stop,dispose(){disposed=true;stop();cache.clear();void ctx?.close().catch(()=>{});ctx=null;master=null;bedBus=null;}};
}
