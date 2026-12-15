-- 0095: Anyone can apply to become a sales person (collector); the admin approves. Approved
-- collectors can add players and send batches from the Telegram bot, not only on the website.
--   * collector_applications: one waiting application per player. Approving makes the player a
--     collector at the rate the admin chooses (profiles.collector_rate). Refusing only closes it.
--   * telegram_collect_state: the step a collector is in while typing in the bot (who, amount, reference).
--   * the *_for functions are the same checks as collector_add_line / collector_submit_batch (0078/0081)
--     but take the collector id, because the bot runs as the server, not as the player. Server only.
-- Money never moves here: a batch still credits nobody until the admin approves it (0094).
-- Needs 0078, 0081, 0094. Safe to re-run.

create table if not exists public.collector_applications (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  note       text check (note is null or char_length(note) <= 300),
  status     text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users (id)
);
create unique index if not exists collector_applications_one_pending on public.collector_applications (user_id) where status = 'pending';
create index if not exists collector_applications_status_idx on public.collector_applications (status, created_at desc);
alter table public.collector_applications enable row level security;
revoke all on public.collector_applications from public, anon, authenticated;

create table if not exists public.telegram_collect_state (
  chat_id     bigint primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  step        text not null check (step in ('who', 'amount', 'confirm', 'reference')),
  who_user_id uuid references public.profiles (id) on delete cascade,
  etb         numeric,
  updated_at  timestamptz not null default now()
);
alter table public.telegram_collect_state enable row level security;
revoke all on public.telegram_collect_state from public, anon, authenticated;

-- ------------------------------------------------------------ apply
create or replace function public.apply_collector(p_user uuid, p_note text default null) returns text
language plpgsql security definer set search_path = public as $$
declare
  p public.profiles;
begin
  select * into p from public.profiles where id = p_user;
  if p.id is null then raise exception 'Account not found.'; end if;
  if p.collector_rate is not null then return 'already'; end if;
  if p.phone_verified_at is null then raise exception 'Confirm your phone number first.'; end if;
  if p.date_of_birth is null or p.date_of_birth > (current_date - interval '18 years') then raise exception 'You must be 18 or older.'; end if;
  if exists (select 1 from public.collector_applications where user_id = p_user and status = 'pending') then return 'pending'; end if;
  insert into public.collector_applications (user_id, note) values (p_user, left(nullif(trim(coalesce(p_note, '')), ''), 300));
  return 'applied';
end $$;
revoke execute on function public.apply_collector(uuid, text) from public, anon, authenticated;
grant  execute on function public.apply_collector(uuid, text) to service_role;

