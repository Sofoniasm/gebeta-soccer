-- 0086: The collector earns most of the commission AS THEIR PLAYERS PLAY, so the house can never pay out more than it earns.
--   * at approval the collector gets 25% of the commission at once; 75% is earned in step with the stakes the
--     batch's players play (up to the 1.8x play requirement), checked every 2 hours;
--   * every game keeps at least 10% of its pool, so 4% commission at 1.8x play costs about 2.2% of stakes against 10%+ earned;
--   * after 21 days whatever was not earned is dropped; more than 40% of the batch leaving early cancels the unearned part.
-- Safe to re-run.
alter table public.collector_commission_holds add column if not exists paid_units numeric(12,2) not null default 0;
do $$ declare cn text; begin
  select conname into cn from pg_constraint where conrelid = 'public.collector_commission_holds'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%held_units > 0%';
  if cn is not null then execute format('alter table public.collector_commission_holds drop constraint %I', cn); end if;
end $$;
alter table public.collector_commission_holds drop constraint if exists collector_commission_holds_held_units_check;
alter table public.collector_commission_holds drop constraint if exists collector_commission_holds_held_nonneg;
alter table public.collector_commission_holds add constraint collector_commission_holds_held_nonneg check (held_units >= 0);

create or replace function public.admin_approve_batch(p_batch_id bigint, p_received_units numeric, p_admin_id uuid, p_reject_line_ids bigint[] default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  b        public.deposit_batches;
  l        record;
  v_total  numeric;
  v_ok     numeric := 0;
  v_ok_n   int := 0;
  v_skip_n int := 0;
  v_rate   numeric;
  v_comm   numeric;
  v_held   numeric;
  v_name   text;
  v_buf    numeric;
begin
  select * into b from public.deposit_batches where id = p_batch_id for update;
  if b.id is null then raise exception 'batch not found'; end if;
  if b.status <> 'submitted' then raise exception 'batch is %, not waiting for approval', b.status; end if;

  -- lines the admin refuses are skipped first; what you received must match the rest
  if p_reject_line_ids is not null and array_length(p_reject_line_ids, 1) > 0 then
    update public.deposit_batch_lines set status = 'skipped', skip_reason = 'Rejected by admin'
     where batch_id = b.id and status = 'pending' and id = any (p_reject_line_ids);
    insert into public.agent_audit (batch_id, line_id, admin_id, action, note)
      select b.id, id, p_admin_id, 'line_rejected', 'Rejected by admin' from public.deposit_batch_lines
       where batch_id = b.id and status = 'skipped' and skip_reason = 'Rejected by admin' and id = any (p_reject_line_ids);
  end if;
  select coalesce(sum(units), 0) into v_total from public.deposit_batch_lines where batch_id = b.id and status = 'pending';
  if v_total = 0 then raise exception 'every line was rejected: reject the whole batch instead'; end if;
  if p_received_units is null or round(p_received_units, 2) <> round(v_total, 2) then
    raise exception 'the amount you received (% Units) does not match the batch total (% Units)', p_received_units, v_total;
  end if;
  select username, collector_rate into v_name, v_rate from public.profiles where id = b.collector_id;

  for l in select * from public.deposit_batch_lines where batch_id = b.id and status = 'pending' order by id loop
    begin
      perform public.admin_add_units(l.user_id, l.units, 'Collector deposit · ' || coalesce(v_name, 'collector') || ' · batch #' || b.id, p_admin_id);
      update public.deposit_batch_lines set status = 'credited' where id = l.id;
      -- safeguards: locked buffer, 1.8x play, 7 days
      v_buf := least(l.units, greatest(1.25, round(l.units * 0.06, 2)));
      insert into public.agent_deposit_holds (user_id, batch_id, line_id, units, buffer_units, required_stakes, unlock_at)
      values (l.user_id, b.id, l.id, l.units, v_buf, round(l.units * 1.8, 2), now() + interval '7 days');
      v_ok := v_ok + l.units; v_ok_n := v_ok_n + 1;
    exception when others then
      update public.deposit_batch_lines set status = 'skipped', skip_reason = left(sqlerrm, 200) where id = l.id;
      v_skip_n := v_skip_n + 1;
    end;
  end loop;

  -- The collector's share comes from the house, on the money that was really credited:
  -- 25% now; the other 75% is earned as these players play (release_collector_commissions, up to 21 days).
  v_comm := floor(v_ok * coalesce(v_rate, 0) * 100) / 100;
  v_held := v_comm - floor(v_comm * 0.25 * 100) / 100;
  if v_comm - v_held > 0 then
    insert into public.wallet_ledger (user_id, amount_units, kind, reference, created_by)
    values (b.collector_id, v_comm - v_held, 'commission', 'Collector commission · batch #' || b.id, p_admin_id);
  end if;
  if v_held > 0 then
    insert into public.collector_commission_holds (batch_id, collector_id, held_units, release_at)
    values (b.id, b.collector_id, v_held, now() + interval '21 days');
  end if;
  update public.deposit_batches
     set status = 'approved', rate = v_rate, commission_units = v_comm, decided_at = now(), decided_by = p_admin_id
   where id = b.id;
  insert into public.agent_audit (batch_id, admin_id, action, note)
  values (b.id, p_admin_id, 'batch_approved', v_ok_n || ' credited, ' || v_skip_n || ' skipped, commission ' || v_comm);
  return jsonb_build_object('credited', v_ok_n, 'skipped', v_skip_n, 'credited_units', v_ok, 'commission_units', v_comm,
                            'commission_paid_units', v_comm - v_held, 'commission_held_units', v_held);
end $$;
revoke execute on function public.admin_approve_batch(bigint, numeric, uuid, bigint[]) from public, anon, authenticated;
grant  execute on function public.admin_approve_batch(bigint, numeric, uuid, bigint[]) to service_role;


create or replace function public.release_collector_commissions() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c        record;
  h        record;
  v_total  numeric;
  v_early  numeric;
  v_req    numeric;
  v_done   numeric;
  v_share  numeric;
  v_orig   numeric;
  v_owed   numeric;
  v_paid   int := 0;
  v_cancel int := 0;
  v_items  jsonb := '[]'::jsonb;
begin
  for c in select * from public.collector_commission_holds where status = 'held' order by id for update skip locked loop
    select coalesce(sum(units), 0), coalesce(sum(early_withdrawn_units), 0), coalesce(sum(required_stakes), 0)
      into v_total, v_early, v_req from public.agent_deposit_holds where batch_id = c.batch_id;
    v_done := 0;
    for h in select * from public.agent_deposit_holds where batch_id = c.batch_id loop
      v_done := v_done + least(public.agent_stakes_since(h.user_id, h.created_at), h.required_stakes);
    end loop;
    v_share := case when v_req > 0 then least(1, v_done / v_req) else 0 end;
    v_orig := c.held_units + c.paid_units;                     -- the whole earned-as-played part
    v_owed := floor(v_orig * v_share * 100) / 100 - c.paid_units;
    -- clawback: more than 40% of the batch left early, the unearned rest is cancelled
    if v_total > 0 and v_early / v_total > 0.40 then
      update public.collector_commission_holds set status = 'cancelled', decided_at = now(), held_units = 0,
             note = 'More than 40% of the batch left early (' || round(v_early / v_total * 100) || '%)' where id = c.id;
      v_cancel := v_cancel + 1;
      v_items := v_items || jsonb_build_object('collector_id', c.collector_id, 'batch_id', c.batch_id, 'units', c.held_units, 'status', 'cancelled',
                                              'early_pct', round(v_early / v_total * 100));
      continue;
    end if;
    if v_owed >= 0.01 then
      insert into public.wallet_ledger (user_id, amount_units, kind, reference)
      values (c.collector_id, v_owed, 'commission', 'Collector commission earned as played · batch #' || c.batch_id);
      update public.collector_commission_holds set paid_units = paid_units + v_owed, held_units = greatest(0, held_units - v_owed) where id = c.id;
      c.paid_units := c.paid_units + v_owed; c.held_units := greatest(0, c.held_units - v_owed);
    end if;
    if c.held_units <= 0.004 or c.release_at <= now() then
      update public.collector_commission_holds set status = 'released', decided_at = now(),
             note = case when c.held_units > 0.004 then 'Not played in 21 days: ' || round(c.held_units, 2) || ' Units were not earned' else null end where id = c.id;
      v_paid := v_paid + 1;
      v_items := v_items || jsonb_build_object('collector_id', c.collector_id, 'batch_id', c.batch_id, 'units', c.paid_units, 'status', 'released',
                                              'dropped', round(c.held_units, 2));
    end if;
  end loop;
  return jsonb_build_object('released', v_paid, 'cancelled', v_cancel, 'items', v_items);
end $$;
revoke execute on function public.release_collector_commissions() from public, anon, authenticated;
grant  execute on function public.release_collector_commissions() to service_role;

notify pgrst, 'reload schema';
