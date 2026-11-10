-- 0002 · DEMO SLICE of Phase 2 (demo/mvp branch): accounts + double-entry ledger (ROADMAP §7).
-- Built for the 2026-11-11 presentation without a phase plan or review. Redo it properly in
-- Phase 2 (refill, wallet history and the randomized invariant test are not here).
--
-- Coins move only inside post_txn(). Every function here is SECURITY DEFINER and executable only
-- by service_role, which itself has SELECT only on these tables: no client and no API code can
-- write a balance or a ledger row directly.

create table public.accounts (
  id        bigint generated always as identity primary key,
  kind      text not null check (kind in ('user','escrow','house','mint')),
  user_id   uuid unique references public.profiles(id),
  match_id  uuid unique,                    -- FK to matches added in 0003
  balance   bigint not null default 0,
  check (kind = 'mint' or balance >= 0),    -- only the mint (coin source) goes negative
  check ((kind = 'user')   = (user_id  is not null)),
  check ((kind = 'escrow') = (match_id is not null))
);
create unique index accounts_one_mint_one_house on public.accounts (kind) where kind in ('mint','house');
insert into public.accounts (kind) values ('mint'), ('house');

create table public.ledger_txns (
  id              bigint generated always as identity primary key,
  kind            text not null check (kind in ('grant','refill','stake_lock','settle','refund')),
  match_id        uuid,                     -- FK to matches added in 0003
  idempotency_key text not null unique,     -- e.g. 'stake_lock:<match_id>:<user_id>'
  created_at      timestamptz not null default now()
);

create table public.ledger_entries (
  id          bigint generated always as identity primary key,
  txn_id      bigint not null references public.ledger_txns(id),
  account_id  bigint not null references public.accounts(id),
  amount      bigint not null check (amount <> 0)
);
create index ledger_entries_txn on public.ledger_entries (txn_id);
create index ledger_entries_account on public.ledger_entries (account_id);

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
create policy ledger_txns_read_own on public.ledger_txns
  for select to authenticated
  using (exists (select 1 from public.ledger_entries e where e.txn_id = ledger_txns.id));

revoke all on table public.accounts, public.ledger_txns, public.ledger_entries
  from public, anon, authenticated, service_role;
grant select on table public.accounts, public.ledger_txns, public.ledger_entries
  to authenticated, service_role;

-- ------------------------------------------------------------------ functions

-- The only way coins move. p_entries: [{"account_id": 1, "amount": -50}, …], summing to 0.
-- A repeated idempotency key returns the first transaction and moves nothing.
create function public.post_txn(p_kind text, p_match_id uuid, p_idempotency_key text, p_entries jsonb)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_txn bigint;
  v_sum bigint;
  v_n   int;
begin
  select id into v_txn from public.ledger_txns where idempotency_key = p_idempotency_key;
  if found then return v_txn; end if;

  select coalesce(sum((e ->> 'amount')::bigint), 0), count(*)
    into v_sum, v_n from jsonb_array_elements(p_entries) e;
  if v_n < 2 or v_sum <> 0 then
    raise exception using errcode = 'P0001', message = 'ledger_unbalanced';
  end if;

  begin
    insert into public.ledger_txns (kind, match_id, idempotency_key)
    values (p_kind, p_match_id, p_idempotency_key)
    returning id into v_txn;
  exception when unique_violation then          -- a concurrent call with the same key won
    select id into v_txn from public.ledger_txns where idempotency_key = p_idempotency_key;
    return v_txn;
  end;

  -- Lock the accounts in id order so two transactions can never deadlock.
  perform 1 from public.accounts
    where id in (select (e ->> 'account_id')::bigint from jsonb_array_elements(p_entries) e)
    order by id for update;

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

-- Creates the user's account and posts the 1,000-coin starter grant from the mint. Idempotent.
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
    jsonb_build_object('account_id', v_mint, 'amount', -1000),
    jsonb_build_object('account_id', v_account, 'amount', 1000)));
  return v_account;
end;
$$;

-- Sum of every balance. Must always be 0.
create function public.ledger_invariant()
returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(balance), 0)::bigint from public.accounts;
$$;

revoke execute on function
  public.ledger_append_only(),
  public.ledger_txn_balanced(),
  public.post_txn(text, uuid, text, jsonb),
  public.open_user_account(uuid),
  public.ledger_invariant()
  from public, anon, authenticated, service_role;
grant execute on function
  public.post_txn(text, uuid, text, jsonb),
  public.open_user_account(uuid),
  public.ledger_invariant()
  to service_role;
