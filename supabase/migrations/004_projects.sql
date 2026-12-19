-- Remade normalized schema · part 2: projects (software and hardware builds, and discussions),
-- images, lineage relationships, revision history and optional AI analysis.

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  community text not null references public.communities (slug),
  kind text not null default 'project' check (kind in ('project', 'discussion')),
  visibility text not null default 'published' check (visibility in ('draft', 'published')),
  status text not null default '' check (char_length(status) <= 60),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  summary text not null check (char_length(btrim(summary)) between 1 and 6000),
  category text not null default '' check (char_length(category) <= 80),
  license text not null default '' check (char_length(license) <= 120),
  permission text not null default 'Allowed' check (permission in ('Allowed', 'Ask first')),
  cross_post boolean not null default false,
  -- Software
  repo_url text not null default '' check (repo_url = '' or repo_url ~ '^https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/?$'),
  demo_url text not null default '' check (demo_url = '' or (demo_url ~ '^https://[^\s]+$' and char_length(demo_url) <= 500)),
  stack text not null default '' check (char_length(stack) <= 6000),
  requirements text not null default '' check (char_length(requirements) <= 6000),
  skills text not null default '' check (char_length(skills) <= 6000),
  tasks text not null default '' check (char_length(tasks) <= 6000),
  history text not null default '' check (char_length(history) <= 6000),
  reuse text not null default '' check (char_length(reuse) <= 6000),
  readme text not null default '' check (char_length(readme) <= 6000),
  specs text not null default '' check (char_length(specs) <= 6000),
  hardware text not null default '' check (char_length(hardware) <= 6000),
  steps text not null default '' check (char_length(steps) <= 6000),
  activity text not null default '' check (char_length(activity) <= 6000),
  completion smallint check (completion between 0 and 100),
  -- Hardware
  materials text not null default '' check (char_length(materials) <= 6000),
  source text not null default '' check (char_length(source) <= 6000),
  original_purpose text not null default '' check (char_length(original_purpose) <= 6000),
  new_purpose text not null default '' check (char_length(new_purpose) <= 6000),
  -- Creator-reported recovered weight; weight_basis says whether it was measured or estimated.
  kg numeric(10, 3) check (kg >= 0 and kg < 1000000),
  weight_basis text not null default 'Estimated' check (weight_basis in ('Estimated', 'Measured')),
  tools text not null default '' check (char_length(tools) <= 6000),
  hours numeric(10, 2) check (hours >= 0 and hours < 1000000),
  cost numeric(12, 2) check (cost >= 0 and cost < 1000000),
  level text not null default '' check (char_length(level) <= 40),
  notes text not null default '' check (char_length(notes) <= 6000),
  purchased text not null default '' check (char_length(purchased) <= 6000),
  disposal text not null default '' check (char_length(disposal) <= 6000),
  devices integer check (devices between 0 and 999999),
  -- Lineage display text and the change note of a remake
  relationship text not null default '' check (char_length(relationship) <= 40),
  change_note text not null default '' check (char_length(change_note) <= 6000),
  credit_id uuid references public.projects (id) on delete set null,
  -- Adoption: the maintainer accepted by the creator. Set only by public.decide_adoption().
  maintainer_id uuid references public.profiles (id) on delete set null,
  accepted_comment_id uuid,
  -- Aggregates maintained by triggers; never client-writable.
  vote_count integer not null default 0,
  comment_count integer not null default 0,
  -- Derived tags for filtering and the popular-tags sidebar, maintained by projects_prepare().
  tags text[] not null default '{}',
  tag_keys text[] not null default '{}',
  search tsvector generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(summary, '') || ' ' || coalesce(category, '') || ' ' || coalesce(repo_url, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(stack, '') || ' ' || coalesce(materials, '') || ' ' || coalesce(specs, '') || ' ' ||
      coalesce(tools, '') || ' ' || coalesce(requirements, '') || ' ' || coalesce(skills, '') || ' ' || coalesce(hardware, '') || ' ' ||
      coalesce(new_purpose, '') || ' ' || coalesce(original_purpose, '') || ' ' || coalesce(status, '') || ' ' || coalesce(license, '')), 'C') ||
    setweight(to_tsvector('english', left(coalesce(tasks, '') || ' ' || coalesce(readme, ''), 12000)), 'D')
  ) stored,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projects_published_has_date check (visibility = 'draft' or published_at is not null)
);

