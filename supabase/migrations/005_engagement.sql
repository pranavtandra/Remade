-- Remade normalized schema · part 3: votes, bookmarks, threaded comments, polls, task interest,
-- step progress and adoption requests.

-- Rejects more than `max_count` rows by the caller in `table_name` within `window_interval`.
-- Used by insert triggers on user-generated content as a cheap per-user rate limit.
create or replace function public.enforce_rate_limit(recent integer, max_count integer, what text) returns void
language plpgsql set search_path = '' as $$
begin
  if recent >= max_count then
    raise exception 'You are % too quickly. Please wait a moment.', what using errcode = '54000';
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------
-- Project votes: one per user per project; counts maintained atomically by trigger.
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.project_votes (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index if not exists project_votes_user_idx on public.project_votes (user_id);
alter table public.project_votes enable row level security;
revoke all on public.project_votes from anon, authenticated;
grant select on public.project_votes to anon, authenticated;
grant insert (project_id, user_id), delete on public.project_votes to authenticated;
create policy "Votes on visible posts are public" on public.project_votes for select to anon, authenticated
  using (exists (select 1 from public.projects p where p.id = project_id));
create policy "Vote as yourself on published posts" on public.project_votes for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.projects p where p.id = project_id and p.visibility = 'published'));
create policy "Remove your own vote" on public.project_votes for delete to authenticated using (user_id = (select auth.uid()));

create or replace function public.project_votes_count() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p public.projects;
begin
  if tg_op = 'INSERT' then
    update public.projects set vote_count = vote_count + 1 where id = new.project_id returning * into p;
    perform public.notify(p.owner_id, new.user_id, 'upvoted', 'upvoted ' || p.title, public.project_link(p.kind, p.id), 'project', p.id);
    return new;
  end if;
  update public.projects set vote_count = greatest(vote_count - 1, 0) where id = old.project_id;
  return old;
end $$;
revoke execute on function public.project_votes_count() from public, anon, authenticated;
create trigger project_votes_count after insert or delete on public.project_votes
  for each row execute function public.project_votes_count();

-- ---------------------------------------------------------------------------------------------------
-- Bookmarks: private collections
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.bookmarks (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, project_id)
);
alter table public.bookmarks enable row level security;
revoke all on public.bookmarks from anon, authenticated;
grant select, insert (user_id, project_id), delete on public.bookmarks to authenticated;
create policy "Own bookmarks: read" on public.bookmarks for select to authenticated using (user_id = (select auth.uid()));
create policy "Own bookmarks: save visible posts" on public.bookmarks for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.projects p where p.id = project_id));
create policy "Own bookmarks: remove" on public.bookmarks for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------------
-- Threaded comments. Deleting is a soft delete (body cleared) so replies keep their place in the thread.
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  parent_id uuid references public.comments (id) on delete set null,
  body text not null check (char_length(body) <= 4000),
  vote_count integer not null default 0,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  constraint comments_body_present check (deleted_at is not null or char_length(btrim(body)) > 0)
);
create index if not exists comments_project_idx on public.comments (project_id, created_at);
create index if not exists comments_parent_idx on public.comments (parent_id) where parent_id is not null;
create index if not exists comments_author_idx on public.comments (author_id, created_at desc);

alter table public.projects drop constraint if exists projects_accepted_comment_fkey;
alter table public.projects add constraint projects_accepted_comment_fkey
  foreign key (accepted_comment_id) references public.comments (id) on delete set null;

create or replace function public.comments_prepare() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.vote_count := 0;
    new.edited_at := null;
    new.deleted_at := null;
    new.created_at := now();
    if new.parent_id is not null and not exists (
         select 1 from public.comments c where c.id = new.parent_id and c.project_id = new.project_id) then
      raise exception 'A reply must belong to the same discussion.' using errcode = '23514';
    end if;
    perform public.enforce_rate_limit(
      (select count(*)::int from public.comments c where c.author_id = new.author_id and c.created_at > now() - interval '1 minute'),
      10, 'commenting');
  else
    if new.deleted_at is not null then
      new.body := '';
      new.deleted_at := coalesce(old.deleted_at, now());
    elsif old.deleted_at is not null then
      raise exception 'A deleted comment cannot be restored.' using errcode = '42501';
    elsif new.body is distinct from old.body then
      -- Moderators may remove a comment, but only its author may change what it says.
      -- (No JWT means a trusted admin/SQL-editor session, as in projects_prepare.)
      if auth.uid() is not null and auth.uid() <> old.author_id then
        raise exception 'Only the author can edit a comment.' using errcode = '42501';
      end if;
      new.edited_at := now();
    end if;
  end if;
  return new;
