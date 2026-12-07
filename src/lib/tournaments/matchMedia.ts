import { getSpectatorPublishKey } from './publicSpectator';
import { supabase } from '../supabaseClient';

/** Match evidence is kept outside tournament JSON/History so large images never bloat scoring backups.
 * Browser-local IndexedDB V1: remote availability requires a separate authenticated media-sync service.
 */
export type MatchEvidence = {
  id: string;
  tournamentId: string;
  matchId: string;
  name: string;
  capturedAt: number;
  size: number;
  mime: string;
  blob: Blob;
};

const DB_NAME = 'mss-competition-evidence';
const STORE = 'match_photos';
const MAX_RAW_BYTES = 25 * 1024 * 1024;
const MAX_PHOTOS = 12;
const MAX_EDGE = 1600;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('Stockage local des photos indisponible sur cet appareil.'));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('by_match', ['tournamentId', 'matchId']);
      }
    };
    request.onerror = () => reject(request.error || new Error('Impossible d’ouvrir le stockage photo.'));
    request.onsuccess = () => resolve(request.result);
  });
}

async function usingStore<T>(mode: IDBTransactionMode, handler: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      let value: T;
      tx.oncomplete = () => resolve(value);
      tx.onerror = () => reject(tx.error || new Error('Stockage photo indisponible.'));
      tx.onabort = () => reject(tx.error || new Error('Enregistrement photo annulé.'));
      const request = handler(tx.objectStore(STORE));
      request.onsuccess = () => { value = request.result; };
      request.onerror = () => { /* Let the transaction error handler reject. */ };
    });
  } finally { db.close(); }
}

async function compress(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Sélectionne une image PNG, JPG, HEIC compatible ou WebP.');
  if (file.size > MAX_RAW_BYTES) throw new Error('Image trop volumineuse (25 Mo maximum avant compression).');
  // Decode in an <img> for broad mobile browser compatibility.
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Format d’image non pris en charge par cet appareil.'));
      element.src = url;
    });
    const ratio = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth || 1, image.naturalHeight || 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Compression d’image indisponible.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const encoded = (mime: string, quality: number) => new Promise<Blob | null>(resolve => canvas.toBlob(resolve, mime, quality));
    const webp = await encoded('image/webp', .79);
    if (webp?.type === 'image/webp') return webp;
    const jpeg = await encoded('image/jpeg', .82);
    if (!jpeg) throw new Error('Impossible de compresser cette image.');
    return jpeg;
  } finally { URL.revokeObjectURL(url); }
}

export async function listMatchPhotos(tournamentId: string, matchId: string): Promise<MatchEvidence[]> {
  if (!tournamentId || !matchId) return [];
  const result = await usingStore<MatchEvidence[]>('readonly', store => store.index('by_match').getAll([tournamentId, matchId]));
  return (result || []).sort((a, b) => b.capturedAt - a.capturedAt);
}

export async function addMatchPhoto(tournamentId: string, matchId: string, file: File): Promise<MatchEvidence> {
  if (!tournamentId || !matchId) throw new Error('Aucun match sélectionné.');
  const existing = await listMatchPhotos(tournamentId, matchId);
  if (existing.length >= MAX_PHOTOS) throw new Error(`Limite de ${MAX_PHOTOS} photos par rencontre atteinte.`);
  const blob = await compress(file);
  const photo: MatchEvidence = {
    id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    tournamentId,
    matchId,
    name: file.name || 'photo-score.jpg',
    capturedAt: Date.now(),
    size: blob.size,
    mime: blob.type,
    blob,
  };
  await usingStore('readwrite', store => store.put(photo));
  return photo;
}

export async function removeMatchPhoto(tournamentId: string, matchId: string, id: string): Promise<void> {
  // Scope-check the deletion; never allow an ID from another tournament to be removed.
  const entry = await usingStore<MatchEvidence | undefined>('readonly', store => store.get(id));
  if (!entry || entry.tournamentId !== tournamentId || entry.matchId !== matchId) throw new Error('Photo introuvable pour ce match.');
  await usingStore('readwrite', store => store.delete(id));
}

// P32: optional R2 synchronization for published spectator tournaments.
// Local IndexedDB remains the source for offline capture and OCR; server files are private by default.

