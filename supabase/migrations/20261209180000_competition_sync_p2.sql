-- P2: differential updates. Depends on P1; no new storage table or service.
-- Keep P1 RPC for initial uploads, whole-document deletions and older clients.
create or replace function public.mss_competition_sync_delta_v2(
  p_owner uuid, p_id text, p_expected_revision bigint, p_digest text, p_delta jsonb
) returns bigint language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  old_row public.mss_competition_sync_v1%rowtype;
  tombstones jsonb;
  merged_matches jsonb;
  merged_doc jsonb;
begin
  if uid is null or p_owner is distinct from uid then raise exception 'MSS_SYNC_AUTH_REQUIRED'; end if;
  if p_id is null or char_length(p_id) not between 1 and 180 or p_expected_revision is null or p_expected_revision <= 0
     or p_digest is null or p_digest !~ '^[0-9a-f]{64}$' or p_delta is null or jsonb_typeof(p_delta) <> 'object'
     or coalesce(jsonb_typeof(p_delta->'matches'),'') <> 'array'
     or coalesce(jsonb_typeof(p_delta->'matchDeleted'),'') <> 'object'
     or (p_delta - 'matches' - 'matchDeleted' - 'tournament') <> '{}'::jsonb then
    raise exception 'MSS_SYNC_INVALID_DOCUMENT';
  end if;
  if octet_length(p_delta::text) > 1048576 then raise exception 'MSS_SYNC_DOCUMENT_LIMIT'; end if;
  -- Same lock as P1, so a legacy full upload cannot race the read/modify/write.
  perform pg_catalog.pg_advisory_xact_lock(20861208, 910);
  select * into old_row from public.mss_competition_sync_v1 where owner_user_id=uid and competition_id=p_id;
  if coalesce(old_row.revision,0) <> p_expected_revision then raise exception 'MSS_SYNC_REVISION_CONFLICT'; end if;
  if coalesce(old_row.payload->>'deletedAt','0') <> '0' then raise exception 'MSS_SYNC_DELETED'; end if;
  if p_delta ? 'tournament' and coalesce(jsonb_typeof(p_delta->'tournament'),'') <> 'object' then raise exception 'MSS_SYNC_INVALID_DOCUMENT'; end if;
  if exists (select 1 from jsonb_array_elements(p_delta->'matches') as m(value)
      where jsonb_typeof(m.value) <> 'object' or coalesce(m.value->>'id','') = '')
    or (select count(*) from jsonb_array_elements(p_delta->'matches')) <>
       (select count(distinct m.value->>'id') from jsonb_array_elements(p_delta->'matches') as m(value)) then
    raise exception 'MSS_SYNC_INVALID_DOCUMENT';
  end if;
  if exists (select 1 from jsonb_each(p_delta->'matchDeleted') as d(key,value)
     where d.key = '' or jsonb_typeof(d.value) <> 'number' or d.value::text !~ '^[1-9][0-9]{0,15}$') then
    raise exception 'MSS_SYNC_INVALID_TOMBSTONE';
  end if;
  tombstones := coalesce(old_row.payload->'matchDeleted','{}'::jsonb) || (p_delta->'matchDeleted');
  -- Explicit deletions cannot be undone by a delta (including stale timestamps).
  if exists (select 1 from jsonb_each(coalesce(old_row.payload->'matchDeleted','{}'::jsonb)) as d(key,value)
     where (p_delta->'matchDeleted') ? d.key and (p_delta->'matchDeleted'->>d.key)::numeric < d.value::text::numeric) then
    raise exception 'MSS_SYNC_INVALID_TOMBSTONE';
  end if;
  select coalesce(jsonb_agg(x.value order by x.value->>'id'),'[]'::jsonb) into merged_matches
    from (
      select m.value from jsonb_array_elements(old_row.payload->'matches') as m(value)
      where not exists (select 1 from jsonb_array_elements(p_delta->'matches') as n(value) where n.value->>'id'=m.value->>'id')
      union all select n.value from jsonb_array_elements(p_delta->'matches') as n(value)
    ) as x where not (tombstones ? (x.value->>'id'));
  merged_doc := jsonb_build_object('tournament',coalesce(p_delta->'tournament',old_row.payload->'tournament'), 'matches',merged_matches,'matchDeleted',tombstones);
  -- Reuse P1 ownership, quotas, revision checks and atomic persistence.
  return public.mss_competition_sync_write_v1(uid,p_id,p_expected_revision,p_digest,merged_doc);
end $$;
revoke all on function public.mss_competition_sync_delta_v2(uuid,text,bigint,text,jsonb) from public, anon;
grant execute on function public.mss_competition_sync_delta_v2(uuid,text,bigint,text,jsonb) to authenticated;
