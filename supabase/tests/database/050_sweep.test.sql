-- Phase 3 sweep: what time decides on its own (ROADMAP §8 timers, task 3.6). Written before 0005.
begin;
select plan(34);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com');
select public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice', null, 1);
select public.claim_profile('22222222-2222-2222-2222-222222222222', 'bob', null, 1);
insert into public.friendships (user_a, user_b, requested_by, status, accepted_at) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
   '11111111-1111-1111-1111-111111111111', 'accepted', now());

create function pg_temp.bal(p_username text) returns bigint language sql as $$
  select a.balance from public.accounts a join public.profiles p on p.id = a.user_id
  where p.username = p_username;
$$;
-- Named matches. alice is always the challenger ('a'), bob the opponent ('b').
create temp table ids (name text primary key, m uuid) on commit drop;
create function pg_temp.m(p_name text) returns uuid language sql as $$ select m from ids where name = p_name $$;
create function pg_temp.pending(p_name text) returns void language sql as $$
  insert into ids select p_name, public.create_challenge('11111111-1111-1111-1111-111111111111',
    '22222222-2222-2222-2222-222222222222', 'dev_tap', 50);
$$;
create function pg_temp.active(p_name text) returns void language plpgsql as $$
begin
  perform pg_temp.pending(p_name);
  perform public.respond_challenge(pg_temp.m(p_name), '22222222-2222-2222-2222-222222222222', true, 'seed', '{}'::jsonb);
end;
$$;
create function pg_temp.seat(p_name text, p_who text) returns public.match_players language sql as $$
  select p from public.match_players p where p.match_id = pg_temp.m(p_name)
    and p.user_id = case p_who when 'a' then '11111111-1111-1111-1111-111111111111'::uuid
                               else '22222222-2222-2222-2222-222222222222'::uuid end;
$$;
-- Sets one player's row directly (the test runner owns the tables).
create function pg_temp.put(p_name text, p_who text, p_status text, p_score int default null,
                            p_deadline timestamptz default null) returns void language sql as $$
  update public.match_players set status = p_status, score = p_score, deadline_at = p_deadline,
         started_at = case when p_status = 'waiting' then null else now() - interval '5 minutes' end,
         state = case when p_status = 'waiting' then null else jsonb_build_object('taps', coalesce(p_score, 0)) end
   where match_id = pg_temp.m(p_name)
     and user_id = case p_who when 'a' then '11111111-1111-1111-1111-111111111111'::uuid
                              else '22222222-2222-2222-2222-222222222222'::uuid end;
$$;
create function pg_temp.late(p_name text) returns void language sql as $$
  update public.matches set play_by = now() - interval '1 minute' where id = pg_temp.m(p_name);
$$;
-- Whether a sweep result lists a match under a key.
create function pg_temp.lists(p_result jsonb, p_key text, p_name text) returns boolean language sql as $$
  select p_result -> p_key @> to_jsonb(array[pg_temp.m(p_name)]);
$$;
create temp table runs (name text primary key, r jsonb) on commit drop;
create function pg_temp.r(p_name text) returns jsonb language sql as $$ select r from runs where name = p_name $$;

-- ---- unanswered challenges
select pg_temp.pending('E');   -- respond_by in the past
select pg_temp.pending('N');   -- not due
update public.matches set respond_by = now() - interval '1 minute' where id = pg_temp.m('E');
insert into runs select 'r1', public.sweep_due();

select is(pg_temp.r('r1') -> 'expired', to_jsonb(array[pg_temp.m('E')]), 'a challenge past respond_by is expired');
select results_eq($$select status, pg_temp.bal('alice') from public.matches where id = pg_temp.m('E')$$,
  $$values ('expired'::text, 950::bigint)$$, '… and the challenger''s stake is back');
