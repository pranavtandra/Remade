-- Remade normalized schema · part 5: private materials inventory and community safety reports.

-- ---------------------------------------------------------------------------------------------------
-- Inventory: private to its owner. Uses deduct quantities into the owner's own completed hardware builds.
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 500),
  quantity integer not null check (quantity between 1 and 100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists inventory_items_owner_idx on public.inventory_items (owner_id, created_at desc);
create trigger inventory_items_touch before update on public.inventory_items
  for each row execute function public.touch_updated_at();
alter table public.inventory_items enable row level security;
revoke all on public.inventory_items from anon, authenticated;
grant select, insert (id, owner_id, name, quantity), update (name, quantity), delete on public.inventory_items to authenticated;
create policy "Own inventory: read" on public.inventory_items for select to authenticated using (owner_id = (select auth.uid()));
create policy "Own inventory: add" on public.inventory_items for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "Own inventory: edit" on public.inventory_items for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "Own inventory: remove" on public.inventory_items for delete to authenticated using (owner_id = (select auth.uid()));

create table if not exists public.inventory_uses (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.inventory_items (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  quantity integer not null check (quantity between 1 and 100000),
  created_at timestamptz not null default now(),
  unique (item_id, project_id)
);
create or replace function public.inventory_uses_validate() returns trigger
language plpgsql set search_path = '' as $$
declare item public.inventory_items;
begin
  select * into item from public.inventory_items where id = new.item_id for update;
  if item.id is null or not exists (
       select 1 from public.projects p where p.id = new.project_id and p.owner_id = item.owner_id
         and p.community = 'hardware' and p.kind = 'project' and p.status = 'Completed') then
    raise exception 'Record use against one of your completed hardware builds.' using errcode = '23514';
  end if;
  if (select coalesce(sum(u.quantity), 0) from public.inventory_uses u where u.item_id = new.item_id) + new.quantity > item.quantity then
    raise exception 'Check quantity: not enough left in this inventory entry.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger inventory_uses_validate before insert on public.inventory_uses
  for each row execute function public.inventory_uses_validate();
alter table public.inventory_uses enable row level security;
revoke all on public.inventory_uses from anon, authenticated;
grant select, insert (item_id, project_id, quantity), delete on public.inventory_uses to authenticated;
create policy "Own inventory uses: read" on public.inventory_uses for select to authenticated
  using (exists (select 1 from public.inventory_items i where i.id = item_id and i.owner_id = (select auth.uid())));
create policy "Own inventory uses: record" on public.inventory_uses for insert to authenticated
  with check (exists (select 1 from public.inventory_items i where i.id = item_id and i.owner_id = (select auth.uid())));
create policy "Own inventory uses: undo" on public.inventory_uses for delete to authenticated
  using (exists (select 1 from public.inventory_items i where i.id = item_id and i.owner_id = (select auth.uid())));

-- ---------------------------------------------------------------------------------------------------
-- Reports: members file them; only moderators (public.moderators) review them.
-- ---------------------------------------------------------------------------------------------------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('project', 'comment', 'user', 'message')),
  target_id text not null check (char_length(target_id) between 1 and 200),
  reason text not null check (reason in ('Spam', 'Harassment', 'Scam or impersonation', 'Unsafe advice', 'Misattribution', 'Other')),
  link text not null default '' check (char_length(link) <= 300),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists reports_open_idx on public.reports (created_at desc) where status in ('open', 'reviewing');
create or replace function public.reports_prepare() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.status := 'open';
  new.resolved_at := null;
  perform public.enforce_rate_limit(
    (select count(*)::int from public.reports r where r.reporter_id = new.reporter_id and r.created_at > now() - interval '1 hour'),
    20, 'reporting');
  return new;
end $$;
create trigger reports_prepare before insert on public.reports
  for each row execute function public.reports_prepare();
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant select, insert (reporter_id, target_type, target_id, reason, link), update (status, resolved_at) on public.reports to authenticated;
create policy "Reporters see their reports; moderators see all" on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) or public.is_moderator());
create policy "Report as yourself" on public.reports for insert to authenticated with check (reporter_id = (select auth.uid()));
create policy "Moderators review reports" on public.reports for update to authenticated
  using (public.is_moderator()) with check (public.is_moderator());
