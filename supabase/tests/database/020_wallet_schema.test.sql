begin;
select plan(7);

select has_table('public', 'accounts', 'accounts exists');
select has_table('public', 'ledger_txns', 'ledger_txns exists');
select has_table('public', 'ledger_entries', 'ledger_entries exists');
select is((select count(*) from public.accounts where kind = 'mint'), 1::bigint, 'exactly one mint account');
select is((select count(*) from public.accounts where kind = 'house'), 1::bigint, 'exactly one house account');
select throws_ok($$insert into public.accounts (kind) values ('mint')$$, '23505', null, 'a second mint is rejected');
select is(
  (select count(*) from pg_publication_tables
   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'accounts'),
  1::bigint, 'accounts is published to Realtime');

select * from finish();
rollback;
