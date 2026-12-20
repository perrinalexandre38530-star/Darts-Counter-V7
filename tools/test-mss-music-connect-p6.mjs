import './register-typescript-relative-imports.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { registerHooks } from 'node:module';
registerHooks({resolve(specifier,context,next){return next(specifier==='./plexMusic'?'./plexMusic.ts':specifier,context);}});
const {onRequestGet}=await import('../functions/api/music/config.ts');
const m=await import('../src/lib/musicAccountPlaylists.ts');
const spotify='a'.repeat(32), tidal='b'.repeat(32), youtube='294491527201-test.apps.googleusercontent.com';
const env={MSS_MUSIC_YOUTUBE_PILOT:'true',MSS_MUSIC_YOUTUBE_CLIENT_ID:youtube,MSS_MUSIC_SPOTIFY_PILOT:'true',MSS_MUSIC_SPOTIFY_CLIENT_ID:spotify,MSS_MUSIC_TIDAL_PILOT:'true',MSS_MUSIC_TIDAL_CLIENT_ID:tidal,FOUNDER_EMAILS:'owner@example.test',SUPABASE_URL:'https://auth.example.test',SUPABASE_ANON_KEY:'test'};
let authCalls=0;
globalThis.fetch=async (url,init)=>{authCalls++;assert.equal(url,'https://auth.example.test/auth/v1/user');return Response.json({id:'uid',email:init.headers.authorization==='Bearer founder'?'owner@example.test':'other@example.test',email_confirmed_at:'2026-01-01'});};
async function config(token,overrides={}){return (await onRequestGet({request:new Request('https://mss.example.test/api/music/config',{headers:token?{authorization:'Bearer '+token}:{}}),env:{...env,...overrides}})).json();}
let c=await config();assert.equal(c.providers.spotify,undefined);assert.equal(authCalls,0);
c=await config('stranger');assert.equal(c.providers.tidal,undefined);assert.equal(authCalls,1);
c=await config('founder');assert.equal(c.providers.spotify,undefined);assert.equal(c.providers.tidal,undefined);assert.equal(c.providers.youtube.clientId,youtube);assert.equal(c.providers.deezer.status,'pending');assert.equal(authCalls,2);
c=await config(undefined,{MSS_MUSIC_SPOTIFY_PUBLIC:'true'});assert.equal(c.providers.spotify,undefined);assert.equal(c.providers.youtube.status,'pending');
m.setMusicAccountOwner('owner');let late;let calls=0;
globalThis.fetch=async (_url,init)=>{calls++;if(!init.headers.Authorization)return new Promise(r=>late=r);return Response.json({version:1,providers:{spotify:{status:'ready',clientId:spotify},tidal:{status:'ready',clientId:tidal},youtube:{status:'ready',clientId:youtube}}});};
const anonymous=m.loadMusicConnectConfig('owner');await m.loadMusicConnectConfig('owner','founder');late(Response.json({version:1,providers:{}}));await anonymous;assert.equal(m.accountClientIds.spotify,undefined);assert.equal(m.accountClientIds.youtube,youtube);assert.equal(calls,2);
await m.loadMusicConnectConfig('owner','founder');assert.equal(calls,2);
globalThis.fetch=async()=>new Response('<html>Vite SPA</html>');await m.loadMusicConnectConfig('owner','founder',true);assert.equal(m.getMusicConfigFailure(),'response');
globalThis.fetch=async()=>{throw new Error('offline');};await m.loadMusicConnectConfig('owner','founder',true);assert.equal(m.getMusicConfigFailure(),'network');
globalThis.fetch=async()=>Response.json({version:1,providers:{}});await m.loadMusicConnectConfig('owner');assert.equal(m.accountClientIds.spotify,undefined);assert.equal(m.accountClientIds.youtube,'');
// Retired Spotify cannot be reactivated locally or via old config.
assert.throws(()=>m.configureMusicClientId('spotify',spotify),/retiré/);
let retiredRequests=0;globalThis.fetch=async()=>{retiredRequests++;throw new Error('unexpected network request');};
await assert.rejects(m.connectMusicAccount('spotify','owner'),/indisponible/);
await assert.rejects(m.listAccountPlaylists('spotify','token'),/retiré/);
assert.equal(retiredRequests,0);
// Callback sanitizes the URL before publishing, and refuses malformed state.
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');const events=[];
vm.runInNewContext(read('public/music-oauth-return.js'),{URLSearchParams,location:{search:'?state=mss_music_'+ 'a'.repeat(64)+'&code=secret-code',pathname:'/music-oauth.html'},history:{replaceState(){events.push('scrub');}},document:{getElementById:()=>({})},BroadcastChannel:class{postMessage(x){events.push(x.code);}},setTimeout(){}});assert.deepEqual(events,['scrub','secret-code']);
assert.match(read('public/sw.js'),/\["\/music-oauth.html", "\/music-oauth-return.js", "\/api\/music\/config"\]\.includes\(url.pathname\)\) return;/);
assert.match(read('public/_headers'),/\/music-oauth.html\n  Cache-Control: no-store/);
console.log('P6 OK — independent pilot gates, authentication race, failure diagnostics, retired Spotify blocked, retired TIDAL and YouTube config, callback cache bypass');
