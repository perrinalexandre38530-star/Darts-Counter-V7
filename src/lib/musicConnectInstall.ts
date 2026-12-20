// Set these URLs only after the corresponding store listing is approved.
// A blank URL intentionally never advertises a working public installation.
export type MusicBrowser = 'chrome'|'edge'|'firefox';
export const MUSIC_CONNECT_STORE_URLS: Record<MusicBrowser,string> = {
  chrome: '',
  edge: '',
  firefox: '',
};
// Chrome responsive emulation can replace the UA but retain the Windows host platform.
export function musicConnectDesktopHost(platform: string): boolean { return /^Win(?:32|64|dows)/i.test(platform); }
export function musicConnectBrowser(ua: string, platform = ''): MusicBrowser|null {
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua) && !musicConnectDesktopHost(platform)) return null;
  if (/\bEdg\//i.test(ua)) return 'edge';
  if (/\bFirefox\//i.test(ua)) return 'firefox';
  if (/\bChrome\//i.test(ua) && !/\bOPR\//i.test(ua)) return 'chrome';
  return null;
}
export function musicConnectStoreUrl(browser: MusicBrowser|null, urls = MUSIC_CONNECT_STORE_URLS): string|null {
  if (!browser) return null;
  try {
    const u = new URL(urls[browser]);
    if (u.protocol!=='https:' || u.username || u.password || u.port || u.search || u.hash) return null;
    const valid = browser==='chrome' ? u.hostname==='chromewebstore.google.com' && /^\/detail\/(?:[a-z0-9-]+\/)?[a-p]{32}\/?$/i.test(u.pathname)
      : browser==='edge' ? u.hostname==='microsoftedge.microsoft.com' && /^\/addons\/detail\/(?:[a-z0-9-]+\/)?[a-p]{32}\/?$/i.test(u.pathname)
      : u.hostname==='addons.mozilla.org' && /^\/(?:[a-z-]+\/)?firefox\/addon\/[a-z0-9-]+\/?$/i.test(u.pathname);
    return valid ? u.href : null;
  } catch { return null; }
}
export function isMusicConnectDev(url: string): boolean {
  try { const u=new URL(url); return !u.username&&!u.password&&((u.protocol==='https:'&&!u.port&&/^dartscounter[a-z0-9-]*\.(?:local-corp\.)?webcontainer\.io$/.test(u.hostname))||(['http:','https:'].includes(u.protocol)&&['localhost','127.0.0.1'].includes(u.hostname)&&['5173','4173'].includes(u.port))); } catch { return false; }
}
const INTENT='mss_music_browser_install_intent_v1';
const TTL=15*60*1000;
// Only the explicit "install and activate" action records consent. Tab-local and expiring.
export function beginMusicConnectInstall(){try{sessionStorage.setItem(INTENT,String(Date.now()));}catch{/* optional */}}
export function cancelMusicConnectInstall(){try{sessionStorage.removeItem(INTENT);}catch{/* optional */}}
export function consumeMusicConnectInstall():boolean{
  try{const raw=sessionStorage.getItem(INTENT);sessionStorage.removeItem(INTENT);if(!raw)return false;const age=Date.now()-Number(raw);return Number.isFinite(age)&&age>=0&&age<=TTL;}catch{return false;}
}
