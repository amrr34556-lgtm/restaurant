-- 0006_variants_and_modifiers.sql
-- Product variants, modifier groups, modifiers, branch availability, tax categories & rates, and tenant RLS.

-- 1. Tax Categories & Tax Rates (supports org-wide and branch-specific rates)
create table if not exists public.tax_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  code text not null check (code ~ '^[A-Z0-9_-]{2,30}$'),
  description text,
  is_default boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_tax_categories_org_code unique (organization_id, code)
);

create index if not exists idx_tax_categories_org on public.tax_categories (organization_id);

drop trigger if exists trg_tax_categories_updated_at on public.tax_categories;
create trigger trg_tax_categories_updated_at
  before update on public.tax_categories
  for each row execute function private.set_updated_at();

create table if not exists public.tax_rates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  tax_category_id uuid not null references public.tax_categories(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  rate numeric(6, 4) not null check (rate >= 0 and rate <= 100),
  is_inclusive boolean not null default false,
  is_active boolean not null default true,
  effective_from timestamptz not null default now(),
  effective_to timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tax_rates_org_cat on public.tax_rates (organization_id, tax_category_id);
create index if not exists idx_tax_rates_branch on public.tax_rates (branch_id);

drop trigger if exists trg_tax_rates_updated_at on public.tax_rates;
create trigger trg_tax_rates_updated_at
  before update on public.tax_rates
  for each row execute function private.set_updated_at();

-- Extend products with tax_category_id and pricing_method
alter table public.products
  add column if not exists tax_category_id uuid references public.tax_categories(id) on delete set null,
  add column if not exists pricing_method text not null default 'fixed' check (
    pricing_method in ('fixed', 'half_full', 'weight', 'quantity', 'variable', 'combo', 'custom_authorized')
  );

create index if not exists idx_products_tax_category on public.products (tax_category_id);

-- 2. Product Variants (Small, Medium, Large, Half Plate, Full Plate, custom)
create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 1),
  sku text,
  cost_price numeric(12, 2) not null default 0.00 check (cost_price >= 0),
  selling_price numeric(12, 2) not null default 0.00 check (selling_price >= 0),
  tax_category_id uuid references public.tax_categories(id) on delete set null,
  sort_order integer not null default 0,
  is_default boolean not null default false,
  is_available boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_product_variants_org_prod on public.product_variants (organization_id, product_id, sort_order);
create unique index if not exists uq_product_variants_org_sku
  on public.product_variants (organization_id, sku)
  where sku is not null and sku <> '';

drop trigger if exists trg_product_variants_updated_at on public.product_variants;
create trigger trg_product_variants_updated_at
  before update on public.product_variants
  for each row execute function private.set_updated_at();

-- 3. Modifier Groups & Modifiers
create table if not exists public.modifier_groups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  selection_type text not null default 'multiple' check (selection_type in ('single', 'multiple')),
  is_required boolean not null default false,
  min_selections integer not null default 0 check (min_selections >= 0),
  max_selections integer check (max_selections is null or max_selections >= min_selections),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_modifier_groups_org on public.modifier_groups (organization_id, sort_order);

drop trigger if exists trg_modifier_groups_updated_at on public.modifier_groups;
create trigger trg_modifier_groups_updated_at
  before update on public.modifier_groups
  for each row execute function private.set_updated_at();

create table if not exists public.modifiers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  modifier_group_id uuid not null references public.modifier_groups(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 1),
  price_adjustment numeric(12, 2) not null default 0.00,
  cost_adjustment numeric(12, 2) not null default 0.00 check (cost_adjustment >= 0),
  sort_order integer not null default 0,
  is_default boolean not null default false,
  is_available boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_modifiers_org_group on public.modifiers (organization_id, modifier_group_id, sort_order);

drop trigger if exists trg_modifiers_updated_at on public.modifiers;
create trigger trg_modifiers_updated_at
  before update on public.modifiers
  for each row execute function private.set_updated_at();

