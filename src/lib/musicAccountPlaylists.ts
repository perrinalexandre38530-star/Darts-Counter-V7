import { rememberMusicAccount, forgetMusicAccount } from './musicAccountMemory.ts';
import { plexGrant, plexLibrary, plexTracks, plexArtworkBlob, plexHomeProfiles, plexSwitchProfile, type PlexHomeProfile, type PlexSource, type PlexServerInfo } from './plexMusic';
export type AccountProvider = 'youtube' | 'plexamp' | 'tidal';
export type AccountPlaylist = { id: string; name: string; url: string; image?: string; serverId?: string; smart?: boolean; trackCount?: number; artworkKey?: string };
export type MusicAccount = { name: string; playlists: AccountPlaylist[]; expiresAt: number; warning?: string; diagnostics?: string[]; profiles?: PlexHomeProfile[]; activeProfile?: string; servers?: PlexServerInfo[] };
type Grant = { accessToken: string; expiresAt: number; refreshToken?: string };
const env = (import.meta.env ?? {}) as Record<string, string | boolean | undefined>;
type OAuthProvider='youtube'|'tidal';
const oauthProviders = ['youtube','tidal'] as const;
const validId = (provider:OAuthProvider,id:string) => provider==='youtube'?/^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(id):/^[a-zA-Z0-9_-]{16,128}$/.test(id);
// Local developer testing is explicit and unavailable in a production browser.
const localTest = import.meta.env === undefined || (env.DEV===true && env.VITE_MUSIC_DEV_TEST==='true');
const temporaryIds:Partial<Record<OAuthProvider,string>>={};
let runtimeIds:Partial<Record<OAuthProvider,string>>={};
type ConfigIssue='approval_pending'|'pilot_sign_in'|'pilot_only'|'pilot_session_invalid'|'pilot_auth_unavailable'|'configuration_missing';
let runtimeIssues:Partial<Record<OAuthProvider,ConfigIssue>>={};
export function getMusicProviderConfigIssue(provider:OAuthProvider){return runtimeIssues[provider];}
export function musicOAuthPreviewNeedsOfficial(origin:string){
  const official=['https://multisports-api.fr','https://multisports-scoring.pages.dev'];
  return !official.includes(origin) && !(env.DEV===true && String(env.VITE_MUSIC_DEV_OAUTH_ORIGIN||'').trim()===origin);
}
let configState:'idle'|'loading'|'ready'|'error'='idle';
let configRequest:Promise<void>|undefined;
let configRevision=0;
// The auth token is held only in memory to distinguish anonymous/verified requests.
let configAuthToken:string|undefined;
let configAbort:AbortController|undefined;
let configFailure:'network'|'response'|undefined;
let pilotDiagnostic:string|undefined;
export function getMusicPilotDiagnostic(){return pilotDiagnostic;}
export function getMusicConfigFailure(){return configFailure;}
function devId(provider:OAuthProvider){const id=String(env['VITE_MUSIC_'+provider.toUpperCase()+'_CLIENT_ID']||'').trim();return localTest&&validId(provider,id)?id:'';}
export const accountClientIds={get youtube(){return runtimeIds.youtube||temporaryIds.youtube||devId('youtube');},get tidal(){return runtimeIds.tidal||temporaryIds.tidal||devId('tidal');},plexamp:'plex-pin'};
// Compatibility for automated tests only, or an explicitly enabled Vite development server.
export function configureMusicClientId(provider:OAuthProvider,value:string){
  if(!localTest)throw new Error('Configuration réservée au développeur MSS.');
  if(!oauthProviders.includes(provider))throw new Error('Service musical retiré.');
  const id=value.trim();if(!validId(provider,id))throw new Error('Client ID public invalide.');
  temporaryIds[provider]=id;emit();
}
export function resetMusicClientId(provider:OAuthProvider){if(!localTest)return;delete temporaryIds[provider];emit();}
export function isMusicClientIdBuiltIn(provider:OAuthProvider){return !!(runtimeIds[provider]||devId(provider));}
export function getMusicConfigState(){return configState;}
export function loadMusicConnectConfig(accountOwner:string|null, mssToken?:string, retry=false):Promise<void>{
  if(owner!==accountOwner)return Promise.resolve();
  const sameAuth=configAuthToken===mssToken;
  if(configRequest&&sameAuth)return configRequest;
  if(configState==='ready'&&sameAuth&&!retry)return Promise.resolve();
  configAbort?.abort();
  // A lost MSS session must not retain founder-only access. A normal token
  // rotation for the same owner is rechecked without dropping the music session.
  if(configAuthToken&&!mssToken){for(const p of oauthProviders){sessions.delete(p);revisions.set(p,(revisions.get(p)||0)+1);}runtimeIds={};scheduleExpiry();}
  configAuthToken=mssToken;
  const revision=++configRevision;
  configState='loading';configFailure=undefined;pilotDiagnostic=undefined;runtimeIssues={};emit();
  const controller=new AbortController();configAbort=controller;const timeout=setTimeout(()=>controller.abort(),8000);
  configRequest=(async()=>{
    try{
      const response=await fetch('/api/music/config',{cache:'no-store',credentials:'same-origin',redirect:'error',headers:mssToken?{Authorization:'Bearer '+mssToken}:{},signal:controller.signal});
      if(!response.ok)throw Object.assign(new Error('Music config unavailable'),{configResponse:true});
      const body=await response.json().catch(()=>null);if(body?.version!==1||!body.providers||typeof body.providers!=='object')throw Object.assign(new Error('Invalid music config'),{configResponse:true});
      if(owner!==accountOwner||revision!==configRevision)return;
      const ids:Partial<Record<OAuthProvider,string>>={};
      const issues:Partial<Record<OAuthProvider,ConfigIssue>>={};
      for(const p of oauthProviders){const entry=body.providers[p];if(entry?.status==='ready'&&typeof entry.clientId==='string'&&validId(p,entry.clientId))ids[p]=entry.clientId;else if(entry?.status==='pending'&&['approval_pending','pilot_sign_in','pilot_only','pilot_session_invalid','pilot_auth_unavailable','configuration_missing'].includes(entry.reason))issues[p]=entry.reason;else if(entry?.status==='ready')issues[p]='configuration_missing';}
      pilotDiagnostic=typeof body.pilotDiagnostic==='string' && /^(?:FOUNDER_ALLOWLIST_MISSING|SUPABASE_CONFIG_MISSING|(?:NAS|SUPABASE)_AUTH_(?:UNREACHABLE|HTTP_[1-5][0-9]{2}))$/.test(body.pilotDiagnostic) ? body.pilotDiagnostic : undefined;
      runtimeIssues=issues;
      for(const p of oauthProviders){if(runtimeIds[p]&&runtimeIds[p]!==ids[p]){sessions.delete(p);revisions.set(p,(revisions.get(p)||0)+1);}}
      runtimeIds=ids;configState='ready';scheduleExpiry();
    }catch(e){if(owner===accountOwner&&revision===configRevision){if(!sameAuth){for(const p of oauthProviders){sessions.delete(p);revisions.set(p,(revisions.get(p)||0)+1);}runtimeIds={};scheduleExpiry();}configState='error';configFailure=(e as {configResponse?:boolean})?.configResponse?'response':'network';}}
    finally{clearTimeout(timeout);if(revision===configRevision){configRequest=undefined;configAbort=undefined;emit();}}
  })();
  return configRequest;
}
// Do not trust or reuse legacy per-browser OAuth IDs in the public application.
try{if(typeof window!=='undefined')for(const p of [...oauthProviders,'spotify'])window.localStorage?.removeItem('mss.music.client-id.'+p);}catch{}
const hex = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), x => x.toString(16).padStart(2, '0')).join('');
async function json(url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, cache: 'no-store', redirect: 'error', credentials:'omit', referrerPolicy:'no-referrer',signal:init?.signal||AbortSignal.timeout(15000) });
  if (!response.ok) {
    const detail=response.status===401?' — autorisation expirée ou refusée':response.status===403?' — accès non autorisé par la plateforme':response.status===429?' — limite de requêtes, réessaie plus tard':'';
    throw Object.assign(new Error(`Service musical : HTTP ${response.status}${detail}`),{status:response.status});
  }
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
    const failed=()=>{clearTimeout(timer);gisLoad=undefined;s.remove();reject(new Error('Google Identity inaccessible.'));};
    const timer=setTimeout(failed,15000);
    s.onload=()=>{if(!(window as any).google?.accounts?.oauth2){failed();return;}clearTimeout(timer);resolve();};s.onerror=failed;
    document.head.appendChild(s);
  });
}
function youtubeGrant(): Promise<Grant> {
  return new Promise((resolve, reject) => {
    const oauth = (window as any).google?.accounts?.oauth2;
    if (!oauth || !accountClientIds.youtube) { reject(new Error('Connexion YouTube indisponible.')); return; }
    let done=false;
    const timeout=setTimeout(()=>finish(new Error('Connexion Google expirée.')),180000);
    function finish(error?:unknown,grant?:Grant){if(done)return;done=true;clearTimeout(timeout);error?reject(error):resolve(grant!);}
    try{
      const scope='https://www.googleapis.com/auth/youtube.readonly';
      const client=oauth.initTokenClient({client_id:accountClientIds.youtube,scope,include_granted_scopes:false,
        callback:(r:any)=>{try{if(typeof r.scope==='string'&&!r.scope.split(/\s+/).includes(scope))throw new Error('Autorisation YouTube refusée.');finish(undefined,grantFrom(r));}catch(e){finish(e);}},
        error_callback:()=>finish(new Error('Fenêtre Google fermée ou bloquée.'))});
      client.requestAccessToken({prompt:'select_account'});
    }catch(e){finish(e);}
  });
}
export async function youtubeToken() { return (await youtubeGrant()).accessToken; }
const pkceServices = { tidal:{name:'TIDAL',authorize:'https://login.tidal.com/authorize',token:'https://auth.tidal.com/v1/oauth2/token',scope:'user.read collection.read playlists.read'} } as const;
async function pkceGrant(provider:'tidal'): Promise<Grant> {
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
      let timeout = 0, finished=false;
      const finish = (error?: Error, code?: string) => { if(finished)return;finished=true;clearTimeout(timeout); channel.close(); error ? reject(error) : resolve(code!); };
      timeout = window.setTimeout(() => finish(new Error(`Connexion ${service.name} expirée.`)), 180000);
      channel.onmessage = e => { if (e.data?.state !== state) return; e.data.code ? finish(undefined, String(e.data.code)) : finish(new Error(`Autorisation ${service.name} refusée.`)); };
      const params = new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: redirect, scope: service.scope, state, code_challenge_method: 'S256', code_challenge: challenge });
      try { popup.opener=null; popup.location.href = service.authorize+'?' + params; } catch { finish(new Error(`Impossible d’ouvrir ${service.name}.`)); }
    });
    const response=await json(service.token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirect, client_id: clientId, code_verifier: verifier }) });
    if(typeof response.scope==='string'&&!service.scope.split(' ').every(scope=>response.scope.split(/\s+/).includes(scope)))throw new Error(`Autorisations ${service.name} insuffisantes.`);
    return grantFrom(response);
  } finally { try { popup.close(); } catch {} }
}
export async function listAccountPlaylists(provider: AccountProvider, token: string): Promise<AccountPlaylist[]> {
  if(provider==='plexamp')return (await plexLibrary(token)).playlists;
  if(provider==='tidal')return (await tidalLibrary(token)).playlists;
  if(provider!=='youtube')throw new Error('Service musical retiré.');
  const result: AccountPlaylist[] = []; let page = '';
  const visited = new Set<string>();
  for (let i = 0; i < 100; i++) {
    const url = 'https://www.googleapis.com/youtube/v3/playlists?' + new URLSearchParams({ part: 'snippet,contentDetails', mine: 'true', maxResults: '50', ...(page ? { pageToken: page } : {}) });
    if (visited.has(url)) throw new Error('Pagination musicale répétée.');
    visited.add(url);
    const body = await json(url, { headers: { Authorization: 'Bearer ' + token } });
    if (!Array.isArray(body?.items)) throw new Error('Bibliothèque musicale : réponse inattendue.');
    for (const item of body.items) {
      const id = String(item?.id || '');
      if (provider === 'youtube' && /^[\w-]{2,150}$/.test(id)) result.push({ id, name: String(item.snippet?.title || id), url: 'https://www.youtube.com/playlist?list=' + id, image: item.snippet?.thumbnails?.medium?.url, trackCount: Number.isSafeInteger(item.contentDetails?.itemCount)?item.contentDetails.itemCount:undefined });
    }
    page = body.nextPageToken || '';
    if (!page) return [...new Map(result.map(p => [p.id, p])).values()];
    if (typeof page !== 'string') throw new Error('Pagination YouTube invalide.');
  }
  throw new Error('Bibliothèque musicale : limite de pagination atteinte.');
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
  if(sources.every(source=>source.status==='rejected')){
    const failures=sources as PromiseRejectedResult[];
    const unauthorized=failures.find(source=>(source.reason as {status?:number})?.status===401);
    throw unauthorized?.reason || new Error('Bibliothèque TIDAL inaccessible : '+failures.map(source=>source.reason instanceof Error?source.reason.message:'accès indisponible').join(' · '));
  }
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
type MusicSession = { grant: Grant; account: MusicAccount; sources?: PlexSource[]; rootGrant?: Grant };
const sessions = new Map<AccountProvider, MusicSession>();
const revisions = new Map<AccountProvider, number>();
const subscribers = new Set<() => void>();
let owner: string | null = null;
let expiryTimer: ReturnType<typeof setTimeout> | undefined;
function scheduleExpiry(){
  if(expiryTimer!==undefined)clearTimeout(expiryTimer);
  const now=Date.now();const upcoming=[...sessions.values()].map(s=>s.grant.expiresAt).filter(t=>t>now&&t<Number.MAX_SAFE_INTEGER);
  if(upcoming.length){expiryTimer=setTimeout(()=>{emit();scheduleExpiry();},Math.min(2147483647,Math.max(1,Math.min(...upcoming)-now+5)));(expiryTimer as any)?.unref?.();}
}
function saveSession(provider:AccountProvider,session:MusicSession){sessions.set(provider,session);rememberMusicAccount(owner,provider,session.account.name);scheduleExpiry();emit();}
export function hasExpiredMusicAccount(provider:AccountProvider,accountOwner:string|null){return owner===accountOwner&&!!sessions.get(provider)&&!getMusicAccount(provider,accountOwner);}

function emit() { subscribers.forEach(fn => fn()); }
export function subscribeMusicAccounts(fn: () => void) { subscribers.add(fn); return () => { subscribers.delete(fn); }; }
export function setMusicAccountOwner(next: string | null) {
  if (next === owner) return false;
  owner = next;
  for (const p of ['youtube', 'plexamp', 'tidal'] as const) revisions.set(p, (revisions.get(p) || 0) + 1);
  sessions.clear(); runtimeIds={};runtimeIssues={};configState='idle';configFailure=undefined;pilotDiagnostic=undefined;configAuthToken=undefined;configAbort?.abort();configAbort=undefined;configRequest=undefined;++configRevision;scheduleExpiry();emit();
  return true;
}
export function getMusicAccount(provider: AccountProvider, accountOwner: string | null): MusicAccount | null {
  const session=owner===accountOwner?sessions.get(provider):undefined;
  return session&&session.grant.expiresAt>Date.now()?session.account:null;
}
async function accountName(provider: AccountProvider, token: string) {
  const headers = { Authorization: 'Bearer ' + token };
  if (provider === 'youtube') {
    const data = await json('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', { headers });
    return String(data.items?.[0]?.snippet?.title || 'YouTube');
  }
  throw new Error('Service musical retiré.');
}
export async function connectMusicAccount(provider: AccountProvider, accountOwner: string | null, refresh = false) {
  if(owner!==accountOwner)throw new Error('Session MSS modifiée.');
  if(!(['youtube','plexamp','tidal'] as const).includes(provider)||!accountClientIds[provider])throw new Error('Service musical indisponible.');
  const revision = (revisions.get(provider) || 0) + 1; revisions.set(provider, revision);
  const previous = refresh ? sessions.get(provider)?.grant : undefined;
  if(!refresh){sessions.delete(provider);scheduleExpiry();emit();}
  try {
  let grant: Grant;
  if (previous && previous.expiresAt > Date.now() + 30000) grant = previous;
  else if (provider==='tidal' && previous?.refreshToken) {
    try {
      grant = grantFrom(await json(pkceServices[provider].token, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: previous.refreshToken, client_id: accountClientIds[provider] }) }), previous);
    } catch (e) {
      // A revoked/invalid refresh token cannot be retried indefinitely. Require
      // a fresh user gesture for the next OAuth popup instead of opening one here.
      if(owner===accountOwner&&revisions.get(provider)===revision&&[400,401].includes((e as {status?:number})?.status||0)){
        sessions.delete(provider);scheduleExpiry();emit();
        throw new Error('Autorisation musicale expirée. Connecte à nouveau ton compte.');
      }
      throw e;
    }
  } else grant = await (provider === 'youtube' ? youtubeGrant() : provider === 'plexamp' ? plexGrant() : pkceGrant(provider));
  if(owner!==accountOwner||revisions.get(provider)!==revision)throw new Error('Connexion annulée.');
  if(provider==='plexamp'){
    const existing=refresh?sessions.get(provider):undefined;
    const rootGrant=existing?.rootGrant||grant;
    const profileList=await plexHomeProfiles(rootGrant.accessToken).then(profiles=>({profiles,profileWarning:undefined as string|undefined})).catch(()=>({profiles:existing?.account.profiles||[],profileWarning:'Profils Plex Home indisponibles. Le compte connecté reste utilisable.'}));
    if(owner!==accountOwner||revisions.get(provider)!==revision)throw new Error('Connexion annulée.');
    const plex=await plexLibrary(grant.accessToken).catch(()=>({name:existing?.account.name||'Plex',playlists:[] as AccountPlaylist[],sources:[] as PlexSource[],servers:[] as PlexServerInfo[],diagnostics:[] as string[],warning:'Compte Plex autorisé, mais la bibliothèque ne répond pas. Actualise ou change de profil.'}));
    if(owner!==accountOwner||revisions.get(provider)!==revision)throw new Error('Connexion annulée.');
    const account:MusicAccount={name:existing?.account.activeProfile?existing.account.name:plex.name,playlists:plex.playlists,expiresAt:grant.expiresAt,warning:[plex.warning,profileList.profileWarning].filter(Boolean).join(' ')||undefined,diagnostics:plex.diagnostics,servers:plex.servers,profiles:profileList.profiles,activeProfile:existing?.account.activeProfile||undefined};
    saveSession(provider,{grant,rootGrant,account,sources:plex.sources});return account;
  }
  if(provider==='tidal'){
    const library=await tidalLibrary(grant.accessToken);
    if(owner!==accountOwner||revisions.get(provider)!==revision)throw new Error('Connexion annulée.');
    const account:MusicAccount={...library,expiresAt:grant.expiresAt};
    saveSession(provider,{grant,account});return account;
  }
  const [name, playlists] = await Promise.all([accountName(provider, grant.accessToken), listAccountPlaylists(provider, grant.accessToken)]);
  if (owner !== accountOwner || revisions.get(provider) !== revision) throw new Error('Connexion annulée.');
  const account = { name, playlists, expiresAt: grant.expiresAt };
  saveSession(provider, { grant, account }); return account;
  } catch(e) {
    if(owner===accountOwner&&revisions.get(provider)===revision&&(e as {status?:number})?.status===401){sessions.delete(provider);scheduleExpiry();emit();}
    throw e;
  }
}
export async function switchPlexMusicProfile(accountOwner:string|null,id:string,pin:string){
  const provider='plexamp',existing=owner===accountOwner?sessions.get(provider):undefined;
  if(!existing?.rootGrant)throw new Error('Reconnecte ton compte Plex.');
  const profile=existing.account.profiles?.find(p=>p.id===id);if(!profile)throw new Error('Profil Plex inconnu.');
  const revision=(revisions.get(provider)||0)+1;revisions.set(provider,revision);
  const token=await plexSwitchProfile(existing.rootGrant.accessToken,profile,pin);
  if(owner!==accountOwner||revisions.get(provider)!==revision)throw new Error('Connexion annulée.');
  const grant={accessToken:token,expiresAt:Number.MAX_SAFE_INTEGER};
  const plex=await plexLibrary(token).catch(()=>({name:profile.name,playlists:[] as AccountPlaylist[],sources:[] as PlexSource[],servers:[] as PlexServerInfo[],diagnostics:[] as string[],warning:'Profil autorisé, mais bibliothèque inaccessible. Actualise pour réessayer.'}));
  if(owner!==accountOwner||revisions.get(provider)!==revision)throw new Error('Connexion annulée.');
  const account:MusicAccount={name:profile.name,playlists:plex.playlists,expiresAt:grant.expiresAt,profiles:existing.account.profiles,activeProfile:profile.id,warning:plex.warning,diagnostics:plex.diagnostics,servers:plex.servers};
  saveSession(provider,{grant,rootGrant:existing.rootGrant,account,sources:plex.sources});return account;
}

