-- 0002 · Phase 2: accounts + double-entry ledger (ROADMAP §7, tasks 2.1–2.3).
-- Coins move only inside post_txn(). Every function here is SECURITY DEFINER and executable only
-- by service_role, which itself has SELECT only on these tables: no client and no API code can
-- write a balance or a ledger row directly. Rule violations are SQLSTATE P0001 with a code as
-- the message, as in 0001.

-- ------------------------------------------------------------------ tables

create table public.accounts (
  id        bigint generated always as identity primary key,
  kind      text not null check (kind in ('user', 'escrow', 'house', 'mint')),
  user_id   uuid unique references public.profiles(id),
  match_id  uuid unique,                    -- FK to matches is added in 0003
  balance   bigint not null default 0,
  check (kind = 'mint' or balance >= 0),    -- only the mint (the coin source) goes negative
  check ((kind = 'user')   = (user_id  is not null)),
  check ((kind = 'escrow') = (match_id is not null))
);
create unique index accounts_one_mint_one_house on public.accounts (kind) where kind in ('mint', 'house');
insert into public.accounts (kind) values ('mint'), ('house');

create table public.ledger_txns (
  id              bigint generated always as identity primary key,
  kind            text not null check (kind in ('grant', 'refill', 'stake_lock', 'settle', 'refund')),
  match_id        uuid,                     -- FK to matches is added in 0003
  idempotency_key text not null unique,     -- e.g. 'grant:<user_id>', 'stake_lock:<match_id>:<user_id>'
  created_at      timestamptz not null default now()
);

create table public.ledger_entries (
  id          bigint generated always as identity primary key,
  txn_id      bigint not null references public.ledger_txns(id),
  account_id  bigint not null references public.accounts(id),
  amount      bigint not null check (amount <> 0)
);
create index ledger_entries_txn_idx on public.ledger_entries (txn_id);
create index ledger_entries_account_idx on public.ledger_entries (account_id, id desc);

-- ------------------------------------------------------------------ integrity triggers

create function public.ledger_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = 'ledger_append_only';
end;
$$;

create trigger ledger_txns_append_only before update or delete on public.ledger_txns
  for each row execute function public.ledger_append_only();
create trigger ledger_entries_append_only before update or delete on public.ledger_entries
  for each row execute function public.ledger_append_only();
create trigger ledger_txns_no_truncate before truncate on public.ledger_txns
  for each statement execute function public.ledger_append_only();
create trigger ledger_entries_no_truncate before truncate on public.ledger_entries
  for each statement execute function public.ledger_append_only();

-- Checked at commit: whatever wrote them, one transaction's entries sum to 0.
create function public.ledger_txn_balanced() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select coalesce(sum(amount), 0) from public.ledger_entries where txn_id = new.txn_id) <> 0 then
    raise exception using errcode = 'P0001', message = 'ledger_unbalanced';
  end if;
  return null;
end;
$$;

create constraint trigger ledger_entries_balanced after insert on public.ledger_entries
  deferrable initially deferred
  for each row execute function public.ledger_txn_balanced();

-- ------------------------------------------------------------------ row-level security

alter table public.accounts       enable row level security;
alter table public.ledger_txns    enable row level security;
alter table public.ledger_entries enable row level security;

create policy accounts_read_own on public.accounts
  for select to authenticated using (user_id = (select auth.uid()));
create policy ledger_entries_read_own on public.ledger_entries
  for select to authenticated
  using (account_id in (select id from public.accounts where user_id = (select auth.uid())));
-- A txn is visible when one of its entries is. That subquery runs under the entries policy above.
create policy ledger_txns_read_own on public.ledger_txns
  for select to authenticated
  using (exists (select 1 from public.ledger_entries e where e.txn_id = ledger_txns.id));

revoke all on table public.accounts, public.ledger_txns, public.ledger_entries
  from public, anon, authenticated, service_role;
