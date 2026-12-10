-- 0083: Collector window: earnings summary, receipt photos.
--   * private storage bucket "batch-receipts" (only the server, with the service key, reads and writes it;
--     the admin sees a receipt through a short-lived link);
--   * collector_overview() also returns today's collected amount, pending Units, commission paid and
--     held, and for each batch whether a receipt is attached and the held commission state.
-- Needs 0078, 0081. Safe to re-run.

do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('batch-receipts', 'batch-receipts', false) on conflict (id) do nothing;
  end if;
end $$;

create or replace function public.collector_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid  uuid := auth.uid();
  v_rate numeric;
begin
  select collector_rate into v_rate from public.profiles where id = v_uid;
  if v_rate is null then return jsonb_build_object('collector', false); end if;
  return jsonb_build_object(
    'collector', true,
    'rate', v_rate,
    'today_units', coalesce((select sum(l.units) from public.deposit_batch_lines l join public.deposit_batches b on b.id = l.batch_id
                              where b.collector_id = v_uid and b.status = 'approved' and l.status = 'credited'
                                and b.decided_at >= date_trunc('day', now() at time zone 'Africa/Addis_Ababa') at time zone 'Africa/Addis_Ababa'), 0),
    'pending_units', coalesce((select sum(l.units) from public.deposit_batch_lines l join public.deposit_batches b on b.id = l.batch_id
                                where b.collector_id = v_uid and b.status = 'submitted'), 0),
    'paid_units', coalesce((select sum(amount_units) from public.wallet_ledger
                             where user_id = v_uid and kind = 'commission' and reference like 'Collector commission%'), 0),
    'held_units', coalesce((select sum(held_units) from public.collector_commission_holds where collector_id = v_uid and status = 'held'), 0),
    'batches', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', b.id, 'status', b.status, 'reference', b.reference, 'created_at', b.created_at,
        'commission_units', b.commission_units, 'admin_note', b.admin_note,
        'has_receipt', b.receipt_path is not null,
        'held', (select jsonb_build_object('units', h.held_units, 'status', h.status, 'release_at', h.release_at, 'note', h.note)
                   from public.collector_commission_holds h where h.batch_id = b.id),
        'total_units', (select coalesce(sum(units), 0) from public.deposit_batch_lines where batch_id = b.id),
        'lines', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'id', l.id, 'username', p.username,
            'phone', '+251' || repeat('•', 4) || right(regexp_replace(coalesce(p.phone_number, ''), '\D', '', 'g'), 3),
            'units', l.units, 'status', l.status, 'skip_reason', l.skip_reason) order by l.id), '[]'::jsonb)
          from public.deposit_batch_lines l join public.profiles p on p.id = l.user_id where l.batch_id = b.id)
      ) order by b.id desc)
      from (select * from public.deposit_batches where collector_id = v_uid order by id desc limit 20) b
    ), '[]'::jsonb)
  );
end $$;
revoke execute on function public.collector_overview() from public, anon;
grant  execute on function public.collector_overview() to authenticated;

notify pgrst, 'reload schema';
