-- =====================================================================
-- 0075: Challenge scores are open to everyone, picks are final once placed
--   1. Anyone signed in who opens a challenge link sees every player's scores
--      straight away (free). Before, they stayed hidden until the first kickoff.
--   2. Because scores are visible, nobody can change them after creating or
--      joining (otherwise a player could wait and copy or counter the others).
--      A creator who made a mistake can still cancel while nobody has joined.
-- Safe to re-run.
-- =====================================================================

create or replace function public.get_challenge(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c        public.challenges;
  v_uid    uuid := auth.uid();
  v_member boolean;
  v_locked boolean;
  v_out    jsonb;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select * into c from public.challenges where code = upper(trim(p_code));
  if c.id is null then return null; end if;
  perform public.settle_challenge_if_due(c.id);
  select * into c from public.challenges where id = c.id;

  v_member := exists (select 1 from public.challenge_entries where challenge_id = c.id and user_id = v_uid);
  v_locked := c.lock_at <= now() or c.status <> 'open';

  select jsonb_build_object(
    'id', c.id, 'code', c.code, 'title', c.title, 'stake_units', c.stake_units,
    'max_players', c.max_players, 'fee_pct', c.fee_pct, 'status', c.status,
    'lock_at', c.lock_at, 'prize_units', c.prize_units, 'created_at', c.created_at,
    'props', to_jsonb(coalesce(c.props, '{}')),
    'creator', (select username from public.profiles where id = c.creator_id),
    'is_creator', c.creator_id = v_uid,
    'is_member', v_member,
    'locked', v_locked,
    'players', (select count(*) from public.challenge_entries where challenge_id = c.id),
    'matches', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', m.id, 'home_team', m.home_team, 'away_team', m.away_team,
               'home_crest', m.home_crest, 'away_crest', m.away_crest,
               'competition', m.competition, 'kickoff_at', m.kickoff_at, 'status', m.status,
               'home_score', m.actual_home_score, 'away_score', m.actual_away_score,
               'ht_home_score', m.ht_home_score, 'ht_away_score', m.ht_away_score)
             order by m.kickoff_at, m.id)
        from public.challenge_matches cm join public.matches m on m.id = cm.match_id
       where cm.challenge_id = c.id), '[]'::jsonb),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
               'username', p.username, 'is_me', e.user_id = v_uid, 'joined_at', e.joined_at,
               'points', coalesce(e.points, live.pts), 'rank', e.rank, 'payout_units', e.payout_units,
               'picks', case when true then (
                   select jsonb_agg(jsonb_build_object(
                            'match_id', cp.match_id, 'home', cp.home, 'away', cp.away,
                            'btts', cp.btts, 'over25', cp.over25, 'ht', cp.ht,
                            'points', coalesce(cp.points, case when m2.status = 'finished'
                              then public.calc_points(cp.home, cp.away, m2.actual_home_score, m2.actual_away_score)
                                 + public.calc_prop_points(cp.btts, cp.over25, cp.ht, m2.actual_home_score, m2.actual_away_score, m2.ht_home_score, m2.ht_away_score) end),
                            'prop_points', coalesce(cp.prop_points, case when m2.status = 'finished'
                              then public.calc_prop_points(cp.btts, cp.over25, cp.ht, m2.actual_home_score, m2.actual_away_score, m2.ht_home_score, m2.ht_away_score) end)))
                     from public.challenge_picks cp join public.matches m2 on m2.id = cp.match_id
                    where cp.entry_id = e.id) end)
             order by coalesce(e.points, live.pts) desc nulls last, e.joined_at)
        from public.challenge_entries e
        join public.profiles p on p.id = e.user_id
        left join lateral (
          select sum(public.calc_points(cp.home, cp.away, m3.actual_home_score, m3.actual_away_score)
                   + public.calc_prop_points(cp.btts, cp.over25, cp.ht, m3.actual_home_score, m3.actual_away_score, m3.ht_home_score, m3.ht_away_score)) pts
            from public.challenge_picks cp join public.matches m3 on m3.id = cp.match_id
           where cp.entry_id = e.id and m3.status = 'finished' and v_locked
        ) live on true
       where e.challenge_id = c.id), '[]'::jsonb)
  ) into v_out;
  return v_out;
end $$;
revoke execute on function public.get_challenge(text) from public, anon;
grant  execute on function public.get_challenge(text) to authenticated;

create or replace function public.update_challenge_picks(p_code text, p_picks jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  raise exception 'scores are final once you are in, so everyone can see them. Cancel the challenge if nobody has joined yet.';
end $$;
revoke execute on function public.update_challenge_picks(text, jsonb) from public, anon;
grant  execute on function public.update_challenge_picks(text, jsonb) to authenticated;

-- The "You're in" notification no longer says scores can be changed.
do $$
declare d text;
begin
  d := pg_get_functiondef('public.notify_ledger_entry()'::regprocedure);
  d := replace(d, 'You can change your scores until the first kickoff.', 'Everyone can see your scores and they are final.');
  execute d;
end $$;

notify pgrst, 'reload schema';
