import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){if(s==='./navigationMusicCatalog')return {url:'data:text/javascript,export const NAVIGATION_MUSIC_TRACK_IDS=Object.freeze(["stadium_pulse","victory_circuit"]);',shortCircuit:true};return n(s==='./externalMusic'?'./externalMusic.ts':s,c);}});
const store=new Map();const w=new EventTarget();w.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};globalThis.window=w;
// Two independent module sessions sharing the browser's persisted preferences.
const a=await import('../src/lib/audioPreferences.ts?tab=a');const b=await import('../src/lib/audioPreferences.ts?tab=b');
const memory=await import('../src/lib/musicAccountMemory.ts');
a.updateAudioPreferences({masterEnabled:true,navigationMusicEnabled:true,gameplaySfxEnabled:true,uiSfxEnabled:true,navigationVolume:.42});
let other;const unsub=b.subscribeAudioPreferences(p=>other=p);
for(const [provider,url] of [['youtube','https://www.youtube.com/playlist?list=PLtest'],['plexamp','plex://playlist/server/123']]){
  // Use the canonical Plex URL form from externalMusic.ts.
  const actual=provider==='plexamp'?'https://app.plex.tv/desktop/#!/server/server/details?key=%2Fplaylists%2F123':url;
  const valid=(await import('../src/lib/externalMusic.ts')).parseMusicPlaylist(provider,actual);
  assert.ok(valid,`valid ${provider} URL`);
  a.updateAudioPreferences({musicProvider:provider,externalPlaylists:{[provider]:valid.url},navigationMusicEnabled:true});
  assert.equal(a.getAudioPreferences().musicProvider,provider);
  assert.equal(a.getAudioPreferences().navigationMusicEnabled,false);
  const evt=new Event('storage');Object.defineProperty(evt,'key',{value:a.AUDIO_PREFERENCES_STORAGE_KEY});w.dispatchEvent(evt);
  assert.equal(other.musicProvider,'mss');assert.equal(other.navigationMusicEnabled,false);assert.equal(other.masterEnabled,true);assert.equal(other.gameplaySfxEnabled,true);assert.equal(other.uiSfxEnabled,true);
  const saved=JSON.parse(store.get(a.AUDIO_PREFERENCES_STORAGE_KEY));assert.deepEqual(saved.externalPlaylists,{});assert.equal(saved.musicProvider,'mss');assert.equal(saved.navigationVolume,.42);
  a.clearExternalMusicSelection();assert.equal(a.getAudioPreferences().navigationMusicEnabled,false,'do not restart soundtrack on disconnect');
  a.updateAudioPreferences({musicProvider:'mss',navigationMusicEnabled:true});assert.equal(b.getAudioPreferences().navigationMusicEnabled,true);
}
unsub();memory.rememberMusicAccount('a','plexamp','Test profile');assert.equal(memory.readMusicAccountHint('a').name,'Test profile');assert.equal(memory.readMusicAccountHint('b'),null);memory.forgetMusicAccount('a','plexamp');assert.equal(memory.readMusicAccountHint('a'),null);
const nav=readFileSync('src/components/NavigationBackgroundMusic.tsx','utf8');assert.match(nav,/const audioOn = !muted && prefs.masterEnabled;/);assert.match(nav,/claimExternalMusicFocus\(owner\);\s*suspendNavigationMusicForExternal\(\)/);assert.match(nav,/audioRef.current.volume = 0/);assert.match(nav,/claimExternalMusicFocus\(focusOwner.current\);\s*suspendMssMusic\(\);\s*suspendNavigationMusicForExternal\(\)/);
const css=readFileSync('src/styles/competition-music-dock-p10.css','utf8');assert.match(css,/left:50%!important;top:50%!important;transform:translate\(-50%,-50%\)/);assert.match(css,/height:200px!important;min-width:200px!important/);
console.log('P12 OK — ambient off persisted across tab sessions, no master/SFX mutation, manual resume, account hints isolated, compact CSS contract');
