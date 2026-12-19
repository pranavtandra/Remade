-- Remade · part 8: discovery sidebar (Trending topics).
-- Non-destructive: adds one read-only function. SECURITY INVOKER, so it counts only what the caller's
-- RLS lets them see (published projects), exactly like popular_tags().

-- Most used tags among published projects, for every trending range in one call:
-- p_days 1 (today), 7 (this week), 30 (this month) and 0 (all time). Up to p_limit tags per range,
-- ranked by number of projects, ties broken alphabetically. Tags are grouped case-insensitively.
create or replace function public.trending_topics(p_community text default null, p_limit integer default 5)
returns table (days integer, tag text, uses bigint)
language sql stable set search_path = '' as $$
  with ranges (days) as (values (1), (7), (30), (0)),
  counted as (
    select r.days, (array_agg(t order by t))[1] as tag, count(*) as uses
    from ranges r
    join public.projects p
      on p.visibility = 'published' and p.kind = 'project'
     and (r.days = 0 or p.published_at >= now() - make_interval(days => r.days))
     and (p_community is null or p.community = p_community or p.cross_post)
    cross join lateral unnest(p.tags) as t
    group by r.days, lower(t)
  ),
  ranked as (
    select c.days, c.tag, c.uses, row_number() over (partition by c.days order by c.uses desc, c.tag) as rn
    from counted c
  )
  select ranked.days, ranked.tag, ranked.uses from ranked
  where ranked.rn <= least(greatest(coalesce(p_limit, 5), 1), 20)
  order by ranked.days, ranked.rn
$$;
