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
export type BandcampPlaybackState={track:BandcampTrack|null;art?:string;index:number;total:number;items:readonly BandcampTrack[];status:'idle'|'loading'|'playing'|'paused'|'error';shuffle:boolean;position:number;duration:number;seekable:boolean;error?:'blocked'|'media'|'timeout'|'network'|'unsupported'};
const initial:BandcampPlaybackState={track:null,index:-1,total:0,items:[],status:'idle',shuffle:false,position:0,duration:0,seekable:false};
let state:BandcampPlaybackState=initial, audio:HTMLAudioElement|null=null, queue:BandcampTrack[]=[], original:BandcampTrack[]=[], credentials:BandcampCredentials|null=null, serial=0, attemptSerial=0, volume=1, interrupted=false, wanted=false;
let watchdog:ReturnType<typeof setTimeout>|null=null;
const owner={},listeners=new Set<()=>void>();
export const getBandcampPlayback=()=>state;
export function subscribeBandcampPlayback(fn:()=>void){listeners.add(fn);return()=>{listeners.delete(fn);};}
function publish(p:Partial<BandcampPlaybackState>){if(Object.entries(p).every(([k,v])=>Object.is(state[k as keyof BandcampPlaybackState],v)))return;state={...state,...p};syncMediaSession();for(const fn of [...listeners])fn();}
function cancelAttempt(){attemptSerial++;if(watchdog!==null){clearTimeout(watchdog);watchdog=null;}}
function dispose(){serial++;cancelAttempt();const old=audio;audio=null;if(old){old.onplaying=old.onpause=old.onended=old.onerror=old.onwaiting=old.onstalled=old.ontimeupdate=old.onloadedmetadata=old.ondurationchange=old.onprogress=null;old.pause();old.removeAttribute('src');old.load();}}
export function stopBandcampPlayback(){dispose();queue=[];original=[];credentials=null;wanted=false;releaseExternalMusicFocus(owner);publish({...initial,shuffle:state.shuffle,art:undefined,error:undefined});}
function fail(error:NonNullable<BandcampPlaybackState['error']>){wanted=false;cancelAttempt();publish({status:'error',error});audio?.pause();}
function armWatchdog(){if(watchdog!==null)clearTimeout(watchdog);const token=serial,request=attemptSerial;watchdog=setTimeout(()=>{if(token===serial&&request===attemptSerial&&wanted&&!interrupted&&state.status==='loading')fail('timeout');},20000);}
function attempt(){const a=audio;if(!a||interrupted||!wanted)return;cancelAttempt();const token=serial,request=attemptSerial;publish({status:'loading',error:undefined});armWatchdog();try{void a.play().catch(e=>{if(token!==serial||request!==attemptSerial||!wanted||interrupted)return;fail(e?.name==='NotAllowedError'?'blocked':e?.name==='NotSupportedError'?'unsupported':'media');});}catch{fail('media');}}
function syncProgress(a:HTMLAudioElement){const position=Number.isFinite(a.currentTime)?Math.max(0,Math.floor(a.currentTime)):0;const actual=Number.isFinite(a.duration)&&a.duration>0?a.duration:0;const duration=actual||state.duration;let seekable=false;try{seekable=actual>0&&a.seekable.length>0;}catch{}publish({position,duration,seekable});}
function load(index:number,resume=0){const track=queue[index],c=credentials;if(!track||!c){stopBandcampPlayback();return;}dispose();wanted=true;const token=serial;
  try{const a=new Audio();audio=a;a.preload='none';a.volume=volume;
    a.onplaying=()=>{if(token!==serial)return;if(!wanted||interrupted){a.pause();return;}cancelAttempt();syncProgress(a);publish({status:'playing',error:undefined});};
    a.onpause=()=>{if(token===serial&&state.status!=='error'&&(!wanted||interrupted))publish({status:'paused'});};
    a.onerror=()=>{if(token===serial){const code=a.error?.code;fail(code===2?'network':code===4?'unsupported':'media');}};
    a.onended=()=>{if(token===serial&&wanted)nextBandcampTrack();};
    const buffering=()=>{if(token!==serial||!wanted||interrupted||state.status==='error')return;if(state.status!=='loading'){publish({status:'loading'});armWatchdog();}};
    a.onwaiting=buffering;a.onstalled=()=>{if(a.readyState<3)buffering();};
    a.ontimeupdate=a.ondurationchange=a.onprogress=()=>{if(token===serial)syncProgress(a);};
    a.onloadedmetadata=()=>{if(token!==serial)return;if(resume>0){try{if(Number.isFinite(a.duration)&&a.duration>resume)a.currentTime=resume;}catch{}resume=0;}syncProgress(a);};
    let art:string|undefined;try{if(track.coverArt&&track.coverArt.length<=512)art=bandcampMediaUrl('getCoverArt',track.coverArt,c);}catch{};
    publish({track,art,index,total:queue.length,items:queue,position:0,duration:typeof track.duration==='number'&&Number.isFinite(track.duration)&&track.duration>0?track.duration:0,seekable:false,status:interrupted?'paused':'loading',error:undefined});
    a.src=bandcampMediaUrl('stream',track.id,c);attempt();
  }catch{publish({track,art:undefined,index,total:queue.length,items:queue,position:0,duration:0,seekable:false});fail('media');}
}
export function startBandcampPlayback(tracks:BandcampTrack[],index:number,c:BandcampCredentials){if(!tracks[index]||!tracks[index].id||tracks[index].id.length>512)return;queue=tracks.map(t=>({...t}));original=queue.slice();credentials={...c};claimExternalMusicFocus(owner);load(index);}
export function retryBandcampPlayback(){if(!state.track)return;const position=state.position;load(state.index,position);}
export function toggleBandcampPlayback(){if(!state.track)return;if(state.status==='error'){retryBandcampPlayback();return;}if(!audio){load(state.index);return;}if(wanted){wanted=false;cancelAttempt();audio.pause();publish({status:'paused'});}else{wanted=true;if(audio.error){retryBandcampPlayback();}else if(!interrupted)attempt();}}
export function nextBandcampTrack(){if(!state.track)return;if(state.index+1>=queue.length){stopBandcampPlayback();return;}load(state.index+1);}
export function previousBandcampTrack(){if(!state.track)return;if(audio&&audio.currentTime>3&&state.seekable){seekBandcampPlayback(0);return;}load(Math.max(0,state.index-1));}
export function seekBandcampPlayback(value:number){const a=audio;if(!a||!state.seekable||!Number.isFinite(value)||!Number.isFinite(a.duration))return;try{a.currentTime=Math.max(0,Math.min(a.duration,value));syncProgress(a);}catch{}}
export function setBandcampShuffle(enabled:boolean){if(state.shuffle===enabled)return;if(state.track){const rest=queue.slice(state.index+1);if(enabled){for(let i=rest.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[rest[i],rest[j]]=[rest[j]!,rest[i]!];}}else{rest.sort((a,b)=>original.indexOf(a)-original.indexOf(b));}queue=[...queue.slice(0,state.index+1),...rest];}publish({shuffle:enabled,items:queue});}
export function startBandcampShuffled(tracks:BandcampTrack[],index:number,c:BandcampCredentials){if(!state.shuffle){startBandcampPlayback(tracks,index,c);return;}if(!tracks[index]||!tracks[index].id||tracks[index].id.length>512)return;const ordered=tracks.map(t=>({...t}));const chosen=ordered[index];if(!chosen)return;const shuffled=ordered.filter((_,i)=>i!==index);for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j]!,shuffled[i]!];}queue=[chosen,...shuffled];original=ordered;credentials={...c};claimExternalMusicFocus(owner);load(0);}
export function setBandcampVolume(value:number){volume=Math.max(0,Math.min(1,Number.isFinite(value)?value:0));if(audio)audio.volume=volume;}
export function setBandcampInterrupted(value:boolean){if(interrupted===value)return;interrupted=value;if(!audio)return;if(value){cancelAttempt();audio.pause();if(state.status!=='error')publish({status:'paused'});}else if(wanted)attempt();}

