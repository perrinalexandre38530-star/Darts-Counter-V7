-- P4: extend the catalog and serialize refresh/history per connected account.
begin;
alter table public.mss_match_connect_links drop constraint if exists mss_match_connect_links_provider_check;
alter table public.mss_match_connect_links add constraint mss_match_connect_links_provider_check check (provider in ('dartcounter','dartsmind','dartconnect','nakka','autodarts','scolia','mydarttraining','dartson','compteur_flechettes','dartz','darts_scorer_180','darts_scoreboard','darts_scoreboard_gilman','russ_bray','darts_atlas','countdarts','smartdart','score_darts','dart_eye','dartist','easy_darts_scorer','darteer','darts_scorekeeper_2026','my_darts_180','darts_scorer_501','dartz_x01','mobile_darts_scorer','bougnat_darts','darts_assistant','scorenow_darts','darts_scorer_tournament','darts_scorer_501_ios','180_darts'));
alter table public.mss_match_connect_links add column if not exists sync_lease uuid, add column if not exists sync_until timestamptz;
commit;
