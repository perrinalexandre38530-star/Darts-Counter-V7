// MSS Music Connect — independent of storage, backups and Google Drive OAuth.
// This endpoint returns public OAuth application IDs only. Never return secrets.
type Provider = 'youtube' | 'spotify' | 'tidal';
type Env = Record<string, string | undefined>;
const enabled = (v?: string) => v === 'true';
const clean = (v?: string) => (v || '').trim();
const patterns: Record<Provider, RegExp> = {
  youtube: /^294491527201-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/,
  spotify: /^[a-fA-F0-9]{32}$/,
  tidal: /^[A-Za-z0-9_-]{16,128}$/,
};
type PilotIdentity = 'founder' | 'other' | 'pilot_sign_in' | 'pilot_session_invalid' | 'pilot_auth_unavailable';
// Pages uses a compatibility date before redirect: 'error' is supported.
// Manual redirects are never followed; all 3xx responses fail the !ok check.
// Keep cache disabled and do not forward bearer tokens to redirected origins.
// The NAS backend is the existing authority for NAS-issued sessions. Pages
// may not have its signing key; never copy that key to the browser or require
// a second key solely for Music Connect. Fixed origin matches the Pages bridge.
async function verifyNasAtAuthority(auth: string, subject: string, founders: string[], diagnostic: { code?: string }): Promise<PilotIdentity> {
  try {
    const response = await fetch('https://api.multisports-api.fr/auth/me', {
      method: 'GET', headers: { authorization: auth, accept: 'application/json' },
      redirect: 'manual', signal: AbortSignal.timeout(4500), cache: 'no-store',
    });
    if (!response.ok) { diagnostic.code = 'NAS_AUTH_HTTP_' + response.status; return response.status === 401 || response.status === 403 ? 'pilot_session_invalid' : 'pilot_auth_unavailable'; }
    const body = await response.json() as { ok?: boolean; user?: { id?: string; email?: string } };
    // Only the authenticated response from the existing authority counts;
    // never use the browser's email or the unverified JWT email.
    if (body.ok !== true || body.user?.id !== subject || typeof body.user?.email !== 'string') return 'pilot_session_invalid';
    return founders.includes(clean(body.user.email).toLowerCase()) ? 'founder' : 'other';
  } catch { diagnostic.code = 'NAS_AUTH_UNREACHABLE'; return 'pilot_auth_unavailable'; }
}
function jwtPart(part: string) {
  const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')), c => c.charCodeAt(0));
}
function jwtJson(part: string): any {
  try { return JSON.parse(new TextDecoder().decode(jwtPart(part))); } catch { return null; }
}
// MSS has both public Supabase sessions and signed legacy/NAS bridge sessions.
// Never trust the UI email, unsigned JWTs, metadata roles or a browser pilot flag.
async function pilotIdentity(request: Request, env: Env, diagnostic: { code?: string }): Promise<PilotIdentity> {
  const auth = request.headers.get('authorization') || '';
  if (!/^Bearer \S+$/.test(auth)) return 'pilot_sign_in';
  const founders = clean(env.FOUNDER_EMAILS).toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
  if (!founders.length) { diagnostic.code = 'FOUNDER_ALLOWLIST_MISSING'; return 'pilot_auth_unavailable'; }
  const token = auth.slice(7);
  const parts = token.split('.');
  const payload = parts.length === 3 ? jwtJson(parts[1]) : null;
  const isSupabase = !!payload && (String(payload.iss || '').includes('/auth/v1') || payload.role === 'authenticated');
  if (payload && !isSupabase) {
    const secret = clean(env.JWT_SECRET);
    const header = jwtJson(parts[0]);
    const now = Math.floor(Date.now() / 1000);
    if (header?.alg !== 'HS256' || typeof payload.sub !== 'string' || !payload.sub ||
        typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= now ||
        (payload.nbf !== undefined && (typeof payload.nbf !== 'number' || payload.nbf > now))) return 'pilot_session_invalid';
    if (secret) {
      try {
        const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
        if (await crypto.subtle.verify('HMAC', key, jwtPart(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]))) {
          return typeof payload.email === 'string' && founders.includes(clean(payload.email).toLowerCase()) ? 'founder' : 'other';
        }
      } catch { /* Let the actual issuer verify the token. */ }
    }
    // A missing/stale Pages key must not block a genuine NAS session.
    // The backend verifies the signature and loads the user's actual account.
    return verifyNasAtAuthority(auth, payload.sub, founders, diagnostic);
  }
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) { diagnostic.code = 'SUPABASE_CONFIG_MISSING'; return 'pilot_auth_unavailable'; }
  try {
    const response = await fetch(env.SUPABASE_URL.replace(/\/+$/, '') + '/auth/v1/user', {
      headers: { authorization: auth, apikey: env.SUPABASE_ANON_KEY },
      redirect: 'manual', signal: AbortSignal.timeout(4000), cache: 'no-store',
    });
    if (!response.ok) { diagnostic.code = 'SUPABASE_AUTH_HTTP_' + response.status; return response.status === 401 || response.status === 403 ? 'pilot_session_invalid' : 'pilot_auth_unavailable'; }
    const user = await response.json() as { id?: string; email?: string; email_confirmed_at?: string };
    if (!user.id || !user.email_confirmed_at) return 'pilot_session_invalid';
    return typeof user.email === 'string' && founders.includes(clean(user.email).toLowerCase()) ? 'founder' : 'other';
  } catch { diagnostic.code = 'SUPABASE_AUTH_UNREACHABLE'; return 'pilot_auth_unavailable'; }
}
export async function onRequestGet({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const providers: Record<string, { status: string; clientId?: string; reason?: string }> = {
    plexamp: { status: 'ready' }, deezer: { status: 'pending' },
  };
  // No pilot access based on browser flags or email supplied by the browser.
  const keys = ['youtube', 'spotify', 'tidal'] as const;
  const pilotRequested = keys.some(p => enabled(env[`MSS_MUSIC_${p.toUpperCase()}_PILOT`]) && !enabled(env[`MSS_MUSIC_${p.toUpperCase()}_PUBLIC`]));
  const diagnostic: { code?: string } = {};
  const identity = pilotRequested ? await pilotIdentity(request, env, diagnostic) : 'other';
  const founder = identity === 'founder';
  for (const provider of keys) {
    const key = provider.toUpperCase();
    const id = [env[`MSS_MUSIC_${key}_CLIENT_ID`], env[`VITE_MUSIC_${key}_CLIENT_ID`]].map(clean).find(value => patterns[provider].test(value)) || '';
    const valid = patterns[provider].test(id);
    const allowed = enabled(env[`MSS_MUSIC_${key}_PUBLIC`]) || (founder && enabled(env[`MSS_MUSIC_${key}_PILOT`]));
    providers[provider] = allowed && valid ? { status: 'ready', clientId: id } : { status: 'pending', reason: allowed ? 'configuration_missing' : enabled(env[`MSS_MUSIC_${key}_PILOT`]) ? (identity === 'other' ? 'pilot_only' : identity) : 'approval_pending' };
  }
  return new Response(JSON.stringify({ version: 1, revision: 'music-pilot-hf4-20261213', providers, ...(identity === 'pilot_auth_unavailable' && diagnostic.code ? { pilotDiagnostic: diagnostic.code } : {}) }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store, max-age=0', 'vary': 'Authorization', 'x-content-type-options': 'nosniff' },
  });
}
