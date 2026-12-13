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
let c=await config();assert.equal(c.providers.spotify.status,'pending');assert.equal(authCalls,0);
c=await config('stranger');assert.equal(c.providers.tidal.status,'pending');assert.equal(authCalls,1);
c=await config('founder');assert.equal(c.providers.spotify.clientId,spotify);assert.equal(c.providers.tidal.clientId,tidal);assert.equal(c.providers.youtube.clientId,youtube);assert.equal(c.providers.deezer.status,'pending');assert.equal(authCalls,2);
c=await config(undefined,{MSS_MUSIC_SPOTIFY_PUBLIC:'true'});assert.equal(c.providers.spotify.clientId,spotify);assert.equal(c.providers.youtube.status,'pending');
m.setMusicAccountOwner('owner');let late;let calls=0;
globalThis.fetch=async (_url,init)=>{calls++;if(!init.headers.Authorization)return new Promise(r=>late=r);return Response.json({version:1,providers:{spotify:{status:'ready',clientId:spotify},tidal:{status:'ready',clientId:tidal},youtube:{status:'ready',clientId:youtube}}});};
const anonymous=m.loadMusicConnectConfig('owner');await m.loadMusicConnectConfig('owner','founder');late(Response.json({version:1,providers:{}}));await anonymous;assert.equal(m.accountClientIds.spotify,spotify);assert.equal(m.accountClientIds.youtube,youtube);assert.equal(calls,2);
await m.loadMusicConnectConfig('owner','founder');assert.equal(calls,2);
globalThis.fetch=async()=>new Response('<html>Vite SPA</html>');await m.loadMusicConnectConfig('owner','founder',true);assert.equal(m.getMusicConfigFailure(),'response');
globalThis.fetch=async()=>{throw new Error('offline');};await m.loadMusicConnectConfig('owner','founder',true);assert.equal(m.getMusicConfigFailure(),'network');
globalThis.fetch=async()=>Response.json({version:1,providers:{}});await m.loadMusicConnectConfig('owner');assert.equal(m.accountClientIds.spotify,'');assert.equal(m.accountClientIds.youtube,'');
// Spotify PKCE, pagination, followed/private playlists, refresh token kept in memory.
m.configureMusicClientId('spotify',spotify);globalThis.location={origin:'https://mss.example.test'};
let channel,params,tokenCount=0,deny=false,revokeRefresh=false;
globalThis.BroadcastChannel=class{constructor(state){this.state=state;channel=this;}close(){}};
globalThis.window={setTimeout,open(){return {location:{set href(value){const u=new URL(value);assert.equal(u.origin,'https://accounts.spotify.com');params=u.searchParams;queueMicrotask(()=>channel.onmessage({data:{state:channel.state,code:'mock-code'}}));}},close(){}}}};
globalThis.fetch=async (input,init)=>{const u=new URL(input);if(u.origin==='https://accounts.spotify.com'){tokenCount++;assert.equal(u.pathname,'/api/token');assert.equal(init.body.get('client_id'),spotify);if(init.body.get('grant_type')==='refresh_token'){assert.equal(init.body.get('refresh_token'),'refresh');return revokeRefresh?new Response(null,{status:400}):Response.json({access_token:'access',expires_in:3600});}assert.equal(init.body.get('redirect_uri'),'https://mss.example.test/music-oauth.html');assert.ok(!init.body.has('client_secret'));const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(init.body.get('code_verifier')));assert.equal(Buffer.from(digest).toString('base64url'),params.get('code_challenge'));return Response.json({access_token:'access',refresh_token:'refresh',expires_in:3600,scope:deny?'user-read-private':params.get('scope')});}assert.equal(u.origin,'https://api.spotify.com');assert.equal(init.headers.Authorization,'Bearer access');if(u.pathname==='/v1/me')return Response.json({account_id:'account-123'});assert.equal(u.pathname,'/v1/me/playlists');return Response.json(u.searchParams.get('offset')==='0'?{items:[{id:'a'.repeat(22),name:'Owned',items:{total:42}}],next:'https://api.spotify.com/v1/me/playlists?offset=1'}:{items:[{id:'b'.repeat(22),name:'Followed',tracks:{total:5}}],next:null});};
let a=await m.connectMusicAccount('spotify','owner');assert.equal(a.name,'account-123');assert.equal(a.playlists.length,2);assert.equal(a.playlists[0].trackCount,42);assert.equal(a.playlists[1].trackCount,5);assert.equal(m.getMusicAccount('spotify','other'),null);await m.connectMusicAccount('spotify','owner',true);assert.equal(tokenCount,1);
const clock=Date.now;Date.now=()=>clock()+3601000;await m.connectMusicAccount('spotify','owner',true);assert.equal(tokenCount,2);Date.now=()=>clock()+7202000;revokeRefresh=true;await assert.rejects(m.connectMusicAccount('spotify','owner',true),/expirée/);assert.equal(m.getMusicAccount('spotify','owner'),null);Date.now=clock;
deny=true;await assert.rejects(m.connectMusicAccount('spotify','owner'),/insuffisantes/);assert.equal(m.getMusicAccount('spotify','owner'),null);
// Callback sanitizes the URL before publishing, and refuses malformed state.
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');const events=[];
vm.runInNewContext(read('public/music-oauth-return.js'),{URLSearchParams,location:{search:'?state=mss_music_'+ 'a'.repeat(64)+'&code=secret-code',pathname:'/music-oauth.html'},history:{replaceState(){events.push('scrub');}},document:{getElementById:()=>({})},BroadcastChannel:class{postMessage(x){events.push(x.code);}},setTimeout(){}});assert.deepEqual(events,['scrub','secret-code']);
assert.match(read('public/sw.js'),/\["\/music-oauth.html", "\/music-oauth-return.js", "\/api\/music\/config"\]\.includes\(url.pathname\)\) return;/);
assert.match(read('public/_headers'),/\/music-oauth.html\n  Cache-Control: no-store/);
console.log('P6 OK — independent pilot gates, authentication race, failure diagnostics, Spotify PKCE and scope validation, pagination, callback cache bypass');
