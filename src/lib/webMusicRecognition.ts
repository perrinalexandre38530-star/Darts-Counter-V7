export type RecognizedTrack={title:string;artist:string;album?:string;albumImage?:string};
export const RECOGNITION_PATH='/api/music/recognize';
export const MAX_RECOGNITIONS=5;
export const RECOGNITION_INTERVAL=60000;
export const CLIP_MS=10000;
export function normalizeRecognition(value:unknown):RecognizedTrack|null{
  if(!value||typeof value!=='object')return null;
  const r=value as Record<string,unknown>,text=(v:unknown)=>typeof v==='string'?v.trim().slice(0,300):'';
  const title=text(r.title);if(!title)return null;
  return {title,artist:text(r.artist),album:text(r.album)||undefined,albumImage:typeof r.albumImage==='string'&&/^https:\/\/i\.scdn\.co\/image\/[a-zA-Z0-9]+$/.test(r.albumImage)?r.albumImage:undefined};
}
export function recordAudioClip(stream:MediaStream,signal:AbortSignal):Promise<Blob>{
  return new Promise((resolve,reject)=>{
    if(signal.aborted||!stream.getAudioTracks().some(t=>t.readyState==='live')){reject(new Error('no-audio'));return;}
    const type=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(t=>MediaRecorder.isTypeSupported(t));
    if(!type){reject(new Error('unsupported'));return;}
    // Never pass the shared video track to the recorder.
    const recorder=new MediaRecorder(new MediaStream(stream.getAudioTracks()),{mimeType:type,audioBitsPerSecond:64000});
    const chunks:Blob[]=[];let settled=false,timer:ReturnType<typeof setTimeout>|undefined,watchdog:ReturnType<typeof setTimeout>|undefined;
    const finish=(error?:Error,blob?:Blob)=>{if(settled)return;settled=true;clearTimeout(timer);clearTimeout(watchdog);signal.removeEventListener('abort',cancel);recorder.ondataavailable=null;recorder.onerror=null;recorder.onstop=null;try{if(recorder.state!=='inactive')recorder.stop();}catch{}if(error)reject(error);else resolve(blob!);};
    const cancel=()=>finish(new Error('cancelled'));
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    recorder.onerror=()=>finish(new Error('recording'));
    recorder.onstop=()=>{const clip=new Blob(chunks,{type:type.split(';')[0]});if(clip.size<1024||clip.size>384*1024)finish(new Error('recording'));else finish(undefined,clip);};
    signal.addEventListener('abort',cancel,{once:true});
    try{recorder.start();timer=setTimeout(()=>{try{if(recorder.state!=='inactive')recorder.stop();}catch{finish(new Error('recording'));}},CLIP_MS);watchdog=setTimeout(()=>finish(new Error('recording')),CLIP_MS+5000);}catch{finish(new Error('recording'));}
  });
}