create index if not exists projects_feed_idx on public.projects (published_at desc) where visibility = 'published';
create index if not exists projects_community_idx on public.projects (community, published_at desc) where visibility = 'published';
create index if not exists projects_owner_idx on public.projects (owner_id, created_at desc);
create index if not exists projects_maintainer_idx on public.projects (maintainer_id) where maintainer_id is not null;
create index if not exists projects_credit_idx on public.projects (credit_id) where credit_id is not null;
create index if not exists projects_search_idx on public.projects using gin (search);
create index if not exists projects_tags_idx on public.projects using gin (tag_keys);

create or replace function public.project_link(p_kind text, p_id uuid) returns text
language sql immutable set search_path = '' as $$
  select case when p_kind = 'discussion' then '/workshop/' else '/build/' end || p_id::text
$$;

-- Normalizes a project row before it is written: immutable fields, publication date, derived tags.
create or replace function public.projects_prepare() returns trigger
language plpgsql set search_path = '' as $$
declare
  list text;
begin
  if tg_op = 'UPDATE' then
    if new.owner_id <> old.owner_id or new.community <> old.community or new.kind <> old.kind then
      raise exception 'A published post keeps its creator, community and kind.' using errcode = '42501';
    end if;
    -- Only the creator decides whether a post is public and under what terms. An adopted maintainer
    -- edits documentation but cannot unpublish, re-license or change remake permission.
    if auth.uid() is not null and auth.uid() <> old.owner_id
       and (new.visibility is distinct from old.visibility or new.license is distinct from old.license
            or new.permission is distinct from old.permission) then
      raise exception 'Only the creator can change visibility, license or remake permission.' using errcode = '42501';
    end if;
  else
    new.vote_count := 0;
    new.comment_count := 0;
  end if;
  if new.visibility = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  if new.kind = 'discussion' then
    new.credit_id := null;
  elsif new.credit_id is not null and new.credit_id is distinct from (case when tg_op = 'UPDATE' then old.credit_id end)
        and not exists (select 1 from public.projects d where d.id = new.credit_id and d.kind = 'discussion' and d.visibility = 'published') then
    raise exception 'Invalid discussion credit.' using errcode = '23503';
  end if;
  list := case when new.community = 'software' then new.stack else new.materials end;
  select coalesce(array_agg(t order by ord), '{}') into new.tags
  from (
    select distinct on (lower(t)) t, ord from (
      select btrim(x) as t, ord from regexp_split_to_table(coalesce(list, ''), '[,\n]') with ordinality as s(x, ord)
      union all
      select btrim(x), 1000 + ord from regexp_split_to_table(coalesce(new.category, ''), '[,\n]') with ordinality as s(x, ord)
      union all
      select btrim(x), 2000 + ord from regexp_split_to_table(coalesce(new.specs, ''), '[,\n]') with ordinality as s(x, ord)
        where btrim(x) ~* '^(linux|android|ios|windows|esp32)$'
    ) raw
    where t <> '' and t <> 'Home' and char_length(t) <= 60
    order by lower(t), ord
  ) dedup;
  new.tags := new.tags[1:30];
  select coalesce(array_agg(lower(t)), '{}') into new.tag_keys from unnest(new.tags) as t;
  return new;
end $$;
create trigger projects_prepare before insert or update on public.projects
  for each row execute function public.projects_prepare();
create trigger projects_touch before update on public.projects
  for each row execute function public.touch_updated_at();

