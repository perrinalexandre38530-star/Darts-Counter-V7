import './register-typescript-relative-imports.mjs';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { musicConfigDevMiddleware, musicConfigDevProxy, MUSIC_CONFIG_UPSTREAM } from './music-config-dev-proxy.mjs';
registerHooks({resolve(specifier,context,next){return next(specifier==='./plexMusic'?'./plexMusic.ts':specifier,context);}});
const { onRequestGet } = await import('../functions/api/music/config.ts');
const m = await import('../src/lib/musicAccountPlaylists.ts');
const id='294491527201-test.apps.googleusercontent.com';
const env={MSS_MUSIC_YOUTUBE_PILOT:'true',MSS_MUSIC_YOUTUBE_PUBLIC:'false',MSS_MUSIC_YOUTUBE_CLIENT_ID:id,FOUNDER_EMAILS:'owner@example.test',SUPABASE_URL:'https://auth.example.test',SUPABASE_ANON_KEY:'test'};
const call=async(token,overrides={})=>(await onRequestGet({request:new Request(MUSIC_CONFIG_UPSTREAM,{headers:token?{authorization:'Bearer '+token}:{}}),env:{...env,...overrides}})).json();
globalThis.fetch=async(_url,init)=>Response.json({id:'uid',email:init.headers.authorization==='Bearer founder'?'owner@example.test':'other@example.test',email_confirmed_at:'2026-01-01'});
assert.equal((await call()).providers.youtube.reason,'pilot_sign_in');
assert.equal((await call('stranger')).providers.youtube.reason,'pilot_only');
assert.equal((await call('founder')).providers.youtube.clientId,id);
assert.equal((await call('founder',{MSS_MUSIC_YOUTUBE_CLIENT_ID:''})).providers.youtube.reason,'configuration_missing');
assert.equal((await call()).providers.spotify,undefined);
let upstreamCalls=0;
const handler=musicConfigDevMiddleware(async(url,init)=>{
  upstreamCalls++;assert.equal(url,MUSIC_CONFIG_UPSTREAM);assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');assert.equal(init.headers.Authorization,'Bearer founder');assert.equal(init.headers.cookie,undefined);assert.equal(init.headers.origin,undefined);
  return Response.json({version:1,secret:'never-forward',providers:{youtube:{status:'ready',clientId:id,secret:'never-forward'},spotify:{status:'pending',reason:'approval_pending'},deezer:{status:'pending'}}});
});
async function invoke(fn,url='/api/music/config',method='GET',headers={authorization:'Bearer founder',cookie:'no',origin:'https://untrusted.test'}){
  const out={headers:{},next:false};await fn({url,method,headers},{setHeader(k,v){out.headers[k]=v;},set statusCode(v){out.status=v;},end(v){out.body=JSON.parse(v);}},()=>{out.next=true;});return out;
}
let res=await invoke(handler);assert.equal(res.status,200);assert.equal(res.body.providers.youtube.clientId,id);assert.equal(res.body.providers.spotify,undefined);assert.doesNotMatch(JSON.stringify(res.body),/never-forward/);assert.match(res.headers['cache-control'],/no-store/);
assert.equal((await invoke(handler,'/api/music/config-other')).next,true);assert.equal((await invoke(handler,'/api/storage')).next,true);assert.equal((await invoke(handler,'/api/music/config','POST')).status,405);assert.equal(upstreamCalls,1);
assert.equal((await invoke(musicConfigDevMiddleware(async()=>new Response('<html>Vite</html>')))).status,502);
assert.equal((await invoke(musicConfigDevMiddleware(async()=>{throw new Error('offline');}))).status,502);
assert.equal((await invoke(musicConfigDevMiddleware(async()=>Response.json({version:1,providers:[]})))).status,502);
let count=0;const plugin=musicConfigDevProxy();const fake={middlewares:{use(fn){assert.equal(typeof fn,'function');count++;}}};plugin.configureServer(fake);plugin.configurePreviewServer(fake);assert.equal(count,2);
assert.equal(m.musicOAuthPreviewNeedsOfficial('https://multisports-api.fr'),false);assert.equal(m.musicOAuthPreviewNeedsOfficial('https://multisports-scoring.pages.dev'),false);assert.equal(m.musicOAuthPreviewNeedsOfficial('https://random-preview.stackblitz.io'),true);
m.setMusicAccountOwner('owner');globalThis.fetch=async()=>Response.json({version:1,providers:{youtube:{status:'pending',reason:'configuration_missing'},spotify:{status:'pending',reason:'approval_pending'}}});await m.loadMusicConnectConfig('owner','founder');assert.equal(m.getMusicProviderConfigIssue('youtube'),'configuration_missing');assert.equal(m.accountClientIds.youtube,'');m.setMusicAccountOwner('other');assert.equal(m.getMusicProviderConfigIssue('youtube'),undefined);
assert.match(readFileSync(new URL('../vite.config.ts',import.meta.url),'utf8'),/plugins: \[react\(\), musicConfigDevProxy\(\)\]/);
assert.match(readFileSync(new URL('../src/components/settings/MusicAccountPlaylists.tsx',import.meta.url),'utf8'),/OUVRIR MSS POUR CONNECTER MON COMPTE/);
console.log('HOTFIX OK — dev middleware, fixed upstream, no cookie/secret relay, pilot gates, clear pending statuses, official OAuth origins');