export function disconnectMusicAccount(provider: AccountProvider, accountOwner: string | null) {
  if (owner !== accountOwner) return;
  // Local logout only. Google revocation can remove grants shared by other
  // clients of the same Cloud project (including Drive). Use explicit Google management instead.
  revisions.set(provider, (revisions.get(provider) || 0) + 1); sessions.delete(provider);forgetMusicAccount(accountOwner,provider);scheduleExpiry();emit();
}

export async function getPlexPlaylistArtwork(accountOwner:string|null,url:string,signal:AbortSignal) {
  const session=owner===accountOwner?sessions.get('plexamp'):undefined;
  const playlist=session?.account.playlists.find(p=>p.url===url);
  const source=session?.sources?.find(s=>s.id===playlist?.serverId);
  if(!session||session.grant.expiresAt<=Date.now()||!playlist?.artworkKey||!source) return null;
  const blob=await plexArtworkBlob(source,playlist.artworkKey,signal);
  if(signal.aborted||owner!==accountOwner||sessions.get('plexamp')!==session) return null;
  return blob;
}

export async function getPlexPlayback(accountOwner:string|null,url:string,signal:AbortSignal) {
  const session=owner===accountOwner?sessions.get('plexamp'):undefined;
  const playlist=session?.account.playlists.find(p=>p.url===url);
  if(!session||session.grant.expiresAt<=Date.now()||!playlist)throw new Error('Reconnecte ton compte Plex et sélectionne une playlist.');
  const [server,id]=playlist.id.split(':');const source=session.sources?.find(s=>s.id===server);
  if(!source||!id)throw new Error('Serveur Plex indisponible.');
  const tracks=await plexTracks(source,id,signal);
  if(owner!==accountOwner||sessions.get('plexamp')!==session)throw new Error('Session Plex modifiée.');
  return {source,tracks};
}

