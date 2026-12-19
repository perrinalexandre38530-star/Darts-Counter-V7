import * as React from "react";
import {Capacitor,registerPlugin} from "@capacitor/core";
import {EMPTY_MUSIC_SNAPSHOT as empty,normalizeUniversalMusicSnapshot,musicCommandTarget,type UniversalMusicAction,type UniversalMusicSnapshot as Snapshot,type UniversalMusicTrack,type UniversalMusicSnapshotRequest} from "../lib/universalMusic";
export type NativeMusicTrack=UniversalMusicTrack;
type Bridge={control(p:{sourceId:string;action:UniversalMusicAction}):Promise<void>;getSnapshot(p:UniversalMusicSnapshotRequest):Promise<Snapshot>;setEnabled(p:{enabled:boolean}):Promise<unknown>;openPermissionSettings():Promise<void>;openYouTubeMusic(p:{playlistId:string}):Promise<void>;openDeezer(p:{playlistId:string}):Promise<void>};
const bridge=registerPlugin<Bridge>("MusicConnect");
export function useNativeMusicConnect(active:boolean){
  const available=active&&Capacitor.getPlatform()==="android"&&Capacitor.isNativePlatform()&&Capacitor.isPluginAvailable("MusicConnect");
  const [snapshot,setSnapshot]=React.useState<Snapshot>(empty);
  const [error,setError]=React.useState("");
  const [busy,setBusy]=React.useState(false);
  const [preferredSourceId,setPreferredSourceId]=React.useState("");
  const preferred=React.useRef("");
  const previous=React.useRef(""),lifecycle=React.useRef(0);
  const alive=React.useRef(false),running=React.useRef(false),action=React.useRef(false),generation=React.useRef(0);
  const refresh=React.useCallback(async()=>{
    if(!available||!alive.current||running.current||action.current||document.visibilityState!=="visible")return;
    running.current=true;const id=++generation.current;
    let timer:number|undefined;
    try{
      const data=await Promise.race([bridge.getSnapshot({preferredSourceId:preferred.current,previousSourceId:previous.current}),new Promise<never>((_,reject)=>{timer=window.setTimeout(()=>reject(new Error("Music Connect timeout")),8000);})]);
      if(!alive.current||generation.current!==id||document.visibilityState!=="visible")return;
      const next=normalizeUniversalMusicSnapshot(data);
      if(!next.unavailable&&(!next.enabled||!next.permission)&&preferred.current){preferred.current="";setPreferredSourceId("");}
      if(!next.unavailable)previous.current=next.track?.sourceId||"";
      setSnapshot(old=>JSON.stringify(old)===JSON.stringify(next)?old:next);
    }catch{if(alive.current&&generation.current===id)setSnapshot(old=>({...empty,enabled:old.enabled,permission:old.permission,unavailable:true}));}
    finally{if(timer!==undefined)window.clearTimeout(timer);running.current=false;}
  },[available]);
  React.useEffect(()=>{
    alive.current=true;++lifecycle.current;
    if(!available){previous.current="";preferred.current="";setPreferredSourceId("");setSnapshot(empty);setBusy(false);setError("");return()=>{alive.current=false;++generation.current;++lifecycle.current;};}
    const poll=()=>void refresh();
    const visibility=()=>{if(document.visibilityState!=="visible"){++generation.current;return;}poll();};
    poll();
    const timer=window.setInterval(poll,2000);
    window.addEventListener("focus",poll);document.addEventListener("visibilitychange",visibility);
    return()=>{alive.current=false;++generation.current;++lifecycle.current;window.clearInterval(timer);window.removeEventListener("focus",poll);document.removeEventListener("visibilitychange",visibility);};
  },[available,refresh]);
  const act=async(fn:()=>Promise<unknown>,message:string,onSuccess?:()=>void)=>{
    if(!available||!alive.current||action.current)return false;
    action.current=true;const epoch=lifecycle.current;setBusy(true);setError("");++generation.current;
    try{await fn();if(alive.current&&epoch===lifecycle.current)onSuccess?.();return true;}catch{if(alive.current&&epoch===lifecycle.current)setError(message);return false;}
    finally{action.current=false;if(alive.current&&epoch===lifecycle.current){setBusy(false);void refresh();}}
  };
  return {...(available?snapshot:empty),available,error,busy,preferredSourceId,refresh,
    preferSource:(id:string)=>{if(!available||!alive.current||!snapshot.enabled||!snapshot.permission)return;if(id&&!snapshot.sources?.some(s=>s.id===id))return;preferred.current=id;setPreferredSourceId(id);++generation.current;void refresh();},
    enable:(next:boolean)=>{if(!available||!alive.current||action.current)return Promise.resolve(false);if(!next){previous.current="";setSnapshot(old=>({...empty,permission:old.permission}));}return act(async()=>{
      await bridge.setEnabled({enabled:next});
      // A single ON gesture opens the system grant if needed; the existing
      // focus/visibility polling confirms the grant when the user returns.
      if(next&&alive.current&&!snapshot.permission){try{await bridge.openPermissionSettings();}catch{if(alive.current)setError("permission");}}
    },"toggle",()=>{if(!next){previous.current="";preferred.current="";setPreferredSourceId("");}setSnapshot(old=>next?{...old,enabled:true}:{...empty,permission:old.permission});});},
    command:(command:UniversalMusicAction)=>{
      const sourceId=musicCommandTarget(snapshot,command);
      if(!sourceId||document.visibilityState!=="visible")return Promise.resolve(false);
      return act(()=>bridge.control({sourceId,action:command}),"command");
    },
    permissionSettings:()=>act(()=>bridge.openPermissionSettings(),"permission"),
    openYouTubeMusic:(playlistId:string)=>act(()=>bridge.openYouTubeMusic({playlistId}),"youtube"),
    openDeezer:(playlistId:string)=>act(()=>bridge.openDeezer({playlistId}),"deezer")
  };
}
