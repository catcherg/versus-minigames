-- Clients read only their own matches and actions and everyone's ratings, never the secrets,
-- the players' rows or the flags, and write nothing (ROADMAP §3.6, §7, task 3.3).
begin;
select plan(14);

-- Fixtures as postgres.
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
insert into public.match_players (match_id, user_id, status, score) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'playing', 1),
  ('aaaaaaaa-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'playing', 1);
insert into public.match_actions (match_id, user_id, seq, action, outcome, elapsed_ms) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 0, '{"type":"tap"}', '{"counted":true}', 10),
  ('aaaaaaaa-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 0, '{"type":"tap"}', '{"counted":true}', 12);
insert into public.ratings (user_id, game_id, rating, rated_games) values
  ('11111111-1111-1111-1111-111111111111', 'dev_tap', 1234, 3);
insert into public.integrity_flags (match_id, user_id, rule, details) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'test_rule', '{}');

set local role authenticated;

-- alice
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select is((select count(*) from public.matches), 1::bigint, 'alice reads her match');                                  -- 1

-- bob
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select is((select count(*) from public.matches), 1::bigint, 'bob reads his match');                                    -- 2

-- carol is in no match
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
select is((select count(*) from public.matches), 0::bigint, 'a non-participant cannot read a match');                  -- 3

-- alice again
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select throws_ok($$select count(*) from public.match_secrets$$, '42501', null, 'clients cannot read match_secrets');   -- 4
select throws_ok($$select count(*) from public.match_players$$, '42501', null, 'clients cannot read match_players');   -- 5
select throws_ok($$select count(*) from public.integrity_flags$$, '42501', null, 'clients cannot read integrity_flags'); -- 6
select results_eq($$select user_id from public.match_actions$$,
  $$values ('11111111-1111-1111-1111-111111111111'::uuid)$$, 'alice reads only her own actions');                      -- 7

select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
select is((select count(*) from public.match_actions), 0::bigint, 'a non-participant reads no actions');               -- 8
select is((select rating from public.ratings where user_id = '11111111-1111-1111-1111-111111111111'), 1234,
  'any signed-in user can read a rating');                                                                             -- 9

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select throws_ok($$update public.matches set winner_id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', null, 'clients cannot name a winner');                                                                      -- 10
select throws_ok($$insert into public.match_actions (match_id, user_id, seq, action, outcome, elapsed_ms) values ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 1, '{}', '{}', 1)$$,
  '42501', null, 'clients cannot insert actions');                                                                     -- 11
select throws_ok($$update public.ratings set rating = 3000$$, '42501', null, 'clients cannot change a rating');        -- 12
select throws_ok($$insert into public.matches (game_id, origin, status, challenger_id, opponent_id, stake, rules_version, respond_by) values ('dev_tap', 'challenge', 'pending', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 50, 1, now())$$,
  '42501', null, 'clients cannot create matches directly');                                                            -- 13
reset role;

set local role anon;
select throws_ok($$select count(*) from public.matches$$, '42501', null, 'anon cannot read matches');                  -- 14
reset role;

select * from finish();
rollback;
