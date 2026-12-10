-- 0078: Collectors - agents who gather cash from small groups and deposit it in bulk.
--
-- A collector is a player the admin marks with a commission rate (profiles.collector_rate,
-- for example 0.05 = 5%). The collector lists their players and amounts in a batch,
-- sends the admin the total by Telebirr/CBE, and the admin approves the whole batch
-- once the money has arrived. Until then NOTHING is credited.
--   * the admin types the amount received; it must equal the batch total (the one number to check);
--   * every player is credited through admin_add_units (same limits as any deposit);
--   * the collector's commission is paid from the house, as one 'commission' row in
--     wallet_ledger when the batch is approved. Never from a winner's prize.
-- Safe to re-run.

alter table public.profiles add column if not exists collector_rate numeric(4,3)
  check (collector_rate is null or (collector_rate >= 0 and collector_rate <= 0.200));

create table if not exists public.deposit_batches (
  id              bigint generated always as identity primary key,
  collector_id    uuid not null references public.profiles (id) on delete restrict,
  status          text not null default 'draft' check (status in ('draft', 'submitted', 'approved', 'rejected')),
  reference       text check (reference is null or char_length(reference) <= 120),
  admin_note      text check (admin_note is null or char_length(admin_note) <= 300),
  rate            numeric(4,3),
  commission_units numeric(12,2),
  created_at      timestamptz not null default now(),
  submitted_at    timestamptz,
  decided_at      timestamptz,
  decided_by      uuid references auth.users (id)
);
create unique index if not exists deposit_batches_one_draft on public.deposit_batches (collector_id) where status = 'draft';
create index if not exists deposit_batches_status_idx on public.deposit_batches (status, created_at desc);

create table if not exists public.deposit_batch_lines (
  id          bigint generated always as identity primary key,
  batch_id    bigint not null references public.deposit_batches (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete restrict,
  units       numeric(12,2) not null check (units >= 5 and units <= 50000),
  status      text not null default 'pending' check (status in ('pending', 'credited', 'skipped')),
  skip_reason text,
  created_at  timestamptz not null default now(),
  unique (batch_id, user_id)
);

alter table public.deposit_batches enable row level security;
alter table public.deposit_batch_lines enable row level security;
revoke all on public.deposit_batches, public.deposit_batch_lines from anon, authenticated;

-- ------------------------------------------------------------ collector: add a line
create or replace function public.collector_add_line(p_who text, p_etb numeric) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_batch bigint;
  v_who   text := trim(coalesce(p_who, ''));
  v_digits text := regexp_replace(v_who, '\D', '', 'g');
  v_user  public.profiles;
  v_units numeric;
begin
  if v_uid is null then raise exception 'Please log in first.'; end if;
  if (select collector_rate from public.profiles where id = v_uid) is null then raise exception 'You are not a collector.'; end if;
  if p_etb is null or p_etb < 1000 or p_etb > 10000000 or mod(p_etb, 50) <> 0 then
    raise exception 'Amount must be at least 1,000 ETB, in steps of 50.';
  end if;
  v_units := round(p_etb / 200, 2);

  if v_digits <> '' and v_digits = regexp_replace(v_who, '[\s+\-]', '', 'g') and length(v_digits) >= 9 then
    select * into v_user from public.profiles where right(regexp_replace(coalesce(phone_number, ''), '\D', '', 'g'), 9) = right(v_digits, 9) limit 1;
  else
    select * into v_user from public.profiles where lower(username) = lower(v_who) limit 1;
  end if;
  if v_user.id is null then raise exception 'No player found for that phone number or username.'; end if;
  if v_user.id = v_uid then raise exception 'You cannot deposit to your own account this way.'; end if;
  if v_user.phone_verified_at is null then raise exception 'This player has not confirmed their phone number yet.'; end if;
  if v_user.date_of_birth is null or v_user.date_of_birth > (current_date - interval '18 years') then
    raise exception 'This player is not confirmed as 18 or older.';
  end if;
  if v_user.excluded_until is not null and v_user.excluded_until > now() then
    raise exception 'This player is on a break.';
  end if;

  select id into v_batch from public.deposit_batches where collector_id = v_uid and status = 'draft';
  if v_batch is null then
    insert into public.deposit_batches (collector_id) values (v_uid) returning id into v_batch;
  end if;
  if (select count(*) from public.deposit_batch_lines where batch_id = v_batch) >= 200 then
    raise exception 'A batch holds at most 200 players. Submit this one first.';
  end if;
  begin
    insert into public.deposit_batch_lines (batch_id, user_id, units) values (v_batch, v_user.id, v_units);
  exception when unique_violation then
    raise exception 'This player is already in the batch. Remove the line first to change the amount.';
  end;
  return v_user.username;
end $$;
revoke execute on function public.collector_add_line(text, numeric) from public, anon;
grant  execute on function public.collector_add_line(text, numeric) to authenticated;

-- ------------------------------------------------------------ collector: remove a line
create or replace function public.collector_remove_line(p_line_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.deposit_batch_lines l using public.deposit_batches b
   where l.id = p_line_id and l.batch_id = b.id and b.collector_id = auth.uid() and b.status = 'draft';
end $$;
revoke execute on function public.collector_remove_line(bigint) from public, anon;
grant  execute on function public.collector_remove_line(bigint) to authenticated;

-- ------------------------------------------------------------ collector: send the batch to the admin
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
  update public.deposit_batches set status = 'submitted', reference = left(v_ref, 120), submitted_at = now() where id = v_batch;
  return v_batch;
end $$;
revoke execute on function public.collector_submit_batch(text) from public, anon;
grant  execute on function public.collector_submit_batch(text) to authenticated;

-- ------------------------------------------------------------ collector: my window
create or replace function public.collector_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid  uuid := auth.uid();
  v_rate numeric;
begin
  select collector_rate into v_rate from public.profiles where id = v_uid;
  if v_rate is null then return jsonb_build_object('collector', false); end if;
  return jsonb_build_object(
    'collector', true,
    'rate', v_rate,
    'batches', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id, 'status', b.status, 'reference', b.reference, 'created_at', b.created_at,
        'commission_units', b.commission_units, 'admin_note', b.admin_note,
        'total_units', (select coalesce(sum(units), 0) from public.deposit_batch_lines where batch_id = b.id),
        'lines', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'id', l.id, 'username', p.username,
            'phone', '+251' || repeat('•', 4) || right(regexp_replace(coalesce(p.phone_number, ''), '\D', '', 'g'), 3),
            'units', l.units, 'status', l.status, 'skip_reason', l.skip_reason) order by l.id), '[]'::jsonb)
          from public.deposit_batch_lines l join public.profiles p on p.id = l.user_id where l.batch_id = b.id)
      ) order by b.id desc)
      from (select * from public.deposit_batches where collector_id = v_uid order by id desc limit 20) b
    ), '[]'::jsonb)
  );
