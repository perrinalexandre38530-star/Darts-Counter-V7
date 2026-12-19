// Plex account and personal music server API. Tokens stay in memory only.
export type PlexSource = { id: string; name: string; base: string; token: string };
export type PlexPlaylist = { id: string; name: string; url: string; serverId: string; smart: boolean; trackCount?: number; artworkKey?: string };
export type PlexServerInfo = { id: string; name: string; count: number; status: 'ready'|'empty'|'unavailable' };
export type PlexHomeProfile = { id: string; uuid?: string; name: string; protected: boolean; admin: boolean };
export type PlexTrack = { name: string; key: string; title?: string; artist?: string; album?: string; duration?: number; metadataKey?: string; albumArt?: string; artistArt?: string; codec?: string; container?: string };
const safeMetadataKey=(key:unknown):key is string=>typeof key==='string'&&/^\/library\/metadata\/\d+$/.test(key);
const safeArtworkKey=(key:unknown):key is string=>typeof key==='string'&&/^\/(?:library\/metadata\/\d+\/(?:thumb|art|composite)|playlists\/\d+\/composite)(?:\/\d+)?$/.test(key);
const product = 'Multisports Scoring';
let clientId = '';
function client() {
  if(clientId)return clientId;
  try {const saved=localStorage.getItem('mss.plex.client-id'); if(saved&&/^[a-zA-Z0-9-]{16,80}$/.test(saved))return clientId=saved;}catch{}
  clientId=crypto.randomUUID();try{localStorage.setItem('mss.plex.client-id',clientId);}catch{}return clientId;
}
function headers(token?: string) { return { Accept:'application/json', 'X-Plex-Product':product, 'X-Plex-Client-Identifier':client(), ...(token ? {'X-Plex-Token':token}: {}) }; }
async function request(url:string, token?:string, init:RequestInit={}) {
  const r=await fetch(url,{...init,headers:{...headers(token),...init.headers},redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:init.signal || AbortSignal.timeout(12000)});
  if(!r.ok) throw Object.assign(new Error(`Plex : HTTP ${r.status}`),{status:r.status});
  // Some older PMS and Plex Home endpoints return XML despite Accept: application/json.
  if(r.headers?.get('content-type')?.includes('xml')){
    const doc=new DOMParser().parseFromString(await r.text(),'application/xml');
    if(doc.querySelector('parsererror'))throw new Error('Réponse XML Plex invalide.');
    const attrs=(el:Element)=>Object.fromEntries(Array.from(el.attributes,a=>[a.name,a.value]));
    const node=(el:Element):any=>{const out:any=attrs(el);for(const child of Array.from(el.children)){const k=child.tagName; (out[k]??=[]).push(node(child));}return out;};
    const root=doc.documentElement, out=node(root);
    if(root.tagName.toLowerCase()==='user')return out;
    if(['home','users'].includes(root.tagName.toLowerCase()))return {users:out.User||out.user||[]};
    if(root.tagName==='MediaContainer')return {MediaContainer:{...out,Metadata:out.Metadata||[...(out.Playlist||[]),...(out.Track||[])]}};
    throw new Error('Format Plex non reconnu.');
  }
  return r.json();
}
export function plexPlaylistUrl(server:string,id:string) {return `https://app.plex.tv/desktop/#!/server/${server}/details?key=%2Fplaylists%2F${id}`;}
export async function plexGrant() {
  const popup=window.open('about:blank','mss_music_plex','popup,width=520,height=720');
  if(!popup) throw new Error('Autorise la fenêtre de connexion Plex.');
  try {
    const pin=await request('https://plex.tv/api/v2/pins',undefined,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'strong=true'});
    if(!/^\d+$/.test(String(pin.id))||!pin.code) throw new Error('PIN Plex non reçu.');
    const params=new URLSearchParams({clientID:client(),code:String(pin.code),'context[device][product]':product});
    popup.opener=null;
    popup.location.href='https://app.plex.tv/auth#?'+params;
    const deadline=Date.now()+Math.min(180000,(Number(pin.expiresIn)||180)*1000);
    while(Date.now()<deadline) {
      const status=await request('https://plex.tv/api/v2/pins/'+pin.id+'?'+new URLSearchParams({code:String(pin.code)}));
      if(status.authToken) return {accessToken:String(status.authToken),expiresAt:Number.MAX_SAFE_INTEGER};
      await new Promise(resolve=>setTimeout(resolve,1000));
    }
    throw new Error('Connexion Plex expirée.');
  } finally {try {popup.close();}catch {}}
}
// Do not send Plex credentials to arbitrary hostnames or insecure HTTP URLs.
export function safePlexBase(value:unknown):string|null {
  try {const u=new URL(String(value));if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/'||!u.hostname.endsWith('.plex.direct'))return null;return u.origin;}catch{return null;}
}
const truthy=(v:unknown)=>v===true||v===1||v==='1'||v==='true';
export async function plexHomeProfiles(token:string):Promise<PlexHomeProfile[]> {
  let data:any;
  try{data=await request('https://plex.tv/api/v2/home/users',token);}catch(e){
    if(![404,405].includes((e as any)?.status))throw e;
    data=await request('https://plex.tv/api/home/users',token);
  }
  const rows=Array.isArray(data)?data:data?.users||data?.home?.users||data?.home?.User||data?.MediaContainer?.User||data?.MediaContainer?.Metadata;
  if(!Array.isArray(rows))throw new Error('Liste des profils Plex Home non reconnue.');
  return rows.filter((p:any)=>/^\d+$/.test(String(p.id))||/^[a-zA-Z0-9-]{8,80}$/.test(String(p.uuid||''))).map((p:any)=>({id:String(p.id||p.uuid),uuid:/^[a-zA-Z0-9-]{8,80}$/.test(String(p.uuid||''))?String(p.uuid):undefined,name:String(p.title||p.username||'Profil Plex'),protected:truthy(p.protected),admin:truthy(p.admin)}));
}
export async function plexSwitchProfile(token:string,profile:PlexHomeProfile,pin:string){
  if(profile.protected&&!/^\d{4}$/.test(pin))throw new Error('Saisis le PIN Plex à 4 chiffres.');
  if(pin&&!/^\d{4}$/.test(pin))throw new Error('PIN Plex invalide.');
  const id=profile.uuid||profile.id;if(!/^[a-zA-Z0-9-]{1,80}$/.test(id))throw new Error('Profil Plex invalide.');
  const suffix=pin?'?'+new URLSearchParams({pin}):'';
  let data:any;
  try{data=await request('https://plex.tv/api/v2/home/users/'+id+'/switch'+suffix,token,{method:'POST'});}catch(e){
    if(![404,405].includes((e as any).status)||!/^\d+$/.test(profile.id))throw e;
    data=await request('https://plex.tv/api/home/users/'+profile.id+'/switch'+suffix,token,{method:'POST'});
  }
  const value=data.authToken||data.authenticationToken||data.user?.authToken||data.user?.authenticationToken;
  if(typeof value!=='string'||!value)throw new Error('Autorisation du profil Plex non reçue.');
  return value;
}
// Request pagination in both query and headers for PMS versions that differ in support.
async function mediaPages(source:PlexSource,path:string,signal?:AbortSignal){
  if(safePlexBase(source.base)!==source.base)throw new Error('Serveur Plex invalide.');
  const rows:any[]=[];const seen=new Set<string>();let offset=0;
  for(let page=0;page<100;page++){
    const u=new URL(source.base+path);u.searchParams.set('X-Plex-Container-Start',String(offset));u.searchParams.set('X-Plex-Container-Size','100');
    const data=await request(u.href,source.token,{signal,headers:{'X-Plex-Container-Start':String(offset),'X-Plex-Container-Size':'100'}});
    const box=data.MediaContainer;if(!box)throw new Error('Réponse Plex invalide.');
    const items=box.Metadata||box.Playlist||box.Track||[];if(!Array.isArray(items))throw new Error('Format Plex invalide.');
    const total=box.totalSize==null?null:Number(box.totalSize);
    if(!items.length){if(total!==null&&offset<total)throw new Error('Pagination Plex incomplète.');return rows;}
    const signature=JSON.stringify(items.map((item:any)=>[item.playlistItemID,item.ratingKey,item.key,item.title,item.Media?.[0]?.Part?.[0]?.key]));
    if(seen.has(signature))throw new Error('Pagination Plex répétée.');seen.add(signature);
    rows.push(...items);offset+=items.length;
    if(total!==null&&Number.isFinite(total)&&offset>=total)return rows;
    // Absent total: continue a full page, otherwise the server returned its last page.
    if(total===null&&items.length<100)return rows;
  }
  throw new Error('Pagination Plex : limite de sécurité atteinte.');
}
async function readPlaylists(source:PlexSource,path:string){
  const found=new Map<string,PlexPlaylist>();
  for(const item of await mediaPages(source,path)){
    const id=String(item.ratingKey||(/^\/playlists\/(\d+)(?:\/items)?$/.exec(String(item.key||''))?.[1]||''));
    if(String(item.playlistType).toLowerCase()!=='audio'||!/^\d+$/.test(id))continue;
    const count=item.leafCount==null?undefined:Number(item.leafCount);
    found.set(id,{id:source.id+':'+id,name:`${item.title||id} · ${source.name}`,url:plexPlaylistUrl(source.id,id),serverId:source.id,smart:truthy(item.smart),artworkKey:[item.composite,item.thumb].find(safeArtworkKey),trackCount:count!==undefined&&Number.isFinite(count)&&count>=0?count:undefined});
  }
  return [...found.values()];
}
export async function plexLibrary(token:string) {
  // Managed accounts may not be allowed to read /user; resources are still usable.
  const [account,resources]=await Promise.all([request('https://plex.tv/api/v2/user',token).catch(()=>null),request('https://plex.tv/api/v2/resources?includeHttps=1&includeRelay=1',token)]);
  if(!Array.isArray(resources))throw new Error('Liste de serveurs Plex invalide.');
  const servers=[...new Map<string,any>(resources.filter((r:any)=>String(r.provides||'').split(',').map(p=>p.trim()).includes('server')&&/^[a-zA-Z0-9_-]{1,128}$/.test(String(r.clientIdentifier||''))).map((r:any)=>[String(r.clientIdentifier),r])).values()];
  const results=await Promise.all(servers.map(async (r:any)=>{
    const id=String(r.clientIdentifier),name=String(r.name||'Plex');
    const connections=Array.isArray(r.connections)?r.connections:[];
    // Prefer direct/local connections, then remote, then relay. All candidates must be HTTPS plex.direct.
    const ordered=[...connections].sort((a,b)=>Number(truthy(a.relay))-Number(truthy(b.relay))||Number(truthy(b.local))-Number(truthy(a.local)));
    const candidates=[...new Set<string>(ordered.map((c:any)=>safePlexBase(c.uri)).filter(Boolean) as string[])];
    // Cellular users generally cannot reach a LAN address. Keep relay as fallback.
    if(typeof navigator!=='undefined'&&(navigator as any).connection?.type==='cellular'){const remote=new Set(ordered.filter((c:any)=>!truthy(c.local)&&!truthy(c.relay)).map((c:any)=>safePlexBase(c.uri)));candidates.sort((a,b)=>Number(remote.has(b))-Number(remote.has(a)));}
    const serverToken=typeof r.accessToken==='string'?r.accessToken.trim():'';
    let issue=!serverToken?'autorisation serveur absente':'aucune adresse HTTPS plex.direct';let empty:{source:PlexSource;playlists:PlexPlaylist[]}|undefined;
    // Never substitute the Plex account (or administrator) token for a missing server grant.
    for(const base of serverToken?candidates:[]){
      const source:PlexSource={id,name,base,token:serverToken};
      try {
        let playlists:PlexPlaylist[]=[];let success=false;let lastError:unknown;
        for(const path of ['/playlists?type=15&playlistType=audio','/playlists?playlistType=audio','/playlists']){
          try{playlists=await readPlaylists(source,path);success=true;if(playlists.length)break;}catch(e){lastError=e;if([401,403].includes((e as any)?.status)||e instanceof TypeError||['AbortError','TimeoutError'].includes((e as any)?.name))throw e;}
        }
        if(!success)throw lastError||new Error('Playlists Plex indisponibles.');
        if(playlists.length)return {source,playlists,info:{id,name,count:playlists.length,status:'ready' as const},diagnostic:`${name} : ${playlists.length} playlist(s) musicale(s)`};
        empty={source,playlists};
      }catch(e){issue=e instanceof Error&&/^Plex : HTTP \d+$/.test(e.message)?e.message:'réseau, délai, CORS ou réponse invalide';}
    }
    if(empty)return {...empty,info:{id,name,count:0,status:'empty' as const},diagnostic:`${name} : aucune playlist musicale pour ce profil`};
    return {source:null,playlists:[] as PlexPlaylist[],info:{id,name,count:0,status:'unavailable' as const},diagnostic:`${name} : ${issue}`};
  }));
  const sources=results.flatMap(r=>r.source?[r.source]:[]),playlists=results.flatMap(r=>r.playlists);
  return {name:String(account?.title||account?.username||'Plex'),sources,playlists,servers:results.map(r=>r.info),diagnostics:results.map(r=>r.diagnostic),warning:!servers.length?'Aucun serveur Plex accessible à ce profil.':!sources.length?'Aucun serveur Plex joignable en HTTPS. Vérifie le réseau, l’accès distant et les autorisations du profil.':!playlists.length?'Aucune playlist musicale trouvée. Choisis le profil Plex Home qui les possède.':sources.length<servers.length?'Certains serveurs Plex sont inaccessibles.':undefined};
}
function safeTrackKey(key:unknown):key is string {
  if(typeof key!=='string'||!/^\/library\/parts\/\d+\/[\w./%-]+$/.test(key))return false;
  try{return key.split('/').slice(1).every(part=>{const decoded=decodeURIComponent(part);return decoded!=='.'&&decoded!=='..'&&!/[\\/\x00-\x1f%]/.test(decoded);});}catch{return false;}
}
export async function plexTracks(source:PlexSource,id:string,signal:AbortSignal):Promise<PlexTrack[]> {
  if(!/^\d+$/.test(id))throw new Error('Playlist Plex invalide.');const result:PlexTrack[]=[];
  for(const t of await mediaPages(source,'/playlists/'+id+'/items',signal)){
    const key=t.Media?.[0]?.Part?.[0]?.key;
    if(t.type==='track'&&safeTrackKey(key)){
      const metadataKey=safeMetadataKey(t.key)?t.key:/^\d+$/.test(String(t.ratingKey||''))?'/library/metadata/'+t.ratingKey:undefined;
      const albumArt=[t.parentThumb,t.thumb].find(safeArtworkKey)||(/^\d+$/.test(String(t.parentRatingKey||''))?'/library/metadata/'+t.parentRatingKey+'/thumb':undefined),artistArt=[t.grandparentThumb,t.grandparentArt].find(safeArtworkKey)||(/^\d+$/.test(String(t.grandparentRatingKey||''))?'/library/metadata/'+t.grandparentRatingKey+'/thumb':undefined);
      result.push({name:[t.grandparentTitle,t.title].filter(Boolean).join(' — '),key,title:String(t.title||'Piste Plex'),artist:String(t.grandparentTitle||''),album:String(t.parentTitle||''),duration:Number(t.duration)||undefined,metadataKey,albumArt,artistArt,codec:String(t.Media?.[0]?.audioCodec||''),container:String(t.Media?.[0]?.container||'')});
    }
  }
  return result;
}
export function plexTranscodePath(track:PlexTrack) {
  if(!safeMetadataKey(track.metadataKey))throw new Error('Métadonnées Plex manquantes pour la conversion.');
  const params=new URLSearchParams({path:track.metadataKey,mediaIndex:'0',partIndex:'0',protocol:'http',directPlay:'0',directStream:'0',musicBitrate:'192',audioCodec:'mp3',container:'mp3','X-Plex-Client-Profile-Extra':'add-transcode-target(type=musicProfile&context=streaming&protocol=http&container=mp3&audioCodec=mp3)'});
  return '/music/:/transcode/universal/start.mp3?'+params;
}
export function plexAudioMime(track:PlexTrack):string {
  const c=(track.container||track.key.split('.').pop()||'').toLowerCase();
  return ({mp3:'audio/mpeg',flac:'audio/flac',m4a:'audio/mp4',mp4:'audio/mp4',aac:'audio/aac',ogg:'audio/ogg',opus:'audio/ogg',wav:'audio/wav',aiff:'audio/aiff',aif:'audio/aiff',wma:'audio/x-ms-wma'} as Record<string,string>)[c]||'';
}
export async function plexArtworkBlob(source:PlexSource,key:string,signal:AbortSignal) {
  if(safePlexBase(source.base)!==source.base||!safeArtworkKey(key))throw new Error('Image Plex invalide.');
  const r=await fetch(source.base+key,{headers:{...headers(source.token),Accept:'image/*'},signal,redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
  const mime=(r.headers.get('Content-Type')||'').split(';')[0]!.toLowerCase();
  if(!r.ok||!['image/jpeg','image/png','image/webp','image/gif'].includes(mime)){await r.body?.cancel();throw new Error('Image Plex indisponible.');}
  return readMediaBlob(r,mime,8*1024*1024);
}
async function readMediaBlob(r:Response,mime:string,max:number) {
  if(!r.body)throw new Error('Réponse Plex vide.');
  if(Number(r.headers.get('Content-Length'))>max){await r.body.cancel();throw new Error('Fichier Plex trop volumineux.');}
  const reader=r.body.getReader(), chunks:ArrayBuffer[]=[];let size=0;
  try {while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new Error('Fichier Plex trop volumineux.');}chunks.push(new Uint8Array(value).buffer);}}finally{reader.releaseLock();}
  return new Blob(chunks,{type:mime});
}
export async function plexTrackBlob(source:PlexSource,track:PlexTrack,signal:AbortSignal,transcode=false) {
  if(safePlexBase(source.base)!==source.base||!safeTrackKey(track.key))throw new Error('Piste Plex invalide.');
  const r=await fetch(source.base+(transcode?plexTranscodePath(track):track.key),{headers:{...headers(source.token),Accept:transcode?'audio/mpeg':'audio/*, application/octet-stream'},signal,redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
  if(!r.ok||!r.body)throw new Error(`Lecture Plex : HTTP ${r.status}`);
  const mime=(r.headers.get('Content-Type')||'application/octet-stream').split(';')[0]!.trim().toLowerCase();
  if(!mime.startsWith('audio/')&&!['application/octet-stream','application/ogg','video/mp4'].includes(mime)){await r.body.cancel();throw new Error('Format audio Plex non reconnu.');}
  const outputMime=mime==='application/octet-stream'?(transcode?'audio/mpeg':plexAudioMime(track)||mime):mime;
  return readMediaBlob(r,outputMime,64*1024*1024);
}