alter table public.projects enable row level security;
revoke all on public.projects from anon, authenticated;
grant select on public.projects to anon, authenticated;
-- No grant on id, maintainer_id, counters, tags, search or timestamps. owner_id is insertable but the
-- policy pins it to the caller, and projects_prepare() keeps it immutable.
grant insert (owner_id, community, kind, visibility, status, title, summary, category, license, permission, cross_post,
  repo_url, demo_url, stack, requirements, skills, tasks, history, reuse, readme, specs, hardware, steps, activity,
  completion, materials, source, original_purpose, new_purpose, kg, weight_basis, tools, hours, cost, level, notes,
  purchased, disposal, devices, relationship, change_note, credit_id) on public.projects to authenticated;
grant update (visibility, status, title, summary, category, license, permission, cross_post,
  repo_url, demo_url, stack, requirements, skills, tasks, history, reuse, readme, specs, hardware, steps, activity,
  completion, materials, source, original_purpose, new_purpose, kg, weight_basis, tools, hours, cost, level, notes,
  purchased, disposal, devices, relationship, change_note, credit_id, accepted_comment_id) on public.projects to authenticated;
grant delete on public.projects to authenticated;

create policy "Published posts are public; drafts are private" on public.projects for select to anon, authenticated
  using (visibility = 'published' or owner_id = (select auth.uid()) or maintainer_id = (select auth.uid()));
create policy "Create posts as yourself" on public.projects for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "Creators and adopted maintainers edit" on public.projects for update to authenticated
  using (owner_id = (select auth.uid()) or maintainer_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) or maintainer_id = (select auth.uid()));
create policy "Creators and moderators delete" on public.projects for delete to authenticated
  using (owner_id = (select auth.uid()) or public.is_moderator());

-- ---------------------------------------------------------------------------------------------------
-- Images: ordered, up to six per post. url is a Supabase Storage public URL (or a bundled /N.webp asset);
-- storage_path lets the server remove the object when the image or post is deleted.
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.project_images (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  position smallint not null check (position between 0 and 5),
  url text not null check (char_length(url) <= 1000 and (url ~ '^https://[^\s]+$' or url ~ '^/[0-9]+\.webp$')),
  storage_path text check (storage_path is null or (char_length(storage_path) <= 300 and storage_path !~ '\.\.')),
  created_at timestamptz not null default now(),
  unique (project_id, position)
);
alter table public.project_images enable row level security;
revoke all on public.project_images from anon, authenticated;
grant select on public.project_images to anon, authenticated;
grant insert (project_id, position, url, storage_path), delete on public.project_images to authenticated;
create policy "Images follow post visibility" on public.project_images for select to anon, authenticated
  using (exists (select 1 from public.projects p where p.id = project_id));
create policy "Editors add images" on public.project_images for insert to authenticated
  with check (exists (select 1 from public.projects p where p.id = project_id
    and (p.owner_id = (select auth.uid()) or p.maintainer_id = (select auth.uid())))
    -- An uploaded object must sit in the caller's folder, or in the creator's folder when an adopted
    -- maintainer re-saves the creator's existing images. Storage policies still stop anyone deleting
    -- files outside their own folder.
    and (storage_path is null or split_part(storage_path, '/', 1) = (select auth.uid())::text
         or split_part(storage_path, '/', 1) = (select p.owner_id::text from public.projects p where p.id = project_id)));
create policy "Editors remove images" on public.project_images for delete to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id
    and (p.owner_id = (select auth.uid()) or p.maintainer_id = (select auth.uid()))));

-- ---------------------------------------------------------------------------------------------------
-- Lineage: a project's sources. One row per (child, parent); a combination has several parents.
-- Rows are immutable once written; deleting either project removes the edge only.
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.project_relationships (
  child_id uuid not null references public.projects (id) on delete cascade,
  parent_id uuid not null references public.projects (id) on delete cascade,
  kind text not null check (kind in ('remade_from', 'inspired_by', 'adapted_for', 'extended_by', 'combined_from', 'adopted_from')),
  position smallint not null default 0 check (position between 0 and 9),
  created_at timestamptz not null default now(),
  primary key (child_id, parent_id),
  constraint relationships_not_self check (child_id <> parent_id)
);
create index if not exists relationships_parent_idx on public.project_relationships (parent_id);

