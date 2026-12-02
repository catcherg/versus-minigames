-- Migrations 0006 and 0007: Darts and Word Race are on, and the Word Race boards (with their
-- word lists) are there for the api and hidden from every client (ROADMAP §3.10, §9.4).
begin;
select plan(13);

select has_table('public', 'word_race_boards', 'word_race_boards exists');                                          -- 1
select table_privs_are('public', 'word_race_boards', 'anon', array[]::text[], 'anon has no privileges on boards');  -- 2
select table_privs_are('public', 'word_race_boards', 'authenticated', array[]::text[],
  'authenticated has no privileges on boards');                                                                     -- 3
select table_privs_are('public', 'word_race_boards', 'service_role', array['SELECT'],
  'service_role: boards read-only');                                                                                -- 4
select is_empty($$select 1 from pg_policies where schemaname = 'public' and tablename = 'word_race_boards'$$,
  'no policy lets a client in');                                                                                    -- 5

select results_eq(
  $$select id, enabled, dev_only from public.games where id in ('darts', 'word_race') order by id$$,
  $$values ('darts', true, false), ('word_race', true, false)$$,
  'darts and word_race are enabled and not dev-only');                                                              -- 6

select cmp_ok((select count(*) from public.word_race_boards), '>=', 200::bigint, 'at least 200 boards');            -- 7
select is_empty(
  $$select id from public.word_race_boards where cardinality(words) not between 50 and 80$$,
  'every board holds 50 to 80 words');                                                                              -- 8
select is_empty(
  $$select b.id from public.word_race_boards b, unnest(b.words) as w where w !~ '^[a-z]{3,17}$'$$,
  'every word is 3 to 17 lower-case letters');                                                                      -- 9
select is_empty(
  $$select b.id from public.word_race_boards b
    where (select count(*) from unnest(b.words) w) <> (select count(distinct w) from unnest(b.words) w)$$,
  'no board lists a word twice');                                                                                   -- 10

select throws_ok($$insert into public.word_race_boards (grid, words, max_score) values ('abc', '{cat}', 100)$$,
  '23514', null, 'a grid must be 16 capital letters');                                                              -- 11

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select throws_ok($$select count(*) from public.word_race_boards$$, '42501', null, 'a signed-in user cannot read boards'); -- 12
set local role anon;
select throws_ok($$select count(*) from public.word_race_boards$$, '42501', null, 'anon cannot read boards');       -- 13
reset role;

select * from finish();
rollback;
