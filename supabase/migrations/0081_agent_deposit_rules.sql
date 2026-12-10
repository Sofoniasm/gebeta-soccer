-- 0081: Agent (collector) deposits get safeguards, and the commission is split.
--
-- Builds on 0078 (collector batches). Rules, all in Units (1 Unit = 200 ETB):
--   * every Unit credited from a batch line creates an agent_deposit_holds row. While ANY such hold is
--     active the player's balance cannot be withdrawn or sent (wallet_holds locks it), because the
--     deposit may come from a deposit-and-withdraw trick. A hold ends when BOTH are true:
--       - the player has staked at least 1.8 x the deposit since it arrived, and
--       - 7 days have passed.
--   * early exit: before that the player may withdraw with a 6% fee, but a locked buffer stays
--     (the larger of 1.25 Units = 250 ETB or 6% of the deposit). Betting with it is always allowed.
--   * commission: the collector's rate is split 75% / 25%. 75% is paid when the batch is approved, 25% is
--     held for 21 days and released by release_collector_commissions(); if more than 40% of the batch
--     was taken out early (early exit) the held part is cancelled.
--   * the admin can reject single lines; the amount received must equal the lines that stay.
--   * the same transaction number cannot be used for two live batches.
--   * every admin decision is written to agent_audit.
-- Needs 0070, 0078. Safe to re-run.

-- ---------------------------------------------------------------- tables
alter table public.deposit_batches add column if not exists receipt_path text check (receipt_path is null or char_length(receipt_path) <= 300);
create unique index if not exists deposit_batches_live_reference
  on public.deposit_batches (lower(btrim(reference))) where status in ('submitted', 'approved') and reference is not null;

alter table public.withdrawal_requests add column if not exists fee_units numeric(12,2) not null default 0 check (fee_units >= 0);

create table if not exists public.agent_deposit_holds (
  id               bigint generated always as identity primary key,
  user_id          uuid not null references public.profiles (id) on delete cascade,
  batch_id         bigint not null references public.deposit_batches (id) on delete restrict,
  line_id          bigint not null unique references public.deposit_batch_lines (id) on delete restrict,
  units            numeric(12,2) not null check (units > 0),
  buffer_units     numeric(12,2) not null check (buffer_units >= 0),
  required_stakes  numeric(12,2) not null check (required_stakes >= 0),
  unlock_at        timestamptz not null,
  early_withdrawn_units numeric(12,2) not null default 0 check (early_withdrawn_units >= 0),
  created_at       timestamptz not null default now()
);
create index if not exists agent_deposit_holds_user_idx on public.agent_deposit_holds (user_id);
create index if not exists agent_deposit_holds_batch_idx on public.agent_deposit_holds (batch_id);

create table if not exists public.collector_commission_holds (
  id            bigint generated always as identity primary key,
  batch_id      bigint not null unique references public.deposit_batches (id) on delete restrict,
  collector_id  uuid not null references public.profiles (id) on delete restrict,
  held_units    numeric(12,2) not null check (held_units > 0),
  release_at    timestamptz not null,
  status        text not null default 'held' check (status in ('held', 'released', 'cancelled')),
  decided_at    timestamptz,
  note          text
);
create index if not exists collector_commission_holds_due on public.collector_commission_holds (release_at) where status = 'held';

create table if not exists public.agent_audit (
  id        bigint generated always as identity primary key,
  batch_id  bigint references public.deposit_batches (id) on delete set null,
  line_id   bigint,
  admin_id  uuid,
  action    text not null,
  note      text,
  at        timestamptz not null default now()
);

alter table public.agent_deposit_holds enable row level security;
alter table public.collector_commission_holds enable row level security;
alter table public.agent_audit enable row level security;
revoke all on public.agent_deposit_holds, public.collector_commission_holds, public.agent_audit from anon, authenticated;

