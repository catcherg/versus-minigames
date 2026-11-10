begin;
select plan(20);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com');
select public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice');
select public.claim_profile('22222222-2222-2222-2222-222222222222', 'bob');

-- alice, as the phone sees the database
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select is((select count(*) from public.accounts), 1::bigint, 'alice sees one account');
select is((select user_id from public.accounts), '11111111-1111-1111-1111-111111111111'::uuid, 'and it is her own');
select is((select count(*) from public.accounts where user_id = '22222222-2222-2222-2222-222222222222'), 0::bigint, 'she cannot read bob''s account');
select is((select count(*) from public.accounts where kind in ('mint', 'house')), 0::bigint, 'she cannot read the mint or the house');
select is((select count(*) from public.ledger_entries), 1::bigint, 'she sees only her own entry');
select is((select sum(amount) from public.ledger_entries), 1000::numeric, 'which is her grant');
select is((select count(*) from public.ledger_txns), 1::bigint, 'she sees only her own txn');

select throws_ok($$insert into public.accounts (kind, user_id) values ('user', '11111111-1111-1111-1111-111111111111')$$, '42501', null, 'clients cannot insert accounts');
select throws_ok($$update public.accounts set balance = 999999$$, '42501', null, 'clients cannot update a balance');
select throws_ok($$delete from public.accounts$$, '42501', null, 'clients cannot delete accounts');
select throws_ok($$insert into public.ledger_txns (kind, idempotency_key) values ('grant', 'x')$$, '42501', null, 'clients cannot insert txns');
select throws_ok($$insert into public.ledger_entries (txn_id, account_id, amount) values (1, 1, 5)$$, '42501', null, 'clients cannot insert entries');
select throws_ok($$select public.post_txn('grant', null, 'x', '[]'::jsonb)$$, '42501', null, 'clients cannot execute post_txn');
select throws_ok($$select public.open_user_account('11111111-1111-1111-1111-111111111111')$$, '42501', null, 'clients cannot execute open_user_account');
select throws_ok($$select public.claim_refill('11111111-1111-1111-1111-111111111111')$$, '42501', null, 'clients cannot execute claim_refill');
select throws_ok($$select public.ledger_invariant()$$, '42501', null, 'clients cannot execute ledger_invariant');
reset role;

-- signed-out callers get nothing
set local role anon;
select throws_ok($$select count(*) from public.accounts$$, '42501', null, 'anon cannot read accounts');
reset role;

-- the api's role can read and call functions, but cannot write the tables directly (D1)
set local role service_role;
select throws_ok($$update public.accounts set balance = 999999$$, '42501', null, 'service_role cannot update a balance');
select throws_ok($$insert into public.ledger_txns (kind, idempotency_key) values ('grant', 'x')$$, '42501', null, 'service_role cannot insert txns');
select is(public.ledger_invariant(), 0::bigint, 'service_role can execute ledger_invariant');
reset role;

select * from finish();
rollback;
