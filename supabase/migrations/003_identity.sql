-- Remade normalized schema · part 1: identity, preferences, follows, safety and notifications.
--
-- 001/002 created a single-row JSONB store (public.remade_state) used by the old hosted adapter.
-- It is left untouched (non-destructive); the application no longer reads it once these migrations run.
--
-- Conventions used by every Remade migration:
--   * Every table has RLS enabled and explicit grants. Supabase's default privileges grant ALL on new
--     public tables to anon/authenticated, so each table first revokes everything and then grants only
--     the operations (and, for UPDATE, the columns) the policies are written for.
--   * auth.uid() is wrapped as (select auth.uid()) in policies so it is evaluated once per statement.
--   * SECURITY DEFINER is used only for trigger functions that must write rows the caller cannot
--     (counters, notifications) and for a few narrowly scoped helpers; each pins search_path = ''.

-- ---------------------------------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Escape LIKE wildcards in user input.
create or replace function public.escape_like(value text) returns text
language sql immutable set search_path = '' as $$
  select replace(replace(replace(coalesce(value, ''), '\', '\\'), '%', '\%'), '_', '\_')
$$;

create or replace function public.is_reserved_username(name text) returns boolean
language sql immutable set search_path = '' as $$
  select lower(coalesce(name, '')) = any (array[
    'admin','administrator','root','system','support','help','helpdesk','security','staff','official',
    'moderator','moderators','mod','mods','remade','remadeteam','team','api','auth','login','logout',
    'signin','signup','register','settings','onboarding','account','messages','notifications','profile',
    'explore','search','software','hardware','workshop','build','builds','new','create','edit','combine',
    'compare','matches','materials','inventory','discover','impact','collections','saved','null',
    'undefined','me','you','anonymous','guest','everyone','here','reset-password','forgot-password'
  ])
$$;

-- ---------------------------------------------------------------------------------------------------
-- Communities (reference data, not demo content)
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.communities (
  slug text primary key check (slug in ('software', 'hardware')),
  name text not null,
  description text not null default '',
  created_at timestamptz not null default now()
);
insert into public.communities (slug, name, description) values
  ('software', 'm/software', 'Abandoned code, unfinished apps and projects looking for maintainers.'),
  ('hardware', 'm/hardware', 'Discarded devices and materials given a second life.')
on conflict (slug) do nothing;

alter table public.communities enable row level security;
revoke all on public.communities from anon, authenticated;
grant select on public.communities to anon, authenticated;
create policy "Communities are public" on public.communities for select to anon, authenticated using (true);

-- ---------------------------------------------------------------------------------------------------
-- Profiles: public maker information only. Email and credentials stay in auth.users.
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  username_confirmed boolean not null default false,
  display_name text not null default '' check (char_length(display_name) <= 80),
  avatar_url text not null default '' check (char_length(avatar_url) <= 500 and (avatar_url = '' or avatar_url ~ '^https://')),
  bio text not null default '' check (char_length(bio) <= 2000),
  website_url text not null default '' check (char_length(website_url) <= 200 and (website_url = '' or website_url ~ '^https?://[^\s]+$')),
  github_username text not null default '' check (github_username = '' or github_username ~ '^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$'),
  location text not null default '' check (char_length(location) <= 80),
  interests text[] not null default '{}' check (cardinality(interests) <= 20),
  communities text[] not null default '{}' check (communities <@ array['software', 'hardware']),
  onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[A-Za-z0-9_][A-Za-z0-9_.-]{1,24}$'),
  constraint profiles_username_not_reserved check (not public.is_reserved_username(username))
);
-- Case-insensitive uniqueness.
create unique index if not exists profiles_username_lower_key on public.profiles (lower(username));

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
-- id, created_at and updated_at are never client-writable. Rows are created by handle_new_user().
grant update (username, username_confirmed, display_name, avatar_url, bio, website_url, github_username,
              location, interests, communities, onboarded) on public.profiles to authenticated;
create policy "Profiles are public" on public.profiles for select to anon, authenticated using (true);
create policy "Users update their own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create or replace function public.username_available(name text) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(name, '') ~ '^[A-Za-z0-9_][A-Za-z0-9_.-]{1,24}$'
     and not public.is_reserved_username(name)
     and not exists (select 1 from public.profiles p where lower(p.username) = lower(name))
$$;

-- ---------------------------------------------------------------------------------------------------
-- Private preferences
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.user_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  muted_notification_types text[] not null default '{}' check (muted_notification_types <@ array[
    'upvoted','commented','replied','mentioned','message','followed','remade','adoption','accepted','interest']),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger user_preferences_touch before update on public.user_preferences
  for each row execute function public.touch_updated_at();
alter table public.user_preferences enable row level security;
revoke all on public.user_preferences from anon, authenticated;
grant select, insert on public.user_preferences to authenticated;
grant update (muted_notification_types) on public.user_preferences to authenticated;
create policy "Own preferences: read" on public.user_preferences for select to authenticated using (user_id = (select auth.uid()));
create policy "Own preferences: create" on public.user_preferences for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Own preferences: update" on public.user_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- A muted discussion or conversation (its path without query or hash, e.g. /build/<id>, /messages/<user>).
create table if not exists public.muted_threads (
  user_id uuid not null references public.profiles (id) on delete cascade,
  thread_key text not null check (thread_key ~ '^/' and char_length(thread_key) <= 300),
  created_at timestamptz not null default now(),
  primary key (user_id, thread_key)
);
alter table public.muted_threads enable row level security;
revoke all on public.muted_threads from anon, authenticated;
grant select, insert, delete on public.muted_threads to authenticated;
create policy "Own muted threads: read" on public.muted_threads for select to authenticated using (user_id = (select auth.uid()));
create policy "Own muted threads: add" on public.muted_threads for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Own muted threads: remove" on public.muted_threads for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------------
-- Community membership (public) and community mutes (private)
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.community_memberships (
  user_id uuid not null references public.profiles (id) on delete cascade,
  community text not null references public.communities (slug),
  created_at timestamptz not null default now(),
  primary key (user_id, community)
);
alter table public.community_memberships enable row level security;
revoke all on public.community_memberships from anon, authenticated;
grant select on public.community_memberships to anon, authenticated;
grant insert, delete on public.community_memberships to authenticated;
create policy "Memberships are public" on public.community_memberships for select to anon, authenticated using (true);
create policy "Join as yourself" on public.community_memberships for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Leave as yourself" on public.community_memberships for delete to authenticated using (user_id = (select auth.uid()));

create table if not exists public.community_mutes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  community text not null references public.communities (slug),
  created_at timestamptz not null default now(),
  primary key (user_id, community)
);
alter table public.community_mutes enable row level security;
revoke all on public.community_mutes from anon, authenticated;
grant select, insert, delete on public.community_mutes to authenticated;
create policy "Own community mutes: read" on public.community_mutes for select to authenticated using (user_id = (select auth.uid()));
create policy "Own community mutes: add" on public.community_mutes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Own community mutes: remove" on public.community_mutes for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------------
-- Blocks and mutes (private to the person who made them)
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.user_blocks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  target_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, target_id),
  check (user_id <> target_id)
);
create index if not exists user_blocks_target_idx on public.user_blocks (target_id);
alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from anon, authenticated;
grant select, insert, delete on public.user_blocks to authenticated;
create policy "Own blocks: read" on public.user_blocks for select to authenticated using (user_id = (select auth.uid()));
create policy "Own blocks: add" on public.user_blocks for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Own blocks: remove" on public.user_blocks for delete to authenticated using (user_id = (select auth.uid()));