-- Validation runs with definer rights so a cycle hidden behind someone else's draft is still detected.
create or replace function public.relationships_validate() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  child public.projects;
  parent public.projects;
begin
  select * into child from public.projects where id = new.child_id;
  if not found or child.kind <> 'project' then
    raise exception 'Only projects can have sources.' using errcode = '23514';
  end if;
  if child.owner_id is distinct from auth.uid() and auth.uid() is not null then
    raise exception 'Only the creator can record sources.' using errcode = '42501';
  end if;
  select * into parent from public.projects where id = new.parent_id;
  if not found or parent.kind <> 'project' or parent.visibility <> 'published' then
    raise exception 'Unknown source project.' using errcode = '23503';
  end if;
  if parent.license = 'No remakes' or parent.permission <> 'Allowed' then
    raise exception 'The creator of % does not allow remakes.', parent.title using errcode = '42501';
  end if;
  if (select count(*) from public.project_relationships where child_id = new.child_id) >= 10 then
    raise exception 'A project can have at most ten sources.' using errcode = '23514';
  end if;
  -- Reject cycles: the new parent must not already descend from the child.
  if exists (
    with recursive down (id) as (
      select r.child_id from public.project_relationships r where r.parent_id = new.child_id
      union
      select r.child_id from public.project_relationships r join down d on r.parent_id = d.id
    )
    select 1 from down where id = new.parent_id
  ) then
    raise exception 'That relationship would create a cycle.' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.relationships_validate() from public, anon, authenticated;
create trigger relationships_validate before insert on public.project_relationships
  for each row execute function public.relationships_validate();

