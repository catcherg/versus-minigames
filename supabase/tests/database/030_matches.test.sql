begin;
select plan(46);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'carol@example.com');
select public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice');
select public.claim_profile('22222222-2222-2222-2222-222222222222', 'bob');
select public.claim_profile('33333333-3333-3333-3333-333333333333', 'carol');
select public.open_user_account(id) from public.profiles;
insert into public.friendships (user_a, user_b, requested_by, status, accepted_at) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
   '11111111-1111-1111-1111-111111111111', 'accepted', now());

create function pg_temp.bal(p_user text) returns bigint language sql as
  $$select balance from public.accounts where user_id = p_user::uuid$$;
create function pg_temp.escrow(p_match text) returns bigint language sql as
  $$select balance from public.accounts where match_id = p_match::uuid$$;
-- Plays a whole round for one player: start, then one finishing action with the given score.
create function pg_temp.play(p_match text, p_user text, p_score int) returns boolean language sql as $$
  select public.start_match(p_match::uuid, p_user::uuid, 5000, '{}'::jsonb) is not null
     and public.apply_action(p_match::uuid, p_user::uuid, 0, '{}'::jsonb, p_score, true)
$$;

-- 1–3: privileges
select ok(not has_function_privilege('authenticated', 'public.settle_match(uuid, uuid, jsonb)', 'execute'), 'authenticated cannot execute settle_match');
select ok(not has_function_privilege('authenticated', 'public.lock_stake(uuid, uuid)', 'execute'), 'authenticated cannot execute lock_stake');
select ok(not has_table_privilege('service_role', 'public.matches', 'update')
      and not has_table_privilege('service_role', 'public.match_players', 'update'),
      'service_role cannot write matches or match_players directly');

