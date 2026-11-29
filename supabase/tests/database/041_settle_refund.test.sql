-- Phase 3 money functions: lock, settle, refund (ROADMAP §8, task 3.4). Written before 0004.
begin;
select plan(48);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com');
select public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice', null, 1);
select public.claim_profile('22222222-2222-2222-2222-222222222222', 'bob', null, 1);
insert into public.friendships (user_a, user_b, requested_by, status, accepted_at) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
   '11111111-1111-1111-1111-111111111111', 'accepted', now());

-- Helpers. alice = challenger, bob = opponent.
create function pg_temp.bal(p_username text) returns bigint language sql as $$
  select a.balance from public.accounts a join public.profiles p on p.id = a.user_id
  where p.username = p_username;
$$;
create function pg_temp.house() returns bigint language sql as $$
  select balance from public.accounts where kind = 'house';
$$;
create function pg_temp.escrow(p_match uuid) returns bigint language sql as $$
  select balance from public.accounts where match_id = p_match;
$$;
-- An active match with both stakes locked.
create function pg_temp.active_match(p_stake int) returns uuid language plpgsql as $$
declare v uuid;
begin
  v := public.create_challenge('11111111-1111-1111-1111-111111111111',
        '22222222-2222-2222-2222-222222222222', 'dev_tap', p_stake);
  perform public.respond_challenge(v, '22222222-2222-2222-2222-222222222222', true, 'seed', '{}'::jsonb);
  return v;
end;
$$;
-- Sets both players' status and score directly (the test runner owns the tables).
create function pg_temp.seats(p_match uuid, p_a_status text, p_a_score int, p_b_status text, p_b_score int)
returns void language sql as $$
  update public.match_players set status = p_a_status, score = p_a_score
   where match_id = p_match and user_id = '11111111-1111-1111-1111-111111111111';
  update public.match_players set status = p_b_status, score = p_b_score
   where match_id = p_match and user_id = '22222222-2222-2222-2222-222222222222';
$$;

-- ---- lock: 1–6
create temp table t on commit drop as select pg_temp.active_match(50) as m;
select is(pg_temp.bal('alice'), 950::bigint, 'the challenger''s stake left their wallet');
select is(pg_temp.bal('bob'), 950::bigint, 'the opponent''s stake left their wallet');
select is(pg_temp.escrow((select m from t)), 100::bigint, 'escrow holds both stakes');
select is((select count(*) from public.ledger_txns where match_id = (select m from t) and kind = 'stake_lock'),
  2::bigint, 'one stake_lock transaction per player');
select lives_ok($$select public.lock_stake((select m from t), '11111111-1111-1111-1111-111111111111')$$,
  'locking the same stake again does not fail');
select is(pg_temp.bal('alice'), 950::bigint, '… and moves nothing');

-- ---- settle with a winner: 7–17
select throws_ok($$select public.settle_match((select m from t), '11111111-1111-1111-1111-111111111111', '{}', null)$$,
  null, null, 'cannot settle while both are still waiting');
select pg_temp.seats((select m from t), 'finished', 9, 'finished', 7);
select throws_ok($$select public.settle_match((select m from t), '22222222-2222-2222-2222-222222222222', '{}', null)$$,
  null, null, 'the lower score cannot be the winner');
select throws_ok($$select public.settle_match((select m from t), null, '{}', null)$$,
  null, null, 'different scores cannot be a draw');
select is(pg_temp.escrow((select m from t)), 100::bigint, 'a refused settle moves nothing');
select is(public.settle_match((select m from t), '11111111-1111-1111-1111-111111111111',
  '{"scores": {}, "reason": "score"}', null), true, 'settle returns true');
