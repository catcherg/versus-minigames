-- 0001 · Phase 1: games, profiles, friendships, invites, push_tokens (ROADMAP §7, tasks 1.2–1.5).
-- RLS is on for every table. Privileges start from nothing and are granted explicitly, so the
-- result doesn't depend on Supabase's default privileges or [api].auto_expose_new_tables.
-- Clients write only their own profile's display_name/avatar_url and their own push_tokens.
-- Everything else goes through the service-role-only functions at the bottom, called by `api`.
-- Functions report rule violations as SQLSTATE P0001 with an api error code as the message.

-- ------------------------------------------------------------------ tables

create table public.games (
  id             text primary key,          -- 'dev_tap' | 'darts' | 'trivia' | 'word_race' | 'pool'
  name           text not null,
  enabled        boolean not null default false,
  dev_only       boolean not null default false,
  supports_live  boolean not null default false,
  rules_version  int  not null default 1,
  min_stake      int  not null default 10,
  max_stake      int  not null default 500
);

create table public.profiles (
  id                     uuid primary key references auth.users(id) on delete cascade,
  username               text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name           text not null check (
                           char_length(display_name) between 1 and 40
                           and display_name = btrim(display_name)
                           and display_name !~ '[[:cntrl:]]'),
  avatar_url             text check (
                           avatar_url is null
                           or (char_length(avatar_url) <= 512 and avatar_url ~ '^https://')),
  rules_accepted_version int,
  created_at             timestamptz not null default now()
);

create table public.friendships (
  user_a       uuid not null references public.profiles(id) on delete cascade,
  user_b       uuid not null references public.profiles(id) on delete cascade,
  requested_by uuid not null references public.profiles(id),
  status       text not null check (status in ('pending', 'accepted')),
  created_at   timestamptz not null default now(),
  accepted_at  timestamptz,
  primary key (user_a, user_b),
  check (user_a < user_b),                                  -- one row per pair, canonical order
  check (requested_by in (user_a, user_b)),
  check ((status = 'accepted') = (accepted_at is not null))
);
create index friendships_user_b_idx on public.friendships (user_b);

create table public.invites (
  code        text primary key check (code ~ '^[0-9a-z]{8,32}$'),   -- 8+ chars, unguessable
  inviter_id  uuid not null references public.profiles(id) on delete cascade,
  game_id     text references public.games(id),                    -- challenge attached (task 3.5)
  stake       int check (stake is null or (stake > 0 and stake % 5 = 0)),
  expires_at  timestamptz not null,
  used_by     uuid references public.profiles(id),
  used_at     timestamptz,
  created_at  timestamptz not null default now(),
  check ((game_id is null) = (stake is null)),
  check ((used_by is null) = (used_at is null)),
  check (used_by is null or used_by <> inviter_id)
);
create index invites_inviter_id_idx on public.invites (inviter_id);

create table public.push_tokens (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  token      text not null check (
               char_length(token) <= 255 and token ~ '^Expo(nent)?PushToken\[.+\]$'),
  platform   text not null check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now(),
  primary key (user_id, token)
);
create index push_tokens_token_idx on public.push_tokens (token);

-- ------------------------------------------------------------------ row-level security

alter table public.games       enable row level security;
alter table public.profiles    enable row level security;
alter table public.friendships enable row level security;
alter table public.invites     enable row level security;
alter table public.push_tokens enable row level security;

create policy games_read on public.games
  for select to authenticated using (true);

create policy profiles_read on public.profiles
  for select to authenticated using (true);
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy friendships_read_own on public.friendships
  for select to authenticated using ((select auth.uid()) in (user_a, user_b));

create policy invites_read_own on public.invites
  for select to authenticated using (inviter_id = (select auth.uid()));

create policy push_tokens_read_own on public.push_tokens
  for select to authenticated using (user_id = (select auth.uid()));
create policy push_tokens_insert_own on public.push_tokens
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy push_tokens_delete_own on public.push_tokens
  for delete to authenticated using (user_id = (select auth.uid()));