export type RemoteMatchEvidence = Omit<MatchEvidence,'blob'|'tournamentId'|'matchId'> & { published: boolean };
const PUBLISHED_ID = /^tour-public-[\da-f-]{36}$/i;
const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
function remotePath(publicId:string,matchId:string,photoId?:string){
  if(!PUBLISHED_ID.test(publicId))throw new Error('Publie d’abord la compétition pour synchroniser ses photos.');
  if(!matchId || matchId.length>120)throw new Error('Rencontre invalide.');
  if(photoId && !UUID.test(photoId))throw new Error('Identifiant photo incompatible.');
  return `/api/public-competitions/${encodeURIComponent(publicId)}/photos/${photoId||''}?matchId=${encodeURIComponent(matchId)}`;
}
const guestKeyName = (id:string) => `mss_photo_access_${id}`;
const volatileGuestKeys = new Map<string,string>();
export type PhotoAccessRole = 'reader'|'contributor';
export type PhotoAccessGrant = {id:string;label:string;role:PhotoAccessRole;createdAt:number;expiresAt:number;accountRequired?:boolean;boundUserId?:string|null};
function guestAccessKey(publicId:string):string{
  if(!PUBLISHED_ID.test(publicId))return '';
  if(volatileGuestKeys.has(publicId))return volatileGuestKeys.get(publicId)||'';
  try {return sessionStorage.getItem(guestKeyName(publicId))||'';}catch{return '';}
}
function saveGuestAccessKey(publicId:string,token:string){
  volatileGuestKeys.set(publicId,token);
  try {sessionStorage.setItem(guestKeyName(publicId),token);}catch{/* Session-only code. */}
}
export function forgetMatchPhotoAccess(publicId:string){
  volatileGuestKeys.delete(publicId);
  try {sessionStorage.removeItem(guestKeyName(publicId));}catch{/* No browser storage. */}
}
function accessPath(publicId:string){
  if(!PUBLISHED_ID.test(publicId))throw new Error('Tournoi public invalide.');
  return `/api/public-competitions/${encodeURIComponent(publicId)}/photo-access`;
}
function ownerHeaders(publicId:string):Record<string,string>{
  const key=getSpectatorPublishKey(publicId);
  if(!key)throw new Error('Seul le propriétaire peut modifier la publication des justificatifs.');
  return {'x-competition-publish-key':key};
}
async function evidenceAuthHeaders():Promise<Record<string,string>>{
  try {const {data}=await supabase.auth.getSession();
    const token=String(data?.session?.access_token||'');
    return token?{Authorization:`Bearer ${token}`}:{ };
  }catch{return {}; }
}
async function headersFor(publicId:string,privateRead:boolean):Promise<Record<string,string>>{
  if(!privateRead)return {};
  const owner=getSpectatorPublishKey(publicId);
  if(owner)return {'x-competition-publish-key':owner};
  const auth=await evidenceAuthHeaders();
  const token=guestAccessKey(publicId);
  if(auth.Authorization || token)return {...auth,...(token?{'x-competition-evidence-key':token}:{})};
  throw new Error('Connecte-toi au compte MSS autorisé ou active un code d’invitation.');
}
export function canReadPrivateMatchPhotos(publicId:string):boolean{
  return Boolean(PUBLISHED_ID.test(publicId) && (getSpectatorPublishKey(publicId)||guestAccessKey(publicId)));
}
export async function activateMatchPhotoAccess(publicId:string,token:string):Promise<PhotoAccessRole>{
  const clean=token.trim();
  if(!/^mssphoto\.[\da-f-]{36}\.[\da-f]{64}$/i.test(clean))throw new Error('Format du code d’invitation invalide.');
  const auth=await evidenceAuthHeaders();
  const preflight=await remoteResponse(await fetch(accessPath(publicId),{headers:{...auth,'x-competition-evidence-key':clean},cache:'no-store'}));
  if(preflight.requiresAccount){
    if(!auth.Authorization)throw new Error('Connecte-toi à ton compte MSS avant de valider cette invitation personnelle.');
    const body=await remoteResponse(await fetch(accessPath(publicId),{method:'POST',headers:{...auth,'content-type':'application/json'},body:JSON.stringify({action:'claim',token:clean})}));
    if(body.role!=='reader'&&body.role!=='contributor')throw new Error('Rôle MSS invalide.');
    forgetMatchPhotoAccess(publicId);
    return body.role;
  }
  if(preflight.account){
    forgetMatchPhotoAccess(publicId);
    return preflight.role as PhotoAccessRole;
  }
  if(preflight.role!=='reader'&&preflight.role!=='contributor')throw new Error('Invitation invalide.');
  // Legacy P33 invitations stay session-bound, for compatibility only.
  saveGuestAccessKey(publicId,clean);
  return preflight.role;
}
export async function currentMatchPhotoAccess(publicId:string):Promise<PhotoAccessRole|null>{
  const auth=await evidenceAuthHeaders();
  if(auth.Authorization){
    try {const body=await remoteResponse(await fetch(accessPath(publicId),{headers:auth,cache:'no-store'}));
      if(body.account && (body.role==='reader'||body.role==='contributor'))return body.role;
    }catch{/* No associated MSS role, legacy code may still work. */}
  }
  const code=guestAccessKey(publicId);
  if(!code)return null;
  try {
    const body=await remoteResponse(await fetch(accessPath(publicId),{headers:{'x-competition-evidence-key':code},cache:'no-store'}));
    if(body.role==='reader'||body.role==='contributor')return body.role;
  }catch{/* Expired or revoked. */}
  forgetMatchPhotoAccess(publicId);
  return null;
}
export async function listMatchPhotoGrants(publicId:string):Promise<PhotoAccessGrant[]>{
  const body=await remoteResponse(await fetch(accessPath(publicId),{headers:ownerHeaders(publicId),cache:'no-store'}));
  return Array.isArray(body.grants)?body.grants:[];
}
export async function createMatchPhotoGrant(publicId:string,label:string,role:PhotoAccessRole,days:1|7|30,accountRequired=true):Promise<{token:string;grant:PhotoAccessGrant}>{
  return remoteResponse(await fetch(accessPath(publicId),{method:'POST',headers:{...ownerHeaders(publicId),'content-type':'application/json'},body:JSON.stringify({label,role,days,accountRequired})}));
}
export async function revokeMatchPhotoGrant(publicId:string,id:string):Promise<void>{
  await remoteResponse(await fetch(accessPath(publicId),{method:'DELETE',headers:{...ownerHeaders(publicId),'content-type':'application/json'},body:JSON.stringify({id})}));
}
async function remoteResponse(res:Response){
  const body=await res.json().catch(()=>({}));
  if(!res.ok || !body?.ok)throw new Error(String(body?.error || `Erreur cloud ${res.status}`));
  return body;
}
export function canSyncMatchPhotos(publicId:string):boolean{
  return PUBLISHED_ID.test(publicId) && Boolean(getSpectatorPublishKey(publicId));
}
export async function listRemoteMatchPhotos(publicId:string,matchId:string,privateRead=false):Promise<RemoteMatchEvidence[]>{
  const result=await remoteResponse(await fetch(remotePath(publicId,matchId),{headers:await headersFor(publicId,privateRead),cache:'no-store'}));
  return Array.isArray(result.photos)?result.photos:[];
}
export async function getRemoteMatchPhoto(publicId:string,matchId:string,photoId:string,privateRead=false):Promise<Blob>{
  const res=await fetch(remotePath(publicId,matchId,photoId),{headers:await headersFor(publicId,privateRead),cache:'no-store'});
  if(!res.ok)throw new Error(`Impossible de télécharger la photo (${res.status}).`);
  const blob=await res.blob();
  if(!/^image\/(?:webp|jpeg|png)$/.test(blob.type))throw new Error('Format photo distant invalide.');
  return blob;
}
export async function syncRemoteMatchPhoto(publicId:string,matchId:string,photo:MatchEvidence):Promise<void>{
  if(photo.matchId!==matchId || !UUID.test(photo.id))throw new Error('Photo locale incompatible avec la synchronisation.');
  await remoteResponse(await fetch(remotePath(publicId,matchId,photo.id),{
    method:'PUT',headers:{...await headersFor(publicId,true),'content-type':photo.mime,'x-mss-photo-name':encodeURIComponent(photo.name).slice(0,200)},body:photo.blob,
  }));
}
export async function setRemoteMatchPhotoPublished(publicId:string,matchId:string,photoId:string,published:boolean):Promise<void>{
  await remoteResponse(await fetch(remotePath(publicId,matchId,photoId),{method:'PATCH',headers:{...ownerHeaders(publicId),'content-type':'application/json'},body:JSON.stringify({published})}));
}
export async function deleteRemoteMatchPhoto(publicId:string,matchId:string,photoId:string):Promise<void>{
  await remoteResponse(await fetch(remotePath(publicId,matchId,photoId),{method:'DELETE',headers:ownerHeaders(publicId)}));
}