select is(pg_temp.bal('alice'), 1040::bigint, 'the winner nets +40 on a 50 stake');
select is(pg_temp.bal('bob'), 950::bigint, 'the loser nets −50');
select is(pg_temp.house(), 10::bigint, 'the house gets floor(100 × 10%) = 10');
select is(pg_temp.escrow((select m from t)), 0::bigint, 'escrow is empty');
select results_eq(
  $$select status, winner_id, (result ->> 'pot')::int, (result ->> 'fee')::int,
           (result ->> 'winner_receives')::int, result ->> 'reason', settled_at is not null
    from public.matches where id = (select m from t)$$,
  $$values ('settled'::text, '11111111-1111-1111-1111-111111111111'::uuid, 100, 10, 90, 'score'::text, true)$$,
  'the match row records the outcome');
select is(public.ledger_invariant(), 0::bigint, 'the ledger still sums to zero');

-- ---- double settle: 18–20
select is(public.settle_match((select m from t), '11111111-1111-1111-1111-111111111111', '{}', null),
  false, 'a second settle returns false');
select is(pg_temp.bal('alice'), 1040::bigint, '… and pays nothing');
select is((select count(*) from public.ledger_txns where match_id = (select m from t) and kind = 'settle'),
  1::bigint, 'one settle transaction exists');

-- ---- fee rounding at the smallest stake: 21–22
create temp table t10 on commit drop as select pg_temp.active_match(10) as m;
select pg_temp.seats((select m from t10), 'finished', 1, 'finished', 2);
select public.settle_match((select m from t10), '22222222-2222-2222-2222-222222222222', '{}', null);
select is(pg_temp.bal('bob'), 958::bigint, 'stake 10: the winner receives 18');
select is(pg_temp.house(), 12::bigint, 'stake 10: fee 2');

-- ---- draw: 23–27
create temp table td on commit drop as select pg_temp.active_match(50) as m;
select pg_temp.seats((select m from td), 'finished', 5, 'finished', 5);
select is((select count(*) from public.match_players where match_id = (select m from td) and score = 5),
  2::bigint, 'fixture: both players finished on 5');
select is(public.settle_match((select m from td), null, '{"reason": "draw"}', null), true, 'a draw settles');
select results_eq($$select pg_temp.bal('alice'), pg_temp.bal('bob'), pg_temp.house()$$,
  $$values (1030::bigint, 958::bigint, 12::bigint)$$, 'a draw refunds both stakes in full, no fee');
select results_eq($$select status, winner_id, (result ->> 'fee')::int from public.matches where id = (select m from td)$$,
  $$values ('settled'::text, null::uuid, 0)$$, 'settled with no winner is a draw');
select is((select kind from public.ledger_txns where idempotency_key = 'settle:' || (select m from td)),
  'refund', 'a draw is booked as a refund');

-- ---- tiebreak winner with equal scores: 28
create temp table tt on commit drop as select pg_temp.active_match(50) as m;
select pg_temp.seats((select m from tt), 'finished', 5, 'finished', 5);
select is(public.settle_match((select m from tt), '22222222-2222-2222-2222-222222222222',
  '{"reason": "tiebreak"}', null), true, 'equal scores may settle with a tiebreak winner');

-- ---- forfeits: 29–34
create temp table tf on commit drop as select pg_temp.active_match(50) as m;
select pg_temp.seats((select m from tf), 'waiting', null, 'forfeited', null);
select throws_ok($$select public.settle_match((select m from tf), '22222222-2222-2222-2222-222222222222', '{}', null)$$,
  null, null, 'a player who forfeited cannot win');
select is(public.settle_match((select m from tf), '11111111-1111-1111-1111-111111111111',
  '{"reason": "forfeit"}', null), true, 'the other player wins a forfeit without having played');
create temp table tv on commit drop as select pg_temp.active_match(50) as m;
select pg_temp.seats((select m from tv), 'forfeited', null, 'forfeited', null);
select throws_ok($$select public.settle_match((select m from tv), null, '{}', null)$$,
  null, null, 'both forfeited is not a draw');
