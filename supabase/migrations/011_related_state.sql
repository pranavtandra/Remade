-- Keep related rows consistent after edits, soft deletion and account changes.
-- Definer functions here run only as triggers, never as client-callable RPCs.

-- Removing the text of an accepted answer must reopen the question. The author
-- can clear a solution only through deleting that specific answer.
create or replace function public.projects_accept_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.accepted_comment_id is distinct from old.accepted_comment_id then
    if new.accepted_comment_id is null and pg_trigger_depth() > 1 and not exists (
      select 1 from public.comments c where c.id = old.accepted_comment_id and c.deleted_at is null
    ) then
      return new;
    end if;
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

create function public.comments_removed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Soft-deleted placeholders still occupy one slot in the thread. A hard
  -- delete (e.g. an account cascade) also removes that slot.
  if tg_op = 'DELETE' then
    update public.projects set comment_count = greatest(0, comment_count - 1) where id = old.project_id;
  else
    update public.projects set accepted_comment_id = null
    where id = old.project_id and accepted_comment_id = old.id;
  end if;
  return null;
end $$;
revoke execute on function public.comments_removed() from public, anon, authenticated;
create trigger comments_reopen after update of deleted_at on public.comments
  for each row when (old.deleted_at is null and new.deleted_at is not null) execute function public.comments_removed();
create trigger comments_removed after delete on public.comments
  for each row execute function public.comments_removed();

create function public.projects_removed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare path text := public.project_link(old.kind, old.id);
begin
  delete from public.notifications where public.thread_key(link) = path;
  delete from public.muted_threads where thread_key = path;
  return null;
end $$;
revoke execute on function public.projects_removed() from public, anon, authenticated;
create trigger projects_removed after delete on public.projects
  for each row execute function public.projects_removed();

-- Checklist targets use zero-based positions in the nonblank trimmed lines.
create function public.project_lines(value text) returns text[]
language sql immutable set search_path = '' as $$
  select array(select btrim(line, E' \t\r') from unnest(string_to_array(value, E'\n')) as line
               where btrim(line, E' \t\r') <> '')
$$;
alter policy "Own progress: add" on public.step_progress with check (
  user_id = (select auth.uid()) and exists (
    select 1 from public.projects p where p.id = project_id and p.kind = 'project'
      and step < cardinality(public.project_lines(p.steps))
  )
);

create function public.projects_reconcile_edits() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  prev text[];
  next_steps text[];
begin
  if old.steps <> new.steps then
    prev := public.project_lines(old.steps);
    next_steps := public.project_lines(new.steps);
    delete from public.step_progress where project_id = new.id
      and (next_steps[step+1] is null or prev[step+1] is distinct from next_steps[step+1]);
  end if;
  if old.tasks <> new.tasks or old.status <> new.status then
    delete from public.poll_votes where project_id = new.id
      and (new.status <> 'Poll' or option <> all(public.project_lines(new.tasks)));
    delete from public.task_interests where project_id = new.id and task <> all(public.project_lines(new.tasks));
  end if;
  -- Match exactly the descriptive fields sent to analyze(), excluding unrelated
  -- updates such as votes, comment counts or status transitions.
  if (old.title, old.summary, old.stack, old.requirements, old.materials, old.specs,
      old.tasks, old.notes, old.reuse, old.new_purpose) is distinct from
     (new.title, new.summary, new.stack, new.requirements, new.materials, new.specs,
      new.tasks, new.notes, new.reuse, new.new_purpose) then
    delete from public.project_analysis where project_id = new.id;
  end if;
  return null;
end $$;
revoke execute on function public.projects_reconcile_edits() from public, anon, authenticated;
create trigger projects_reconcile_edits after update of steps, status, title, summary, stack, requirements,
  materials, specs, tasks, notes, reuse, new_purpose on public.projects
  for each row execute function public.projects_reconcile_edits();

-- Insertions of uses already lock the item. Preserve that invariant when
-- reducing the overall quantity too.
create function public.inventory_quantity_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select sum(quantity) from public.inventory_uses where item_id = old.id) > new.quantity then
    raise exception 'Quantity cannot be lower than the amount already used.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger inventory_quantity_guard before update of quantity on public.inventory_items
  for each row when (new.quantity < old.quantity) execute function public.inventory_quantity_guard();

-- Direct conversations are keyed by member ids. Notification links and mute
-- settings use the username, which can change independently of the id.
create function public.profiles_renamed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.notifications set link = '/messages/' || new.username
    where actor_id = new.id and type = 'message';
  update public.notifications set link = '/profile/' || new.username
    where actor_id = new.id and type = 'followed';
  insert into public.muted_threads (user_id,thread_key)
    select user_id, '/messages/' || new.username from public.muted_threads
    where thread_key = '/messages/' || old.username on conflict do nothing;
  delete from public.muted_threads where thread_key = '/messages/' || old.username;
  return null;
end $$;
revoke execute on function public.profiles_renamed() from public, anon, authenticated;
create trigger profiles_renamed after update of username on public.profiles
  for each row when (old.username <> new.username) execute function public.profiles_renamed();

-- Keep historical applications intact, but require a substantive explanation
-- for new requests. Close remaining requests once a maintainer is chosen.
alter table public.adoption_requests add constraint adoption_body_present
  check (char_length(btrim(body, E' \t\n\r')) >= 20) not valid;
create function public.adoption_close_pending() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.adoption_requests set status = 'declined', decided_at = now()
    where project_id = new.id and status = 'pending';
  return null;
end $$;
revoke execute on function public.adoption_close_pending() from public, anon, authenticated;
create trigger adoption_close_pending after update of maintainer_id on public.projects
  for each row when (old.maintainer_id is null and new.maintainer_id is not null)
  execute function public.adoption_close_pending();
