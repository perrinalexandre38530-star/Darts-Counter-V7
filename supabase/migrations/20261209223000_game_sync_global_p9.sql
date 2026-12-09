-- P9: same live transport, expanded audited checkpoint formats.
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
  if jsonb_typeof(v) is distinct from 'object' or v->>'id' is distinct from new.document_id or v->>'matchId' is distinct from new.document_id or v->>'status' is distinct from 'in_progress' or not coalesce((coalesce(v->>'kind','') in ('x01','killer','killer_progressive','gros_6','top_10','tic_tac_toe','castle','gotcha','hare_hounds','pendu','menteur','crados','fifty_one_by_five','looper','call_three','steeplechase','ptit_hun','bss_king','darts_poker','football','ocean_control','cargo','darts_firefighter','loterie','super_bull','challenge') or (v->>'kind' in ('tug_rush','demineur','heist_180','mexicain','hot_potato','zombie_siege','replicat','knockback','double_down','nine_dart_century','shove_a_penny','green_vs_red','black_vs_white','three_colors','la_suite','color_call','bim_bam_boum','saute_moutons','troupeau_en_danger','une_ptite_raclette','hi_score','un_deux_trois_soleil','le_loup','chat_souris','eperviers','colin_maillard','ballon_prisonnier','final_buzzer','maze_chase','chien_chat','escape_game','iceberg','objectif_lune','golden_dart','roller_coaster','jackpot','hollywood','saut_a_la_corde','athletisme','calendrier_maya','chute_libre','tyrolien','mont_blanc','everest','summit_14','mafia','vikings','codebreaker','black_flag','pyramides','menhir_mayhem','attila','poseidon','cosmo_knights','draco_spheres','mythologie','jardinier','microscopia','disjoncte','jurassic_dart','face_mystere','align_4','spartacus','cheval_de_troie','sniper','petit_bac','luciole','sabaudia_dauphine','galaxies','apocalypse','mistigri','radin','corbeau_renard','darts_impossible') and v#>>'{resume,mode}'='wave61' and v#>>'{resume,route}'='wave61_play' and v#>>'{resume,modeId}'=v->>'kind' and v#>>'{resume,state,mode}'='wave61' and v#>>'{resume,state,modeId}'=v->>'kind')),false) or jsonb_typeof(v->'updatedAt') is distinct from 'number' or (v->>'updatedAt')::numeric<=0 or jsonb_typeof(v->'resume') is distinct from 'object' or coalesce(v->>'winnerId','')<>'' or coalesce(v->>'finishedAt','')<>'' or v#>>'{summary,finished}'='true' then raise exception 'MSS_LIVE_INVALID'; end if;
  if jsonb_typeof(v#>'{resume,config}') is distinct from 'object' then raise exception 'MSS_LIVE_INVALID_CONFIG'; end if;
  if v->>'kind'='x01' then
    if jsonb_typeof(v#>'{resume,darts}') is distinct from 'array' or jsonb_typeof(v#>'{resume,livePayload,darts}') is distinct from 'array' or v#>'{resume,darts}' is distinct from v#>'{resume,livePayload,darts}' then raise exception 'MSS_LIVE_INVALID_LOG'; end if;
  elsif v->>'kind' in ('top_10','tic_tac_toe') then
    if jsonb_typeof(v#>'{resume,livePayload}') is distinct from 'object' then raise exception 'MSS_LIVE_INVALID_STATE'; end if;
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
-- Generic game slots (config and active snapshots), bounded and owner-only.
create or replace function public.mss_guard_game_slot_p9()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
declare previous public.account_sync_documents%rowtype; had_previous boolean; prev_bytes bigint:=0; next_bytes bigint; account_bytes bigint; total_bytes bigint; k text; v jsonb;
begin
  if tg_op='UPDATE' then
  if old.document_type='game_slot_p9' and (new.owner_user_id,new.document_type,new.document_id) is distinct from (old.owner_user_id,old.document_type,old.document_id) then raise exception 'MSS_GAME_SLOT_ID_IMMUTABLE'; end if;
  end if;
  if new.document_type<>'game_slot_p9' then return new; end if;
  k:=new.payload->>'key';
  if new.deleted_at is not null or new.client_updated_at<=0 or new.document_id !~ '^[a-f0-9]{64}$' or k is null or new.document_id is distinct from encode(sha256(convert_to(k,'UTF8')),'hex') or length(k)>3507 or not (k in ('babyfoot_state_v3','dc-petanque-active-v1','dc-petanque-config-v1','dc-pingpong-state','dc_dice_state_v1','mss_bobs27_active_match_v1','mss:tossit:draft:v132','dc_football_custom_presets_v1','mss:x01:quick-config:v1','msc.super_bull.last_config.v3') or k ~ '^dc_modecfg_[a-z0-9_]{1,100}$' or k ~ '^dc_wave61_cfg_[a-z0-9_]{1,100}$' or k like 'spider:%') then raise exception 'MSS_GAME_SLOT_INVALID'; end if;
  if jsonb_typeof(new.payload->'value') is distinct from 'string' and jsonb_typeof(new.payload->'value') is distinct from 'null' then raise exception 'MSS_GAME_SLOT_INVALID_VALUE'; end if;
  next_bytes:=octet_length(new.payload::text)+octet_length(new.document_id)+256;
  if next_bytes>655360 then raise exception 'MSS_GAME_SLOT_ITEM_QUOTA'; end if;
  if jsonb_typeof(new.payload->'value')='string' then
    v:=(new.payload->>'value')::jsonb;
    if jsonb_typeof(v) not in ('object','array') then raise exception 'MSS_GAME_SLOT_INVALID_VALUE'; end if;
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
