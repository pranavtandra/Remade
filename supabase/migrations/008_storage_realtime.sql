-- Remade · part 6: Storage buckets and policies, and Realtime publication.
--
-- Buckets
--   avatars         public read · 2 MB · JPEG/PNG/WebP · path <user id>/<file>
--   project-images  public read · 5 MB · JPEG/PNG/WebP · path <user id>/<file>
-- Public buckets serve files by URL without a SELECT policy. Writes are limited to the caller's own
-- top-level folder, so nobody can overwrite or delete another member's files. File names are random UUIDs.
-- Messages have no attachments in the current UI, so no private bucket is created yet.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('project-images', 'project-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Remade: members read their own uploads" on storage.objects;
drop policy if exists "Remade: members upload to their own folder" on storage.objects;
drop policy if exists "Remade: members replace their own uploads" on storage.objects;
drop policy if exists "Remade: members delete their own uploads" on storage.objects;

-- Listing/reading through the API (needed by remove()) is limited to your own folder.
create policy "Remade: members read their own uploads" on storage.objects for select to authenticated
  using (bucket_id in ('avatars', 'project-images') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Remade: members upload to their own folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('avatars', 'project-images') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Remade: members replace their own uploads" on storage.objects for update to authenticated
  using (bucket_id in ('avatars', 'project-images') and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id in ('avatars', 'project-images') and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Remade: members delete their own uploads" on storage.objects for delete to authenticated
  using (bucket_id in ('avatars', 'project-images') and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Realtime: deliver new messages and notifications. postgres_changes respects the RLS policies above,
-- so subscribers only receive rows they may read.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages') then
      alter publication supabase_realtime add table public.messages;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
      alter publication supabase_realtime add table public.notifications;
    end if;
  end if;
end $$;