// Upcoming queue edits preserve the current audio element and its progress.
// Track identity protects a stale UI event after automatic advancement.
export function moveBandcampUpcoming(index:number,delta:-1|1,expected:BandcampTrack){
  const target=index+delta;if(!Number.isInteger(index)||Math.abs(delta)!==1||index<=state.index||target<=state.index||target>=queue.length||queue[index]!==expected)return;
  const next=queue.slice();[next[index],next[target]]=[next[target]!,next[index]!];queue=next;
  // Manual ordering becomes the baseline when shuffle is off.
  if(!state.shuffle)original=queue.slice();publish({items:queue,total:queue.length});
}
export function removeBandcampUpcoming(index:number,expected:BandcampTrack){
  if(!Number.isInteger(index)||index<=state.index||queue[index]!==expected||index>=queue.length)return;
  queue=queue.filter((_,i)=>i!==index);original=original.filter(t=>t!==expected);publish({items:queue,total:queue.length});
}
export function jumpBandcampUpcoming(index:number,expected:BandcampTrack){
  if(Number.isInteger(index)&&index>state.index&&index<queue.length&&queue[index]===expected)load(index);
}
export function appendBandcampUpcoming(tracks:BandcampTrack[],next=false){
  if(!state.track||!credentials)return;
  const additions=tracks.filter(t=>t.id&&t.id.length<=512).map(t=>({...t}));if(!additions.length)return;
  const at=next?state.index+1:queue.length;queue=[...queue.slice(0,at),...additions,...queue.slice(at)];
  if(!state.shuffle)original=queue.slice();else if(next){const pos=original.indexOf(state.track)+1;original=[...original.slice(0,pos),...additions,...original.slice(pos)];}else original=[...original,...additions];
  publish({items:queue,total:queue.length});
}
// Explicit play/pause commands (never toggle blindly from hardware keys).
export function pauseBandcampPlayback(){if(state.track&&wanted)toggleBandcampPlayback();}
export function resumeBandcampPlayback(){if(state.track&&!wanted)toggleBandcampPlayback();}

