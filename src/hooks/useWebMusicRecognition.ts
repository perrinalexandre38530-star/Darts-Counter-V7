import * as React from 'react';
import {createVisibleTitleReader,VISIBLE_INTERVAL,VISIBLE_TTL,type TitleRegion,type VisibleTitleReader} from '../lib/musicVisibleTitle';
import {CLIP_MS,MAX_RECOGNITIONS,RECOGNITION_INTERVAL,RECOGNITION_PATH,normalizeRecognition,recordAudioClip,inspectRecognitionWav,HIGH_QUALITY_REVISION,type CaptureQuality,type RecognizedTrack} from '../lib/webMusicRecognition';
type Status='idle'|'sharing'|'waiting'|'listening'|'matching'|'matched'|'not-found'|'no-audio'|'silence'|'unsupported'|'quota'|'limit'|'error'|'provider-error'|'timeout'|'ended'|'recording-error'|'cancelled'|'reading-title'|'title-not-visible'|'ocr-unavailable';
type Mode='manual'|'auto';
export type ProviderDiagnostic={code?:number;http?:number;stage?:'api'|'response'|'timeout'|'transport'|'redirect';relayHttp?:number;revision?:string;ray?:string;capture?:CaptureQuality};
const safeRevision=(v:unknown)=>typeof v==='string'&&/^P[0-9]+(?:[.-][A-Za-z0-9]+)*$/.test(v)&&v.length<=40?v:undefined;
const safeRay=(v:unknown)=>typeof v==='string'&&/^[a-fA-F0-9]{8,32}(?:-[A-Z]{3})?$/.test(v)?v:undefined;
export function providerDiagnostic(body:any):ProviderDiagnostic{
  const code=body?.providerCode,http=body?.providerHttp,stage=body?.providerStage;
  return {code:Number.isInteger(code)&&code>0&&code<=99999?code:undefined,http:Number.isInteger(http)&&http>=100&&http<=599?http:undefined,stage:['api','response','timeout','transport','redirect'].includes(stage)?stage:undefined};
}
type ServiceStatus='checking'|'ready'|'disabled'|'not-configured'|'quota-unavailable'|'daily-quota'|'budget-exhausted'|'network'|'outdated'|'provider-quota';
const serviceStatuses:ServiceStatus[]=['ready','disabled','not-configured','quota-unavailable','daily-quota','budget-exhausted','provider-quota'];
type Session={controller:AbortController;mode:Mode;stream?:MediaStream;timer?:ReturnType<typeof setTimeout>;deadline?:ReturnType<typeof setTimeout>;count:number;busy:boolean;sample?:()=>Promise<void>;reader?:VisibleTitleReader;method?:'visible'|'audio'};
// A point-in-time recognition is not proof of ongoing playback. Expire it after one interval.
const RESULT_TTL=RECOGNITION_INTERVAL+CLIP_MS+15000;
// Bound both the HTTP request and the decoding of its body. A timeout does not
// retry a paid recognition; the caller must explicitly initiate another one.
async function requestJson(path:string,options:RequestInit,parent:AbortSignal,ms:number){
  const c=new AbortController();
  const cancel=()=>c.abort();
  if(parent.aborted)cancel();else parent.addEventListener('abort',cancel,{once:true});
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    return await Promise.race([
      (async()=>{const r=await fetch(path,{...options,signal:c.signal});let body:any=null;try{body=await r.json();}catch{}return {status:r.status,ok:r.ok,body,revision:safeRevision(r.headers?.get('x-mss-music-revision'))||safeRevision(body?.revision),ray:safeRay(r.headers?.get('cf-ray'))};})(),
      new Promise<never>((_,reject)=>{timer=setTimeout(()=>{reject(new Error('timeout'));c.abort();},ms);})
    ]);
  }finally{clearTimeout(timer);parent.removeEventListener('abort',cancel);}
}

