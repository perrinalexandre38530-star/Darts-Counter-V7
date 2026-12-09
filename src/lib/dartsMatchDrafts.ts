/**
 * Sauvegardes locales des parties Darts non terminées.
 * Une clé par jeu évite de confondre un jeu principal avec sa variante.
 * P8 synchronise uniquement les brouillons attribués. History V4 reste la source des parties terminées.
 */
export type DartsDraftMode = "five_lives" | "chase" | "halve_it" | "split_score";

export type DartsMatchDraft<T = Record<string, unknown>> = {
  version: 1;
  mode: DartsDraftMode;
  savedAt: number;
  config: Record<string, any>;
  snapshot: T;
};

const PREFIX = "mss_darts_unfinished_v1_";
const MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;
const MAX_CHARS = 600_000;
export const DARTS_DRAFT_MODES = ["five_lives", "chase", "halve_it", "split_score"] as const;
const MODES = new Set<DartsDraftMode>(DARTS_DRAFT_MODES);
export const DARTS_DRAFT_CHANGE_EVENT = "mss:darts-draft-change";
export const DARTS_DRAFT_SYNC_EVENT = "mss:darts-draft-sync-state";
// Les anciens brouillons n'avaient pas de propriétaire. Ils restent accessibles
// UNIQUEMENT en mode local ou après reprise manuelle explicite du propriétaire.
const storageKey = (mode: DartsDraftMode, scope?: string | null) => {
  const owner = String(scope || "").trim();
  return owner ? `${PREFIX}account_v2_${encodeURIComponent(owner)}_${mode}` : `${PREFIX}${mode}`;
};

const markerKey = (mode: DartsDraftMode, scope: string) => `mss_draft_p8_deleted:${encodeURIComponent(scope)}:${mode}`;
function announce(mode: DartsDraftMode, scope?: string | null, remote = false) {
  try { window.dispatchEvent(new CustomEvent(DARTS_DRAFT_CHANGE_EVENT, { detail: { mode, scope, remote } })); } catch {}
}
const active = new Map<string, number>();
export function isDartsDraftPlaying(mode: DartsDraftMode, scope: string): boolean {
  return (active.get(storageKey(mode,scope)) || 0) > 0;
}
export function beginDartsDraftSession(mode: DartsDraftMode, scope?: string | null): () => void {
  const key = storageKey(mode,scope);
  active.set(key,(active.get(key)||0)+1);
  return () => { const count = (active.get(key)||1)-1; if (count) active.set(key,count); else active.delete(key); announce(mode,scope); };
}
export function parseDartsDraftSyncValue(raw: string, mode: DartsDraftMode): any {
  if (typeof raw !== "string" || raw.length > MAX_CHARS || !MODES.has(mode)) throw new Error("P8_INVALID_DRAFT");
  const v=JSON.parse(raw);
  if (!v || v.version!==1 || v.mode!==mode) throw new Error("P8_INVALID_DRAFT");
  if (v.deletedAt!==undefined) {
    if (!Number.isSafeInteger(v.deletedAt) || v.deletedAt<=0 || typeof v.matchId!=="string" || !v.matchId || v.config || v.snapshot) throw new Error("P8_INVALID_DELETE");
    return v;
  }
  if (!Number.isSafeInteger(v.savedAt) || v.savedAt<=0 || !v.config || typeof v.config!=="object" || Array.isArray(v.config) || !v.snapshot || typeof v.snapshot!=="object" || Array.isArray(v.snapshot)) throw new Error("P8_INVALID_DRAFT");
  // Refuse rather than silently redact a recovered snapshot. The normal writer already strips inline images.
  const walk=(x:any,depth=0):void=>{ if(depth>100) throw new Error("P8_INVALID_DEPTH"); if(typeof x==="string" && /^data:/i.test(x.trim())) throw new Error("P8_INLINE_MEDIA"); if(x && typeof x==="object") for(const [k,val] of Object.entries(x)) { if(/(^|_)(password|passwd|secret|access_token|refresh_token|authorization|pkce|code_verifier)($|_)/i.test(k)&&val!=null) throw new Error("P8_PRIVATE_FIELD"); walk(val,depth+1); } };
  walk(v);
  return v;
}
export function dartsDraftIdentity(v:any):string { return String(v?.matchId || v?.snapshot?.matchId || v?.config?.id || v?.config?.sessionId || "").trim(); }
// Read errors are deliberately not interpreted as an absent draft.
export function readDartsDraftSyncValue(mode:DartsDraftMode, scope:string):string|null {
  if(!scope || !MODES.has(mode)) throw new Error("P8_SCOPE_REQUIRED");
  const raw=localStorage.getItem(storageKey(mode,scope)) ?? localStorage.getItem(markerKey(mode,scope));
  if(raw!==null) parseDartsDraftSyncValue(raw,mode);
  return raw;
}
export function applyDartsDraftSyncValue(mode:DartsDraftMode, scope:string, expected:string|null, raw:string):boolean {
  if(!scope || isDartsDraftPlaying(mode,scope) || readDartsDraftSyncValue(mode,scope)!==expected) return false;
  const v=parseDartsDraftSyncValue(raw,mode);
  if(v.deletedAt!==undefined) { localStorage.setItem(markerKey(mode,scope),raw); localStorage.removeItem(storageKey(mode,scope)); }
  else { localStorage.setItem(storageKey(mode,scope),raw); localStorage.removeItem(markerKey(mode,scope)); }
  if(readDartsDraftSyncValue(mode,scope)!==raw) return false;
  announce(mode,scope,true); return true;
}

