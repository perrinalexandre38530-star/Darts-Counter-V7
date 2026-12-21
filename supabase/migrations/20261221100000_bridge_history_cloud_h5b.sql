-- Separate private archive; never touches native History V4 or backup tables.
create table if not exists public.mss_bridge_history_observations (
  seq bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  partition_id text not null check (char_length(partition_id) between 1 and 200),
  digest text not null check (digest ~ '^[0-9a-f]{64}$'),
  payload jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 32768
    and coalesce(payload->>'kind','') in ('match','link')),
  unique(owner_id, partition_id, digest)
);
create index if not exists mss_bridge_history_owner_seq on public.mss_bridge_history_observations(owner_id,seq);
alter table public.mss_bridge_history_observations enable row level security;
revoke all on public.mss_bridge_history_observations from public, anon, authenticated;
grant select on public.mss_bridge_history_observations to authenticated;
grant insert (owner_id,partition_id,digest,payload) on public.mss_bridge_history_observations to authenticated;
grant usage on sequence public.mss_bridge_history_observations_seq_seq to authenticated;
drop policy if exists bridge_history_read_own on public.mss_bridge_history_observations;
create policy bridge_history_read_own on public.mss_bridge_history_observations for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists bridge_history_insert_own on public.mss_bridge_history_observations;
create policy bridge_history_insert_own on public.mss_bridge_history_observations for insert to authenticated with check (owner_id = (select auth.uid()));
-- No update/delete policy or grant: immutable observations. Local removal is not a cloud deletion.
