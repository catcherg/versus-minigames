-- 0003 · DEMO SLICE of Phase 3 (demo/mvp branch): one async `dev_tap` match, escrowed in the ledger.
-- Built for the 2026-11-11 presentation without a phase plan or review. Redo it properly in
-- Phase 3. NOT here: match_secrets, match_actions (the input log), ratings, integrity_flags,
-- get_match_view(), forfeits, the sweep, and every timer except the round deadline.
--
-- Like 0002, every function is SECURITY DEFINER and executable only by service_role, which has
-- SELECT only on the tables. Rule violations are SQLSTATE P0001 with an api error code.

create table public.matches (
  id             uuid primary key default gen_random_uuid(),
  game_id        text not null references public.games(id),
  origin         text not null check (origin in ('challenge','invite','quickmatch')),
  play_mode      text not null default 'async' check (play_mode in ('async','live')),
  status         text not null check (status in
                   ('pending','declined','cancelled','expired','active','settled','void')),
  challenger_id  uuid not null references public.profiles(id),
  opponent_id    uuid not null references public.profiles(id),
  stake          int  not null check (stake > 0 and stake % 5 = 0),
  rules_version  int  not null,
  respond_by     timestamptz not null,
  play_by        timestamptz,               -- set on accept
  live_start_at  timestamptz,               -- live mode only
  winner_id      uuid references public.profiles(id),  -- null + settled = draw
  result         jsonb,                     -- scores, pot and fee, written at settle
  created_at     timestamptz not null default now(),
  responded_at   timestamptz,
  settled_at     timestamptz,
  check (challenger_id <> opponent_id)
);
create index matches_challenger on public.matches (challenger_id);
create index matches_opponent on public.matches (opponent_id);

create table public.match_players (
  match_id      uuid not null references public.matches(id) on delete cascade,
  user_id       uuid not null references public.profiles(id),
  status        text not null default 'waiting'
                  check (status in ('waiting','playing','finished','forfeited')),
  started_at    timestamptz,
  deadline_at   timestamptz,                -- started_at + round limit + grace
  finished_at   timestamptz,
  next_seq      int  not null default 0,
  state         jsonb,                      -- server copy of this player's game state
  score         int,
  rating_before int,
  rating_after  int,
  primary key (match_id, user_id)
);

alter table public.accounts    add foreign key (match_id) references public.matches(id);
alter table public.ledger_txns add foreign key (match_id) references public.matches(id);

insert into public.games (id, name, enabled, dev_only) values ('dev_tap', 'Tap Race', true, true);

-- ------------------------------------------------------------------ row-level security

alter table public.matches       enable row level security;
alter table public.match_players enable row level security;   -- no policy: no client access

-- Demo shortcut: scores live only in match_players (unreadable) until `result` is written at
-- settle, so a participant cannot see the opponent's score early.
create policy matches_read_own on public.matches
  for select to authenticated using ((select auth.uid()) in (challenger_id, opponent_id));

revoke all on table public.matches, public.match_players from public, anon, authenticated, service_role;
grant select on table public.matches to authenticated;
grant select on table public.matches, public.match_players to service_role;

-- ------------------------------------------------------------------ money

-- Moves the match stake from the user to the match's escrow account. Idempotent per user.
create function public.lock_stake(p_match_id uuid, p_user_id uuid)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_stake  int;
  v_escrow bigint;
  v_user   bigint;
begin
  select stake into v_stake from public.matches
    where id = p_match_id and p_user_id in (challenger_id, opponent_id);
  if not found then raise exception using errcode = 'P0001', message = 'match_not_found'; end if;

  select id into v_user from public.accounts where user_id = p_user_id;
  if not found then raise exception using errcode = 'P0001', message = 'insufficient_funds'; end if;
  insert into public.accounts (kind, match_id) values ('escrow', p_match_id)
    on conflict (match_id) do nothing;
  select id into v_escrow from public.accounts where match_id = p_match_id;

  return public.post_txn('stake_lock', p_match_id,
    format('stake_lock:%s:%s', p_match_id, p_user_id), jsonb_build_array(
      jsonb_build_object('account_id', v_user, 'amount', -v_stake),
      jsonb_build_object('account_id', v_escrow, 'amount', v_stake)));
end;
$$;

