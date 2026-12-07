-- 0070: Send Units to a friend.
--
-- A player sends Units to another player by phone number (the friend pays them
-- cash in person; the app only moves the Units). Rules:
--   * both players need a confirmed phone number and must be 18+;
--   * neither may be on a break, and the friend's weekly deposit limit counts it;
--   * at least 1 Unit (200 ETB), at most 25 Units (5,000 ETB) sent per 24 hours;
--   * a transfer is final;
--   * received Units must be played before they can be withdrawn or sent on;
--   * bonus and referral Units cannot be sent.
-- The money is two rows in wallet_ledger (kind 'transfer'), like everything else.
-- Run once in Supabase → SQL Editor. Safe to re-run.

-- ---------------------------------------------------------------- tables
alter table public.wallet_ledger drop constraint if exists wallet_ledger_kind_check;
alter table public.wallet_ledger add constraint wallet_ledger_kind_check
  check (kind in ('deposit', 'withdrawal', 'entry_fee', 'payout', 'refund', 'adjustment', 'subscription', 'commission', 'transfer'));

create table if not exists public.transfers (
  id          bigint generated always as identity primary key,
  from_user   uuid not null references public.profiles (id) on delete restrict,
  to_user     uuid not null references public.profiles (id) on delete restrict,
  units       numeric(12,2) not null check (units > 0),
  created_at  timestamptz not null default now(),
  check (from_user <> to_user)
);
create index if not exists transfers_from_idx on public.transfers (from_user, created_at desc);
create index if not exists transfers_created_idx on public.transfers (created_at desc);
alter table public.transfers enable row level security;
revoke all on public.transfers from anon, authenticated;

-- Which numbers a player looked up (stops using this to find names by phone).
create table if not exists public.transfer_lookups (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  phone       text not null,
  created_at  timestamptz not null default now()
);
create index if not exists transfer_lookups_user_idx on public.transfer_lookups (user_id, created_at desc);
alter table public.transfer_lookups enable row level security;
revoke all on public.transfer_lookups from anon, authenticated;

-- ------------------------------------------- received Units count as money in
create or replace function public.deposits_last_7_days(p_user_id uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount_units), 0) from public.wallet_ledger
   where user_id = p_user_id and amount_units > 0 and kind in ('deposit', 'transfer')
     and created_at > now() - interval '7 days';
$$;
revoke execute on function public.deposits_last_7_days(uuid) from public, anon, authenticated;

-- ------------------------------------------------ what is still held back
-- Reads the player's ledger in order and works out how much of the balance is
--   locked: received from a friend and not played yet
--   bonus:  referral commission and bonuses (can be withdrawn, not sent)
-- A stake uses locked Units first, then bonus. If that stake is refunded
-- (cancelled game, draw ...), the same Units are held back again.
create or replace function public.wallet_holds(p_user_id uuid, out locked numeric, out bonus numeric)
language plpgsql stable security definer set search_path = public as $$
declare
  l       public.wallet_ledger;
  v_bal   numeric := 0;
  v_used  jsonb := '{}';   -- per game / withdrawal: {"l": locked used, "b": bonus used}
  v_key   text;
  v_l     numeric;
  v_b     numeric;
  v_rest  numeric;
begin
  locked := 0;
  bonus := 0;
  -- nothing was ever received or given: nothing to hold back
  if not exists (select 1 from public.wallet_ledger w where w.user_id = p_user_id
                   and w.amount_units > 0 and w.kind in ('transfer', 'commission', 'adjustment')) then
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
end $$;
revoke execute on function public.wallet_holds(uuid) from public, anon, authenticated;

-- What the signed-in player can withdraw and send right now (1 Unit always stays).
create or replace function public.get_my_wallet_limits()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid  uuid := auth.uid();
  v_bal  numeric;
  v_lock numeric;
  v_bon  numeric;
  v_sent numeric;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select balance_units into v_bal from public.profiles where id = v_uid;
  select h.locked, h.bonus into v_lock, v_bon from public.wallet_holds(v_uid) h;
  select coalesce(sum(units), 0) into v_sent from public.transfers
   where from_user = v_uid and created_at > now() - interval '24 hours';
  return jsonb_build_object(
    'locked', v_lock,
    'withdrawable', greatest(0, v_bal - greatest(v_lock, 1)),
    'sendable', greatest(0, least(25 - v_sent, v_bal - greatest(v_lock + v_bon, 1))),
    'left_today', greatest(0, 25 - v_sent));
end $$;
revoke execute on function public.get_my_wallet_limits() from public, anon;
grant  execute on function public.get_my_wallet_limits() to authenticated;

-- -------------------------------------------------- 1) who is this number?
-- Returns {status: ok | self | none | too_many, username}. It does not raise for
-- these, so the look-up is always counted (10 different numbers a day).
create or replace function public.find_transfer_friend(p_phone text)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid  uuid := auth.uid();
  me     public.profiles;
  v_name text;
  v_to   uuid;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select * into me from public.profiles where id = v_uid for update;
  if me.phone_verified_at is null then raise exception 'phone not verified'; end if;
  if me.date_of_birth is null or not public.is_adult(me.date_of_birth) then raise exception 'adults only'; end if;
  if me.excluded_until is not null and me.excluded_until > now() then raise exception 'on a break'; end if;
  if p_phone is null or p_phone !~ '^\+251[79][0-9]{8}$' then raise exception 'invalid phone'; end if;
  if p_phone = me.phone_number then return jsonb_build_object('status', 'self'); end if;

  if (select count(distinct phone) from public.transfer_lookups
       where user_id = v_uid and created_at > now() - interval '24 hours' and phone <> p_phone) >= 10 then
    return jsonb_build_object('status', 'too_many');
  end if;
  insert into public.transfer_lookups (user_id, phone) values (v_uid, p_phone);

  select id, username into v_to, v_name from public.profiles
   where phone_number = p_phone and phone_verified_at is not null and id <> v_uid
   order by phone_verified_at desc limit 1;
  if v_to is null then return jsonb_build_object('status', 'none'); end if;
  return jsonb_build_object('status', 'ok', 'username', v_name);
