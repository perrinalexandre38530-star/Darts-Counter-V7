import {subsonicMD5,type BandcampCredentials,type BandcampTrack} from './bandcampPilot';
import {claimExternalMusicFocus,releaseExternalMusicFocus} from './musicPlaybackFocus';

// Session-only, direct official Subsonic media URLs. No audio proxy or saved tokens.
export function bandcampMediaUrl(method:'stream'|'getCoverArt',id:string,c:BandcampCredentials):string {
  if(!id||id.length>512)throw new Error('Invalid Bandcamp media ID');
  const s=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  const url=new URL(`https://bandcamp.com/api/subsonic/rest/${method}.view`);
  url.search=new URLSearchParams({u:c.username.trim(),t:subsonicMD5(c.password+s),s,v:'1.16.1',c:'Multisports Scoring',id,...(method==='getCoverArt'?{size:'128'}:{})}).toString();
  return url.href;
}
type State={track:BandcampTrack|null;art?:string;index:number;total:number;status:'idle'|'loading'|'playing'|'paused'|'error';shuffle:boolean;error?:'blocked'|'media'};
const initial:State={track:null,index:-1,total:0,status:'idle',shuffle:false};
let state:State=initial, audio:HTMLAudioElement|null=null, queue:BandcampTrack[]=[], original:BandcampTrack[]=[], credentials:BandcampCredentials|null=null, serial=0, volume=1, interrupted=false, wanted=false;
const owner={},listeners=new Set<()=>void>();
export const getBandcampPlayback=()=>state;
export function subscribeBandcampPlayback(fn:()=>void){listeners.add(fn);return()=>{listeners.delete(fn);};}
function publish(p:Partial<State>){state={...state,...p};for(const fn of [...listeners])fn();}
function dispose(){serial++;const old=audio;audio=null;if(old){old.onplaying=old.onpause=old.onended=old.onerror=null;old.pause();old.removeAttribute('src');old.load();}}
export function stopBandcampPlayback(){dispose();queue=[];original=[];credentials=null;wanted=false;releaseExternalMusicFocus(owner);state={...initial,shuffle:state.shuffle};for(const fn of [...listeners])fn();}
function attempt(){const a=audio;if(!a||interrupted||!wanted)return;const token=serial;publish({status:'loading',error:undefined});try{void a.play().catch(e=>{if(token!==serial||!wanted||interrupted)return;wanted=false;publish({status:'error',error:e?.name==='NotAllowedError'?'blocked':'media'});});}catch{wanted=false;publish({status:'error',error:'media'});}}
function load(index:number){const track=queue[index],c=credentials;if(!track||!c){stopBandcampPlayback();return;}dispose();wanted=true;const token=serial;
  try{const a=new Audio();audio=a;a.preload='none';a.volume=volume;
    a.onplaying=()=>{if(token!==serial)return;if(!wanted||interrupted){a.pause();return;}publish({status:'playing',error:undefined});};
    a.onpause=()=>{if(token===serial&&state.status!=='error')publish({status:'paused'});};
    a.onerror=()=>{if(token===serial){wanted=false;publish({status:'error',error:'media'});}};
    a.onended=()=>{if(token===serial&&wanted)nextBandcampTrack();};
    const art=track.coverArt&&track.coverArt.length<=512?bandcampMediaUrl('getCoverArt',track.coverArt,c):undefined;
    publish({track,art,index,total:queue.length,status:interrupted?'paused':'loading',error:undefined});
    a.src=bandcampMediaUrl('stream',track.id,c);attempt();
  }catch{wanted=false;publish({track,index,total:queue.length,status:'error',error:'media'});}
}
export function startBandcampPlayback(tracks:BandcampTrack[],index:number,c:BandcampCredentials){if(!tracks[index]||!tracks[index].id||tracks[index].id.length>512)return;queue=tracks.slice();original=tracks.slice();credentials={...c};claimExternalMusicFocus(owner);load(index);}
export function toggleBandcampPlayback(){if(!state.track)return;if(!audio){load(state.index);return;}if(wanted&&state.status!=='error'){wanted=false;audio.pause();publish({status:'paused'});}else{wanted=true;if(audio.error){load(state.index);}else if(!interrupted)attempt();}}
export function nextBandcampTrack(){if(!state.track)return;if(state.index+1>=queue.length){stopBandcampPlayback();return;}load(state.index+1);}
export function previousBandcampTrack(){if(!state.track)return;if(audio&&audio.currentTime>3){audio.currentTime=0;return;}load(Math.max(0,state.index-1));}
export function setBandcampShuffle(enabled:boolean){if(state.shuffle===enabled)return;if(state.track){const rest=queue.slice(state.index+1);if(enabled){for(let i=rest.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[rest[i],rest[j]]=[rest[j],rest[i]];}}else{rest.sort((a,b)=>original.indexOf(a)-original.indexOf(b));}queue=[...queue.slice(0,state.index+1),...rest];}publish({shuffle:enabled});}
export function startBandcampShuffled(tracks:BandcampTrack[],index:number,c:BandcampCredentials){if(!state.shuffle){startBandcampPlayback(tracks,index,c);return;}const first=tracks[index];if(!first)return;const rest=tracks.filter((_,i)=>i!==index);for(let i=rest.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[rest[i],rest[j]]=[rest[j],rest[i]];}startBandcampPlayback([first,...rest],0,c);original=tracks.slice();}
export function setBandcampVolume(value:number){volume=Math.max(0,Math.min(1,Number.isFinite(value)?value:0));if(audio)audio.volume=volume;}
export function setBandcampInterrupted(value:boolean){if(interrupted===value)return;interrupted=value;if(!audio)return;if(value){audio.pause();if(state.status!=='error')publish({status:'paused'});}else if(wanted)attempt();}
