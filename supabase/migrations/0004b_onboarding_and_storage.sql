-- 0004b_onboarding_and_storage.sql
-- Adds order_number_format, business_preferences JSONB, and tenant-scoped Supabase Storage bucket + RLS for organization logos.

alter table public.organization_settings
  add column if not exists order_number_format text not null default '{PREFIX}-{YYYY}-{SEQ}',
  add column if not exists business_preferences jsonb not null default '{}'::jsonb;

-- Create public-read bucket for organization logos (writes strictly gated by tenant RLS)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'organization-assets',
  'organization-assets',
  true,
  2097152, -- 2 MB
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Storage RLS policies for organization-assets
-- Path convention: <organization_id>/logo.<ext>
-- Note: Storage upsert requires INSERT + SELECT + UPDATE policies.

drop policy if exists "org_assets_select_public" on storage.objects;
create policy "org_assets_select_public" on storage.objects
  for select to authenticated, anon
  using (bucket_id = 'organization-assets');

drop policy if exists "org_assets_insert_authorized" on storage.objects;
create policy "org_assets_insert_authorized" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'organization-assets'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and private.has_org_permission(((storage.foldername(name))[1])::uuid, 'org.update')
  );

drop policy if exists "org_assets_update_authorized" on storage.objects;
create policy "org_assets_update_authorized" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'organization-assets'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and private.has_org_permission(((storage.foldername(name))[1])::uuid, 'org.update')
  )
  with check (
    bucket_id = 'organization-assets'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and private.has_org_permission(((storage.foldername(name))[1])::uuid, 'org.update')
  );

drop policy if exists "org_assets_delete_authorized" on storage.objects;
create policy "org_assets_delete_authorized" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'organization-assets'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and private.has_org_permission(((storage.foldername(name))[1])::uuid, 'org.update')
  );
