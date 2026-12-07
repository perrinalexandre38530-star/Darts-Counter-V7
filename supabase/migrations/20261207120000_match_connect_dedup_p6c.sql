-- P6C: explicit, reversible grouping of duplicate matches in one private archive.
-- No guessed linkage by date, score or opponent. Source reports are preserved.
begin;
create table if not exists public.mss_mc_archive_duplicates (
 owner_id uuid not null references auth.users(id) on delete cascade,
 duplicate_provider text not null, duplicate_match_id text not null,
 canonical_provider text not null, canonical_match_id text not null,
 created_at timestamptz not null default now(),
 primary key(owner_id,duplicate_provider,duplicate_match_id),
 foreign key(owner_id,duplicate_provider,duplicate_match_id) references public.mss_match_connect_archive(owner_id,provider,external_match_id) on delete cascade,
 foreign key(owner_id,canonical_provider,canonical_match_id) references public.mss_match_connect_archive(owner_id,provider,external_match_id) on delete cascade,
 check ((duplicate_provider,duplicate_match_id) <> (canonical_provider,canonical_match_id))
);
create index if not exists mss_mc_duplicates_canonical on public.mss_mc_archive_duplicates(owner_id,canonical_provider,canonical_match_id);
alter table public.mss_mc_archive_duplicates enable row level security;
revoke all on public.mss_mc_archive_duplicates from public,anon,authenticated;
grant select on public.mss_mc_archive_duplicates to authenticated;
drop policy if exists mss_mc_duplicates_read on public.mss_mc_archive_duplicates;
create policy mss_mc_duplicates_read on public.mss_mc_archive_duplicates for select to authenticated using(owner_id=(select auth.uid()));
-- Owner derived solely from verified Supabase session. Serialize edits per account.
create or replace function public.mss_mc_link_duplicate(p_duplicate_provider text,p_duplicate_id text,p_canonical_provider text,p_canonical_id text)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid(); a public.mss_match_connect_archive%rowtype; b public.mss_match_connect_archive%rowtype;
begin
 if uid is null then raise exception 'Authentication required'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text, 617));
 if (p_duplicate_provider,p_duplicate_id)=(p_canonical_provider,p_canonical_id) then raise exception 'Same record'; end if;
 select * into a from public.mss_match_connect_archive where owner_id=uid and provider=p_duplicate_provider and external_match_id=p_duplicate_id for key share;
 if not found then raise exception 'Duplicate not found'; end if;
 select * into b from public.mss_match_connect_archive where owner_id=uid and provider=p_canonical_provider and external_match_id=p_canonical_id for key share;
 if not found then raise exception 'Canonical record not found'; end if;
 if a.legs_won<>b.legs_won or a.legs_lost<>b.legs_lost then raise exception 'Scores differ'; end if;
 -- A primary record cannot itself be an alias, and a record with children cannot become an alias.
 if exists(select 1 from public.mss_mc_archive_duplicates d where d.owner_id=uid and ((d.duplicate_provider,d.duplicate_match_id)=(p_canonical_provider,p_canonical_id) or (d.canonical_provider,d.canonical_match_id)=(p_duplicate_provider,p_duplicate_id))) then raise exception 'Existing group: unlink before regrouping'; end if;
 if exists(select 1 from public.mss_mc_archive_duplicates d where d.owner_id=uid and (d.duplicate_provider,d.duplicate_match_id)=(p_duplicate_provider,p_duplicate_id) and (d.canonical_provider,d.canonical_match_id)<>(p_canonical_provider,p_canonical_id)) then raise exception 'Already linked: unlink first'; end if;
 insert into public.mss_mc_archive_duplicates(owner_id,duplicate_provider,duplicate_match_id,canonical_provider,canonical_match_id) values(uid,p_duplicate_provider,p_duplicate_id,p_canonical_provider,p_canonical_id) on conflict do nothing;
end; $$;
revoke all on function public.mss_mc_link_duplicate(text,text,text,text) from public,anon,authenticated;
grant execute on function public.mss_mc_link_duplicate(text,text,text,text) to authenticated;
create or replace function public.mss_mc_unlink_duplicate(p_provider text,p_match_id text)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'Authentication required'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,617));
 delete from public.mss_mc_archive_duplicates where owner_id=uid and duplicate_provider=p_provider and duplicate_match_id=p_match_id;
end; $$;
revoke all on function public.mss_mc_unlink_duplicate(text,text) from public,anon,authenticated;
grant execute on function public.mss_mc_unlink_duplicate(text,text) to authenticated;
create or replace function public.mss_mc_archive_consolidated()
returns table(matches bigint,wins bigint,legs_won bigint,legs_lost bigint,average3 numeric,average_matches bigint,excluded_duplicates bigint)
language sql stable security invoker set search_path='' as $$
 select count(*),count(*) filter(where a.legs_won>a.legs_lost),coalesce(sum(a.legs_won),0),coalesce(sum(a.legs_lost),0),round(3.0*sum(a.complete_points)/nullif(sum(a.complete_darts),0),2),count(a.complete_darts),
 (select count(*) from public.mss_mc_archive_duplicates d where d.owner_id=(select auth.uid()))
 from public.mss_match_connect_archive a where a.owner_id=(select auth.uid()) and not exists(select 1 from public.mss_mc_archive_duplicates d where d.owner_id=a.owner_id and d.duplicate_provider=a.provider and d.duplicate_match_id=a.external_match_id);
$$;
revoke all on function public.mss_mc_archive_consolidated() from public,anon,authenticated;
grant execute on function public.mss_mc_archive_consolidated() to authenticated;
commit;
