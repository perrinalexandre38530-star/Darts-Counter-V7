// Vite/StackBlitz has no Cloudflare Pages Functions. Bridge ONLY the music
// configuration endpoint to our own official Pages deployment. Do not send
// cookies, arbitrary headers, query strings, or follow redirects.
export const MUSIC_CONFIG_UPSTREAM = 'https://multisports-scoring.pages.dev/api/music/config';
export function musicConfigDevMiddleware(fetchImpl = globalThis.fetch) {
  return async (req, res, next) => {
    if (req.url !== '/api/music/config') return next();
    const reply = (status, data) => {
      res.statusCode = status;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.setHeader('cache-control', 'private, no-store, max-age=0');
      res.setHeader('vary', 'Authorization');
      res.setHeader('x-content-type-options', 'nosniff');
      res.end(JSON.stringify(data));
    };
    if (req.method !== 'GET') return reply(405, { error: 'method_not_allowed' });
    const auth = req.headers.authorization;
    const headers = { Accept: 'application/json' };
    if (typeof auth === 'string' && /^Bearer [^\s]+$/.test(auth)) headers.Authorization = auth;
    try {
      const upstream = await fetchImpl(MUSIC_CONFIG_UPSTREAM, {
        method: 'GET', headers, redirect: 'error', credentials: 'omit', cache: 'no-store',
        signal: AbortSignal.timeout(6000),
      });
      if (!upstream.ok) return reply(502, { error: 'music_config_upstream_http' });
      const data = await upstream.json();
      if (data?.version !== 1 || !data.providers || typeof data.providers !== 'object' || Array.isArray(data.providers)) {
        return reply(502, { error: 'music_config_upstream_invalid' });
      }
      // Only relay the small public contract, never arbitrary upstream fields.
      const providers = {};
      for (const key of ['youtube', 'spotify', 'tidal', 'plexamp', 'deezer']) {
        const p = data.providers[key];
        if (!p || !['ready', 'pending'].includes(p.status)) continue;
        providers[key] = { status: p.status };
        if (p.status === 'ready' && ['youtube','spotify','tidal'].includes(key) && typeof p.clientId === 'string') providers[key].clientId = p.clientId;
        if (p.status === 'pending' && ['approval_pending','pilot_sign_in','pilot_only','pilot_session_invalid','pilot_auth_unavailable','configuration_missing'].includes(p.reason)) providers[key].reason = p.reason;
      }
      return reply(200, { version: 1, providers });
    } catch { return reply(502, { error: 'music_config_upstream_unreachable' }); }
  };
}
export function musicConfigDevProxy() {
  return {
    name: 'mss-music-config-dev-proxy',
    configureServer(server) { server.middlewares.use(musicConfigDevMiddleware()); },
    configurePreviewServer(server) { server.middlewares.use(musicConfigDevMiddleware()); },
  };
}
