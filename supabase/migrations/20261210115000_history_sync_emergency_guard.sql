-- Emergency: prevent new history_match soft deletions, including older clients.
-- No change to existing rows, quotas, billing, RLS or other document types.
-- Previously deleted rows remain quarantined, not automatically resurrected.
begin;
create or replace function public.mss_history_emergency_guard()
returns trigger language plpgsql set search_path = pg_catalog, public as $$
begin
  if new.document_type = 'history_match' and new.deleted_at is not null then
    raise exception 'MSS_HISTORY_DELETE_QUARANTINED';
  end if;
  return new;
end;
$$;
revoke all on function public.mss_history_emergency_guard() from public, anon, authenticated;
drop trigger if exists trg_mss_guard_history_emergency on public.account_sync_documents;
create trigger trg_mss_guard_history_emergency before insert or update on public.account_sync_documents
for each row execute function public.mss_history_emergency_guard();
commit;
