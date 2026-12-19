import * as React from 'react';
import {readDesktopRuntime} from '../lib/desktopRuntime';
import {readDesktopMusic,setDesktopMusicEnabled,sendDesktopMusicCommand} from '../lib/desktopMusic';
import {EMPTY_MUSIC_SNAPSHOT as empty,musicCommandTarget,type UniversalMusicAction,type UniversalMusicSnapshot as Snapshot} from '../lib/universalMusic';

/** Desktop-only polling; the native bridge keeps consent in memory until app exit. */
export function useDesktopMusicConnect(active:boolean){
  const [available,setAvailable]=React.useState(false);
  const [snapshot,setSnapshot]=React.useState<Snapshot>(empty);
  const [error,setError]=React.useState('');
  const [busy,setBusy]=React.useState(false);
  const [preferredSourceId,setPreferredSourceId]=React.useState('');
  const previous=React.useRef(''),lifecycle=React.useRef(0);
  const preferred=React.useRef(''),alive=React.useRef(false),running=React.useRef(false),action=React.useRef(false),generation=React.useRef(0);
  React.useEffect(()=>{
    let live=true;
    if(active)void readDesktopRuntime().then(info=>{if(live)setAvailable(info?.musicBridge===true);});
    else setAvailable(false);
    return()=>{live=false;};
  },[active]);
  const ready=active&&available;
  const refresh=React.useCallback(async()=>{
    if(!ready||!alive.current||running.current||action.current||document.visibilityState!=='visible')return;
    running.current=true;const id=++generation.current;
    try{
      const next=await readDesktopMusic(preferred.current,undefined,previous.current);
      if(!alive.current||id!==generation.current||document.visibilityState!=='visible')return;
      if((!next.enabled||!next.permission)&&!next.unavailable){preferred.current='';setPreferredSourceId('');}
      if(!next.unavailable)previous.current=next.track?.sourceId||"";
      setSnapshot(old=>JSON.stringify(old)===JSON.stringify(next)?old:next);
    }catch{if(alive.current&&id===generation.current)setSnapshot(old=>({...empty,enabled:old.enabled,unavailable:true}));}
    finally{running.current=false;}
  },[ready]);
  React.useEffect(()=>{
    alive.current=true;++lifecycle.current;
    if(!ready){previous.current="";preferred.current="";setPreferredSourceId("");setSnapshot(empty);setBusy(false);setError("");return()=>{alive.current=false;++generation.current;++lifecycle.current;};}
    const poll=()=>void refresh();
    const visibility=()=>{if(document.visibilityState!=='visible'){++generation.current;return;}poll();};
    poll();const timer=window.setInterval(poll,2000);
    window.addEventListener('focus',poll);document.addEventListener('visibilitychange',visibility);
    return()=>{alive.current=false;++generation.current;++lifecycle.current;window.clearInterval(timer);window.removeEventListener('focus',poll);document.removeEventListener('visibilitychange',visibility);};
  },[ready,refresh]);
  const enable=async(next:boolean)=>{
    if(!ready||!alive.current||action.current)return false;
    action.current=true;const epoch=lifecycle.current;setBusy(true);setError("");++generation.current;
    // Clear displayed metadata before awaiting a disable acknowledgement.
    if(!next){previous.current='';preferred.current='';setPreferredSourceId('');setSnapshot(empty);}
    try{await setDesktopMusicEnabled(next);if(alive.current&&epoch===lifecycle.current)setSnapshot({...empty,enabled:next});return true;}
    catch{if(alive.current&&epoch===lifecycle.current){setError('toggle');setSnapshot({...empty,enabled:next,unavailable:true});}return false;}
    finally{action.current=false;if(alive.current&&epoch===lifecycle.current){setBusy(false);void refresh();}}
  };
  const command=async(command:UniversalMusicAction)=>{
    const sourceId=musicCommandTarget(snapshot,command);
    if(!sourceId||!ready||!alive.current||action.current||document.visibilityState!=="visible")return false;
    action.current=true;const epoch=lifecycle.current;setBusy(true);setError('');++generation.current;
    try{await sendDesktopMusicCommand(sourceId,command);return true;}
    catch{if(alive.current&&epoch===lifecycle.current)setError('command');return false;}
    finally{action.current=false;if(alive.current&&epoch===lifecycle.current){setBusy(false);void refresh();}}
  };
  const unsupported=async()=>false;
  return {...(ready?snapshot:empty),available:ready,error,busy,preferredSourceId,refresh,platform:'windows' as const,enable,command,
    preferSource:(id:string)=>{if(!ready||!alive.current||!snapshot.enabled||!snapshot.permission)return;if(id&&!snapshot.sources?.some(s=>s.id===id))return;preferred.current=id;setPreferredSourceId(id);++generation.current;void refresh();},
    permissionSettings:unsupported,openYouTubeMusic:(_id:string)=>unsupported(),openDeezer:(_id:string)=>unsupported()};
}
