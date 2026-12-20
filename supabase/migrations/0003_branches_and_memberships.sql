-- 0003_branches_and_memberships.sql
-- Multi-branch structure and tenant memberships.

create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  code text not null check (code ~ '^[A-Z0-9_-]{2,20}$'),
  address text,
  city text,
  country_code text not null default 'PK',
  phone text,
  email text,
  timezone text not null default 'Asia/Karachi',
  is_primary boolean not null default false,
  is_active boolean not null default true,
  operating_hours jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_branches_org_code unique (organization_id, code)
);

create index if not exists idx_branches_org on public.branches (organization_id);
create unique index if not exists uq_branches_one_primary_per_org
  on public.branches (organization_id)
  where is_primary = true;

drop trigger if exists trg_branches_updated_at on public.branches;
create trigger trg_branches_updated_at
  before update on public.branches
  for each row execute function private.set_updated_at();

create table if not exists public.organization_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'active' check (status in ('invited', 'active', 'suspended')),
  is_owner boolean not null default false,
  all_branches boolean not null default false,
  default_branch_id uuid references public.branches(id) on delete set null,
  invited_by uuid references public.profiles(id) on delete set null,
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_org_memberships_org_user unique (organization_id, user_id)
);

create index if not exists idx_org_memberships_user on public.organization_memberships (user_id);
create index if not exists idx_org_memberships_org on public.organization_memberships (organization_id);
create index if not exists idx_org_memberships_default_branch on public.organization_memberships (default_branch_id);

drop trigger if exists trg_org_memberships_updated_at on public.organization_memberships;
create trigger trg_org_memberships_updated_at
  before update on public.organization_memberships
  for each row execute function private.set_updated_at();

create table if not exists public.membership_branches (
  membership_id uuid not null references public.organization_memberships(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (membership_id, branch_id)
);

create index if not exists idx_membership_branches_org on public.membership_branches (organization_id);
create index if not exists idx_membership_branches_branch on public.membership_branches (branch_id);
