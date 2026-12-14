-- The "Phone confirmed" welcome note told every player to top up on Telegram.
-- Players abroad (market USD) pay with crypto in the app, so they get their own text.
create or replace function public.notify_phone_verified() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.phone_verified_at is not null and old.phone_verified_at is null then
    insert into public.notifications (user_id, kind, title, body, link, push)
    values (new.id, 'verified', '📱 Phone confirmed',
            case when new.market = 'USD'
                 then 'Welcome to GebetaSoccer! Add Units with crypto on the Wallet page and join this week''s round.'
                 else 'Welcome to GebetaSoccer! Top up your wallet on Telegram and join this week''s round.' end,
            '/wallet', false);
  end if;
  return new;
end $$;
