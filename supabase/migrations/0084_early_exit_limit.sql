-- 0084: early exit from an agent deposit is limited to one every 7 days.
-- Slows down deposit-and-withdraw cycling (the 6% fee alone is cheap). Same rules as 0081 otherwise.
-- Safe to re-run.

drop function if exists public.request_withdrawal(numeric, text);
create or replace function public.request_withdrawal(p_units numeric, p_phone text, p_early boolean default false)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_bal   numeric;
  v_id    bigint;
  v_lock  numeric;
  v_base  numeric;
  v_hold  jsonb;
  v_fee   numeric := 0;
  v_left  numeric;
  h       record;
  v_take  numeric;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select balance_units into v_bal from public.profiles
   where id = v_uid and phone_verified_at is not null for update;
  if v_bal is null then raise exception 'phone not verified'; end if;
  if p_units is null or p_units < 1 then raise exception 'minimum withdrawal is 1 unit'; end if;
  if v_bal - p_units < 1 then raise exception 'must keep 1 unit in the account'; end if;
  select h2.locked into v_lock from public.wallet_holds(v_uid) h2;
  if v_bal - p_units < v_lock then
    v_hold := public.agent_hold_summary(v_uid);
    if not coalesce(p_early, false) or not (v_hold ->> 'active')::boolean then
      raise exception 'received units must be played first';
    end if;
    -- early exit is for real need, not for cycling money: one every 7 days
    if exists (select 1 from public.withdrawal_requests where user_id = v_uid and fee_units > 0
                 and status in ('pending', 'paid') and created_at > now() - interval '7 days') then
      raise exception 'early exit used recently';
    end if;
    -- early exit: the buffer and any Units received from a friend stay locked; 6% fee on the amount
    perform set_config('gs.skip_agent', 'on', true);
    select h2.locked into v_base from public.wallet_holds(v_uid) h2;
    perform set_config('gs.skip_agent', 'off', true);
    if v_bal - p_units < greatest(1, v_base, (v_hold ->> 'buffer')::numeric) then
      raise exception 'received units must be played first';
    end if;
    v_fee := round(p_units * 0.06, 2);
  end if;
  if p_phone is null or p_phone !~ '^\+251[79][0-9]{8}$' then raise exception 'invalid phone'; end if;
  if (select count(*) from public.withdrawal_requests where user_id = v_uid and status = 'pending') >= 3 then
    raise exception 'too many pending withdrawals';
  end if;

  insert into public.withdrawal_requests (user_id, units, payout_phone, fee_units)
  values (v_uid, p_units, p_phone, v_fee) returning id into v_id;

  insert into public.wallet_ledger (user_id, amount_units, kind, reference, created_by)
  values (v_uid, -p_units, 'withdrawal', 'Withdrawal request #' || v_id, v_uid);

  -- remember how much of each agent deposit left early (the commission clawback looks at this)
  if v_fee > 0 then
    v_left := p_units;
    for h in select * from public.agent_deposit_holds where user_id = v_uid and early_withdrawn_units < units order by id loop
      exit when v_left <= 0;
      v_take := least(v_left, h.units - h.early_withdrawn_units);
      update public.agent_deposit_holds set early_withdrawn_units = early_withdrawn_units + v_take where id = h.id;
      v_left := v_left - v_take;
    end loop;
  end if;
  return v_id;
exception
  when check_violation then raise exception 'insufficient balance';
end $$;
revoke execute on function public.request_withdrawal(numeric, text, boolean) from public, anon;
grant  execute on function public.request_withdrawal(numeric, text, boolean) to authenticated;

notify pgrst, 'reload schema';
