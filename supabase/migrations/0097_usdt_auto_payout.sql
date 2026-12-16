-- 0097: automatic USDT payouts through NOWPayments.
--
-- A USDT withdrawal inside the limits is sent without admin approval. The site claims
-- the request here first (so it can never be sent twice), then calls NOWPayments.
--   payout_state: null    = not automatic, the admin handles it as before
--                 sending = claimed, the call to NOWPayments is running
--                 sent    = accepted by NOWPayments, waiting for the blockchain
--                 review  = something went wrong: the admin checks NOWPayments first
-- Limits (site_settings, Admin -> Site): per withdrawal, per player in 24 hours, whole
-- site in 24 hours. Off until the admin switches it on.
-- Needs 0026 and 0079. Safe to re-run.

alter table public.withdrawal_requests add column if not exists payout_state text check (payout_state is null or payout_state in ('sending', 'sent', 'review'));
alter table public.withdrawal_requests add column if not exists payout_batch text;
alter table public.withdrawal_requests add column if not exists payout_note text;
alter table public.withdrawal_requests add column if not exists payout_claimed_at timestamptz;

create or replace function public.claim_usdt_payout(p_request_id bigint)
returns text language plpgsql security definer set search_path = public as $$
declare
  w          public.withdrawal_requests;
  v_on       boolean;
  v_each     numeric;
  v_user_day numeric;
  v_app_day  numeric;
  v_sum      numeric;
begin
  -- one claim at a time, so two requests cannot both fit under a daily limit
  perform pg_advisory_xact_lock(hashtext('usdt_auto_payout'));

  select coalesce((select value = 'true'::jsonb from public.site_settings where key = 'usdt_auto_enabled'), false) into v_on;
  if not v_on then return 'off'; end if;
  select coalesce((select (value #>> '{}')::numeric from public.site_settings where key = 'usdt_auto_max_each' and jsonb_typeof(value) = 'number'), 30) into v_each;
  select coalesce((select (value #>> '{}')::numeric from public.site_settings where key = 'usdt_auto_max_user_day' and jsonb_typeof(value) = 'number'), 80) into v_user_day;
  select coalesce((select (value #>> '{}')::numeric from public.site_settings where key = 'usdt_auto_max_app_day' and jsonb_typeof(value) = 'number'), 350) into v_app_day;

  select * into w from public.withdrawal_requests where id = p_request_id for update;
  if w.id is null or w.status <> 'pending' or w.method <> 'usdt' or w.payout_state is not null then return 'not open'; end if;
  if w.usd_amount > v_each then return 'over the limit for one withdrawal'; end if;

  select coalesce(sum(usd_amount), 0) into v_sum from public.withdrawal_requests
   where user_id = w.user_id and payout_claimed_at > now() - interval '24 hours' and status <> 'rejected';
  if v_sum + w.usd_amount > v_user_day then return 'over the player''s daily limit'; end if;

  select coalesce(sum(usd_amount), 0) into v_sum from public.withdrawal_requests
   where payout_claimed_at > now() - interval '24 hours' and status <> 'rejected';
  if v_sum + w.usd_amount > v_app_day then return 'over the site''s daily limit'; end if;

  update public.withdrawal_requests set payout_state = 'sending', payout_claimed_at = now() where id = w.id;
  return 'ok';
end $$;
revoke execute on function public.claim_usdt_payout(bigint) from public, anon, authenticated;
grant  execute on function public.claim_usdt_payout(bigint) to service_role;

-- Money that may already be on its way must not also be refunded.
create or replace function public.guard_payout_reject()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status = 'rejected' and old.payout_state in ('sending', 'sent') then
    raise exception 'this USDT is being sent automatically: it cannot be rejected';
  end if;
  return new;
end $$;
drop trigger if exists withdrawal_requests_guard_payout on public.withdrawal_requests;
create trigger withdrawal_requests_guard_payout
before update of status on public.withdrawal_requests
for each row execute function public.guard_payout_reject();

notify pgrst, 'reload schema';