grant select on table public.accounts, public.ledger_txns, public.ledger_entries
  to authenticated, service_role;

-- The app follows its own balance over Realtime (task 2.5). Postgres Changes applies the SELECT
-- policy, so a user only ever receives their own row.
alter publication supabase_realtime add table public.accounts;

-- ------------------------------------------------------------------ functions

-- The only way coins move. p_entries: [{"account_id": 1, "amount": -50}, …], summing to 0.
-- A repeated idempotency key returns the first transaction and moves nothing.
create function public.post_txn(p_kind text, p_match_id uuid, p_idempotency_key text, p_entries jsonb)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_txn   bigint;
  v_sum   bigint;
  v_n     int;
  v_ids   int;
  v_found int;
begin
  select id into v_txn from public.ledger_txns where idempotency_key = p_idempotency_key;
  if found then return v_txn; end if;

  select coalesce(sum((e ->> 'amount')::bigint), 0), count(*), count(distinct (e ->> 'account_id')::bigint)
    into v_sum, v_n, v_ids
    from jsonb_array_elements(p_entries) e;
  if v_n < 2 or v_sum <> 0 then
    raise exception using errcode = 'P0001', message = 'ledger_unbalanced';
  end if;

  -- Lock the accounts in id order so two transactions can never deadlock.
  select count(*) into v_found from (
    select id from public.accounts
    where id in (select (e ->> 'account_id')::bigint from jsonb_array_elements(p_entries) e)
    order by id for update
  ) locked;
  if v_found <> v_ids then
    raise exception using errcode = 'P0001', message = 'ledger_bad_entry';
  end if;

  begin
    insert into public.ledger_txns (kind, match_id, idempotency_key)
    values (p_kind, p_match_id, p_idempotency_key)
    returning id into v_txn;
  exception when unique_violation then          -- a concurrent call with the same key won
    select id into v_txn from public.ledger_txns where idempotency_key = p_idempotency_key;
    return v_txn;
  end;

  insert into public.ledger_entries (txn_id, account_id, amount)
  select v_txn, (e ->> 'account_id')::bigint, (e ->> 'amount')::bigint
  from jsonb_array_elements(p_entries) e;

  begin
    update public.accounts a set balance = a.balance + d.delta
    from (select account_id, sum(amount) as delta from public.ledger_entries
          where txn_id = v_txn group by account_id) d
    where a.id = d.account_id;
  exception when check_violation then
    raise exception using errcode = 'P0001', message = 'insufficient_funds';
  end;
  return v_txn;
end;
$$;

-- Creates the user's account and posts the starter grant from the mint. Idempotent.
create function public.open_user_account(p_user_id uuid)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_account bigint;
  v_mint    bigint;
begin
  insert into public.accounts (kind, user_id) values ('user', p_user_id)
    on conflict (user_id) do nothing;
  select id into v_account from public.accounts where user_id = p_user_id;
  select id into v_mint from public.accounts where kind = 'mint';
  perform public.post_txn('grant', null, 'grant:' || p_user_id, jsonb_build_array(
    jsonb_build_object('account_id', v_mint, 'amount', -1000),      -- ECONOMY.STARTER_GRANT
    jsonb_build_object('account_id', v_account, 'amount', 1000)));
  return v_account;
end;
$$;

-- +500 when the balance is below 50, at most once per 24 h. p_now exists for tests (plan D6).
create function public.claim_refill(p_user_id uuid, p_now timestamptz default now())
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_acct public.accounts;
  v_mint bigint;
  v_last timestamptz;
  v_n    bigint;
