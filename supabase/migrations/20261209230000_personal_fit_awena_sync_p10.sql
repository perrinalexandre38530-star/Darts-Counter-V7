begin;
create or replace function public.mss_guard_game_slot_p9()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
declare previous public.account_sync_documents%rowtype; had_previous boolean; prev_bytes bigint:=0; next_bytes bigint; account_bytes bigint; total_bytes bigint; k text; v jsonb;
begin
  if tg_op='UPDATE' then
  if old.document_type='game_slot_p9' and (new.owner_user_id,new.document_type,new.document_id) is distinct from (old.owner_user_id,old.document_type,old.document_id) then raise exception 'MSS_GAME_SLOT_ID_IMMUTABLE'; end if;
  end if;
  if new.document_type<>'game_slot_p9' then return new; end if;
  k:=new.payload->>'key';
  if new.deleted_at is not null or new.client_updated_at<=0 or new.document_id !~ '^[a-f0-9]{64}$' or k is null or new.document_id is distinct from encode(sha256(convert_to(k,'UTF8')),'hex') or length(k)>3507 or not (k in ('babyfoot_state_v3','dc-petanque-active-v1','dc-petanque-config-v1','dc-pingpong-state','dc_dice_state_v1','mss_bobs27_active_match_v1','mss:tossit:draft:v132','dc_football_custom_presets_v1','mss:x01:quick-config:v1','msc.super_bull.last_config.v3') or k ~ '^dc_modecfg_[a-z0-9_]{1,100}$' or k ~ '^dc_wave61_cfg_[a-z0-9_]{1,100}$' or k like 'spider:%' or k in ('mss-fit-user-preferences-v1','mss-fit-active-program-v2','mss-fit-perf-favorite-exercises-v1','p10:fit:rest','p10:awena:preferences','mss-running-race-goal-v1','mss-running-plan-v1') or k ~ '^p10:fit:(session|program):[a-zA-Z0-9_.!~*''()%\-]{1,540}$') then raise exception 'MSS_GAME_SLOT_INVALID'; end if;
  if jsonb_typeof(new.payload->'value') is distinct from 'string' and jsonb_typeof(new.payload->'value') is distinct from 'null' then raise exception 'MSS_GAME_SLOT_INVALID_VALUE'; end if;
  next_bytes:=octet_length(new.payload::text)+octet_length(new.document_id)+256;
  if next_bytes>655360 then raise exception 'MSS_GAME_SLOT_ITEM_QUOTA'; end if;
  if jsonb_typeof(new.payload->'value')='string' then
    v:=(new.payload->>'value')::jsonb;
    if jsonb_typeof(v) not in ('object','array') then raise exception 'MSS_GAME_SLOT_INVALID_VALUE'; end if;
    if k='p10:awena:preferences' then
      if jsonb_typeof(v)<>'object' then raise exception 'MSS_AWENA_INVALID'; end if;
      if exists(select 1 from jsonb_object_keys(v) as field(name) where field.name not in ('enabled','voiceEnabled','interventionMode','autoSpeak','rate','pitch')) then raise exception 'MSS_AWENA_DEVICE_SETTING'; end if;
    end if;
    if k ~ '^p10:fit:(session|program):' and (jsonb_typeof(v)<>'object' or jsonb_typeof(v->'id') is distinct from 'string' or length(v->>'id') not between 1 and 180) then raise exception 'MSS_FIT_INVALID'; end if;
  end if;
  perform pg_advisory_xact_lock(916120609);
  if tg_op='UPDATE' then previous:=old; had_previous:=old.document_type='game_slot_p9';
  else select * into previous from public.account_sync_documents where owner_user_id=new.owner_user_id and document_type='game_slot_p9' and document_id=new.document_id; had_previous:=found; end if;
  if had_previous then
    if new.client_updated_at<=previous.client_updated_at then return null; end if;
    if previous.payload->>'key' is distinct from k then raise exception 'MSS_GAME_SLOT_KEY_IMMUTABLE'; end if;
    prev_bytes:=octet_length(previous.payload::text)+octet_length(previous.document_id)+256;
  end if;
  if next_bytes>prev_bytes then
    select coalesce(sum(octet_length(payload::text)+octet_length(document_id)+256),0) into account_bytes from public.account_sync_documents where owner_user_id=new.owner_user_id and document_type='game_slot_p9';
    if account_bytes-prev_bytes+next_bytes>4194304 then raise exception 'MSS_GAME_SLOT_ACCOUNT_QUOTA'; end if;
    select coalesce(sum(octet_length(payload::text)+octet_length(document_id)+256),0) into total_bytes from public.account_sync_documents where document_type='game_slot_p9';
    if total_bytes-prev_bytes+next_bytes>33554432 then raise exception 'MSS_GAME_SLOT_GLOBAL_QUOTA'; end if;
  end if;
  return new;
end; $$;
revoke all on function public.mss_guard_game_slot_p9() from public,anon,authenticated;
drop trigger if exists trg_mss_guard_game_slot_p9 on public.account_sync_documents;
create trigger trg_mss_guard_game_slot_p9 before insert or update on public.account_sync_documents for each row execute function public.mss_guard_game_slot_p9();
commit;
