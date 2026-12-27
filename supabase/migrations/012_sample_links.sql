-- Remade · part 10: links to the built-in sample projects.
-- Non-destructive: adds two tables, their policies and triggers, and helper functions. The sample makers'
-- names become reserved, but an account that already has one keeps it. Existing rows are untouched.
--
-- The sample posts ship with the app (lib/server/mock.ts), so they have no row in public.projects and
-- project_relationships cannot reference them. A remake of one is an ordinary project owned by its
-- member. Only the link back to its sample source, and a member's saved samples, live here.

-- Sample ids are UUID version 8 under a fixed prefix (demo/dataset.mjs). gen_random_uuid() only makes
-- version 4, so no member's project can ever have one.
create or replace function public.is_sample_id(value uuid) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(value::text ~ '^dec0de00-[0-9a-f]{4}-8[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$', false)
$$;

-- ---------------------------------------------------------------------------------------------------
-- A project's sample sources, and the sample discussion it started from (kind 'credit').
-- `position` is shared with project_relationships, so mixed combinations keep their order.
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.sample_links (
  child_id uuid not null references public.projects (id) on delete cascade,
  sample_id uuid not null check (public.is_sample_id(sample_id)),
  kind text not null check (kind in ('remade_from', 'inspired_by', 'adapted_for', 'extended_by', 'combined_from', 'credit')),
  position smallint not null default 0 check (position between 0 and 9),
  created_at timestamptz not null default now(),
  primary key (child_id, sample_id)
);
create index if not exists sample_links_sample_idx on public.sample_links (sample_id);

-- Definer rights, like relationships_validate(): the count must not depend on what the caller can see.
create or replace function public.sample_links_validate() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  child public.projects;
begin
  select * into child from public.projects where id = new.child_id;
  if not found or child.kind <> 'project' then
    raise exception 'Only projects can have sources.' using errcode = '23514';
  end if;
  if child.owner_id is distinct from auth.uid() and auth.uid() is not null then
    raise exception 'Only the creator can record sources.' using errcode = '42501';
  end if;
  if new.kind = 'credit' then return new; end if;
  if (select count(*) from public.sample_links where child_id = new.child_id and kind <> 'credit')
     + (select count(*) from public.project_relationships where child_id = new.child_id) >= 10 then
    raise exception 'A project can have at most ten sources.' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.sample_links_validate() from public, anon, authenticated;
drop trigger if exists sample_links_validate on public.sample_links;
create trigger sample_links_validate before insert on public.sample_links
  for each row execute function public.sample_links_validate();

-- Same rules as project_relationships: readable with the remake, written once by its creator, never edited.
alter table public.sample_links enable row level security;
revoke all on public.sample_links from anon, authenticated;
grant select on public.sample_links to anon, authenticated;
grant insert (child_id, sample_id, kind, position) on public.sample_links to authenticated;
drop policy if exists "Sample sources follow the remake's visibility" on public.sample_links;
create policy "Sample sources follow the remake's visibility" on public.sample_links for select to anon, authenticated
  using (exists (select 1 from public.projects p where p.id = child_id));
drop policy if exists "Creators record their sample sources" on public.sample_links;
create policy "Creators record their sample sources" on public.sample_links for insert to authenticated
  with check (exists (select 1 from public.projects p where p.id = child_id and p.owner_id = (select auth.uid())));

