import React from 'react';
import {getAudioPreferences,subscribeAudioPreferences} from '../lib/audioPreferences';
import {createX01Ambience,x01AmbienceVolume} from '../lib/x01v3/x01Ambience';

export function useX01Ambience(enabled:boolean,playing:boolean,matchId:string,introReady?:()=>boolean) {
  const player=React.useRef<ReturnType<typeof createX01Ambience>|null>(null);
  const wantsPlay=React.useRef(false);
  const pageSuspended=React.useRef(false);
  const stop=React.useCallback(()=>{wantsPlay.current=false;player.current?.stop();},[]);
  const sync=React.useCallback(()=>{
    player.current?.update(wantsPlay.current&&!pageSuspended.current&&!document.hidden,x01AmbienceVolume(getAudioPreferences()));
  },[]);
  // Layout effects remove the background channel before the end-board paints.
  React.useLayoutEffect(()=>{
    if(!enabled||typeof window==='undefined'||typeof document==='undefined')return;
    const instance=createX01Ambience({introReady});
    player.current=instance;
    const gesture=()=>{if(wantsPlay.current&&!pageSuspended.current&&!document.hidden){sync();instance.retry();}};
    const unsub=subscribeAudioPreferences(sync);
    document.addEventListener('visibilitychange',sync);
    document.addEventListener('pointerdown',gesture,{capture:true,passive:true});
    document.addEventListener('keydown',gesture,true);
    const pagehide=()=>{pageSuspended.current=true;instance.stop();};
    const pageshow=()=>{pageSuspended.current=false;sync();};
    pageSuspended.current=false;
    window.addEventListener('pagehide',pagehide);
    window.addEventListener('pageshow',pageshow);
    return()=>{
      unsub();document.removeEventListener('visibilitychange',sync);
      document.removeEventListener('pointerdown',gesture,true);
      document.removeEventListener('keydown',gesture,true);
      window.removeEventListener('pagehide',pagehide);
      window.removeEventListener('pageshow',pageshow);
      instance.dispose();if(player.current===instance)player.current=null;
    };
  },[enabled,matchId,stop,sync,introReady]);
  React.useLayoutEffect(()=>{
    wantsPlay.current=enabled&&playing;
    if(player.current)sync();
  },[enabled,playing,matchId,sync]);
  return stop;
}
