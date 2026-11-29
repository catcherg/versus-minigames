-- 1.2 accept: users can't update another user's profile; clients write only display_name/avatar_url.
begin;
select plan(10);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com');
insert into public.profiles (id, username, display_name) values
  ('11111111-1111-1111-1111-111111111111', 'alice', 'Alice'),
  ('22222222-2222-2222-2222-222222222222', 'bob', 'Bob');

-- Act as Alice: the same role and claims PostgREST sets for her access token.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select results_eq($$select username from public.profiles order by username$$,
  $$values ('alice'::text), ('bob'::text)$$, 'signed-in users can read every profile');
select lives_ok($$update public.profiles set display_name = 'Alice A' where id = '11111111-1111-1111-1111-111111111111'$$,
  'can update own display_name');
select lives_ok($$update public.profiles set display_name = 'Hacked' where id = '22222222-2222-2222-2222-222222222222'$$,
  'updating another profile matches no rows (RLS)');
select throws_ok($$update public.profiles set username = 'alice2' where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', null, 'cannot change own username');
select throws_ok($$update public.profiles set rules_accepted_version = 9 where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', null, 'cannot change own rules_accepted_version');
select throws_ok($$insert into public.profiles (id, username, display_name) values ('33333333-3333-3333-3333-333333333333', 'carol', 'Carol')$$,
  '42501', null, 'cannot insert profiles (use POST /profile/claim)');
select throws_ok($$delete from public.profiles where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', null, 'cannot delete profiles');

reset role;
select is((select display_name from public.profiles where id = '22222222-2222-2222-2222-222222222222'), 'Bob',
  'Bob''s profile is unchanged');
select is((select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'), 'Alice A',
  'Alice''s own update landed');

set local role anon;
select throws_ok($$select 1 from public.profiles$$, '42501', null, 'anon cannot read profiles');
reset role;

select * from finish();
rollback;
