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
