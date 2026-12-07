-- P5: archive only provider-verified matches; no direct client inserts.
begin;
create table if not exists public.mss_match_connect_archive (
 owner_id uuid not null references auth.users(id) on delete cascade,
 provider text not null,
 external_match_id text not null check(length(external_match_id) between 1 and 200),
 external_user_id text not null,
 opponent_name text not null,
 legs_won integer not null check(legs_won between 0 and 99),
 legs_lost integer not null check(legs_lost between 0 and 99 and legs_lost <> legs_won),
 best_visit integer check(best_visit between 0 and 180),
 observed_180s integer check(observed_180s >= 0),
 fastest_leg integer check(fastest_leg between 1 and 500),
 complete_points integer check(complete_points >= 0),
 complete_darts integer check(complete_darts > 0),
 payload jsonb not null,
 imported_at timestamptz not null default now(),
 primary key(owner_id,provider,external_match_id),
 check ((complete_points is null) = (complete_darts is null))
);
create index if not exists mss_mc_archive_recent on public.mss_match_connect_archive(owner_id,imported_at desc,provider,external_match_id);
alter table public.mss_match_connect_archive enable row level security;
revoke all on public.mss_match_connect_archive from public,anon,authenticated;
grant select,delete on public.mss_match_connect_archive to authenticated;
grant select,insert,delete on public.mss_match_connect_archive to service_role;
drop policy if exists mss_mc_archive_read on public.mss_match_connect_archive;
create policy mss_mc_archive_read on public.mss_match_connect_archive for select to authenticated using (owner_id=(select auth.uid()));
drop policy if exists mss_mc_archive_delete on public.mss_match_connect_archive;
create policy mss_mc_archive_delete on public.mss_match_connect_archive for delete to authenticated using (owner_id=(select auth.uid()));
-- Lock the active grant while writing; disconnect/reauthorization cannot race the archive insert.
create or replace function public.mss_mc_archive_page(p_owner uuid,p_provider text,p_attempt uuid,p_lease uuid,p_rows jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare current_external text; inserted integer;
begin
 select external_user_id into current_external from public.mss_match_connect_links
 where owner_id=p_owner and provider=p_provider and attempt_id=p_attempt and sync_lease=p_lease
 and phase='connected' and sync_until>now() for update;
 if not found or current_external is null then raise exception 'Connection no longer valid'; end if;
 if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows)>100 then raise exception 'Invalid page'; end if;
 insert into public.mss_match_connect_archive(owner_id,provider,external_match_id,external_user_id,opponent_name,legs_won,legs_lost,best_visit,observed_180s,fastest_leg,complete_points,complete_darts,payload)
 select p_owner,p_provider,r.external_match_id,r.external_user_id,r.opponent_name,r.legs_won,r.legs_lost,r.best_visit,r.observed_180s,r.fastest_leg,r.complete_points,r.complete_darts,r.payload
 from jsonb_to_recordset(p_rows) as r(external_match_id text,external_user_id text,opponent_name text,legs_won integer,legs_lost integer,best_visit integer,observed_180s integer,fastest_leg integer,complete_points integer,complete_darts integer,payload jsonb)
 where r.external_user_id=current_external
 on conflict(owner_id,provider,external_match_id) do nothing;
 get diagnostics inserted=row_count;
 return inserted;
end; $$;
revoke all on function public.mss_mc_archive_page(uuid,text,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.mss_mc_archive_page(uuid,text,uuid,uuid,jsonb) to service_role;
-- RLS applies to the invoking user; totals are per source, not a cross-provider union of unique physical matches.
create or replace function public.mss_mc_archive_stats()
returns table(provider text, matches bigint,wins bigint,legs_won bigint,legs_lost bigint,best_visit integer,observed_180s bigint,fastest_leg integer,average3 numeric,average_matches bigint)
language sql stable security invoker set search_path = '' as $$
 select a.provider,count(*),count(*) filter(where a.legs_won>a.legs_lost),sum(a.legs_won),sum(a.legs_lost),max(a.best_visit),sum(a.observed_180s),min(a.fastest_leg),
 round(3.0*sum(a.complete_points)/nullif(sum(a.complete_darts),0),2),count(a.complete_darts)
 from public.mss_match_connect_archive a where a.owner_id=(select auth.uid()) group by a.provider order by a.provider;
$$;
revoke all on function public.mss_mc_archive_stats() from public,anon;
grant execute on function public.mss_mc_archive_stats() to authenticated;
commit;
