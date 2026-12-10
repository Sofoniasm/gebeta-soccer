-- 0077: Two markets, one wallet.
--
-- Ethiopia ('ETB') pays by Telebirr / CBE receipt and plays in birr.
-- Abroad ('USD') pays with crypto and plays in dollars.
-- The money itself does not change: 1 Unit is worth the same in both markets
-- (200 ETB, about USD 1.5 at the rate set in Admin -> Site), so Units sent or won
-- across markets can never be turned into more money than was paid in.
-- What the market decides is WHICH rounds and challenges a player can join, so
-- dollar players and birr players never share a prize pool.
--
--   * profiles.market   - the player's market (ETB unless they pick USD before playing)
--   * rounds.market     - which players can place slips in a round
--   * challenges.market - set from whoever creates it; only the same market can join
-- Run once in Supabase -> SQL Editor. Safe to re-run.

alter table public.profiles   add column if not exists market text not null default 'ETB' check (market in ('ETB', 'USD'));
alter table public.rounds     add column if not exists market text not null default 'ETB' check (market in ('ETB', 'USD'));
alter table public.challenges add column if not exists market text not null default 'ETB' check (market in ('ETB', 'USD'));

-- ------------------------------------------------------------ choose a market
-- A player may choose their market only while the account is untouched
-- (no money in or out, no slips, no challenges). After that an admin changes it.
create or replace function public.set_my_market(p_market text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Please log in first.'; end if;
  if p_market not in ('ETB', 'USD') then raise exception 'Unknown market.'; end if;
  if exists (select 1 from public.wallet_ledger where user_id = v_uid)
     or exists (select 1 from public.slips where user_id = v_uid)
     or exists (select 1 from public.challenge_entries where user_id = v_uid) then
    raise exception 'You can only switch market before you add money or play. Ask our Telegram admin to change it.';
  end if;
  update public.profiles set market = p_market where id = v_uid;
  return p_market;
end $$;
revoke execute on function public.set_my_market(text) from public, anon;
grant execute on function public.set_my_market(text) to authenticated;

-- ------------------------------------------------------------ guards
-- A slip can only go into a round of the player's own market.
create or replace function public.guard_slip_market() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select market from public.rounds where id = new.round_id)
     is distinct from (select market from public.profiles where id = new.user_id) then
    raise exception 'This round is not open in your market.';
  end if;
  return new;
end $$;
revoke execute on function public.guard_slip_market() from public, anon, authenticated;
drop trigger if exists slips_market_guard on public.slips;
create trigger slips_market_guard before insert on public.slips
  for each row execute function public.guard_slip_market();

-- A new challenge takes its creator's market.
create or replace function public.challenge_take_market() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.market := coalesce((select market from public.profiles where id = new.creator_id), 'ETB');
  return new;
end $$;
revoke execute on function public.challenge_take_market() from public, anon, authenticated;
drop trigger if exists challenges_take_market on public.challenges;
create trigger challenges_take_market before insert on public.challenges
  for each row execute function public.challenge_take_market();

-- Only players of the challenge's market can join it.
create or replace function public.guard_challenge_entry_market() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select market from public.challenges where id = new.challenge_id)
     is distinct from (select market from public.profiles where id = new.user_id) then
    raise exception 'This challenge is not open in your market.';
  end if;
  return new;
end $$;
revoke execute on function public.guard_challenge_entry_market() from public, anon, authenticated;
drop trigger if exists challenge_entries_market_guard on public.challenge_entries;
create trigger challenge_entries_market_guard before insert on public.challenge_entries
  for each row execute function public.guard_challenge_entry_market();

notify pgrst, 'reload schema';
