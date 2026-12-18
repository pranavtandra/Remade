create table if not exists public.remade_state (
 id integer primary key check(id=1),
 version bigint not null default 0,
 data jsonb not null
);
alter table public.remade_state enable row level security;
revoke all on public.remade_state from anon, authenticated;
grant select,insert,update on public.remade_state to service_role;
insert into public.remade_state(id,data) values(1,'{"me":"","users":[],"items":[],"events":[]}') on conflict do nothing;
