-- 0094: A collector earns commission on a player's FIRST deposit, however the player registered.
--   Changes 0093: the player no longer has to be registered through the collector's link. A player who
--   signed up alone still earns the collector the rate (4%) when the collector submits that player's first cash.
--   Rule per line, checked when the admin approves: it is the player's first deposit ever (no earlier
--   deposit in the wallet) and the player is not the collector. A second deposit (same batch or later): 0%.
--   Everything else stays as in 0093/0086 (25% at approval, 75% as the player plays, 7 days + 1.8x play lock,
--   40% early-exit clawback, amount received must equal the lines that stay).
-- Needs 0093. Safe to re-run.

create or replace function public.admin_approve_batch(p_batch_id bigint, p_received_units numeric, p_admin_id uuid, p_reject_line_ids bigint[] default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  b        public.deposit_batches;
  l        record;
  v_total  numeric;
  v_ok     numeric := 0;
  v_elig   numeric := 0;
  v_is_new boolean;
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
      -- first deposit ever of this player, whoever registered them? (checked BEFORE the Units are credited)
      v_is_new := l.user_id <> b.collector_id
                  and not exists (select 1 from public.wallet_ledger w where w.user_id = l.user_id and w.kind = 'deposit' and w.amount_units > 0);
      perform public.admin_add_units(l.user_id, l.units, 'Collector deposit · ' || coalesce(v_name, 'collector') || ' · batch #' || b.id, p_admin_id);
      update public.deposit_batch_lines set status = 'credited', earns_commission = v_is_new where id = l.id;
      -- safeguards: locked buffer, 1.8x play, 7 days
      v_buf := least(l.units, greatest(1.25, round(l.units * 0.06, 2)));
      insert into public.agent_deposit_holds (user_id, batch_id, line_id, units, buffer_units, required_stakes, unlock_at)
      values (l.user_id, b.id, l.id, l.units, v_buf, round(l.units * 1.8, 2), now() + interval '7 days');
      v_ok := v_ok + l.units; v_ok_n := v_ok_n + 1;
      if v_is_new then v_elig := v_elig + l.units; end if;
    exception when others then
      update public.deposit_batch_lines set status = 'skipped', skip_reason = left(sqlerrm, 200) where id = l.id;
      v_skip_n := v_skip_n + 1;
    end;
  end loop;

  -- Commission comes from the house, only on a player's first deposit:
  -- 25% now; the other 75% is earned as these players play (release_collector_commissions, up to 21 days).
  v_comm := floor(v_elig * coalesce(v_rate, 0) * 100) / 100;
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
  values (b.id, p_admin_id, 'batch_approved', v_ok_n || ' credited, ' || v_skip_n || ' skipped, first deposits ' || v_elig || ' Units, commission ' || v_comm);
  return jsonb_build_object('credited', v_ok_n, 'skipped', v_skip_n, 'credited_units', v_ok, 'first_deposit_units', v_elig, 'commission_units', v_comm,
                            'commission_paid_units', v_comm - v_held, 'commission_held_units', v_held);
end $$;
revoke execute on function public.admin_approve_batch(bigint, numeric, uuid, bigint[]) from public, anon, authenticated;
grant  execute on function public.admin_approve_batch(bigint, numeric, uuid, bigint[]) to service_role;

notify pgrst, 'reload schema';
