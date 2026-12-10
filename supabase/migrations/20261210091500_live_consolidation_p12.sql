-- P12: extend the existing live guard only; unchanged quotas and P10 game-slot guard.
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
  if jsonb_typeof(v) is distinct from 'object' or v->>'id' is distinct from new.document_id or v->>'matchId' is distinct from new.document_id or v->>'status' is distinct from 'in_progress' or not coalesce((coalesce(v->>'kind','') in ('x01','killer','killer_progressive','gros_6','top_10','tic_tac_toe','castle','gotcha','hare_hounds','pendu','menteur','crados','fifty_one_by_five','looper','call_three','steeplechase','ptit_hun','bss_king','darts_poker','football','ocean_control','cargo','darts_firefighter','loterie','super_bull','challenge','shanghai','capital','molkky','cricket') or (v->>'kind' in ('tug_rush','demineur','heist_180','mexicain','hot_potato','zombie_siege','replicat','knockback','double_down','nine_dart_century','shove_a_penny','green_vs_red','black_vs_white','three_colors','la_suite','color_call','bim_bam_boum','saute_moutons','troupeau_en_danger','une_ptite_raclette','hi_score','un_deux_trois_soleil','le_loup','chat_souris','eperviers','colin_maillard','ballon_prisonnier','final_buzzer','maze_chase','chien_chat','escape_game','iceberg','objectif_lune','golden_dart','roller_coaster','jackpot','hollywood','saut_a_la_corde','athletisme','calendrier_maya','chute_libre','tyrolien','mont_blanc','everest','summit_14','mafia','vikings','codebreaker','black_flag','pyramides','menhir_mayhem','attila','poseidon','cosmo_knights','draco_spheres','mythologie','jardinier','microscopia','disjoncte','jurassic_dart','face_mystere','align_4','spartacus','cheval_de_troie','sniper','petit_bac','luciole','sabaudia_dauphine','galaxies','apocalypse','mistigri','radin','corbeau_renard','darts_impossible') and v#>>'{resume,mode}'='wave61' and v#>>'{resume,route}'='wave61_play' and v#>>'{resume,modeId}'=v->>'kind' and v#>>'{resume,state,mode}'='wave61' and v#>>'{resume,state,modeId}'=v->>'kind')),false) or jsonb_typeof(v->'updatedAt') is distinct from 'number' or (v->>'updatedAt')::numeric<=0 or jsonb_typeof(v->'resume') is distinct from 'object' or coalesce(v->>'winnerId','')<>'' or coalesce(v->>'finishedAt','')<>'' or v#>>'{summary,finished}'='true' then raise exception 'MSS_LIVE_INVALID'; end if;
  if jsonb_typeof(v#>'{resume,config}') is distinct from 'object' then raise exception 'MSS_LIVE_INVALID_CONFIG'; end if;
  if v->>'kind' in ('shanghai','capital','molkky','cricket') and (v#>>'{resume,route}' is distinct from (case when v->>'kind'='cricket' then 'cricket' else (v->>'kind')||'_play' end) or (v->>'kind'<>'molkky' and v#>>'{resume,version}' is distinct from '12')) then raise exception 'MSS_LIVE_INVALID_ROUTE'; end if;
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
commit;
