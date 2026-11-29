-- create_invite / accept_invite: single use, expiry, own-invite and idempotency rules (tasks 1.4, Q4–Q5).
begin;
select plan(15);

-- Fixtures as postgres: dave has no profile.
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'carol@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'dave@example.com');
insert into public.profiles (id, username, display_name) values
  ('11111111-1111-1111-1111-111111111111', 'alice', 'Alice'),
  ('22222222-2222-2222-2222-222222222222', 'bob', 'Bob'),
  ('33333333-3333-3333-3333-333333333333', 'carol', 'Carol');

set local role service_role;
select is((public.create_invite('11111111-1111-1111-1111-111111111111', 'abcdefgh23', now() + interval '7 days')).inviter_id,
  '11111111-1111-1111-1111-111111111111'::uuid, 'alice creates an invite');                                                       -- 1
select throws_ok($$select public.create_invite('44444444-4444-4444-4444-444444444444', 'zzzzzzzz23', now() + interval '1 day')$$, 'P0001', 'profile_required', 'no profile, no invite'); -- 2
select throws_ok($$select public.create_invite('11111111-1111-1111-1111-111111111111', 'abcdefgh23', now() + interval '1 day')$$, '23505', null, 'a code collision is a unique violation (the api retries)'); -- 3
select throws_ok($$select public.accept_invite('11111111-1111-1111-1111-111111111111', 'abcdefgh23')$$, 'P0001', 'own_invite', 'cannot accept your own invite'); -- 4
select throws_ok($$select public.accept_invite('22222222-2222-2222-2222-222222222222', 'nope0000')$$, 'P0001', 'invite_not_found', 'unknown code'); -- 5
select is(public.accept_invite('22222222-2222-2222-2222-222222222222', ' ABCDEFGH23 ') ->> 'status', 'accepted', 'bob accepts (code trimmed and lowercased)'); -- 6
select results_eq($$select status, requested_by from public.friendships where user_a = '11111111-1111-1111-1111-111111111111' and user_b = '22222222-2222-2222-2222-222222222222'$$,
  $$values ('accepted'::text, '11111111-1111-1111-1111-111111111111'::uuid)$$, 'accepted friendship, requested_by = inviter'); -- 7
select is((select used_by from public.invites where code = 'abcdefgh23'), '22222222-2222-2222-2222-222222222222'::uuid, 'invite marked used by bob'); -- 8
select is(public.accept_invite('22222222-2222-2222-2222-222222222222', 'abcdefgh23') ->> 'status', 'accepted', 'accepting again is idempotent'); -- 9
select throws_ok($$select public.accept_invite('33333333-3333-3333-3333-333333333333', 'abcdefgh23')$$, 'P0001', 'invite_used', 'single use'); -- 10
select lives_ok($$select public.create_invite('11111111-1111-1111-1111-111111111111', 'expired0023', now() - interval '1 second')$$, 'expired invite fixture'); -- 11
select throws_ok($$select public.accept_invite('33333333-3333-3333-3333-333333333333', 'expired0023')$$, 'P0001', 'invite_expired', 'expired invite'); -- 12
select lives_ok($$select public.request_friend('33333333-3333-3333-3333-333333333333', 'alice')$$, 'carol → alice pending'); -- 13
select lives_ok($$select public.create_invite('11111111-1111-1111-1111-111111111111', 'upgrade0023', now() + interval '1 day')$$, 'second invite'); -- 14
select is(public.accept_invite('33333333-3333-3333-3333-333333333333', 'upgrade0023') ->> 'status', 'accepted', 'accepting an invite upgrades a pending request'); -- 15
reset role;

select * from finish();
rollback;
