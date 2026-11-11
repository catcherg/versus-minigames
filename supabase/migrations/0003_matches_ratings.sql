-- 0003 · Phase 3: matches, secrets, players, actions, ratings, integrity flags (ROADMAP §7, task 3.3).
-- Clients read their own matches and actions and everyone's ratings. They write nothing here.
-- service_role has SELECT only: every write goes through the SECURITY DEFINER functions in 0004.
-- Rule violations are SQLSTATE P0001 with a code as the message, as in 0001 and 0002.

-- ------------------------------------------------------------------ tables

create table public.matches (
  id             uuid primary key default gen_random_uuid(),
  game_id        text not null references public.games(id),
  origin         text not null check (origin in ('challenge', 'invite', 'quickmatch')),
  play_mode      text not null default 'async' check (play_mode in ('async', 'live')),
  status         text not null check (status in
                   ('pending', 'declined', 'cancelled', 'expired', 'active', 'settled', 'void')),
  challenger_id  uuid not null references public.profiles(id),
  opponent_id    uuid not null references public.profiles(id),
  stake          int  not null check (stake > 0 and stake % 5 = 0),
  rules_version  int  not null,
  respond_by     timestamptz not null,
  play_by        timestamptz,               -- set on accept
  live_start_at  timestamptz,               -- live mode only (Phase 5)
  winner_id      uuid references public.profiles(id),  -- null while unsettled; null + settled = draw
  result         jsonb,                     -- scores, reason, pot and fee, written at settle
  created_at     timestamptz not null default now(),
  responded_at   timestamptz,
  settled_at     timestamptz,
  check (challenger_id <> opponent_id),
  check (winner_id is null or winner_id in (challenger_id, opponent_id)),
  check (winner_id is null or status = 'settled')
);
create index matches_challenger_idx on public.matches (challenger_id, created_at desc);
create index matches_opponent_idx   on public.matches (opponent_id, created_at desc);
create index matches_pending_idx    on public.matches (respond_by) where status = 'pending';
create index matches_active_idx     on public.matches (play_by) where status = 'active';

create table public.match_secrets (          -- no client access at all
  match_id  uuid primary key references public.matches(id) on delete cascade,
  seed      text not null,
  config    jsonb not null                   -- full round config incl. answers / word lists
);

create table public.match_players (
  match_id      uuid not null references public.matches(id) on delete cascade,
  user_id       uuid not null references public.profiles(id),
  status        text not null default 'waiting'
                  check (status in ('waiting', 'playing', 'finished', 'forfeited')),
  started_at    timestamptz,                 -- /start + the countdown
  deadline_at   timestamptz,                 -- started_at + round limit + grace
  finished_at   timestamptz,
  next_seq      int  not null default 0 check (next_seq >= 0),
  state         jsonb,                       -- server copy of this player's game state
  score         int,
  rating_before int,
  rating_after  int,
  primary key (match_id, user_id)
);
create index match_players_user_idx    on public.match_players (user_id);
create index match_players_playing_idx on public.match_players (deadline_at) where status = 'playing';

create table public.match_actions (          -- append-only input log
  match_id    uuid not null,
  user_id     uuid not null,
  seq         int  not null check (seq >= 0),
  action      jsonb not null,
  outcome     jsonb not null,
  elapsed_ms  int  not null,                 -- server-measured since started_at
  received_at timestamptz not null default now(),
  primary key (match_id, user_id, seq),
  foreign key (match_id, user_id) references public.match_players(match_id, user_id)
);

create table public.ratings (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  game_id     text not null references public.games(id),
  rating      int  not null default 1200,    -- ELO.INITIAL
  rated_games int  not null default 0 check (rated_games >= 0),
  updated_at  timestamptz not null default now(),
  primary key (user_id, game_id)
);

