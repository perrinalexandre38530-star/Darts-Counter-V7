-- P6: protect the existing private History rows, including older clients.
-- No new table, no change to billing, RLS or public spectator data.
-- Limits are logical payload budgets, not a guarantee of total project usage.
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
    if previous.deleted_at is not null then return null; end if;
    if new.deleted_at is null and new.client_updated_at <= previous.client_updated_at then return null; end if;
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
drop trigger if exists trg_mss_guard_history_sync_p6 on public.account_sync_documents;
create trigger trg_mss_guard_history_sync_p6 before insert or update on public.account_sync_documents
for each row execute function public.mss_guard_history_sync_p6();
commit;
