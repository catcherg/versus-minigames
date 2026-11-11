-- Phase 3 round functions: context, start, record, finish, forfeit (ROADMAP §8, §9.6, task 3.4).
-- Written before 0004.
begin;
select plan(48);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'carol@example.com');
select public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice', null, 1);
select public.claim_profile('22222222-2222-2222-2222-222222222222', 'bob', null, 1);
select public.claim_profile('33333333-3333-3333-3333-333333333333', 'carol', null, 1);
insert into public.friendships (user_a, user_b, requested_by, status, accepted_at) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
   '11111111-1111-1111-1111-111111111111', 'accepted', now());

create temp table ids (name text primary key, m uuid) on commit drop;
create function pg_temp.m(p_name text) returns uuid language sql as $$ select m from ids where name = p_name $$;
create function pg_temp.challenge() returns uuid language sql as $$
  select public.create_challenge('11111111-1111-1111-1111-111111111111',
    '22222222-2222-2222-2222-222222222222', 'dev_tap', 50);
$$;
-- A player's row. alice = 'a', bob = 'b'.
create function pg_temp.seat(p_match uuid, p_who text) returns public.match_players language sql as $$
  select p from public.match_players p where p.match_id = p_match
    and p.user_id = case p_who when 'a' then '11111111-1111-1111-1111-111111111111'::uuid
                               else '22222222-2222-2222-2222-222222222222'::uuid end;
$$;

-- M: active. P: pending.
insert into ids select 'M', pg_temp.challenge();
select public.respond_challenge(pg_temp.m('M'), '22222222-2222-2222-2222-222222222222', true, 'seed-1', '{"windowMs": 5000}');
insert into ids select 'P', pg_temp.challenge();

-- ---- context
select results_eq(
  $$select c ->> 'game_id', c ->> 'match_status', c ->> 'player_status', c -> 'elapsed_ms', c -> 'state',
           c -> 'config' ->> 'windowMs', (c ->> 'next_seq')::int, (c ->> 'past_deadline')::boolean,
           c ? 'server_now' and c ? 'play_by' and c ? 'started_at' and c ? 'deadline_at' and c ? 'score'
    from public.match_player_context(pg_temp.m('M'), '11111111-1111-1111-1111-111111111111') c$$,
  $$values ('dev_tap'::text, 'active'::text, 'waiting'::text, 'null'::jsonb, 'null'::jsonb, '5000'::text, 0, false, true)$$,
  'the context before /start: waiting, no clock, the stored config');
select throws_ok($$select public.match_player_context(pg_temp.m('M'), '33333333-3333-3333-3333-333333333333')$$,
  'P0001', 'match_not_found', 'someone outside the match gets no context');
select is(public.match_player_context(pg_temp.m('P'), '11111111-1111-1111-1111-111111111111') -> 'player_status',
  'null'::jsonb, 'a pending match has a context with no player status');

-- ---- start
create temp table started on commit drop as
  select public.start_round(pg_temp.m('M'), '11111111-1111-1111-1111-111111111111', '{"taps": 0}', 10000, 3000) as c;
select results_eq(
  $$select c ->> 'player_status', (c ->> 'score')::int, (c ->> 'elapsed_ms')::int < 0, c -> 'state' from started$$,
  $$values ('playing'::text, 0, true, '{"taps": 0}'::jsonb)$$,
  'start_round: playing, score 0, and the clock has not reached zero yet');
select ok(
  (select (s).started_at - clock_timestamp() between interval '2 seconds' and interval '3 seconds'
   from pg_temp.seat(pg_temp.m('M'), 'a') s),
  'the round starts 3 s after /start');
select is((select (s).deadline_at - (s).started_at from pg_temp.seat(pg_temp.m('M'), 'a') s),
  interval '10 seconds', 'the deadline is the round length after the start');
select is((select (s).status from pg_temp.seat(pg_temp.m('M'), 'b') s), 'waiting', 'the other player is not started');

create temp table before_restart on commit drop as select s.* from pg_temp.seat(pg_temp.m('M'), 'a') s;
select lives_ok($$select public.start_round(pg_temp.m('M'), '11111111-1111-1111-1111-111111111111', '{"taps": 99}', 10000, 3000)$$,
  'a second start_round does not fail');
select results_eq(
  $$select started_at, deadline_at, state, score from pg_temp.seat(pg_temp.m('M'), 'a')$$,
  $$select started_at, deadline_at, state, score from before_restart$$,
  '… and restarts nothing: same clock, same state');

select throws_ok($$select public.start_round(pg_temp.m('P'), '11111111-1111-1111-1111-111111111111', '{}', 10000, 3000)$$,
  'P0001', 'match_not_active', 'a pending match cannot be started');
select throws_ok($$select public.start_round(pg_temp.m('M'), '33333333-3333-3333-3333-333333333333', '{}', 10000, 3000)$$,
  'P0001', 'match_not_found', 'someone outside the match cannot start');