-- 4–10: create_challenge validation
select throws_ok($$select public.create_challenge('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'dev_tap', 52)$$, 'P0001', 'invalid_stake', 'stake must be a multiple of 5');
select throws_ok($$select public.create_challenge('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'dev_tap', 5)$$, 'P0001', 'invalid_stake', 'stake below 10');
select throws_ok($$select public.create_challenge('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'dev_tap', 505)$$, 'P0001', 'invalid_stake', 'stake above 500');
select throws_ok($$select public.create_challenge('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 'dev_tap', 50)$$, 'P0001', 'not_friends', 'only friends can be challenged');
select throws_ok($$select public.create_challenge('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'darts', 50)$$, 'P0001', 'game_not_available', 'unknown or disabled game');
select set_config('t.big1', public.create_challenge('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'dev_tap', 500)::text, true);
select set_config('t.big2', public.create_challenge('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'dev_tap', 500)::text, true);
select throws_ok($$select public.create_challenge('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'dev_tap', 10)$$, 'P0001', 'insufficient_funds', 'cannot stake more than the balance');
select is((select count(*)::int from public.matches), 2, 'a rejected challenge leaves no match row');

-- 11–12: cancel-style refund
select ok(public.refund_match(current_setting('t.big1')::uuid, 'cancelled') and public.refund_match(current_setting('t.big2')::uuid, 'cancelled'), 'refund_match refunds a pending match');
select is(pg_temp.bal('11111111-1111-1111-1111-111111111111'), 1000::bigint, 'the challenger gets the stake back');

-- 13–20: challenge → accept
select set_config('t.m', public.create_challenge('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'dev_tap', 50)::text, true);
select is(pg_temp.bal('11111111-1111-1111-1111-111111111111'), 950::bigint, 'creating a challenge locks the challenger''s stake');
select is(pg_temp.escrow(current_setting('t.m')), 50::bigint, 'the stake sits in the match escrow');
select throws_ok($$select public.respond_challenge(current_setting('t.m')::uuid, '11111111-1111-1111-1111-111111111111', true)$$, 'P0001', 'not_recipient', 'the challenger cannot accept their own challenge');
select throws_ok($$select public.respond_challenge(current_setting('t.m')::uuid, '33333333-3333-3333-3333-333333333333', true)$$, 'P0001', 'match_not_found', 'an outsider cannot respond');
select throws_ok($$select public.start_match(current_setting('t.m')::uuid, '11111111-1111-1111-1111-111111111111', 5000, '{}'::jsonb)$$, 'P0001', 'match_not_active', 'nobody plays before both stakes are locked');
select is(public.respond_challenge(current_setting('t.m')::uuid, '22222222-2222-2222-2222-222222222222', true), 'active', 'accepting makes the match active');
select is(pg_temp.bal('22222222-2222-2222-2222-222222222222') || '/' || pg_temp.escrow(current_setting('t.m')), '950/100', 'both stakes are in escrow');
select throws_ok($$select public.respond_challenge(current_setting('t.m')::uuid, '22222222-2222-2222-2222-222222222222', true)$$, 'P0001', 'match_not_pending', 'a challenge is answered once');

-- 21–26: play
select throws_ok($$select public.settle_match(current_setting('t.m')::uuid, '11111111-1111-1111-1111-111111111111', '{}'::jsonb)$$, 'P0001', 'match_not_finished', 'cannot settle before both players finish');
select is(public.start_match(current_setting('t.m')::uuid, '11111111-1111-1111-1111-111111111111', 5000, '{"taps":0}'::jsonb) ->> 'player_status', 'playing', 'start puts the player on the clock');
select ok(not public.apply_action(current_setting('t.m')::uuid, '11111111-1111-1111-1111-111111111111', 3, '{}'::jsonb, 9, false), 'an action with the wrong seq is not applied');
select ok(public.apply_action(current_setting('t.m')::uuid, '11111111-1111-1111-1111-111111111111', 0, '{"taps":1}'::jsonb, 1, false), 'an action with the next seq is applied');
select ok(public.apply_action(current_setting('t.m')::uuid, '11111111-1111-1111-1111-111111111111', 1, '{"taps":1}'::jsonb, 12, true), 'the finishing action is applied');
select ok(not public.apply_action(current_setting('t.m')::uuid, '11111111-1111-1111-1111-111111111111', 2, '{}'::jsonb, 99, false), 'a finished player cannot act again');
select pg_temp.play(current_setting('t.m'), '22222222-2222-2222-2222-222222222222', 7);

-- 27–34: settle with a winner: +40 / −50 / house +10
select ok(public.settle_match(current_setting('t.m')::uuid, '11111111-1111-1111-1111-111111111111', '{"scores":{}}'::jsonb), 'settle_match settles an active, finished match');
select is(pg_temp.bal('11111111-1111-1111-1111-111111111111'), 1040::bigint, 'winner: 950 + (100 − 10) = 1,040 (net +40)');
select is(pg_temp.bal('22222222-2222-2222-2222-222222222222'), 950::bigint, 'loser: net −50');
select is((select balance from public.accounts where kind = 'house'), 10::bigint, 'house fee is floor(100 × 10%) = 10');
select is(pg_temp.escrow(current_setting('t.m')), 0::bigint, 'escrow is empty');
select results_eq($$select status, winner_id, (result ->> 'fee')::int from public.matches where id = current_setting('t.m')::uuid$$,
  $$values ('settled', '11111111-1111-1111-1111-111111111111'::uuid, 10)$$, 'the match row records the winner and fee');
select ok(not public.settle_match(current_setting('t.m')::uuid, '22222222-2222-2222-2222-222222222222', '{}'::jsonb), 'settling twice is a no-op');
select is(pg_temp.bal('11111111-1111-1111-1111-111111111111') || '/' || pg_temp.bal('22222222-2222-2222-2222-222222222222') || '/' || (select balance from public.accounts where kind = 'house'),
  '1040/950/10', '…and moves no coins');

-- 35–38: draw refunds both in full with no fee
select set_config('t.d', public.create_challenge('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'dev_tap', 100)::text, true);
select public.respond_challenge(current_setting('t.d')::uuid, '11111111-1111-1111-1111-111111111111', true);
select pg_temp.play(current_setting('t.d'), '11111111-1111-1111-1111-111111111111', 5);
select pg_temp.play(current_setting('t.d'), '22222222-2222-2222-2222-222222222222', 5);
select is(pg_temp.escrow(current_setting('t.d')), 200::bigint, 'draw match: 200 in escrow');
select ok(public.settle_match(current_setting('t.d')::uuid, null, '{}'::jsonb), 'a draw settles with no winner');
select is(pg_temp.bal('11111111-1111-1111-1111-111111111111') || '/' || pg_temp.bal('22222222-2222-2222-2222-222222222222') || '/' || (select balance from public.accounts where kind = 'house'),
  '1040/950/10', 'a draw refunds both stakes and charges no fee');
select ok(not public.refund_match(current_setting('t.d')::uuid, 'void'), 'refund_match on a settled match is a no-op');

-- 39–42: decline refunds the challenger
select set_config('t.x', public.create_challenge('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'dev_tap', 10)::text, true);
select is(public.respond_challenge(current_setting('t.x')::uuid, '22222222-2222-2222-2222-222222222222', false), 'declined', 'declining returns declined');
select is(pg_temp.bal('11111111-1111-1111-1111-111111111111'), 1040::bigint, 'declining refunds the challenger');
select is((select status from public.matches where id = current_setting('t.x')::uuid), 'declined', 'the match is declined');
select throws_ok($$select public.settle_match(current_setting('t.x')::uuid, null, '{}'::jsonb)$$, 'P0001', 'match_not_active', 'a declined match cannot be settled');

-- 43–45: RLS
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
select is((select count(*)::int from public.matches), 0, 'an outsider sees no matches');
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select is((select count(*)::int from public.matches), 5, 'a participant sees their matches');
select throws_ok($$select * from public.match_players$$, '42501', null, 'clients cannot read match_players');
reset role;

-- 46
select is(public.ledger_invariant(), 0::bigint, 'all balances still sum to 0');

select * from finish();
rollback;