-- ------------------------------------------------------------------ privileges

revoke all on table public.games, public.profiles, public.friendships, public.invites, public.push_tokens
  from public, anon, authenticated, service_role;

-- Clients (authenticated). anon gets nothing.
grant select on table public.games, public.profiles, public.friendships, public.invites to authenticated;
grant update (display_name, avatar_url) on table public.profiles to authenticated;
grant select, insert, delete on table public.push_tokens to authenticated;

-- The api Edge Function (service_role, BYPASSRLS), via the functions below and _shared/push.ts.
grant select on table public.games to service_role;
grant select, insert, update, delete
  on table public.profiles, public.friendships, public.invites, public.push_tokens to service_role;

-- ------------------------------------------------------------------ push token take-over
-- A device token belongs to whoever registered it last, so pushes for a signed-out user never
-- reach the next person who signs in on that phone.

create function public.push_tokens_take_over() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.push_tokens where token = new.token and user_id <> new.user_id;
  return new;
end;
$$;
revoke execute on function public.push_tokens_take_over() from public, anon, authenticated, service_role;

create trigger push_tokens_take_over
  before insert on public.push_tokens
  for each row execute function public.push_tokens_take_over();

-- ------------------------------------------------------------------ write functions (api only)

create function public.claim_profile(p_user_id uuid, p_username text, p_display_name text default null)
returns public.profiles
language plpgsql set search_path = '' as $$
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
  if found then
    if v_row.username = v_username then return v_row; end if;   -- a retried claim
    raise exception using errcode = 'P0001', message = 'profile_exists';
  end if;

  begin
    insert into public.profiles (id, username, display_name)
    values (p_user_id, v_username, v_display)
    returning * into v_row;
  exception when unique_violation then
    -- Either a concurrent identical claim by the same user, or someone else owns the name.
    select * into v_row from public.profiles where id = p_user_id;
    if found and v_row.username = v_username then return v_row; end if;
    if found then raise exception using errcode = 'P0001', message = 'profile_exists'; end if;
    raise exception using errcode = 'P0001', message = 'username_taken';
  end;
  return v_row;
end;
$$;

create function public.request_friend(p_requester uuid, p_username text)
returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_me     public.profiles;
  v_target uuid;
  v_a      uuid;
  v_b      uuid;
  v_row    public.friendships;
begin
  select * into v_me from public.profiles where id = p_requester;
  if not found then raise exception using errcode = 'P0001', message = 'profile_required'; end if;

  select id into v_target from public.profiles where username = lower(btrim(coalesce(p_username, '')));
  if v_target is null then raise exception using errcode = 'P0001', message = 'user_not_found'; end if;
  if v_target = p_requester then raise exception using errcode = 'P0001', message = 'self_request'; end if;

  v_a := least(p_requester, v_target);
  v_b := greatest(p_requester, v_target);

  insert into public.friendships (user_a, user_b, requested_by, status)
  values (v_a, v_b, p_requester, 'pending')
  on conflict (user_a, user_b) do nothing;
  if found then
    return jsonb_build_object('friend_id', v_target, 'status', 'pending', 'created', true,
                              'requester_username', v_me.username);
  end if;

  select * into v_row from public.friendships where user_a = v_a and user_b = v_b for update;
  if v_row.status = 'pending' and v_row.requested_by = v_target then
    -- They had already asked us: asking back means yes.
    update public.friendships set status = 'accepted', accepted_at = now()
     where user_a = v_a and user_b = v_b;
    return jsonb_build_object('friend_id', v_target, 'status', 'accepted', 'created', false,
                              'requester_username', v_me.username);
  end if;
  return jsonb_build_object('friend_id', v_target, 'status', v_row.status, 'created', false,
                            'requester_username', v_me.username);
end;
$$;

