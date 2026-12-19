-- Remade normalized schema · part 4: direct messages between makers.
-- Only conversation members can read or send. Conversations are created by start_direct_conversation(),
-- which also prevents duplicate direct conversations between the same two people.

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  -- "<smaller uuid>:<larger uuid>" for a direct conversation; unique so a pair shares one thread.
  direct_key text unique,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index if not exists conversation_members_user_idx on public.conversation_members (user_id);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  -- Optional shared project reference.
  project_id uuid references public.projects (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists messages_conversation_idx on public.messages (conversation_id, created_at desc);

-- Membership check without recursive RLS on conversation_members.
create or replace function public.is_conversation_member(p_conversation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversation_members m where m.conversation_id = p_conversation and m.user_id = auth.uid())
$$;
revoke execute on function public.is_conversation_member(uuid) from public, anon;
grant execute on function public.is_conversation_member(uuid) to authenticated;

alter table public.conversations enable row level security;
revoke all on public.conversations from anon, authenticated;
grant select on public.conversations to authenticated;
create policy "Members read their conversations" on public.conversations for select to authenticated
  using (public.is_conversation_member(id));

alter table public.conversation_members enable row level security;
revoke all on public.conversation_members from anon, authenticated;
grant select, update (last_read_at) on public.conversation_members to authenticated;
create policy "Members see who is in their conversations" on public.conversation_members for select to authenticated
  using (public.is_conversation_member(conversation_id));
create policy "Members mark their own read position" on public.conversation_members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;
grant select, insert (conversation_id, sender_id, body, project_id) on public.messages to authenticated;
create policy "Members read messages" on public.messages for select to authenticated
  using (public.is_conversation_member(conversation_id));
create policy "Members send as themselves unless blocked" on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.is_conversation_member(conversation_id)
    and not exists (select 1 from public.conversation_members m
                    where m.conversation_id = messages.conversation_id and m.user_id <> (select auth.uid())
                      and public.blocks_me(m.user_id))
    and (project_id is null or exists (select 1 from public.projects p where p.id = project_id and p.visibility = 'published'))
  );

create or replace function public.messages_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
  other uuid;
begin
  new.created_at := now();
  perform public.enforce_rate_limit(
    (select count(*)::int from public.messages m where m.sender_id = new.sender_id and m.created_at > now() - interval '1 minute'),
    20, 'sending messages');
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  update public.conversation_members set last_read_at = new.created_at where conversation_id = new.conversation_id and user_id = new.sender_id;
  select username into v_name from public.profiles where id = new.sender_id;
  for other in select user_id from public.conversation_members where conversation_id = new.conversation_id and user_id <> new.sender_id loop
    perform public.notify(other, new.sender_id, 'message', 'sent a message', '/messages/' || v_name, 'message', new.id);
  end loop;
  return new;
end $$;
revoke execute on function public.messages_created() from public, anon, authenticated;
create trigger messages_created before insert on public.messages
  for each row execute function public.messages_created();

create or replace function public.start_direct_conversation(p_other uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  key text;
  v_id uuid;
begin
  if me is null then
    raise exception 'Please sign in.' using errcode = '42501';
  end if;
  if p_other is null or p_other = me or not exists (select 1 from public.profiles where id = p_other) then
    raise exception 'Cannot send message.' using errcode = '23514';
  end if;
  if exists (select 1 from public.user_blocks b where b.user_id = p_other and b.target_id = me) then
    raise exception 'Cannot send message.' using errcode = '42501';
  end if;
  key := least(me::text, p_other::text) || ':' || greatest(me::text, p_other::text);
  insert into public.conversations (direct_key) values (key)
  on conflict (direct_key) do update set direct_key = excluded.direct_key
  returning id into v_id;
  insert into public.conversation_members (conversation_id, user_id) values (v_id, me), (v_id, p_other)
  on conflict do nothing;
  return v_id;
end $$;
revoke execute on function public.start_direct_conversation(uuid) from public, anon;
grant execute on function public.start_direct_conversation(uuid) to authenticated;
