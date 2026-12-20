-- 0004_roles_and_permissions.sql
-- RBAC tables, seed data, strict multi-tenant RLS policies, and atomic onboarding RPC.

create table if not exists public.permissions (
  code text primary key,
  module text not null,
  description text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  code text not null check (code ~ '^[a-z0-9_]{2,40}$'),
  name text not null,
  description text,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists uq_roles_system_code
  on public.roles (code)
  where organization_id is null;

create unique index if not exists uq_roles_org_code
  on public.roles (organization_id, code)
  where organization_id is not null;

create index if not exists idx_roles_org on public.roles (organization_id);

drop trigger if exists trg_roles_updated_at on public.roles;
create trigger trg_roles_updated_at
  before update on public.roles
  for each row execute function private.set_updated_at();

create table if not exists public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_code text not null references public.permissions(code) on delete cascade,
  primary key (role_id, permission_code)
);

create index if not exists idx_role_permissions_code on public.role_permissions (permission_code);

create table if not exists public.membership_roles (
  membership_id uuid not null references public.organization_memberships(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (membership_id, role_id)
);

create index if not exists idx_membership_roles_org on public.membership_roles (organization_id);
create index if not exists idx_membership_roles_role on public.membership_roles (role_id);

-- Seed baseline permissions
insert into public.permissions (code, module, description) values
  ('org.read', 'organization', 'View organization profile and settings'),
  ('org.update', 'organization', 'Update organization profile and settings'),
  ('branch.read', 'branches', 'View authorized branches'),
  ('branch.create', 'branches', 'Create new branches'),
  ('branch.update', 'branches', 'Update branch settings'),
  ('branch.delete', 'branches', 'Deactivate or archive branches'),
  ('member.read', 'members', 'View organization members'),
  ('member.invite', 'members', 'Invite new staff members'),
  ('member.update', 'members', 'Update member roles and branch access'),
  ('member.remove', 'members', 'Suspend or remove members'),
  ('role.read', 'roles', 'View roles and permissions'),
  ('role.manage', 'roles', 'Create and update custom roles'),
  ('pos.access', 'pos', 'Access Point of Sale terminal'),
  ('kds.access', 'kds', 'Access Kitchen Display System'),
  ('inventory.access', 'inventory', 'Access inventory management'),
  ('reports.view', 'reports', 'View sales and operational reports'),
  ('billing.manage', 'billing', 'Manage subscriptions and billing')
on conflict (code) do nothing;

-- Seed system roles
insert into public.roles (organization_id, code, name, description, is_system) values
  (null, 'owner', 'Owner', 'Full control over organization, branches, billing, and staff', true),
  (null, 'admin', 'Administrator', 'Manage restaurant operations, branches, menu, and staff', true),
  (null, 'manager', 'Branch Manager', 'Manage assigned branch operations, staff, and reports', true),
  (null, 'cashier', 'Cashier', 'Operate POS terminal, orders, payments, and cash register', true),
  (null, 'waiter', 'Waiter', 'Manage dining tables and create customer orders', true),
  (null, 'kitchen_staff', 'Kitchen Staff', 'View and update Kitchen Display System tickets', true),
  (null, 'inventory_manager', 'Inventory Manager', 'Manage stock, suppliers, purchases, and recipes', true),
  (null, 'accountant', 'Accountant', 'View financial reports, expenses, and cash reconciliations', true)
on conflict do nothing;

-- Seed system role -> permission mappings
insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
cross join public.permissions p
where r.organization_id is null and r.code = 'owner'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code <> 'billing.manage'
where r.organization_id is null and r.code = 'admin'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code in (
  'org.read', 'branch.read', 'branch.update', 'member.read', 'role.read',
  'pos.access', 'kds.access', 'inventory.access', 'reports.view'
)
where r.organization_id is null and r.code = 'manager'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code in ('org.read', 'branch.read', 'pos.access')
where r.organization_id is null and r.code = 'cashier'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code in ('org.read', 'branch.read', 'pos.access')
where r.organization_id is null and r.code = 'waiter'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code in ('org.read', 'branch.read', 'kds.access')
where r.organization_id is null and r.code = 'kitchen_staff'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code in ('org.read', 'branch.read', 'inventory.access', 'reports.view')
where r.organization_id is null and r.code = 'inventory_manager'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code in ('org.read', 'branch.read', 'reports.view')
where r.organization_id is null and r.code = 'accountant'
on conflict do nothing;

-- ============================================================================
-- Private RLS Helper Functions (SECURITY DEFINER in non-exposed private schema)
-- ============================================================================

create or replace function private.is_org_member(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_memberships m
    where m.organization_id = p_org_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
  );
$$;

create or replace function private.has_org_permission(p_org_id uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_memberships m
    where m.organization_id = p_org_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and (
        m.is_owner = true
        or exists (
          select 1
          from public.membership_roles mr
          join public.role_permissions rp on rp.role_id = mr.role_id
          where mr.membership_id = m.id
            and rp.permission_code = p_permission
        )
      )
  );
$$;

create or replace function private.has_branch_access(p_org_id uuid, p_branch_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_memberships m
    where m.organization_id = p_org_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and (
        m.is_owner = true
        or m.all_branches = true
        or exists (
          select 1
          from public.membership_branches mb
          where mb.membership_id = m.id
            and mb.branch_id = p_branch_id
        )
      )
  );
$$;

revoke all on function private.is_org_member(uuid) from public;
revoke all on function private.has_org_permission(uuid, text) from public;
revoke all on function private.has_branch_access(uuid, uuid) from public;

grant execute on function private.is_org_member(uuid) to authenticated;
grant execute on function private.has_org_permission(uuid, text) to authenticated;
grant execute on function private.has_branch_access(uuid, uuid) to authenticated;

-- ============================================================================
-- Enable Row-Level Security on ALL public tables
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_settings enable row level security;
alter table public.branches enable row level security;
alter table public.organization_memberships enable row level security;
alter table public.membership_branches enable row level security;
alter table public.permissions enable row level security;
alter table public.roles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.membership_roles enable row level security;

-- Grant table privileges to authenticated role (RLS enforces row-level isolation)
grant select, insert, update on public.profiles to authenticated;
grant select, update on public.organizations to authenticated;
grant select, update on public.organization_settings to authenticated;
grant select, insert, update, delete on public.branches to authenticated;
grant select, insert, update, delete on public.organization_memberships to authenticated;
grant select, insert, delete on public.membership_branches to authenticated;
grant select on public.permissions to authenticated;
grant select, insert, update, delete on public.roles to authenticated;
grant select, insert, delete on public.role_permissions to authenticated;
grant select, insert, delete on public.membership_roles to authenticated;

-- PROFILES policies
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id and is_platform_admin = false);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id and is_platform_admin = false);