-- ---------------------------------------------------------------- stakes and hold status
-- Units the player has staked since a moment (refunded stakes do not count).
create or replace function public.agent_stakes_since(p_user uuid, p_since timestamptz) returns numeric
language sql stable security definer set search_path = public as $$
  select greatest(0, coalesce(-sum(amount_units) filter (where kind in ('entry_fee', 'subscription')), 0)
                   - coalesce(sum(amount_units) filter (where kind = 'refund' and reference not like 'Withdrawal #%'), 0))
    from public.wallet_ledger where user_id = p_user and created_at >= p_since;
$$;
revoke execute on function public.agent_stakes_since(uuid, timestamptz) from public, anon, authenticated;

-- What is still holding this player's agent deposits: {active, buffer, required_stakes, stakes_done, unlock_at}.
create or replace function public.agent_hold_summary(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  h        record;
  v_done_h numeric;
  v_req    numeric := 0;
  v_done   numeric := 0;
  v_buf    numeric := 0;
  v_unlock timestamptz;
  n        int := 0;
begin
  for h in select * from public.agent_deposit_holds where user_id = p_user order by id loop
    v_done_h := public.agent_stakes_since(p_user, h.created_at);
    if v_done_h >= h.required_stakes and now() >= h.unlock_at then continue; end if;
    n := n + 1;
    v_req := v_req + h.required_stakes;
    v_done := v_done + least(v_done_h, h.required_stakes);
    v_buf := v_buf + h.buffer_units;
    v_unlock := greatest(coalesce(v_unlock, h.unlock_at), h.unlock_at);
  end loop;
  return jsonb_build_object('active', n > 0, 'buffer', v_buf, 'required_stakes', v_req, 'stakes_done', v_done, 'unlock_at', v_unlock);
end $$;
revoke execute on function public.agent_hold_summary(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- wallet_holds (0070) + agent lock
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
                   and w.amount_units > 0 and w.kind in ('transfer', 'commission', 'adjustment')) then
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

    if l.kind = 'transfer' and l.amount_units > 0 then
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

-- ---------------------------------------------------------------- the player's limits (0070) + agent info
create or replace function public.get_my_wallet_limits()
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid  uuid := auth.uid();
  v_bal  numeric;
  v_lock numeric;
  v_bon  numeric;
  v_sent numeric;
  v_hold jsonb;
  v_base numeric;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select balance_units into v_bal from public.profiles where id = v_uid;
  select h.locked, h.bonus into v_lock, v_bon from public.wallet_holds(v_uid) h;
  select coalesce(sum(units), 0) into v_sent from public.transfers
   where from_user = v_uid and created_at > now() - interval '24 hours';
  v_hold := public.agent_hold_summary(v_uid);
  -- early exit: everything above the buffer (and the 1 Unit that stays), with a 6% fee
  perform set_config('gs.skip_agent', 'on', true);
  select h.locked into v_base from public.wallet_holds(v_uid) h;
  perform set_config('gs.skip_agent', 'off', true);
  return jsonb_build_object(
    'locked', v_lock,
    'withdrawable', greatest(0, v_bal - greatest(v_lock, 1)),
    'sendable', greatest(0, least(25 - v_sent, v_bal - greatest(v_lock + v_bon, 1))),
    'left_today', greatest(0, 25 - v_sent),
    'agent_hold', v_hold,
    'early_max', case when (v_hold ->> 'active')::boolean
                      then greatest(0, v_bal - greatest(1, v_base, (v_hold ->> 'buffer')::numeric)) else 0 end,
    'early_fee', 0.06);
end $$;
revoke execute on function public.get_my_wallet_limits() from public, anon;
grant  execute on function public.get_my_wallet_limits() to authenticated;

-- ---------------------------------------------------------------- Telebirr withdrawal, with early exit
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

-- ---------------------------------------------------------------- collector: a transaction number is used once
create or replace function public.collector_submit_batch(p_reference text) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_batch bigint;
  v_ref   text := trim(coalesce(p_reference, ''));
begin
  if v_uid is null then raise exception 'Please log in first.'; end if;
  if char_length(v_ref) < 3 then raise exception 'Write the Telebirr/CBE transaction number or a short note, so the admin can match your payment.'; end if;
  select id into v_batch from public.deposit_batches where collector_id = v_uid and status = 'draft' for update;
  if v_batch is null or not exists (select 1 from public.deposit_batch_lines where batch_id = v_batch) then
    raise exception 'Add at least one player first.';
  end if;
  begin
    update public.deposit_batches set status = 'submitted', reference = left(v_ref, 120), submitted_at = now() where id = v_batch;
  exception when unique_violation then
    raise exception 'This transaction number was already used for another batch.';
  end;
  return v_batch;
end $$;
revoke execute on function public.collector_submit_batch(text) from public, anon;
grant  execute on function public.collector_submit_batch(text) to authenticated;

-- ---------------------------------------------------------------- admin: approve (whole or line by line)
drop function if exists public.admin_approve_batch(bigint, numeric, uuid);
create or replace function public.admin_approve_batch(p_batch_id bigint, p_received_units numeric, p_admin_id uuid, p_reject_line_ids bigint[] default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  b        public.deposit_batches;
  l        record;
  v_total  numeric;
  v_ok     numeric := 0;
  v_ok_n   int := 0;
  v_skip_n int := 0;
  v_rate   numeric;
  v_comm   numeric;
  v_held   numeric;
  v_name   text;
  v_buf    numeric;
begin
  select * into b from public.deposit_batches where id = p_batch_id for update;
  if b.id is null then raise exception 'batch not found'; end if;
  if b.status <> 'submitted' then raise exception 'batch is %, not waiting for approval', b.status; end if;

  -- lines the admin refuses are skipped first; what you received must match the rest
  if p_reject_line_ids is not null and array_length(p_reject_line_ids, 1) > 0 then
    update public.deposit_batch_lines set status = 'skipped', skip_reason = 'Rejected by admin'
     where batch_id = b.id and status = 'pending' and id = any (p_reject_line_ids);
    insert into public.agent_audit (batch_id, line_id, admin_id, action, note)
      select b.id, id, p_admin_id, 'line_rejected', 'Rejected by admin' from public.deposit_batch_lines
       where batch_id = b.id and status = 'skipped' and skip_reason = 'Rejected by admin' and id = any (p_reject_line_ids);
  end if;
  select coalesce(sum(units), 0) into v_total from public.deposit_batch_lines where batch_id = b.id and status = 'pending';
  if v_total = 0 then raise exception 'every line was rejected: reject the whole batch instead'; end if;
  if p_received_units is null or round(p_received_units, 2) <> round(v_total, 2) then
    raise exception 'the amount you received (% Units) does not match the batch total (% Units)', p_received_units, v_total;
  end if;
  select username, collector_rate into v_name, v_rate from public.profiles where id = b.collector_id;

  for l in select * from public.deposit_batch_lines where batch_id = b.id and status = 'pending' order by id loop
    begin
      perform public.admin_add_units(l.user_id, l.units, 'Collector deposit · ' || coalesce(v_name, 'collector') || ' · batch #' || b.id, p_admin_id);
      update public.deposit_batch_lines set status = 'credited' where id = l.id;
      -- safeguards: locked buffer, 1.8x play, 7 days
      v_buf := least(l.units, greatest(1.25, round(l.units * 0.06, 2)));
      insert into public.agent_deposit_holds (user_id, batch_id, line_id, units, buffer_units, required_stakes, unlock_at)
      values (l.user_id, b.id, l.id, l.units, v_buf, round(l.units * 1.8, 2), now() + interval '7 days');
      v_ok := v_ok + l.units; v_ok_n := v_ok_n + 1;
    exception when others then
      update public.deposit_batch_lines set status = 'skipped', skip_reason = left(sqlerrm, 200) where id = l.id;
      v_skip_n := v_skip_n + 1;
    end;
  end loop;

  -- The collector's share comes from the house, on the money that was really credited:
  -- 75% now, 25% after 21 days (released by release_collector_commissions).
  v_comm := floor(v_ok * coalesce(v_rate, 0) * 100) / 100;
  v_held := floor(v_comm * 0.25 * 100) / 100;
  if v_comm - v_held > 0 then
    insert into public.wallet_ledger (user_id, amount_units, kind, reference, created_by)
    values (b.collector_id, v_comm - v_held, 'commission', 'Collector commission · batch #' || b.id, p_admin_id);
  end if;
  if v_held > 0 then
    insert into public.collector_commission_holds (batch_id, collector_id, held_units, release_at)
    values (b.id, b.collector_id, v_held, now() + interval '21 days');
  end if;
  update public.deposit_batches
     set status = 'approved', rate = v_rate, commission_units = v_comm, decided_at = now(), decided_by = p_admin_id
   where id = b.id;
  insert into public.agent_audit (batch_id, admin_id, action, note)
  values (b.id, p_admin_id, 'batch_approved', v_ok_n || ' credited, ' || v_skip_n || ' skipped, commission ' || v_comm);
  return jsonb_build_object('credited', v_ok_n, 'skipped', v_skip_n, 'credited_units', v_ok, 'commission_units', v_comm,
                            'commission_paid_units', v_comm - v_held, 'commission_held_units', v_held);
end $$;
revoke execute on function public.admin_approve_batch(bigint, numeric, uuid, bigint[]) from public, anon, authenticated;
grant  execute on function public.admin_approve_batch(bigint, numeric, uuid, bigint[]) to service_role;

create or replace function public.admin_reject_batch(p_batch_id bigint, p_note text, p_admin_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.deposit_batches
     set status = 'rejected', admin_note = left(nullif(trim(coalesce(p_note, '')), ''), 300), decided_at = now(), decided_by = p_admin_id
   where id = p_batch_id and status = 'submitted';
  if not found then raise exception 'batch is not waiting for approval'; end if;
  insert into public.agent_audit (batch_id, admin_id, action, note) values (p_batch_id, p_admin_id, 'batch_rejected', left(p_note, 300));
end $$;
revoke execute on function public.admin_reject_batch(bigint, text, uuid) from public, anon, authenticated;
grant  execute on function public.admin_reject_batch(bigint, text, uuid) to service_role;

-- ---------------------------------------------------------------- daily job: release or cancel held commission
-- Run once a day by the app. A batch where more than 40% of the credited Units left early (6% exit)
-- loses its held commission; otherwise it is paid to the collector.
create or replace function public.release_collector_commissions() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c        record;
  v_total  numeric;
  v_early  numeric;
  v_paid   int := 0;
  v_cancel int := 0;
begin
  for c in select * from public.collector_commission_holds where status = 'held' and release_at <= now() order by id for update skip locked loop
    select coalesce(sum(units), 0), coalesce(sum(early_withdrawn_units), 0) into v_total, v_early
      from public.agent_deposit_holds where batch_id = c.batch_id;
    if v_total > 0 and v_early / v_total > 0.40 then
      update public.collector_commission_holds set status = 'cancelled', decided_at = now(),
             note = 'More than 40% of the batch left early (' || round(v_early / v_total * 100) || '%)' where id = c.id;
      v_cancel := v_cancel + 1;
    else
      insert into public.wallet_ledger (user_id, amount_units, kind, reference)
      values (c.collector_id, c.held_units, 'commission', 'Collector commission released · batch #' || c.batch_id);
      update public.collector_commission_holds set status = 'released', decided_at = now() where id = c.id;
      v_paid := v_paid + 1;
    end if;
  end loop;
  return jsonb_build_object('released', v_paid, 'cancelled', v_cancel);
end $$;
revoke execute on function public.release_collector_commissions() from public, anon, authenticated;
grant  execute on function public.release_collector_commissions() to service_role;

notify pgrst, 'reload schema';
