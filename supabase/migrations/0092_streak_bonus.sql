-- 0092: weekly streak bonus. Every 4th week in a row with a finished paid round
-- earns 0.5 Unit. The bonus must be played before it can be withdrawn or sent.
-- A refunded week does not count. Counting starts Monday 14 Dec 2026.
-- Needs 0081. Safe to re-run.

alter table public.wallet_ledger drop constraint if exists wallet_ledger_kind_check;
alter table public.wallet_ledger add constraint wallet_ledger_kind_check
  check (kind in ('deposit', 'withdrawal', 'entry_fee', 'payout', 'refund', 'adjustment', 'subscription', 'commission', 'transfer', 'bonus'));

-- one bonus per player per week reached, however often the sync runs
create unique index if not exists wallet_ledger_streak_once on public.wallet_ledger (user_id, reference) where kind = 'bonus';

create or replace function public.wallet_holds(p_user_id uuid, out locked numeric, out bonus numeric)
language plpgsql stable security definer set search_path = public as $$
declare
  l       public.wallet_ledger;
  v_bal   numeric := 0;
  v_used  jsonb := '{}';
  v_key   text;
  v_l     numeric;
  v_b     numeric;
  v_rest  numeric;
  v_agent boolean := coalesce(current_setting('gs.skip_agent', true), '') <> 'on'
                     and (public.agent_hold_summary(p_user_id) ->> 'active')::boolean;
begin
  locked := 0;
  bonus := 0;
  -- nothing was ever received or given: nothing to hold back (except an active agent deposit)
  if not exists (select 1 from public.wallet_ledger w where w.user_id = p_user_id
                   and w.amount_units > 0 and w.kind in ('transfer', 'commission', 'adjustment', 'bonus')) then
    if v_agent then locked := coalesce((select balance_units from public.profiles where id = p_user_id), 0); end if;
    return;
  end if;

  for l in select * from public.wallet_ledger w where w.user_id = p_user_id order by w.id loop
    v_bal := v_bal + l.amount_units;
    v_key := case
      when l.kind = 'withdrawal' or l.reference like 'Withdrawal #% rejected' then 'w' || substring(l.reference from '#([0-9]+)')
      else coalesce('s' || l.slip_id, 'c' || l.challenge_id, 'y' || l.royale_id, 'v' || l.survivor_id,
                    'g' || l.gebeta_id, 'd' || l.dama_id, 'h' || l.chess_id, 'l' || l.league_id, 'r' || l.round_id)
    end;
    v_l := 0;
    v_b := 0;

    if l.kind in ('transfer', 'bonus') and l.amount_units > 0 then
      locked := locked + l.amount_units;
    elsif l.kind in ('commission', 'adjustment') and l.amount_units > 0 then
      bonus := bonus + l.amount_units;
    elsif l.kind in ('entry_fee', 'subscription') and l.amount_units < 0 then
      v_l := least(locked, -l.amount_units);
      v_b := least(bonus, -l.amount_units - v_l);
      locked := locked - v_l;
      bonus := bonus - v_b;
    elsif l.kind = 'refund' and v_key is not null then
      v_l := least(l.amount_units, coalesce((v_used -> v_key ->> 'l')::numeric, 0));
      v_b := least(l.amount_units - v_l, coalesce((v_used -> v_key ->> 'b')::numeric, 0));
      locked := locked + v_l;
      bonus := bonus + v_b;
      v_l := -v_l;
      v_b := -v_b;
    end if;

    -- held Units can never be more than the balance (e.g. after a withdrawal)
    v_rest := greatest(0, locked + bonus - greatest(v_bal, 0));
    if v_rest > 0 then
      v_b := v_b + least(bonus, v_rest);
      v_l := v_l + greatest(0, v_rest - bonus);
      locked := locked - greatest(0, v_rest - bonus);
      bonus := bonus - least(bonus, v_rest);
    end if;

    if v_key is not null and (v_l <> 0 or v_b <> 0) then
      v_used := jsonb_set(v_used, array[v_key], jsonb_build_object(
        'l', coalesce((v_used -> v_key ->> 'l')::numeric, 0) + v_l,
        'b', coalesce((v_used -> v_key ->> 'b')::numeric, 0) + v_b));
    end if;
  end loop;
  -- an active agent deposit locks the whole balance until the play requirement and the 7 days are done
  if v_agent then locked := greatest(locked, greatest(v_bal, 0)); end if;
end $$;
revoke execute on function public.wallet_holds(uuid) from public, anon, authenticated;

create or replace function public.pay_streak_bonuses() returns int
language plpgsql security definer set search_path = public as $$
declare
  r     record;
  v_n   int := 0;
  v_ref text;
begin
  for r in
    with played as (
      -- one row per player and week (Monday, Ethiopian time) with a stake that was not refunded
      select distinct s.user_id, date_trunc('week', s.created_at at time zone 'Africa/Addis_Ababa')::date as week
        from public.slips s
        join public.rounds rd on rd.id = s.round_id and rd.status = 'settled'
       where s.created_at >= timestamptz '2026-12-14 00:00+03'
         and (select coalesce(sum(l.amount_units), 0) from public.wallet_ledger l
               where l.slip_id = s.id and l.kind in ('entry_fee', 'refund')) < 0
    ), runs as (
      -- weeks in a row share the same "week minus its number" date
      select user_id, week,
             week - (7 * row_number() over (partition by user_id order by week))::int as run
        from played
    ), counted as (
      select user_id, week, row_number() over (partition by user_id, run order by week) as n from runs
    )
    select user_id, week, n from counted where n % 4 = 0 order by week
  loop
    v_ref := 'Streak bonus: ' || r.n || ' weeks in a row (week of ' || to_char(r.week, 'DD Mon YYYY') || ')';
    insert into public.wallet_ledger (user_id, amount_units, kind, reference)
    values (r.user_id, 0.5, 'bonus', v_ref)
    on conflict (user_id, reference) where kind = 'bonus' do nothing;
    if found then
      insert into public.notifications (user_id, kind, title, body, link, push)
      values (r.user_id, 'streak_bonus', '🔥 Streak bonus',
              r.n || ' weeks in a row: 0.5 Unit is in your wallet. Play it before you can withdraw it.', '/wallet', true);
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end $$;
revoke execute on function public.pay_streak_bonuses() from public, anon, authenticated;
grant  execute on function public.pay_streak_bonuses() to service_role;

notify pgrst, 'reload schema';