create table if not exists public.user_mutes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  target_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, target_id),
  check (user_id <> target_id)
);
alter table public.user_mutes enable row level security;
revoke all on public.user_mutes from anon, authenticated;
grant select, insert, delete on public.user_mutes to authenticated;
create policy "Own mutes: read" on public.user_mutes for select to authenticated using (user_id = (select auth.uid()));
create policy "Own mutes: add" on public.user_mutes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Own mutes: remove" on public.user_mutes for delete to authenticated using (user_id = (select auth.uid()));

-- Whether `other` has blocked the signed-in user. Reveals nothing beyond what a refused message already
-- shows, and lets policies check blocks without exposing other people's block lists.
create or replace function public.blocks_me(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_blocks b where b.user_id = other and b.target_id = auth.uid())
$$;
revoke execute on function public.blocks_me(uuid) from public, anon;
grant execute on function public.blocks_me(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------
-- Follows (public)
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  constraint follows_not_self check (follower_id <> followee_id)
);
create index if not exists follows_followee_idx on public.follows (followee_id);
alter table public.follows enable row level security;
revoke all on public.follows from anon, authenticated;
grant select on public.follows to anon, authenticated;
grant insert, delete on public.follows to authenticated;
create policy "Follows are public" on public.follows for select to anon, authenticated using (true);
create policy "Follow as yourself unless blocked" on public.follows for insert to authenticated
  with check (follower_id = (select auth.uid()) and not public.blocks_me(followee_id));
create policy "Unfollow as yourself" on public.follows for delete to authenticated using (follower_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------------
-- Moderators: managed only with the service role / SQL editor. Never derived from user metadata.
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.moderators (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.moderators enable row level security;
revoke all on public.moderators from anon, authenticated;

create or replace function public.is_moderator() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.moderators m where m.user_id = auth.uid())
$$;
revoke execute on function public.is_moderator() from public, anon;
grant execute on function public.is_moderator() to authenticated;

-- ---------------------------------------------------------------------------------------------------
-- Notifications: readable and markable by the recipient only. No client INSERT grant exists; rows are
-- written by public.notify(), which only trigger functions and trusted RPCs can call.
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete cascade,
  type text not null check (type in ('upvoted','commented','replied','mentioned','message','followed','remade','adoption','accepted','interest')),
  body text not null check (char_length(body) <= 300),
  link text not null default '' check (char_length(link) <= 300),
  entity_type text check (entity_type in ('project','comment','message','profile','adoption')),
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_recipient_idx on public.notifications (recipient_id, created_at desc);
create index if not exists notifications_unread_idx on public.notifications (recipient_id) where read_at is null;
alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy "Own notifications: read" on public.notifications for select to authenticated using (recipient_id = (select auth.uid()));
create policy "Own notifications: mark read" on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid())) with check (recipient_id = (select auth.uid()));
create policy "Own notifications: clear" on public.notifications for delete to authenticated using (recipient_id = (select auth.uid()));

