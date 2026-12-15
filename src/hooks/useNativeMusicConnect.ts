import React from "react";
import {Capacitor,registerPlugin} from "@capacitor/core";
export type NativeMusicTrack={source:string;artist:string;title:string;playing:boolean;albumImage?:string};
type Snapshot={enabled:boolean;permission:boolean;track?:NativeMusicTrack;unavailable?:boolean};
type Bridge={getSnapshot():Promise<Snapshot>;setEnabled(p:{enabled:boolean}):Promise<unknown>;openPermissionSettings():Promise<void>;openYouTubeMusic(p:{playlistId:string}):Promise<void>;openDeezer(p:{playlistId:string}):Promise<void>};
const bridge=registerPlugin<Bridge>("MusicConnect");
const empty:Snapshot={enabled:false,permission:false};
export function useNativeMusicConnect(active:boolean){
  const available=active&&Capacitor.getPlatform()==="android"&&Capacitor.isNativePlatform()&&Capacitor.isPluginAvailable("MusicConnect");
  const [snapshot,setSnapshot]=React.useState<Snapshot>(empty);
  const [error,setError]=React.useState("");
  const [busy,setBusy]=React.useState(false);
  const alive=React.useRef(false),running=React.useRef(false),action=React.useRef(false),generation=React.useRef(0);
  const refresh=React.useCallback(async()=>{
    if(!available||!alive.current||running.current||action.current||document.visibilityState!=="visible")return;
    running.current=true;const id=++generation.current;
    try{
      const data=await bridge.getSnapshot();
      if(!alive.current||generation.current!==id)return;
      const next:Snapshot={enabled:!!data.enabled,permission:!!data.permission,unavailable:!!data.unavailable};
      if(next.enabled&&next.permission&&!next.unavailable&&data.track){
        const t=data.track,cover=t.albumImage;
        next.track={source:String(t.source||"").slice(0,80),artist:String(t.artist||"").slice(0,300),title:String(t.title||"").slice(0,300),playing:t.playing===true,
          albumImage:typeof cover==="string"&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(cover)&&cover.length<100000?cover:undefined};
      }
      setSnapshot(old=>JSON.stringify(old)===JSON.stringify(next)?old:next);
    }catch{if(alive.current&&generation.current===id)setSnapshot(old=>({...empty,enabled:old.enabled,unavailable:true}));}
    finally{running.current=false;}
  },[available]);
  React.useEffect(()=>{
    alive.current=true;
    if(!available){setSnapshot(empty);return()=>{alive.current=false;++generation.current;};}
    const poll=()=>void refresh();poll();
    const timer=window.setInterval(poll,2000);
    window.addEventListener("focus",poll);document.addEventListener("visibilitychange",poll);
    return()=>{alive.current=false;++generation.current;window.clearInterval(timer);window.removeEventListener("focus",poll);document.removeEventListener("visibilitychange",poll);};
  },[available,refresh]);
  const act=async(fn:()=>Promise<unknown>,message:string)=>{
    if(!available||action.current)return false;
    action.current=true;setBusy(true);setError("");++generation.current;
    try{await fn();return true;}catch{if(alive.current)setError(message);return false;}
    finally{action.current=false;if(alive.current){setBusy(false);void refresh();}}
  };
  return {...snapshot,available,error,busy,
    enable:async(next:boolean)=>{if(await act(()=>bridge.setEnabled({enabled:next}),"toggle")&&alive.current)setSnapshot(old=>next?{...old,enabled:true}:{...empty,permission:old.permission});},
    permissionSettings:()=>act(()=>bridge.openPermissionSettings(),"permission"),
    openYouTubeMusic:(playlistId:string)=>act(()=>bridge.openYouTubeMusic({playlistId}),"youtube"),
    openDeezer:(playlistId:string)=>act(()=>bridge.openDeezer({playlistId}),"deezer")
  };
}
