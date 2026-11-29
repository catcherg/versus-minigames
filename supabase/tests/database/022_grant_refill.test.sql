begin;
select plan(16);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'dave@example.com'); -- dave never claims a profile

create function pg_temp.balance(p_user uuid) returns bigint
language sql as $$ select balance from public.accounts where user_id = p_user $$;

-- Moves coins from a user to the house, the way a lost stake will in Phase 3.
create function pg_temp.spend(p_user uuid, p_amount bigint, p_key text) returns bigint
language sql as $$
  select public.post_txn('stake_lock', null, p_key, jsonb_build_array(
    jsonb_build_object('account_id', (select id from public.accounts where user_id = p_user), 'amount', -p_amount),
    jsonb_build_object('account_id', (select id from public.accounts where kind = 'house'), 'amount', p_amount)));
$$;

-- 1–5: the starter grant, once.
select is((public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice', null, 1)).rules_accepted_version, 1, 'claim records the accepted rules version');
select is(pg_temp.balance('11111111-1111-1111-1111-111111111111'), 1000::bigint, 'a claimed profile has 1,000 coins');
select is((select count(*) from public.ledger_txns where idempotency_key = 'grant:11111111-1111-1111-1111-111111111111'), 1::bigint, 'one grant txn');
select lives_ok($$select public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice', null, 1)$$, 'a retried claim is fine');
select lives_ok($$select public.open_user_account('11111111-1111-1111-1111-111111111111')$$, 'open_user_account is idempotent');
select is(pg_temp.balance('11111111-1111-1111-1111-111111111111'), 1000::bigint, 'still 1,000 after the repeats');

-- 7–8: the threshold. 50 is not below 50.
select throws_ok($$select public.claim_refill('11111111-1111-1111-1111-111111111111')$$, 'P0001', 'refill_not_needed', 'no refill at 1,000');
select pg_temp.spend('11111111-1111-1111-1111-111111111111', 950, 's1');
select throws_ok($$select public.claim_refill('11111111-1111-1111-1111-111111111111')$$, 'P0001', 'refill_not_needed', 'no refill at exactly 50');

-- 9–10: at 49 the refill adds 500.
select pg_temp.spend('11111111-1111-1111-1111-111111111111', 1, 's2');
select is((public.claim_refill('11111111-1111-1111-1111-111111111111')) ->> 'balance', '549', 'refill at 49 returns the new balance');
select is(pg_temp.balance('11111111-1111-1111-1111-111111111111'), 549::bigint, 'balance is 549');

-- 11–13: the cooldown, with the 24 h boundary.
select pg_temp.spend('11111111-1111-1111-1111-111111111111', 509, 's3');
select throws_ok($$select public.claim_refill('11111111-1111-1111-1111-111111111111')$$, 'P0001', 'refill_cooldown', 'no second refill right away');
select throws_ok(
  $$select public.claim_refill('11111111-1111-1111-1111-111111111111', now() + interval '23 hours 59 minutes')$$,
  'P0001', 'refill_cooldown', 'no second refill after 23 h 59 min');
select is(
  (public.claim_refill('11111111-1111-1111-1111-111111111111', now() + interval '24 hours')) ->> 'balance',
  '540', 'a second refill is allowed after 24 h');

-- 14: a user with no account.
select throws_ok($$select public.claim_refill('44444444-4444-4444-4444-444444444444')$$, 'P0001', 'profile_required', 'no account, no refill');

-- 15–16: bookkeeping.
select is((select count(*) from public.ledger_txns where kind = 'refill'), 2::bigint, 'two refill txns');
select is(public.ledger_invariant(), 0::bigint, 'ledger_invariant() = 0');

select * from finish();
rollback;
