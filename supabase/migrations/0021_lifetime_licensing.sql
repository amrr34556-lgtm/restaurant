-- 0021_lifetime_licensing.sql
-- Lifetime License System: licenses, device registrations, and immutable audit trail.

create table if not exists public.licenses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete set null,
  license_key text not null unique,
  license_type text not null check (license_type in ('lifetime_local', 'lifetime_hybrid', 'lifetime_cloud')),
  status text not null default 'issued' check (status in ('issued', 'active', 'revoked', 'suspended')),
  max_devices integer not null default 1 check (max_devices >= 1),
  max_branches integer not null default 1 check (max_branches >= 1),
  hosting_entitlement text not null default 'self_hosted_local',
  cloud_allowance_months integer not null default 0 check (cloud_allowance_months >= 0),
  updates_until timestamptz,
  support_until timestamptz,
  transfer_policy text not null default 'One device transfer per 90 days with administrator approval.',
  signed_payload jsonb not null default '{}'::jsonb,
  signature text not null,
  signing_key_id text not null default 'restorax-ed25519-v1',
  activated_at timestamptz,
  revoked_at timestamptz,
  revocation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_licenses_updated_at on public.licenses;
create trigger trg_licenses_updated_at
  before update on public.licenses
  for each row execute function private.set_updated_at();

create table if not exists public.license_devices (
  id uuid primary key default gen_random_uuid(),
  license_id uuid not null references public.licenses(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  device_fingerprint text not null,
  device_name text not null,
  is_active boolean not null default true,
  registered_at timestamptz not null default now(),
  last_verified_at timestamptz,
  deactivated_at timestamptz,
  constraint uq_license_device unique (license_id, device_fingerprint)
);

create table if not exists public.license_audit_logs (
  id uuid primary key default gen_random_uuid(),
  license_id uuid not null references public.licenses(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null check (
    action in ('issued', 'activated', 'device_registered', 'device_transferred', 'verified_online', 'revoked', 'suspended')
  ),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_licenses_org on public.licenses (organization_id);
create index if not exists idx_license_devices_org on public.license_devices (organization_id, license_id);
create index if not exists idx_license_audit_license on public.license_audit_logs (license_id, created_at desc);

alter table public.licenses enable row level security;
alter table public.license_devices enable row level security;
alter table public.license_audit_logs enable row level security;

grant select, update on public.licenses to authenticated;
grant select, insert, update on public.license_devices to authenticated;
grant select, insert on public.license_audit_logs to authenticated;

drop policy if exists "licenses_select_org_member" on public.licenses;
create policy "licenses_select_org_member" on public.licenses
  for select to authenticated
  using (organization_id is not null and private.is_org_member(organization_id));

drop policy if exists "license_devices_org_member" on public.license_devices;
create policy "license_devices_org_member" on public.license_devices
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "license_devices_manage_billing" on public.license_devices;
create policy "license_devices_manage_billing" on public.license_devices
  for all to authenticated
  using (private.has_org_permission(organization_id, 'billing.manage'))
  with check (private.has_org_permission(organization_id, 'billing.manage'));

drop policy if exists "license_audit_select_org" on public.license_audit_logs;
create policy "license_audit_select_org" on public.license_audit_logs
  for select to authenticated
  using (organization_id is not null and private.is_org_member(organization_id));

drop policy if exists "license_audit_insert_org" on public.license_audit_logs;
create policy "license_audit_insert_org" on public.license_audit_logs
  for insert to authenticated
  with check (
    organization_id is not null
    and private.has_org_permission(organization_id, 'billing.manage')
  );