-- Path of a link without query or hash: the key used for per-thread muting.
create or replace function public.thread_key(link text) returns text
language sql immutable set search_path = '' as $$
  select split_part(split_part(coalesce(link, ''), '?', 1), '#', 1)
$$;

create or replace function public.notify(
  p_recipient uuid, p_actor uuid, p_type text, p_body text, p_link text,
  p_entity_type text default null, p_entity_id uuid default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_recipient is null or p_recipient = p_actor then return; end if;
  -- Category switched off, thread muted, or actor muted/blocked by the recipient.
  if exists (select 1 from public.user_preferences up where up.user_id = p_recipient and p_type = any (up.muted_notification_types))
     or exists (select 1 from public.muted_threads t where t.user_id = p_recipient and t.thread_key = public.thread_key(p_link))
     or exists (select 1 from public.user_blocks b where b.user_id = p_recipient and b.target_id = p_actor)
     or exists (select 1 from public.user_mutes m where m.user_id = p_recipient and m.target_id = p_actor) then
    return;
  end if;
  -- Avoid spam: one unread notice per actor, category and link for repeatable actions.
  if p_type in ('upvoted', 'followed', 'message', 'interest') and exists (
       select 1 from public.notifications n
       where n.recipient_id = p_recipient and n.actor_id is not distinct from p_actor
         and n.type = p_type and n.link = p_link and n.read_at is null) then
    return;
  end if;
  insert into public.notifications (recipient_id, actor_id, type, body, link, entity_type, entity_id)
  values (p_recipient, p_actor, p_type, left(p_body, 300), left(coalesce(p_link, ''), 300), p_entity_type, p_entity_id);
end $$;
revoke execute on function public.notify(uuid, uuid, text, text, text, text, uuid) from public, anon, authenticated;

create or replace function public.on_follow_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  select username into v_name from public.profiles where id = new.follower_id;
  perform public.notify(new.followee_id, new.follower_id, 'followed', 'followed you', '/profile/' || v_name, 'profile', new.follower_id);
  return new;
end $$;
revoke execute on function public.on_follow_created() from public, anon, authenticated;
create trigger follows_notify after insert on public.follows
  for each row execute function public.on_follow_created();

-- ---------------------------------------------------------------------------------------------------
-- Profile creation for every new auth user (email, Google, GitHub). Idempotent and never blocks sign-up:
-- a missing, invalid, reserved or taken username falls back to a generated one that onboarding replaces.
-- ---------------------------------------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  wanted text;
  fallback text := 'maker_' || substr(replace(new.id::text, '-', ''), 1, 10);
  chosen text := fallback;
  explicit boolean := false;
  shown text;
begin
  wanted := coalesce(nullif(meta ->> 'username', ''), nullif(meta ->> 'user_name', ''), nullif(meta ->> 'preferred_username', ''));
  if wanted is not null then
    wanted := left(regexp_replace(wanted, '[^A-Za-z0-9_.-]', '', 'g'), 25);
    if public.username_available(wanted) then
      chosen := wanted;
      -- Only a name typed on the sign-up form counts as chosen; provider logins are confirmed in onboarding.
      explicit := (meta ? 'username');
    end if;
  end if;
  shown := left(coalesce(nullif(meta ->> 'display_name', ''), nullif(meta ->> 'full_name', ''), nullif(meta ->> 'name', ''), chosen), 80);
  begin
    insert into public.profiles (id, username, username_confirmed, display_name, avatar_url, github_username)
    values (
      new.id, chosen, explicit, shown,
      case when coalesce(meta ->> 'avatar_url', '') ~ '^https://' then left(meta ->> 'avatar_url', 500) else '' end,
      case when coalesce(new.raw_app_meta_data ->> 'provider', '') = 'github'
                and coalesce(meta ->> 'user_name', '') ~ '^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$'
           then meta ->> 'user_name' else '' end)
    on conflict (id) do nothing;
  exception when unique_violation then
    -- Lost a race for the requested username.
    insert into public.profiles (id, username, username_confirmed, display_name)
    values (new.id, fallback, false, shown)
    on conflict (id) do nothing;
  end;
  insert into public.user_preferences (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Accounts created before this migration have no profile; give them one with a placeholder username
-- that onboarding asks them to confirm. Idempotent.
insert into public.profiles (id, username, username_confirmed)
select u.id, 'maker_' || left(replace(u.id::text, '-', ''), 10), false
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict do nothing;
insert into public.user_preferences (user_id)
select p.id from public.profiles p
where not exists (select 1 from public.user_preferences x where x.user_id = p.id)
on conflict do nothing;
