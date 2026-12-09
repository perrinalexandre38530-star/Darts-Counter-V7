-- P8: account-owned draft slots, same private RLS table. No billing change.
-- The JSON string is the exact versioned snapshot, or an explicit deletion marker.
begin;
create or replace function public.mss_guard_darts_resume_p8()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
declare previous public.account_sync_documents%rowtype; had_previous boolean; prev_bytes bigint:=0; next_bytes bigint; account_bytes bigint; total_bytes bigint; v jsonb; match_id text;
begin
  if tg_op='UPDATE' then
    if old.document_type='darts_resume_p8' and (new.owner_user_id,new.document_type,new.document_id) is distinct from (old.owner_user_id,old.document_type,old.document_id) then raise exception 'MSS_DRAFT_ID_IMMUTABLE'; end if;
  end if;
  if new.document_type<>'darts_resume_p8' then return new; end if;
  if new.document_id not in ('five_lives','chase','halve_it','split_score') or new.deleted_at is not null or new.client_updated_at<=0 or jsonb_typeof(new.payload->'value') is distinct from 'string' then raise exception 'MSS_DRAFT_INVALID'; end if;
  next_bytes:=octet_length(new.payload::text)+256;
  if next_bytes>655360 then raise exception 'MSS_DRAFT_ITEM_QUOTA'; end if;
  v:=(new.payload->>'value')::jsonb;
  if jsonb_typeof(v) is distinct from 'object' or v->>'version' is distinct from '1' or v->>'mode' is distinct from new.document_id then raise exception 'MSS_DRAFT_INVALID'; end if;
  if v ? 'deletedAt' then
    if jsonb_typeof(v->'deletedAt') is distinct from 'number' or (v->>'deletedAt')::numeric<=0 or coalesce(v->>'matchId','')='' or v ? 'snapshot' or v ? 'config' then raise exception 'MSS_DRAFT_INVALID_DELETE'; end if;
  elsif jsonb_typeof(v->'config') is distinct from 'object' or jsonb_typeof(v->'snapshot') is distinct from 'object' or jsonb_typeof(v->'savedAt') is distinct from 'number' or (v->>'savedAt')::numeric<=0 then raise exception 'MSS_DRAFT_INVALID'; end if;
  if not (v ? 'deletedAt') then
    match_id:=coalesce(nullif(v#>>'{snapshot,matchId}',''),nullif(v#>>'{config,id}',''),nullif(v#>>'{config,sessionId}',''));
    if match_id is null then raise exception 'MSS_DRAFT_INVALID_ID'; end if;
    if exists(select 1 from public.account_sync_documents where owner_user_id=new.owner_user_id and document_type='history_match' and document_id=match_id) then raise exception 'MSS_DRAFT_ALREADY_CLOSED'; end if;
  end if;
  perform pg_advisory_xact_lock(806120609);
  if tg_op='UPDATE' then previous:=old; had_previous:=old.document_type='darts_resume_p8';
  else select * into previous from public.account_sync_documents where owner_user_id=new.owner_user_id and document_type='darts_resume_p8' and document_id=new.document_id; had_previous:=found; end if;
  if had_previous then
    if new.client_updated_at<=previous.client_updated_at then return null; end if;
    prev_bytes:=octet_length(previous.payload::text)+256;
  end if;
  if next_bytes>prev_bytes then
    select coalesce(sum(octet_length(payload::text)+256),0) into account_bytes from public.account_sync_documents where owner_user_id=new.owner_user_id and document_type='darts_resume_p8';
    if account_bytes-prev_bytes+next_bytes>2621440 then raise exception 'MSS_DRAFT_ACCOUNT_QUOTA'; end if;
    select coalesce(sum(octet_length(payload::text)+256),0) into total_bytes from public.account_sync_documents where document_type='darts_resume_p8';
    if total_bytes-prev_bytes+next_bytes>33554432 then raise exception 'MSS_DRAFT_GLOBAL_QUOTA'; end if;
  end if;
  return new;
end; $$;
revoke all on function public.mss_guard_darts_resume_p8() from public,anon,authenticated;
drop trigger if exists trg_mss_guard_darts_resume_p8 on public.account_sync_documents;
create trigger trg_mss_guard_darts_resume_p8 before insert or update on public.account_sync_documents for each row execute function public.mss_guard_darts_resume_p8();
commit;
