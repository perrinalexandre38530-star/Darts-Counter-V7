export type RememberedMusicProvider = 'youtube' | 'plexamp' | 'tidal';
const PREFIX = 'mss.music.last-account.v1:';
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;
type Hint = { provider: RememberedMusicProvider; name: string; at: number };
const key = (owner: string | null) => PREFIX + encodeURIComponent(owner ?? 'local');
export function readMusicAccountHint(owner: string | null): Hint | null {
  try {
    const k = key(owner), raw = window.localStorage.getItem(k);
    if (!raw) return null;
    const h = JSON.parse(raw);
    if (!['youtube','plexamp'].includes(h?.provider) || typeof h.name !== 'string' || h.name.length > 150 || !Number.isFinite(h.at) || h.at > Date.now() || Date.now()-h.at >= MAX_AGE) { window.localStorage.removeItem(k); return null; }
    return { provider:h.provider, name:h.name, at:h.at };
  } catch { return null; }
}
export function rememberMusicAccount(owner: string | null, provider: RememberedMusicProvider, name: string) {
  if(provider==='tidal')return;
  try { window.localStorage.setItem(key(owner), JSON.stringify({provider,name:String(name).slice(0,150),at:Date.now()})); } catch {}
}
export function forgetMusicAccount(owner: string | null, provider: RememberedMusicProvider) {
  try { if(readMusicAccountHint(owner)?.provider===provider) window.localStorage.removeItem(key(owner)); } catch {}
}
