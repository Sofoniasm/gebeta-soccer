-- 0096: Remember which Telegram messages are the admins' decision cards (deposit batch, sales
-- application, withdrawal). When one is decided anywhere (website or bot), every admin's card
-- is rewritten with the result and loses its buttons.
-- Server only. Safe to re-run.

create table if not exists public.admin_bot_cards (
  kind       text not null check (kind in ('batch', 'application', 'withdrawal')),
  ref_id     bigint not null,
  chat_id    bigint not null,
  message_id bigint not null,
  created_at timestamptz not null default now(),
  primary key (chat_id, message_id)
);
create index if not exists admin_bot_cards_ref_idx on public.admin_bot_cards (kind, ref_id);
alter table public.admin_bot_cards enable row level security;
revoke all on public.admin_bot_cards from public, anon, authenticated;
grant select, insert, delete on public.admin_bot_cards to service_role;
