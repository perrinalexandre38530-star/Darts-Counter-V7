import { plexGrant, plexLibrary, plexTracks, plexHomeProfiles, plexSwitchProfile, type PlexHomeProfile, type PlexSource } from './plexMusic';
export type AccountProvider = 'youtube' | 'spotify' | 'plexamp' | 'tidal';
export type AccountPlaylist = { id: string; name: string; url: string; image?: string };
export type MusicAccount = { name: string; playlists: AccountPlaylist[]; expiresAt: number; warning?: string; diagnostics?: string[]; profiles?: PlexHomeProfile[]; activeProfile?: string };
type Grant = { accessToken: string; expiresAt: number; refreshToken?: string };
const env = (import.meta.env ?? {}) as Record<string, string | undefined>;
const builtInIds={youtube:(env.VITE_MUSIC_YOUTUBE_CLIENT_ID||'').trim(),spotify:(env.VITE_MUSIC_SPOTIFY_CLIENT_ID||'').trim(),tidal:(env.VITE_MUSIC_TIDAL_CLIENT_ID||'').trim()};
type OAuthProvider='youtube'|'spotify'|'tidal';
function localClientId(provider:OAuthProvider){try{return localStorage.getItem('mss.music.client-id.'+provider)||'';}catch{return '';}}
const temporaryIds:Partial<Record<OAuthProvider,string>>={};
export const accountClientIds={get youtube(){return builtInIds.youtube||temporaryIds.youtube||localClientId('youtube');},get spotify(){return builtInIds.spotify||temporaryIds.spotify||localClientId('spotify');},get tidal(){return builtInIds.tidal||temporaryIds.tidal||localClientId('tidal');},plexamp:'plex-pin'};
export function configureMusicClientId(provider:OAuthProvider,value:string){
  const id=value.trim();if(builtInIds[provider])throw new Error('Cet identifiant est déjà configuré dans MSS.');
  if(provider==='youtube'?!/^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(id):provider==='spotify'?!/^[a-fA-F0-9]{32}$/.test(id):!/^[a-zA-Z0-9_-]{16,128}$/.test(id))throw new Error('Client ID public invalide. Ne saisis pas de secret.');
  temporaryIds[provider]=id;try{localStorage.setItem('mss.music.client-id.'+provider,id);}catch{}emit();
}
export function resetMusicClientId(provider:OAuthProvider){delete temporaryIds[provider];try{localStorage.removeItem('mss.music.client-id.'+provider);}catch{}emit();}
export function isMusicClientIdBuiltIn(provider:OAuthProvider){return !!builtInIds[provider];}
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
const pkceServices = { spotify:{name:'Spotify',authorize:'https://accounts.spotify.com/authorize',token:'https://accounts.spotify.com/api/token',scope:'user-read-private playlist-read-private playlist-read-collaborative'}, tidal:{name:'TIDAL',authorize:'https://login.tidal.com/authorize',token:'https://auth.tidal.com/v1/oauth2/token',scope:'user.read collection.read playlists.read'} } as const;
async function pkceGrant(provider:'spotify'|'tidal'): Promise<Grant> {
  const service=pkceServices[provider];
  const clientId=accountClientIds[provider];
  if(!clientId)throw new Error('Client ID public manquant.');
  const popup = window.open('about:blank', 'mss_music_'+provider, 'popup,width=520,height=720');
  if (!popup) throw new Error('Autorise les fenêtres de connexion.');
  const state = 'mss_music_' + hex(), verifier = hex() + hex().slice(0, 32), redirect = location.origin + '/music-oauth.html';
  try {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    const challenge = btoa(String.fromCharCode(...hash)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const code = await new Promise<string>((resolve, reject) => {
      const channel = new BroadcastChannel(state);
      let timeout = 0;
      const finish = (error?: Error, code?: string) => { clearTimeout(timeout); channel.close(); error ? reject(error) : resolve(code!); };
      timeout = window.setTimeout(() => finish(new Error(`Connexion ${service.name} expirée.`)), 180000);
      channel.onmessage = e => { if (e.data?.state !== state) return; e.data.code ? finish(undefined, String(e.data.code)) : finish(new Error(`Autorisation ${service.name} refusée.`)); };
      const params = new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: redirect, scope: service.scope, state, code_challenge_method: 'S256', code_challenge: challenge, ...(provider==='spotify'?{show_dialog:'true'}:{}) });
      try { popup.location.href = service.authorize+'?' + params; } catch { finish(new Error(`Impossible d’ouvrir ${service.name}.`)); }
    });
    return grantFrom(await json(service.token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirect, client_id: clientId, code_verifier: verifier }) }));
  } finally { try { popup.close(); } catch {} }
}
export async function spotifyToken() { return (await pkceGrant('spotify')).accessToken; }
export async function listAccountPlaylists(provider: AccountProvider, token: string): Promise<AccountPlaylist[]> {
  if(provider==='plexamp')return (await plexLibrary(token)).playlists;
  if(provider==='tidal')return (await tidalLibrary(token)).playlists;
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
const tidalApi='https://openapi.tidal.com/v2/';
const tidalId=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
async function tidalJson(url:URL,token:string){
  if(url.origin!=='https://openapi.tidal.com'||!url.pathname.startsWith('/v2/')||url.username||url.password)throw new Error('URL API TIDAL invalide.');
  return json(url.href,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.api+json'},redirect:'error'});
}
async function tidalPages(path:string,params:Record<string,string>,token:string){
  let url=new URL(path,tidalApi);Object.entries(params).forEach(([k,v])=>url.searchParams.set(k,v));
  const resources:any[]=[];const visited=new Set<string>();
  for(let page=0;page<100;page++){
    if(visited.has(url.href))throw new Error('Pagination TIDAL répétée.');visited.add(url.href);
    const body=await tidalJson(url,token);
    if(!Array.isArray(body.data))throw new Error('Bibliothèque TIDAL : réponse inattendue.');
    const included=new Map<string,any>((body.included||[]).map((r:any)=>[r.type+':'+r.id,r]));
    resources.push(...body.data.map((r:any)=>included.get(r.type+':'+r.id)||r));
    const next=typeof body.links?.next==='string'?body.links.next:body.links?.next?.href;
    if(!next)return resources;
    url=new URL(next,url);
    if(url.pathname.startsWith('/userCollection')||url.pathname==='/playlists')url=new URL('/v2'+url.pathname+url.search,url.origin);
  }
  throw new Error('Bibliothèque TIDAL : limite de pagination atteinte.');
}
async function tidalLibrary(token:string):Promise<{name:string;playlists:AccountPlaylist[];warning?:string}>{
  const profile=(await tidalJson(new URL('users/me',tidalApi),token)).data;
  if(!profile?.id)throw new Error('Profil TIDAL inaccessible.');
  const country=String(profile.attributes?.country||profile.attributes?.countryCode||'').toUpperCase();
  const region:Record<string,string>=/^[A-Z]{2}$/.test(country)?{countryCode:country}:{};
  const id=encodeURIComponent(String(profile.id));
  const sources=await Promise.allSettled([
    tidalPages('playlists',{'filter[r.owners.id]':String(profile.id),...region},token),
    tidalPages('userCollectionPlaylists/'+id+'/relationships/items',{include:'items'},token)
  ]);
  const result=new Map<string,AccountPlaylist>();const pending=new Set<string>();const warnings:string[]=[];
  for(const [i,source] of sources.entries()){
    if(source.status==='rejected'){warnings.push((i===0?'Playlists créées':'Playlists favorites')+' : '+(source.reason instanceof Error?source.reason.message:'accès indisponible'));continue;}
    for(const r of source.value){const id=String(r?.id||'');if(r?.type!=='playlists'||!tidalId.test(id))continue;
      if(!r.attributes?.name){pending.add(id);continue;}
      result.set(id,{id,name:String(r.attributes.name),url:'https://tidal.com/browse/playlist/'+id});
    }
  }
  for(const id of result.keys())pending.delete(id);
  const unresolved=[...pending];
  for(let i=0;i<unresolved.length;i+=20){try{const items=await tidalPages('playlists',{'filter[id]':unresolved.slice(i,i+20).join(','),...region},token);for(const r of items){const id=String(r?.id||'');if(r.type==='playlists'&&tidalId.test(id)&&r.attributes?.name&&pending.has(id)){result.set(id,{id,name:String(r.attributes.name),url:'https://tidal.com/browse/playlist/'+id});pending.delete(id);}}}catch{warnings.push('Certaines playlists favorites ne sont pas accessibles.');}}
  if(pending.size)warnings.push(`${pending.size} playlist(s) sans détail accessible.`);
  return {name:String(profile.attributes?.username||profile.attributes?.name||'TIDAL · '+profile.id),playlists:[...result.values()],warning:warnings.join(' · ')||undefined};
}
// Credentials stay in memory, never in preferences, backups, URLs or browser storage.
const sessions = new Map<AccountProvider, { grant: Grant; account: MusicAccount; sources?: PlexSource[]; rootGrant?: Grant }>();
const revisions = new Map<AccountProvider, number>();
const subscribers = new Set<() => void>();
let owner: string | null = null;
function emit() { subscribers.forEach(fn => fn()); }
export function subscribeMusicAccounts(fn: () => void) { subscribers.add(fn); return () => { subscribers.delete(fn); }; }
export function setMusicAccountOwner(next: string | null) {
  if (next === owner) return;
  owner = next;
  for (const p of ['youtube', 'spotify', 'plexamp', 'tidal'] as const) revisions.set(p, (revisions.get(p) || 0) + 1);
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
  else if ((provider === 'spotify'||provider==='tidal') && previous?.refreshToken) {
    grant = grantFrom(await json(pkceServices[provider].token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: previous.refreshToken, client_id: accountClientIds[provider] }) }), previous);
  } else grant = await (provider === 'youtube' ? youtubeGrant() : provider === 'plexamp' ? plexGrant() : pkceGrant(provider));
  if(provider==='plexamp'){
    const existing=refresh?sessions.get(provider):undefined;
    const rootGrant=existing?.rootGrant||grant;
    const profileList=await plexHomeProfiles(rootGrant.accessToken).then(profiles=>({profiles,profileWarning:undefined as string|undefined})).catch(()=>({profiles:existing?.account.profiles||[],profileWarning:'Profils Plex Home indisponibles. Le compte connecté reste utilisable.'}));
    const plex=await plexLibrary(grant.accessToken).catch(()=>({name:existing?.account.name||'Plex',playlists:[] as AccountPlaylist[],sources:[] as PlexSource[],diagnostics:[] as string[],warning:'Compte Plex autorisé, mais la bibliothèque ne répond pas. Actualise ou change de profil.'}));
    if(owner!==accountOwner||revisions.get(provider)!==revision)throw new Error('Connexion annulée.');
    const account:MusicAccount={name:existing?.account.activeProfile?existing.account.name:plex.name,playlists:plex.playlists,expiresAt:grant.expiresAt,warning:[plex.warning,profileList.profileWarning].filter(Boolean).join(' ')||undefined,diagnostics:plex.diagnostics,profiles:profileList.profiles,activeProfile:existing?.account.activeProfile||undefined};
    sessions.set(provider,{grant,rootGrant,account,sources:plex.sources});emit();return account;
  }
  if(provider==='tidal'){
    const library=await tidalLibrary(grant.accessToken);
    if(owner!==accountOwner||revisions.get(provider)!==revision)throw new Error('Connexion annulée.');
    const account:MusicAccount={...library,expiresAt:grant.expiresAt};
    sessions.set(provider,{grant,account});emit();return account;
  }
  const [name, playlists] = await Promise.all([accountName(provider, grant.accessToken), listAccountPlaylists(provider, grant.accessToken)]);
  if (owner !== accountOwner || revisions.get(provider) !== revision) throw new Error('Connexion annulée.');
  const account = { name, playlists, expiresAt: grant.expiresAt };
  sessions.set(provider, { grant, account }); emit(); return account;
}
export async function switchPlexMusicProfile(accountOwner:string|null,id:string,pin:string){
  const provider='plexamp',existing=owner===accountOwner?sessions.get(provider):undefined;
  if(!existing?.rootGrant)throw new Error('Reconnecte ton compte Plex.');
  const profile=existing.account.profiles?.find(p=>p.id===id);if(!profile)throw new Error('Profil Plex inconnu.');
  const revision=(revisions.get(provider)||0)+1;revisions.set(provider,revision);
  const token=await plexSwitchProfile(existing.rootGrant.accessToken,profile,pin);
  const grant={accessToken:token,expiresAt:Number.MAX_SAFE_INTEGER};
  const plex=await plexLibrary(token).catch(()=>({name:profile.name,playlists:[] as AccountPlaylist[],sources:[] as PlexSource[],diagnostics:[] as string[],warning:'Profil autorisé, mais bibliothèque inaccessible. Actualise pour réessayer.'}));
  if(owner!==accountOwner||revisions.get(provider)!==revision)throw new Error('Connexion annulée.');
  const account:MusicAccount={name:profile.name,playlists:plex.playlists,expiresAt:grant.expiresAt,profiles:existing.account.profiles,activeProfile:profile.id,warning:plex.warning,diagnostics:plex.diagnostics};
  sessions.set(provider,{grant,rootGrant:existing.rootGrant,account,sources:plex.sources});emit();return account;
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
