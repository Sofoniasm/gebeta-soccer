-- 0098: one "today's games" post a day (channel and Telegram players).
-- The row for a day is the claim: the first sync to insert it sends the post, any other sync at the
-- same moment gets a duplicate-key error and sends nothing. Safe to re-run.

create table if not exists public.daily_posts (
  day        date primary key,
  created_at timestamptz not null default now()
);
alter table public.daily_posts enable row level security;
revoke all on public.daily_posts from anon, authenticated;
grant select, insert, delete on public.daily_posts to service_role;

notify pgrst, 'reload schema';
