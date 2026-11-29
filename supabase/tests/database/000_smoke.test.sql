-- Phase 0 smoke test: proves the pgTAP harness runs before Phase 1 adds migrations.
begin;
select plan(1);
select has_extension('pgtap', 'pgtap extension is available');
select * from finish();
rollback;