-- ORGANIZATIONS policies
drop policy if exists "organizations_select_member" on public.organizations;
create policy "organizations_select_member" on public.organizations
  for select to authenticated
  using (private.is_org_member(id));

drop policy if exists "organizations_update_authorized" on public.organizations;
create policy "organizations_update_authorized" on public.organizations
  for update to authenticated
  using (private.has_org_permission(id, 'org.update'))
  with check (private.has_org_permission(id, 'org.update'));

-- ORGANIZATION SETTINGS policies
drop policy if exists "org_settings_select_member" on public.organization_settings;
create policy "org_settings_select_member" on public.organization_settings
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "org_settings_update_authorized" on public.organization_settings;
create policy "org_settings_update_authorized" on public.organization_settings
  for update to authenticated
  using (private.has_org_permission(organization_id, 'org.update'))
  with check (private.has_org_permission(organization_id, 'org.update'));

-- BRANCHES policies
drop policy if exists "branches_select_authorized" on public.branches;
create policy "branches_select_authorized" on public.branches
  for select to authenticated
  using (private.has_branch_access(organization_id, id));

drop policy if exists "branches_insert_authorized" on public.branches;
create policy "branches_insert_authorized" on public.branches
  for insert to authenticated
  with check (private.has_org_permission(organization_id, 'branch.create'));

drop policy if exists "branches_update_authorized" on public.branches;
create policy "branches_update_authorized" on public.branches
  for update to authenticated
  using (private.has_org_permission(organization_id, 'branch.update'))
  with check (private.has_org_permission(organization_id, 'branch.update'));

drop policy if exists "branches_delete_authorized" on public.branches;
create policy "branches_delete_authorized" on public.branches
  for delete to authenticated
  using (private.has_org_permission(organization_id, 'branch.delete') and is_primary = false);

