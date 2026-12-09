-- P8 bis: live snapshots, separate from history_match and statistics.
-- Existing owner-only RLS; logical quotas, no new billing or table.
begin;
create or replace function public.mss_guard_history_resume_p8b()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
declare previous public.account_sync_documents%rowtype; had_previous boolean; prev_bytes bigint:=0; next_bytes bigint; account_bytes bigint; total_bytes bigint; v jsonb;
begin
  if tg_op='UPDATE' then
    if old.document_type='history_resume_p8b' and (new.owner_user_id,new.document_type,new.document_id) is distinct from (old.owner_user_id,old.document_type,old.document_id) then raise exception 'MSS_LIVE_ID_IMMUTABLE'; end if;
  end if;
  if new.document_type<>'history_resume_p8b' then return new; end if;
  if new.deleted_at is not null or new.client_updated_at<=0 or jsonb_typeof(new.payload->'value') is distinct from 'string' then raise exception 'MSS_LIVE_INVALID'; end if;
  next_bytes:=octet_length(new.payload::text)+octet_length(new.document_id)+256;
  if next_bytes>655360 then raise exception 'MSS_LIVE_ITEM_QUOTA'; end if;
  v:=(new.payload->>'value')::jsonb;
  if jsonb_typeof(v) is distinct from 'object' or v->>'id' is distinct from new.document_id or v->>'matchId' is distinct from new.document_id or v->>'status' is distinct from 'in_progress' or coalesce(v->>'kind','') not in ('x01','killer','killer_progressive','gros_6') or jsonb_typeof(v->'updatedAt') is distinct from 'number' or (v->>'updatedAt')::numeric<=0 or jsonb_typeof(v->'resume') is distinct from 'object' or coalesce(v->>'winnerId','')<>'' or coalesce(v->>'finishedAt','')<>'' or v#>>'{summary,finished}'='true' then raise exception 'MSS_LIVE_INVALID'; end if;
  if jsonb_typeof(v#>'{resume,config}') is distinct from 'object' then raise exception 'MSS_LIVE_INVALID_CONFIG'; end if;
  if v->>'kind'='x01' then
    if jsonb_typeof(v#>'{resume,darts}') is distinct from 'array' or jsonb_typeof(v#>'{resume,livePayload,darts}') is distinct from 'array' or v#>'{resume,darts}' is distinct from v#>'{resume,livePayload,darts}' then raise exception 'MSS_LIVE_INVALID_LOG'; end if;
  elsif jsonb_typeof(v#>'{resume,state}') is distinct from 'object' then raise exception 'MSS_LIVE_INVALID_STATE'; end if;
  perform pg_advisory_xact_lock(816120609);
  if exists(select 1 from public.account_sync_documents where owner_user_id=new.owner_user_id and document_type='history_match' and document_id=new.document_id) then raise exception 'MSS_LIVE_ALREADY_CLOSED'; end if;
  if tg_op='UPDATE' then previous:=old; had_previous:=old.document_type='history_resume_p8b';
  else select * into previous from public.account_sync_documents where owner_user_id=new.owner_user_id and document_type='history_resume_p8b' and document_id=new.document_id; had_previous:=found; end if;
  if had_previous then
    if new.client_updated_at<=previous.client_updated_at then return null; end if;
    prev_bytes:=octet_length(previous.payload::text)+octet_length(previous.document_id)+256;
  end if;
  if next_bytes>prev_bytes then
    select coalesce(sum(octet_length(payload::text)+octet_length(document_id)+256),0) into account_bytes from public.account_sync_documents where owner_user_id=new.owner_user_id and document_type='history_resume_p8b';
    if account_bytes-prev_bytes+next_bytes>2621440 then raise exception 'MSS_LIVE_ACCOUNT_QUOTA'; end if;
    select coalesce(sum(octet_length(payload::text)+octet_length(document_id)+256),0) into total_bytes from public.account_sync_documents where document_type='history_resume_p8b';
    if total_bytes-prev_bytes+next_bytes>33554432 then raise exception 'MSS_LIVE_GLOBAL_QUOTA'; end if;
  end if;
  return new;
end; $$;
revoke all on function public.mss_guard_history_resume_p8b() from public,anon,authenticated;
drop trigger if exists trg_mss_guard_history_resume_p8b on public.account_sync_documents;
create trigger trg_mss_guard_history_resume_p8b before insert or update on public.account_sync_documents for each row execute function public.mss_guard_history_resume_p8b();
-- A committed finished history record or explicit P6 tombstone closes the slot.
create or replace function public.mss_close_history_resume_p8b()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  if new.document_type='history_match' then
    perform pg_advisory_xact_lock(816120609);
    delete from public.account_sync_documents where owner_user_id=new.owner_user_id and document_type='history_resume_p8b' and document_id=new.document_id;
  end if;
  return new;
end; $$;
revoke all on function public.mss_close_history_resume_p8b() from public,anon,authenticated;
drop trigger if exists trg_mss_close_history_resume_p8b on public.account_sync_documents;
create trigger trg_mss_close_history_resume_p8b after insert or update on public.account_sync_documents for each row when (new.document_type='history_match') execute function public.mss_close_history_resume_p8b();
commit;
