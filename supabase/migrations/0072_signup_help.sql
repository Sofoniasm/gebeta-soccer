-- 0072: bigger stakes and deposits, where visitors come from, and a reminder for unfinished sign-ups.
--   * a challenge stake can be up to 10,000,000 ETB (50,000 Units); so can one deposit;
--   * visits also keep country, city and the site the person came from (never the IP address);
--   * an unfinished bot sign-up is reminded once.
-- Run once in Supabase → SQL Editor. Safe to re-run.

-- ------------------------------------------------------------ challenge stake
alter table public.challenges drop constraint if exists challenges_stake_units_check;
alter table public.challenges add constraint challenges_stake_units_check check (stake_units >= 1 and stake_units <= 50000);

create or replace function public.create_challenge(p_title text, p_stake numeric, p_max_players int, p_picks jsonb, p_props text[] default '{}')
returns text language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_n     int;
  v_ok    int;
  v_lock  timestamptz;
  v_id    bigint;
  v_code  text;
  v_entry bigint;
  v_props text[] := coalesce(array(select distinct unnest(coalesce(p_props, '{}')) order by 1), '{}');
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.profiles where id = v_uid and phone_verified_at is not null) then
    raise exception 'phone not verified';
  end if;
  if p_title is null or char_length(trim(p_title)) not between 3 and 60 then raise exception 'name must be 3 to 60 characters'; end if;
  if p_stake is null or p_stake < 1 or p_stake > 50000 or p_stake * 4 <> floor(p_stake * 4) then
    raise exception 'stake must be 200 to 10,000,000 ETB in steps of 50 ETB';
  end if;
  if p_max_players is not null and p_max_players not between 2 and 100 then raise exception 'max players must be 2 to 100'; end if;
  if not (v_props <@ array['btts', 'ou25', 'ht']::text[]) then raise exception 'unknown extra pick'; end if;
  if jsonb_typeof(p_picks) <> 'array' then raise exception 'picks must be a list'; end if;

  v_n := jsonb_array_length(p_picks);
  if v_n < 1 or v_n > 100 then raise exception 'pick 1 to 100 matches'; end if;
  select count(distinct m.id), min(m.kickoff_at) into v_ok, v_lock
    from jsonb_array_elements(p_picks) x
    join public.matches m on m.id = (x ->> 'match_id')::bigint
   where m.status = 'scheduled' and m.kickoff_at > now() + interval '5 minutes'
     and (x ->> 'home') ~ '^\d{1,2}$' and (x ->> 'away') ~ '^\d{1,2}$'
     and (x ->> 'home')::int between 0 and 20 and (x ->> 'away')::int between 0 and 20;
  if v_ok <> v_n then raise exception 'every match must be upcoming and have a score'; end if;

  perform 1 from public.profiles where id = v_uid for update;
  v_code := public.challenge_code();
  insert into public.challenges (code, creator_id, title, stake_units, max_players, lock_at, props)
  values (v_code, v_uid, trim(p_title), p_stake, p_max_players, v_lock, v_props) returning id into v_id;
  insert into public.challenge_matches (challenge_id, match_id)
    select v_id, (x ->> 'match_id')::bigint from jsonb_array_elements(p_picks) x;
  insert into public.challenge_entries (challenge_id, user_id) values (v_id, v_uid) returning id into v_entry;
  insert into public.challenge_picks (entry_id, match_id, home, away, btts, over25, ht)
    select v_entry, v.match_id, v.home, v.away, v.btts, v.over25, v.ht from public.validate_challenge_picks(v_id, p_picks) v;

  insert into public.wallet_ledger (user_id, amount_units, kind, challenge_id, reference, created_by)
  values (v_uid, -p_stake, 'entry_fee', v_id, 'Challenge ' || v_code || ' stake', v_uid);
  return v_code;
exception
  when check_violation then raise exception 'insufficient balance';
end $$;
revoke execute on function public.create_challenge(text, numeric, int, jsonb, text[]) from public, anon;
grant  execute on function public.create_challenge(text, numeric, int, jsonb, text[]) to authenticated;

-- ------------------------------------------------------------ one deposit
create or replace function public.admin_add_units(
  p_user_id uuid, p_units numeric, p_reference text, p_admin_id uuid
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_limit numeric;
  v_used  numeric;
begin
  if p_units is null or p_units < 5 then raise exception 'minimum deposit is 5 units (1,000 ETB)'; end if;
  if p_units > 50000 then raise exception 'maximum is 50000 units (10,000,000 ETB) per transaction'; end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then raise exception 'player not found'; end if;
  perform 1 from public.profiles where id = p_user_id for update;
  v_limit := public.effective_deposit_limit(p_user_id);
  if v_limit is not null then
    v_used := public.deposits_last_7_days(p_user_id);
    if v_used + p_units > v_limit then
      raise exception 'over the player''s weekly deposit limit: % of % units used in the last 7 days', v_used, v_limit;
    end if;
  end if;
  insert into public.wallet_ledger (user_id, amount_units, kind, reference, created_by)
  values (p_user_id, p_units, 'deposit', coalesce(nullif(trim(p_reference), ''), 'Telegram deposit'), p_admin_id);
end $$;
revoke execute on function public.admin_add_units(uuid, numeric, text, uuid) from public, anon, authenticated;
grant  execute on function public.admin_add_units(uuid, numeric, text, uuid) to service_role;

-- ------------------------------------------------------------ unfinished sign-ups
alter table public.telegram_onboarding add column if not exists reminded_at timestamptz;

-- ------------------------------------------------------------ visitors
alter table public.visits add column if not exists country text check (char_length(country) <= 2);
alter table public.visits add column if not exists city text check (char_length(city) <= 80);
alter table public.visits add column if not exists came_from text check (char_length(came_from) <= 40);

drop function if exists public.record_visit(text, text, uuid);
create or replace function public.record_visit(
  p_source text, p_visitor text, p_user_id uuid,
  p_country text default null, p_city text default null, p_came_from text default null
) returns void
language sql volatile security definer set search_path = public as $$
  insert into public.visits (day, source, visitor, user_id, country, city, came_from)
  values ((now() at time zone 'Africa/Addis_Ababa')::date, p_source, p_visitor, p_user_id, p_country, p_city, p_came_from)
  on conflict (day, source, visitor) do update set user_id = coalesce(excluded.user_id, public.visits.user_id);
$$;
revoke execute on function public.record_visit(text, text, uuid, text, text, text) from public, anon, authenticated;
grant  execute on function public.record_visit(text, text, uuid, text, text, text) to service_role;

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
    -- where people came from and where they were, last 30 days
    'came_from', (select coalesce(jsonb_agg(jsonb_build_object('name', k, 'n', n) order by n desc, k), '[]')
                    from (select coalesce(came_from, 'direct') k, count(distinct visitor) n from v, today t
                           where source <> 'bot' and day >= t.d - 29 group by 1 order by 2 desc limit 12) a),
    'places', (select coalesce(jsonb_agg(jsonb_build_object('name', k, 'n', n) order by n desc, k), '[]')
                 from (select concat_ws(', ', city, country) k, count(distinct visitor) n from v, today t
                        where country is not null and day >= t.d - 29 group by 1 order by 2 desc limit 12) b),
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
