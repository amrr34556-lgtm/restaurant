-- 0002_profiles_and_organizations.sql
-- User profiles, multi-tenant organizations, and organization settings.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  phone text,
  avatar_url text,
  default_organization_id uuid,
  is_platform_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_default_org on public.profiles (default_organization_id);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- Automatically create a profile row when a new auth user signs up
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '')
  )
  on conflict (id) do update
    set email = excluded.email,
        updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) >= 2),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  legal_name text,
  business_type text not null default 'restaurant' check (
    business_type in (
      'restaurant',
      'cafe',
      'fast_food',
      'bakery',
      'takeaway',
      'food_court',
      'cloud_kitchen',
      'hotel',
      'other'
    )
  ),
  status text not null default 'active' check (status in ('active', 'suspended', 'archived')),
  onboarding_completed boolean not null default false,
  onboarding_step smallint not null default 1 check (onboarding_step >= 1 and onboarding_step <= 12),
  owner_user_id uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_organizations_owner on public.organizations (owner_user_id);

drop trigger if exists trg_organizations_updated_at on public.organizations;
create trigger trg_organizations_updated_at
  before update on public.organizations
  for each row execute function private.set_updated_at();

-- Link profiles.default_organization_id -> organizations.id
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'fk_profiles_default_organization'
  ) then
    alter table public.profiles
      add constraint fk_profiles_default_organization
      foreign key (default_organization_id)
      references public.organizations(id)
      on delete set null;
  end if;
end $$;

create table if not exists public.organization_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  currency_code text not null default 'PKR',
  currency_symbol text not null default 'Rs',
  timezone text not null default 'Asia/Karachi',
  country_code text not null default 'PK',
  language_code text not null default 'en',
  date_format text not null default 'DD/MM/YYYY',
  tax_enabled boolean not null default true,
  default_tax_rate numeric(6, 4) not null default 0.0000 check (default_tax_rate >= 0 and default_tax_rate <= 100),
  tax_inclusive boolean not null default false,
  order_number_prefix text not null default 'RX',
  default_order_type text not null default 'dine_in' check (
    default_order_type in ('dine_in', 'takeaway', 'pickup', 'delivery', 'counter', 'drive_through')
  ),
  table_management_enabled boolean not null default true,
  receipt_header text,
  receipt_footer text,
  receipt_paper_width_mm smallint not null default 80 check (receipt_paper_width_mm in (58, 80)),
  logo_url text,
  contact_email text,
  contact_phone text,
  address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_organization_settings_updated_at on public.organization_settings;
create trigger trg_organization_settings_updated_at
  before update on public.organization_settings
  for each row execute function private.set_updated_at();