// Browser Media Session is optional. Only own it while Bandcamp has a track.
// Never publish authenticated cover/stream URLs to system metadata.
let mediaOwner:MediaSession|null=null,mediaTrack:BandcampTrack|null=null;
const mediaActions:Partial<Record<MediaSessionAction,MediaSessionActionHandler>>={
  play:()=>resumeBandcampPlayback(),pause:()=>pauseBandcampPlayback(),stop:()=>stopBandcampPlayback(),
  previoustrack:()=>previousBandcampTrack(),nexttrack:()=>nextBandcampTrack(),
  seekto:d=>{if(typeof d.seekTime==='number')seekBandcampPlayback(d.seekTime);},
  seekbackward:d=>seekBandcampPlayback(state.position-(d.seekOffset??10)),
  seekforward:d=>seekBandcampPlayback(state.position+(d.seekOffset??10)),
};
function syncMediaSession(){
  try{
    const session=typeof navigator==='undefined'?undefined:navigator.mediaSession;
    if(!state.track){
      if(!mediaOwner)return;
      for(const action of Object.keys(mediaActions) as MediaSessionAction[])try{mediaOwner.setActionHandler(action,null);}catch{}
      try{mediaOwner.metadata=null;}catch{}try{mediaOwner.playbackState='none';}catch{}try{mediaOwner.setPositionState();}catch{}
      mediaOwner=null;mediaTrack=null;return;
    }
    if(!session)return;
    if(mediaOwner!==session){mediaOwner=session;mediaTrack=null;for(const action of Object.keys(mediaActions) as MediaSessionAction[])try{session.setActionHandler(action,mediaActions[action]!);}catch{}}
    if(mediaTrack!==state.track){mediaTrack=state.track;try{if(typeof MediaMetadata!=='undefined')session.metadata=new MediaMetadata({title:state.track.title,artist:state.track.artist,album:state.track.album});}catch{}try{session.setPositionState();}catch{}}
    try{session.playbackState=state.status==='playing'?'playing':'paused';}catch{}
    try{if(state.seekable&&state.duration>0)session.setPositionState({duration:state.duration,position:Math.max(0,Math.min(state.position,state.duration)),playbackRate:1});else session.setPositionState();}catch{}
  }catch{/* Unsupported browser or partial Media Session implementation. */}
}