-- Tells a source's creator that a public remake or combination now credits their work.
create or replace function public.notify_remade(child public.projects, p_parent uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  parent public.projects;
begin
  select * into parent from public.projects where id = p_parent;
  if parent.id is null then return; end if;
  perform public.notify(parent.owner_id, child.owner_id, 'remade',
    case when p_kind = 'combined_from' then 'combined your work in ' || child.title else 'remade ' || parent.title end,
    public.project_link(child.kind, child.id), 'project', child.id);
end $$;
revoke execute on function public.notify_remade(public.projects, uuid, text) from public, anon, authenticated;

-- A remake created already public notifies at once; a draft notifies when first published (below).
create or replace function public.relationships_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  child public.projects;
begin
  select * into child from public.projects where id = new.child_id;
  if child.visibility = 'published' then
    perform public.notify_remade(child, new.parent_id, new.kind);
  end if;
  return new;
end $$;
revoke execute on function public.relationships_notify() from public, anon, authenticated;
create trigger relationships_notify after insert on public.project_relationships
  for each row execute function public.relationships_notify();

-- Only the first publication notifies (published_at is set once and never cleared), so toggling a
-- remake between draft and published cannot spam its sources' creators.
create or replace function public.projects_published_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rel record;
begin
  if old.published_at is null and new.visibility = 'published' then
    for rel in select r.parent_id, r.kind from public.project_relationships r where r.child_id = new.id loop
      perform public.notify_remade(new, rel.parent_id, rel.kind);
    end loop;
  end if;
  return new;
end $$;
revoke execute on function public.projects_published_notify() from public, anon, authenticated;
create trigger projects_published_notify after update of visibility on public.projects
  for each row execute function public.projects_published_notify();

alter table public.project_relationships enable row level security;
revoke all on public.project_relationships from anon, authenticated;
grant select on public.project_relationships to anon, authenticated;
grant insert (child_id, parent_id, kind, position) on public.project_relationships to authenticated;
create policy "Lineage follows the remake's visibility" on public.project_relationships for select to anon, authenticated
  using (exists (select 1 from public.projects p where p.id = child_id)
         -- A source that is no longer visible (e.g. unpublished) is not revealed, not even by id.
         and exists (select 1 from public.projects p where p.id = parent_id));
create policy "Creators record their sources" on public.project_relationships for insert to authenticated
  with check (exists (select 1 from public.projects p where p.id = child_id and p.owner_id = (select auth.uid())));

-- ---------------------------------------------------------------------------------------------------
-- Revision and adoption history (public with the project)
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.project_history (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null default auth.uid(),
  kind text not null default 'update' check (kind in ('update', 'adoption', 'resume')),
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists project_history_project_idx on public.project_history (project_id, created_at desc);
alter table public.project_history enable row level security;
revoke all on public.project_history from anon, authenticated;
grant select on public.project_history to anon, authenticated;
grant insert (project_id, actor_id, body) on public.project_history to authenticated;
create policy "History follows project visibility" on public.project_history for select to anon, authenticated
  using (exists (select 1 from public.projects p where p.id = project_id));
create policy "Editors record updates" on public.project_history for insert to authenticated
  with check (actor_id = (select auth.uid()) and kind = 'update' and exists (select 1 from public.projects p
    where p.id = project_id and (p.owner_id = (select auth.uid()) or p.maintainer_id = (select auth.uid()))));

-- ---------------------------------------------------------------------------------------------------
-- Optional AI analysis and embedding of public descriptive fields (written only after the creator opts in).
-- Stored as a plain float array: similarity is computed per pair in the app, so pgvector is not needed yet.
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.project_analysis (
  project_id uuid primary key references public.projects (id) on delete cascade,
  analysis jsonb not null default '{}'::jsonb check (jsonb_typeof(analysis) = 'object'),
  embedding real[] check (embedding is null or cardinality(embedding) <= 4096),
  model text not null default '' check (char_length(model) <= 100),
  updated_at timestamptz not null default now()
);
alter table public.project_analysis enable row level security;
revoke all on public.project_analysis from anon, authenticated;
grant select on public.project_analysis to anon, authenticated;
grant insert (project_id, analysis, embedding, model), update (analysis, embedding, model, updated_at) on public.project_analysis to authenticated;
create policy "Analysis follows project visibility" on public.project_analysis for select to anon, authenticated
  using (exists (select 1 from public.projects p where p.id = project_id));
create policy "Creators store analysis" on public.project_analysis for insert to authenticated
  with check (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = (select auth.uid())));
create policy "Creators refresh analysis" on public.project_analysis for update to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.projects p where p.id = project_id and p.owner_id = (select auth.uid())));

