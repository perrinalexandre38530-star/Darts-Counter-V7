import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onRequestGet } from '../functions/api/music/config.ts';
const config = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
const date = config.match(/^compatibility_date = "([^"]+)"/m)?.[1];
assert.ok(date < '2026-12-22');
assert.doesNotMatch(config.match(/^compatibility_flags.*$/m)?.[0] || '', /"fetch_redirect_error"/);
const id = config.match(/^MSS_MUSIC_YOUTUBE_CLIENT_ID = "([^"]+)"$/m)[1];
const env = { MSS_MUSIC_YOUTUBE_CLIENT_ID:id, MSS_MUSIC_YOUTUBE_PUBLIC:'false', MSS_MUSIC_YOUTUBE_PILOT:'true', FOUNDER_EMAILS:'owner@example.test', SUPABASE_URL:'https://auth.example.test', SUPABASE_ANON_KEY:'test-key' };
const call = async token => {
  const res = await onRequestGet({request:new Request('https://mss.example.test/api/music/config',{headers:token?{authorization:'Bearer '+token}:{}}),env});
  assert.match(res.headers.get('cache-control'), /no-store/);
  assert.equal(res.headers.get('vary'), 'Authorization');
  const result = await res.json();
  assert.equal(result.revision,'music-pilot-hf4-20261213');
  return result;
};
// Emulate the documented pre-2026-12-22 Worker behavior, not Node's more permissive fetch.
let calls=0, scenario='founder', expectedUrl='https://auth.example.test/auth/v1/user';
globalThis.fetch=async (url, init)=>{
  if(init.redirect==='error') throw new TypeError('Unsupported redirect mode');
  calls++; assert.equal(url,expectedUrl); assert.equal(init.redirect,'manual'); assert.equal(init.cache,'no-store');
  assert.ok(init.headers.authorization.startsWith('Bearer '));
  if(scenario==='redirect') return new Response(null,{status:302,headers:{location:'https://untrusted.example.test/'}});
  if(scenario==='invalid') return new Response(null,{status:401});
  if(scenario==='network') throw new TypeError('network down');
  if(expectedUrl.includes('/auth/me')) return Response.json({ok:true,user:{id:'nas-founder',email:scenario==='founder'?'owner@example.test':'other@example.test'}});
  return Response.json({id:'supa-founder',email:scenario==='founder'?'owner@example.test':'other@example.test',email_confirmed_at:'2026-01-01'});
};
assert.equal((await call('supabase-token')).providers.youtube.clientId,id);
assert.equal(calls,1);
scenario='other'; assert.equal((await call('supabase-token')).providers.youtube.reason,'pilot_only');
scenario='redirect'; const before=calls; let result=await call('supabase-token');assert.equal(calls,before+1);assert.equal(result.providers.youtube.clientId,undefined);assert.equal(result.pilotDiagnostic,'SUPABASE_AUTH_HTTP_302');
scenario='invalid';assert.equal((await call('supabase-token')).providers.youtube.reason,'pilot_session_invalid');
scenario='network';assert.equal((await call('supabase-token')).pilotDiagnostic,'SUPABASE_AUTH_UNREACHABLE');
assert.equal((await call()).providers.youtube.reason,'pilot_sign_in');
// NAS fallback with no signing key in Pages: only the fixed issuer may verify it.
const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const nasToken=b64({alg:'HS256'})+'.'+b64({sub:'nas-founder',exp:Math.floor(Date.now()/1000)+3600})+'.test';
expectedUrl='https://api.multisports-api.fr/auth/me';scenario='founder';assert.equal((await call(nasToken)).providers.youtube.clientId,id);
scenario='redirect';result=await call(nasToken);assert.equal(result.providers.youtube.clientId,undefined);assert.equal(result.pilotDiagnostic,'NAS_AUTH_HTTP_302');
scenario='other';assert.equal((await call(nasToken)).providers.youtube.reason,'pilot_only');
console.log('P7-HF4 OK — Cloudflare legacy redirect compatibility, Supabase/NAS, redirects rejected, founder-only access preserved');
