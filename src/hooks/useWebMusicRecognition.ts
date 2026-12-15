import React from 'react';
import {CLIP_MS,MAX_RECOGNITIONS,RECOGNITION_INTERVAL,RECOGNITION_PATH,normalizeRecognition,recordAudioClip,type RecognizedTrack} from '../lib/webMusicRecognition';
type Status='idle'|'sharing'|'waiting'|'listening'|'matching'|'matched'|'not-found'|'no-audio'|'unsupported'|'quota'|'limit'|'error'|'ended';
type Mode='manual'|'auto';
type Session={controller:AbortController;mode:Mode;stream?:MediaStream;timer?:ReturnType<typeof setTimeout>;deadline?:ReturnType<typeof setTimeout>;count:number;busy:boolean;sample?:()=>Promise<void>};
// A point-in-time recognition is not proof of ongoing playback. Expire it after one interval.
const RESULT_TTL=RECOGNITION_INTERVAL+CLIP_MS+15000;
export function useWebMusicRecognition(active:boolean){
  const supported=typeof navigator!=='undefined'&&typeof navigator.mediaDevices?.getDisplayMedia==='function'&&typeof MediaRecorder!=='undefined';
  const [available,setAvailable]=React.useState(false),[status,setStatus]=React.useState<Status>('idle'),[track,setTrack]=React.useState<RecognizedTrack|null>(null),[running,setRunning]=React.useState(false);
  const [mode,setMode]=React.useState<Mode|null>(null),[used,setUsed]=React.useState(0),[canSample,setCanSample]=React.useState(false);
  const session=React.useRef<Session|null>(null),expiry=React.useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const clearResult=React.useCallback(()=>{clearTimeout(expiry.current);expiry.current=undefined;setTrack(null);},[]);
  const release=React.useCallback(()=>{const s=session.current;session.current=null;if(s){s.controller.abort();clearTimeout(s.timer);clearTimeout(s.deadline);s.stream?.getTracks().forEach(t=>t.stop());}setRunning(false);setMode(null);setCanSample(false);},[]);
  const stop=React.useCallback((next:Status='idle')=>{release();clearResult();setStatus(next);setUsed(0);},[release,clearResult]);
  React.useEffect(()=>{if(!active||!supported){setAvailable(false);stop();return;}const c=new AbortController();void fetch(RECOGNITION_PATH,{cache:'no-store',signal:c.signal}).then(r=>r.ok?r.json():null).then(v=>{if(!c.signal.aborted)setAvailable(v?.enabled===true);}).catch(()=>{if(!c.signal.aborted)setAvailable(false);});return()=>{c.abort();stop();};},[active,supported,stop]);
  const start=async(requestedMode:Mode='auto')=>{
    if(!active||!available||!supported||session.current)return;
    const s:Session={controller:new AbortController(),mode:requestedMode,count:0,busy:true};session.current=s;setRunning(true);setMode(requestedMode);setUsed(0);setCanSample(false);setStatus('sharing');clearResult();
    const alive=()=>session.current===s&&!s.controller.signal.aborted;
    try{
      // Direct user gesture required. Never reopen the browser picker automatically.
      const opts={video:true,audio:{suppressLocalAudioPlayback:false},selfBrowserSurface:'exclude',systemAudio:'exclude',surfaceSwitching:'exclude',monitorTypeSurfaces:'exclude',preferCurrentTab:false} as DisplayMediaStreamOptions;
      const stream=await navigator.mediaDevices.getDisplayMedia(opts);
      if(!alive()){stream.getTracks().forEach(t=>t.stop());return;}
      s.stream=stream;
      if(stream.getVideoTracks()[0]?.getSettings().displaySurface!=='browser'){stop('unsupported');return;}
      if(!stream.getAudioTracks().some(t=>t.readyState==='live')){stop('no-audio');return;}
      stream.getTracks().forEach(t=>t.addEventListener('ended',()=>{if(alive())stop('ended');},{once:true}));
      // Don't retain a forgotten share indefinitely, even if the MSS tab is hidden.
      s.deadline=setTimeout(()=>{if(alive())stop('ended');},15*60*1000);
      const schedule=(delay:number)=>{clearTimeout(s.timer);s.timer=setTimeout(()=>void sample(),delay);};
      const sample=async()=>{
        if(!alive()||s.busy)return;
        clearTimeout(s.timer);setCanSample(false);
        if(s.count>=MAX_RECOGNITIONS){release();setStatus('limit');return;}
        if(document.visibilityState!=='visible'){setStatus('waiting');schedule(3000);return;}
        s.busy=true;const started=Date.now();
        try{
          setStatus('listening');const clip=await recordAudioClip(stream,s.controller.signal);if(!alive())return;
          // No sample uploaded if the user left MSS during the recording.
          if(document.visibilityState!=='visible'){setStatus('waiting');schedule(3000);return;}
          setStatus('matching');s.count++;setUsed(s.count);
          const response=await fetch(RECOGNITION_PATH,{method:'POST',body:clip,headers:{'content-type':clip.type},cache:'no-store',signal:s.controller.signal});if(!alive())return;
          if(response.status===429){stop('quota');return;}
          if(!response.ok){stop('error');return;}
          const body=await response.json();if(!alive())return;
          const next=normalizeRecognition(body.track);clearResult();setTrack(next);setStatus(next?'matched':'not-found');
          if(next)expiry.current=setTimeout(()=>{expiry.current=undefined;setTrack(null);},RESULT_TTL);
          // Manual mode releases the share immediately. The result remains briefly in the topnav.
          if(s.mode==='manual'){release();return;}
          if(s.count>=MAX_RECOGNITIONS){release();setStatus('limit');return;}
          schedule(Math.max(1000,RECOGNITION_INTERVAL-(Date.now()-started)));setCanSample(true);
        }catch{if(alive())stop('error');}
        finally{s.busy=false;}
      };
      s.sample=sample;s.busy=false;void sample();
    }catch{if(alive())stop('ended');}
  };
  // In auto mode, manual recognition uses the already-authorized tab and the same quota.
  const detectNow=()=>{const s=session.current;if(s){if(s.mode==='auto'&&!s.busy&&s.sample&&s.count<MAX_RECOGNITIONS)void s.sample();return;}void start('manual');};
  return {available,supported,running,status,track,mode,used,canSample,start,detectNow,stop};
}
