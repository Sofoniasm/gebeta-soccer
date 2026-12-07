-- =====================================================================
-- 0068: a challenge can have any number of matches the player wants
--   (at least 1; 100 is only a safety stop). It was 1 to 10.
--   Same function as in 0040, only that limit changed. Safe to re-run.
-- =====================================================================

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
  if p_stake is null or p_stake < 1 or p_stake > 5000 or p_stake * 4 <> floor(p_stake * 4) then
    raise exception 'stake must be 200 to 1,000,000 ETB in steps of 50 ETB';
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

notify pgrst, 'reload schema';
