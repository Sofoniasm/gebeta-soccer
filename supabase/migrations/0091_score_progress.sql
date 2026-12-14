-- 0091: "your score so far" message, sent once per round when half its matches are played.
-- The sync claims progress_at before sending, so it goes out once. Safe to re-run.

alter table public.rounds add column if not exists progress_at timestamptz;

notify pgrst, 'reload schema';
