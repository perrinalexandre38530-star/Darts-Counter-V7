// Read-only Subsonic relay. No cookies, passwords, cache, logs, arbitrary URLs or redirects.
export const BANDCAMP_RELAY_PATH = '/api/music/bandcamp';
const BASE = 'https://bandcamp.com/api/subsonic/rest/';
const METHODS = new Set(['ping', 'getPlaylists', 'getPlaylist', 'getArtists', 'getArtist', 'getAlbum']);
const ID_METHODS = new Set(['getPlaylist','getArtist','getAlbum']);
const headers = {'cache-control':'private, no-store, max-age=0','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; sandbox"};
const error = (status, code) => new Response(JSON.stringify({error:code}), {status, headers:{...headers,'content-type':'application/json; charset=utf-8'}});
export async function boundedText(stream, limit) {
  if (!stream) return '';
  const reader = stream.getReader(); const decoder = new TextDecoder(); let size = 0, text = '';
  try { for (;;) { const {value,done} = await reader.read(); if(done) return text+decoder.decode(); size+=value.byteLength; if(size>limit){void reader.cancel().catch(()=>{}); throw new Error('size');} text+=decoder.decode(value,{stream:true}); } }
  finally { reader.releaseLock(); }
}
export async function handleBandcampRelay(request, fetchImpl=globalThis.fetch) {
  const url = new URL(request.url);
  if (request.method !== 'POST') return error(405,'method_not_allowed');
  if (url.pathname !== BANDCAMP_RELAY_PATH || url.search) return error(400,'invalid_route');
  const origin=request.headers.get('origin'), site=request.headers.get('sec-fetch-site');
  if ((origin && origin !== url.origin) || (site && site !== 'same-origin' && site !== 'none')) return error(403,'origin_denied');
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||'')) return error(415,'invalid_content_type');
  let input;
  try { input=JSON.parse(await boundedText(request.body,4096)); } catch { return error(400,'invalid_body'); }
  if (!input || typeof input!=='object' || Array.isArray(input) || Object.keys(input).some(k=>!['method','u','t','s','id'].includes(k)) || !METHODS.has(input.method) || typeof input.u!=='string' || !input.u.trim() || input.u.length>256 || typeof input.t!=='string' || !/^[a-f0-9]{32}$/.test(input.t) || typeof input.s!=='string' || !/^[a-f0-9]{32}$/.test(input.s) || (ID_METHODS.has(input.method) ? typeof input.id!=='string'||!input.id||input.id.length>512 : input.id!==undefined)) return error(400,'invalid_parameters');
  const form=new URLSearchParams({u:input.u.trim(),t:input.t,s:input.s,v:'1.16.1',c:'Multisports Scoring',f:'json'});
  if(ID_METHODS.has(input.method)) form.set('id',input.id);
  try {
    const upstream=await fetchImpl(BASE+input.method+'.view',{method:'POST',body:form,headers:{accept:'application/json, application/xml, text/xml'},redirect:'manual',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(12000)});
    if(upstream.status>=300&&upstream.status<400) return error(502,'upstream_redirect');
    if(upstream.status===401||upstream.status===403) return error(upstream.status,'upstream_denied');
    if(upstream.status===429) return error(429,'upstream_rate_limit');
    if(!upstream.ok) return error(502,'upstream_http');
    const body=await boundedText(upstream.body,2*1024*1024);
    // Never serve upstream HTML or arbitrary active content under the MSS origin.
    const trimmed=body.trim();
    if(!trimmed.startsWith('{')&&!/^(?:<\?xml[^?]*\?>\s*)?<subsonic-response(?:\s|>)/i.test(trimmed)) return error(502,'upstream_format');
    return new Response(body,{status:200,headers:{...headers,'content-type':'text/plain; charset=utf-8'}});
  } catch(e) { return error(502,e?.name==='TimeoutError'?'upstream_timeout':'upstream_unavailable'); }
}
