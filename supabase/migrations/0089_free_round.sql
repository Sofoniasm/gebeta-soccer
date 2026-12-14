-- =====================================================================
-- 0089: Free weekly round.
--   A round with rounds.free_prize_units set costs nothing to join. Each
--   player gets one slip, and the house pays the fixed prize, but only when
--   at least free_min_players took part. Ties share the prize.
--   Paid rounds (free_prize_units is null) work exactly as before.
-- Needs 0051 and 0077. Safe to re-run.
-- =====================================================================

alter table public.rounds add column if not exists free_prize_units numeric(12,2)
  check (free_prize_units is null or (free_prize_units > 0 and free_prize_units <= 100));
alter table public.rounds add column if not exists free_min_players int not null default 20
  check (free_min_players >= 2);

-- ---------------------------------------------------------- placing a slip
-- As in 0019, plus the free branch. A free slip writes nothing to the ledger,
-- so the 18+ and "taking a break" checks (normally on the ledger) run here.
create or replace function public.place_slip(p_round_id bigint, p_picks jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_uid  uuid := auth.uid();
  v_fee  numeric;
  v_free numeric;
  v_p    public.profiles;
  v_no   int;
  v_id   bigint;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.profiles where id = v_uid and phone_verified_at is not null) then
    raise exception 'phone not verified';
  end if;
  select entry_fee_units, free_prize_units into v_fee, v_free from public.rounds where id = p_round_id for update;
  if v_fee is null or not public.round_is_bettable(p_round_id) then raise exception 'round is closed'; end if;
  perform 1 from public.validate_slip_picks(p_round_id, p_picks);

  select * into v_p from public.profiles where id = v_uid for update;   -- one placement at a time per player
  if v_free is not null then
    if v_p.date_of_birth is null then raise exception 'the player must add their date of birth (18+) first'; end if;
    if not public.is_adult(v_p.date_of_birth) then raise exception 'you must be 18 or older to play'; end if;
    if v_p.excluded_until is not null and v_p.excluded_until > now() then
      raise exception 'betting paused: you are taking a break until %', to_char(v_p.excluded_until at time zone 'Africa/Addis_Ababa', 'DD Mon YYYY');
    end if;
    if exists (select 1 from public.slips where round_id = p_round_id and user_id = v_uid) then
      raise exception 'one free slip per player';
    end if;
  end if;

  select coalesce(max(slip_no), 0) + 1 into v_no from public.slips where round_id = p_round_id and user_id = v_uid;
  insert into public.slips (round_id, user_id, slip_no) values (p_round_id, v_uid, v_no) returning id into v_id;
  insert into public.slip_picks (slip_id, match_id, home, away)
    select v_id, v.match_id, v.home, v.away from public.validate_slip_picks(p_round_id, p_picks) v;

  if v_free is null then
    insert into public.wallet_ledger (user_id, amount_units, kind, round_id, slip_id, reference, created_by)
    values (v_uid, -v_fee, 'entry_fee', p_round_id, v_id, 'Slip #' || v_no, v_uid);
  end if;

  insert into public.round_entries (round_id, user_id) values (p_round_id, v_uid) on conflict do nothing;
  perform public.mirror_first_slip(v_id);
  return v_no;
exception
  when check_violation then raise exception 'insufficient balance';
end $$;
revoke execute on function public.place_slip(bigint, jsonb) from public, anon;
grant  execute on function public.place_slip(bigint, jsonb) to authenticated;

-- ---------------------------------------------------------- pots shown on pages
-- A free round's prize is the fixed amount; nothing was paid in.
create or replace function public.get_round_pool(p_round_id bigint)
returns table (entrants bigint, pool_units numeric, prize_fund_units numeric, players bigint)
language sql stable security definer set search_path = public as $$
  select count(s.id),
         case when r.free_prize_units is null then count(s.id) * r.entry_fee_units else 0 end,
         coalesce(r.free_prize_units, public.fair_prize_each(r.entry_fee_units, count(s.id)::int, 1, r.house_cut)),
         count(distinct s.user_id)
    from public.rounds r
    left join public.slips s on s.round_id = r.id
   where r.id = p_round_id
   group by r.id;
$$;
grant execute on function public.get_round_pool(bigint) to anon, authenticated;

