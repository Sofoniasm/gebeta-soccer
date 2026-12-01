-- =====================================================================
-- 0066: automatic rounds are now match markets instead of time of day:
--   weekend (top five leagues), ucl (Champions League), midweek (top five leagues), uel (Europa League).
--   The old time-slot names stay allowed, so rounds already made keep working.
--   Still one automatic round per market and window (the unique index from 0030).
-- =====================================================================
alter table public.rounds drop constraint if exists rounds_auto_slot_check;
alter table public.rounds add constraint rounds_auto_slot_check
  check (auto_slot is null or auto_slot in ('late', 'morning', 'evening', 'night', 'weekend', 'ucl', 'midweek', 'uel'));

notify pgrst, 'reload schema';
