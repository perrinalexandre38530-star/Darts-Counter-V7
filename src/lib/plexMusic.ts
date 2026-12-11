// Plex account and personal music server API. Tokens stay in memory only.
export type PlexSource = { id: string; name: string; base: string; token: string };
export type PlexPlaylist = { id: string; name: string; url: string };
export type PlexHomeProfile = { id: string; uuid?: string; name: string; protected: boolean; admin: boolean };
export type PlexTrack = { name: string; key: string };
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
    if(root.tagName.toLowerCase()==='home')return {users:out.User||out.user||[]};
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
      await new Promise(resolve=>setTimeout(resolve,1500));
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
  const data=await request('https://plex.tv/api/v2/home/users',token);
  const rows=Array.isArray(data)?data:data.users||data.home?.users||data.MediaContainer?.User;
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
async function readPlaylists(source:PlexSource,path:string){
  const found=new Map<string,PlexPlaylist>();let offset=0;const pages=new Set<string>();
  for(let i=0;i<100;i++){
    const data=await request(source.base+path,source.token,{headers:{'X-Plex-Container-Start':String(offset),'X-Plex-Container-Size':'100'}});
    const box=data.MediaContainer;if(!box)throw new Error('Réponse playlists Plex invalide.');
    const items=box.Metadata||box.Playlist||[];if(!Array.isArray(items))throw new Error('Format playlists Plex invalide.');
    const signature=items.map((item:any)=>String(item.ratingKey||item.key||'')).join(',');if(pages.has(signature))break;pages.add(signature);
    for(const item of items){const id=String(item.ratingKey||'');if(item.playlistType==='audio'&&/^\d+$/.test(id))found.set(id,{id:source.id+':'+id,name:`${item.title||id} · ${source.name}`,url:plexPlaylistUrl(source.id,id)});}
    offset+=items.length;const total=box.totalSize==null?null:Number(box.totalSize);if(!items.length||(total!==null&&offset>=total)||(total===null&&items.length<100))break;
  }return [...found.values()];
}
export async function plexLibrary(token:string) {
  const [account,resources]=await Promise.all([request('https://plex.tv/api/v2/user',token),request('https://plex.tv/api/v2/resources?includeHttps=1&includeRelay=1',token)]);
  if(!Array.isArray(resources))throw new Error('Liste de serveurs Plex invalide.');
  const servers=resources.filter((r:any)=>String(r.provides||'').split(',').includes('server')&&/^[a-zA-Z0-9_-]{1,128}$/.test(String(r.clientIdentifier||'')));
  const results=await Promise.all(servers.map(async (r:any)=>{
    const candidates=[...new Set<string>((r.connections||[]).map((c:any)=>safePlexBase(c.uri)).filter(Boolean))];
    const name=String(r.name||'Plex');let issue='aucune adresse HTTPS plex.direct';let empty:{source:PlexSource;playlists:PlexPlaylist[]}|undefined;
    for(const base of candidates){
      const source:PlexSource={id:String(r.clientIdentifier),name,base,token:String(r.accessToken||token)};
      try {
        let playlists:PlexPlaylist[]=[];
        try{playlists=await readPlaylists(source,'/playlists?type=15&playlistType=audio');}catch(e){issue=e instanceof Error?e.message:'requête refusée';}
        if(!playlists.length)playlists=await readPlaylists(source,'/playlists?playlistType=audio');
        if(playlists.length)return {source,playlists,diagnostic:`${name} : ${playlists.length} playlist(s) musicale(s)`};
        empty={source,playlists};
      }catch(e){issue=e instanceof Error&&/^Plex : HTTP \d+$/.test(e.message)?e.message:'réseau, délai, CORS ou réponse invalide';}
    }
    if(empty)return {...empty,diagnostic:`${name} : aucune playlist musicale pour ce profil`};
    return {source:null,playlists:[] as PlexPlaylist[],diagnostic:`${name} : ${issue}`};
  }));
  const sources=results.flatMap(r=>r.source?[r.source]:[]),playlists=results.flatMap(r=>r.playlists);
  return {name:String(account.title||account.username||'Plex'),sources,playlists,diagnostics:results.map(r=>r.diagnostic),warning:!servers.length?'Aucun serveur Plex accessible à ce profil.':!sources.length?'Aucun serveur Plex joignable en HTTPS. Vérifie le réseau, l’accès distant et les autorisations du profil.':!playlists.length?'Aucune playlist musicale trouvée. Choisis le profil Plex Home qui les possède.':sources.length<servers.length?'Certains serveurs Plex sont inaccessibles.':undefined};
}
export async function plexTracks(source:PlexSource,id:string,signal:AbortSignal):Promise<PlexTrack[]> {
  if(!/^\d+$/.test(id))throw new Error('Playlist Plex invalide.');const result:PlexTrack[]=[];
  for(let offset=0,i=0;i<100;i++){
    const data=await request(source.base+'/playlists/'+id+'/items',source.token,{signal,headers:{'X-Plex-Container-Start':String(offset),'X-Plex-Container-Size':'100'}});
    const box=data.MediaContainer;if(!box)throw new Error('Réponse Plex invalide.');const items=box.Metadata||[];
    for(const t of items){const key=t.Media?.[0]?.Part?.[0]?.key;if(t.type==='track'&&typeof key==='string'&&/^\/library\/parts\/\d+\/[\w./%-]+$/.test(key)&&!key.includes('..'))result.push({name:[t.grandparentTitle,t.title].filter(Boolean).join(' — '),key});}
    offset+=items.length;if(!items.length||offset>=Number(box.totalSize??offset))break;
  }return result;
}
export async function plexTrackBlob(source:PlexSource,track:PlexTrack,signal:AbortSignal) {
  const r=await fetch(source.base+track.key,{headers:headers(source.token),signal,redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
  if(!r.ok||!r.body)throw new Error(`Lecture Plex : HTTP ${r.status}`);
  const max=64*1024*1024; if(Number(r.headers.get('Content-Length'))>max){await r.body.cancel();throw new Error('Piste trop volumineuse (64 Mo maximum).');}
  const reader=r.body.getReader(), chunks:ArrayBuffer[]=[];let size=0;
  try {while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new Error('Piste trop volumineuse (64 Mo maximum).');}chunks.push(new Uint8Array(value).buffer);}}finally{reader.releaseLock();}
  return new Blob(chunks,{type:r.headers.get('Content-Type')||'application/octet-stream'});
}
