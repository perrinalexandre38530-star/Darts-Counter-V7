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
type BedAudio = Pick<HTMLAudioElement,'volume'|'onended'|'onerror'|'play'|'pause'|'preload'>;
export function createX01Ambience(makeAudio:(src:string)=>BedAudio, random=Math.random, clips:readonly string[]=X01_AMBIENCE_CLIPS) {
  let deck:string[]=[];
  let last:string|undefined;
  let active:BedAudio|null=null;
  let running=false, blocked=false, volume=0, duck=1, errors=0;
  const chants=['/sounds/x01-ambient/chant-sweet-caroline.mp3','/sounds/x01-ambient/chant-crowd-10.mp3'];
  let chant:BedAudio|null=null, timer:ReturnType<typeof setTimeout>|null=null, lastChant=-1;
  const clearChant=()=>{
    if(timer!==null){clearTimeout(timer);timer=null;}
    const a=chant;chant=null;
    if(a){a.onended=null;a.onerror=null;try{a.pause();}catch{}}
  };
  const mix=()=>{if(active)active.volume=volume*duck;if(chant)chant.volume=Math.min(1,volume*1.65*duck);};
  const schedule=()=>{
    if(timer!==null||chant||!running||blocked||!volume||!active)return;
    timer=setTimeout(()=>{
      timer=null;if(!running||blocked||!volume||!active)return;
      const index=lastChant<0?(random()<.5?0:1):1-lastChant;
      let a:BedAudio;try{a=makeAudio(chants[index]!);}catch{schedule();return;}
      chant=a;lastChant=index;a.preload='auto';a.volume=Math.min(1,volume*1.65*duck);
      const done=()=>{if(chant!==a)return;clearChant();mix();schedule();};
      a.onended=done;a.onerror=done;
      try{void a.play().catch(done);}catch{done();}
    },(18+random()*37)*1000);
  };
  const release=()=>{
    const audio=active;active=null;
    if(audio){audio.onended=null;audio.onerror=null;try{audio.pause();}catch{}}
  };
  const pick=()=>{
    if(!deck.length) {
      deck=[...clips];
      for(let i=deck.length-1;i>0;i--) {
        const j=Math.min(i,Math.max(0,Math.floor(random()*(i+1))));
        [deck[i],deck[j]]=[deck[j]!,deck[i]!];
      }
      if(deck.length>1&&deck[0]===last) [deck[0],deck[1]]=[deck[1]!,deck[0]!];
    }
    const next=deck.shift();last=next;return next;
  };
  const pump=()=>{
    if(!running||blocked||active||volume<=0||!clips.length)return;
    const src=pick();if(!src)return;
    let audio:BedAudio;
    try{audio=makeAudio(src);}catch{blocked=true;return;}
    active=audio;audio.preload='auto';audio.volume=volume*duck;
    audio.onended=()=>{
      if(active!==audio)return;
      errors=0;release();pump();
    };
    audio.onerror=()=>{
      if(active!==audio)return;
      release();errors++;
      // Skip an unavailable clip but don't endlessly spin if assets are missing.
      if(errors>=clips.length)blocked=true;
      pump();
    };
    const reject=()=>{
      if(active!==audio)return;
      // Autoplay restrictions require another actual gesture, never a polling loop.
      blocked=true;clearChant();release();
    };
    try{void audio.play().then(schedule).catch(reject);}catch{reject();}
  };
  return {
    update(shouldRun:boolean,nextVolume:number) {
      running=shouldRun;volume=Math.max(0,Math.min(1,Number(nextVolume)||0));
      if(!running||!volume){blocked=false;errors=0;clearChant();release();return;}
      if(active){mix();schedule();}else pump();
    },
    retry(){if(!running||!volume||active)return;blocked=false;errors=0;pump();},
    // Reserved for the future timed darts-specific crowd layer.
    setDuck(factor:number){duck=Math.max(0,Math.min(1,Number(factor)||0));mix();},
    stop(){running=false;blocked=false;errors=0;clearChant();release();},
  };
}
