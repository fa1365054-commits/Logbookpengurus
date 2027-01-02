begin;

alter table public.pengurus_accounts
  add column if not exists avatar_url text;

grant select (avatar_url) on public.pengurus_accounts to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 81920, array['image/jpeg'])
on conflict (id) do update
  set public = true,
      file_size_limit = 81920,
      allowed_mime_types = array['image/jpeg'];

drop policy if exists avatars_owner_read on storage.objects;
create policy avatars_owner_read
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and owner_id = auth.uid()::text);

drop policy if exists avatars_owner_upload on storage.objects;
create policy avatars_owner_upload
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and owner_id = auth.uid()::text);

drop policy if exists avatars_owner_update on storage.objects;
create policy avatars_owner_update
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and owner_id = auth.uid()::text)
  with check (bucket_id = 'avatars' and owner_id = auth.uid()::text);

drop policy if exists avatars_owner_delete on storage.objects;
create policy avatars_owner_delete
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and owner_id = auth.uid()::text);

commit;
