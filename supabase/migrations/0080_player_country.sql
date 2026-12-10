-- 0080: The country an abroad player says they live in (ISO code, for example "AE").
-- Chosen at sign-up; used only to refuse countries on the blocked list (Admin -> Site).
-- Safe to re-run.
alter table public.profiles add column if not exists country text check (country is null or country ~ '^[A-Z]{2}$');
notify pgrst, 'reload schema';
