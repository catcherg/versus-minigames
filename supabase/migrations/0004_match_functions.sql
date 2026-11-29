-- 0004 · Phase 3: the functions that lock stakes, record play and settle (ROADMAP §7, §8, task 3.4).
-- Every function is SECURITY DEFINER with an empty search_path and is executable only by
-- service_role (lock_stake and stake_refund_entries by nobody: other functions call them).
-- The api Edge Function decides rules with game-core and passes the result in; these functions
-- check what can be checked without the rules and write everything in one transaction.
-- Lock order everywhere: matches row, then match_players rows, then accounts (inside post_txn).

-- ------------------------------------------------------------------ money

-- Moves the match stake from the user to the match's escrow account. Idempotent per user.
create function public.lock_stake(p_match_id uuid, p_user_id uuid)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_stake  int;
  v_user   bigint;
  v_escrow bigint;
begin
  select stake into v_stake from public.matches
   where id = p_match_id and p_user_id in (challenger_id, opponent_id);
  if not found then raise exception using errcode = 'P0001', message = 'match_not_found'; end if;
  select id into v_user from public.accounts where user_id = p_user_id;
  if not found then raise exception using errcode = 'P0001', message = 'profile_required'; end if;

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

-- Returns the escrow to whoever paid in and closes the match. declined / cancelled / expired
-- close a pending match; void closes an active one. False when the match is already closed.
create function public.refund_match(p_match_id uuid, p_new_status text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_status  text;
  v_entries jsonb;
begin
  if p_new_status not in ('declined', 'cancelled', 'expired', 'void') then
    raise exception 'refund_match: bad status %', p_new_status;
  end if;
  select status into v_status from public.matches where id = p_match_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'match_not_found'; end if;
  if v_status not in ('pending', 'active') then return false; end if;
  if p_new_status = 'void' and v_status <> 'active' then
    raise exception using errcode = 'P0001', message = 'match_not_active';
  end if;
  if p_new_status <> 'void' and v_status <> 'pending' then
    raise exception using errcode = 'P0001', message = 'match_not_pending';
  end if;

  v_entries := public.stake_refund_entries(p_match_id);
  if v_entries is not null then
    perform public.post_txn('refund', p_match_id, 'refund:' || p_match_id, v_entries);
  end if;
  update public.matches set
    status = p_new_status,
    responded_at = case when p_new_status = 'declined' then now() else responded_at end,
    settled_at   = case when p_new_status = 'void' then now() else settled_at end
  where id = p_match_id;
  return true;
end;
$$;

-- Pays out an active match. The winner (null = draw), the result and the new ratings come from
-- game-core in the api function. This function refuses a call the stored statuses and scores
-- do not allow, so a wrong call fails instead of paying the wrong person. A second call
-- returns false and moves nothing.
create function public.settle_match(
  p_match_id uuid, p_winner_id uuid, p_result jsonb, p_ratings jsonb default null)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_m       public.matches;
  v_c       public.match_players;   -- challenger
  v_o       public.match_players;   -- opponent
  v_w       public.match_players;   -- winner
  v_l       public.match_players;   -- loser
  v_escrow  bigint;
  v_pot     bigint;
  v_fee     bigint := 0;
  v_winner  bigint;
  v_house   bigint;
  v_r       record;
  v_current int;
begin
  select * into v_m from public.matches where id = p_match_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'match_not_found'; end if;
  if v_m.status = 'settled' then return false; end if;
  if v_m.status <> 'active' then
    raise exception using errcode = 'P0001', message = 'match_not_active';
  end if;

  select * into v_c from public.match_players
   where match_id = p_match_id and user_id = v_m.challenger_id for update;
  select * into v_o from public.match_players
   where match_id = p_match_id and user_id = v_m.opponent_id for update;

  if p_winner_id is null then
    if v_c.status <> 'finished' or v_o.status <> 'finished' or v_c.score is distinct from v_o.score then
      raise exception 'settle_match: a draw needs two finished players with equal scores';
    end if;
  else
    if p_winner_id = v_m.challenger_id then v_w := v_c; v_l := v_o;
    elsif p_winner_id = v_m.opponent_id then v_w := v_o; v_l := v_c;
    else raise exception 'settle_match: the winner is not in this match';
    end if;
    if v_w.status = 'forfeited' then
      raise exception 'settle_match: a player who forfeited cannot win';
    end if;
    if v_l.status <> 'forfeited'
       and not (v_w.status = 'finished' and v_l.status = 'finished' and v_w.score >= v_l.score) then
      raise exception 'settle_match: the scores and statuses do not allow this winner';
    end if;
  end if;

  -- Ratings are all or nothing: one change for each of the two players, or none (unrated game).
  if p_ratings is not null and (
       jsonb_typeof(p_ratings) <> 'array'
       or jsonb_array_length(p_ratings) <> 2
       or (select count(distinct e ->> 'user_id') from jsonb_array_elements(p_ratings) e) <> 2) then
    raise exception 'settle_match: ratings must name both players once';
  end if;

  select id, balance into v_escrow, v_pot from public.accounts where match_id = p_match_id;
  if v_pot is distinct from 2 * v_m.stake::bigint then
    raise exception 'settle_match: escrow holds %, expected %', v_pot, 2 * v_m.stake;
  end if;

  if p_winner_id is null then
    -- Draw: both stakes back in full, no fee.
    perform public.post_txn('refund', p_match_id, 'settle:' || p_match_id,
      public.stake_refund_entries(p_match_id));
  else
    v_fee := v_pot * 1000 / 10000;                       -- floor(pot × 10%), ECONOMY.FEE_BPS
    select id into v_winner from public.accounts where user_id = p_winner_id;
    select id into v_house from public.accounts where kind = 'house';
    perform public.post_txn('settle', p_match_id, 'settle:' || p_match_id, jsonb_build_array(
      jsonb_build_object('account_id', v_escrow, 'amount', -v_pot),
      jsonb_build_object('account_id', v_winner, 'amount', v_pot - v_fee),
      jsonb_build_object('account_id', v_house, 'amount', v_fee)));
  end if;

  -- Ratings, in user id order so two settles can never deadlock. `before` must still be the
  -- player's rating: if another match changed it, the api function reads again and retries.
  for v_r in
    select (e ->> 'user_id')::uuid as user_id, (e ->> 'before')::int as before, (e ->> 'after')::int as after
    from jsonb_array_elements(coalesce(p_ratings, '[]'::jsonb)) e
    order by 1
  loop
    if v_r.user_id not in (v_m.challenger_id, v_m.opponent_id) then
      raise exception 'settle_match: rating for a user who is not in this match';
    end if;
    insert into public.ratings (user_id, game_id) values (v_r.user_id, v_m.game_id)
      on conflict (user_id, game_id) do nothing;
    select rating into v_current from public.ratings
     where user_id = v_r.user_id and game_id = v_m.game_id for update;
    if v_current <> v_r.before then
      raise exception using errcode = 'P0001', message = 'rating_stale';
    end if;
    update public.ratings set rating = v_r.after, rated_games = rated_games + 1, updated_at = now()
     where user_id = v_r.user_id and game_id = v_m.game_id;
    update public.match_players set rating_before = v_r.before, rating_after = v_r.after
     where match_id = p_match_id and user_id = v_r.user_id;
  end loop;

  update public.matches set
    status = 'settled',
    winner_id = p_winner_id,
    result = coalesce(p_result, '{}'::jsonb)
             || jsonb_build_object('pot', v_pot, 'fee', v_fee)
             || case when p_winner_id is null then '{}'::jsonb
                     else jsonb_build_object('winner_receives', v_pot - v_fee) end,
    settled_at = now()
  where id = p_match_id;
  return true;
end;
$$;

-- ------------------------------------------------------------------ challenge flow

-- Creates a pending challenge and locks the challenger's stake, in one transaction.
create function public.create_challenge(
  p_challenger uuid, p_opponent uuid, p_game_id text, p_stake int, p_origin text default 'challenge')
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_game  public.games;
  v_match uuid;
begin
  if p_origin not in ('challenge', 'invite') then
    raise exception 'create_challenge: bad origin %', p_origin;
  end if;
  select * into v_game from public.games where id = p_game_id and enabled;
  if not found then raise exception using errcode = 'P0001', message = 'game_not_available'; end if;
  if p_stake is null or p_stake < v_game.min_stake or p_stake > v_game.max_stake
     or p_stake % 5 <> 0 then                            -- ECONOMY.STAKE_STEP
    raise exception using errcode = 'P0001', message = 'invalid_stake';
  end if;
  if p_challenger <> p_opponent
     and not exists (select 1 from public.profiles where id = p_opponent) then
    raise exception using errcode = 'P0001', message = 'user_not_found';
  end if;
  if not exists (select 1 from public.friendships
                 where user_a = least(p_challenger, p_opponent)
                   and user_b = greatest(p_challenger, p_opponent)
                   and status = 'accepted') then
    raise exception using errcode = 'P0001', message = 'not_friends';
  end if;

  insert into public.matches (game_id, origin, status, challenger_id, opponent_id, stake,
                              rules_version, respond_by)
  values (p_game_id, p_origin, 'pending', p_challenger, p_opponent, p_stake,
          v_game.rules_version, now() + interval '24 hours')   -- TIMERS.RESPOND_BY_H
  returning id into v_match;
  perform public.lock_stake(v_match, p_challenger);
  return v_match;
end;
$$;

-- The opponent declines (refund) or accepts: their stake is locked, the seed and config are
-- stored, both player rows are created and the match becomes active, all in one transaction.
create function public.respond_challenge(
  p_match_id uuid, p_user_id uuid, p_accept boolean, p_seed text default null, p_config jsonb default null)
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
  if now() > v_m.respond_by then
    raise exception using errcode = 'P0001', message = 'challenge_expired';
  end if;

  if not p_accept then
    perform public.refund_match(p_match_id, 'declined');
    return 'declined';
  end if;

  if p_seed is null or p_config is null then
    raise exception 'respond_challenge: accepting needs a seed and a config';
  end if;
  perform public.lock_stake(p_match_id, p_user_id);
  insert into public.match_secrets (match_id, seed, config) values (p_match_id, p_seed, p_config);
  insert into public.match_players (match_id, user_id)
  values (p_match_id, v_m.challenger_id), (p_match_id, v_m.opponent_id);
  update public.matches set
    status = 'active', responded_at = now(),
    play_by = now() + interval '24 hours'                -- TIMERS.PLAY_BY_H
  where id = p_match_id;
  return 'active';
end;
$$;

-- The challenger takes back a challenge nobody has answered yet.
create function public.cancel_challenge(p_match_id uuid, p_user_id uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_m public.matches;
begin
  select * into v_m from public.matches where id = p_match_id for update;
  if not found or p_user_id not in (v_m.challenger_id, v_m.opponent_id) then
    raise exception using errcode = 'P0001', message = 'match_not_found';
  end if;
  if p_user_id <> v_m.challenger_id then
    raise exception using errcode = 'P0001', message = 'not_challenger';
  end if;
  if v_m.status <> 'pending' then
    raise exception using errcode = 'P0001', message = 'match_not_pending';
  end if;
  return public.refund_match(p_match_id, 'cancelled');
end;
$$;

-- ------------------------------------------------------------------ playing a round

-- What the api function needs to judge one action: statuses, the stored state and config, and
-- the time since this player's round started, measured by the database clock.
create function public.match_player_context(p_match_id uuid, p_user_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_m   public.matches;
  v_p   public.match_players;
  v_now timestamptz := clock_timestamp();
begin
  select * into v_m from public.matches where id = p_match_id;
  if not found or p_user_id is null or p_user_id not in (v_m.challenger_id, v_m.opponent_id) then
    raise exception using errcode = 'P0001', message = 'match_not_found';
  end if;
  select * into v_p from public.match_players where match_id = p_match_id and user_id = p_user_id;
  return jsonb_build_object(
    'game_id', v_m.game_id,
    'match_status', v_m.status,
    'play_by', v_m.play_by,
    'player_status', v_p.status,
    'state', v_p.state,
    'next_seq', v_p.next_seq,
    'score', v_p.score,
    'config', (select s.config from public.match_secrets s where s.match_id = p_match_id),
    'elapsed_ms', floor(extract(epoch from (v_now - v_p.started_at)) * 1000)::bigint,
    'started_at', v_p.started_at,
    'deadline_at', v_p.deadline_at,
    'past_deadline', coalesce(v_now > v_p.deadline_at, false),
    'server_now', v_now);
end;
$$;

-- Starts this player's clock, once. The round begins p_lead_ms from now (the countdown) and
-- actions are accepted until p_round_ms after that (round limit + grace). Calling it again
-- changes nothing and returns the same context, so the app can re-enter a round.
create function public.start_round(
  p_match_id uuid, p_user_id uuid, p_state jsonb, p_round_ms int, p_lead_ms int)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_m     public.matches;
  v_now   timestamptz := clock_timestamp();
  v_start timestamptz;
begin
  select * into v_m from public.matches where id = p_match_id for share;
  if not found or p_user_id is null or p_user_id not in (v_m.challenger_id, v_m.opponent_id) then
    raise exception using errcode = 'P0001', message = 'match_not_found';
  end if;
  if v_m.status <> 'active' then
    raise exception using errcode = 'P0001', message = 'match_not_active';
  end if;
  if p_round_ms is null or p_round_ms <= 0 or p_round_ms > 125000 or p_lead_ms is null
     or p_lead_ms < 0 or p_lead_ms > 10000 then          -- LIMITS.MAX_ROUND_MS + grace
    raise exception 'start_round: bad timing % / %', p_round_ms, p_lead_ms;
  end if;

  v_start := v_now + p_lead_ms * interval '1 millisecond';
  update public.match_players set
    status = 'playing', started_at = v_start, state = p_state, score = 0,
    deadline_at = v_start + p_round_ms * interval '1 millisecond'
  where match_id = p_match_id and user_id = p_user_id and status = 'waiting'
    and v_now <= v_m.play_by;
  if not found and exists (select 1 from public.match_players
                           where match_id = p_match_id and user_id = p_user_id and status = 'waiting') then
    raise exception using errcode = 'P0001', message = 'play_window_closed';
  end if;
  return public.match_player_context(p_match_id, p_user_id);
end;
$$;

-- Stores one judged action: the input log row and the player's new state and score, only if
-- p_seq is still the player's next action number and the deadline has not passed.
create function public.record_action(
  p_match_id uuid, p_user_id uuid, p_seq int, p_action jsonb, p_outcome jsonb,
  p_elapsed_ms int, p_state jsonb, p_score int, p_finished boolean)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
  v_p      public.match_players;
  v_now    timestamptz := clock_timestamp();
begin
  -- A shared lock: actions of both players run side by side, a settle waits for them.
  select status into v_status from public.matches
   where id = p_match_id and p_user_id in (challenger_id, opponent_id) for share;
  if not found then raise exception using errcode = 'P0001', message = 'match_not_found'; end if;
  if v_status <> 'active' then
    raise exception using errcode = 'P0001', message = 'match_not_active';
  end if;

  select * into v_p from public.match_players
   where match_id = p_match_id and user_id = p_user_id for update;
  if v_p.status is distinct from 'playing' then
    raise exception using errcode = 'P0001', message = 'not_playing';
  end if;
  if v_p.next_seq <> p_seq then
    raise exception using errcode = 'P0001', message = 'seq_conflict';
  end if;
  if v_now > v_p.deadline_at then
    raise exception using errcode = 'P0001', message = 'round_over';
  end if;

  insert into public.match_actions (match_id, user_id, seq, action, outcome, elapsed_ms)
  values (p_match_id, p_user_id, p_seq, p_action, p_outcome, p_elapsed_ms);
  update public.match_players set
    state = p_state, score = p_score, next_seq = next_seq + 1,
    status = case when p_finished then 'finished' else status end,
    finished_at = case when p_finished then v_now else finished_at end
  where match_id = p_match_id and user_id = p_user_id;
  return true;
end;
$$;

-- Ends a round whose time is up: the score stands. The api function decides when (the game
-- says the round is over, or the deadline has passed). False when the player is not playing.
create function public.finish_round(p_match_id uuid, p_user_id uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.match_players p set
    status = 'finished', finished_at = least(clock_timestamp(), p.deadline_at)
  from public.matches m
  where m.id = p.match_id and m.status = 'active'
    and p.match_id = p_match_id and p.user_id = p_user_id and p.status = 'playing';
  return found;
end;
$$;

-- The player gives up. False when they have already finished or forfeited.
create function public.forfeit_player(p_match_id uuid, p_user_id uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
begin
  select status into v_status from public.matches
   where id = p_match_id and p_user_id in (challenger_id, opponent_id) for share;
  if not found then raise exception using errcode = 'P0001', message = 'match_not_found'; end if;
  if v_status <> 'active' then
    raise exception using errcode = 'P0001', message = 'match_not_active';
  end if;
  update public.match_players set status = 'forfeited', finished_at = clock_timestamp()
   where match_id = p_match_id and user_id = p_user_id and status in ('waiting', 'playing');
  return found;
end;
$$;

-- Everything the api function needs to decide a settlement in one read. Null for an unknown id.
create function public.settle_context(p_match_id uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'status', m.status, 'game_id', m.game_id, 'stake', m.stake,
    'challenger_id', m.challenger_id, 'opponent_id', m.opponent_id,
    'config', (select s.config from public.match_secrets s where s.match_id = m.id),
    'players', (
      select jsonb_agg(jsonb_build_object(
        'user_id', p.user_id, 'status', p.status, 'state', p.state, 'score', p.score,
        'rating', coalesce(r.rating, 1200),              -- ELO.INITIAL
        'rated_games', coalesce(r.rated_games, 0)))
      from public.match_players p
      left join public.ratings r on r.user_id = p.user_id and r.game_id = m.game_id
      where p.match_id = m.id))
  from public.matches m where m.id = p_match_id;
$$;

revoke execute on function
  public.lock_stake(uuid, uuid),
  public.stake_refund_entries(uuid),
  public.refund_match(uuid, text),
  public.settle_match(uuid, uuid, jsonb, jsonb),
  public.create_challenge(uuid, uuid, text, int, text),
  public.respond_challenge(uuid, uuid, boolean, text, jsonb),
  public.cancel_challenge(uuid, uuid),
  public.match_player_context(uuid, uuid),
  public.start_round(uuid, uuid, jsonb, int, int),
  public.record_action(uuid, uuid, int, jsonb, jsonb, int, jsonb, int, boolean),
  public.finish_round(uuid, uuid),
  public.forfeit_player(uuid, uuid),
  public.settle_context(uuid)
  from public, anon, authenticated, service_role;
grant execute on function
  public.refund_match(uuid, text),
  public.settle_match(uuid, uuid, jsonb, jsonb),
  public.create_challenge(uuid, uuid, text, int, text),
  public.respond_challenge(uuid, uuid, boolean, text, jsonb),
  public.cancel_challenge(uuid, uuid),
  public.match_player_context(uuid, uuid),
  public.start_round(uuid, uuid, jsonb, int, int),
  public.record_action(uuid, uuid, int, jsonb, jsonb, int, jsonb, int, boolean),
  public.finish_round(uuid, uuid),
  public.forfeit_player(uuid, uuid),
  public.settle_context(uuid)
  to service_role;