end $$;
revoke execute on function public.collector_overview() from public, anon;
grant  execute on function public.collector_overview() to authenticated;

-- ------------------------------------------------------------ admin: approve a batch
-- p_received_units is what the admin actually received (in Units). It must equal the batch total.
create or replace function public.admin_approve_batch(p_batch_id bigint, p_received_units numeric, p_admin_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b        public.deposit_batches;
  l        record;
  v_total  numeric;
  v_ok     numeric := 0;
  v_ok_n   int := 0;
  v_skip_n int := 0;
  v_rate   numeric;
  v_comm   numeric;
  v_name   text;
begin
  select * into b from public.deposit_batches where id = p_batch_id for update;
  if b.id is null then raise exception 'batch not found'; end if;
  if b.status <> 'submitted' then raise exception 'batch is %, not waiting for approval', b.status; end if;
  select coalesce(sum(units), 0) into v_total from public.deposit_batch_lines where batch_id = b.id;
  if p_received_units is null or round(p_received_units, 2) <> round(v_total, 2) then
    raise exception 'the amount you received (% Units) does not match the batch total (% Units)', p_received_units, v_total;
  end if;
  select username, collector_rate into v_name, v_rate from public.profiles where id = b.collector_id;

  for l in select * from public.deposit_batch_lines where batch_id = b.id and status = 'pending' order by id loop
    begin
      perform public.admin_add_units(l.user_id, l.units, 'Collector deposit · ' || coalesce(v_name, 'collector') || ' · batch #' || b.id, p_admin_id);
      update public.deposit_batch_lines set status = 'credited' where id = l.id;
      v_ok := v_ok + l.units; v_ok_n := v_ok_n + 1;
    exception when others then
      update public.deposit_batch_lines set status = 'skipped', skip_reason = left(sqlerrm, 200) where id = l.id;
      v_skip_n := v_skip_n + 1;
    end;
  end loop;

  -- The collector's share comes from the house, on the money that was really credited.
  v_comm := floor(v_ok * coalesce(v_rate, 0) * 100) / 100;
  if v_comm > 0 then
    insert into public.wallet_ledger (user_id, amount_units, kind, reference, created_by)
    values (b.collector_id, v_comm, 'commission', 'Collector commission · batch #' || b.id, p_admin_id);
  end if;
  update public.deposit_batches
     set status = 'approved', rate = v_rate, commission_units = v_comm, decided_at = now(), decided_by = p_admin_id
   where id = b.id;
  return jsonb_build_object('credited', v_ok_n, 'skipped', v_skip_n, 'credited_units', v_ok, 'commission_units', v_comm);
end $$;
revoke execute on function public.admin_approve_batch(bigint, numeric, uuid) from public, anon, authenticated;
grant  execute on function public.admin_approve_batch(bigint, numeric, uuid) to service_role;

-- ------------------------------------------------------------ admin: reject a batch
create or replace function public.admin_reject_batch(p_batch_id bigint, p_note text, p_admin_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.deposit_batches
     set status = 'rejected', admin_note = left(nullif(trim(coalesce(p_note, '')), ''), 300), decided_at = now(), decided_by = p_admin_id
   where id = p_batch_id and status = 'submitted';
  if not found then raise exception 'batch is not waiting for approval'; end if;
end $$;
revoke execute on function public.admin_reject_batch(bigint, text, uuid) from public, anon, authenticated;
grant  execute on function public.admin_reject_batch(bigint, text, uuid) to service_role;

notify pgrst, 'reload schema';