export function readDartsMatchDraft<T = Record<string, unknown>>(mode: DartsDraftMode, scope?: string | null): DartsMatchDraft<T> | null {
  if (!MODES.has(mode)) return null;
  try {
    const raw = localStorage.getItem(storageKey(mode, scope));
    if (!raw || raw.length > MAX_CHARS) return null;
    const value = JSON.parse(raw);
    if (!value || value.version !== 1 || value.mode !== mode || !Number.isFinite(value.savedAt)
      || value.savedAt > Date.now() + 60_000 || Date.now() - value.savedAt > MAX_AGE_MS
      || !value.config || typeof value.config !== "object" || Array.isArray(value.config)
      || !value.snapshot || typeof value.snapshot !== "object" || Array.isArray(value.snapshot)) return null;
    return value as DartsMatchDraft<T>;
  } catch { return null; }
}

export function writeDartsMatchDraft<T>(mode: DartsDraftMode, config: Record<string, any>, snapshot: T, scope?: string | null): boolean {
  if (!MODES.has(mode)) return false;
  try {
    // Ne pas conserver d'avatars base64 ni de fichiers médias dans le stockage local.
    // Les profils et leurs images sont résolus par l'application au chargement.
    const previousRaw=localStorage.getItem(storageKey(mode,scope));
    const previousStamp=previousRaw?.match(/^\{"version":1,"mode":"[^"\\]+","savedAt":(\d+),/);
    let lastTime=Number(previousStamp?.[1]||0);
    if(scope&&!previousRaw) { try {lastTime=Number(JSON.parse(localStorage.getItem(markerKey(mode,scope))||"null")?.deletedAt||0);}catch{} }
    const savedAt=Math.max(Date.now(),Math.min(lastTime+1,Date.now()+60_000));
    const encoded = JSON.stringify({ version: 1, mode, savedAt, config, snapshot }, (key, value) => {
      if (typeof value === "string" && (value.startsWith("data:image/") || value.length > 100_000)) return null;
      return value;
    });
    if (encoded.length > MAX_CHARS) return false;
    if(previousRaw && previousStamp) {
      // Compare only the generated timestamp field, without parsing/stringifying a second full state.
      const comparable=previousRaw.replace(/"savedAt":\d+,/,`"savedAt":${savedAt},`); if(comparable===encoded)return true;
    }
    localStorage.setItem(storageKey(mode, scope), encoded);
    if(scope) { try { localStorage.removeItem(markerKey(mode,scope)); } catch {} }
    announce(mode,scope);
    return true;
  } catch { return false; }
}

export function clearDartsMatchDraft(mode: DartsDraftMode, scope?: string | null): void {
  if(!MODES.has(mode)) return;
  try {
    const key=storageKey(mode,scope);
    const existing=localStorage.getItem(key);
    if(existing===null) return; // absence is never a delete instruction
    if(scope) {
      let id="", lastTime=0; try { const old=JSON.parse(existing);id=dartsDraftIdentity(old);lastTime=Number(old.savedAt||0); } catch {}
      // A corrupted/anonymous snapshot can be cleared locally, but cannot delete a remote match.
      if(id) localStorage.setItem(markerKey(mode,scope),JSON.stringify({version:1,mode,deletedAt:Math.max(Date.now(),Math.min(lastTime+1,Date.now()+60_000)),matchId:id}));
    }
    localStorage.removeItem(key); announce(mode,scope);
  } catch {}
}

/** Un ancien brouillon sans compte ne doit jamais être importé automatiquement. */
export function hasUnassignedLegacyDartsMatchDraft(mode: DartsDraftMode, scope?: string | null): boolean {
  return !!String(scope || "").trim() && !readDartsMatchDraft(mode, scope) && !!readDartsMatchDraft(mode);
}

/** Import explicite d'un seul ancien brouillon après confirmation de l'utilisateur.
 * Une copie réussie est vérifiée AVANT suppression de l'ancienne clé.
 */
export function claimLegacyDartsMatchDraft(mode: DartsDraftMode, scope?: string | null): boolean {
  if (!MODES.has(mode) || !String(scope || "").trim()) return false;
  try {
    if (readDartsMatchDraft(mode, scope)) return false; // Ne jamais écraser le brouillon du compte.
    if (!readDartsMatchDraft(mode)) return false;
    const raw = localStorage.getItem(storageKey(mode));
    if (!raw) return false;
    localStorage.setItem(storageKey(mode, scope), raw);
    if (!readDartsMatchDraft(mode, scope)) {
      localStorage.removeItem(storageKey(mode, scope));
      return false;
    }
    localStorage.removeItem(storageKey(mode));
    try { localStorage.removeItem(markerKey(mode,String(scope))); } catch {}
    announce(mode,scope);
    return true;
  } catch { return false; }
}
