import {MSS_DESKTOP_ORIGIN} from './desktopRuntime';
import {normalizeUniversalMusicSnapshot,isUniversalMusicAction,type UniversalMusicAction,type UniversalMusicSnapshot} from './universalMusic';
type Host={location?:{origin?:string};__TAURI__?:{core?:{invoke?:(cmd:string,args?:Record<string,unknown>)=>Promise<unknown>}}};
const defaultHost=()=>typeof window==='undefined'?undefined:window as unknown as Host;
async function request(command:'desktop_music_snapshot'|'desktop_music_set_enabled'|'desktop_music_command',args:Record<string,unknown>,host=defaultHost()):Promise<unknown>{
  if(host?.location?.origin!==MSS_DESKTOP_ORIGIN||typeof host.__TAURI__?.core?.invoke!=='function')throw new Error('Desktop music unavailable');
  const invoke=host.__TAURI__.core.invoke;
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{return await Promise.race([invoke(command,args),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('Desktop music timeout')),8000);})]);}
  finally{if(timer!==undefined)clearTimeout(timer);}
}
export async function readDesktopMusic(preferredSourceId='',host=defaultHost(),previousSourceId=''):Promise<UniversalMusicSnapshot>{
  return normalizeUniversalMusicSnapshot(await request('desktop_music_snapshot',{preferredSourceId:preferredSourceId.slice(0,256),previousSourceId:previousSourceId.slice(0,256)},host));
}
export async function setDesktopMusicEnabled(enabled:boolean,host=defaultHost()):Promise<void>{await request('desktop_music_set_enabled',{enabled:enabled===true},host);}

export async function sendDesktopMusicCommand(sourceId:string,action:UniversalMusicAction,host=defaultHost()):Promise<void>{
  if(!sourceId||sourceId.length>256||!isUniversalMusicAction(action))throw new Error('Invalid music command');
  const accepted=await request('desktop_music_command',{sourceId,action},host);
  if(accepted!==true)throw new Error('Music command rejected');
}
