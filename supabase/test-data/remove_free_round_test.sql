-- =====================================================================
-- Cleanup after the free-round test (insert_free_round_test_matches.sql).
-- Removes the private free round, its free slips and its 10 fake matches.
-- A round with any money row is left alone: money records are never deleted.
-- =====================================================================
do $$
declare v_round bigint;
begin
  for v_round in
    select distinct m.round_id from public.matches m
     where m.provider = 'test' and m.external_id::bigint between 910001 and 910010 and m.round_id is not null
  loop
    if exists (select 1 from public.wallet_ledger where round_id = v_round) then
      raise exception 'Round % has money records: not removed', v_round;
    end if;
    delete from public.slips where round_id = v_round;
    delete from public.round_entries where round_id = v_round;
    delete from public.matches where round_id = v_round and provider = 'test';
    delete from public.rounds where id = v_round;
  end loop;
  delete from public.matches where provider = 'test' and external_id::bigint between 910001 and 910010;
end $$;

select count(*) as left_over from public.matches
 where provider = 'test' and external_id::bigint between 910001 and 910010;
