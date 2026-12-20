import './register-typescript-relative-imports.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
registerHooks({resolve(specifier,context,next){
  if(specifier==='./navigationMusicCatalog')return {url:'data:text/javascript,export const NAVIGATION_MUSIC_TRACK_IDS=Object.freeze(["stadium_pulse","victory_circuit"]);',shortCircuit:true};
  return next(['./plexMusic','./externalMusic'].includes(specifier)?specifier+'.ts':specifier,context);
}});
const {onRequestGet}=await import('../functions/api/music/config.ts');
const music=await import('../src/lib/musicAccountPlaylists.ts');
const audio=await import('../src/lib/audioPreferences.ts');
const fakeId='294491527201-test-production.apps.googleusercontent.com';
const fakeSpotify='a'.repeat(32);
const env={MSS_MUSIC_YOUTUBE_CLIENT_ID:fakeId,MSS_MUSIC_YOUTUBE_PUBLIC:'false',MSS_MUSIC_YOUTUBE_PILOT:'true',MSS_MUSIC_SPOTIFY_CLIENT_ID:fakeSpotify,MSS_MUSIC_SPOTIFY_PUBLIC:'false',MSS_MUSIC_YOUTUBE_CLIENT_SECRET:'never-serialize-this',FOUNDER_EMAILS:'owner@example.test',SUPABASE_URL:'https://auth.example.test',SUPABASE_ANON_KEY:'test'};
const config=async(token,overrides={})=>{
  const response=await onRequestGet({request:new Request('https://mss.example.test/api/music/config',{headers:token?{authorization:'Bearer '+token}:{}}),env:{...env,...overrides}});
  assert.match(response.headers.get('cache-control'),/no-store/);assert.equal(response.headers.get('vary'),'Authorization');
  const data=await response.json();assert.ok(!JSON.stringify(data).includes('never-serialize-this'));return data;
};
let verifyCount=0;
globalThis.fetch=async(input,init)=>{
  assert.equal(input,'https://auth.example.test/auth/v1/user');verifyCount++;
  const founder=init.headers.authorization==='Bearer founder';
  return new Response(JSON.stringify({id:'mss-user',email:founder?'owner@example.test':'other@example.test',email_confirmed_at:'2026-01-01'}));
};
let data=await config();assert.equal(data.providers.youtube.status,'pending');assert.equal(data.providers.youtube.clientId,undefined);assert.equal(verifyCount,0);assert.equal(data.providers.plexamp.status,'ready');assert.equal(data.providers.deezer.status,'pending');
data=await config('stranger');assert.equal(data.providers.youtube.status,'pending');
data=await config('founder');assert.equal(data.providers.youtube.clientId,fakeId);assert.equal(data.providers.spotify,undefined);
data=await config(undefined,{MSS_MUSIC_YOUTUBE_PUBLIC:'true'});assert.equal(data.providers.youtube.clientId,fakeId);
data=await config(undefined,{MSS_MUSIC_YOUTUBE_PUBLIC:'true',MSS_MUSIC_YOUTUBE_CLIENT_ID:'914999069307-test.apps.googleusercontent.com'});assert.equal(data.providers.youtube.status,'pending');
data=await config(undefined,{MSS_MUSIC_YOUTUBE_CLIENT_ID:'',VITE_MUSIC_YOUTUBE_CLIENT_ID:fakeId,MSS_MUSIC_YOUTUBE_PUBLIC:'true'});assert.equal(data.providers.youtube.clientId,fakeId);
let callback,scopeOptions,revocations=0,apiCount=0;
const storage=new Map([['dc_audio_preferences_v2',JSON.stringify({musicProvider:'youtube',externalPlaylists:{youtube:'https://www.youtube.com/playlist?list=PLold'},navigationVolume:0.42,masterEnabled:false})]]);
class FakeWindow extends EventTarget {};
const win=new FakeWindow();win.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
win.google={accounts:{oauth2:{initTokenClient:opts=>{scopeOptions=opts;callback=opts.callback;return {requestAccessToken(){}};},revoke:()=>revocations++}}};globalThis.window=win;
assert.equal(audio.getAudioPreferences().musicProvider,'mss');assert.equal(audio.getAudioPreferences().navigationVolume,0.42);assert.equal(audio.getAudioPreferences().masterEnabled,false);assert.ok(!storage.get(audio.AUDIO_PREFERENCES_STORAGE_KEY).includes('PLold'));
audio.updateAudioPreferences({musicProvider:'youtube',externalPlaylists:{youtube:'https://www.youtube.com/playlist?list=PLprivate'}});assert.equal(audio.getAudioPreferences().musicProvider,'youtube');assert.ok(!storage.get(audio.AUDIO_PREFERENCES_STORAGE_KEY).includes('PLprivate'));audio.updateAudioPreferences({navigationVolume:0.3});assert.equal(audio.getAudioPreferences().externalPlaylists.youtube,'https://www.youtube.com/playlist?list=PLprivate');audio.clearExternalMusicSelection();assert.deepEqual(audio.getAudioPreferences().externalPlaylists,{});
let configReply={version:1,providers:{youtube:{status:'ready',clientId:fakeId}}};let resolveStale;
globalThis.fetch=async(input,init)=>{
  if(input==='/api/music/config') {assert.equal(init.cache,'no-store');if(resolveStale===null)return new Promise(resolve=>{resolveStale=resolve;});return new Response(JSON.stringify(configReply));}
  apiCount++;assert.equal(init.headers.Authorization,'Bearer user-music-token');assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');
  const u=new URL(input);return new Response(JSON.stringify(u.pathname.endsWith('/channels')?{items:[{snippet:{title:'Personal channel'}}]}:{items:[{id:'PLprivate',snippet:{title:'Personal playlist'}}]}));
};
music.setMusicAccountOwner('owner-a');await music.loadMusicConnectConfig('owner-a','fake-mss-token');assert.equal(music.accountClientIds.youtube,fakeId);
let pending=music.connectMusicAccount('youtube','owner-a');assert.equal(scopeOptions.scope,'https://www.googleapis.com/auth/youtube.readonly');assert.equal(scopeOptions.include_granted_scopes,false);callback({access_token:'user-music-token',expires_in:3600,scope:scopeOptions.scope});let account=await pending;assert.equal(account.playlists[0].name,'Personal playlist');assert.equal(music.getMusicAccount('youtube','owner-b'),null);assert.ok(!JSON.stringify([...storage]).includes('user-music-token'));
music.disconnectMusicAccount('youtube','owner-a');assert.equal(revocations,0);assert.equal(music.getMusicAccount('youtube','owner-a'),null);
pending=music.connectMusicAccount('youtube','owner-a');const previousCount=apiCount;music.setMusicAccountOwner('owner-b');callback({access_token:'user-music-token',expires_in:3600});await assert.rejects(pending,/annulée/);assert.equal(apiCount,previousCount);assert.equal(music.getMusicAccount('youtube','owner-b'),null);await assert.rejects(music.connectMusicAccount('youtube','owner-a'),/modifiée/);assert.equal(music.accountClientIds.youtube,'');
resolveStale=null;const stale=music.loadMusicConnectConfig('owner-b');music.setMusicAccountOwner('owner-c');resolveStale(new Response(JSON.stringify(configReply)));await stale;assert.equal(music.accountClientIds.youtube,'');
await music.loadMusicConnectConfig('owner-c');pending=music.connectMusicAccount('youtube','owner-c');callback({access_token:'user-music-token',expires_in:3600});await pending;const now=Date.now;Date.now=()=>now()+3601000;assert.equal(music.getMusicAccount('youtube','owner-c'),null);assert.equal(music.hasExpiredMusicAccount('youtube','owner-c'),true);Date.now=now;
configReply={version:1,providers:{youtube:{status:'pending'}}};await music.loadMusicConnectConfig('owner-c',undefined,true);assert.equal(music.accountClientIds.youtube,'');assert.equal(music.getMusicAccount('youtube','owner-c'),null);music.setMusicAccountOwner(null);
const component=fs.readFileSync(new URL('../src/components/settings/MusicAccountPlaylists.tsx',import.meta.url),'utf8');assert.ok(component.includes('CONNECTER MON COMPTE'));assert.ok(!/configureMusicClientId|Modifier l’identifiant public|portail développeur|Client ID public/.test(component));
console.log('MSS MUSIC CONNECT P1/P2 OK — configuration centralisée, pilote vérifié, ouverture contrôlée, sessions isolées, OAuth lecture seule, migration locale, expiration et annulation.');