end $$;
create trigger comments_prepare before insert or update on public.comments
  for each row execute function public.comments_prepare();

create or replace function public.comments_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  p public.projects;
  parent_author uuid;
  link text;
  mention text;
  target uuid;
  sent int := 0;
begin
  update public.projects set comment_count = comment_count + 1 where id = new.project_id returning * into p;
  link := public.project_link(p.kind, p.id) || '?comments=1#' || new.id::text;
  if new.parent_id is not null then
    select author_id into parent_author from public.comments where id = new.parent_id;
    if parent_author is distinct from p.owner_id then
      perform public.notify(parent_author, new.author_id, 'replied', 'replied to you', link, 'comment', new.id);
    end if;
  end if;
  perform public.notify(p.owner_id, new.author_id, 'commented', 'commented on ' || p.title, link, 'comment', new.id);
  for mention in select distinct m[1] from regexp_matches(new.body, '(?:^|\s)@([A-Za-z0-9_][A-Za-z0-9_.-]{1,24})', 'g') as m loop
    exit when sent >= 10;
    select id into target from public.profiles where lower(username) = lower(mention);
    if target is not null and target <> p.owner_id and target is distinct from parent_author then
      perform public.notify(target, new.author_id, 'mentioned', 'mentioned you in ' || p.title, link, 'comment', new.id);
      sent := sent + 1;
    end if;
  end loop;
  return new;
end $$;
revoke execute on function public.comments_created() from public, anon, authenticated;
create trigger comments_created after insert on public.comments
  for each row execute function public.comments_created();

alter table public.comments enable row level security;
revoke all on public.comments from anon, authenticated;
grant select on public.comments to anon, authenticated;
grant insert (project_id, author_id, parent_id, body) on public.comments to authenticated;
grant update (body, deleted_at) on public.comments to authenticated;
create policy "Comments follow post visibility" on public.comments for select to anon, authenticated
  using (exists (select 1 from public.projects p where p.id = project_id));
create policy "Comment as yourself on published posts" on public.comments for insert to authenticated
  with check (author_id = (select auth.uid()) and exists (select 1 from public.projects p where p.id = project_id and p.visibility = 'published'));
create policy "Authors and moderators edit or delete comments" on public.comments for update to authenticated
  using (author_id = (select auth.uid()) or public.is_moderator())
  with check (author_id = (select auth.uid()) or public.is_moderator());

-- Accepted answers: only the post's creator (or a moderator) may choose one, and only a comment on that post.
create or replace function public.projects_accept_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.accepted_comment_id is distinct from old.accepted_comment_id then
    if auth.uid() is not null and auth.uid() <> old.owner_id and not public.is_moderator() then
      raise exception 'Only the author can select an answer.' using errcode = '42501';
    end if;
    if new.accepted_comment_id is not null and not exists (
         select 1 from public.comments c where c.id = new.accepted_comment_id and c.project_id = new.id and c.deleted_at is null) then
      raise exception 'Choose a comment from this discussion.' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
create trigger projects_accept_guard before update of accepted_comment_id on public.projects
  for each row execute function public.projects_accept_guard();

create or replace function public.projects_accept_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_author uuid;
begin
  if new.accepted_comment_id is not null and new.accepted_comment_id is distinct from old.accepted_comment_id then
    select author_id into v_author from public.comments where id = new.accepted_comment_id;
    perform public.notify(v_author, new.owner_id, 'accepted', 'accepted your answer',
      public.project_link(new.kind, new.id) || '?comments=1#' || new.accepted_comment_id::text, 'comment', new.accepted_comment_id);
  end if;
  return new;
end $$;
revoke execute on function public.projects_accept_notify() from public, anon, authenticated;
create trigger projects_accept_notify after update of accepted_comment_id on public.projects
  for each row execute function public.projects_accept_notify();

