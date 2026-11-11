-- The match view: what one participant may see. The opponent's score stays hidden in async mode
-- until the viewer has finished or forfeited, or the match is over (ROADMAP §3.11, task 3.3).
begin;
select plan(19);

-- Fixtures as postgres. M: alice (challenger) vs bob, active, async, both playing, 7 against 4.
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'carol@example.com');
insert into public.profiles (id, username, display_name) values
  ('11111111-1111-1111-1111-111111111111', 'alice', 'Alice'),
  ('22222222-2222-2222-2222-222222222222', 'bob', 'Bob'),
  ('33333333-3333-3333-3333-333333333333', 'carol', 'Carol');
insert into public.matches (id, game_id, origin, status, challenger_id, opponent_id, stake, rules_version, respond_by, play_by)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'dev_tap', 'challenge', 'active',
          '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 50, 1,
          now() + interval '1 day', now() + interval '1 day');
insert into public.match_secrets (match_id, seed, config) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'seed-1', '{"windowMs": 5000}');
insert into public.match_players (match_id, user_id, status, started_at, deadline_at, state, score) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'playing', now(), now() + interval '10 seconds', '{"taps": 7, "lastTapMs": 900}', 7),
  ('aaaaaaaa-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'playing', now(), now() + interval '10 seconds', '{"taps": 4, "lastTapMs": 700}', 4);

select is(public.match_view_for('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111') -> 'me' ->> 'score',
  '7', 'a player sees their own score');
select is(public.match_view_for('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111') -> 'opponent' -> 'score',
  'null'::jsonb, 'the opponent''s score is hidden while the caller is playing');
select ok(public.match_view_for('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111')::text !~ '"(state|seed|config)"',
  'the view never carries state, seed or config');

update public.match_players set status = 'finished', finished_at = now()
  where match_id = 'aaaaaaaa-0000-0000-0000-000000000001' and user_id = '11111111-1111-1111-1111-111111111111';
select is(public.match_view_for('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111') -> 'opponent' ->> 'score',
  '4', 'a finished player sees the opponent''s score');
select is(public.match_view_for('aaaaaaaa-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222') -> 'opponent' -> 'score',
  'null'::jsonb, 'the player who is still playing does not see the finished player''s score');

update public.match_players set status = 'forfeited'
  where match_id = 'aaaaaaaa-0000-0000-0000-000000000001' and user_id = '22222222-2222-2222-2222-222222222222';
select is(public.match_view_for('aaaaaaaa-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222') -> 'opponent' ->> 'score',
  '7', 'a player who forfeited sees the opponent''s score');

update public.match_players set status = 'playing', finished_at = null
  where match_id = 'aaaaaaaa-0000-0000-0000-000000000001';
update public.matches set play_mode = 'live' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select is(public.match_view_for('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111') -> 'opponent' ->> 'score',
  '4', 'live mode shows the opponent''s score while both are playing');

update public.matches set play_mode = 'async', status = 'settled', settled_at = now()
  where id = 'aaaaaaaa-0000-0000-0000-000000000001';
select is(
  array[
    public.match_view_for('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111') -> 'opponent' ->> 'score',
    public.match_view_for('aaaaaaaa-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222') -> 'opponent' ->> 'score'],
  array['4', '7'], 'a settled match shows both scores to both players');

select throws_ok($$select public.match_view_for('aaaaaaaa-0000-0000-0000-000000000001', '33333333-3333-3333-3333-333333333333')$$,
  'P0001', 'match_not_found', 'a non-participant gets match_not_found');
select throws_ok($$select public.match_view_for('99999999-9999-9999-9999-999999999999', '11111111-1111-1111-1111-111111111111')$$,
  'P0001', 'match_not_found', 'and so does an unknown match id');

-- A pending match has no match_players rows yet.
insert into public.matches (id, game_id, origin, status, challenger_id, opponent_id, stake, rules_version, respond_by)
  values ('aaaaaaaa-0000-0000-0000-000000000002', 'dev_tap', 'challenge', 'pending',
          '11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 50, 1, now() + interval '1 day');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select is(public.get_match_view('aaaaaaaa-0000-0000-0000-000000000001') ->> 'id',
  'aaaaaaaa-0000-0000-0000-000000000001', 'a participant reads their match through get_match_view');
select is(jsonb_array_length(public.get_my_match_views()), 2, 'get_my_match_views lists the caller''s matches');
select throws_ok($$select public.match_view_for('aaaaaaaa-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222')$$,
  '42501', null, 'clients cannot choose whose view they get');
select is(public.get_match_view('aaaaaaaa-0000-0000-0000-000000000002') -> 'me' -> 'status',
  'null'::jsonb, 'a pending match has a view with no player status');

select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select throws_ok($$select public.get_match_view('aaaaaaaa-0000-0000-0000-000000000002')$$,
  'P0001', 'match_not_found', 'get_match_view refuses a match the caller is not in');
select throws_ok($$select public.get_match_view('99999999-9999-9999-9999-999999999999')$$,
  'P0001', 'match_not_found', 'and gives the same answer for an unknown match');
select is(jsonb_array_length(public.get_my_match_views()), 1, 'each caller gets only their own list');
reset role;

set local role anon;
select throws_ok($$select public.get_match_view('aaaaaaaa-0000-0000-0000-000000000001')$$,
  '42501', null, 'anon cannot execute get_match_view');
reset role;

-- 16: the list is capped.
insert into public.matches (game_id, origin, status, challenger_id, opponent_id, stake, rules_version, respond_by)
  select 'dev_tap', 'challenge', 'pending', '11111111-1111-1111-1111-111111111111',
         '22222222-2222-2222-2222-222222222222', 50, 1, now() + interval '1 day'
  from generate_series(1, 101);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select is(jsonb_array_length(public.get_my_match_views(1000)), 100, 'get_my_match_views returns at most 100 views');
reset role;

select * from finish();
rollback;