-- ORGANIZATION MEMBERSHIPS policies
drop policy if exists "memberships_select_own_or_authorized" on public.organization_memberships;
create policy "memberships_select_own_or_authorized" on public.organization_memberships
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_org_permission(organization_id, 'member.read')
  );

drop policy if exists "memberships_insert_authorized" on public.organization_memberships;
create policy "memberships_insert_authorized" on public.organization_memberships
  for insert to authenticated
  with check (private.has_org_permission(organization_id, 'member.invite') and is_owner = false);

drop policy if exists "memberships_update_authorized" on public.organization_memberships;
create policy "memberships_update_authorized" on public.organization_memberships
  for update to authenticated
  using (private.has_org_permission(organization_id, 'member.update'))
  with check (private.has_org_permission(organization_id, 'member.update'));

drop policy if exists "memberships_delete_authorized" on public.organization_memberships;
create policy "memberships_delete_authorized" on public.organization_memberships
  for delete to authenticated
  using (private.has_org_permission(organization_id, 'member.remove') and is_owner = false);

-- MEMBERSHIP BRANCHES policies
drop policy if exists "membership_branches_select_member" on public.membership_branches;
create policy "membership_branches_select_member" on public.membership_branches
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "membership_branches_insert_authorized" on public.membership_branches;
create policy "membership_branches_insert_authorized" on public.membership_branches
  for insert to authenticated
  with check (private.has_org_permission(organization_id, 'member.update'));

drop policy if exists "membership_branches_delete_authorized" on public.membership_branches;
create policy "membership_branches_delete_authorized" on public.membership_branches
  for delete to authenticated
  using (private.has_org_permission(organization_id, 'member.update'));

-- PERMISSIONS policies (read-only reference catalog for authenticated users)
drop policy if exists "permissions_select_authenticated" on public.permissions;
create policy "permissions_select_authenticated" on public.permissions
  for select to authenticated
  using (true);

-- ROLES policies
drop policy if exists "roles_select_system_or_org_member" on public.roles;
create policy "roles_select_system_or_org_member" on public.roles
  for select to authenticated
  using (
    organization_id is null
    or private.is_org_member(organization_id)
  );

drop policy if exists "roles_insert_custom_authorized" on public.roles;
create policy "roles_insert_custom_authorized" on public.roles
  for insert to authenticated
  with check (
    organization_id is not null
    and is_system = false
    and private.has_org_permission(organization_id, 'role.manage')
  );

drop policy if exists "roles_update_custom_authorized" on public.roles;
create policy "roles_update_custom_authorized" on public.roles
  for update to authenticated
  using (
    organization_id is not null
    and is_system = false
    and private.has_org_permission(organization_id, 'role.manage')
  )
  with check (
    organization_id is not null
    and is_system = false
    and private.has_org_permission(organization_id, 'role.manage')
  );

drop policy if exists "roles_delete_custom_authorized" on public.roles;
create policy "roles_delete_custom_authorized" on public.roles
  for delete to authenticated
  using (
    organization_id is not null
    and is_system = false
    and private.has_org_permission(organization_id, 'role.manage')
  );

-- ROLE PERMISSIONS policies
drop policy if exists "role_permissions_select_accessible" on public.role_permissions;
create policy "role_permissions_select_accessible" on public.role_permissions
  for select to authenticated
  using (
    exists (
      select 1 from public.roles r
      where r.id = role_id
        and (r.organization_id is null or private.is_org_member(r.organization_id))
    )
  );

drop policy if exists "role_permissions_insert_authorized" on public.role_permissions;
create policy "role_permissions_insert_authorized" on public.role_permissions
  for insert to authenticated
  with check (
    exists (
      select 1 from public.roles r
      where r.id = role_id
        and r.organization_id is not null
        and r.is_system = false
        and private.has_org_permission(r.organization_id, 'role.manage')
    )
  );

drop policy if exists "role_permissions_delete_authorized" on public.role_permissions;
create policy "role_permissions_delete_authorized" on public.role_permissions
  for delete to authenticated
  using (
    exists (
      select 1 from public.roles r
      where r.id = role_id
        and r.organization_id is not null
        and r.is_system = false
        and private.has_org_permission(r.organization_id, 'role.manage')
    )
  );