-- ---------------------------------------------------------------------------------------------------
-- Comment votes
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.comment_votes (
  comment_id uuid not null references public.comments (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create index if not exists comment_votes_user_idx on public.comment_votes (user_id);
alter table public.comment_votes enable row level security;
revoke all on public.comment_votes from anon, authenticated;
grant select on public.comment_votes to anon, authenticated;
grant insert (comment_id, user_id), delete on public.comment_votes to authenticated;
create policy "Comment votes follow comment visibility" on public.comment_votes for select to anon, authenticated
  using (exists (select 1 from public.comments c where c.id = comment_id));
create policy "Vote on visible comments as yourself" on public.comment_votes for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.comments c where c.id = comment_id and c.deleted_at is null));
create policy "Remove your own comment vote" on public.comment_votes for delete to authenticated using (user_id = (select auth.uid()));

create or replace function public.comment_votes_count() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.comments set vote_count = vote_count + 1 where id = new.comment_id;
    return new;
  end if;
  update public.comments set vote_count = greatest(vote_count - 1, 0) where id = old.comment_id;
  return old;
end $$;
revoke execute on function public.comment_votes_count() from public, anon, authenticated;
create trigger comment_votes_count after insert or delete on public.comment_votes
  for each row execute function public.comment_votes_count();

-- ---------------------------------------------------------------------------------------------------
-- Polls (a discussion with status 'Poll'; options are the lines of `tasks`). One vote per member.
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.poll_votes (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  option text not null check (char_length(option) between 1 and 300),
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create or replace function public.poll_votes_validate() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.projects p where p.id = new.project_id and p.kind = 'discussion' and p.status = 'Poll'
                   and new.option = any (select btrim(l) from regexp_split_to_table(p.tasks, '\n') l)) then
    raise exception 'Unknown option.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger poll_votes_validate before insert or update on public.poll_votes
  for each row execute function public.poll_votes_validate();
alter table public.poll_votes enable row level security;
revoke all on public.poll_votes from anon, authenticated;
grant select on public.poll_votes to anon, authenticated;
grant insert (project_id, user_id, option), update (option), delete on public.poll_votes to authenticated;
create policy "Poll results are public" on public.poll_votes for select to anon, authenticated
  using (exists (select 1 from public.projects p where p.id = project_id));
create policy "Vote in polls as yourself" on public.poll_votes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Change your poll vote" on public.poll_votes for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Withdraw your poll vote" on public.poll_votes for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------------
-- Interest in outstanding software tasks (the lines of `tasks`)
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.task_interests (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  task text not null check (char_length(task) between 1 and 300),
  created_at timestamptz not null default now(),
  primary key (project_id, user_id, task)
);
create or replace function public.task_interests_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p public.projects;
begin
  select * into p from public.projects where id = new.project_id;
  if p.id is null or p.community <> 'software' or p.kind <> 'project' or p.visibility <> 'published'
     or not (new.task = any (select btrim(l) from regexp_split_to_table(p.tasks, '\n') l)) then
    raise exception 'Unknown task.' using errcode = '23514';
  end if;
  perform public.notify(p.owner_id, new.user_id, 'interest', 'is interested in ' || new.task, public.project_link(p.kind, p.id), 'project', p.id);
  return new;
end $$;
revoke execute on function public.task_interests_created() from public, anon, authenticated;
create trigger task_interests_created before insert on public.task_interests
  for each row execute function public.task_interests_created();
alter table public.task_interests enable row level security;
revoke all on public.task_interests from anon, authenticated;
grant select on public.task_interests to anon, authenticated;
grant insert (project_id, user_id, task), delete on public.task_interests to authenticated;
create policy "Task interest is public" on public.task_interests for select to anon, authenticated
  using (exists (select 1 from public.projects p where p.id = project_id));
create policy "Register interest as yourself" on public.task_interests for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Withdraw your interest" on public.task_interests for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------------
-- Private checklist progress on build instructions
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.step_progress (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  step smallint not null check (step between 0 and 500),
  created_at timestamptz not null default now(),
  primary key (user_id, project_id, step)
);
alter table public.step_progress enable row level security;
revoke all on public.step_progress from anon, authenticated;
grant select, insert (user_id, project_id, step), delete on public.step_progress to authenticated;
create policy "Own progress: read" on public.step_progress for select to authenticated using (user_id = (select auth.uid()));
create policy "Own progress: add" on public.step_progress for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.projects p where p.id = project_id));
create policy "Own progress: remove" on public.step_progress for delete to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------------
-- Adoption of abandoned software. Records stewardship on Remade only: GitHub rights never change.
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.adoption_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  applicant_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 20 and 4000),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index if not exists adoption_one_pending_idx on public.adoption_requests (project_id, applicant_id) where status = 'pending';
create index if not exists adoption_project_idx on public.adoption_requests (project_id, created_at desc);