-- ---------------------------------------------------------------------------------------------------
-- save_project: one atomic write for create/edit with sources and ordered images.
-- SECURITY INVOKER: every statement runs under the caller's grants and RLS.
--   p          projects columns as JSON (unknown keys ignored; non-editable columns never copied)
--   p_parents  source ids for a new remake or combination (ignored on edit: lineage is immutable)
--   p_kind     relationship kind for a single source
--   p_images   [{url, path}] in display order
--   p_change   history note for an edit
-- ---------------------------------------------------------------------------------------------------
create or replace function public.save_project(
  p jsonb, p_parents uuid[] default '{}', p_kind text default 'remade_from',
  p_images jsonb default '[]'::jsonb, p_change text default ''
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  r public.projects;
  v_id uuid;
  n int := coalesce(array_length(p_parents, 1), 0);
begin
  if auth.uid() is null then
    raise exception 'Please sign in.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_images) <> 'array' or jsonb_array_length(p_images) > 6 then
    raise exception 'Up to six images.' using errcode = '23514';
  end if;
  r := jsonb_populate_record(null::public.projects, p);
  if r.id is null then
    insert into public.projects (owner_id, community, kind, visibility, status, title, summary, category, license, permission,
      cross_post, repo_url, demo_url, stack, requirements, skills, tasks, history, reuse, readme, specs, hardware, steps, activity,
      completion, materials, source, original_purpose, new_purpose, kg, weight_basis, tools, hours, cost, level, notes, purchased,
      disposal, devices, relationship, change_note, credit_id)
    values (auth.uid(), r.community, coalesce(r.kind, 'project'), coalesce(r.visibility, 'published'), coalesce(r.status, ''),
      r.title, r.summary, coalesce(r.category, ''), coalesce(r.license, ''), coalesce(r.permission, 'Allowed'),
      coalesce(r.cross_post, false), coalesce(r.repo_url, ''), coalesce(r.demo_url, ''), coalesce(r.stack, ''),
      coalesce(r.requirements, ''), coalesce(r.skills, ''), coalesce(r.tasks, ''), coalesce(r.history, ''), coalesce(r.reuse, ''),
      coalesce(r.readme, ''), coalesce(r.specs, ''), coalesce(r.hardware, ''), coalesce(r.steps, ''), coalesce(r.activity, ''),
      r.completion, coalesce(r.materials, ''), coalesce(r.source, ''), coalesce(r.original_purpose, ''), coalesce(r.new_purpose, ''),
      r.kg, coalesce(r.weight_basis, 'Estimated'), coalesce(r.tools, ''), r.hours, r.cost, coalesce(r.level, ''), coalesce(r.notes, ''),
      coalesce(r.purchased, ''), coalesce(r.disposal, ''), r.devices, coalesce(r.relationship, ''), coalesce(r.change_note, ''), r.credit_id)
    returning id into v_id;
    for i in 1 .. n loop
      insert into public.project_relationships (child_id, parent_id, kind, position)
      values (v_id, p_parents[i], case when n > 1 then 'combined_from' else coalesce(p_kind, 'remade_from') end, i - 1);
    end loop;
  else
    update public.projects set
      visibility = coalesce(r.visibility, visibility), status = coalesce(r.status, ''), title = r.title, summary = r.summary,
      category = coalesce(r.category, ''), license = coalesce(r.license, ''), permission = coalesce(r.permission, 'Allowed'),
      cross_post = coalesce(r.cross_post, false), repo_url = coalesce(r.repo_url, ''), demo_url = coalesce(r.demo_url, ''),
      stack = coalesce(r.stack, ''), requirements = coalesce(r.requirements, ''), skills = coalesce(r.skills, ''),
      tasks = coalesce(r.tasks, ''), history = coalesce(r.history, ''), reuse = coalesce(r.reuse, ''), readme = coalesce(r.readme, ''),
      specs = coalesce(r.specs, ''), hardware = coalesce(r.hardware, ''), steps = coalesce(r.steps, ''), activity = coalesce(r.activity, ''),
      completion = r.completion, materials = coalesce(r.materials, ''), source = coalesce(r.source, ''),
      original_purpose = coalesce(r.original_purpose, ''), new_purpose = coalesce(r.new_purpose, ''), kg = r.kg,
      weight_basis = coalesce(r.weight_basis, 'Estimated'), tools = coalesce(r.tools, ''), hours = r.hours, cost = r.cost,
      level = coalesce(r.level, ''), notes = coalesce(r.notes, ''), purchased = coalesce(r.purchased, ''),
      disposal = coalesce(r.disposal, ''), devices = r.devices, relationship = coalesce(r.relationship, ''),
      change_note = coalesce(r.change_note, ''), credit_id = r.credit_id
    where id = r.id
    returning id into v_id;
    if v_id is null then
      raise exception 'You cannot edit this post.' using errcode = '42501';
    end if;
    insert into public.project_history (project_id, actor_id, body)
    values (v_id, auth.uid(), left(coalesce(nullif(btrim(p_change), ''), 'Updated project documentation'), 500));
  end if;
  delete from public.project_images where project_id = v_id;
  insert into public.project_images (project_id, position, url, storage_path)
  select v_id, (ord - 1)::smallint, e ->> 'url', nullif(e ->> 'path', '')
  from jsonb_array_elements(p_images) with ordinality as t (e, ord);
  return v_id;
end $$;
revoke execute on function public.save_project(jsonb, uuid[], text, jsonb, text) from public, anon;
grant execute on function public.save_project(jsonb, uuid[], text, jsonb, text) to authenticated;
