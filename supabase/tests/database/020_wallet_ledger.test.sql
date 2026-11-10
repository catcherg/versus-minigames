begin;
select plan(24);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com');
select public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice');
select public.claim_profile('22222222-2222-2222-2222-222222222222', 'bob');

-- 1–5: only the service role may call the money functions, and it cannot write the tables itself.
select ok(not has_function_privilege('authenticated', 'public.post_txn(text, uuid, text, jsonb)', 'execute'), 'authenticated cannot execute post_txn');
select ok(not has_function_privilege('authenticated', 'public.open_user_account(uuid)', 'execute'), 'authenticated cannot execute open_user_account');
select ok(not has_function_privilege('anon', 'public.post_txn(text, uuid, text, jsonb)', 'execute'), 'anon cannot execute post_txn');
select ok(has_function_privilege('service_role', 'public.open_user_account(uuid)', 'execute'), 'service_role can execute open_user_account');
select ok(not has_table_privilege('service_role', 'public.accounts', 'update')
      and not has_table_privilege('service_role', 'public.ledger_entries', 'insert'),
      'service_role cannot write accounts or ledger_entries directly');

-- 6–11: starter grant
select is(public.ledger_invariant(), 0::bigint, 'invariant is 0 before any grant');
select lives_ok($$select public.open_user_account('11111111-1111-1111-1111-111111111111')$$, 'open alice''s account');
select is((select balance from public.accounts where user_id = '11111111-1111-1111-1111-111111111111'), 1000::bigint, 'starter grant is 1,000 coins');
select is((select balance from public.accounts where kind = 'mint'), -1000::bigint, 'the mint paid for it');
select public.open_user_account('11111111-1111-1111-1111-111111111111');
select is((select balance from public.accounts where user_id = '11111111-1111-1111-1111-111111111111'), 1000::bigint, 'opening twice grants once');
select is((select count(*)::int from public.ledger_txns where kind = 'grant'), 1, 'exactly one grant transaction');

select public.open_user_account('22222222-2222-2222-2222-222222222222');
select set_config('t.alice', (select id::text from public.accounts where user_id = '11111111-1111-1111-1111-111111111111'), true);
select set_config('t.bob', (select id::text from public.accounts where user_id = '22222222-2222-2222-2222-222222222222'), true);

-- 12–16: post_txn rules
select throws_ok($$select public.post_txn('refund', null, 'k-unbalanced', jsonb_build_array(
    jsonb_build_object('account_id', current_setting('t.alice')::bigint, 'amount', -10),
    jsonb_build_object('account_id', current_setting('t.bob')::bigint, 'amount', 9)))$$,
  'P0001', 'ledger_unbalanced', 'entries must sum to zero');
select throws_ok($$select public.post_txn('refund', null, 'k-overdraw', jsonb_build_array(
    jsonb_build_object('account_id', current_setting('t.alice')::bigint, 'amount', -1001),
    jsonb_build_object('account_id', current_setting('t.bob')::bigint, 'amount', 1001)))$$,
  'P0001', 'insufficient_funds', 'a user balance cannot go negative');
select is((select balance from public.accounts where user_id = '11111111-1111-1111-1111-111111111111'), 1000::bigint, 'a rejected transaction moves nothing');
select is(
  public.post_txn('refund', null, 'k-once', jsonb_build_array(
    jsonb_build_object('account_id', current_setting('t.alice')::bigint, 'amount', -100),
    jsonb_build_object('account_id', current_setting('t.bob')::bigint, 'amount', 100))),
  public.post_txn('refund', null, 'k-once', jsonb_build_array(
    jsonb_build_object('account_id', current_setting('t.alice')::bigint, 'amount', -100),
    jsonb_build_object('account_id', current_setting('t.bob')::bigint, 'amount', 100))),
  'a repeated idempotency key returns the same transaction');
select is((select balance from public.accounts where user_id = '22222222-2222-2222-2222-222222222222'), 1100::bigint, '…and the coins moved once');

-- 17–19: the tables defend themselves even against a privileged writer.
select throws_ok($do$do $$ begin
    insert into public.ledger_entries (txn_id, account_id, amount)
      values ((select min(id) from public.ledger_txns), current_setting('t.alice')::bigint, 5);
    set constraints all immediate;
  end $$$do$, 'P0001', 'ledger_unbalanced', 'the deferred trigger rejects an unbalanced transaction');
select throws_ok($$update public.ledger_entries set amount = 1$$, 'P0001', 'ledger_append_only', 'ledger_entries cannot be updated');
select throws_ok($$delete from public.ledger_txns$$, 'P0001', 'ledger_append_only', 'ledger_txns cannot be deleted');

-- 20–23: RLS: a user reads only their own account and entries.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select results_eq($$select balance from public.accounts$$, $$values (900::bigint)$$, 'alice sees only her own account');
select is((select count(*)::int from public.ledger_entries), 2, 'alice sees only entries on her account');
select throws_ok($$update public.accounts set balance = 5000$$, '42501', null, 'alice cannot write her balance');
reset role;
set local role anon;
select throws_ok($$select * from public.accounts$$, '42501', null, 'anon cannot read accounts');
reset role;

-- 24
select is(public.ledger_invariant(), 0::bigint, 'all balances still sum to 0');

select * from finish();
rollback;