create or replace function public.adoption_requests_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p public.projects;
begin
  select * into p from public.projects where id = new.project_id;
  new.status := 'pending';
  new.decided_at := null;
  if p.id is null or p.community <> 'software' or p.kind <> 'project' or p.visibility <> 'published'
     or p.status <> 'Open for Adoption' or p.maintainer_id is not null or p.owner_id = new.applicant_id then
    raise exception 'Invalid or pending application.' using errcode = '23514';
  end if;
  perform public.enforce_rate_limit(
    (select count(*)::int from public.adoption_requests a where a.applicant_id = new.applicant_id and a.created_at > now() - interval '1 hour'),
    5, 'requesting adoptions');
  perform public.notify(p.owner_id, new.applicant_id, 'adoption', 'requested adoption of ' || p.title, public.project_link(p.kind, p.id), 'adoption', new.id);
  return new;
end $$;
revoke execute on function public.adoption_requests_created() from public, anon, authenticated;
create trigger adoption_requests_created before insert on public.adoption_requests
  for each row execute function public.adoption_requests_created();

alter table public.adoption_requests enable row level security;
revoke all on public.adoption_requests from anon, authenticated;
grant select, insert (project_id, applicant_id, body) on public.adoption_requests to authenticated;
create policy "Applicants and creators read requests" on public.adoption_requests for select to authenticated
  using (applicant_id = (select auth.uid())
    or exists (select 1 from public.projects p where p.id = project_id and p.owner_id = (select auth.uid())));
create policy "Apply as yourself" on public.adoption_requests for insert to authenticated with check (applicant_id = (select auth.uid()));

-- The creator accepts or declines. Definer rights are needed to set maintainer_id, which no client may write.
create or replace function public.decide_adoption(p_request uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  req public.adoption_requests;
  p public.projects;
  v_name text;
begin
  select * into req from public.adoption_requests where id = p_request for update;
  select * into p from public.projects where id = req.project_id for update;
  if req.id is null or p.owner_id is distinct from auth.uid() or req.status <> 'pending' or p.maintainer_id is not null then
    raise exception 'Invalid adoption decision.' using errcode = '42501';
  end if;
  update public.adoption_requests set status = case when p_accept then 'accepted' else 'declined' end, decided_at = now()
  where id = p_request;
  if p_accept then
    select username into v_name from public.profiles where id = req.applicant_id;
    update public.projects set maintainer_id = req.applicant_id, status = 'Work in Progress' where id = p.id;
    insert into public.project_history (project_id, actor_id, kind, body) values (p.id, auth.uid(), 'adoption', v_name || ' became maintainer on Remade.');
  end if;
  perform public.notify(req.applicant_id, auth.uid(), 'adoption',
    case when p_accept then 'accepted your adoption request' else 'declined your adoption request' end,
    public.project_link(p.kind, p.id), 'adoption', req.id);
end $$;
revoke execute on function public.decide_adoption(uuid, boolean) from public, anon;
grant execute on function public.decide_adoption(uuid, boolean) to authenticated;

create or replace function public.resume_adoption(p_project uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.projects;
  v_name text;
begin
  select * into p from public.projects where id = p_project for update;
  if p.id is null or p.maintainer_id is distinct from auth.uid() or p.status = 'Revived' then
    raise exception 'Only the adopted maintainer can resume.' using errcode = '42501';
  end if;
  select username into v_name from public.profiles where id = auth.uid();
  update public.projects set status = 'Revived' where id = p.id;
  insert into public.project_history (project_id, actor_id, kind, body) values (p.id, auth.uid(), 'resume', 'Development resumed by ' || v_name);
  perform public.notify(p.owner_id, auth.uid(), 'adoption', 'Development resumed by ' || v_name, public.project_link(p.kind, p.id), 'project', p.id);
end $$;
revoke execute on function public.resume_adoption(uuid) from public, anon;
grant execute on function public.resume_adoption(uuid) to authenticated;
