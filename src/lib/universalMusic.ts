/** Local-only metadata contract for native adapters. No media URLs or credentials. */
export const MUSIC_ACTIONS = ['play','pause','previous','next','stop'] as const;
export type UniversalMusicAction = typeof MUSIC_ACTIONS[number];
export function isUniversalMusicAction(value:unknown):value is UniversalMusicAction {
  return MUSIC_ACTIONS.some(action=>action===value);
}
export type UniversalMusicTrack = {
  source: string; sourceId?: string; artist: string; title: string; playing: boolean;
  album?: string; albumImage?: string; duration?: number; position?: number; actions?: UniversalMusicAction[];
};
export type UniversalMusicSource = {id:string; name:string; playing:boolean};
export type UniversalMusicSnapshot = { enabled: boolean; permission: boolean; track?: UniversalMusicTrack; sources?: UniversalMusicSource[]; unavailable?: boolean };
/** The native platform chooses the best active session, preferring the explicit source, then the previous source, only on equal priority. */
export type UniversalMusicSnapshotRequest = {preferredSourceId?:string;previousSourceId?:string};
export const EMPTY_MUSIC_SNAPSHOT: UniversalMusicSnapshot = {enabled:false,permission:false};
const text=(value:unknown,max=300)=>typeof value==='string'?value.trim().slice(0,max):'';
const seconds=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=Number.MAX_SAFE_INTEGER?value:undefined;
export function normalizeUniversalMusicSnapshot(value:unknown):UniversalMusicSnapshot {
  if(!value||typeof value!=='object')return {...EMPTY_MUSIC_SNAPSHOT,unavailable:true};
  const raw=value as Record<string,unknown>;
  const result:UniversalMusicSnapshot={enabled:raw.enabled===true,permission:raw.permission===true,unavailable:raw.unavailable===true};
  if(!result.enabled||!result.permission||result.unavailable)return result;
  if(Array.isArray(raw.sources)){
    const sources:UniversalMusicSource[]=[];
    const seen=new Set<string>();
    for(const entry of raw.sources.slice(0,128)){
      if(!entry||typeof entry!=='object')continue;
      const s=entry as Record<string,unknown>,id=text(s.id,256),name=text(s.name,120);
      if(!id||!name||seen.has(id))continue;
      seen.add(id);sources.push({id,name,playing:s.playing===true});
    }
    result.sources=sources;
  }
  if(!raw.track||typeof raw.track!=='object')return result;
  const t=raw.track as Record<string,unknown>;
  const source=text(t.source,120),sourceId=text(t.sourceId,256),title=text(t.title),artist=text(t.artist),album=text(t.album);
  if(!source||(!title&&t.playing!==true))return result;
  const cover=t.albumImage;
  const duration=seconds(t.duration),position=seconds(t.position);
  result.track={source,sourceId:sourceId||undefined,title,artist,playing:t.playing===true,album:album||undefined,
    albumImage:typeof cover==='string'&&cover.length<100000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(cover)?cover:undefined,
    duration:duration&&duration>0?duration:undefined,position:position!==undefined&&duration&&duration>0?Math.min(position,duration):position};
  if(sourceId&&Array.isArray(t.actions))result.track.actions=MUSIC_ACTIONS.filter(action=>(t.actions as unknown[]).includes(action));
  return result;
}
/** Only the currently displayed, authorized native session can receive a command. */
export function musicCommandTarget(snapshot:UniversalMusicSnapshot,action:unknown):string|undefined {
  if(!snapshot.enabled||!snapshot.permission||snapshot.unavailable||!isUniversalMusicAction(action))return undefined;
  const track=snapshot.track;
  return track?.sourceId&&track.actions?.includes(action)?track.sourceId:undefined;
}
