-- Remade · part 7: feed ranking, search, tags, lineage and match candidates.
-- All functions are SECURITY INVOKER: they see exactly what the caller's RLS allows, so drafts,
-- private inventory and messages can never leak into feeds or search.

-- feed() reads the viewer's community mutes and inventory. Signed-out visitors need SELECT on those
-- tables for the query to plan; no policy grants anon any row, so they always read as empty.
grant select on public.community_mutes, public.inventory_items to anon;

-- Number of published remakes of a project.
create or replace function public.remake_count(p_id uuid) returns bigint
language sql stable set search_path = '' as $$
  select count(*) from public.project_relationships r
  join public.projects c on c.id = r.child_id and c.visibility = 'published'
  where r.parent_id = p_id
$$;

-- Feed ranking. Returns ids in order plus the total match count; the app then selects the columns it needs.
--   Hot          (votes + 2·replies + 4·remakes) / (2 + age in hours)^1.35   (time-decayed engagement)
--   New          strict reverse chronological
--   Top          votes, optionally within p_days
--   Needs help   3·unanswered discussion + 2·help/adoption/contributor signals + 1·open tasks (> 0 only)
--   Most Remade  published remakes
--   For You      25·joined community + 30·followed creator + 100·text match with your inventory
-- Ties break by publication time then id, so paging is stable.
create or replace function public.feed(
  p_community text default null,
  p_scoped boolean default false,
  p_sort text default 'Hot',
  p_days integer default 0,
  p_view text default null,
  p_query text default null,
  p_tag text default null,
  p_filters jsonb default '{}'::jsonb,
  p_limit integer default 12,
  p_offset integer default 0
) returns table (id uuid, score double precision, total bigint)
language sql stable set search_path = '' as $$
  with viewer as (select auth.uid() as uid),
  stock as (
    select string_agg(regexp_replace(i.name, '[,\n&|!():*<>''"]+', ' or ', 'g'), ' or ') as q
    from public.inventory_items i where i.owner_id = (select uid from viewer)
  ),
  base as (
    select p.*, public.remake_count(p.id) as remakes,
      (case when p.kind = 'discussion' and p.comment_count = 0 then 3 else 0 end
       + case when (p.status || ' ' || p.license || ' ' || p.category) ~* 'help|adoption|contributor|maintainer|feedback|abandoned|question|repair|collaboration' then 2 else 0 end
       + case when p.kind = 'project' and p.tasks <> '' then 1 else 0 end) as need
    from public.projects p
    where p.visibility = 'published'
      and (p_community is null or p.community = p_community or p.cross_post)
      and (p_scoped or not exists (select 1 from public.community_mutes m where m.user_id = (select uid from viewer) and m.community = p.community))
      and (coalesce(p_days, 0) <= 0 or p.published_at >= now() - make_interval(days => p_days))
      and (coalesce(p_tag, '') = '' or p.tag_keys @> array[lower(p_tag)])
      and (coalesce(btrim(p_query), '') = ''
           or p.search @@ websearch_to_tsquery('english', p_query)
           or p.title ilike '%' || public.escape_like(p_query) || '%'
           or exists (select 1 from public.profiles u where u.id = p.owner_id and u.username ilike '%' || public.escape_like(p_query) || '%'))
      and (coalesce(p_view, '') = ''
           or (p_view = 'Following' and (exists (select 1 from public.follows f where f.follower_id = (select uid from viewer) and f.followee_id = p.owner_id)
                                       or exists (select 1 from public.community_memberships c where c.user_id = (select uid from viewer) and c.community = p.community)))
           or (p_view = 'Projects' and p.kind = 'project')
           or (p_view = 'Discussions' and p.kind = 'discussion')
           or (p_view = 'Repositories' and (p.repo_url <> '' or p.readme <> ''))
           or (p_view = 'Devices' and (p.devices is not null or p.specs <> ''))
           or (p_view not in ('Following', 'Projects', 'Discussions', 'Repositories', 'Devices') and p.status = p_view))
      -- Free-text field filters from the filter dialog (case-insensitive substring).
      and (p_filters ->> 'category' is null or p.category ilike '%' || public.escape_like(p_filters ->> 'category') || '%')
      and (p_filters ->> 'level' is null or p.level ilike '%' || public.escape_like(p_filters ->> 'level') || '%')
      and (p_filters ->> 'status' is null or p.status ilike '%' || public.escape_like(p_filters ->> 'status') || '%')
      and (p_filters ->> 'stack' is null or p.stack ilike '%' || public.escape_like(p_filters ->> 'stack') || '%')
      and (p_filters ->> 'materials' is null or p.materials ilike '%' || public.escape_like(p_filters ->> 'materials') || '%')
      and (p_filters ->> 'tools' is null or p.tools ilike '%' || public.escape_like(p_filters ->> 'tools') || '%')
      and (p_filters ->> 'cost' is null or coalesce(p.cost::text, '') ilike '%' || public.escape_like(p_filters ->> 'cost') || '%')
      and (p_filters ->> 'hours' is null or coalesce(p.hours::text, '') ilike '%' || public.escape_like(p_filters ->> 'hours') || '%')
      and (p_filters ->> 'hardware' is null or p.hardware ilike '%' || public.escape_like(p_filters ->> 'hardware') || '%')
      and (p_filters ->> 'requirements' is null or p.requirements ilike '%' || public.escape_like(p_filters ->> 'requirements') || '%')
      and (p_filters ->> 'license' is null or p.license ilike '%' || public.escape_like(p_filters ->> 'license') || '%')
      and (p_filters ->> 'kg' is null or coalesce(p.kg::text, '') ilike '%' || public.escape_like(p_filters ->> 'kg') || '%')
      and (p_filters ->> 'skills' is null or p.skills ilike '%' || public.escape_like(p_filters ->> 'skills') || '%')
      and (p_filters ->> 'activity' is null or p.activity ilike '%' || public.escape_like(p_filters ->> 'activity') || '%')
      and (p_filters ->> 'completion' is null or coalesce(p.completion::text, '') ilike '%' || public.escape_like(p_filters ->> 'completion') || '%')
      and (p_filters ->> 'specs' is null or p.specs ilike '%' || public.escape_like(p_filters ->> 'specs') || '%')
  ),
  scored as (
    select b.id, b.published_at, b.need,
      (case p_sort
        when 'New' then extract(epoch from b.published_at)
        when 'Top' then b.vote_count
        when 'Needs help' then b.need
        when 'Most Remade' then b.remakes
        when 'For You' then
          25 * (exists (select 1 from public.community_memberships c where c.user_id = (select uid from viewer) and c.community = b.community))::int
          + 30 * (exists (select 1 from public.follows f where f.follower_id = (select uid from viewer) and f.followee_id = b.owner_id))::int
          + 100 * coalesce((select ts_rank(b.search, websearch_to_tsquery('english', s.q)) from stock s where s.q is not null), 0)
        else (b.vote_count + b.comment_count * 2 + b.remakes * 4)
             / power(2 + greatest(0, extract(epoch from now() - b.published_at) / 3600.0), 1.35)
      end)::double precision as score
    from base b
  )
  select s.id, s.score, count(*) over () as total
  from scored s
  where p_sort <> 'Needs help' or s.need > 0
  order by s.score desc, s.published_at desc, s.id desc
  limit least(greatest(coalesce(p_limit, 12), 1), 500)
  offset greatest(coalesce(p_offset, 0), 0)
