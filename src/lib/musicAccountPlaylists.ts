import { plexGrant, plexLibrary, plexTracks, type PlexSource } from './plexMusic';
export type AccountProvider = 'youtube' | 'spotify' | 'plexamp';
export type AccountPlaylist = { id: string; name: string; url: string; image?: string };
export type MusicAccount = { name: string; playlists: AccountPlaylist[]; expiresAt: number; warning?: string };
type Grant = { accessToken: string; expiresAt: number; refreshToken?: string };
const env = (import.meta.env ?? {}) as Record<string, string | undefined>;
export const accountClientIds = { youtube: env.VITE_MUSIC_YOUTUBE_CLIENT_ID || '', spotify: env.VITE_MUSIC_SPOTIFY_CLIENT_ID || '', plexamp: 'plex-pin' };
const hex = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), x => x.toString(16).padStart(2, '0')).join('');
async function json(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(`Service musical : HTTP ${response.status}`);
  return response.json();
}
const grantFrom = (r: any, previous?: Grant): Grant => {
  if (!r.access_token) throw new Error('Autorisation musicale non reçue.');
  return { accessToken: String(r.access_token), expiresAt: Date.now() + Math.max(0, Number(r.expires_in) || 3600) * 1000, refreshToken: r.refresh_token || previous?.refreshToken };
};
let gisLoad: Promise<void> | undefined;
export function loadYouTubeIdentity() {
  if ((window as any).google?.accounts?.oauth2) return Promise.resolve();
  return gisLoad ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => resolve(); s.onerror = () => { gisLoad = undefined; s.remove(); reject(new Error('Google Identity inaccessible.')); };
    document.head.appendChild(s);
  });
}
function youtubeGrant(): Promise<Grant> {
  return new Promise((resolve, reject) => {
    const oauth = (window as any).google?.accounts?.oauth2;
    if (!oauth) { reject(new Error('Google Identity pas encore chargé. Réessaie.')); return; }
    const client = oauth.initTokenClient({ client_id: accountClientIds.youtube, scope: 'https://www.googleapis.com/auth/youtube.readonly', callback: (r: any) => { try { resolve(grantFrom(r)); } catch (e) { reject(e); } }, error_callback: () => reject(new Error('Fenêtre Google fermée ou bloquée.')) });
    client.requestAccessToken({ prompt: 'select_account' });
  });
}
export async function youtubeToken() { return (await youtubeGrant()).accessToken; }
async function spotifyGrant(): Promise<Grant> {
  const popup = window.open('about:blank', 'mss_music_spotify', 'popup,width=520,height=720');
  if (!popup) throw new Error('Autorise les fenêtres de connexion.');
  const state = 'mss_music_' + hex(), verifier = hex() + hex().slice(0, 32), redirect = location.origin + '/music-oauth.html';
  try {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    const challenge = btoa(String.fromCharCode(...hash)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const code = await new Promise<string>((resolve, reject) => {
      const channel = new BroadcastChannel(state);
      let timeout = 0;
      const finish = (error?: Error, code?: string) => { clearTimeout(timeout); channel.close(); error ? reject(error) : resolve(code!); };
      timeout = window.setTimeout(() => finish(new Error('Connexion Spotify expirée.')), 180000);
      channel.onmessage = e => { if (e.data?.state !== state) return; e.data.code ? finish(undefined, String(e.data.code)) : finish(new Error('Autorisation Spotify refusée.')); };
      const params = new URLSearchParams({ client_id: accountClientIds.spotify, response_type: 'code', redirect_uri: redirect, scope: 'user-read-private playlist-read-private playlist-read-collaborative', state, code_challenge_method: 'S256', code_challenge: challenge, show_dialog: 'true' });
      try { popup.location.href = 'https://accounts.spotify.com/authorize?' + params; } catch { finish(new Error('Impossible d’ouvrir Spotify.')); }
    });
    return grantFrom(await json('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirect, client_id: accountClientIds.spotify, code_verifier: verifier }) }));
  } finally { try { popup.close(); } catch {} }
}
export async function spotifyToken() { return (await spotifyGrant()).accessToken; }
export async function listAccountPlaylists(provider: AccountProvider, token: string): Promise<AccountPlaylist[]> {
  if(provider==='plexamp')return (await plexLibrary(token)).playlists;
  const result: AccountPlaylist[] = []; let page = '', offset = 0;
  for (let i = 0; i < 100; i++) {
    const url = provider === 'youtube' ? 'https://www.googleapis.com/youtube/v3/playlists?' + new URLSearchParams({ part: 'snippet', mine: 'true', maxResults: '50', ...(page ? { pageToken: page } : {}) }) : 'https://api.spotify.com/v1/me/playlists?' + new URLSearchParams({ limit: '50', offset: String(offset) });
    const body = await json(url, { headers: { Authorization: 'Bearer ' + token } });
    for (const item of body.items || []) {
      const id = String(item?.id || '');
      if (provider === 'youtube' && /^[\w-]{2,150}$/.test(id)) result.push({ id, name: String(item.snippet?.title || id), url: 'https://www.youtube.com/playlist?list=' + id, image: item.snippet?.thumbnails?.medium?.url });
      if (provider === 'spotify' && /^[a-zA-Z0-9]{22}$/.test(id)) result.push({ id, name: String(item.name || id), url: 'https://open.spotify.com/playlist/' + id, image: item.images?.[0]?.url });
    }
    if (provider === 'youtube') { page = body.nextPageToken || ''; if (!page) break; }
    else { if (!body.next || !body.items?.length) break; offset += body.items.length; }
  }
  return [...new Map(result.map(p => [p.id, p])).values()];
}
// Credentials stay in memory, never in preferences, backups, URLs or browser storage.
const sessions = new Map<AccountProvider, { grant: Grant; account: MusicAccount; sources?: PlexSource[] }>();
const revisions = new Map<AccountProvider, number>();
const subscribers = new Set<() => void>();
let owner: string | null = null;
function emit() { subscribers.forEach(fn => fn()); }
export function subscribeMusicAccounts(fn: () => void) { subscribers.add(fn); return () => { subscribers.delete(fn); }; }
export function setMusicAccountOwner(next: string | null) {
  if (next === owner) return;
  owner = next;
  for (const p of ['youtube', 'spotify', 'plexamp'] as const) revisions.set(p, (revisions.get(p) || 0) + 1);
  sessions.clear(); emit();
}
export function getMusicAccount(provider: AccountProvider, accountOwner: string | null): MusicAccount | null {
  return owner === accountOwner ? sessions.get(provider)?.account || null : null;
}
async function accountName(provider: AccountProvider, token: string) {
  const headers = { Authorization: 'Bearer ' + token };
  if (provider === 'youtube') {
    const data = await json('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', { headers });
    return String(data.items?.[0]?.snippet?.title || 'YouTube');
  }
  const data = await json('https://api.spotify.com/v1/me', { headers });
  return String(data.display_name || data.id || 'Spotify');
}
export async function connectMusicAccount(provider: AccountProvider, accountOwner: string | null, refresh = false) {
  setMusicAccountOwner(accountOwner);
  const revision = (revisions.get(provider) || 0) + 1; revisions.set(provider, revision);
  const previous = refresh ? sessions.get(provider)?.grant : undefined;
  let grant: Grant;
  if (previous && previous.expiresAt > Date.now() + 30000) grant = previous;
  else if (provider === 'spotify' && previous?.refreshToken) {
    grant = grantFrom(await json('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: previous.refreshToken, client_id: accountClientIds.spotify }) }), previous);
  } else grant = await (provider === 'youtube' ? youtubeGrant() : provider === 'plexamp' ? plexGrant() : spotifyGrant());
  const plex = provider === 'plexamp' ? await plexLibrary(grant.accessToken) : undefined;
  const [name, playlists] = plex ? [plex.name, plex.playlists] as const : await Promise.all([accountName(provider, grant.accessToken), listAccountPlaylists(provider, grant.accessToken)]);
  if (owner !== accountOwner || revisions.get(provider) !== revision) throw new Error('Connexion annulée.');
  const account = { name, playlists, expiresAt: grant.expiresAt, warning: plex?.warning };
  sessions.set(provider, { grant, account, sources: plex?.sources }); emit(); return account;
}
export function disconnectMusicAccount(provider: AccountProvider, accountOwner: string | null) {
  if (owner !== accountOwner) return;
  const grant = sessions.get(provider)?.grant;
  revisions.set(provider, (revisions.get(provider) || 0) + 1); sessions.delete(provider); emit();
  if (provider === 'youtube' && grant) { try { (window as any).google?.accounts?.oauth2?.revoke(grant.accessToken, () => {}); } catch {} }
}

export async function getPlexPlayback(accountOwner:string|null,url:string,signal:AbortSignal) {
  const session=owner===accountOwner?sessions.get('plexamp'):undefined;
  const playlist=session?.account.playlists.find(p=>p.url===url);
  if(!session||!playlist)throw new Error('Reconnecte ton compte Plex et sélectionne une playlist.');
  const [server,id]=playlist.id.split(':');const source=session.sources?.find(s=>s.id===server);
  if(!source||!id)throw new Error('Serveur Plex indisponible.');
  const tracks=await plexTracks(source,id,signal);
  if(owner!==accountOwner||sessions.get('plexamp')!==session)throw new Error('Session Plex modifiée.');
  return {source,tracks};
}
