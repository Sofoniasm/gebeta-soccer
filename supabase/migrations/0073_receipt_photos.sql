-- 0073: payment receipts and screenshots sent to the bot as a picture.
--
-- Each one is a support request. The picture itself stays on Telegram; we keep only
-- Telegram's code for the file, to warn the admin when the same picture comes again.
-- Only the server writes and reads this table (0035).
-- Run once in Supabase → SQL Editor. Safe to re-run.

alter table public.support_requests add column if not exists file_unique_id text
  check (char_length(file_unique_id) <= 100);
create index if not exists support_requests_file_idx on public.support_requests (file_unique_id) where file_unique_id is not null;