select is(public.refund_match((select m from tv), 'void'), true, 'both forfeited: void');
select results_eq($$select status, (select balance from public.accounts where match_id = (select m from tv))
                    from public.matches where id = (select m from tv)$$,
  $$values ('void'::text, 0::bigint)$$, 'void empties the escrow');
select is(public.refund_match((select m from tv), 'void'), false, 'a second void returns false');

-- ---- settle on the wrong status: 35–37
create temp table tp on commit drop as
  select public.create_challenge('11111111-1111-1111-1111-111111111111',
    '22222222-2222-2222-2222-222222222222', 'dev_tap', 50) as m;
select throws_ok($$select public.settle_match((select m from tp), '11111111-1111-1111-1111-111111111111', '{}', null)$$,
  'P0001', 'match_not_active', 'a pending match cannot be settled');
select throws_ok($$select public.settle_match(gen_random_uuid(), null, '{}', null)$$,
  'P0001', 'match_not_found', 'an unknown match cannot be settled');
select throws_ok($$select public.refund_match((select m from tp), 'void')$$,
  'P0001', 'match_not_active', 'a pending match is cancelled, declined or expired, never voided');

-- ---- refund of a pending challenge: 38–40
select is(public.refund_match((select m from tp), 'expired'), true, 'an expired challenge is refunded');
select is(pg_temp.escrow((select m from tp)), 0::bigint, 'the challenger''s stake came back');
select is(public.refund_match((select m from tt), 'cancelled'), false,
  'a settled match is already closed: refund returns false');

-- ---- ratings: 41–47
create temp table tr on commit drop as select pg_temp.active_match(50) as m;
select pg_temp.seats((select m from tr), 'finished', 9, 'finished', 7);
select throws_ok($$select public.settle_match((select m from tr), '11111111-1111-1111-1111-111111111111', '{}',
  '[{"user_id": "11111111-1111-1111-1111-111111111111", "before": 1300, "after": 1320},
    {"user_id": "22222222-2222-2222-2222-222222222222", "before": 1200, "after": 1180}]')$$,
  'P0001', 'rating_stale', 'a rating that changed since it was read stops the settle');
select is((select status from public.matches where id = (select m from tr)), 'active', '… and nothing was written');
select throws_ok($$select public.settle_match((select m from tr), '11111111-1111-1111-1111-111111111111', '{}',
  '[{"user_id": "11111111-1111-1111-1111-111111111111", "before": 1200, "after": 1220}]')$$,
  'P0001', 'settle_match: ratings must name both players once', 'ratings for only one player are refused');
select throws_ok($$select public.settle_match((select m from tr), '11111111-1111-1111-1111-111111111111', '{}',
  '[{"user_id": "11111111-1111-1111-1111-111111111111", "before": 1200, "after": 1220},
    {"user_id": "11111111-1111-1111-1111-111111111111", "before": 1220, "after": 1240}]')$$,
  'P0001', 'settle_match: ratings must name both players once', 'two rating changes for one player are refused');
select is(public.settle_match((select m from tr), '11111111-1111-1111-1111-111111111111', '{}',
  '[{"user_id": "11111111-1111-1111-1111-111111111111", "before": 1200, "after": 1220},
    {"user_id": "22222222-2222-2222-2222-222222222222", "before": 1200, "after": 1180}]'), true,
  'settle with ratings');
select results_eq(
  $$select p.username, r.rating, r.rated_games from public.ratings r
    join public.profiles p on p.id = r.user_id where r.game_id = 'dev_tap' order by p.username$$,
  $$values ('alice'::text, 1220, 1), ('bob'::text, 1180, 1)$$, 'ratings and game counts are updated');
select results_eq(
  $$select rating_before, rating_after from public.match_players where match_id = (select m from tr)
    order by rating_after desc$$,
  $$values (1200, 1220), (1200, 1180)$$, 'the match keeps both players'' rating change');

-- ---- 48
select is(public.ledger_invariant(), 0::bigint, 'after everything, the ledger sums to zero');

select * from finish();
rollback;
