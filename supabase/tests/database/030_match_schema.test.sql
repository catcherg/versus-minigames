-- Migration 0003: the match tables exist, clients and the api hold only the reviewed privileges,
-- and the games are seeded (ROADMAP §7, task 3.3).
begin;
select plan(30);

-- 1–6
select has_table('public', t, format('%s exists', t))
  from unnest(array['matches', 'match_secrets', 'match_players', 'match_actions', 'ratings', 'integrity_flags']) as t;

-- 7: §3.6.
select is_empty(
  $$select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity$$,
  'RLS is enabled on every table in public');

-- 8–13: anon gets nothing.
select table_privs_are('public', t, 'anon', array[]::text[], format('anon has no privileges on %s', t))
  from unnest(array['matches', 'match_secrets', 'match_players', 'match_actions', 'ratings', 'integrity_flags']) as t;

-- 14–16: signed-in users read three tables and write none.
select table_privs_are('public', t, 'authenticated', array['SELECT'], format('authenticated: %s read-only', t))
  from unnest(array['matches', 'match_actions', 'ratings']) as t;

-- 17–19
select table_privs_are('public', t, 'authenticated', array[]::text[], format('authenticated has no privileges on %s', t))
  from unnest(array['match_secrets', 'match_players', 'integrity_flags']) as t;

-- 20–25: the api reads; every write goes through a function (plan D2).
select table_privs_are('public', t, 'service_role', array['SELECT'], format('service_role: %s read-only', t))
  from unnest(array['matches', 'match_secrets', 'match_players', 'match_actions', 'ratings', 'integrity_flags']) as t;

-- 26–27: the ledger now points at real matches.
select fk_ok('public', 'accounts', 'match_id', 'public', 'matches', 'id', 'accounts.match_id references matches');
select fk_ok('public', 'ledger_txns', 'match_id', 'public', 'matches', 'id', 'ledger_txns.match_id references matches');

-- 28
select results_eq(
  $$select id, enabled, dev_only, supports_live from public.games order by id$$,
  $$values ('darts', true, false, false), ('dev_tap', true, true, false), ('pool', false, false, false),
           ('trivia', false, false, true), ('word_race', true, false, false)$$,
  'the five games are seeded; dev_tap, darts and word_race are enabled (migration 0006)');

-- 29
select is(
  (select count(*) from pg_publication_tables
   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'matches'),
  1::bigint, 'matches is published to Realtime');

-- 30: the input log is append-only, even for the table owner.
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com');
insert into public.profiles (id, username, display_name) values
  ('11111111-1111-1111-1111-111111111111', 'alice', 'Alice'),
  ('22222222-2222-2222-2222-222222222222', 'bob', 'Bob');
insert into public.matches (id, game_id, origin, status, challenger_id, opponent_id, stake, rules_version, respond_by)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'dev_tap', 'challenge', 'active',
          '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 50, 1, now() + interval '1 day');
insert into public.match_players (match_id, user_id, status) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'playing');
insert into public.match_actions (match_id, user_id, seq, action, outcome, elapsed_ms) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 0, '{"type":"tap"}', '{"counted":true}', 10);
select throws_ok($$update public.match_actions set seq = seq$$, 'P0001', 'match_actions_append_only',
  'match_actions rows cannot be changed');

select * from finish();
rollback;
