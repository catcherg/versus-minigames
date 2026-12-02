-- Phase 3 challenge flow: create, decline, accept, cancel (ROADMAP §8, task 3.4). Written before 0004.
begin;
select plan(42);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'carol@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'dave@example.com');
select public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice', null, 1);
select public.claim_profile('22222222-2222-2222-2222-222222222222', 'bob', null, 1);
select public.claim_profile('33333333-3333-3333-3333-333333333333', 'carol', null, 1);
select public.claim_profile('44444444-4444-4444-4444-444444444444', 'dave', null, 1);
-- alice is friends with bob and with dave. carol has no friends.
insert into public.friendships (user_a, user_b, requested_by, status, accepted_at) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
   '11111111-1111-1111-1111-111111111111', 'accepted', now()),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444444',
   '11111111-1111-1111-1111-111111111111', 'accepted', now());

create function pg_temp.bal(p_username text) returns bigint language sql as $$
  select a.balance from public.accounts a join public.profiles p on p.id = a.user_id
  where p.username = p_username;
$$;
create function pg_temp.escrow(p_match uuid) returns bigint language sql as $$
  select balance from public.accounts where match_id = p_match;
$$;
-- Takes every coin a user has (to the house), so they cannot cover a stake.
create function pg_temp.drain(p_username text) returns bigint language sql as $$
  select public.post_txn('stake_lock', null, 'drain:' || p_username || ':' || pg_temp.bal(p_username),
    jsonb_build_array(
      jsonb_build_object('account_id', (select a.id from public.accounts a join public.profiles p on p.id = a.user_id where p.username = p_username), 'amount', -pg_temp.bal(p_username)),
      jsonb_build_object('account_id', (select id from public.accounts where kind = 'house'), 'amount', pg_temp.bal(p_username))));
$$;
-- Named match ids, so the assertions below can refer to them inside throws_ok strings.
create temp table ids (name text primary key, m uuid) on commit drop;
create function pg_temp.m(p_name text) returns uuid language sql as $$ select m from ids where name = p_name $$;

-- ---- create
insert into ids select 'm1', public.create_challenge('11111111-1111-1111-1111-111111111111',
  '22222222-2222-2222-2222-222222222222', 'dev_tap', 50);
select results_eq(
  $$select status, origin, rules_version, challenger_id, opponent_id, stake,
           abs(extract(epoch from (respond_by - (now() + interval '24 hours')))) < 1, play_by
    from public.matches where id = pg_temp.m('m1')$$,
  $$values ('pending'::text, 'challenge'::text, 1, '11111111-1111-1111-1111-111111111111'::uuid,
            '22222222-2222-2222-2222-222222222222'::uuid, 50, true, null::timestamptz)$$,
  'create_challenge makes a pending match that must be answered within 24 hours');
select is(pg_temp.bal('alice'), 950::bigint, 'the challenger''s stake is locked at once');
select is(pg_temp.escrow(pg_temp.m('m1')), 50::bigint, 'escrow holds the challenger''s stake');
select is((select count(*) from public.match_players where match_id = pg_temp.m('m1')), 0::bigint,
  'a pending match has no player rows');