select throws_ok($$select public.start_round(pg_temp.m('M'), '22222222-2222-2222-2222-222222222222', '{}', 200000, 3000)$$,
  'P0001', 'start_round: bad timing 200000 / 3000', 'a round longer than two minutes plus grace is refused');

update public.matches set play_by = clock_timestamp() - interval '1 second' where id = pg_temp.m('M');
select throws_ok($$select public.start_round(pg_temp.m('M'), '22222222-2222-2222-2222-222222222222', '{}', 10000, 3000)$$,
  'P0001', 'play_window_closed', 'a player who has not started cannot start after play_by');
select lives_ok($$select public.start_round(pg_temp.m('M'), '11111111-1111-1111-1111-111111111111', '{}', 10000, 3000)$$,
  'a player who started in time can still re-enter their round');
update public.matches set play_by = now() + interval '24 hours' where id = pg_temp.m('M');

-- ---- record
select is(public.record_action(pg_temp.m('M'), '11111111-1111-1111-1111-111111111111', 0,
  '{"type":"tap"}', '{"counted":true}', 120, '{"taps":1}', 1, false), true, 'record_action returns true');
select results_eq(
  $$select seq, action, outcome, elapsed_ms from public.match_actions where match_id = pg_temp.m('M')$$,
  $$values (0, '{"type":"tap"}'::jsonb, '{"counted":true}'::jsonb, 120)$$, 'the action is in the input log');
select results_eq(
  $$select next_seq, score, status, state from pg_temp.seat(pg_temp.m('M'), 'a')$$,
  $$values (1, 1, 'playing'::text, '{"taps":1}'::jsonb)$$, 'the player''s state, score and next seq moved on');

select throws_ok($$select public.record_action(pg_temp.m('M'), '11111111-1111-1111-1111-111111111111', 0, '{"type":"tap"}', '{}', 130, '{"taps":2}', 2, false)$$,
  'P0001', 'seq_conflict', 'a replayed seq is refused');
select throws_ok($$select public.record_action(pg_temp.m('M'), '11111111-1111-1111-1111-111111111111', 5, '{"type":"tap"}', '{}', 130, '{"taps":2}', 2, false)$$,
  'P0001', 'seq_conflict', 'a gap in seq is refused');
select results_eq(
  $$select (select count(*) from public.match_actions where match_id = pg_temp.m('M')), next_seq, score
    from pg_temp.seat(pg_temp.m('M'), 'a')$$,
  $$values (1::bigint, 1, 1)$$, 'the refused actions wrote nothing');
select throws_ok($$select public.record_action(pg_temp.m('M'), '22222222-2222-2222-2222-222222222222', 0, '{"type":"tap"}', '{}', 1, '{"taps":1}', 1, false)$$,
  'P0001', 'not_playing', 'a player who has not started cannot act');
select throws_ok($$select public.record_action(pg_temp.m('M'), '33333333-3333-3333-3333-333333333333', 0, '{"type":"tap"}', '{}', 1, '{"taps":1}', 1, false)$$,
  'P0001', 'match_not_found', 'someone outside the match cannot act');
select throws_ok($$select public.record_action(pg_temp.m('P'), '11111111-1111-1111-1111-111111111111', 0, '{"type":"tap"}', '{}', 1, '{"taps":1}', 1, false)$$,
  'P0001', 'match_not_active', 'nobody can act in a pending match');

update public.match_players set deadline_at = clock_timestamp() - interval '1 second'
  where match_id = pg_temp.m('M') and user_id = '11111111-1111-1111-1111-111111111111';
select throws_ok($$select public.record_action(pg_temp.m('M'), '11111111-1111-1111-1111-111111111111', 1, '{"type":"tap"}', '{}', 130, '{"taps":2}', 2, false)$$,
  'P0001', 'round_over', 'an action after the deadline is refused');
select is((select (s).next_seq from pg_temp.seat(pg_temp.m('M'), 'a') s), 1, '… and writes nothing');
update public.match_players set deadline_at = clock_timestamp() + interval '10 seconds'
  where match_id = pg_temp.m('M') and user_id = '11111111-1111-1111-1111-111111111111';

select is(public.record_action(pg_temp.m('M'), '11111111-1111-1111-1111-111111111111', 1,
  '{"type":"tap"}', '{"counted":true}', 200, '{"taps":2}', 2, true), true, 'the last action of a round is recorded');
select results_eq(
  $$select status, score, next_seq, finished_at is not null from pg_temp.seat(pg_temp.m('M'), 'a')$$,
  $$values ('finished'::text, 2, 2, true)$$, 'p_finished ends the round');
select throws_ok($$select public.record_action(pg_temp.m('M'), '11111111-1111-1111-1111-111111111111', 2, '{"type":"tap"}', '{}', 210, '{"taps":3}', 3, false)$$,
  'P0001', 'not_playing', 'a finished player cannot act');

-- ---- finish
select is(public.finish_round(pg_temp.m('M'), '22222222-2222-2222-2222-222222222222'), false,
  'finish_round does nothing for a player who has not started');
