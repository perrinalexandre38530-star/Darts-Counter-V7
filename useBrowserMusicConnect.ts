import * as React from 'react';
import {consumeMusicConnectInstall,cancelMusicConnectInstall,musicConnectDesktopHost} from '../lib/musicConnectInstall';
import {EMPTY_MUSIC_SNAPSHOT as empty,normalizeUniversalMusicSnapshot,type UniversalMusicSnapshot,type UniversalMusicAction} from '../lib/universalMusic';

const PREF='mss_music_browser_enabled_v1';
type BrowserDiagnostic='playing'|'no-tab'|'blocked'|'no-metadata'|'paused'|'timeout'|'';
function browserDiagnostic(value:unknown):BrowserDiagnostic {
  return typeof value==='string'&&['playing','no-tab','blocked','no-metadata','paused','timeout'].includes(value)?value as BrowserDiagnostic:'';
}
const readPref=()=>{try{return localStorage.getItem(PREF)==='1';}catch{return false;}};
const savePref=(value:boolean)=>{try{localStorage.setItem(PREF,value?'1':'0');}catch{/* optional local preference */}};
const coverHosts=['ytimg.com','ggpht.com','googleusercontent.com','scdn.co','dzcdn.net','bcbits.com','qobuz.com','tidal.com','mzstatic.com','sndcdn.com'];
export function normalizeBrowserMusic(value:unknown):UniversalMusicSnapshot {
  const result=normalizeUniversalMusicSnapshot(value);
  if(result.track){
    // Browser adapter cannot execute native playback commands. Never accept arbitrary URLs.
    delete result.track.actions;
    delete result.track.albumImage;
    try{
      const raw=(value as {track?:{albumImage?:unknown}}).track?.albumImage;
      if(typeof raw==='string'&&raw.length<=2000){const u=new URL(raw);if(u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&coverHosts.some(h=>u.hostname===h||u.hostname.endsWith('.'+h))){u.search='';u.hash='';result.track.albumImage=u.href;}}
    }catch{/* no artwork */}
    if(!result.track.playing)delete result.track;
  }
  return result;
}
const allowedBrowser=()=>typeof window!=='undefined'&&typeof navigator!=='undefined'&&(!/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||musicConnectDesktopHost(navigator.platform||''));
/** Read-only local extension adapter. Probe is metadata-free; OFF never requests a track. */
export function useBrowserMusicConnect(active:boolean){
  const eligible=active&&allowedBrowser();
  const [available,setAvailable]=React.useState(false);
  const [enabled,setEnabled]=React.useState(readPref);
  const [snapshot,setSnapshot]=React.useState<UniversalMusicSnapshot>(empty);
  const [preferredSourceId,setPreferredSourceId]=React.useState('');
  const [diagnostic,setDiagnostic]=React.useState<BrowserDiagnostic>('');
  const [bridgeVersion,setBridgeVersion]=React.useState('');
  const preferred=React.useRef(''),previous=React.useRef('');
  const refreshRef=React.useRef<()=>void>(()=>{});
  React.useEffect(()=>{
    setSnapshot(empty);setDiagnostic('');previous.current='';
    if(!eligible){setBridgeVersion('');setAvailable(false);refreshRef.current=()=>{};return;}
    let live=true,pending='',deadline=0,reachable=false,serial=0;
    const poll=()=>{
      if(!live||document.visibilityState!=='visible')return;
      const now=Date.now();if(pending&&now<deadline)return;
      if(pending){pending='';reachable=false;setBridgeVersion('');setAvailable(false);setSnapshot(empty);setDiagnostic('');previous.current='';}
      pending=window.crypto?.randomUUID?.()||`${now}-${++serial}-${Math.random().toString(36).slice(2)}`;
      deadline=now+5000;
      window.postMessage({type:enabled&&reachable?'mss-browser-read-v1':'mss-browser-probe-v1',id:pending,previous:previous.current,preferred:preferred.current},window.location.origin);
    };
    const receive=(e:MessageEvent)=>{
      if(!live||(e.source!==window&&e.source!==null)||e.origin!==window.location.origin||e.data?.type!=='mss-browser-response-v1'||!pending||e.data.id!==pending||Date.now()>deadline||document.visibilityState!=='visible')return;
      pending='';const data=e.data.result;
      if(data?.protocol===1){reachable=true;setAvailable(true);setBridgeVersion(typeof data.version==='string'&&/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(data.version)?data.version:'');if(consumeMusicConnectInstall()&&!enabled){savePref(true);setEnabled(true);}return;}
      if(!enabled||!reachable)return;
      const next=normalizeBrowserMusic(data);setDiagnostic(browserDiagnostic(data?.diagnostic));previous.current=next.track?.sourceId||'';
      setSnapshot(old=>JSON.stringify(old)===JSON.stringify(next)?old:next);
    };
    const visible=()=>{if(document.visibilityState!=='visible'){pending='';setSnapshot(empty);setDiagnostic('');previous.current='';return;}poll();};
    refreshRef.current=poll;
    window.addEventListener('message',receive);window.addEventListener('focus',visible);document.addEventListener('visibilitychange',visible);
    poll();const timer=window.setInterval(poll,2000);
    return()=>{live=false;pending='';refreshRef.current=()=>{};window.clearInterval(timer);window.removeEventListener('message',receive);window.removeEventListener('focus',visible);document.removeEventListener('visibilitychange',visible);};
  },[eligible,enabled]);
  const ready=eligible&&available;
  const unsupported=async()=>false;
  return {...(ready&&enabled?snapshot:empty),enabled:ready&&enabled,permission:ready,available:ready,platform:'browser' as const,error:'',busy:false,preferredSourceId,browserDiagnostic:ready&&enabled?diagnostic:'',browserVersion:ready?bridgeVersion:'',
    refresh:async()=>{refreshRef.current();},
    enable:async(next:boolean)=>{if(!ready)return false;cancelMusicConnectInstall();setSnapshot(empty);setDiagnostic('');previous.current='';if(!next){preferred.current='';setPreferredSourceId('');}savePref(next);setEnabled(next);return true;},
    preferSource:(id:string)=>{if(!ready||!enabled||id&&!snapshot.sources?.some(s=>s.id===id))return;preferred.current=id;setPreferredSourceId(id);refreshRef.current();},
    command:(_action:UniversalMusicAction)=>unsupported(),permissionSettings:unsupported,openYouTubeMusic:(_id:string)=>unsupported(),openDeezer:(_id:string)=>unsupported()};
}
