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
  let measured=0,peakRms=0,closed=false;
  const close=()=>{if(closed)return;closed=true;if(timer!==undefined)clearInterval(timer);try{source?.disconnect();analyser?.disconnect();}catch{}if(context)void context.close().catch(()=>{});};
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
// AudD standard accepts WAV, OGG and M4A. Chrome's WebM/Opus container
// is not a documented standard-endpoint format. Decode locally to mono PCM16.
export function encodeRecognitionWav(buffer:AudioBuffer):Blob{
  const rate=16000;
  if(buffer.sampleRate!==rate||buffer.numberOfChannels<1)throw new Error('recording');
  const count=Math.min(buffer.length,rate*10);
  if(count<rate*3)throw new Error('recording');
  const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
  const bytes=new ArrayBuffer(44+count*2),view=new DataView(bytes);
  const str=(offset:number,value:string)=>{for(let i=0;i<value.length;i++)view.setUint8(offset+i,value.charCodeAt(i));};
  str(0,'RIFF');view.setUint32(4,36+count*2,true);str(8,'WAVE');str(12,'fmt ');view.setUint32(16,16,true);
  view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);
  str(36,'data');view.setUint32(40,count*2,true);
  for(let i=0;i<count;i++){let sum=0;for(const channel of channels)sum+=channel[i]||0;const v=Math.max(-1,Math.min(1,sum/channels.length));view.setInt16(44+i*2,Math.round(v<0?v*32768:v*32767),true);}
  return new Blob([bytes],{type:'audio/wav'});
}
async function standardAudioClip(clip:Blob):Promise<Blob>{
  if(clip.type!=='audio/webm')return clip;
  if(typeof OfflineAudioContext!=='function')throw new Error('recording');
  const decoder=new OfflineAudioContext(1,1,16000);
  const decoded=await decoder.decodeAudioData(await clip.arrayBuffer());
  return encodeRecognitionWav(decoded);
}
export function recordAudioClip(stream:MediaStream,signal:AbortSignal):Promise<Blob>{
  return new Promise((resolve,reject)=>{
    if(signal.aborted||!stream.getAudioTracks().some(t=>t.readyState==='live')){reject(new Error('no-audio'));return;}
    const type=['audio/ogg;codecs=opus','audio/webm;codecs=opus','audio/mp4'].find(t=>MediaRecorder.isTypeSupported(t));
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
    recorder.onstop=()=>{const clip=new Blob(chunks,{type:type.split(';')[0]});if(meter.silent())finish(new Error('silence'));else if(clip.size<1024||clip.size>384*1024)finish(new Error('recording'));else {meter.close();void standardAudioClip(clip).then(wav=>{if(signal.aborted)finish(new Error('cancelled'));else finish(undefined,wav);}).catch(()=>finish(new Error('recording')));}};
    signal.addEventListener('abort',cancel,{once:true});
    try{recorder.start();timer=setTimeout(()=>{try{if(recorder.state!=='inactive')recorder.stop();}catch{finish(new Error('recording'));}},CLIP_MS);watchdog=setTimeout(()=>finish(new Error('recording')),CLIP_MS+5000);}catch{finish(new Error('recording'));}
  });
}
