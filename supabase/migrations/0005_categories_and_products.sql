-- 0005_categories_and_products.sql
-- Product catalog, categories, menus, branch availability, catalog storage bucket, and tenant RLS.

-- 1. Seed catalog permissions
insert into public.permissions (code, module, description) values
  ('catalog.read', 'catalog', 'View categories, products, and menus'),
  ('catalog.manage', 'catalog', 'Create, edit, and archive categories, products, and menus')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code in ('catalog.read', 'catalog.manage')
where r.organization_id is null and r.code in ('owner', 'admin', 'manager')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, 'catalog.read'
from public.roles r
where r.organization_id is null and r.code in ('cashier', 'waiter', 'kitchen_staff', 'inventory_manager')
on conflict do nothing;

-- 2. Categories
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text,
  image_url text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_categories_org_slug unique (organization_id, slug)
);

create index if not exists idx_categories_org_sort on public.categories (organization_id, sort_order, name);

drop trigger if exists trg_categories_updated_at on public.categories;
create trigger trg_categories_updated_at
  before update on public.categories
  for each row execute function private.set_updated_at();

create table if not exists public.category_branch_availability (
  category_id uuid not null references public.categories(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (category_id, branch_id)
);

create index if not exists idx_cat_branch_avail_org on public.category_branch_availability (organization_id);
create index if not exists idx_cat_branch_avail_branch on public.category_branch_availability (branch_id);

-- 3. Products
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  name text not null check (char_length(trim(name)) >= 2),
  slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text,
  sku text,
  barcode text,
  image_url text,
  cost_price numeric(12, 2) not null default 0.00 check (cost_price >= 0),
  selling_price numeric(12, 2) not null default 0.00 check (selling_price >= 0),
  tax_exempt boolean not null default false,
  tax_rate_override numeric(6, 4) check (tax_rate_override is null or (tax_rate_override >= 0 and tax_rate_override <= 100)),
  tax_inclusive boolean,
  preparation_station text not null default 'main_kitchen' check (
    preparation_station in ('main_kitchen', 'grill', 'drinks', 'bakery', 'dessert', 'bar', 'cold_station', 'none')
  ),
  product_type text not null default 'standard' check (
    product_type in ('standard', 'variant', 'modifier', 'combo', 'variable_price', 'inventory_only')
  ),
  track_inventory boolean not null default false,
  is_available boolean not null default true,
  is_out_of_stock boolean not null default false,
  is_active boolean not null default true,
  availability_schedule jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_products_org_slug unique (organization_id, slug)
);

create index if not exists idx_products_org_cat on public.products (organization_id, category_id);
create index if not exists idx_products_org_active on public.products (organization_id, is_active, is_available);
create unique index if not exists uq_products_org_sku
  on public.products (organization_id, sku)
  where sku is not null and sku <> '';
create unique index if not exists uq_products_org_barcode
  on public.products (organization_id, barcode)
  where barcode is not null and barcode <> '';

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row execute function private.set_updated_at();

