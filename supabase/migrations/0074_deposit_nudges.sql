-- 0074: a weekly bot reminder for players who joined but never added Units.
--
-- At most one message a week, at most 4 in total per player, and never to someone who sent /stop.
-- The server claims the players first (so two runs cannot send twice), then sends.
-- Run once in Supabase → SQL Editor. Safe to re-run.

alter table public.profiles add column if not exists nudge_count integer not null default 0;
alter table public.profiles add column if not exists last_nudge_at timestamptz;
alter table public.profiles add column if not exists nudge_off boolean not null default false;

create or replace function public.claim_deposit_nudges(p_limit integer default 20)
returns table (user_id uuid, chat_id bigint)
language sql security definer set search_path = public as $$
  with due as (
    select p.id
      from public.profiles p
     where p.telegram_user_id is not null
       and p.phone_verified_at is not null
       and not p.is_admin
       and not p.nudge_off
       and p.nudge_count < 4
       and p.created_at < now() - interval '2 days'
       and (p.last_nudge_at is null or p.last_nudge_at < now() - interval '7 days')
       and not exists (select 1 from public.wallet_ledger l where l.user_id = p.id and l.kind = 'deposit')
     order by p.created_at
     limit greatest(1, least(p_limit, 50))
     for update of p skip locked
  )
  update public.profiles p
     set nudge_count = p.nudge_count + 1, last_nudge_at = now()
    from due
   where p.id = due.id
  returning p.id, p.telegram_user_id;
$$;
revoke execute on function public.claim_deposit_nudges(integer) from public, anon, authenticated;
grant  execute on function public.claim_deposit_nudges(integer) to service_role;