-- Ledger entries that empty the escrow back to whoever paid in, or null when it is empty.
create function public.stake_refund_entries(p_match_id uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_agg(jsonb_build_object('account_id', x.account_id, 'amount', x.amount))
  from (
    select e.account_id, -sum(e.amount) as amount
    from public.ledger_entries e
    join public.ledger_txns t on t.id = e.txn_id
    where t.match_id = p_match_id and t.kind = 'stake_lock'
    group by e.account_id
  ) x
  where exists (select 1 from public.accounts a where a.match_id = p_match_id and a.balance > 0);
$$;

-- Returns the escrow to whoever paid in and closes the match. False if it was already closed.
create function public.refund_match(p_match_id uuid, p_new_status text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_status  text;
  v_entries jsonb;
begin
  if p_new_status not in ('declined','cancelled','expired','void') then
    raise exception 'refund_match: bad status %', p_new_status;
  end if;
  select status into v_status from public.matches where id = p_match_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'match_not_found'; end if;
  if v_status not in ('pending','active') then return false; end if;

  v_entries := public.stake_refund_entries(p_match_id);
  if v_entries is not null then
    perform public.post_txn('refund', p_match_id, 'refund:' || p_match_id, v_entries);
  end if;
  update public.matches set status = p_new_status where id = p_match_id;
  return true;
end;
$$;

-- Pays out an active match whose players have both finished. The winner (null = draw) is decided
-- by game-core in the api function. Calling it again returns false and moves nothing.
create function public.settle_match(p_match_id uuid, p_winner_id uuid, p_result jsonb)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_m      public.matches;
  v_escrow bigint;
  v_pot    bigint;
  v_fee    bigint := 0;
  v_winner bigint;
  v_house  bigint;
begin
  select * into v_m from public.matches where id = p_match_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'match_not_found'; end if;
  if v_m.status = 'settled' then return false; end if;
  if v_m.status <> 'active' then
    raise exception using errcode = 'P0001', message = 'match_not_active';
  end if;
  if (select count(*) from public.match_players
      where match_id = p_match_id and status = 'finished') <> 2 then
    raise exception using errcode = 'P0001', message = 'match_not_finished';
  end if;
  if p_winner_id is not null and p_winner_id not in (v_m.challenger_id, v_m.opponent_id) then
    raise exception 'settle_match: winner is not a participant';
  end if;

  select id, balance into v_escrow, v_pot from public.accounts where match_id = p_match_id;
  if p_winner_id is null then
    -- Draw: both stakes back in full, no fee.
    perform public.post_txn('refund', p_match_id, 'settle:' || p_match_id,
      public.stake_refund_entries(p_match_id));
  else
    v_fee := v_pot * 1000 / 10000;            -- floor(pot × 10%), ECONOMY.FEE_BPS
    select id into v_winner from public.accounts where user_id = p_winner_id;
    select id into v_house from public.accounts where kind = 'house';
    perform public.post_txn('settle', p_match_id, 'settle:' || p_match_id,
      (select jsonb_agg(e) from jsonb_array_elements(jsonb_build_array(
         jsonb_build_object('account_id', v_escrow, 'amount', -v_pot),
         jsonb_build_object('account_id', v_winner, 'amount', v_pot - v_fee),
         jsonb_build_object('account_id', v_house, 'amount', v_fee))) e
       where (e ->> 'amount')::bigint <> 0));
  end if;

  update public.matches set
    status = 'settled',
    winner_id = p_winner_id,
    result = coalesce(p_result, '{}'::jsonb)
             || jsonb_build_object('pot', v_pot, 'fee', v_fee, 'winner_receives', v_pot - v_fee),
    settled_at = now()
  where id = p_match_id;
  return true;
end;
$$;

-- ------------------------------------------------------------------ challenge flow

-- Creates a pending challenge and locks the challenger's stake, in one transaction.
create function public.create_challenge(p_challenger uuid, p_opponent uuid, p_game_id text, p_stake int)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_game  public.games;
  v_match uuid;
begin
  select * into v_game from public.games where id = p_game_id and enabled;
  if not found then raise exception using errcode = 'P0001', message = 'game_not_available'; end if;
  if p_stake is null or p_stake < v_game.min_stake or p_stake > v_game.max_stake or p_stake % 5 <> 0 then
    raise exception using errcode = 'P0001', message = 'invalid_stake';
  end if;
  if not exists (select 1 from public.friendships
                 where user_a = least(p_challenger, p_opponent)
                   and user_b = greatest(p_challenger, p_opponent)
                   and status = 'accepted') then
    raise exception using errcode = 'P0001', message = 'not_friends';
  end if;

  insert into public.matches (game_id, origin, status, challenger_id, opponent_id, stake,
                              rules_version, respond_by)
  values (p_game_id, 'challenge', 'pending', p_challenger, p_opponent, p_stake,
          v_game.rules_version, now() + interval '24 hours')
  returning id into v_match;
  perform public.lock_stake(v_match, p_challenger);
  return v_match;
end;
$$;

-- The opponent accepts (locks their stake, match becomes active) or declines (refund).
create function public.respond_challenge(p_match_id uuid, p_user_id uuid, p_accept boolean)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_m public.matches;
begin
  select * into v_m from public.matches where id = p_match_id for update;
  if not found or p_user_id not in (v_m.challenger_id, v_m.opponent_id) then
    raise exception using errcode = 'P0001', message = 'match_not_found';
  end if;
  if p_user_id <> v_m.opponent_id then
    raise exception using errcode = 'P0001', message = 'not_recipient';
  end if;
  if v_m.status <> 'pending' then
    raise exception using errcode = 'P0001', message = 'match_not_pending';
  end if;

  if not p_accept then
    perform public.refund_match(p_match_id, 'declined');
    update public.matches set responded_at = now() where id = p_match_id;
    return 'declined';
  end if;

  perform public.lock_stake(p_match_id, p_user_id);
  update public.matches set status = 'active', responded_at = now(),
    play_by = now() + interval '24 hours' where id = p_match_id;
  insert into public.match_players (match_id, user_id)
  values (p_match_id, v_m.challenger_id), (p_match_id, v_m.opponent_id);
  return 'active';
end;
$$;

-- ------------------------------------------------------------------ playing a round

-- What the api function needs to judge one action: statuses, the stored state, and the
-- server-measured time since this player's round started.
create function public.match_player_context(p_match_id uuid, p_user_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_m public.matches;
  v_p public.match_players;
  v_now timestamptz := clock_timestamp();
begin
  select * into v_m from public.matches where id = p_match_id;
  if not found or p_user_id not in (v_m.challenger_id, v_m.opponent_id) then
    raise exception using errcode = 'P0001', message = 'match_not_found';
  end if;
  select * into v_p from public.match_players where match_id = p_match_id and user_id = p_user_id;
  return jsonb_build_object(
    'game_id', v_m.game_id,
    'match_status', v_m.status,
    'player_status', v_p.status,
    'state', v_p.state,
    'next_seq', v_p.next_seq,
    'score', v_p.score,
    'elapsed_ms', floor(extract(epoch from (v_now - v_p.started_at)) * 1000)::bigint,
    'started_at_ms', floor(extract(epoch from v_p.started_at) * 1000)::bigint,
    'deadline_at_ms', floor(extract(epoch from v_p.deadline_at) * 1000)::bigint,
    'server_now_ms', floor(extract(epoch from v_now) * 1000)::bigint);
end;
$$;

-- Starts this player's clock (once). Returns match_player_context().
create function public.start_match(p_match_id uuid, p_user_id uuid, p_round_limit_ms int, p_state jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ctx jsonb := public.match_player_context(p_match_id, p_user_id);
  v_now timestamptz := clock_timestamp();
begin
  if v_ctx ->> 'match_status' <> 'active' then
    raise exception using errcode = 'P0001', message = 'match_not_active';
  end if;
  update public.match_players set
    status = 'playing', started_at = v_now, state = p_state, score = 0,
    deadline_at = v_now + (p_round_limit_ms + 5000) * interval '1 millisecond'
  where match_id = p_match_id and user_id = p_user_id and status = 'waiting';
  return public.match_player_context(p_match_id, p_user_id);
end;
$$;

-- Stores the result of one action, only if p_expected_seq is still the player's next seq
-- (optimistic concurrency: the api function retries on false). False also when not playing.
create function public.apply_action(p_match_id uuid, p_user_id uuid, p_expected_seq int,
                                    p_state jsonb, p_score int, p_finished boolean)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.match_players set
    state = p_state, score = p_score, next_seq = next_seq + 1,
    status = case when p_finished then 'finished' else status end,
    finished_at = case when p_finished then clock_timestamp() else finished_at end
  where match_id = p_match_id and user_id = p_user_id
    and status = 'playing' and next_seq = p_expected_seq;
  return found;
end;
$$;

revoke execute on function
  public.lock_stake(uuid, uuid),
  public.stake_refund_entries(uuid),
  public.refund_match(uuid, text),
  public.settle_match(uuid, uuid, jsonb),
  public.create_challenge(uuid, uuid, text, int),
  public.respond_challenge(uuid, uuid, boolean),
  public.match_player_context(uuid, uuid),
  public.start_match(uuid, uuid, int, jsonb),
  public.apply_action(uuid, uuid, int, jsonb, int, boolean)
  from public, anon, authenticated, service_role;
grant execute on function
  public.lock_stake(uuid, uuid),
  public.refund_match(uuid, text),
  public.settle_match(uuid, uuid, jsonb),
  public.create_challenge(uuid, uuid, text, int),
  public.respond_challenge(uuid, uuid, boolean),
  public.match_player_context(uuid, uuid),
  public.start_match(uuid, uuid, int, jsonb),
  public.apply_action(uuid, uuid, int, jsonb, int, boolean)
  to service_role;