-- MEMBERSHIP ROLES policies
drop policy if exists "membership_roles_select_member" on public.membership_roles;
create policy "membership_roles_select_member" on public.membership_roles
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "membership_roles_insert_authorized" on public.membership_roles;
create policy "membership_roles_insert_authorized" on public.membership_roles
  for insert to authenticated
  with check (private.has_org_permission(organization_id, 'member.update'));

drop policy if exists "membership_roles_delete_authorized" on public.membership_roles;
create policy "membership_roles_delete_authorized" on public.membership_roles
  for delete to authenticated
  using (private.has_org_permission(organization_id, 'member.update'));

-- ============================================================================
-- Atomic Onboarding RPC: Create Organization + Settings + Primary Branch + Owner Membership
-- ============================================================================

create or replace function public.create_organization_with_branch(
  p_org_name text,
  p_org_slug text,
  p_business_type text default 'restaurant',
  p_branch_name text default 'Main Branch',
  p_branch_code text default 'MAIN',
  p_currency_code text default 'PKR',
  p_currency_symbol text default 'Rs',
  p_timezone text default 'Asia/Karachi',
  p_country_code text default 'PK'
)
returns table (
  organization_id uuid,
  branch_id uuid,
  membership_id uuid
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_user_email text;
  v_org_id uuid;
  v_branch_id uuid;
  v_membership_id uuid;
  v_owner_role_id uuid;
  v_clean_slug text;
  v_clean_branch_code text;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  v_clean_slug := private.normalize_slug(p_org_slug);
  if v_clean_slug is null or char_length(v_clean_slug) < 2 then
    raise exception 'Invalid organization slug';
  end if;

  v_clean_branch_code := upper(regexp_replace(coalesce(p_branch_code, 'MAIN'), '[^A-Za-z0-9_-]+', '', 'g'));
  if char_length(v_clean_branch_code) < 2 then
    v_clean_branch_code := 'MAIN';
  end if;

  -- Ensure profile exists for the authenticated user
  select u.email into v_user_email from auth.users u where u.id = v_user_id;
  insert into public.profiles (id, email)
  values (v_user_id, coalesce(v_user_email, ''))
  on conflict (id) do nothing;

  -- 1. Create organization
  insert into public.organizations (name, slug, business_type, owner_user_id)
  values (trim(p_org_name), v_clean_slug, p_business_type, v_user_id)
  returning id into v_org_id;

  -- 2. Create organization settings
  insert into public.organization_settings (
    organization_id,
    currency_code,
    currency_symbol,
    timezone,
    country_code
  )
  values (
    v_org_id,
    upper(trim(p_currency_code)),
    trim(p_currency_symbol),
    trim(p_timezone),
    upper(trim(p_country_code))
  );

  -- 3. Create primary branch
  insert into public.branches (
    organization_id,
    name,
    code,
    country_code,
    timezone,
    is_primary,
    is_active
  )
  values (
    v_org_id,
    trim(p_branch_name),
    v_clean_branch_code,
    upper(trim(p_country_code)),
    trim(p_timezone),
    true,
    true
  )
  returning id into v_branch_id;

  -- 4. Create owner membership
  insert into public.organization_memberships (
    organization_id,
    user_id,
    status,
    is_owner,
    all_branches,
    default_branch_id
  )
  values (
    v_org_id,
    v_user_id,
    'active',
    true,
    true,
    v_branch_id
  )
  returning id into v_membership_id;

  -- 5. Link primary branch to membership
  insert into public.membership_branches (membership_id, branch_id, organization_id)
  values (v_membership_id, v_branch_id, v_org_id);

  -- 6. Assign system owner role
  select id into v_owner_role_id
  from public.roles
  where organization_id is null and code = 'owner'
  limit 1;

  if v_owner_role_id is null then
    raise exception 'System owner role not seeded';
  end if;

  insert into public.membership_roles (membership_id, role_id, organization_id)
  values (v_membership_id, v_owner_role_id, v_org_id);

  -- 7. Set default organization on profile if not yet set
  update public.profiles
  set default_organization_id = coalesce(default_organization_id, v_org_id)
  where id = v_user_id;

  return query select v_org_id, v_branch_id, v_membership_id;
end;
$$;

revoke all on function public.create_organization_with_branch(text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.create_organization_with_branch(text, text, text, text, text, text, text, text, text) to authenticated;
