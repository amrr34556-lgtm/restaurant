-- 0022_super_admin_and_platform.sql
-- Super Admin & Platform Control Panel: strict platform roles, support tickets, settings, and immutable audit logs.

create table if not exists public.platform_admins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin', 'billing_admin', 'support_agent')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_platform_admins_updated_at on public.platform_admins;
create trigger trg_platform_admins_updated_at
  before update on public.platform_admins
  for each row execute function private.set_updated_at();

create or replace function private.is_platform_admin(allowed_roles text[] default array['super_admin', 'billing_admin', 'support_agent'])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_admins pa
    where pa.user_id = (select auth.uid())
      and pa.is_active = true
      and pa.role = any(allowed_roles)
  );
$$;

revoke all on function private.is_platform_admin(text[]) from public;
grant execute on function private.is_platform_admin(text[]) to authenticated;

create table if not exists public.platform_support_tickets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  subject text not null,
  description text not null,
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed')),
  assigned_admin_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_platform_tickets_updated_at on public.platform_support_tickets;
create trigger trg_platform_tickets_updated_at
  before update on public.platform_support_tickets
  for each row execute function private.set_updated_at();

create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.platform_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  actor_role text not null,
  action text not null,
  target_type text not null,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_platform_audit_created on public.platform_audit_logs (created_at desc);
create index if not exists idx_platform_tickets_status on public.platform_support_tickets (status, created_at desc);

alter table public.platform_admins enable row level security;
alter table public.platform_support_tickets enable row level security;
alter table public.platform_settings enable row level security;
alter table public.platform_audit_logs enable row level security;

grant select on public.platform_admins to authenticated;
grant select, insert, update on public.platform_support_tickets to authenticated;
grant select, insert, update on public.platform_settings to authenticated;
grant select, insert on public.platform_audit_logs to authenticated;

drop policy if exists "platform_admins_self_or_super" on public.platform_admins;
create policy "platform_admins_self_or_super" on public.platform_admins
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_platform_admin(array['super_admin'])
  );

drop policy if exists "platform_tickets_tenant_or_admin" on public.platform_support_tickets;
create policy "platform_tickets_tenant_or_admin" on public.platform_support_tickets
  for select to authenticated
  using (
    private.is_org_member(organization_id)
    or private.is_platform_admin(array['super_admin', 'billing_admin', 'support_agent'])
  );

drop policy if exists "platform_tickets_tenant_create" on public.platform_support_tickets;
create policy "platform_tickets_tenant_create" on public.platform_support_tickets
  for insert to authenticated
  with check (private.is_org_member(organization_id));

drop policy if exists "platform_tickets_admin_update" on public.platform_support_tickets;
create policy "platform_tickets_admin_update" on public.platform_support_tickets
  for update to authenticated
  using (private.is_platform_admin(array['super_admin', 'billing_admin', 'support_agent']))
  with check (private.is_platform_admin(array['super_admin', 'billing_admin', 'support_agent']));

drop policy if exists "platform_settings_super_only" on public.platform_settings;
create policy "platform_settings_super_only" on public.platform_settings
  for all to authenticated
  using (private.is_platform_admin(array['super_admin']))
  with check (private.is_platform_admin(array['super_admin']));

drop policy if exists "platform_audit_admin_select" on public.platform_audit_logs;
create policy "platform_audit_admin_select" on public.platform_audit_logs
  for select to authenticated
  using (private.is_platform_admin(array['super_admin', 'billing_admin']));

drop policy if exists "platform_audit_admin_insert" on public.platform_audit_logs;
create policy "platform_audit_admin_insert" on public.platform_audit_logs
  for insert to authenticated
  with check (
    private.is_platform_admin(array['super_admin', 'billing_admin', 'support_agent'])
    and actor_user_id = (select auth.uid())
  );

-- Allow Super Admins / Billing Admins to read organizations, plans, billing invoices, and licenses for platform oversight
-- WITHOUT granting write access to tenant restaurant business/financial records (orders, payments, expenses).
drop policy if exists "orgs_platform_admin_select" on public.organizations;
create policy "orgs_platform_admin_select" on public.organizations
  for select to authenticated
  using (private.is_platform_admin(array['super_admin', 'billing_admin', 'support_agent']));

drop policy if exists "orgs_platform_admin_status_update" on public.organizations;
create policy "orgs_platform_admin_status_update" on public.organizations
  for update to authenticated
  using (private.is_platform_admin(array['super_admin', 'billing_admin']))
  with check (private.is_platform_admin(array['super_admin', 'billing_admin']));

drop policy if exists "plans_platform_admin_manage" on public.subscription_plans;
create policy "plans_platform_admin_manage" on public.subscription_plans
  for all to authenticated
  using (private.is_platform_admin(array['super_admin', 'billing_admin']))
  with check (private.is_platform_admin(array['super_admin', 'billing_admin']));

drop policy if exists "billing_invoices_platform_admin" on public.billing_invoices;
create policy "billing_invoices_platform_admin" on public.billing_invoices
  for all to authenticated
  using (private.is_platform_admin(array['super_admin', 'billing_admin']))
  with check (private.is_platform_admin(array['super_admin', 'billing_admin']));

drop policy if exists "org_subs_platform_admin" on public.organization_subscriptions;
create policy "org_subs_platform_admin" on public.organization_subscriptions
  for all to authenticated
  using (private.is_platform_admin(array['super_admin', 'billing_admin']))
  with check (private.is_platform_admin(array['super_admin', 'billing_admin']));

drop policy if exists "licenses_platform_admin" on public.licenses;
create policy "licenses_platform_admin" on public.licenses
  for all to authenticated
  using (private.is_platform_admin(array['super_admin', 'billing_admin']))
  with check (private.is_platform_admin(array['super_admin', 'billing_admin']));

grant insert, update on public.subscription_plans to authenticated;
grant update on public.billing_invoices to authenticated;
grant insert on public.licenses to authenticated;
