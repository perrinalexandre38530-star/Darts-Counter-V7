-- MSS private competition sync P1. No NAS/R2, no public spectator changes.
-- Deploy in Supabase SQL editor or migrations before enabling new client.
create table if not exists public.mss_competition_sync_v1 (
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  competition_id text not null check (char_length(competition_id) between 1 and 180),
  revision bigint not null check (revision > 0),
  digest text not null check (digest ~ '^[0-9a-f]{64}$'),
  payload jsonb not null,
  payload_bytes integer not null check (payload_bytes between 1 and 1048576),
  updated_at timestamptz not null default now(),
  primary key (owner_user_id, competition_id)
);
alter table public.mss_competition_sync_v1 enable row level security;
revoke all on public.mss_competition_sync_v1 from public, anon, authenticated;
grant select on public.mss_competition_sync_v1 to authenticated;
drop policy if exists mss_competition_sync_read_own on public.mss_competition_sync_v1;
create policy mss_competition_sync_read_own on public.mss_competition_sync_v1 for select to authenticated using (owner_user_id = (select auth.uid()));

-- All mutations go through this atomic compare-and-swap RPC. Only auth.uid()
-- determines the owner. Application limits are deliberately conservative, not
-- the provider's actual billable storage/traffic limits.
create or replace function public.mss_competition_sync_write_v1(p_owner uuid, p_id text, p_expected_revision bigint, p_digest text, p_payload jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  old_row public.mss_competition_sync_v1%rowtype;
  bytes integer;
  new_revision bigint;
  owner_count bigint;
  global_count bigint;
  owner_bytes bigint;
  global_bytes bigint;
begin
  if uid is null or p_owner is distinct from uid then raise exception 'MSS_SYNC_AUTH_REQUIRED'; end if;
  if p_id is null or char_length(p_id) not between 1 and 180 or p_digest is null or p_digest !~ '^[0-9a-f]{64}$'
     or p_expected_revision is null or p_expected_revision < 0 or p_payload is null or jsonb_typeof(p_payload) <> 'object'
     or coalesce(jsonb_typeof(p_payload->'matches'), '') <> 'array' then
    raise exception 'MSS_SYNC_INVALID_DOCUMENT';
  end if;
  if coalesce(p_payload->>'deletedAt','0') = '0' then
    if coalesce(p_payload->'tournament'->>'id','') <> p_id or coalesce(p_payload->'tournament'->>'ownerOnlineUserId','') <> uid::text
       or coalesce(p_payload->'tournament'->>'source','local') = 'online' then
      raise exception 'MSS_SYNC_INVALID_OWNER';
    end if;
  else
    if p_payload->'tournament' is distinct from 'null'::jsonb or jsonb_array_length(p_payload->'matches') <> 0
       or coalesce(p_payload->>'deletedAt','') !~ '^[1-9][0-9]{0,15}$' then raise exception 'MSS_SYNC_INVALID_TOMBSTONE'; end if;
  end if;
  bytes := octet_length(p_payload::text);
  if bytes > 1048576 then raise exception 'MSS_SYNC_DOCUMENT_LIMIT'; end if;
  -- Serialize quota accounting and CAS; no expensive requests in normal reads.
  perform pg_catalog.pg_advisory_xact_lock(20861208, 910);
  select * into old_row from public.mss_competition_sync_v1 where owner_user_id = uid and competition_id = p_id;
  if coalesce(old_row.revision,0) <> p_expected_revision then raise exception 'MSS_SYNC_REVISION_CONFLICT'; end if;
  if old_row.digest = p_digest then return old_row.revision; end if;
  if coalesce(old_row.payload->>'deletedAt','0') <> '0' and coalesce(p_payload->>'deletedAt','0') = '0' then
    raise exception 'MSS_SYNC_DELETED';
  end if;
  select count(*), coalesce(sum(payload_bytes),0), count(*) filter (where owner_user_id=uid),
    coalesce(sum(payload_bytes) filter (where owner_user_id=uid),0)
    into global_count,global_bytes,owner_count,owner_bytes from public.mss_competition_sync_v1;
  if (old_row.revision is null and (owner_count >= 250 or global_count >= 10000))
     or (owner_bytes - coalesce(old_row.payload_bytes,0) + bytes > 4194304 and bytes > coalesce(old_row.payload_bytes,0))
     or (global_bytes - coalesce(old_row.payload_bytes,0) + bytes > 33554432 and bytes > coalesce(old_row.payload_bytes,0)) then
    raise exception 'MSS_SYNC_QUOTA_LIMIT';
  end if;
  new_revision := coalesce(old_row.revision,0)+1;
  insert into public.mss_competition_sync_v1(owner_user_id,competition_id,revision,digest,payload,payload_bytes,updated_at)
    values(uid,p_id,new_revision,p_digest,p_payload,bytes,now())
    on conflict(owner_user_id,competition_id) do update set revision=excluded.revision,digest=excluded.digest,
      payload=excluded.payload,payload_bytes=excluded.payload_bytes,updated_at=excluded.updated_at;
  return new_revision;
end $$;
revoke all on function public.mss_competition_sync_write_v1(uuid,text,bigint,text,jsonb) from public, anon;
grant execute on function public.mss_competition_sync_write_v1(uuid,text,bigint,text,jsonb) to authenticated;

do $$ begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists (
    select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='mss_competition_sync_v1') then
    alter publication supabase_realtime add table public.mss_competition_sync_v1;
  end if;
end $$;
