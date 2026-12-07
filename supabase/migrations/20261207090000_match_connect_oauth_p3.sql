-- Server-only OAuth state and encrypted credentials. No browser-facing policies.
create table if not exists public.mss_match_connect_links (
  owner_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('dartcounter','dartsmind','dartconnect','nakka','autodarts','scolia','mydarttraining','dartson')),
  attempt_id uuid not null,
  phase text not null check (phase in ('pending','exchanging','connected','failed')),
  state_hash text unique,
  verifier_box text,
  pending_until timestamptz,
  token_box text,
  external_user_id text,
  display_name text,
  expires_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (owner_id, provider)
);
alter table public.mss_match_connect_links enable row level security;
revoke all on public.mss_match_connect_links from public, anon, authenticated;
grant select, insert, update, delete on public.mss_match_connect_links to service_role;
-- Prevent the same provider account from silently linking to multiple MSS accounts.
create unique index if not exists mss_match_connect_unique_external on public.mss_match_connect_links(provider,external_user_id) where phase='connected';
