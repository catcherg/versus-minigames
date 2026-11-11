-- 0005 · Phase 3: the time-based transitions and their schedule (ROADMAP §8 timers, task 3.6).
-- sweep_due() does everything time decides on its own: it expires unanswered challenges
-- (refund), ends rounds whose deadline passed (the score stands) and forfeits players who never
-- started before play_by. It returns the matches that are now ready to settle or void; the api
-- function decides those with game-core. pg_cron calls the api route every minute.

create function public.sweep_due(p_limit int default 200, p_now timestamptz default now())
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id      uuid;
  v_expired uuid[] := '{}';
  v_settle  uuid[];
  v_limit   int := least(greatest(coalesce(p_limit, 200), 1), 1000);
begin
  -- 1. Unanswered challenges: refund the challenger. skip locked: a response in flight wins.
  for v_id in
    select id from public.matches
    where status = 'pending' and respond_by < p_now
    order by respond_by limit v_limit
    for update skip locked
  loop
    if public.refund_match(v_id, 'expired') then v_expired := v_expired || v_id; end if;
  end loop;

  -- Steps 2 and 3 take a shared lock on each match first. settle_match and refund_match hold an
  -- exclusive one, so a match that is being closed right now is skipped (the next run sees its
  -- new status) and a player of a settled match is never touched. Actions and /start also take
  -- a shared lock, so they are not held up.

  -- 2. Rounds whose deadline (round limit + grace) has passed: finished, the score stands.
  with due as (
    select m.id from public.matches m
    where m.status = 'active'
      and exists (select 1 from public.match_players p
                  where p.match_id = m.id and p.status = 'playing' and p.deadline_at < p_now)
    for share of m skip locked
  )
  update public.match_players p set status = 'finished', finished_at = p.deadline_at
  from due
  where p.match_id = due.id and p.status = 'playing' and p.deadline_at < p_now;

  -- 3. Players who never started within the 24 h to play: forfeited.
  with due as (
    select m.id from public.matches m
    where m.status = 'active' and m.play_by < p_now
    for share of m skip locked
  )
  update public.match_players p set status = 'forfeited', finished_at = p_now
  from due
  where p.match_id = due.id and p.status = 'waiting';

  -- 4. Active matches the rules can close now: someone forfeited, or nobody is left to play.
  --    This is decided by state, not by time, so it also finds a settle that failed earlier.
  select coalesce(array_agg(id), '{}') into v_settle from (
    select m.id from public.matches m
    where m.status = 'active'
      and (exists (select 1 from public.match_players p
                   where p.match_id = m.id and p.status = 'forfeited')
           or not exists (select 1 from public.match_players p
                          where p.match_id = m.id and p.status in ('waiting', 'playing')))
    order by m.play_by limit v_limit
  ) due;

  return jsonb_build_object('expired', to_jsonb(v_expired), 'settle', to_jsonb(v_settle));
end;
$$;

revoke execute on function public.sweep_due(int, timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.sweep_due(int, timestamptz) to service_role;

-- ------------------------------------------------------------------ schedule

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Calls POST <api_url>/internal/sweep with the sweep secret. Both values live in Vault and are
-- set per environment by a person (see the README, "Scheduled sweep"). Without them this does
-- nothing, which is the state of every local, test and CI database.
create function public.invoke_sweep()
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url    text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'api_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'sweep_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url := v_url || '/internal/sweep',
    headers := jsonb_build_object(
      'Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000);
end;
$$;
revoke execute on function public.invoke_sweep() from public, anon, authenticated, service_role;

select cron.schedule('versus-sweep', '* * * * *', $$select public.invoke_sweep()$$);