export type YouTubeMusicTrack={id:string;title:string;artist:string;image?:string};
// Metadata is read through the current account's existing readonly grant. Never
// expose the grant to the iframe, persist it, or use another account's playlist.
export async function getYouTubePlaylistTracks(accountOwner:string|null,url:string,signal:AbortSignal):Promise<YouTubeMusicTrack[]> {
  const session=owner===accountOwner?sessions.get('youtube'):undefined;
  const playlist=session?.account.playlists.find(p=>p.url===url);
  if(!session||!playlist||session.grant.expiresAt<=Date.now())throw new Error('YouTube : session expirée.');
  const tracks:YouTubeMusicTrack[]=[];let page='';const visited=new Set<string>();
  for(let n=0;n<100;n++){
    const endpoint='https://www.googleapis.com/youtube/v3/playlistItems?'+new URLSearchParams({part:'snippet',playlistId:playlist.id,maxResults:'50',...(page?{pageToken:page}:{})});
    if(visited.has(endpoint))throw new Error('Pagination YouTube répétée.');visited.add(endpoint);
    const data=await json(endpoint,{signal,headers:{Authorization:'Bearer '+session.grant.accessToken}});
    if(signal.aborted||owner!==accountOwner||sessions.get('youtube')!==session)throw new Error('Session YouTube modifiée.');
    if(!Array.isArray(data?.items))throw new Error('Liste YouTube indisponible.');
    for(const item of data.items){const s=item?.snippet;const id=s?.resourceId?.videoId;if(typeof id!=='string'||!/^[-\w]{11}$/.test(id))continue;
      const image=s.thumbnails?.medium?.url||s.thumbnails?.default?.url;
      tracks.push({id,title:String(s.title||id),artist:String(s.videoOwnerChannelTitle||''),image:typeof image==='string'&&/^https:\/\/(?:i\.ytimg\.com|img\.youtube\.com)\//.test(image)?image:undefined});}
    page=data.nextPageToken||'';if(!page)return tracks;if(typeof page!=='string')throw new Error('Pagination YouTube invalide.');
  }
  throw new Error('Pagination YouTube : limite atteinte.');
}
