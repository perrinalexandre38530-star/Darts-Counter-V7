-- P4: private, bounded, content-addressed image cache; no Storage/R2 writes.
begin;
create table if not exists public.mss_private_media_assets_v1 (
 owner_user_id uuid not null references auth.users(id) on delete cascade,
 sha256 text not null,
 data_url text not null,
 payload_bytes integer not null check(payload_bytes between 1 and 800000),
 primary key(owner_user_id,sha256)
);
create table if not exists public.mss_private_media_refs_v1 (
 owner_user_id uuid not null references auth.users(id) on delete cascade,
 media_key text not null,
 sha256 text not null,
 revision_ms bigint not null,
 primary key(owner_user_id,media_key),
 foreign key(owner_user_id,sha256) references public.mss_private_media_assets_v1(owner_user_id,sha256) on delete cascade
);
alter table public.mss_private_media_assets_v1 enable row level security;
alter table public.mss_private_media_refs_v1 enable row level security;
revoke all on public.mss_private_media_assets_v1,public.mss_private_media_refs_v1 from public,anon,authenticated;
grant select on public.mss_private_media_refs_v1 to authenticated;
drop policy if exists mss_private_media_read_own on public.mss_private_media_refs_v1;
create policy mss_private_media_read_own on public.mss_private_media_refs_v1 for select to authenticated using(owner_user_id=auth.uid());

create or replace function public.mss_private_media_read_v1(p_owner uuid,p_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
 if auth.uid() is null or p_owner is null or auth.uid() <> p_owner then raise exception 'MSS_MEDIA_AUTH'; end if;
 select jsonb_build_object('media_key',r.media_key,'sha256',r.sha256,'revision_ms',r.revision_ms,'data_url',a.data_url)
 into result from public.mss_private_media_refs_v1 r join public.mss_private_media_assets_v1 a using(owner_user_id,sha256)
 where r.owner_user_id=p_owner and r.media_key=p_key;
 return result;
end $$;

create or replace function public.mss_private_media_write_v1(p_owner uuid,p_key text,p_revision bigint,p_sha text,p_data text,p_expected_sha text,p_expected_revision bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare prior public.mss_private_media_refs_v1%rowtype; actual_sha text; bytes integer; old_bytes integer:=0; new_bytes integer:=0; count_delta integer:=0;
begin
 if auth.uid() is null or p_owner is null or auth.uid() <> p_owner then raise exception 'MSS_MEDIA_AUTH'; end if;
 if p_key is null or p_key !~ '^(profile_avatar|bot_avatar|dartset_main|dartset_thumb|team_logo|team_cover|club_logo|club_cover|gallery_item|avatar_ai_gallery):[a-zA-Z0-9:_-]{1,200}$' or p_revision is null or p_revision < 1 or p_revision > (extract(epoch from clock_timestamp())*1000)::bigint+300000 then raise exception 'MSS_MEDIA_INVALID'; end if;
 if p_sha is null or p_sha !~ '^[a-f0-9]{64}$' then raise exception 'MSS_MEDIA_INVALID_HASH'; end if;
 -- A single transaction lock protects global/account quotas and replacement GC.
 perform pg_catalog.pg_advisory_xact_lock(19641209,4);
 select * into prior from public.mss_private_media_refs_v1 where owner_user_id=p_owner and media_key=p_key;
 if prior.sha256 is not null and (prior.sha256=p_sha or prior.revision_ms>=p_revision) then
   return jsonb_build_object('sha256',prior.sha256,'revision_ms',prior.revision_ms);
 end if;
 if coalesce(prior.sha256,'')<>coalesce(p_expected_sha,'') or coalesce(prior.revision_ms,0)<>coalesce(p_expected_revision,0) then raise exception 'MSS_MEDIA_CONFLICT'; end if;
 if not exists(select 1 from public.mss_private_media_assets_v1 where owner_user_id=p_owner and sha256=p_sha) then
   if p_data is null or length(p_data)>800000 or p_data !~ '^data:image/(png|jpeg|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$' then raise exception 'MSS_MEDIA_INVALID_IMAGE'; end if;
   actual_sha:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.decode(split_part(p_data,',',2),'base64')),'hex');
   if actual_sha<>p_sha then raise exception 'MSS_MEDIA_INVALID_HASH'; end if;
   new_bytes:=octet_length(p_data);
 end if;
 if prior.sha256 is null then count_delta:=1;
 elsif not exists(select 1 from public.mss_private_media_refs_v1 where owner_user_id=p_owner and sha256=prior.sha256 and media_key<>p_key) then
   select payload_bytes into old_bytes from public.mss_private_media_assets_v1 where owner_user_id=p_owner and sha256=prior.sha256;
 end if;
 if (select coalesce(sum(payload_bytes),0) from public.mss_private_media_assets_v1 where owner_user_id=p_owner)+new_bytes-coalesce(old_bytes,0)>8388608
 or (select coalesce(sum(payload_bytes),0) from public.mss_private_media_assets_v1)+new_bytes-coalesce(old_bytes,0)>33554432
 or (select count(*) from public.mss_private_media_refs_v1 where owner_user_id=p_owner)+count_delta>400
 or (select count(*) from public.mss_private_media_refs_v1)+count_delta>4000 then raise exception 'MSS_MEDIA_QUOTA'; end if;
 if new_bytes>0 then insert into public.mss_private_media_assets_v1 values(p_owner,p_sha,p_data,new_bytes); end if;
 insert into public.mss_private_media_refs_v1 values(p_owner,p_key,p_sha,p_revision)
 on conflict(owner_user_id,media_key) do update set sha256=excluded.sha256,revision_ms=excluded.revision_ms;
 if prior.sha256 is not null and prior.sha256<>p_sha then
 delete from public.mss_private_media_assets_v1 a where a.owner_user_id=p_owner and a.sha256=prior.sha256 and not exists(select 1 from public.mss_private_media_refs_v1 r where r.owner_user_id=a.owner_user_id and r.sha256=a.sha256);
 end if;
 return jsonb_build_object('sha256',p_sha,'revision_ms',p_revision);
end $$;
revoke all on function public.mss_private_media_read_v1(uuid,text),public.mss_private_media_write_v1(uuid,text,bigint,text,text,text,bigint) from public,anon,authenticated;
grant execute on function public.mss_private_media_read_v1(uuid,text),public.mss_private_media_write_v1(uuid,text,bigint,text,text,text,bigint) to authenticated;
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='mss_private_media_refs_v1') then
 alter publication supabase_realtime add table public.mss_private_media_refs_v1;
 end if;
end $$;
commit;
