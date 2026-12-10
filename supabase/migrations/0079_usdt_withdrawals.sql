-- 0079: USDT withdrawals for abroad ("USD" market) players.
--
-- Same flow as a Telebirr withdrawal: the Units leave the player's balance at once
-- (one 'withdrawal' row in wallet_ledger), the admin sends the USDT by hand and then
-- marks the request paid with the blockchain transaction id (txid), or rejects it and
-- the Units come back. Only abroad players can use it; birr players keep Telebirr.
--   * networks: TRC20 (USDT on TRON, address starts with T) and TON (starts with EQ or UQ)
--   * minimum 3 Units (about USD 5); 1 Unit always stays in the account, as for birr
--   * usd_amount is worked out by the server from the Admin > Site price per Unit
-- Needs 0006 and 0077. Safe to re-run.

alter table public.withdrawal_requests add column if not exists method text not null default 'telebirr' check (method in ('telebirr', 'usdt'));
alter table public.withdrawal_requests add column if not exists payout_address text check (payout_address is null or char_length(payout_address) <= 100);
alter table public.withdrawal_requests add column if not exists payout_network text check (payout_network is null or payout_network in ('TRC20', 'TON'));
alter table public.withdrawal_requests add column if not exists usd_amount numeric(12,2);
alter table public.withdrawal_requests add column if not exists txid text check (txid is null or char_length(txid) <= 200);
alter table public.withdrawal_requests alter column payout_phone drop not null;
alter table public.withdrawal_requests drop constraint if exists withdrawal_requests_method_fields;
alter table public.withdrawal_requests add constraint withdrawal_requests_method_fields check (
  (method = 'telebirr' and payout_phone is not null)
  or (method = 'usdt' and payout_address is not null and payout_network is not null and usd_amount is not null)
);

-- ------------------------------------------------------------ player: ask for USDT
create or replace function public.request_usdt_withdrawal(p_units numeric, p_address text, p_network text)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_bal   numeric;
  v_mkt   text;
  v_id    bigint;
  v_addr  text := trim(coalesce(p_address, ''));
  v_rate  numeric;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  select balance_units, market into v_bal, v_mkt from public.profiles
   where id = v_uid and phone_verified_at is not null for update;
  if v_bal is null then raise exception 'phone not verified'; end if;
  if v_mkt <> 'USD' then raise exception 'USDT withdrawals are for players outside Ethiopia'; end if;
  if p_units is null or p_units < 3 then raise exception 'minimum USDT withdrawal is 3 units'; end if;
  if v_bal - p_units < 1 then raise exception 'must keep 1 unit in the account'; end if;
  if v_bal - p_units < (select h.locked from public.wallet_holds(v_uid) h) then
    raise exception 'received units must be played first';
  end if;
  if p_network = 'TRC20' then
    if v_addr !~ '^T[1-9A-HJ-NP-Za-km-z]{33}$' then raise exception 'invalid TRC20 address'; end if;
  elsif p_network = 'TON' then
    if v_addr !~ '^(EQ|UQ)[A-Za-z0-9_-]{46}$' then raise exception 'invalid TON address'; end if;
  else
    raise exception 'unknown network';
  end if;
  if (select count(*) from public.withdrawal_requests where user_id = v_uid and status = 'pending') >= 3 then
    raise exception 'too many pending withdrawals';
  end if;

  select case when jsonb_typeof(value) = 'number' then (value #>> '{}')::numeric end into v_rate
    from public.site_settings where key = 'crypto_usd_per_unit';
  v_rate := coalesce(v_rate, 1.5);

  insert into public.withdrawal_requests (user_id, units, method, payout_address, payout_network, usd_amount)
  values (v_uid, p_units, 'usdt', v_addr, p_network, floor(p_units * v_rate * 100) / 100) returning id into v_id;

  insert into public.wallet_ledger (user_id, amount_units, kind, reference, created_by)
  values (v_uid, -p_units, 'withdrawal', 'Withdrawal request #' || v_id, v_uid);
  return v_id;
exception
  when check_violation then raise exception 'insufficient balance';
end $$;
revoke execute on function public.request_usdt_withdrawal(numeric, text, text) from public, anon;
grant  execute on function public.request_usdt_withdrawal(numeric, text, text) to authenticated;

-- ------------------------------------------------------------ admin: mark paid
-- A USDT request is closed only with the blockchain transaction id.
create or replace function public.admin_mark_usdt_paid(p_request_id bigint, p_txid text, p_admin_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if char_length(trim(coalesce(p_txid, ''))) < 6 then raise exception 'enter the transaction id of the USDT you sent'; end if;
  update public.withdrawal_requests
     set status = 'paid', txid = trim(p_txid), processed_at = now(), processed_by = p_admin_id
   where id = p_request_id and status = 'pending' and method = 'usdt';
  if not found then raise exception 'request not found, not pending, or not a USDT request'; end if;
end $$;
revoke execute on function public.admin_mark_usdt_paid(bigint, text, uuid) from public, anon, authenticated;
grant  execute on function public.admin_mark_usdt_paid(bigint, text, uuid) to service_role;

-- The Telebirr "mark paid" must not close a USDT request without a txid.
create or replace function public.admin_mark_withdrawal_paid(p_request_id bigint, p_note text, p_admin_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.withdrawal_requests
     set status = 'paid', admin_note = p_note, processed_at = now(), processed_by = p_admin_id
   where id = p_request_id and status = 'pending' and method = 'telebirr';
  if not found then raise exception 'request not found, not pending, or a USDT request (use the transaction id)'; end if;
end $$;
revoke execute on function public.admin_mark_withdrawal_paid(bigint, text, uuid) from public, anon, authenticated;
grant  execute on function public.admin_mark_withdrawal_paid(bigint, text, uuid) to service_role;

notify pgrst, 'reload schema';
