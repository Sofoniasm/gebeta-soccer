-- 0090: Visitors page: every city (not only the top 12) and which players came.
-- Nothing new is collected: it names the account already stored on a visit.
-- Needs 0072. Safe to re-run.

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
    -- where people came from and where they were, last 30 days
    'came_from', (select coalesce(jsonb_agg(jsonb_build_object('name', k, 'n', n) order by n desc, k), '[]')
                    from (select coalesce(came_from, 'direct') k, count(distinct visitor) n from v, today t
                           where source <> 'bot' and day >= t.d - 29 group by 1 order by 2 desc limit 12) a),
    'places', (select coalesce(jsonb_agg(jsonb_build_object('name', k, 'n', n) order by n desc, k), '[]')
                 from (select concat_ws(', ', city, country) k, count(distinct visitor) n from v, today t
                        where country is not null and day >= t.d - 29 group by 1 order by 2 desc limit 200) b),
    -- logged-in players seen in the last 30 days: their latest visit
    'players', (select coalesce(jsonb_agg(jsonb_build_object(
                         'username', username, 'source', source, 'place', place,
                         'seen', to_char(first_at at time zone 'Africa/Addis_Ababa', 'DD Mon HH24:MI')) order by first_at desc), '[]')
                  from (select * from (
                          select distinct on (v.user_id) p.username, v.source, v.first_at,
                                 nullif(concat_ws(', ', v.city, v.country), '') place
                            from v join players p on p.id = v.user_id, today t
                           where v.day >= t.d - 29
                           order by v.user_id, v.first_at desc) latest
                         order by first_at desc limit 200) c),
    'joined', jsonb_build_object(
      'registered', (select count(*) from players),
      'today', (select count(*) from players, today t where (created_at at time zone 'Africa/Addis_Ababa')::date = t.d),
      'week', (select count(*) from players, today t where (created_at at time zone 'Africa/Addis_Ababa')::date >= t.d - 6),
      'confirmed', (select count(*) from players where phone_verified_at is not null),
      'telegram', (select count(*) from players where telegram_user_id is not null),
      'played', (select count(distinct l.user_id) from public.wallet_ledger l join players p on p.id = l.user_id where l.kind = 'entry_fee'),
      'unfinished_bot_signups', (select count(*) from public.telegram_onboarding),
      'stopped_at_age', (select count(*) from public.telegram_onboarding where step = 'dob'),
      'stopped_at_phone', (select count(*) from public.telegram_onboarding where step = 'phone')
    ));
$$;
revoke execute on function public.admin_visitor_report() from public, anon, authenticated;
grant  execute on function public.admin_visitor_report() to service_role;

notify pgrst, 'reload schema';