create table public.integrity_flags (
  id         bigint generated always as identity primary key,
  match_id   uuid not null references public.matches(id),
  user_id    uuid not null references public.profiles(id),
  rule       text not null,
  details    jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.accounts    add foreign key (match_id) references public.matches(id);
alter table public.ledger_txns add foreign key (match_id) references public.matches(id);

-- The input log is evidence: it can be added to, never changed.
create function public.match_actions_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = 'match_actions_append_only';
end;
$$;
create trigger match_actions_append_only before update or delete on public.match_actions
  for each row execute function public.match_actions_append_only();
create trigger match_actions_no_truncate before truncate on public.match_actions
  for each statement execute function public.match_actions_append_only();

-- ------------------------------------------------------------------ games

-- In the migration, not seed.sql, so hosted projects get the rows too. Later phases enable games
-- with an UPDATE in their own migration.
insert into public.games (id, name, enabled, dev_only, supports_live) values
  ('dev_tap',   'Tap Race',  true,  true,  false),
  ('darts',     'Darts',     false, false, false),
  ('trivia',    'Trivia',    false, false, true),
  ('word_race', 'Word Race', false, false, false),
  ('pool',      'Pool',      false, false, false);

-- ------------------------------------------------------------------ row-level security

alter table public.matches         enable row level security;
alter table public.match_secrets   enable row level security;   -- no policy: no client access
alter table public.match_players   enable row level security;   -- no policy: use get_match_view()
alter table public.match_actions   enable row level security;
alter table public.ratings         enable row level security;
alter table public.integrity_flags enable row level security;   -- no policy: no client access

create policy matches_read_own on public.matches
  for select to authenticated using ((select auth.uid()) in (challenger_id, opponent_id));
create policy match_actions_read_own on public.match_actions
  for select to authenticated using (user_id = (select auth.uid()));
create policy ratings_read on public.ratings
  for select to authenticated using (true);

revoke all on table public.matches, public.match_secrets, public.match_players,
  public.match_actions, public.ratings, public.integrity_flags
  from public, anon, authenticated, service_role;
grant select on table public.matches, public.match_actions, public.ratings to authenticated;
grant select on table public.matches, public.match_secrets, public.match_players,
  public.match_actions, public.ratings, public.integrity_flags to service_role;

-- The app follows its matches over Realtime (task 3.7). Postgres Changes checks the SELECT
-- policy for every event, so only the two players receive a match's changes. A match row never
-- holds a score before it is settled.
alter publication supabase_realtime add table public.matches;

-- ------------------------------------------------------------------ read functions

-- The match as one participant may see it. The opponent's score is hidden in async mode until
-- the viewer has finished or forfeited, or the match is over (ROADMAP §3.11). Game state, the
-- seed and the config are never part of the view.
create function public.match_view_for(p_match_id uuid, p_user_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_m      public.matches;
  v_me     public.match_players;
  v_them   public.match_players;
  v_other  uuid;
  v_reveal boolean;
begin
  select * into v_m from public.matches where id = p_match_id;
  if not found or p_user_id is null or p_user_id not in (v_m.challenger_id, v_m.opponent_id) then
    raise exception using errcode = 'P0001', message = 'match_not_found';
  end if;
  v_other := case when p_user_id = v_m.challenger_id then v_m.opponent_id else v_m.challenger_id end;
  select * into v_me   from public.match_players where match_id = p_match_id and user_id = p_user_id;
  select * into v_them from public.match_players where match_id = p_match_id and user_id = v_other;
  v_reveal := v_m.status in ('settled', 'void')
           or v_m.play_mode = 'live'
           or coalesce(v_me.status in ('finished', 'forfeited'), false);

  return jsonb_build_object(
    'id', v_m.id, 'game_id', v_m.game_id, 'origin', v_m.origin, 'play_mode', v_m.play_mode,
    'status', v_m.status, 'stake', v_m.stake, 'rules_version', v_m.rules_version,
    'challenger_id', v_m.challenger_id, 'opponent_id', v_m.opponent_id,
    'respond_by', v_m.respond_by, 'play_by', v_m.play_by, 'live_start_at', v_m.live_start_at,
    'winner_id', v_m.winner_id, 'result', v_m.result,
    'created_at', v_m.created_at, 'responded_at', v_m.responded_at, 'settled_at', v_m.settled_at,
    'server_now', clock_timestamp(),
    'me', jsonb_build_object(
      'user_id', p_user_id, 'status', v_me.status, 'score', v_me.score,
      'started_at', v_me.started_at, 'deadline_at', v_me.deadline_at,
      'finished_at', v_me.finished_at,
      'rating_before', v_me.rating_before, 'rating_after', v_me.rating_after),
    'opponent', jsonb_build_object(
      'user_id', v_other, 'status', v_them.status,
      'score', case when v_reveal then v_them.score end,
      'started_at', v_them.started_at, 'finished_at', v_them.finished_at,
      'rating_before', v_them.rating_before, 'rating_after', v_them.rating_after));
end;
$$;

-- For the app: the caller is always auth.uid(), so nobody can ask for another player's view.
create function public.get_match_view(p_match_id uuid)
returns jsonb
language sql security definer set search_path = '' as $$
  select public.match_view_for(p_match_id, (select auth.uid()));
$$;

-- For Home: the caller's newest matches as views, newest first. At most 100.
create function public.get_my_match_views(p_limit int default 50)
returns jsonb
language sql security definer set search_path = '' as $$
  select coalesce(
    jsonb_agg(public.match_view_for(m.id, (select auth.uid())) order by m.created_at desc),
    '[]'::jsonb)
  from (
    select id, created_at from public.matches
    where (select auth.uid()) in (challenger_id, opponent_id)
    order by created_at desc
    limit least(greatest(coalesce(p_limit, 50), 1), 100)
  ) m;
$$;

revoke execute on function
  public.match_actions_append_only(),
  public.match_view_for(uuid, uuid),
  public.get_match_view(uuid),
  public.get_my_match_views(int)
  from public, anon, authenticated, service_role;
grant execute on function public.match_view_for(uuid, uuid) to service_role;
grant execute on function public.get_match_view(uuid), public.get_my_match_views(int) to authenticated;
