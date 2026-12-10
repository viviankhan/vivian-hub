-- Photos in the DUET chat. Vivian can attach pictures to a message; they are stored privately
-- in Supabase Storage (bucket duet-images, never public) under a folder named for her account,
-- and the message lists them in its attachments column. Only the DUET owner, signed in, can
-- read or add them; the app shows them through links that expire after an hour.
-- Also records the usage and briefing fields kept in duet_control.

alter table public.duet_messages add column if not exists attachments jsonb not null default '[]'::jsonb;

alter table public.duet_control
  add column if not exists chatgpt_usage_pct numeric,
  add column if not exists chatgpt_usage_noted_at timestamptz,
  add column if not exists briefing_state text,
  add column if not exists briefing_state_at timestamptz;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('duet-images', 'duet-images', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif'])
on conflict (id) do update set public = false;

-- Her own folder only: the first part of the path is her account id.
drop policy if exists duet_images_read on storage.objects;
create policy duet_images_read on storage.objects for select to authenticated
  using (bucket_id = 'duet-images' and (storage.foldername(name))[1] = auth.uid()::text and public.duet_is_owner());
drop policy if exists duet_images_add on storage.objects;
create policy duet_images_add on storage.objects for insert to authenticated
  with check (bucket_id = 'duet-images' and (storage.foldername(name))[1] = auth.uid()::text and public.duet_is_owner());
-- A retried send writes the same file again under the same name.
drop policy if exists duet_images_replace on storage.objects;
create policy duet_images_replace on storage.objects for update to authenticated
  using (bucket_id = 'duet-images' and (storage.foldername(name))[1] = auth.uid()::text and public.duet_is_owner())
  with check (bucket_id = 'duet-images' and (storage.foldername(name))[1] = auth.uid()::text and public.duet_is_owner());
