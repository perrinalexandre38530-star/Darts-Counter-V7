// Plex account and personal music server API. Tokens stay in memory only.
export type PlexSource = { id: string; name: string; base: string; token: string };
export type PlexPlaylist = { id: string; name: string; url: string };
export type PlexTrack = { name: string; key: string };
const product = 'Multisports Scoring';
let clientId = '';
function client() { return clientId ||= crypto.randomUUID(); }
function headers(token?: string) { return { Accept:'application/json', 'X-Plex-Product':product, 'X-Plex-Client-Identifier':client(), ...(token ? {'X-Plex-Token':token}: {}) }; }
async function request(url:string, token?:string, init:RequestInit={}) {
  const r=await fetch(url,{...init,headers:{...headers(token),...init.headers},redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:init.signal || AbortSignal.timeout(12000)});
  if(!r.ok) throw new Error(`Plex : HTTP ${r.status}`);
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
export async function plexLibrary(token:string) {
  const [account,resources]=await Promise.all([request('https://plex.tv/api/v2/user',token),request('https://plex.tv/api/v2/resources?includeHttps=1&includeRelay=1',token)]);
  if(!Array.isArray(resources))throw new Error('Liste de serveurs Plex invalide.');
  const servers=resources.filter((r:any)=>String(r.provides||'').split(',').includes('server')&&/^[a-zA-Z0-9_-]{1,128}$/.test(String(r.clientIdentifier||'')));
  const results=await Promise.all(servers.map(async (r:any)=>{
    const candidates=[...new Set<string>((r.connections||[]).map((c:any)=>safePlexBase(c.uri)).filter(Boolean))];
    for(const base of candidates){
      const source:PlexSource={id:String(r.clientIdentifier),name:String(r.name||'Plex'),base,token:String(r.accessToken||token)};
      try {
        const playlists:PlexPlaylist[]=[];
        for(let offset=0,i=0;i<100;i++){
          const data=await request(base+'/playlists?playlistType=audio',source.token,{headers:{'X-Plex-Container-Start':String(offset),'X-Plex-Container-Size':'100'}});
          const box=data.MediaContainer;if(!box)throw new Error('Réponse Plex invalide.');const items=box.Metadata||[];
          for(const item of items){const id=String(item.ratingKey||'');if(item.playlistType==='audio'&&/^\d+$/.test(id))playlists.push({id:source.id+':'+id,name:`${item.title||id} · ${source.name}`,url:plexPlaylistUrl(source.id,id)});}
          offset+=items.length;if(!items.length||offset>=Number(box.totalSize??offset))break;
        }
        return {source,playlists};
      }catch{/* try next secure connection */}
    }return null;
  }));
  const available=results.filter((r):r is NonNullable<typeof r>=>r!==null);
  if(servers.length&&!available.length)throw new Error('Serveurs Plex inaccessibles en HTTPS depuis MSS (réseau, accès distant ou CORS).');
  return {name:String(account.title||account.username||'Plex'),sources:available.map(r=>r.source),playlists:available.flatMap(r=>r.playlists),warning:!servers.length?'Aucun serveur Plex Media Server accessible.':available.length<servers.length?'Certains serveurs Plex ne sont pas accessibles en HTTPS.':undefined};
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
