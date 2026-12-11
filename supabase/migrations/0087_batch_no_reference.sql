-- 0087: A collector no longer has to write a transaction number. The admin checks the money on their own account.
-- An empty reference is stored as NULL (the duplicate-number check ignores NULL). A number may still be given.
-- Safe to re-run.
create or replace function public.collector_submit_batch(p_reference text) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_batch bigint;
  v_ref   text := nullif(trim(coalesce(p_reference, '')), '');
begin
  if v_uid is null then raise exception 'Please log in first.'; end if;
  select id into v_batch from public.deposit_batches where collector_id = v_uid and status = 'draft' for update;
  if v_batch is null or not exists (select 1 from public.deposit_batch_lines where batch_id = v_batch) then
    raise exception 'Add at least one player first.';
  end if;
  begin
    update public.deposit_batches set status = 'submitted', reference = left(v_ref, 120), submitted_at = now() where id = v_batch;
  exception when unique_violation then
    raise exception 'This transaction number was already used for another batch.';
  end;
  return v_batch;
end $$;
revoke execute on function public.collector_submit_batch(text) from public, anon;
grant  execute on function public.collector_submit_batch(text) to authenticated;

notify pgrst, 'reload schema';
