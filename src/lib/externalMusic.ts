export type MusicProvider = 'mss'|'youtube'|'spotify'|'deezer'|'plexamp'|'tidal';
export type ExternalMusicProvider = Exclude<MusicProvider,'mss'>;
export const MUSIC_PROVIDERS: MusicProvider[]=['mss','youtube','spotify','deezer','plexamp','tidal'];
export const MUSIC_PROVIDER_NAMES: Record<MusicProvider,string>={mss:'MSS',youtube:'YouTube Music',spotify:'Spotify',deezer:'Deezer',plexamp:'Plexamp',tidal:'TIDAL'};
export function parseMusicPlaylist(provider:ExternalMusicProvider,input:unknown):{url:string;embed:string}|null {
  if(typeof input!=='string')return null;
  try {
    const u=new URL(input.trim());if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
    const host=u.hostname.toLowerCase();
    if(provider==='youtube' && ['youtube.com','www.youtube.com','music.youtube.com','m.youtube.com','youtu.be'].includes(host)){
      const id=u.searchParams.get('list')||'';if(!/^[A-Za-z0-9_-]{2,150}$/.test(id))return null;
      return {url:`https://www.youtube.com/playlist?list=${id}`,embed:`https://www.youtube.com/embed/videoseries?list=${id}`};
    }
    if(provider==='spotify'&&host==='open.spotify.com'){
      const id=u.pathname.match(/^\/(?:intl-[a-z]+\/)?(?:embed\/)?playlist\/([A-Za-z0-9]{22})\/?$/)?.[1];if(!id)return null;
      return {url:`https://open.spotify.com/playlist/${id}`,embed:`https://open.spotify.com/embed/playlist/${id}`};
    }
    if(provider==='plexamp'&&host==='app.plex.tv'&&u.pathname==='/desktop/'&&!u.search){
      const match=u.hash.match(/^#!\/server\/([a-zA-Z0-9_-]{1,128})\/details\?key=%2Fplaylists%2F(\d+)$/i);if(!match)return null;
      return {url:`https://app.plex.tv/desktop/#!/server/${match[1]}/details?key=%2Fplaylists%2F${match[2]}`,embed:''};
    }
    if(provider==='tidal'&&['tidal.com','www.tidal.com','listen.tidal.com','embed.tidal.com'].includes(host)){
      const id=u.pathname.match(/^\/(?:browse\/)?playlists?\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\/?$/i)?.[1];if(!id)return null;
      return {url:`https://tidal.com/browse/playlist/${id}`,embed:`https://embed.tidal.com/playlists/${id}`};
    }
    if(provider==='deezer'&&['deezer.com','www.deezer.com','widget.deezer.com'].includes(host)){
      const id=u.pathname.match(/^\/(?:[a-z]{2}\/|widget\/auto\/|widget\/dark\/|widget\/light\/)?playlist\/(\d{1,20})\/?$/)?.[1];if(!id)return null;
      return {url:`https://www.deezer.com/playlist/${id}`,embed:`https://widget.deezer.com/widget/dark/playlist/${id}`};
    }
  }catch{}
  return null;
}
