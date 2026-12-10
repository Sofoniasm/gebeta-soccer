-- READ-ONLY check of the money and admin permissions added in 0077-0083.
-- Paste into the Supabase SQL Editor and press Run. It changes nothing.
-- Every row must say OK. Any BAD row: send it to the developer before using the feature.

with checks as (
  -- Functions that players (and anyone not signed in) must NOT be able to call
  select 'admin-only function: ' || f as what,
         not has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute') as ok
  from unnest(array[
    'public.admin_approve_batch(bigint, numeric, uuid, bigint[])',
    'public.admin_reject_batch(bigint, text, uuid)',
    'public.admin_mark_usdt_paid(bigint, text, uuid)',
    'public.admin_mark_withdrawal_paid(bigint, text, uuid)',
    'public.admin_reject_withdrawal(bigint, text, uuid)',
    'public.admin_add_units(uuid, numeric, text, uuid)',
    'public.release_collector_commissions()',
    'public.wallet_holds(uuid)',
    'public.agent_hold_summary(uuid)',
    'public.agent_stakes_since(uuid, timestamptz)'
  ]) as f
  union all
  -- Functions players must be able to call (signed in), but never anonymous visitors
  select 'player function: ' || f,
         has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute')
  from unnest(array[
    'public.request_withdrawal(numeric, text, boolean)',
    'public.request_usdt_withdrawal(numeric, text, text)',
    'public.get_my_wallet_limits()',
    'public.collector_add_line(text, numeric)',
    'public.collector_remove_line(bigint)',
    'public.collector_submit_batch(text)',
    'public.collector_overview()',
    'public.set_my_market(text)'
  ]) as f
  union all
  -- Tables nobody but the server may read or write
  select 'table locked: ' || t,
         (select relrowsecurity from pg_class where oid = t::regclass)
         and not has_table_privilege('authenticated', t, 'select, insert, update, delete')
         and not has_table_privilege('anon', t, 'select, insert, update, delete')
  from unnest(array[
    'public.deposit_batches', 'public.deposit_batch_lines', 'public.agent_deposit_holds',
    'public.collector_commission_holds', 'public.agent_audit'
  ]) as t
  union all
  -- Columns a player must never change on their own profile
  select 'column not editable by players: profiles.' || c,
         not has_column_privilege('authenticated', 'public.profiles', c, 'update')
  from unnest(array['market', 'country', 'collector_rate', 'balance_units', 'is_admin']) as c
  union all
  -- The receipt photo bucket must be private
  select 'receipt bucket is private',
         coalesce((select not public from storage.buckets where id = 'batch-receipts'), false)
  union all
  -- The old 2-argument withdrawal must be gone (it would skip the new rules)
  select 'old request_withdrawal(numeric, text) removed',
         to_regprocedure('public.request_withdrawal(numeric, text)') is null
)
select case when ok then 'OK' else 'BAD' end as result, what
from checks
order by ok, what;
