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
async function isFounder(request: Request, env: Env): Promise<boolean> {
  const auth = request.headers.get('authorization') || '';
  if (!/^Bearer \S+$/.test(auth) || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return false;
  const founders = clean(env.FOUNDER_EMAILS).toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
  if (!founders.length) return false;
  try {
    const response = await fetch(env.SUPABASE_URL.replace(/\/+$/, '') + '/auth/v1/user', {
      headers: { authorization: auth, apikey: env.SUPABASE_ANON_KEY },
      redirect: 'error', signal: AbortSignal.timeout(4000), cache: 'no-store',
    });
    if (!response.ok) return false;
    const user = await response.json() as { id?: string; email?: string; email_confirmed_at?: string };
    return !!user.id && !!user.email_confirmed_at && founders.includes(clean(user.email).toLowerCase());
  } catch { return false; }
}
export async function onRequestGet({ request, env }: { request: Request; env: Env }): Promise<Response> {
  const providers: Record<string, { status: string; clientId?: string }> = {
    plexamp: { status: 'ready' }, deezer: { status: 'pending' },
  };
  // No pilot access based on browser flags or email supplied by the browser.
  const pilot = enabled(env.MSS_MUSIC_YOUTUBE_PILOT) && !enabled(env.MSS_MUSIC_YOUTUBE_PUBLIC) && await isFounder(request, env);
  for (const provider of ['youtube', 'spotify', 'tidal'] as const) {
    const key = provider.toUpperCase();
    const id = clean(env[`MSS_MUSIC_${key}_CLIENT_ID`] || env[`VITE_MUSIC_${key}_CLIENT_ID`]);
    const valid = patterns[provider].test(id);
    const allowed = enabled(env[`MSS_MUSIC_${key}_PUBLIC`]) || (provider === 'youtube' && pilot);
    providers[provider] = allowed && valid ? { status: 'ready', clientId: id } : { status: 'pending' };
  }
  return new Response(JSON.stringify({ version: 1, providers }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store, max-age=0', 'vary': 'Authorization', 'x-content-type-options': 'nosniff' },
  });
}