export function useWebMusicRecognition(active:boolean){
  const visibleSupported=typeof navigator!=='undefined'&&typeof navigator.mediaDevices?.getDisplayMedia==='function';
  const supported=typeof navigator!=='undefined'&&typeof navigator.mediaDevices?.getDisplayMedia==='function'&&typeof MediaRecorder!=='undefined';
  const [available,setAvailable]=React.useState(false),[status,setStatus]=React.useState<Status>('idle'),[track,setTrack]=React.useState<RecognizedTrack|null>(null),[running,setRunning]=React.useState(false);
  const [diagnostic,setDiagnostic]=React.useState<ProviderDiagnostic|null>(null);
  const [serviceRevision,setServiceRevision]=React.useState<string|undefined>(undefined);
  const [serviceStatus,setServiceStatus]=React.useState<ServiceStatus>('checking'),[probe,setProbe]=React.useState(0);
  const [mode,setMode]=React.useState<Mode|null>(null),[used,setUsed]=React.useState(0),[canSample,setCanSample]=React.useState(false);
  const [method,setMethod]=React.useState<'visible'|'audio'|null>(null);
  const session=React.useRef<Session|null>(null),expiry=React.useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const clearResult=React.useCallback(()=>{clearTimeout(expiry.current);expiry.current=undefined;setTrack(null);},[]);
  const release=React.useCallback(()=>{const s=session.current;session.current=null;if(s){s.controller.abort();s.reader?.close();clearTimeout(s.timer);clearTimeout(s.deadline);s.stream?.getTracks().forEach(t=>t.stop());}setRunning(false);setMode(null);setCanSample(false);},[]);
  const stop=React.useCallback((next:Status='idle')=>{release();clearResult();setStatus(next);setUsed(0);setMethod(null);if(next!=='provider-error')setDiagnostic(null);},[release,clearResult]);
  React.useEffect(()=>{if(!active||!supported){setAvailable(false);stop();return;}const c=new AbortController();setAvailable(false);setServiceRevision(undefined);setServiceStatus('checking');void requestJson(RECOGNITION_PATH,{cache:'no-store'},c.signal,8000).then(r=>{if(c.signal.aborted)return;const v=r.ok?r.body:null;setServiceRevision(r.revision);setAvailable(v?.enabled===true);setServiceStatus(v?.enabled===true?'ready':serviceStatuses.includes(v?.status)&&v.status!=='ready'?v.status:v?.enabled===false?'outdated':'network');}).catch(()=>{if(!c.signal.aborted){setAvailable(false);setServiceStatus('network');}});return()=>c.abort();},[active,supported,probe,stop]);
  React.useEffect(()=>()=>stop(),[stop]);
  const refreshService=()=>{if(!session.current){setStatus('idle');setProbe(n=>n+1);}};
  const start=async(requestedMode:Mode='auto')=>{
    if(!active||!available||!supported||session.current)return;
    const s:Session={controller:new AbortController(),mode:requestedMode,count:0,busy:true,method:'audio'};session.current=s;setMethod('audio');setRunning(true);setMode(requestedMode);setUsed(0);setCanSample(false);setStatus('sharing');setDiagnostic(null);clearResult();
    const alive=()=>session.current===s&&!s.controller.signal.aborted;
    try{
      // Direct user gesture required. Never reopen the browser picker automatically.
      const opts={video:true,audio:{suppressLocalAudioPlayback:false},selfBrowserSurface:'exclude',systemAudio:'include',windowAudio:'system',surfaceSwitching:'exclude',monitorTypeSurfaces:'exclude',preferCurrentTab:false} as DisplayMediaStreamOptions;
      const stream=await navigator.mediaDevices.getDisplayMedia(opts);
      if(!alive()){stream.getTracks().forEach(t=>t.stop());return;}
      s.stream=stream;
      // Windows can provide system audio with a window share. Never accept a full-screen share.
      const surface=stream.getVideoTracks()[0]?.getSettings().displaySurface;
      if(surface!=='browser'&&surface!=='window'){stop('unsupported');return;}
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
          setStatus('listening');setDiagnostic(null);const highQuality=!!serviceRevision&&(serviceRevision===HIGH_QUALITY_REVISION||serviceRevision==='P21-V45');const clip=await recordAudioClip(stream,s.controller.signal,highQuality);if(!alive())return;
          const capture=highQuality?await inspectRecognitionWav(clip):undefined;if(!alive())return;
          if(capture)setDiagnostic({capture});
          // No sample uploaded if the user left MSS during the recording.
          if(document.visibilityState!=='visible'){setStatus('waiting');schedule(3000);return;}
          setStatus('matching');s.count++;setUsed(s.count);
          const response=await requestJson(RECOGNITION_PATH,{method:'POST',body:clip,headers:{'content-type':clip.type},cache:'no-store'},s.controller.signal,25000);if(!alive())return;
          if(response.status===429){const reason=response.body?.error;stop('quota');if(reason==='budget-exhausted'||reason==='daily-quota'||reason==='provider-quota'){setAvailable(false);setServiceStatus(reason);}return;}
          if(!response.ok){const reason=response.body?.error;if(reason==='disabled'||reason==='not-configured'){stop('error');setAvailable(false);setServiceStatus(reason);}else if(response.status===502||reason==='provider'){setDiagnostic({...providerDiagnostic(response.body),relayHttp:response.status,revision:response.revision,ray:response.ray,capture});stop('provider-error');if(response.body?.providerCode===902){setAvailable(false);setServiceStatus('provider-quota');}}else stop('error');return;}
          const body=response.body;if(!body||!Object.prototype.hasOwnProperty.call(body,'track')){stop('error');return;}
          const next=normalizeRecognition(body.track);if(body.track!==null&&!next){setDiagnostic({stage:'response',relayHttp:response.status,revision:response.revision,ray:response.ray,capture});stop('provider-error');return;}clearResult();setTrack(next);setStatus(next?'matched':'not-found');
          if(next)expiry.current=setTimeout(()=>{expiry.current=undefined;setTrack(null);},RESULT_TTL);
          // Manual mode releases the share immediately. The result remains briefly in the topnav.
          if(s.mode==='manual'){release();return;}
          if(s.count>=MAX_RECOGNITIONS){release();setStatus('limit');return;}
          schedule(Math.max(1000,RECOGNITION_INTERVAL-(Date.now()-started)));setCanSample(true);
        }catch(e){if(alive()){
          const reason=e instanceof Error?e.message:'';
          if(reason==='silence'){
            clearResult();setStatus('silence');
            // Silence costs nothing. Keep automatic mode alive so music can start later.
            if(s.mode==='auto'){schedule(15000);setCanSample(true);}else release();
          }else stop(reason==='timeout'?'timeout':reason==='no-audio'?'no-audio':reason==='recording'?'recording-error':reason==='unsupported'?'unsupported':'error');
        }}
        finally{s.busy=false;}
      };
      s.sample=sample;s.busy=false;void sample();
    }catch(e){if(alive()){const name=e instanceof Error?e.name:(e as {name?:string}|null)?.name;stop(name==='NotAllowedError'||name==='AbortError'?'cancelled':'error');}}
  };
  // Free visible-title mode: a separate explicit share, no audio upload and no AudD quota.
  const startVisible=async(requestedMode:Mode='auto',region:TitleRegion='bottom')=>{
    if(!active||!visibleSupported||session.current)return;
    const s:Session={controller:new AbortController(),mode:requestedMode,count:0,busy:true,method:'visible'};session.current=s;setMethod('visible');setRunning(true);setMode(requestedMode);setUsed(0);setCanSample(false);setStatus('sharing');setDiagnostic(null);clearResult();
    const alive=()=>session.current===s&&!s.controller.signal.aborted;
    try{
      const opts={video:true,audio:false,selfBrowserSurface:'exclude',surfaceSwitching:'exclude',monitorTypeSurfaces:'exclude',preferCurrentTab:false} as DisplayMediaStreamOptions;
      const stream=await navigator.mediaDevices.getDisplayMedia(opts);
      if(!alive()){stream.getTracks().forEach(t=>t.stop());return;}
      s.stream=stream;
      // Only a browser tab, never an entire window/desktop in visual mode.
      if(stream.getVideoTracks()[0]?.getSettings().displaySurface!=='browser'){stop('unsupported');return;}
      stream.getAudioTracks().forEach(t=>t.stop());
      stream.getVideoTracks().forEach(t=>t.addEventListener('ended',()=>{if(alive())stop('ended');},{once:true}));
      s.reader=createVisibleTitleReader(stream,s.controller.signal);
      const schedule=(delay:number)=>{clearTimeout(s.timer);s.timer=setTimeout(()=>void sample(),delay);};
      const sample=async()=>{
        if(!alive()||s.busy)return;
        clearTimeout(s.timer);setCanSample(false);
        if(document.visibilityState!=='visible'){clearResult();setStatus('waiting');schedule(3000);return;}
        s.busy=true;
        try{
          setStatus('reading-title');const next=await s.reader!.read(region);if(!alive())return;
          if(document.visibilityState!=='visible'){clearResult();setStatus('waiting');schedule(3000);return;}
          clearResult();setTrack(next);setStatus(next?'matched':'title-not-visible');
          if(next)expiry.current=setTimeout(()=>{expiry.current=undefined;setTrack(null);},VISIBLE_TTL);
          if(s.mode==='manual'){release();return;}
          schedule(VISIBLE_INTERVAL);setCanSample(true);
        }catch(e){if(alive())stop(e instanceof Error&&e.message==='cancelled'?'cancelled':'ocr-unavailable');}
        finally{s.busy=false;}
      };
      s.sample=sample;s.busy=false;void sample();
    }catch(e){if(alive()){const name=e instanceof Error?e.name:(e as {name?:string}|null)?.name;stop(name==='NotAllowedError'||name==='AbortError'?'cancelled':'ocr-unavailable');}}
  };
  const detectVisibleNow=(region:TitleRegion='bottom')=>{const s=session.current;if(s){if(s.method==='visible'&&s.mode==='auto'&&!s.busy&&s.sample)void s.sample();return;}void startVisible('manual',region);};
  // In auto mode, manual recognition uses the already-authorized tab and the same quota.
  const detectNow=()=>{const s=session.current;if(s){if(s.method!=='visible'&&s.mode==='auto'&&!s.busy&&s.sample&&s.count<MAX_RECOGNITIONS)void s.sample();return;}void start('manual');};
  return {available,supported,visibleSupported,method,startVisible,detectVisibleNow,running,status,track,mode,used,canSample,serviceStatus,serviceRevision,diagnostic,refreshService,start,detectNow,stop};
}