select public.start_round(pg_temp.m('M'), '22222222-2222-2222-2222-222222222222', '{"taps": 0}', 10000, 0);
select is(public.finish_round(pg_temp.m('M'), '22222222-2222-2222-2222-222222222222'), true,
  'finish_round ends a round in play');
select results_eq(
  $$select status, score, finished_at <= deadline_at from pg_temp.seat(pg_temp.m('M'), 'b')$$,
  $$values ('finished'::text, 0, true)$$, 'the score stands and the finish time is not after the deadline');
select is(public.finish_round(pg_temp.m('M'), '22222222-2222-2222-2222-222222222222'), false,
  'a second finish_round returns false');
select is(public.finish_round(pg_temp.m('M'), '33333333-3333-3333-3333-333333333333'), false,
  'finish_round does nothing for someone outside the match');

-- ---- forfeit. F: a second active match.
insert into ids select 'F', pg_temp.challenge();
select public.respond_challenge(pg_temp.m('F'), '22222222-2222-2222-2222-222222222222', true, 'seed-2', '{"windowMs": 5000}');
select is(public.forfeit_player(pg_temp.m('F'), '11111111-1111-1111-1111-111111111111'), true,
  'a player who has not started can forfeit');
select is((select (s).status from pg_temp.seat(pg_temp.m('F'), 'a') s), 'forfeited', '… and is marked forfeited');
select public.start_round(pg_temp.m('F'), '22222222-2222-2222-2222-222222222222', '{"taps": 0}', 10000, 0);
select is(public.forfeit_player(pg_temp.m('F'), '22222222-2222-2222-2222-222222222222'), true,
  'a player in a round can forfeit');
select is(public.forfeit_player(pg_temp.m('F'), '22222222-2222-2222-2222-222222222222'), false,
  'a second forfeit returns false');
select is(public.forfeit_player(pg_temp.m('M'), '11111111-1111-1111-1111-111111111111'), false,
  'a finished player cannot forfeit');
select is((select (s).status from pg_temp.seat(pg_temp.m('M'), 'a') s), 'finished', '… and stays finished');
select throws_ok($$select public.forfeit_player(pg_temp.m('P'), '11111111-1111-1111-1111-111111111111')$$,
  'P0001', 'match_not_active', 'a pending challenge is cancelled or declined, not forfeited');
select throws_ok($$select public.forfeit_player(pg_temp.m('M'), '33333333-3333-3333-3333-333333333333')$$,
  'P0001', 'match_not_found', 'someone outside the match cannot forfeit');

-- ---- settle context
select results_eq(
  $$select c ->> 'status', c ->> 'game_id', (c ->> 'stake')::int, c -> 'config' ->> 'windowMs',
           jsonb_array_length(c -> 'players')
    from public.settle_context(pg_temp.m('M')) c$$,
  $$values ('active'::text, 'dev_tap'::text, 50, '5000'::text, 2)$$, 'settle_context describes the match');
select results_eq(
  $$select p ->> 'status', p -> 'state', (p ->> 'score')::int, (p ->> 'rating')::int, (p ->> 'rated_games')::int
    from jsonb_array_elements(public.settle_context(pg_temp.m('M')) -> 'players') p
    order by p ->> 'user_id'$$,
  $$values ('finished'::text, '{"taps":2}'::jsonb, 2, 1200, 0), ('finished'::text, '{"taps": 0}'::jsonb, 0, 1200, 0)$$,
  'both players, with the starting rating when they have none yet');
insert into public.ratings (user_id, game_id, rating, rated_games)
  values ('11111111-1111-1111-1111-111111111111', 'dev_tap', 1310, 7);
select results_eq(
  $$select (p ->> 'rating')::int, (p ->> 'rated_games')::int
    from jsonb_array_elements(public.settle_context(pg_temp.m('M')) -> 'players') p
    where p ->> 'user_id' = '11111111-1111-1111-1111-111111111111'$$,
  $$values (1310, 7)$$, 'a stored rating is used');
select is(public.settle_context(gen_random_uuid()), null::jsonb, 'an unknown match has no settle context');

-- ---- after the match is over
select public.settle_match(pg_temp.m('M'), '11111111-1111-1111-1111-111111111111', '{"reason": "score"}', null);
select throws_ok($$select public.record_action(pg_temp.m('M'), '11111111-1111-1111-1111-111111111111', 2, '{"type":"tap"}', '{}', 210, '{"taps":3}', 3, false)$$,
  'P0001', 'match_not_active', 'nobody can act in a settled match');

-- ---- who may call what
select function_privs_are('public', 'record_action',
  array['uuid', 'uuid', 'integer', 'jsonb', 'jsonb', 'integer', 'jsonb', 'integer', 'boolean'],
  'service_role', array['EXECUTE'], 'service_role executes record_action');
select ok(
  not has_function_privilege('service_role', 'public.lock_stake(uuid, uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.stake_refund_entries(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.lock_stake(uuid, uuid)', 'execute'),
  'lock_stake and stake_refund_entries are internal: not even service_role can call them');

select * from finish();
rollback;
