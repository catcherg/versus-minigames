begin;
select plan(28);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'carol@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'dave@example.com'); -- dave never claims a profile

-- 1–2: clients can't call the write functions directly.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select throws_ok($$select public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice')$$, '42501', null, 'authenticated cannot execute claim_profile');
select throws_ok($$select public.request_friend('11111111-1111-1111-1111-111111111111', 'bob')$$, '42501', null, 'authenticated cannot execute request_friend');
reset role;

set local role service_role;
-- 3–11: claim_profile
select is((public.claim_profile('11111111-1111-1111-1111-111111111111', '  Alice ')).username, 'alice', 'claim trims and lowercases the username');
select is((select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 'alice', 'display_name defaults to the username');
select is((public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice', 'Ignored')).display_name, 'alice', 'repeating the same claim is idempotent');
select throws_ok($$select public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice2')$$, 'P0001', 'profile_exists', 'a second, different claim is rejected');
select throws_ok($$select public.claim_profile('22222222-2222-2222-2222-222222222222', 'alice')$$, 'P0001', 'username_taken', 'taken username');
select throws_ok($$select public.claim_profile('22222222-2222-2222-2222-222222222222', 'b!')$$, 'P0001', 'invalid_username', 'invalid username');
select throws_ok($$select public.claim_profile('22222222-2222-2222-2222-222222222222', 'bob', repeat('x', 41))$$, 'P0001', 'invalid_display_name', 'display name over 40 chars');
select lives_ok($$select public.claim_profile('22222222-2222-2222-2222-222222222222', 'bob', 'Bob')$$, 'bob claims');
select lives_ok($$select public.claim_profile('33333333-3333-3333-3333-333333333333', 'carol', 'Carol')$$, 'carol claims');

-- 12–19: request_friend
select is(public.request_friend('22222222-2222-2222-2222-222222222222', 'alice'),
  '{"friend_id":"11111111-1111-1111-1111-111111111111","status":"pending","created":true,"requester_username":"bob"}'::jsonb,
  'bob → alice creates a pending request');
select results_eq($$select user_a, user_b, requested_by from public.friendships$$,
  $$values ('11111111-1111-1111-1111-111111111111'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, '22222222-2222-2222-2222-222222222222'::uuid)$$,
  'stored as user_a < user_b, requested_by = bob');
select is(public.request_friend('22222222-2222-2222-2222-222222222222', 'alice') ->> 'created', 'false', 'repeating the request is idempotent');
select is((select count(*)::int from public.friendships), 1, 'still exactly one row');
select is(public.request_friend('11111111-1111-1111-1111-111111111111', 'bob') ->> 'status', 'accepted', 'alice requesting bob back accepts his pending request');
select throws_ok($$select public.request_friend('11111111-1111-1111-1111-111111111111', 'ALICE')$$, 'P0001', 'self_request', 'self request');
select throws_ok($$select public.request_friend('11111111-1111-1111-1111-111111111111', 'nobody')$$, 'P0001', 'user_not_found', 'unknown username');
select throws_ok($$select public.request_friend('44444444-4444-4444-4444-444444444444', 'alice')$$, 'P0001', 'profile_required', 'caller without a profile');

-- 20–26: respond_friend
select lives_ok($$select public.request_friend('33333333-3333-3333-3333-333333333333', 'alice')$$, 'carol → alice pending');
select throws_ok($$select public.respond_friend('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', true)$$, 'P0001', 'not_recipient', 'the requester cannot accept their own request');
select is(public.respond_friend('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', false) ->> 'status', 'declined', 'alice declines carol');
select is((select count(*)::int from public.friendships where '33333333-3333-3333-3333-333333333333' in (user_a, user_b)), 0, 'declining deletes the row');
select throws_ok($$select public.respond_friend('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', true)$$, 'P0001', 'request_not_found', 'nothing left to answer');
select is(public.respond_friend('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', true) ->> 'status', 'accepted', 'accepting an accepted friendship is idempotent');
select throws_ok($$select public.respond_friend('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', false)$$, 'P0001', 'already_friends', 'cannot decline an accepted friendship');

-- 27–28: remove_friend
select is(public.remove_friend('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111'), '{"removed": true}'::jsonb, 'either side can remove');
select is(public.remove_friend('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111'), '{"removed": false}'::jsonb, 'removing again is a no-op');

reset role;
select * from finish();
rollback;