create table if not exists public.product_modifier_groups (
  product_id uuid not null references public.products(id) on delete cascade,
  modifier_group_id uuid not null references public.modifier_groups(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  sort_order integer not null default 0,
  primary key (product_id, modifier_group_id)
);

create index if not exists idx_prod_mod_groups_org on public.product_modifier_groups (organization_id);

create table if not exists public.modifier_branch_availability (
  modifier_id uuid not null references public.modifiers(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  is_available boolean not null default true,
  price_adjustment_override numeric(12, 2),
  primary key (modifier_id, branch_id)
);

create index if not exists idx_mod_branch_avail_org on public.modifier_branch_availability (organization_id);
create index if not exists idx_mod_branch_avail_branch on public.modifier_branch_availability (branch_id);

-- 4. Enable RLS on all new tables
alter table public.tax_categories enable row level security;
alter table public.tax_rates enable row level security;
alter table public.product_variants enable row level security;
alter table public.modifier_groups enable row level security;
alter table public.modifiers enable row level security;
alter table public.product_modifier_groups enable row level security;
alter table public.modifier_branch_availability enable row level security;

grant select, insert, update, delete on public.tax_categories to authenticated;
grant select, insert, update, delete on public.tax_rates to authenticated;
grant select, insert, update, delete on public.product_variants to authenticated;
grant select, insert, update, delete on public.modifier_groups to authenticated;
grant select, insert, update, delete on public.modifiers to authenticated;
grant select, insert, update, delete on public.product_modifier_groups to authenticated;
grant select, insert, update, delete on public.modifier_branch_availability to authenticated;

-- Tax categories policies
drop policy if exists "tax_categories_select_member" on public.tax_categories;
create policy "tax_categories_select_member" on public.tax_categories
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "tax_categories_insert_authorized" on public.tax_categories;
create policy "tax_categories_insert_authorized" on public.tax_categories
  for insert to authenticated
  with check (private.has_org_permission(organization_id, 'catalog.manage'));

drop policy if exists "tax_categories_update_authorized" on public.tax_categories;
create policy "tax_categories_update_authorized" on public.tax_categories
  for update to authenticated
  using (private.has_org_permission(organization_id, 'catalog.manage'))
  with check (private.has_org_permission(organization_id, 'catalog.manage'));

drop policy if exists "tax_categories_delete_authorized" on public.tax_categories;
create policy "tax_categories_delete_authorized" on public.tax_categories
  for delete to authenticated
  using (private.has_org_permission(organization_id, 'catalog.manage'));

-- Tax rates policies
drop policy if exists "tax_rates_select_member" on public.tax_rates;
create policy "tax_rates_select_member" on public.tax_rates
  for select to authenticated
  using (
    private.is_org_member(organization_id)
    and (branch_id is null or private.has_branch_access(organization_id, branch_id))
  );

drop policy if exists "tax_rates_insert_authorized" on public.tax_rates;
create policy "tax_rates_insert_authorized" on public.tax_rates
  for insert to authenticated
  with check (
    private.has_org_permission(organization_id, 'catalog.manage')
    and (branch_id is null or private.has_branch_access(organization_id, branch_id))
  );

drop policy if exists "tax_rates_update_authorized" on public.tax_rates;
create policy "tax_rates_update_authorized" on public.tax_rates
  for update to authenticated
  using (private.has_org_permission(organization_id, 'catalog.manage'))
  with check (
    private.has_org_permission(organization_id, 'catalog.manage')
    and (branch_id is null or private.has_branch_access(organization_id, branch_id))
  );

drop policy if exists "tax_rates_delete_authorized" on public.tax_rates;
create policy "tax_rates_delete_authorized" on public.tax_rates
  for delete to authenticated
  using (private.has_org_permission(organization_id, 'catalog.manage'));

-- Product variants policies
drop policy if exists "variants_select_member" on public.product_variants;
create policy "variants_select_member" on public.product_variants
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "variants_insert_authorized" on public.product_variants;
create policy "variants_insert_authorized" on public.product_variants
  for insert to authenticated
  with check (private.has_org_permission(organization_id, 'catalog.manage'));

drop policy if exists "variants_update_authorized" on public.product_variants;
create policy "variants_update_authorized" on public.product_variants
  for update to authenticated
  using (private.has_org_permission(organization_id, 'catalog.manage'))
  with check (private.has_org_permission(organization_id, 'catalog.manage'));

drop policy if exists "variants_delete_authorized" on public.product_variants;
create policy "variants_delete_authorized" on public.product_variants
  for delete to authenticated
  using (private.has_org_permission(organization_id, 'catalog.manage'));

-- Modifier groups policies
drop policy if exists "mod_groups_select_member" on public.modifier_groups;
create policy "mod_groups_select_member" on public.modifier_groups
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "mod_groups_insert_authorized" on public.modifier_groups;
create policy "mod_groups_insert_authorized" on public.modifier_groups
  for insert to authenticated
  with check (private.has_org_permission(organization_id, 'catalog.manage'));

drop policy if exists "mod_groups_update_authorized" on public.modifier_groups;
create policy "mod_groups_update_authorized" on public.modifier_groups
  for update to authenticated
  using (private.has_org_permission(organization_id, 'catalog.manage'))
  with check (private.has_org_permission(organization_id, 'catalog.manage'));

drop policy if exists "mod_groups_delete_authorized" on public.modifier_groups;
create policy "mod_groups_delete_authorized" on public.modifier_groups
  for delete to authenticated
  using (private.has_org_permission(organization_id, 'catalog.manage'));

-- Modifiers policies
drop policy if exists "modifiers_select_member" on public.modifiers;
create policy "modifiers_select_member" on public.modifiers
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "modifiers_insert_authorized" on public.modifiers;
create policy "modifiers_insert_authorized" on public.modifiers
  for insert to authenticated
  with check (private.has_org_permission(organization_id, 'catalog.manage'));

drop policy if exists "modifiers_update_authorized" on public.modifiers;
create policy "modifiers_update_authorized" on public.modifiers
  for update to authenticated
  using (private.has_org_permission(organization_id, 'catalog.manage'))
  with check (private.has_org_permission(organization_id, 'catalog.manage'));

drop policy if exists "modifiers_delete_authorized" on public.modifiers;
create policy "modifiers_delete_authorized" on public.modifiers
  for delete to authenticated
  using (private.has_org_permission(organization_id, 'catalog.manage'));

-- Product modifier groups policies
drop policy if exists "prod_mod_groups_select_member" on public.product_modifier_groups;
create policy "prod_mod_groups_select_member" on public.product_modifier_groups
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "prod_mod_groups_insert_authorized" on public.product_modifier_groups;
create policy "prod_mod_groups_insert_authorized" on public.product_modifier_groups
  for insert to authenticated
  with check (private.has_org_permission(organization_id, 'catalog.manage'));

drop policy if exists "prod_mod_groups_delete_authorized" on public.product_modifier_groups;
create policy "prod_mod_groups_delete_authorized" on public.product_modifier_groups
  for delete to authenticated
  using (private.has_org_permission(organization_id, 'catalog.manage'));

-- Modifier branch availability policies
drop policy if exists "mod_branch_select_authorized" on public.modifier_branch_availability;
create policy "mod_branch_select_authorized" on public.modifier_branch_availability
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "mod_branch_insert_authorized" on public.modifier_branch_availability;
create policy "mod_branch_insert_authorized" on public.modifier_branch_availability
  for insert to authenticated
  with check (
    private.has_org_permission(organization_id, 'catalog.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "mod_branch_update_authorized" on public.modifier_branch_availability;
create policy "mod_branch_update_authorized" on public.modifier_branch_availability
  for update to authenticated
  using (
    private.has_org_permission(organization_id, 'catalog.manage')
    and private.has_branch_access(organization_id, branch_id)
  )
  with check (
    private.has_org_permission(organization_id, 'catalog.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "mod_branch_delete_authorized" on public.modifier_branch_availability;
create policy "mod_branch_delete_authorized" on public.modifier_branch_availability
  for delete to authenticated
  using (
    private.has_org_permission(organization_id, 'catalog.manage')
    and private.has_branch_access(organization_id, branch_id)
  );