begin
  -- The row lock makes two concurrent refills run one after the other.
  select * into v_acct from public.accounts where user_id = p_user_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'profile_required';
  end if;
  if v_acct.balance >= 50 then                                      -- ECONOMY.REFILL_THRESHOLD
    raise exception using errcode = 'P0001', message = 'refill_not_needed';
  end if;

  select max(t.created_at), count(*) into v_last, v_n
  from public.ledger_txns t
  join public.ledger_entries e on e.txn_id = t.id
  where t.kind = 'refill' and e.account_id = v_acct.id;
  if v_last is not null and p_now < v_last + interval '24 hours' then   -- ECONOMY.REFILL_COOLDOWN_H
    raise exception using errcode = 'P0001', message = 'refill_cooldown';
  end if;

  select id into v_mint from public.accounts where kind = 'mint';
  perform public.post_txn('refill', null, 'refill:' || p_user_id || ':' || (v_n + 1), jsonb_build_array(
    jsonb_build_object('account_id', v_mint, 'amount', -500),       -- ECONOMY.REFILL_AMOUNT
    jsonb_build_object('account_id', v_acct.id, 'amount', 500)));
  return jsonb_build_object(
    'balance', v_acct.balance + 500,
    'next_refill_at', now() + interval '24 hours');
end;
$$;

-- Sum of every balance. Must always be 0.
create function public.ledger_invariant()
returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(balance), 0)::bigint from public.accounts;
$$;

-- claim_profile now also opens the wallet and records the accepted rules version, all in one
-- transaction (plan D2). Same rules as the 0001 version otherwise. SECURITY DEFINER because
-- service_role can no longer reach the wallet tables itself.
drop function public.claim_profile(uuid, text, text);

create function public.claim_profile(
  p_user_id uuid, p_username text, p_display_name text default null, p_rules_version int default null)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  v_username text := lower(btrim(coalesce(p_username, '')));
  v_display  text := nullif(btrim(coalesce(p_display_name, '')), '');
  v_row      public.profiles;
begin
  if v_username !~ '^[a-z0-9_]{3,20}$' then
    raise exception using errcode = 'P0001', message = 'invalid_username';
  end if;
  v_display := coalesce(v_display, v_username);
  if char_length(v_display) > 40 or v_display ~ '[[:cntrl:]]' then
    raise exception using errcode = 'P0001', message = 'invalid_display_name';
  end if;

  select * into v_row from public.profiles where id = p_user_id;
  if found and v_row.username <> v_username then
    raise exception using errcode = 'P0001', message = 'profile_exists';
  end if;

  if not found then
    begin
      insert into public.profiles (id, username, display_name, rules_accepted_version)
      values (p_user_id, v_username, v_display, p_rules_version)
      returning * into v_row;
    exception when unique_violation then
      -- Either a concurrent identical claim by the same user, or someone else owns the name.
      select * into v_row from public.profiles where id = p_user_id;
      if not found then raise exception using errcode = 'P0001', message = 'username_taken'; end if;
      if v_row.username <> v_username then
        raise exception using errcode = 'P0001', message = 'profile_exists';
      end if;
    end;
  end if;

  -- A retried claim lands here too: it heals a missing wallet and never lowers the version.
  perform public.open_user_account(p_user_id);
  if p_rules_version is not null and coalesce(v_row.rules_accepted_version, 0) < p_rules_version then
    update public.profiles set rules_accepted_version = p_rules_version
    where id = p_user_id returning * into v_row;
  end if;
  return v_row;
end;
$$;

revoke execute on function
  public.ledger_append_only(),
  public.ledger_txn_balanced(),
  public.post_txn(text, uuid, text, jsonb),
  public.open_user_account(uuid),
  public.claim_refill(uuid, timestamptz),
  public.ledger_invariant(),
  public.claim_profile(uuid, text, text, int)
  from public, anon, authenticated, service_role;
grant execute on function
  public.post_txn(text, uuid, text, jsonb),
  public.open_user_account(uuid),
  public.claim_refill(uuid, timestamptz),
  public.ledger_invariant(),
  public.claim_profile(uuid, text, text, int)
  to service_role;

-- Profiles created before this migration get their wallet now (plan D11).
select public.open_user_account(id) from public.profiles;
