-- P7 logical budget for the existing stats_sources documents only.
-- No new tables, no change to billing or RLS. Existing oversized rows may shrink.
begin;
create or replace function public.mss_guard_training_sync_p7()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  previous_bytes bigint := 0;
  next_bytes bigint;
  total_bytes bigint;
begin
  if tg_op = 'UPDATE' then
    if old.document_type = 'stats_sources' and (new.owner_user_id,new.document_type,new.document_id)
        is distinct from (old.owner_user_id,old.document_type,old.document_id) then
      raise exception 'MSS_TRAINING_ID_IMMUTABLE';
    end if;
  end if;
  if new.document_type <> 'stats_sources' then return new; end if;
  perform pg_advisory_xact_lock(707120609);
  if tg_op = 'UPDATE' and old.document_type = 'stats_sources' then
    previous_bytes := octet_length(old.payload::text) + 256;
  elsif tg_op = 'INSERT' then
    select coalesce(max(octet_length(payload::text)+256),0) into previous_bytes
      from public.account_sync_documents where owner_user_id=new.owner_user_id and document_type='stats_sources' and document_id=new.document_id;
  end if;
  next_bytes := octet_length(new.payload::text) + 256;
  if next_bytes > previous_bytes then
    if next_bytes > 4194304 then raise exception 'MSS_TRAINING_DOCUMENT_QUOTA'; end if;
    select coalesce(sum(octet_length(payload::text)+256),0) into total_bytes from public.account_sync_documents where document_type='stats_sources';
    if total_bytes - previous_bytes + next_bytes > 33554432 then raise exception 'MSS_TRAINING_GLOBAL_QUOTA'; end if;
  end if;
  return new;
end;
$$;
revoke all on function public.mss_guard_training_sync_p7() from public, anon, authenticated;
drop trigger if exists trg_mss_guard_training_sync_p7 on public.account_sync_documents;
create trigger trg_mss_guard_training_sync_p7 before insert or update on public.account_sync_documents
for each row execute function public.mss_guard_training_sync_p7();
commit;