$$;

-- Most used tags among published projects in a scope (sidebar).
create or replace function public.popular_tags(p_community text default null, p_limit integer default 6)
returns table (tag text, uses bigint)
language sql stable set search_path = '' as $$
  select (array_agg(t order by t))[1] as tag, count(*) as uses
  from public.projects p, unnest(p.tags) as t
  where p.visibility = 'published' and p.kind = 'project'
    and (p_community is null or p.community = p_community or p.cross_post)
  group by lower(t)
  order by uses desc, tag
  limit least(greatest(coalesce(p_limit, 6), 1), 50)
$$;

-- Every visible project connected to p_root through lineage (ancestors, descendants and their relatives).
create or replace function public.project_family(p_root uuid)
returns table (id uuid)
language sql stable set search_path = '' as $$
  with recursive fam (id) as (
    select p_root
    union
    select case when r.parent_id = f.id then r.child_id else r.parent_id end
    from public.project_relationships r
    join fam f on r.parent_id = f.id or r.child_id = f.id
  )
  select f.id from fam f join public.projects p on p.id = f.id
  limit 500
$$;

-- Candidate projects for deterministic matching: the ones sharing the most words with the project's
-- title, description and tags, then the most recent. Final scores are computed by the app (model.ts).
create or replace function public.match_candidates(p_project uuid, p_limit integer default 120)
returns table (id uuid)
language sql stable set search_path = '' as $$
  with target as (
    select p.id,
      (select string_agg(quote_literal(l), ' | ')
       from unnest(tsvector_to_array(to_tsvector('english',
         p.title || ' ' || p.summary || ' ' || array_to_string(p.tags, ' ') || ' ' || p.requirements || ' ' || p.specs))) as l
       where char_length(l) > 2) as q
    from public.projects p where p.id = p_project
  )
  select c.id
  from public.projects c, target t
  where c.visibility = 'published' and c.kind = 'project' and c.id <> t.id
  order by (case when t.q is null then 0 else ts_rank(c.search, to_tsquery('english', t.q)) end) desc, c.published_at desc
  limit least(greatest(coalesce(p_limit, 120), 1), 300)
$$;
