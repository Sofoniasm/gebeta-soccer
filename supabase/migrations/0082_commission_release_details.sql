-- 0082: release_collector_commissions() also tells the app WHO was paid or cancelled,
-- so the collector gets a clear message. Same rules as 0081. Safe to re-run.
create or replace function public.release_collector_commissions() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c        record;
  v_total  numeric;
  v_early  numeric;
  v_paid   int := 0;
  v_cancel int := 0;
  v_items  jsonb := '[]'::jsonb;
begin
  for c in select * from public.collector_commission_holds where status = 'held' and release_at <= now() order by id for update skip locked loop
    select coalesce(sum(units), 0), coalesce(sum(early_withdrawn_units), 0) into v_total, v_early
      from public.agent_deposit_holds where batch_id = c.batch_id;
    if v_total > 0 and v_early / v_total > 0.40 then
      update public.collector_commission_holds set status = 'cancelled', decided_at = now(),
             note = 'More than 40% of the batch left early (' || round(v_early / v_total * 100) || '%)' where id = c.id;
      v_cancel := v_cancel + 1;
      v_items := v_items || jsonb_build_object('collector_id', c.collector_id, 'batch_id', c.batch_id, 'units', c.held_units, 'status', 'cancelled',
                                              'early_pct', round(v_early / v_total * 100));
    else
      insert into public.wallet_ledger (user_id, amount_units, kind, reference)
      values (c.collector_id, c.held_units, 'commission', 'Collector commission released · batch #' || c.batch_id);
      update public.collector_commission_holds set status = 'released', decided_at = now() where id = c.id;
      v_paid := v_paid + 1;
      v_items := v_items || jsonb_build_object('collector_id', c.collector_id, 'batch_id', c.batch_id, 'units', c.held_units, 'status', 'released');
    end if;
  end loop;
  return jsonb_build_object('released', v_paid, 'cancelled', v_cancel, 'items', v_items);
end $$;
revoke execute on function public.release_collector_commissions() from public, anon, authenticated;
grant  execute on function public.release_collector_commissions() to service_role;

notify pgrst, 'reload schema';
