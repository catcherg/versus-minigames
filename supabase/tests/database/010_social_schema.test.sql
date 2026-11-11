-- Phase 1 schema: tables, constraints, RLS switch and privileges (ROADMAP §7, §3.6).
begin;
select plan(41);

-- 1–5
select has_table('public', t, format('table public.%s exists', t))
  from unnest(array['games', 'profiles', 'friendships', 'invites', 'push_tokens']) as t;

-- 6: §3.6 guard for this and every later migration.
select is_empty(
  $$select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity$$,
  'RLS is enabled on every table in public');

-- 7: every signed-in user can read every profile column, so a new column needs a privacy review.
select columns_are('public', 'profiles',
  array['id', 'username', 'display_name', 'avatar_url', 'rules_accepted_version', 'created_at'],
  'profiles has exactly the reviewed public columns');

-- 8–12: anon gets nothing.
select table_privs_are('public', t, 'anon', array[]::text[], format('anon has no privileges on %s', t))
  from unnest(array['games', 'profiles', 'friendships', 'invites', 'push_tokens']) as t;

-- 13–20: authenticated, exactly the §7 RLS table.
select table_privs_are('public', 'games', 'authenticated', array['SELECT'], 'authenticated: games read-only');
select table_privs_are('public', 'profiles', 'authenticated', array['SELECT'], 'authenticated: profiles SELECT (UPDATE is per column)');
select column_privs_are('public', 'profiles', 'display_name', 'authenticated', array['SELECT', 'UPDATE'], 'display_name is client-updatable');
select column_privs_are('public', 'profiles', 'avatar_url', 'authenticated', array['SELECT', 'UPDATE'], 'avatar_url is client-updatable');
select column_privs_are('public', 'profiles', 'username', 'authenticated', array['SELECT'], 'username is read-only for clients');
select table_privs_are('public', 'friendships', 'authenticated', array['SELECT'], 'authenticated: friendships read-only');
select table_privs_are('public', 'invites', 'authenticated', array['SELECT'], 'authenticated: invites read-only');
select table_privs_are('public', 'push_tokens', 'authenticated', array['DELETE', 'INSERT', 'SELECT'], 'authenticated: own push tokens');

-- 21: clients can execute no non-extension function in public, except the two match read functions
-- (migration 0003), which answer only for auth.uid().
select is_empty(
  $$select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
      and p.proname not in ('get_match_view', 'get_my_match_views')
      and (has_function_privilege('anon', p.oid, 'execute')
           or has_function_privilege('authenticated', p.oid, 'execute'))$$,
  'clients can execute only the two match read functions in public');

-- 22–27: the api (service_role) can execute each write function.
select function_privs_are('public', 'claim_profile', array['uuid', 'text', 'text', 'integer'], 'service_role', array['EXECUTE'], 'service_role executes claim_profile');
select function_privs_are('public', 'request_friend', array['uuid', 'text'], 'service_role', array['EXECUTE'], 'service_role executes request_friend');
select function_privs_are('public', 'respond_friend', array['uuid', 'uuid', 'boolean'], 'service_role', array['EXECUTE'], 'service_role executes respond_friend');
select function_privs_are('public', 'remove_friend', array['uuid', 'uuid'], 'service_role', array['EXECUTE'], 'service_role executes remove_friend');
select function_privs_are('public', 'create_invite', array['uuid', 'text', 'timestamp with time zone'], 'service_role', array['EXECUTE'], 'service_role executes create_invite');
select function_privs_are('public', 'accept_invite', array['uuid', 'text'], 'service_role', array['EXECUTE'], 'service_role executes accept_invite');

-- Fixtures for the constraint checks (run as the test runner, which owns the tables).
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com');
insert into public.profiles (id, username, display_name)
  values ('11111111-1111-1111-1111-111111111111', 'alice', 'Alice');

-- 28–33: usernames (1.2 accept criterion).
select throws_ok($$insert into public.profiles (id, username, display_name) values ('22222222-2222-2222-2222-222222222222', 'alice', 'Al')$$, '23505', null, 'usernames are unique');
select throws_ok($$insert into public.profiles (id, username, display_name) values ('22222222-2222-2222-2222-222222222222', 'Bob', 'Bob')$$, '23514', null, 'uppercase username rejected');
select throws_ok($$insert into public.profiles (id, username, display_name) values ('22222222-2222-2222-2222-222222222222', 'bo', 'Bo')$$, '23514', null, 'username under 3 chars rejected');
select throws_ok($$insert into public.profiles (id, username, display_name) values ('22222222-2222-2222-2222-222222222222', 'b2345678901234567890x', 'B')$$, '23514', null, 'username over 20 chars rejected');
select throws_ok($$insert into public.profiles (id, username, display_name) values ('22222222-2222-2222-2222-222222222222', 'bob-1', 'Bob')$$, '23514', null, 'hyphen rejected');
select lives_ok($$insert into public.profiles (id, username, display_name) values ('22222222-2222-2222-2222-222222222222', 'bob_99', 'Bob')$$, 'valid username accepted');

-- 34–36: display_name and avatar_url.
select throws_ok($$update public.profiles set display_name = '   ' where username = 'alice'$$, '23514', null, 'blank display_name rejected');
select throws_ok($$update public.profiles set display_name = ' Alice' where username = 'alice'$$, '23514', null, 'untrimmed display_name rejected');
select throws_ok($$update public.profiles set avatar_url = 'http://x.test/a.png' where username = 'alice'$$, '23514', null, 'avatar_url must be https');

-- 37–39: friendships are stored once per pair, in canonical order.
select throws_ok($$insert into public.friendships (user_a, user_b, requested_by, status) values ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'pending')$$, '23514', null, 'friendships must have user_a < user_b');
select throws_ok($$insert into public.friendships (user_a, user_b, requested_by, status) values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'accepted')$$, '23514', null, 'accepted friendships need accepted_at');
select lives_ok($$insert into public.friendships (user_a, user_b, requested_by, status) values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'pending')$$, 'canonical pending friendship accepted');

-- 40–41: invites.
select throws_ok($$insert into public.invites (code, inviter_id, expires_at) values ('ABCDEFGH', '11111111-1111-1111-1111-111111111111', now())$$, '23514', null, 'invite codes are lowercase alphanumeric');
select throws_ok($$insert into public.invites (code, inviter_id, stake, expires_at) values ('abcdefgh', '11111111-1111-1111-1111-111111111111', 50, now())$$, '23514', null, 'an invite stake needs a game');

select * from finish();
rollback;
