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
// Inspect the same authorized audio locally; never route it to speakers.
// A missing/suspended Web Audio meter is not proof of silence.
function createAudioMeter(stream:MediaStream){
  let context:AudioContext|undefined,source:MediaStreamAudioSourceNode|undefined,analyser:AnalyserNode|undefined,timer:ReturnType<typeof setInterval>|undefined;
  let measured=0,peakRms=0;
  const close=()=>{if(timer!==undefined)clearInterval(timer);try{source?.disconnect();analyser?.disconnect();}catch{}if(context)void context.close().catch(()=>{});};
  try{
    if(typeof AudioContext!=='function')return {silent:()=>false,close};
    context=new AudioContext();source=context.createMediaStreamSource(stream);analyser=context.createAnalyser();analyser.fftSize=2048;source.connect(analyser);
    const data=new Float32Array(analyser.fftSize);
    const read=()=>{if(context?.state!=='running'||!analyser)return;try{analyser.getFloatTimeDomainData(data);let power=0;for(const value of data)power+=value*value;const rms=Math.sqrt(power/data.length);if(Number.isFinite(rms)){measured++;peakRms=Math.max(peakRms,rms);}}catch{}};
    if(context.state==='suspended')void context.resume().catch(()=>{});
    timer=setInterval(read,100);
  }catch{close();}
  // Require sustained measurement, not a single silent buffer. Threshold -60 dBFS.
  return {silent:()=>measured>=20&&peakRms<0.001,close};
}
export function recordAudioClip(stream:MediaStream,signal:AbortSignal):Promise<Blob>{
  return new Promise((resolve,reject)=>{
    if(signal.aborted||!stream.getAudioTracks().some(t=>t.readyState==='live')){reject(new Error('no-audio'));return;}
    const type=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(t=>MediaRecorder.isTypeSupported(t));
    if(!type){reject(new Error('unsupported'));return;}
    // Never pass the shared video track to the recorder.
    const audioStream=new MediaStream(stream.getAudioTracks());
    const recorder=new MediaRecorder(audioStream,{mimeType:type,audioBitsPerSecond:64000});
    const meter=createAudioMeter(audioStream);
    const chunks:Blob[]=[];let settled=false,timer:ReturnType<typeof setTimeout>|undefined,watchdog:ReturnType<typeof setTimeout>|undefined;
    const finish=(error?:Error,blob?:Blob)=>{if(settled)return;settled=true;meter.close();clearTimeout(timer);clearTimeout(watchdog);signal.removeEventListener('abort',cancel);recorder.ondataavailable=null;recorder.onerror=null;recorder.onstop=null;try{if(recorder.state!=='inactive')recorder.stop();}catch{}if(error)reject(error);else resolve(blob!);};
    const cancel=()=>finish(new Error('cancelled'));
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    recorder.onerror=()=>finish(new Error('recording'));
    recorder.onstop=()=>{const clip=new Blob(chunks,{type:type.split(';')[0]});if(meter.silent())finish(new Error('silence'));else if(clip.size<1024||clip.size>384*1024)finish(new Error('recording'));else finish(undefined,clip);};
    signal.addEventListener('abort',cancel,{once:true});
    try{recorder.start();timer=setTimeout(()=>{try{if(recorder.state!=='inactive')recorder.stop();}catch{finish(new Error('recording'));}},CLIP_MS);watchdog=setTimeout(()=>finish(new Error('recording')),CLIP_MS+5000);}catch{finish(new Error('recording'));}
  });
}