create function public.respond_friend(p_responder uuid, p_other uuid, p_accept boolean)
returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_row public.friendships;
begin
  select * into v_row from public.friendships
   where user_a = least(p_responder, p_other) and user_b = greatest(p_responder, p_other)
   for update;
  if not found then raise exception using errcode = 'P0001', message = 'request_not_found'; end if;

  if v_row.status = 'accepted' then
    if p_accept then return jsonb_build_object('friend_id', p_other, 'status', 'accepted'); end if;
    raise exception using errcode = 'P0001', message = 'already_friends';
  end if;
  if v_row.requested_by = p_responder then
    raise exception using errcode = 'P0001', message = 'not_recipient';
  end if;

  if p_accept then
    update public.friendships set status = 'accepted', accepted_at = now()
     where user_a = v_row.user_a and user_b = v_row.user_b;
    return jsonb_build_object('friend_id', p_other, 'status', 'accepted');
  end if;
  delete from public.friendships where user_a = v_row.user_a and user_b = v_row.user_b;
  return jsonb_build_object('friend_id', p_other, 'status', 'declined');
end;
$$;

create function public.remove_friend(p_user uuid, p_other uuid)
returns jsonb
language plpgsql set search_path = '' as $$
begin
  delete from public.friendships
   where user_a = least(p_user, p_other) and user_b = greatest(p_user, p_other);
  return jsonb_build_object('removed', found);
end;
$$;

create function public.create_invite(p_inviter uuid, p_code text, p_expires_at timestamptz)
returns public.invites
language plpgsql set search_path = '' as $$
declare
  v_row public.invites;
begin
  if not exists (select 1 from public.profiles where id = p_inviter) then
    raise exception using errcode = 'P0001', message = 'profile_required';
  end if;
  insert into public.invites (code, inviter_id, expires_at)
  values (p_code, p_inviter, p_expires_at)
  returning * into v_row;
  return v_row;
end;
$$;

create function public.accept_invite(p_user uuid, p_code text)
returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_inv public.invites;
begin
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception using errcode = 'P0001', message = 'profile_required';
  end if;
  select * into v_inv from public.invites where code = lower(btrim(coalesce(p_code, ''))) for update;
  if not found then raise exception using errcode = 'P0001', message = 'invite_not_found'; end if;
  if v_inv.inviter_id = p_user then raise exception using errcode = 'P0001', message = 'own_invite'; end if;
  if v_inv.used_by is not null then
    if v_inv.used_by = p_user then
      return jsonb_build_object('inviter_id', v_inv.inviter_id, 'status', 'accepted');
    end if;
    raise exception using errcode = 'P0001', message = 'invite_used';
  end if;
  if v_inv.expires_at <= now() then
    raise exception using errcode = 'P0001', message = 'invite_expired';
  end if;

  insert into public.friendships (user_a, user_b, requested_by, status, accepted_at)
  values (least(p_user, v_inv.inviter_id), greatest(p_user, v_inv.inviter_id),
          v_inv.inviter_id, 'accepted', now())
  on conflict (user_a, user_b) do update
    set status = 'accepted', accepted_at = coalesce(public.friendships.accepted_at, now());
  update public.invites set used_by = p_user, used_at = now() where code = v_inv.code;
  return jsonb_build_object('inviter_id', v_inv.inviter_id, 'status', 'accepted');
end;
$$;

revoke execute on function
  public.claim_profile(uuid, text, text),
  public.request_friend(uuid, text),
  public.respond_friend(uuid, uuid, boolean),
  public.remove_friend(uuid, uuid),
  public.create_invite(uuid, text, timestamptz),
  public.accept_invite(uuid, text)
  from public, anon, authenticated;
grant execute on function
  public.claim_profile(uuid, text, text),
  public.request_friend(uuid, text),
  public.respond_friend(uuid, uuid, boolean),
  public.remove_friend(uuid, uuid),
  public.create_invite(uuid, text, timestamptz),
  public.accept_invite(uuid, text)
  to service_role;
