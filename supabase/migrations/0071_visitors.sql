-- 0071: count who reaches GebetaSoccer — website, Telegram Mini App and bot.
--
-- One row per person per day per place. "visitor" is a random code kept in the
-- browser, or a one-way hash of the Telegram chat: no phone number, name or IP
-- address is stored. Only the server writes and reads this.
-- Run once in Supabase → SQL Editor. Safe to re-run.

create table if not exists public.visits (
  day       date not null,
  source    text not null check (source in ('web', 'miniapp', 'bot')),
  visitor   text not null check (char_length(visitor) between 16 and 64),
  user_id   uuid references public.profiles (id) on delete set null,
  first_at  timestamptz not null default now(),
  primary key (day, source, visitor)
);
alter table public.visits enable row level security;
revoke all on public.visits from anon, authenticated;

create or replace function public.record_visit(p_source text, p_visitor text, p_user_id uuid)
returns void
language sql volatile security definer set search_path = public as $$
  insert into public.visits (day, source, visitor, user_id)
  values ((now() at time zone 'Africa/Addis_Ababa')::date, p_source, p_visitor, p_user_id)
  on conflict (day, source, visitor) do update set user_id = coalesce(excluded.user_id, public.visits.user_id);
$$;
revoke execute on function public.record_visit(text, text, uuid) from public, anon, authenticated;
grant  execute on function public.record_visit(text, text, uuid) to service_role;

-- Everything the admin "Visitors" page shows. Admins' own visits and accounts are left out.
create or replace function public.admin_visitor_report()
returns jsonb
language sql stable security definer set search_path = public as $$
  with today as (select (now() at time zone 'Africa/Addis_Ababa')::date d),
  v as (
    select v.* from public.visits v
     where not exists (select 1 from public.profiles p where p.id = v.user_id and p.is_admin)
  ),
  periods(period, days) as (values ('today', 0), ('week', 6), ('month', 29), ('all', 100000)),
  sources(source) as (values ('web'), ('miniapp'), ('bot')),
  counts as (
    select s.source, p.period, count(distinct v.visitor) n
      from sources s cross join periods p cross join today t
      left join v on v.source = s.source and v.day >= t.d - p.days
     group by s.source, p.period
  ),
  players as (select * from public.profiles where not is_admin)
  select jsonb_build_object(
    'since', (select min(day) from v),
    'visitors', (select jsonb_object_agg(source, by_period) from (
                   select source, jsonb_object_agg(period, n) by_period from counts group by source) x),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', d, 'web', web, 'miniapp', miniapp, 'bot', bot) order by d desc), '[]')
               from (select day d,
                            count(*) filter (where source = 'web') web,
                            count(*) filter (where source = 'miniapp') miniapp,
                            count(*) filter (where source = 'bot') bot
                       from v, today t where day >= t.d - 13 group by day) y),
    'joined', jsonb_build_object(
      'registered', (select count(*) from players),
      'today', (select count(*) from players, today t where (created_at at time zone 'Africa/Addis_Ababa')::date = t.d),
      'week', (select count(*) from players, today t where (created_at at time zone 'Africa/Addis_Ababa')::date >= t.d - 6),
      'confirmed', (select count(*) from players where phone_verified_at is not null),
      'telegram', (select count(*) from players where telegram_user_id is not null),
      'played', (select count(distinct l.user_id) from public.wallet_ledger l join players p on p.id = l.user_id where l.kind = 'entry_fee'),
      'unfinished_bot_signups', (select count(*) from public.telegram_onboarding)
    ));
$$;
revoke execute on function public.admin_visitor_report() from public, anon, authenticated;
grant  execute on function public.admin_visitor_report() to service_role;