select is((select balance from public.accounts where match_id = pg_temp.m('E')), 0::bigint, '… and its escrow is empty');
select is((select status from public.matches where id = pg_temp.m('N')), 'pending', 'a challenge that is not due is untouched');
select is(pg_temp.r('r1') -> 'settle', '[]'::jsonb, 'nothing to settle yet');

insert into runs select 'r2', public.sweep_due(p_now => now() + interval '25 hours');
select is(pg_temp.r('r2') -> 'expired', to_jsonb(array[pg_temp.m('N')]), 'p_now moves the clock: 25 hours on, the other one expires too');
select is(pg_temp.bal('alice'), 1000::bigint, 'both stakes are back');

-- ---- active matches
select pg_temp.active('W');    -- nobody played, play_by passed
select pg_temp.late('W');

select pg_temp.active('F');    -- alice finished, bob never started, play_by passed
select pg_temp.put('F', 'a', 'finished', 4);
select pg_temp.late('F');

select pg_temp.active('D');    -- alice's deadline passed mid-round; bob still has time
select pg_temp.put('D', 'a', 'playing', 3, now() - interval '1 minute');

select pg_temp.active('G');    -- alice started in time and is still inside her round; play_by passed
select pg_temp.put('G', 'a', 'playing', 1, now() + interval '1 minute');
select pg_temp.put('G', 'b', 'finished', 2);
select pg_temp.late('G');

select pg_temp.active('B');    -- both finished, but the inline settle never ran
select pg_temp.put('B', 'a', 'finished', 2);
select pg_temp.put('B', 'b', 'finished', 5);

select pg_temp.active('S');    -- settled
select pg_temp.put('S', 'a', 'finished', 2);
select pg_temp.put('S', 'b', 'finished', 1);
select public.settle_match(pg_temp.m('S'), '11111111-1111-1111-1111-111111111111', '{"reason": "score"}', null);

select pg_temp.active('V');    -- void
select pg_temp.put('V', 'a', 'forfeited');
select pg_temp.put('V', 'b', 'forfeited');
select public.refund_match(pg_temp.m('V'), 'void');

select pg_temp.pending('X');   -- declined
select public.respond_challenge(pg_temp.m('X'), '22222222-2222-2222-2222-222222222222', false);

insert into runs select 'r3', public.sweep_due();

select results_eq($$select (pg_temp.seat('W', 'a')).status, (pg_temp.seat('W', 'b')).status$$,
  $$values ('forfeited'::text, 'forfeited'::text)$$, 'nobody started before play_by: both are forfeited');
select ok(pg_temp.lists(pg_temp.r('r3'), 'settle', 'W'), '… and the match is handed to the api to void');
select is((select status from public.matches where id = pg_temp.m('W')), 'active', '… which the sweep function itself does not do');
select is((select balance from public.accounts where match_id = pg_temp.m('W')), 100::bigint, '… so the stakes are still in escrow');

select results_eq($$select (pg_temp.seat('F', 'a')).status, (pg_temp.seat('F', 'a')).score, (pg_temp.seat('F', 'b')).status$$,
  $$values ('finished'::text, 4, 'forfeited'::text)$$, 'the player who never started is forfeited, the one who played keeps their score');
select is((pg_temp.seat('F', 'b')).finished_at, now(), 'a forfeit by the sweep is stamped with the sweep''s time');
select ok(pg_temp.lists(pg_temp.r('r3'), 'settle', 'F'), '… and the match is ready to settle');

select results_eq($$select s.status, s.score, s.finished_at = s.deadline_at from pg_temp.seat('D', 'a') s$$,
  $$values ('finished'::text, 3, true)$$, 'a round past its deadline is finished at the deadline and the score stands');
select is((pg_temp.seat('D', 'b')).status, 'waiting', 'the other player still has time to play');
select ok(not pg_temp.lists(pg_temp.r('r3'), 'settle', 'D'), '… so the match is not ready to settle');

select results_eq($$select s.status, s.score, s.finished_at from pg_temp.seat('G', 'a') s$$,
  $$values ('playing'::text, 1, null::timestamptz)$$, 'a player inside their round is untouched, even after play_by');
