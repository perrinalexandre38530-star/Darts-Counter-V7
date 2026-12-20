import './register-typescript-relative-imports.mjs';
// P14 intentionally retires TIDAL, including stale OAuth configuration.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({resolve(s,c,n){return n(s==='./plexMusic'?'./plexMusic.ts':s,c);}});
const music=await import('../src/lib/musicAccountPlaylists.ts');
const {MUSIC_PROVIDERS,parseMusicPlaylist}=await import('../src/lib/externalMusic.ts');
const {onRequestGet}=await import('../functions/api/music/config.ts');
let calls=0;globalThis.fetch=async()=>{calls++;throw Error('Retired service must not access network');};
assert.ok(!MUSIC_PROVIDERS.includes('tidal'));assert.equal(parseMusicPlaylist('tidal','https://tidal.com/browse/playlist/01234567-0123-4567-89ab-0123456789ab'),null);
music.setMusicAccountOwner('owner');assert.throws(()=>music.configureMusicClientId('tidal','a'.repeat(32)),/retiré/);assert.equal(music.accountClientIds.tidal,'');
await assert.rejects(music.connectMusicAccount('tidal','owner'),/indisponible/);await assert.rejects(music.listAccountPlaylists('tidal','token'),/retiré/);
const response=await onRequestGet({request:new Request('https://mss.example/api/music/config'),env:{MSS_MUSIC_TIDAL_PUBLIC:'true',MSS_MUSIC_TIDAL_PILOT:'true',MSS_MUSIC_TIDAL_CLIENT_ID:'a'.repeat(32)}});
assert.equal((await response.json()).providers.tidal,undefined);assert.equal(calls,0);
console.log('P14 TIDAL retirement OK — no UI, no config, no authentication, no API calls');
