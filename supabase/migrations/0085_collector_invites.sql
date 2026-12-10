-- 0085: The admin can make a sales person (collector) by PHONE NUMBER, also for someone with no account yet.
--   * admin_invite_collector(phone, rate): if that phone already belongs to a confirmed account the rate
--     is set at once; otherwise the invite waits.
--   * when a person registers with an invited number and CONFIRMS the phone (Telegram), they become a
--     collector automatically. Confirmation is what proves the number is theirs, so nobody can claim
--     an invite by typing someone else's number.
-- Safe to re-run.

create table if not exists public.collector_invites (
  id          bigint generated always as identity primary key,
  phone       text not null unique check (phone ~ '^\+251[79][0-9]{8}$'),
  rate        numeric(4,3) not null check (rate >= 0 and rate <= 0.200),
  created_by  uuid,
  created_at  timestamptz not null default now(),
  used_at     timestamptz,
  used_by     uuid references public.profiles (id) on delete set null
);
alter table public.collector_invites enable row level security;
revoke all on public.collector_invites from anon, authenticated;

create or replace function public.admin_invite_collector(p_phone text, p_rate numeric, p_admin_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if p_phone is null or p_phone !~ '^\+251[79][0-9]{8}$' then raise exception 'enter a valid Ethiopian phone number'; end if;
  if p_rate is null or p_rate < 0 or p_rate > 0.2 then raise exception 'commission must be between 0 and 20 percent'; end if;
  select id into v_id from public.profiles where phone_number = p_phone and phone_verified_at is not null;
  if v_id is not null then
    update public.profiles set collector_rate = p_rate where id = v_id;
    delete from public.collector_invites where phone = p_phone;
    return 'now';
  end if;
  insert into public.collector_invites (phone, rate, created_by) values (p_phone, p_rate, p_admin_id)
  on conflict (phone) do update set rate = excluded.rate, created_by = excluded.created_by, created_at = now(), used_at = null, used_by = null;
  return 'invited';
end $$;
revoke execute on function public.admin_invite_collector(text, numeric, uuid) from public, anon, authenticated;
grant  execute on function public.admin_invite_collector(text, numeric, uuid) to service_role;

-- Runs when an account's phone becomes confirmed (or is created already confirmed).
create or replace function public.apply_collector_invite() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_rate numeric;
begin
  if new.phone_verified_at is null or new.phone_number is null then return new; end if;
  select rate into v_rate from public.collector_invites where phone = new.phone_number and used_at is null;
  if v_rate is null then return new; end if;
  update public.profiles set collector_rate = v_rate where id = new.id and collector_rate is null;
  update public.collector_invites set used_at = now(), used_by = new.id where phone = new.phone_number;
  return new;
end $$;
revoke execute on function public.apply_collector_invite() from public, anon, authenticated;

drop trigger if exists profiles_collector_invite on public.profiles;
create trigger profiles_collector_invite
  after insert or update of phone_verified_at on public.profiles
  for each row when (new.phone_verified_at is not null)
  execute function public.apply_collector_invite();

notify pgrst, 'reload schema';