end $$;
revoke execute on function public.find_transfer_friend(text) from public, anon;
grant  execute on function public.find_transfer_friend(text) to authenticated;

-- ------------------------------------------------------------- 2) send them
create or replace function public.send_units(p_phone text, p_units numeric)
returns bigint
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  v_to     uuid;
  me       public.profiles;
  friend   public.profiles;
  v_lock   numeric;
  v_bon    numeric;
  v_limit  numeric;
  v_id     bigint;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if p_units is null or p_units < 1 or p_units <> round(p_units, 2) then raise exception 'minimum transfer is 1 unit'; end if;
  -- only a number the player has just looked up (and seen the name of)
  if not exists (select 1 from public.transfer_lookups
                  where user_id = v_uid and phone = p_phone and created_at > now() - interval '24 hours') then
    raise exception 'check the name first';
  end if;
  select id into v_to from public.profiles
   where phone_number = p_phone and phone_verified_at is not null and id <> v_uid
   order by phone_verified_at desc limit 1;
  if v_to is null then raise exception 'friend not found'; end if;

  -- lock both wallets, always in the same order
  perform 1 from public.profiles where id in (v_uid, v_to) order by id for update;
  select * into me from public.profiles where id = v_uid;
  select * into friend from public.profiles where id = v_to;

  if me.phone_verified_at is null then raise exception 'phone not verified'; end if;
  if me.date_of_birth is null or not public.is_adult(me.date_of_birth) then raise exception 'adults only'; end if;
  if me.excluded_until is not null and me.excluded_until > now() then raise exception 'on a break'; end if;

  if (select coalesce(sum(units), 0) from public.transfers
       where from_user = v_uid and created_at > now() - interval '24 hours') + p_units > 25 then
    raise exception 'daily transfer limit';
  end if;
  if exists (select 1 from public.transfers where from_user = v_uid and to_user = v_to
              and units = p_units and created_at > now() - interval '30 seconds') then
    raise exception 'already sent';
  end if;
  if me.balance_units - p_units < 1 then raise exception 'must keep 1 unit in the account'; end if;
  select h.locked, h.bonus into v_lock, v_bon from public.wallet_holds(v_uid) h;
  if me.balance_units - p_units < v_lock + v_bon then raise exception 'those units cannot be sent'; end if;

  -- the friend's side: one general answer, so their break or limit stays private
  v_limit := public.effective_deposit_limit(v_to);
  if friend.date_of_birth is null or not public.is_adult(friend.date_of_birth)
     or (friend.excluded_until is not null and friend.excluded_until > now())
     or (v_limit is not null and public.deposits_last_7_days(v_to) + p_units > v_limit) then
    raise exception 'friend cannot receive';
  end if;

  insert into public.transfers (from_user, to_user, units) values (v_uid, v_to, p_units) returning id into v_id;
  insert into public.wallet_ledger (user_id, amount_units, kind, reference, created_by) values
    (v_uid, -p_units, 'transfer', 'Sent to ' || friend.username, v_uid),
    (v_to,   p_units, 'transfer', 'Received from ' || me.username, v_uid);

  insert into public.notifications (user_id, kind, title, body, link) values
    (v_to, 'transfer_in', '🎁 ' || me.username || ' sent you ' || public.fmt_etb(p_units) || ' ETB',
     'It is in your wallet now. Play with it first, then it can be withdrawn.', '/wallet'),
    (v_uid, 'transfer_out', '✅ You sent ' || public.fmt_etb(p_units) || ' ETB to ' || friend.username,
     'It left your wallet. A transfer cannot be undone.', '/wallet');
  return v_id;
end $$;
revoke execute on function public.send_units(text, numeric) from public, anon;
grant  execute on function public.send_units(text, numeric) to authenticated;

-- ------------------------- withdrawals: received Units must be played first
create or replace function public.request_withdrawal(p_units numeric, p_phone text)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_bal numeric;
  v_id  bigint;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select balance_units into v_bal from public.profiles
   where id = v_uid and phone_verified_at is not null for update;
  if v_bal is null then raise exception 'phone not verified'; end if;
  if p_units is null or p_units < 1 then raise exception 'minimum withdrawal is 1 unit'; end if;
  if v_bal - p_units < 1 then raise exception 'must keep 1 unit in the account'; end if;
  if v_bal - p_units < (select h.locked from public.wallet_holds(v_uid) h) then
    raise exception 'received units must be played first';
  end if;
  if p_phone is null or p_phone !~ '^\+251[79][0-9]{8}$' then raise exception 'invalid phone'; end if;
  if (select count(*) from public.withdrawal_requests where user_id = v_uid and status = 'pending') >= 3 then
    raise exception 'too many pending withdrawals';
  end if;

  insert into public.withdrawal_requests (user_id, units, payout_phone)
  values (v_uid, p_units, p_phone) returning id into v_id;

  insert into public.wallet_ledger (user_id, amount_units, kind, reference, created_by)
  values (v_uid, -p_units, 'withdrawal', 'Withdrawal request #' || v_id, v_uid);
  return v_id;
exception
  when check_violation then raise exception 'insufficient balance';
end $$;
revoke execute on function public.request_withdrawal(numeric, text) from public, anon;
grant  execute on function public.request_withdrawal(numeric, text) to authenticated;
