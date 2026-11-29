-- Clients insert, read and delete only their own push tokens; a device token follows its latest user.
begin;
select plan(9);

-- Fixtures as postgres.
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com');
insert into public.profiles (id, username, display_name) values
  ('11111111-1111-1111-1111-111111111111', 'alice', 'Alice'),
  ('22222222-2222-2222-2222-222222222222', 'bob', 'Bob');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select lives_ok($$insert into public.push_tokens (user_id, token, platform) values ('11111111-1111-1111-1111-111111111111', 'ExponentPushToken[aaa]', 'ios')$$, 'own token insert');            -- 1
select throws_ok($$insert into public.push_tokens (user_id, token, platform) values ('22222222-2222-2222-2222-222222222222', 'ExponentPushToken[bbb]', 'ios')$$, '42501', null, 'cannot insert a token for someone else'); -- 2
select throws_ok($$update public.push_tokens set platform = 'android'$$, '42501', null, 'clients cannot update tokens');                                                                         -- 3
select throws_ok($$insert into public.push_tokens (user_id, token, platform) values ('11111111-1111-1111-1111-111111111111', 'not-a-token', 'ios')$$, '23514', null, 'token format is checked'); -- 4

-- Bob signs in on Alice's phone: the device token must move to Bob.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select lives_ok($$insert into public.push_tokens (user_id, token, platform) values ('22222222-2222-2222-2222-222222222222', 'ExponentPushToken[aaa]', 'ios')$$, 'bob registers the same device token'); -- 5
select results_eq($$select user_id from public.push_tokens$$, $$values ('22222222-2222-2222-2222-222222222222'::uuid)$$, 'bob sees only his own row');                           -- 6
reset role;
select results_eq($$select user_id from public.push_tokens where token = 'ExponentPushToken[aaa]'$$,
  $$values ('22222222-2222-2222-2222-222222222222'::uuid)$$, 'the token now belongs only to bob (take-over trigger)');                                                                   -- 7
set local role authenticated;
select lives_ok($$delete from public.push_tokens where token = 'ExponentPushToken[aaa]'$$, 'own delete');                                                                                     -- 8
reset role;
select is_empty($$select 1 from public.push_tokens$$, 'the row is gone');                                                                                                                     -- 9

select * from finish();
rollback;