-- ---- create: refusals
select throws_ok($$select public.create_challenge('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'trivia', 50)$$,
  'P0001', 'game_not_available', 'a disabled game cannot be challenged');
select throws_ok($$select public.create_challenge('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'nope', 50)$$,
  'P0001', 'game_not_available', 'an unknown game cannot be challenged');
select throws_ok($$select public.create_challenge('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'dev_tap', 5)$$,
  'P0001', 'invalid_stake', 'a stake below the minimum is refused');
select throws_ok($$select public.create_challenge('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'dev_tap', 505)$$,
  'P0001', 'invalid_stake', 'a stake above the maximum is refused');
select throws_ok($$select public.create_challenge('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'dev_tap', 12)$$,
  'P0001', 'invalid_stake', 'a stake that is not a multiple of 5 is refused');
select throws_ok($$select public.create_challenge('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'dev_tap', null)$$,
  'P0001', 'invalid_stake', 'a missing stake is refused');
select throws_ok($$select public.create_challenge('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 'dev_tap', 50)$$,
  'P0001', 'not_friends', 'challenges only go to friends');
select throws_ok($$select public.create_challenge('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111', 'dev_tap', 50)$$,
  'P0001', 'not_friends', 'nobody can challenge themselves');
select throws_ok($$select public.create_challenge('11111111-1111-1111-1111-111111111111', gen_random_uuid(), 'dev_tap', 50)$$,
  'P0001', 'user_not_found', 'an unknown opponent is refused');
select throws_ok($$select public.create_challenge('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'dev_tap', 50, 'quickmatch')$$,
  'P0001', 'create_challenge: bad origin quickmatch', 'a challenge cannot claim to be a quick match');
select pg_temp.drain('dave');
select throws_ok($$select public.create_challenge('44444444-4444-4444-4444-444444444444', '11111111-1111-1111-1111-111111111111', 'dev_tap', 50)$$,
  'P0001', 'insufficient_funds', 'a stake the challenger cannot cover is refused');
select is_empty($$select 1 from public.matches where challenger_id = '44444444-4444-4444-4444-444444444444'$$,
  '… and leaves no match row');
select is((select count(*) from public.accounts where kind = 'escrow'), 1::bigint, '… and no escrow account');
select is((select count(*) from public.matches), 1::bigint, 'none of the refused calls created a match');

-- ---- decline
select is(public.respond_challenge(pg_temp.m('m1'), '22222222-2222-2222-2222-222222222222', false), 'declined',
  'the opponent can decline');
select results_eq($$select status, responded_at is not null, settled_at from public.matches where id = pg_temp.m('m1')$$,
  $$values ('declined'::text, true, null::timestamptz)$$, 'the match is declined');
select is(pg_temp.bal('alice'), 1000::bigint, 'a decline returns the challenger''s stake');
select is(pg_temp.escrow(pg_temp.m('m1')), 0::bigint, '… and empties the escrow');
select throws_ok($$select public.respond_challenge(pg_temp.m('m1'), '22222222-2222-2222-2222-222222222222', true, 's', '{}')$$,
  'P0001', 'match_not_pending', 'a declined challenge cannot be answered again');

-- ---- accept
insert into ids select 'm2', public.create_challenge('11111111-1111-1111-1111-111111111111',
  '22222222-2222-2222-2222-222222222222', 'dev_tap', 50);
select throws_ok($$select public.respond_challenge(pg_temp.m('m2'), '11111111-1111-1111-1111-111111111111', true, 's', '{}')$$,
  'P0001', 'not_recipient', 'the challenger cannot answer their own challenge');
select throws_ok($$select public.respond_challenge(pg_temp.m('m2'), '33333333-3333-3333-3333-333333333333', true, 's', '{}')$$,
  'P0001', 'match_not_found', 'someone outside the match gets match_not_found');
select throws_ok($$select public.respond_challenge(pg_temp.m('m2'), '22222222-2222-2222-2222-222222222222', true)$$,
  'P0001', 'respond_challenge: accepting needs a seed and a config', 'accepting needs a seed and a config');
select is(public.respond_challenge(pg_temp.m('m2'), '22222222-2222-2222-2222-222222222222', true, 'seed-1', '{"windowMs": 5000}'),
  'active', 'the opponent can accept');
select results_eq(
  $$select status, responded_at is not null,
           abs(extract(epoch from (play_by - (now() + interval '24 hours')))) < 1
    from public.matches where id = pg_temp.m('m2')$$,
  $$values ('active'::text, true, true)$$, 'the match is active and must be played within 24 hours');
select results_eq($$select seed, config from public.match_secrets where match_id = pg_temp.m('m2')$$,
  $$values ('seed-1'::text, '{"windowMs": 5000}'::jsonb)$$, 'the seed and config are stored once for both players');
select results_eq($$select status, next_seq, score from public.match_players where match_id = pg_temp.m('m2')$$,
  $$values ('waiting'::text, 0, null::int), ('waiting'::text, 0, null::int)$$, 'both players are waiting');
select results_eq($$select pg_temp.bal('alice'), pg_temp.bal('bob'), pg_temp.escrow(pg_temp.m('m2'))$$,
  $$values (950::bigint, 950::bigint, 100::bigint)$$, 'both stakes are in escrow before anyone can play');

-- ---- accept without the coins
insert into ids select 'm3', public.create_challenge('11111111-1111-1111-1111-111111111111',
  '22222222-2222-2222-2222-222222222222', 'dev_tap', 50);
select pg_temp.drain('bob');
select throws_ok($$select public.respond_challenge(pg_temp.m('m3'), '22222222-2222-2222-2222-222222222222', true, 's', '{}')$$,
  'P0001', 'insufficient_funds', 'accepting needs the stake');
select results_eq(
  $$select status, pg_temp.escrow(id), (select count(*) from public.match_secrets s where s.match_id = id),
           (select count(*) from public.match_players p where p.match_id = id)
    from public.matches where id = pg_temp.m('m3')$$,
  $$values ('pending'::text, 50::bigint, 0::bigint, 0::bigint)$$,
  'a failed accept leaves the challenge pending with only the challenger''s stake');

-- ---- too late
update public.matches set respond_by = now() - interval '1 second' where id = pg_temp.m('m3');
select throws_ok($$select public.respond_challenge(pg_temp.m('m3'), '22222222-2222-2222-2222-222222222222', true, 's', '{}')$$,
  'P0001', 'challenge_expired', 'a challenge cannot be accepted after respond_by');
update public.matches set respond_by = now() + interval '1 hour' where id = pg_temp.m('m3');

-- ---- cancel
select throws_ok($$select public.cancel_challenge(pg_temp.m('m3'), '22222222-2222-2222-2222-222222222222')$$,
  'P0001', 'not_challenger', 'only the challenger can cancel');
select throws_ok($$select public.cancel_challenge(pg_temp.m('m3'), '33333333-3333-3333-3333-333333333333')$$,
  'P0001', 'match_not_found', 'someone outside the match gets match_not_found');
select is(public.cancel_challenge(pg_temp.m('m3'), '11111111-1111-1111-1111-111111111111'), true,
  'the challenger can cancel a pending challenge');
select results_eq($$select status, pg_temp.escrow(id), pg_temp.bal('alice') from public.matches where id = pg_temp.m('m3')$$,
  $$values ('cancelled'::text, 0::bigint, 950::bigint)$$, 'a cancel returns the stake');
select throws_ok($$select public.cancel_challenge(pg_temp.m('m3'), '11111111-1111-1111-1111-111111111111')$$,
  'P0001', 'match_not_pending', 'a cancelled challenge cannot be cancelled again');
select throws_ok($$select public.cancel_challenge(pg_temp.m('m2'), '11111111-1111-1111-1111-111111111111')$$,
  'P0001', 'match_not_pending', 'an accepted challenge cannot be cancelled');
select is(pg_temp.escrow(pg_temp.m('m2')), 100::bigint, '… and its escrow is untouched');

select is(public.ledger_invariant(), 0::bigint, 'the ledger sums to zero');

select * from finish();
rollback;
