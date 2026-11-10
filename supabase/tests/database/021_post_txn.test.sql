begin;
select plan(20);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com');
select public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice');
select public.claim_profile('22222222-2222-2222-2222-222222222222', 'bob');

create temp table acct as
  select (select id from public.accounts where user_id = '11111111-1111-1111-1111-111111111111') as alice,
         (select id from public.accounts where user_id = '22222222-2222-2222-2222-222222222222') as bob,
         (select id from public.accounts where kind = 'house') as house,
         (select id from public.accounts where kind = 'mint') as mint;

create function pg_temp.pair(p_from bigint, p_to bigint, p_amount bigint) returns jsonb
language sql as $$
  select jsonb_build_array(
    jsonb_build_object('account_id', p_from, 'amount', -p_amount),
    jsonb_build_object('account_id', p_to, 'amount', p_amount));
$$;

-- 1–2: entries must balance, and there must be at least two.
select throws_ok(
  $$select public.post_txn('stake_lock', null, 'u1', jsonb_build_array(
      jsonb_build_object('account_id', (select alice from acct), 'amount', -100),
      jsonb_build_object('account_id', (select house from acct), 'amount', 90)))$$,
  'P0001', 'ledger_unbalanced', 'entries that do not sum to 0 are rejected');
select throws_ok(
  $$select public.post_txn('stake_lock', null, 'u2', jsonb_build_array(
      jsonb_build_object('account_id', (select alice from acct), 'amount', 0)))$$,
  'P0001', 'ledger_unbalanced', 'a single entry is rejected');

-- 3–6: a balanced transfer moves the balances and writes two entries.
select lives_ok(
  $$select public.post_txn('stake_lock', null, 't1', pg_temp.pair((select alice from acct), (select house from acct), 100))$$,
  'a balanced transfer is accepted');
select is((select balance from public.accounts where id = (select alice from acct)), 900::bigint, 'payer is debited');
select is((select balance from public.accounts where id = (select house from acct)), 100::bigint, 'receiver is credited');
select is(
  (select count(*) from public.ledger_entries e join public.ledger_txns t on t.id = e.txn_id where t.idempotency_key = 't1'),
  2::bigint, 'two entries were written');

-- 7–9: a repeated idempotency key returns the first transaction and moves nothing.
select is(
  public.post_txn('stake_lock', null, 't1', pg_temp.pair((select alice from acct), (select house from acct), 100)),
  (select id from public.ledger_txns where idempotency_key = 't1'),
  'a repeated key returns the same txn id');
select is((select balance from public.accounts where id = (select alice from acct)), 900::bigint, 'the repeat moved nothing');
select is((select count(*) from public.ledger_txns where idempotency_key = 't1'), 1::bigint, 'still one txn for the key');

-- 10–12: a user balance can never go negative; the failed txn leaves nothing behind.
select throws_ok(
  $$select public.post_txn('stake_lock', null, 't2', pg_temp.pair((select alice from acct), (select house from acct), 901))$$,
  'P0001', 'insufficient_funds', 'overdrawing a user account is rejected');
select is((select balance from public.accounts where id = (select alice from acct)), 900::bigint, 'balance unchanged after the rejection');
select is((select count(*) from public.ledger_txns where idempotency_key = 't2'), 0::bigint, 'no txn row left by the rejection');

-- 13: only the mint is negative (two 1,000-coin grants).
select is((select balance from public.accounts where id = (select mint from acct)), -2000::bigint, 'the mint carries the grants as a negative balance');

-- 14–16: bad input.
select throws_ok(
  $$select public.post_txn('stake_lock', null, 't3', pg_temp.pair((select alice from acct), 999999, 10))$$,
  'P0001', 'ledger_bad_entry', 'an unknown account is rejected');
select throws_ok(
  $$select public.post_txn('gift', null, 't4', pg_temp.pair((select alice from acct), (select bob from acct), 10))$$,
  '23514', null, 'an unknown txn kind is rejected');
select throws_ok(
  $$select public.post_txn('stake_lock', null, 't5', pg_temp.pair((select alice from acct), (select house from acct), 0))$$,
  '23514', null, 'zero-amount entries are rejected');

-- 17: the invariant holds after all of the above.
select is(public.ledger_invariant(), 0::bigint, 'ledger_invariant() = 0');

-- 18–19: append-only.
select throws_ok($$update public.ledger_entries set amount = 1$$, 'P0001', 'ledger_append_only', 'entries cannot be updated');
select throws_ok($$delete from public.ledger_txns$$, 'P0001', 'ledger_append_only', 'txns cannot be deleted');

-- 20: entries written around post_txn are still checked at commit time. Keep this last.
insert into public.ledger_txns (kind, idempotency_key) values ('grant', 'raw1');
insert into public.ledger_entries (txn_id, account_id, amount)
  values ((select id from public.ledger_txns where idempotency_key = 'raw1'), (select alice from acct), 5);
select throws_ok($$set constraints all immediate$$, 'P0001', 'ledger_unbalanced', 'the deferred trigger catches an unbalanced txn');

select * from finish();
rollback;