-- ------------------------------------------------------------ admin decides
create or replace function public.admin_decide_collector_application(p_id bigint, p_approve boolean, p_rate numeric, p_admin_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  a public.collector_applications;
begin
  select * into a from public.collector_applications where id = p_id and status = 'pending' for update;
  if a.id is null then raise exception 'Application not found or already decided.'; end if;
  if p_approve then
    if p_rate is null or p_rate < 0 or p_rate > 0.2 then raise exception 'Commission must be between 0 and 20 percent.'; end if;
    update public.profiles set collector_rate = p_rate where id = a.user_id;
  end if;
  update public.collector_applications
     set status = case when p_approve then 'approved' else 'rejected' end, decided_at = now(), decided_by = p_admin_id
   where id = a.id;
  return a.user_id;
end $$;
revoke execute on function public.admin_decide_collector_application(bigint, boolean, numeric, uuid) from public, anon, authenticated;
grant  execute on function public.admin_decide_collector_application(bigint, boolean, numeric, uuid) to service_role;

-- ------------------------------------------------------------ bot: find the player (same checks as collector_add_line)
create or replace function public.collector_lookup_for(p_collector uuid, p_who text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_who    text := trim(coalesce(p_who, ''));
  v_digits text := regexp_replace(v_who, '\D', '', 'g');
  v_user   public.profiles;
begin
  if (select collector_rate from public.profiles where id = p_collector) is null then raise exception 'You are not a sales person.'; end if;
  if v_digits <> '' and v_digits = regexp_replace(v_who, '[\s+\-]', '', 'g') and length(v_digits) >= 9 then
    select * into v_user from public.profiles where right(regexp_replace(coalesce(phone_number, ''), '\D', '', 'g'), 9) = right(v_digits, 9) limit 1;
  else
    select * into v_user from public.profiles where lower(username) = lower(v_who) limit 1;
  end if;
  if v_user.id is null then raise exception 'No player found for that phone number or username.'; end if;
  if v_user.id = p_collector then raise exception 'You cannot deposit to your own account this way.'; end if;
  if v_user.phone_verified_at is null then raise exception 'This player has not confirmed their phone number yet.'; end if;
  if v_user.date_of_birth is null or v_user.date_of_birth > (current_date - interval '18 years') then raise exception 'This player is not confirmed as 18 or older.'; end if;
  if v_user.excluded_until is not null and v_user.excluded_until > now() then raise exception 'This player is on a break.'; end if;
  return jsonb_build_object('id', v_user.id, 'username', v_user.username, 'phone', v_user.phone_number,
    'has_deposited', exists (select 1 from public.wallet_ledger w where w.user_id = v_user.id and w.kind = 'deposit' and w.amount_units > 0));
end $$;
revoke execute on function public.collector_lookup_for(uuid, text) from public, anon, authenticated;
grant  execute on function public.collector_lookup_for(uuid, text) to service_role;

-- ------------------------------------------------------------ bot: add a line to the collector's open batch
create or replace function public.collector_add_line_for(p_collector uuid, p_user uuid, p_etb numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_batch bigint;
  v_units numeric;
  v_name  text;
  v_total numeric;
  v_count int;
begin
  if (select collector_rate from public.profiles where id = p_collector) is null then raise exception 'You are not a sales person.'; end if;
  if p_etb is null or p_etb < 1000 or p_etb > 10000000 or mod(p_etb, 50) <> 0 then
    raise exception 'Amount must be at least 1,000 ETB, in steps of 50.';
  end if;
  v_units := round(p_etb / 200, 2);
  select username into v_name from public.profiles where id = p_user;
  if v_name is null or p_user = p_collector then raise exception 'Player not found.'; end if;
  select id into v_batch from public.deposit_batches where collector_id = p_collector and status = 'draft';
  if v_batch is null then
    insert into public.deposit_batches (collector_id) values (p_collector) returning id into v_batch;
  end if;
  if (select count(*) from public.deposit_batch_lines where batch_id = v_batch) >= 200 then
    raise exception 'A batch holds at most 200 players. Send this one first.';
  end if;
  begin
    insert into public.deposit_batch_lines (batch_id, user_id, units) values (v_batch, p_user, v_units);
  exception when unique_violation then
    raise exception 'This player is already in the batch.';
  end;
  select count(*), coalesce(sum(units), 0) into v_count, v_total from public.deposit_batch_lines where batch_id = v_batch;
  return jsonb_build_object('batch_id', v_batch, 'username', v_name, 'players', v_count, 'total_units', v_total);
end $$;
revoke execute on function public.collector_add_line_for(uuid, uuid, numeric) from public, anon, authenticated;
grant  execute on function public.collector_add_line_for(uuid, uuid, numeric) to service_role;

-- ------------------------------------------------------------ bot: send the batch to the admin
create or replace function public.collector_submit_batch_for(p_collector uuid, p_reference text) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_batch bigint;
  v_ref   text := trim(coalesce(p_reference, ''));
begin
  if (select collector_rate from public.profiles where id = p_collector) is null then raise exception 'You are not a sales person.'; end if;
  if char_length(v_ref) < 3 then raise exception 'Write the Telebirr/CBE transaction number or a short note, so the admin can match your payment.'; end if;
  select id into v_batch from public.deposit_batches where collector_id = p_collector and status = 'draft' for update;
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
revoke execute on function public.collector_submit_batch_for(uuid, text) from public, anon, authenticated;
grant  execute on function public.collector_submit_batch_for(uuid, text) to service_role;

notify pgrst, 'reload schema';