select ok(not pg_temp.lists(pg_temp.r('r3'), 'settle', 'G'), '… and their match waits for them');

select ok(pg_temp.lists(pg_temp.r('r3'), 'settle', 'B'), 'a match with both rounds finished is picked up for settling');
select is(jsonb_array_length(pg_temp.r('r3') -> 'settle'), 3, 'exactly the three matches the rules can close are returned');
select is(pg_temp.r('r3') -> 'expired', '[]'::jsonb, 'settled, void and declined matches are never expired again');
select results_eq(
  $$select status from public.matches where id in (pg_temp.m('S'), pg_temp.m('V'), pg_temp.m('X')) order by status$$,
  $$values ('declined'::text), ('settled'::text), ('void'::text)$$, 'closed matches keep their status');

-- ---- limit and repeat
select pg_temp.pending('E2');
select pg_temp.pending('E3');
update public.matches set respond_by = now() - interval '1 minute' where id in (pg_temp.m('E2'), pg_temp.m('E3'));
insert into runs select 'r4', public.sweep_due(p_limit => 1);
select results_eq($$select jsonb_array_length(pg_temp.r('r4') -> 'expired'), jsonb_array_length(pg_temp.r('r4') -> 'settle')$$,
  $$values (1, 1)$$, 'p_limit caps each list');
insert into runs select 'r5', public.sweep_due();
select is(jsonb_array_length(pg_temp.r('r5') -> 'expired'), 1, 'the next call expires the one the limit left');
insert into runs select 'r6', public.sweep_due();
select is(pg_temp.r('r6') -> 'expired', '[]'::jsonb, 'a call with nothing due expires nothing');
select ok((pg_temp.r('r6') -> 'settle') @> (pg_temp.r('r3') -> 'settle') and (pg_temp.r('r3') -> 'settle') @> (pg_temp.r('r6') -> 'settle'),
  '… and keeps listing the same matches until the api has closed them');
select is(public.ledger_invariant(), 0::bigint, 'the ledger sums to zero');

-- ---- who may call it
select ok(
  has_function_privilege('service_role', 'public.sweep_due(int, timestamptz)', 'execute')
  and not has_function_privilege('authenticated', 'public.sweep_due(int, timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.sweep_due(int, timestamptz)', 'execute'),
  'only service_role can execute sweep_due');
select ok(
  not has_function_privilege('service_role', 'public.invoke_sweep()', 'execute')
  and not has_function_privilege('authenticated', 'public.invoke_sweep()', 'execute'),
  'nobody but the owner (pg_cron) can execute invoke_sweep');

-- ---- the schedule
select results_eq($$select schedule, command, active from cron.job where jobname = 'versus-sweep'$$,
  $$values ('* * * * *'::text, 'select public.invoke_sweep()'::text, true)$$, 'pg_cron runs the sweep every minute');

-- Without the two Vault secrets the job does nothing: the state of local, test and CI databases.
create temp table q0 on commit drop as select count(*) as n from net.http_request_queue;
select lives_ok($$select public.invoke_sweep()$$, 'invoke_sweep does not fail without its secrets');
select is((select count(*) from net.http_request_queue), (select n from q0), '… and queues no request');

-- With them it queues one POST to the sweep route, carrying the sweep secret and nothing else.
select vault.create_secret('http://api.test/functions/v1/api', 'api_url');
select vault.create_secret('test-sweep-secret', 'sweep_secret');
select public.invoke_sweep();
select results_eq(
  $$select method::text, url, headers ->> 'Authorization' from net.http_request_queue order by id desc limit 1$$,
  $$values ('POST'::text, 'http://api.test/functions/v1/api/internal/sweep'::text, 'Bearer test-sweep-secret'::text)$$,
  'with both secrets set, invoke_sweep queues a POST to /internal/sweep');

select * from finish();
rollback;