-- ---------------------------------------------------------- settlement
-- As in 0051, plus the free branch.
create or replace function public.settle_round_slips(
  p_round_id bigint, p_points jsonb, p_slams jsonb, p_payouts jsonb, p_admin_id uuid
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_round   public.rounds;
  v_paid    numeric;
  v_players int;
  v_slips   int;
  v_wins    int;
  v_max     numeric;
begin
  select * into v_round from public.rounds where id = p_round_id for update;
  if v_round.id is null then raise exception 'round not found'; end if;
  if v_round.status not in ('open', 'locked') then raise exception 'round already %', v_round.status; end if;
  if exists (select 1 from public.matches where round_id = p_round_id and status not in ('finished', 'cancelled', 'postponed')) then
    raise exception 'not all matches in this round are finished';
  end if;

  select count(distinct user_id) into v_players from public.slips where round_id = p_round_id;

  -- Fair fee (0049): each winner = own stake + losers' stakes x (1 - cut) / winners.
  -- The database checks the server's payouts never go above that.
  select count(*) into v_slips from public.slips where round_id = p_round_id;
  select count(*) filter (where (x ->> 'units')::numeric > 0), coalesce(sum((x ->> 'units')::numeric), 0)
    into v_wins, v_paid from jsonb_array_elements(p_payouts) x;
  if v_round.free_prize_units is not null then
    if v_paid > v_round.free_prize_units + 0.001 then raise exception 'payouts (%) exceed the prize (%)', v_paid, v_round.free_prize_units; end if;
    if v_players < v_round.free_min_players and v_paid > 0 then raise exception 'not enough players for the free prize'; end if;
  else
    v_max := public.fair_prize_total(v_round.entry_fee_units, v_slips, v_wins, v_round.house_cut);
    if v_paid > v_max + 0.001 then raise exception 'payouts (%) exceed the prize (%)', v_paid, v_max; end if;
    if v_players = 1 and v_paid > 0 then raise exception 'only one player in this round: refund, no payouts'; end if;
  end if;
  if exists (select 1 from jsonb_array_elements(p_payouts) x
              where not exists (select 1 from public.slips s where s.id = (x ->> 'slip_id')::bigint and s.round_id = p_round_id)) then
    raise exception 'payout to a slip outside this round';
  end if;

  update public.slip_picks sp set points_earned = (x ->> 'points')::numeric
    from jsonb_array_elements(p_points) x
   where sp.id = (x ->> 'pick_id')::bigint
     and sp.slip_id in (select id from public.slips where round_id = p_round_id);
  update public.slips s set slam_points = (x ->> 'slam_points')::numeric
    from jsonb_array_elements(p_slams) x
   where s.id = (x ->> 'slip_id')::bigint and s.round_id = p_round_id;

  update public.predictions p set points_earned = sp.points_earned
    from public.slip_picks sp join public.slips s on s.id = sp.slip_id
   where s.round_id = p_round_id and s.slip_no = 1 and p.user_id = s.user_id and p.match_id = sp.match_id;
  update public.round_entries e set slam_points = s.slam_points
    from public.slips s where s.round_id = p_round_id and s.slip_no = 1 and e.round_id = p_round_id and e.user_id = s.user_id;

  -- Only one player (any number of slips): every stake back in full, no fee, no winner.
  -- No house cut, so no sales commission either.
  if v_players = 1 and v_round.free_prize_units is null then
    insert into public.wallet_ledger (user_id, amount_units, kind, round_id, slip_id, reference, created_by)
    select s.user_id, t.owed, 'refund', p_round_id, s.id,
           'Slip #' || s.slip_no || ': nobody else joined, stake refunded in full', p_admin_id
      from public.slips s
      cross join lateral (
        select -coalesce(sum(l.amount_units) filter (where l.kind = 'entry_fee'), 0)
               - coalesce(sum(l.amount_units) filter (where l.kind = 'refund'), 0) owed
          from public.wallet_ledger l where l.slip_id = s.id
      ) t
     where s.round_id = p_round_id and t.owed > 0
     order by s.slip_no;
    update public.rounds set status = 'settled', settled_at = now() where id = p_round_id;
    return;
  end if;

  insert into public.wallet_ledger (user_id, amount_units, kind, round_id, slip_id, reference, created_by)
  select s.user_id, (x ->> 'units')::numeric, 'payout', p_round_id, s.id,
         'Slip #' || s.slip_no || ' winnings (Rank ' || coalesce(x ->> 'rank', '1') || ')', p_admin_id
    from jsonb_array_elements(p_payouts) x join public.slips s on s.id = (x ->> 'slip_id')::bigint
   where (x ->> 'units')::numeric > 0;

  -- Sales commission: 5% of the round's NORMAL house cut on each referred
  -- player's stakes (net of any refund). Same even if nobody won.
  -- Every match called off: no commission. A free round has no stakes.
  if v_round.free_prize_units is null
     and exists (select 1 from public.matches where round_id = p_round_id and status = 'finished') then
    perform public.pay_referral_commission(t.user_id, p_round_id, null, t.stake, v_round.house_cut, 0.05,
                                           coalesce(nullif(trim(v_round.name), ''), 'Round ' || v_round.id))
       from (
         select l.user_id, -sum(l.amount_units) stake
           from public.wallet_ledger l
          where l.round_id = p_round_id and l.league_id is null and l.challenge_id is null
            and l.kind in ('entry_fee', 'refund')
          group by l.user_id
       ) t
       join public.profiles pr on pr.id = t.user_id
      where pr.referred_by is not null and t.stake > 0;
  end if;

  update public.rounds set status = 'settled', settled_at = now() where id = p_round_id;
end $$;
revoke execute on function public.settle_round_slips(bigint, jsonb, jsonb, jsonb, uuid) from public, anon, authenticated;
grant  execute on function public.settle_round_slips(bigint, jsonb, jsonb, jsonb, uuid) to service_role;

-- ---------------------------------------------------------- no leagues on a free round
-- A paid league is played with round slips; a free slip must not count as one.
create or replace function public.guard_league_free_round() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select free_prize_units from public.rounds where id = new.round_id) is not null then
    raise exception 'A free round cannot be used for a league.';
  end if;
  return new;
end $$;
revoke execute on function public.guard_league_free_round() from public, anon, authenticated;
drop trigger if exists leagues_free_round_guard on public.leagues;
create trigger leagues_free_round_guard before insert on public.leagues
  for each row execute function public.guard_league_free_round();
