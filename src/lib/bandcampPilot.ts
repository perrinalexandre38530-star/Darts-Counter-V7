// Bandcamp official Subsonic beta via a fixed read-only MSS relay. No persistent password or writes.
export const BANDCAMP_RELAY_PATH = '/api/music/bandcamp';
export const BANDCAMP_FAN_SETTINGS = 'https://bandcamp.com/settings?pane=fan';
export type BandcampCredentials = { username: string; password: string };
export type BandcampPlaylist = { id: string; name: string; trackCount?: number };
export type BandcampTrack = { id: string; title: string; artist: string; album: string; duration?: number; coverArt?: string };
// Subsonic v1.13+ requires MD5(password + random salt), not a password in the URL.
// This is protocol compatibility only; MD5 must not be used for password storage.
export function subsonicMD5(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64);
  padded.set(bytes); padded[bytes.length] = 128;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, (bytes.length * 8) >>> 0, true);
  view.setUint32(padded.length - 4, Math.floor(bytes.length / 536870912), true);
  const shifts = [7,12,17,22,5,9,14,20,4,11,16,23,6,10,15,21];
  const k = Array.from({length:64}, (_,i) => Math.floor(Math.abs(Math.sin(i+1))*4294967296) | 0);
  let a0=0x67452301,b0=0xefcdab89,c0=0x98badcfe,d0=0x10325476;
  for(let offset=0;offset<padded.length;offset+=64){
    let a=a0,b=b0,c=c0,d=d0;
    for(let i=0;i<64;i++){
      let f:number,g:number;
      if(i<16){f=(b&c)|(~b&d);g=i;}
      else if(i<32){f=(d&b)|(~d&c);g=(5*i+1)%16;}
      else if(i<48){f=b^c^d;g=(3*i+5)%16;}
      else{f=c^(b|~d);g=(7*i)%16;}
      const x=(a+f+k[i]!+view.getInt32(offset+4*g,true))|0;
      const s=shifts[Math.floor(i/16)*4+i%4]!;
      const next=(b+((x<<s)|(x>>>(32-s))))|0;
      a=d;d=c;c=b;b=next;
    }
    a0=(a0+a)|0;b0=(b0+b)|0;c0=(c0+c)|0;d0=(d0+d)|0;
  }
  const out=new DataView(new ArrayBuffer(16));[a0,b0,c0,d0].forEach((v,i)=>out.setUint32(i*4,v>>>0,true));
  return Array.from(new Uint8Array(out.buffer),b=>b.toString(16).padStart(2,'0')).join('');
}
const validCredentials=(c:BandcampCredentials)=>typeof c.username==='string'&&c.username.trim().length>0&&c.username.length<=256&&typeof c.password==='string'&&c.password.length>0&&c.password.length<=512;
const scalar=(v:unknown)=>typeof v==='string'||typeof v==='number'?String(v):'';
const count=(v:unknown)=>v!==undefined&&v!==null&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):undefined;
const rows=(v:unknown):Record<string,unknown>[]=>Array.isArray(v)?v.filter(x=>x&&typeof x==='object'):v&&typeof v==='object'?[v as Record<string,unknown>]:[];
// Both XML and JSON are officially supported; some Bandcamp beta endpoints return XML.
export function parseSubsonicResponse(body:string):Record<string,any>{
  const text=body.trim();let root:Record<string,any>;
  if(text.startsWith('<')){
    if(/<!DOCTYPE|<!ENTITY/i.test(text))throw new Error('Réponse XML Bandcamp refusée.');
    const doc=new DOMParser().parseFromString(text,'application/xml');
    if(doc.querySelector('parsererror')||doc.documentElement.localName!=='subsonic-response')throw new Error('Réponse XML Bandcamp invalide.');
    const convert=(element:Element):Record<string,any>=>{
      const result:Record<string,any>=Object.create(null);
      for(const attr of Array.from(element.attributes))result[attr.localName]=attr.value;
      for(const child of Array.from(element.children)){
        const key=child.localName;const item=convert(child);
        if(!Array.isArray(result[key]))result[key]=[];
        result[key].push(item);
      }
      return result;
    };
    root=convert(doc.documentElement);
  }else{
    try{root=JSON.parse(text)?.['subsonic-response'];}catch{throw new Error('Réponse Bandcamp non reconnue.');}
  }
  if(!root||root.status!=='ok'){
    const code=scalar(rows(root?.error)[0]?.code);
    throw new Error(['40','41','42','43','44','50'].includes(code)?'Identifiants Subsonic refusés ou accès non autorisé par Bandcamp.':'Réponse Bandcamp en erreur ou incomplète.');
  }
  return root;
}
async function request(method:'ping'|'getPlaylists'|'getPlaylist'|'getArtists'|'getArtist'|'getAlbum',credentials:BandcampCredentials,signal:AbortSignal,id?:string){
  if(!validCredentials(credentials))throw new Error('Renseigne les identifiants Subsonic dédiés.');
  if(signal.aborted)throw new DOMException('Aborted','AbortError');
  const salt=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  const body=JSON.stringify({method,u:credentials.username.trim(),t:subsonicMD5(credentials.password+salt),s:salt,...(id?{id}:{})});
  const controller=new AbortController();const abort=()=>controller.abort();signal.addEventListener('abort',abort,{once:true});
  const timeout=setTimeout(abort,18000);
  try{
    let response:Response;
    try{response=await fetch(BANDCAMP_RELAY_PATH,{method:'POST',body,headers:{'content-type':'application/json'},signal:controller.signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});}
    catch{if(signal.aborted)throw new DOMException('Aborted','AbortError');throw new Error(controller.signal.aborted?'Bandcamp ne répond pas dans le délai imparti.':'Relais Bandcamp MSS inaccessible (réseau ou serveur).');}
    if(!response.ok){
      let code='';try{code=(await response.json())?.error||'';}catch{}
      if(code==='upstream_denied')throw new Error('Bandcamp refuse la connexion (HTTP '+response.status+'). Vérifie les identifiants Subsonic.');
      if(code==='upstream_rate_limit')throw new Error('Bandcamp limite temporairement les requêtes. Réessaie plus tard.');
      if(code==='upstream_redirect')throw new Error('Bandcamp redirige la requête API ; le relais refuse cette redirection.');
      if(code==='upstream_format')throw new Error('Bandcamp renvoie un format inattendu, au lieu de sa réponse Subsonic.');
      if(code==='upstream_timeout'||code==='upstream_unavailable'||code==='upstream_http')throw new Error('Le relais MSS atteint le serveur, mais Bandcamp ne répond pas correctement ('+code+').');
      if(response.status===404||response.status===405)throw new Error('Relais Bandcamp MSS non déployé. Redémarre Vite ou déploie les Pages Functions.');
      throw new Error(`Relais Bandcamp MSS : HTTP ${response.status}.`);
    }
    const text=await response.text();
    if(/^\s*(?:<!doctype html|<html)/i.test(text))throw new Error('Relais Bandcamp MSS non déployé (page HTML reçue).');
    return parseSubsonicResponse(text);
  }finally{clearTimeout(timeout);signal.removeEventListener('abort',abort);}
}
export async function connectBandcampPilot(credentials:BandcampCredentials,signal:AbortSignal){
  await pingBandcamp(credentials,signal);
  return listBandcampPlaylists(credentials,signal);
}
export async function pingBandcamp(credentials:BandcampCredentials,signal:AbortSignal){await request('ping',credentials,signal);}
export async function listBandcampPlaylists(credentials:BandcampCredentials,signal:AbortSignal):Promise<BandcampPlaylist[]>{
  const root=await request('getPlaylists',credentials,signal);
  const library=rows(root.playlists)[0];
  if(!library)throw new Error('Connexion acceptée, mais la liste des playlists n’est pas renvoyée par cette version de l’API Bandcamp.');
  return rows(library.playlist).flatMap(p=>{
    const id=scalar(p.id);if(!id||id.length>512)return [];
    return [{id,name:scalar(p.name)||id,trackCount:count(p.songCount)}];
  });
}
export async function bandcampPlaylistTracks(credentials:BandcampCredentials,id:string,signal:AbortSignal):Promise<BandcampTrack[]>{
  if(!id||id.length>512)throw new Error('Playlist invalide.');
  const root=await request('getPlaylist',credentials,signal,id);
  const playlist=rows(root.playlist)[0];if(!playlist)throw new Error('Bandcamp ne renvoie pas le contenu de cette playlist.');
  return rows(playlist.entry).flatMap(p=>{const id=scalar(p.id);return id?[{id,title:scalar(p.title)||id,artist:scalar(p.artist),album:scalar(p.album),duration:count(p.duration),...(scalar(p.coverArt)&&scalar(p.coverArt).length<=512?{coverArt:scalar(p.coverArt)}:{})}]:[];});
}