-- ---------------------------------------------------------------------------------------------------
-- Saved samples. Private to the member, like bookmarks.
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.sample_bookmarks (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  sample_id uuid not null check (public.is_sample_id(sample_id)),
  created_at timestamptz not null default now(),
  primary key (user_id, sample_id)
);
alter table public.sample_bookmarks enable row level security;
revoke all on public.sample_bookmarks from anon, authenticated;
grant select, insert (user_id, sample_id), delete on public.sample_bookmarks to authenticated;
drop policy if exists "Own saved samples: read" on public.sample_bookmarks;
create policy "Own saved samples: read" on public.sample_bookmarks for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Own saved samples: save" on public.sample_bookmarks;
create policy "Own saved samples: save" on public.sample_bookmarks for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Own saved samples: remove" on public.sample_bookmarks;
create policy "Own saved samples: remove" on public.sample_bookmarks for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------------
-- save_remake: save_project() for a new project with at least one sample source. One transaction, with
-- the caller's rights, so every policy and trigger applies. p_sources holds real and sample ids in order.
-- ---------------------------------------------------------------------------------------------------
create or replace function public.save_remake(
  p jsonb, p_sources uuid[], p_kind text default 'remade_from',
  p_images jsonb default '[]'::jsonb, p_change text default '', p_credit uuid default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid;
  n int := coalesce(array_length(p_sources, 1), 0);
  v_kind text := case when n > 1 then 'combined_from' else coalesce(p_kind, 'remade_from') end;
begin
  if p ? 'id' then
    raise exception 'Sources are set when a project is created.' using errcode = '23514';
  end if;
  if n > 10 then
    raise exception 'A project can have at most ten sources.' using errcode = '23514';
  end if;
  v_id := public.save_project(p, '{}', p_kind, p_images, p_change);
  for i in 1 .. n loop
    if public.is_sample_id(p_sources[i]) then
      insert into public.sample_links (child_id, sample_id, kind, position) values (v_id, p_sources[i], v_kind, i - 1);
    else
      insert into public.project_relationships (child_id, parent_id, kind, position) values (v_id, p_sources[i], v_kind, i - 1);
    end if;
  end loop;
  if p_credit is not null then
    insert into public.sample_links (child_id, sample_id, kind) values (v_id, p_credit, 'credit');
  end if;
  return v_id;
end $$;
revoke execute on function public.save_remake(jsonb, uuid[], text, jsonb, text, uuid) from public, anon;
grant execute on function public.save_remake(jsonb, uuid[], text, jsonb, text, uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------
-- lineage_family: project_family() across both kinds of link, from several starting points. Returns the
-- visible projects and the sample ids they reach. Caller's rights, so drafts stay private.
-- ---------------------------------------------------------------------------------------------------
create or replace function public.lineage_family(p_roots uuid[])
returns table (id uuid)
language sql stable set search_path = '' as $$
  with recursive edges (child, parent) as (
    select r.child_id, r.parent_id from public.project_relationships r
    union all
    select s.child_id, s.sample_id from public.sample_links s where s.kind <> 'credit'
  ),
  fam (id) as (
    select unnest(p_roots[1:200])
    union
    select case when e.parent = f.id then e.child else e.parent end
    from edges e join fam f on e.parent = f.id or e.child = f.id
  )
  select f.id from fam f
  where public.is_sample_id(f.id) or exists (select 1 from public.projects p where p.id = f.id)
  limit 500
$$;
revoke execute on function public.lineage_family(uuid[]) from public;
grant execute on function public.lineage_family(uuid[]) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------------
-- The sample makers' names (demo/content/people.mjs; tests/db.test.mjs keeps the lists equal). A new
-- account cannot take one and nobody can rename to one, so a real member is never mistaken for a sample.
-- ---------------------------------------------------------------------------------------------------
create or replace function public.is_sample_username(name text) returns boolean
language sql immutable set search_path = '' as $$
  select lower(coalesce(name, '')) = any (array[
    'tomasz_wrk','priya.builds','lowrezlou','mkovacs','dee_solders','okonkwo_j','hannahbrandt',
    'rafa.mp4','greenhouse_gil','yuki_t','samir_h','nettle','oldthinkpads','ana_osm','chidinma.dev',
    'bennyhex','clara_slp','quietfan','marisol.q','theo_cnc','jun.park','kaiwen_l','foodbank_fern',
    'ledgerlee','nadia_k'
  ])
$$;
create or replace function public.username_available(name text) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(name, '') ~ '^[A-Za-z0-9_][A-Za-z0-9_.-]{1,24}$'
     and not public.is_reserved_username(name)
     and not public.is_sample_username(name)
     and not exists (select 1 from public.profiles p where lower(p.username) = lower(name))
$$;

-- username_available() is what sign-up and the profile form ask. Members can also update their own row
-- directly, so the rule is enforced here too. Admin writes (no signed-in user), such as demo seeding, pass.
create or replace function public.profiles_sample_name_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and lower(new.username) is distinct from lower(old.username)
     and public.is_sample_username(new.username) then
    raise exception 'That username is taken or reserved.' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.profiles_sample_name_guard() from public, anon, authenticated;
drop trigger if exists profiles_sample_name_guard on public.profiles;
create trigger profiles_sample_name_guard before update of username on public.profiles
  for each row execute function public.profiles_sample_name_guard();

-- PostgREST picks up the new tables and functions without a restart.
notify pgrst, 'reload schema';
