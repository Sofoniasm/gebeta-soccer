-- =====================================================================
-- 0067: match-day alerts.
--   rounds.reminded_at = when "closes soon" was sent for this round
--   rounds.live_at     = when "matches are live" was sent
--   The server sets them BEFORE sending, so each goes out once.
--   Only the server (secret key) writes them; no new grants are needed.
-- Safe to re-run.
-- =====================================================================

alter table public.rounds add column if not exists reminded_at timestamptz;
alter table public.rounds add column if not exists live_at timestamptz;

notify pgrst, 'reload schema';