export type BandcampArtist={id:string;name:string;albumCount?:number};
export type BandcampAlbum={id:string;name:string;artist:string;trackCount?:number};
export async function listBandcampArtists(credentials:BandcampCredentials,signal:AbortSignal):Promise<BandcampArtist[]>{
  const root=await request('getArtists',credentials,signal);
  const library=rows(root.artists)[0];
  if(!library)throw new Error('Bandcamp ne renvoie pas la collection (getArtists).');
  const unique=new Map<string,BandcampArtist>();
  for(const a of rows(library.index).flatMap(i=>rows(i.artist))){const id=scalar(a.id);if(id&&id.length<=512)unique.set(id,{id,name:scalar(a.name)||id,albumCount:count(a.albumCount)});}
  return [...unique.values()];
}
export async function bandcampArtistAlbums(credentials:BandcampCredentials,id:string,signal:AbortSignal):Promise<BandcampAlbum[]>{
  const root=await request('getArtist',credentials,signal,id);
  const artist=rows(root.artist)[0];if(!artist)throw new Error('Bandcamp ne renvoie pas les albums de cet artiste.');
  return rows(artist.album).flatMap(a=>{const id=scalar(a.id);return id&&id.length<=512?[{id,name:scalar(a.name)||scalar(a.title)||id,artist:scalar(a.artist)||scalar(artist.name),trackCount:count(a.songCount)}]:[];});
}
export async function bandcampAlbumTracks(credentials:BandcampCredentials,id:string,signal:AbortSignal):Promise<BandcampTrack[]>{
  const root=await request('getAlbum',credentials,signal,id);
  const album=rows(root.album)[0];if(!album)throw new Error('Bandcamp ne renvoie pas le contenu de cet album.');
  return rows(album.song).flatMap(p=>{const id=scalar(p.id);return id?[{id,title:scalar(p.title)||id,artist:scalar(p.artist)||scalar(album.artist),album:scalar(p.album)||scalar(album.name),duration:count(p.duration),...(scalar(p.coverArt)&&scalar(p.coverArt).length<=512?{coverArt:scalar(p.coverArt)}:{})}]:[];});
}
