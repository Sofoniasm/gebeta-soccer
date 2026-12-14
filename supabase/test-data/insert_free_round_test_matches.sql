-- =====================================================================
-- TEST ONLY: 10 fake matches for trying a FREE round that only admins see.
-- Run in the Supabase SQL Editor.
--   * Kickoffs are 60 days away, so they stay off the public schedule,
--     Tournaments and Challenges pages (those look 3 weeks ahead at most).
--   * League "TEST": automatic rounds never pick them up, and the match sync
--     never touches them (provider = 'test').
--   * Do NOT settle this round: a settled round shows under "Recent winners".
-- Remove everything afterwards with remove_free_round_test.sql.
-- =====================================================================
insert into public.matches (provider, external_id, competition, home_team, away_team, kickoff_at, status)
select 'test', 910000 + g, 'TEST', 'Free Test Home ' || g, 'Free Test Away ' || g,
       now() + interval '60 days' + g * interval '1 minute', 'scheduled'
  from generate_series(1, 10) g
on conflict (provider, external_id) do update
  set kickoff_at = excluded.kickoff_at, status = 'scheduled'
  where public.matches.round_id is null;

select count(*) as free_test_matches from public.matches
 where provider = 'test' and external_id::bigint between 910001 and 910010;
