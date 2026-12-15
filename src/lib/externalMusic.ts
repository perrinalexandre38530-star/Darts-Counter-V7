export type MusicProvider = 'mss'|'youtube'|'deezer'|'plexamp'|'tidal';
export type ExternalMusicProvider = Exclude<MusicProvider,'mss'>;
export const MUSIC_PROVIDERS: MusicProvider[]=['mss','youtube','deezer','plexamp'];
export const MUSIC_PROVIDER_NAMES: Record<MusicProvider,string>={mss:'MSS',youtube:'YouTube Music',deezer:'Deezer',plexamp:'Plexamp',tidal:'TIDAL'};
export function parseMusicPlaylist(provider:ExternalMusicProvider,input:unknown):{url:string;embed:string}|null {
  if(typeof input!=='string')return null;
  try {
    const u=new URL(input.trim());if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
    const host=u.hostname.toLowerCase();
    if(provider==='youtube' && ['youtube.com','www.youtube.com','music.youtube.com','m.youtube.com','youtu.be'].includes(host)){
      const id=u.searchParams.get('list')||'';if(!/^[A-Za-z0-9_-]{2,150}$/.test(id))return null;
      return {url:`https://www.youtube.com/playlist?list=${id}`,embed:`https://www.youtube.com/embed/videoseries?list=${id}`};
    }
    if(provider==='plexamp'&&host==='app.plex.tv'&&u.pathname==='/desktop/'&&!u.search){
      const match=u.hash.match(/^#!\/server\/([a-zA-Z0-9_-]{1,128})\/details\?key=%2Fplaylists%2F(\d+)$/i);if(!match)return null;
      return {url:`https://app.plex.tv/desktop/#!/server/${match[1]}/details?key=%2Fplaylists%2F${match[2]}`,embed:''};
    }
    if(provider==='deezer'&&['deezer.com','www.deezer.com','widget.deezer.com'].includes(host)){
      const id=u.pathname.match(/^\/(?:[a-z]{2}\/|widget\/auto\/|widget\/dark\/|widget\/light\/)?playlist\/(\d{1,20})\/?$/)?.[1];if(!id)return null;
      return {url:`https://www.deezer.com/playlist/${id}`,embed:`https://widget.deezer.com/widget/dark/playlist/${id}`};
    }
  }catch{}
  return null;
}

/** Official watch page handoff; never transfers media or authorization tokens. */
export function youtubeWatchHandoff(playlist:unknown, videoId:unknown, seconds:unknown):string|null {
  const parsed=parseMusicPlaylist('youtube',playlist);
  if(!parsed)return null;
  if(typeof videoId!=='string'||!/^[A-Za-z0-9_-]{11}$/.test(videoId))return parsed.url;
  const watch=new URL('https://www.youtube.com/watch');
  watch.searchParams.set('v',videoId);
  watch.searchParams.set('list',new URL(parsed.url).searchParams.get('list')!);
  if(typeof seconds==='number'&&Number.isFinite(seconds)&&seconds>=1&&seconds<=Number.MAX_SAFE_INTEGER)watch.searchParams.set('t',`${Math.floor(seconds)}s`);
  return watch.href;
}

/** UI availability is independent of OAuth readiness. Account connection still uses its own authorization checks. */
export function isDirectMusicProviderEnabled(provider:MusicProvider, _youtubeReady=true):boolean {
  return provider==='mss'||provider==='plexamp'||provider==='youtube';
}
export function publicMusicSelection(provider:MusicProvider|null|undefined,youtubeReady=true):MusicProvider {
  return provider&&isDirectMusicProviderEnabled(provider,youtubeReady)?provider:'mss';
}
