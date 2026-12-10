-- P13B: explicit recovery only, with unchanged P6 quota limits and emergency guard.
-- Does not modify any existing data during migration.
begin;
create or replace function public.mss_guard_history_sync_p6()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  previous public.account_sync_documents%rowtype;
  has_previous boolean;
  previous_bytes bigint := 0;
  next_bytes bigint;
  account_bytes bigint;
  total_bytes bigint;
  recovering boolean := false;
begin
  if tg_op = 'UPDATE' then
    if old.document_type = 'history_match' and
      (new.owner_user_id, new.document_type, new.document_id) is distinct from
      (old.owner_user_id, old.document_type, old.document_id) then
      raise exception 'MSS_HISTORY_ID_IMMUTABLE';
    end if;
  end if;
  if new.document_type <> 'history_match' then return new; end if;
  -- Serialize the quota decision across accounts. On concurrent conflicting
  -- direct UPDATEs PostgreSQL may abort one transaction; the client retries.
  perform pg_advisory_xact_lock(706120609);
  if tg_op = 'UPDATE' then
    previous := old;
    has_previous := old.document_type = 'history_match';
  else
    select * into previous from public.account_sync_documents
      where owner_user_id=new.owner_user_id and document_type='history_match' and document_id=new.document_id;
    has_previous := found;
  end if;
  if has_previous then
    if previous.deleted_at is not null then
      -- Only the explicit CAS RPC may lift a tombstone; normal upserts stay blocked.
      if tg_op = 'UPDATE' and new.deleted_at is null and
        current_setting('mss.history_recovery_p13b', true) = jsonb_build_array(new.owner_user_id,new.document_id,previous.client_updated_at,previous.deleted_at,new.client_updated_at)::text then
        recovering := true;
      else return null; end if;
    end if;
    if not recovering and new.deleted_at is null and new.client_updated_at <= previous.client_updated_at then return null; end if;
    if new.deleted_at is not null then
      new.client_updated_at := greatest(new.client_updated_at, previous.client_updated_at + 1);
    end if;
    previous_bytes := octet_length(previous.payload::text) + octet_length(previous.document_id) + 256;
  end if;
  if new.deleted_at is not null then new.payload := '{}'::jsonb; end if;
  if new.client_updated_at <= 0 or jsonb_typeof(new.payload) <> 'object' then
    raise exception 'MSS_HISTORY_INVALID';
  end if;
  if new.deleted_at is null and octet_length(new.payload::text) > 524288 then
    raise exception 'MSS_HISTORY_ITEM_QUOTA';
  end if;
  next_bytes := octet_length(new.payload::text) + octet_length(new.document_id) + 256;
  -- Do not prevent shrinking old rows when the pre-existing project is already over budget.
  if next_bytes > previous_bytes then
    select coalesce(sum(octet_length(payload::text) + octet_length(document_id) + 256),0)
      into account_bytes from public.account_sync_documents
      where owner_user_id=new.owner_user_id and document_type='history_match';
    if account_bytes - previous_bytes + next_bytes > 8388608 then
      raise exception 'MSS_HISTORY_ACCOUNT_QUOTA';
    end if;
    select coalesce(sum(octet_length(payload::text) + octet_length(document_id) + 256),0)
      into total_bytes from public.account_sync_documents where document_type='history_match';
    if total_bytes - previous_bytes + next_bytes > 67108864 then
      raise exception 'MSS_HISTORY_GLOBAL_QUOTA';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.mss_guard_history_sync_p6() from public, anon, authenticated;
-- Invoker rights preserve RLS. Owner comes from the authenticated session,
-- not merely the supplied owner argument. No INSERT, DELETE or local mutation.
create or replace function public.mss_recover_history_p13b(
  p_owner uuid, p_id text, p_deleted_at timestamptz, p_expected_revision bigint,
  p_local_revision bigint, p_payload jsonb
) returns boolean language plpgsql security invoker set search_path = pg_catalog, public as $$
declare affected integer;
begin
  if auth.uid() is null or p_owner is distinct from auth.uid() then
    raise exception 'MSS_HISTORY_RECOVERY_OWNER';
  end if;
  if p_id is null or char_length(p_id) not between 1 and 180 or p_deleted_at is null or
     p_expected_revision is null or p_expected_revision <= 0 or p_local_revision is null or p_local_revision <= 0 or
     jsonb_typeof(p_payload) is distinct from 'object' or
     p_payload->>'id' is distinct from p_id or p_payload->>'matchId' is distinct from p_id or
     p_payload->>'status' is distinct from 'finished' or coalesce(p_payload->>'conflictOf','') <> '' or
     jsonb_typeof(p_payload->'payload') is distinct from 'object' or p_payload->'payload' = '{}'::jsonb then
    raise exception 'MSS_HISTORY_RECOVERY_INVALID';
  end if;
  perform pg_advisory_xact_lock(706120609);
  perform set_config('mss.history_recovery_p13b',jsonb_build_array(p_owner,p_id,p_expected_revision,p_deleted_at,p_local_revision)::text,true);
  update public.account_sync_documents
     set deleted_at=null, payload=p_payload, client_updated_at=p_local_revision
   where owner_user_id=p_owner and document_type='history_match' and document_id=p_id
     and deleted_at=p_deleted_at and client_updated_at=p_expected_revision
     and payload = '{}'::jsonb; -- never overwrite a legacy tombstone that still contains data
  get diagnostics affected = row_count;
  perform set_config('mss.history_recovery_p13b','',true);
  return affected=1;
end;
$$;
revoke all on function public.mss_recover_history_p13b(uuid,text,timestamptz,bigint,bigint,jsonb) from public, anon, authenticated;
grant execute on function public.mss_recover_history_p13b(uuid,text,timestamptz,bigint,bigint,jsonb) to authenticated;
commit;
