-- =====================================================================
-- 0069: Cancelling a challenge
--   Nobody else has joined: the creator can cancel until the first kickoff
--   (as before).
--   Someone has joined: ANY player in the challenge can cancel it for
--   everybody during the 15 minutes after the first friend joined (and
--   before the first kickoff). Every stake goes back in full. After that
--   nobody can cancel.
-- Safe to re-run.
-- =====================================================================
create or replace function public.cancel_challenge(p_code text)
returns void language plpgsql security definer set search_path = public as $$
declare
  c            public.challenges;
  v_uid        uuid := auth.uid();
  v_first_join timestamptz;
begin
  select * into c from public.challenges where code = upper(trim(p_code)) for update;
  if c.id is null
     or not exists (select 1 from public.challenge_entries where challenge_id = c.id and user_id = v_uid) then
    raise exception 'challenge not found';
  end if;
  if c.status <> 'open' or c.lock_at <= now() then raise exception 'this challenge is closed'; end if;

  select min(joined_at) into v_first_join
    from public.challenge_entries where challenge_id = c.id and user_id <> c.creator_id;
  if v_first_join is not null and now() >= v_first_join + interval '15 minutes' then
    raise exception 'the 15 minutes to cancel are over';
  end if;

  insert into public.wallet_ledger (user_id, amount_units, kind, challenge_id, reference, created_by)
  select user_id, c.stake_units, 'refund', c.id, 'Challenge ' || c.code || ' cancelled', v_uid
    from public.challenge_entries where challenge_id = c.id;
  update public.challenges set status = 'cancelled', settled_at = now() where id = c.id;
end $$;
revoke execute on function public.cancel_challenge(text) from public, anon;
grant  execute on function public.cancel_challenge(text) to authenticated;
