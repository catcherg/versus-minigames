-- Clients read only their own friendships and invites, read games, and write none of them (ROADMAP §7).
begin;
select plan(10);

-- Fixtures as postgres.
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'carol@example.com');
insert into public.profiles (id, username, display_name) values
  ('11111111-1111-1111-1111-111111111111', 'alice', 'Alice'),
  ('22222222-2222-2222-2222-222222222222', 'bob', 'Bob'),
  ('33333333-3333-3333-3333-333333333333', 'carol', 'Carol');
insert into public.friendships (user_a, user_b, requested_by, status, accepted_at) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
   '11111111-1111-1111-1111-111111111111', 'accepted', now());
insert into public.invites (code, inviter_id, expires_at) values
  ('aaaaaaaa23', '11111111-1111-1111-1111-111111111111', now() + interval '1 day'),
  ('bbbbbbbb23', '22222222-2222-2222-2222-222222222222', now() + interval '1 day');
insert into public.games (id, name) values ('dev_tap', 'Tap') on conflict do nothing;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', true);
select is_empty($$select 1 from public.friendships$$, 'a non-participant sees no friendships');                       -- 1

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select results_eq($$select user_a, user_b from public.friendships$$,
  $$values ('11111111-1111-1111-1111-111111111111'::uuid, '22222222-2222-2222-2222-222222222222'::uuid)$$,
  'a participant sees their friendship');                                                                            -- 2
select throws_ok($$insert into public.friendships (user_a, user_b, requested_by, status) values ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'pending')$$,
  '42501', null, 'clients cannot insert friendships');                                                               -- 3
select throws_ok($$update public.friendships set status = 'pending'$$, '42501', null, 'clients cannot update friendships'); -- 4
select throws_ok($$delete from public.friendships$$, '42501', null, 'clients cannot delete friendships');            -- 5
select results_eq($$select code from public.invites$$, $$values ('aaaaaaaa23'::text)$$, 'users see only their own invites'); -- 6
select throws_ok($$insert into public.invites (code, inviter_id, expires_at) values ('cccccccc23', '11111111-1111-1111-1111-111111111111', now())$$,
  '42501', null, 'clients cannot create invites directly');                                                          -- 7
select throws_ok($$update public.invites set used_by = '11111111-1111-1111-1111-111111111111'$$, '42501', null, 'clients cannot update invites'); -- 8
select results_eq($$select id from public.games$$, $$values ('dev_tap'::text)$$, 'signed-in users can read games');  -- 9
select throws_ok($$insert into public.games (id, name) values ('x', 'X')$$, '42501', null, 'clients cannot write games'); -- 10
reset role;

select * from finish();
rollback;