create table if not exists public.product_branch_availability (
  product_id uuid not null references public.products(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  is_available boolean not null default true,
  is_out_of_stock boolean not null default false,
  price_override numeric(12, 2) check (price_override is null or price_override >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (product_id, branch_id)
);

create index if not exists idx_prod_branch_avail_org on public.product_branch_availability (organization_id);
create index if not exists idx_prod_branch_avail_branch on public.product_branch_availability (branch_id);

drop trigger if exists trg_prod_branch_avail_updated_at on public.product_branch_availability;
create trigger trg_prod_branch_avail_updated_at
  before update on public.product_branch_availability
  for each row execute function private.set_updated_at();

-- 4. Menus
create table if not exists public.menus (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  description text,
  is_active boolean not null default true,
  availability_schedule jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_menus_org on public.menus (organization_id);

drop trigger if exists trg_menus_updated_at on public.menus;
create trigger trg_menus_updated_at
  before update on public.menus
  for each row execute function private.set_updated_at();

create table if not exists public.menu_categories (
  menu_id uuid not null references public.menus(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  sort_order integer not null default 0,
  primary key (menu_id, category_id)
);

create index if not exists idx_menu_categories_org on public.menu_categories (organization_id);

create table if not exists public.menu_branch_availability (
  menu_id uuid not null references public.menus(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  is_available boolean not null default true,
  primary key (menu_id, branch_id)
);

create index if not exists idx_menu_branch_avail_org on public.menu_branch_availability (organization_id);
create index if not exists idx_menu_branch_avail_branch on public.menu_branch_availability (branch_id);

-- 5. Enable RLS on all catalog tables
alter table public.categories enable row level security;
alter table public.category_branch_availability enable row level security;
alter table public.products enable row level security;
alter table public.product_branch_availability enable row level security;
alter table public.menus enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_branch_availability enable row level security;

grant select, insert, update, delete on public.categories to authenticated;
grant select, insert, update, delete on public.category_branch_availability to authenticated;
grant select, insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.product_branch_availability to authenticated;
grant select, insert, update, delete on public.menus to authenticated;
grant select, insert, update, delete on public.menu_categories to authenticated;
grant select, insert, update, delete on public.menu_branch_availability to authenticated;

-- Categories policies
drop policy if exists "categories_select_member" on public.categories;
create policy "categories_select_member" on public.categories
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "categories_insert_authorized" on public.categories;
create policy "categories_insert_authorized" on public.categories
  for insert to authenticated
  with check (private.has_org_permission(organization_id, 'catalog.manage'));

drop policy if exists "categories_update_authorized" on public.categories;
create policy "categories_update_authorized" on public.categories
  for update to authenticated
  using (private.has_org_permission(organization_id, 'catalog.manage'))
  with check (private.has_org_permission(organization_id, 'catalog.manage'));

drop policy if exists "categories_delete_authorized" on public.categories;
create policy "categories_delete_authorized" on public.categories
  for delete to authenticated
  using (private.has_org_permission(organization_id, 'catalog.manage'));

-- Category branch availability policies
drop policy if exists "cat_branch_select_authorized" on public.category_branch_availability;
create policy "cat_branch_select_authorized" on public.category_branch_availability
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "cat_branch_insert_authorized" on public.category_branch_availability;
create policy "cat_branch_insert_authorized" on public.category_branch_availability
  for insert to authenticated
  with check (
    private.has_org_permission(organization_id, 'catalog.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "cat_branch_update_authorized" on public.category_branch_availability;
create policy "cat_branch_update_authorized" on public.category_branch_availability
  for update to authenticated
  using (
    private.has_org_permission(organization_id, 'catalog.manage')
    and private.has_branch_access(organization_id, branch_id)
  )
  with check (
    private.has_org_permission(organization_id, 'catalog.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "cat_branch_delete_authorized" on public.category_branch_availability;
create policy "cat_branch_delete_authorized" on public.category_branch_availability
  for delete to authenticated
  using (
    private.has_org_permission(organization_id, 'catalog.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

-- Products policies
drop policy if exists "products_select_member" on public.products;
create policy "products_select_member" on public.products
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "products_insert_authorized" on public.products;
create policy "products_insert_authorized" on public.products
  for insert to authenticated
  with check (private.has_org_permission(organization_id, 'catalog.manage'));

drop policy if exists "products_update_authorized" on public.products;
create policy "products_update_authorized" on public.products
  for update to authenticated
  using (private.has_org_permission(organization_id, 'catalog.manage'))
  with check (private.has_org_permission(organization_id, 'catalog.manage'));

drop policy if exists "products_delete_authorized" on public.products;
create policy "products_delete_authorized" on public.products
  for delete to authenticated
  using (private.has_org_permission(organization_id, 'catalog.manage'));

-- Product branch availability policies
drop policy if exists "prod_branch_select_authorized" on public.product_branch_availability;
create policy "prod_branch_select_authorized" on public.product_branch_availability
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "prod_branch_insert_authorized" on public.product_branch_availability;
create policy "prod_branch_insert_authorized" on public.product_branch_availability
  for insert to authenticated
  with check (
    private.has_org_permission(organization_id, 'catalog.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "prod_branch_update_authorized" on public.product_branch_availability;
create policy "prod_branch_update_authorized" on public.product_branch_availability
  for update to authenticated
  using (
    private.has_org_permission(organization_id, 'catalog.manage')
    and private.has_branch_access(organization_id, branch_id)
  )
  with check (
    private.has_org_permission(organization_id, 'catalog.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "prod_branch_delete_authorized" on public.product_branch_availability;
create policy "prod_branch_delete_authorized" on public.product_branch_availability
  for delete to authenticated
  using (
    private.has_org_permission(organization_id, 'catalog.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

-- Menus policies
drop policy if exists "menus_select_member" on public.menus;
create policy "menus_select_member" on public.menus
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "menus_insert_authorized" on public.menus;
create policy "menus_insert_authorized" on public.menus
  for insert to authenticated
  with check (private.has_org_permission(organization_id, 'catalog.manage'));

drop policy if exists "menus_update_authorized" on public.menus;
create policy "menus_update_authorized" on public.menus
  for update to authenticated
  using (private.has_org_permission(organization_id, 'catalog.manage'))
  with check (private.has_org_permission(organization_id, 'catalog.manage'));

drop policy if exists "menus_delete_authorized" on public.menus;
create policy "menus_delete_authorized" on public.menus
  for delete to authenticated
  using (private.has_org_permission(organization_id, 'catalog.manage'));

-- Menu categories policies
drop policy if exists "menu_categories_select_member" on public.menu_categories;
create policy "menu_categories_select_member" on public.menu_categories
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "menu_categories_insert_authorized" on public.menu_categories;
create policy "menu_categories_insert_authorized" on public.menu_categories
  for insert to authenticated
  with check (private.has_org_permission(organization_id, 'catalog.manage'));

drop policy if exists "menu_categories_update_authorized" on public.menu_categories;
create policy "menu_categories_update_authorized" on public.menu_categories
  for update to authenticated
  using (private.has_org_permission(organization_id, 'catalog.manage'))
  with check (private.has_org_permission(organization_id, 'catalog.manage'));

drop policy if exists "menu_categories_delete_authorized" on public.menu_categories;
create policy "menu_categories_delete_authorized" on public.menu_categories
  for delete to authenticated
  using (private.has_org_permission(organization_id, 'catalog.manage'));

-- Menu branch availability policies
drop policy if exists "menu_branch_select_authorized" on public.menu_branch_availability;
create policy "menu_branch_select_authorized" on public.menu_branch_availability
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "menu_branch_insert_authorized" on public.menu_branch_availability;
create policy "menu_branch_insert_authorized" on public.menu_branch_availability
  for insert to authenticated
  with check (
    private.has_org_permission(organization_id, 'catalog.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "menu_branch_update_authorized" on public.menu_branch_availability;
create policy "menu_branch_update_authorized" on public.menu_branch_availability
  for update to authenticated
  using (
    private.has_org_permission(organization_id, 'catalog.manage')
    and private.has_branch_access(organization_id, branch_id)
  )
  with check (
    private.has_org_permission(organization_id, 'catalog.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "menu_branch_delete_authorized" on public.menu_branch_availability;
create policy "menu_branch_delete_authorized" on public.menu_branch_availability
  for delete to authenticated
  using (
    private.has_org_permission(organization_id, 'catalog.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

-- 6. Storage bucket for product & category images
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'catalog-assets',
  'catalog-assets',
  true,
  3145728, -- 3 MB
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "catalog_assets_select_public" on storage.objects;
create policy "catalog_assets_select_public" on storage.objects
  for select to authenticated, anon
  using (bucket_id = 'catalog-assets');

drop policy if exists "catalog_assets_insert_authorized" on storage.objects;
create policy "catalog_assets_insert_authorized" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'catalog-assets'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and private.has_org_permission(((storage.foldername(name))[1])::uuid, 'catalog.manage')
  );

drop policy if exists "catalog_assets_update_authorized" on storage.objects;
create policy "catalog_assets_update_authorized" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'catalog-assets'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and private.has_org_permission(((storage.foldername(name))[1])::uuid, 'catalog.manage')
  )
  with check (
    bucket_id = 'catalog-assets'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and private.has_org_permission(((storage.foldername(name))[1])::uuid, 'catalog.manage')
  );

drop policy if exists "catalog_assets_delete_authorized" on storage.objects;
create policy "catalog_assets_delete_authorized" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'catalog-assets'
    and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and private.has_org_permission(((storage.foldername(name))[1])::uuid, 'catalog.manage')
  );
