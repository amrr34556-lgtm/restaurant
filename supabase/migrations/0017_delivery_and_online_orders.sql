-- 0017_delivery_and_online_orders.sql
-- Delivery zones, driver dispatch assignments, public QR menu & online ordering RPCs,
-- order tracking tokens, and strict branch RLS.

-- 1. Extend orders with online source, tracking token, and delivery metadata
alter table public.orders
  add column if not exists order_source text not null default 'pos' check (
    order_source in ('pos', 'qr_menu', 'online')
  ),
  add column if not exists tracking_token text,
  add column if not exists delivery_address text,
  add column if not exists delivery_zone_id uuid;

create unique index if not exists uq_orders_tracking_token
  on public.orders (tracking_token)
  where tracking_token is not null;

-- 2. Delivery Zones
create table if not exists public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  delivery_fee numeric(12, 2) not null default 0.00 check (delivery_fee >= 0),
  min_order_amount numeric(12, 2) not null default 0.00 check (min_order_amount >= 0),
  estimated_minutes integer not null default 45 check (estimated_minutes >= 5 and estimated_minutes <= 240),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_delivery_zones_branch_name unique (branch_id, name)
);

create index if not exists idx_delivery_zones_branch on public.delivery_zones (organization_id, branch_id);

drop trigger if exists trg_delivery_zones_updated_at on public.delivery_zones;
create trigger trg_delivery_zones_updated_at
  before update on public.delivery_zones
  for each row execute function private.set_updated_at();

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'fk_orders_delivery_zone') then
    alter table public.orders
      add constraint fk_orders_delivery_zone
      foreign key (delivery_zone_id) references public.delivery_zones(id) on delete set null;
  end if;
end $$;

-- 3. Delivery Assignments & Driver Dispatch
create table if not exists public.delivery_assignments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  order_id uuid not null unique references public.orders(id) on delete cascade,
  zone_id uuid references public.delivery_zones(id) on delete set null,
  delivery_address text not null,
  driver_name text,
  driver_phone text,
  status text not null default 'pending' check (
    status in ('pending', 'assigned', 'picked_up', 'on_the_way', 'delivered', 'failed')
  ),
  delivery_notes text,
  assigned_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_delivery_assignments_branch on public.delivery_assignments (organization_id, branch_id, created_at desc);

drop trigger if exists trg_delivery_assignments_updated_at on public.delivery_assignments;
create trigger trg_delivery_assignments_updated_at
  before update on public.delivery_assignments
  for each row execute function private.set_updated_at();

-- 4. Enable RLS on delivery tables
alter table public.delivery_zones enable row level security;
alter table public.delivery_assignments enable row level security;

grant select, insert, update, delete on public.delivery_zones to authenticated;
grant select, insert, update on public.delivery_assignments to authenticated;

drop policy if exists "delivery_zones_select_branch" on public.delivery_zones;
create policy "delivery_zones_select_branch" on public.delivery_zones
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "delivery_zones_write_authorized" on public.delivery_zones;
create policy "delivery_zones_write_authorized" on public.delivery_zones
  for all to authenticated
  using (
    private.has_org_permission(organization_id, 'orders.create')
    and private.has_branch_access(organization_id, branch_id)
  )
  with check (
    private.has_org_permission(organization_id, 'orders.create')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "delivery_assignments_select_branch" on public.delivery_assignments;
create policy "delivery_assignments_select_branch" on public.delivery_assignments
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "delivery_assignments_write_authorized" on public.delivery_assignments;
create policy "delivery_assignments_write_authorized" on public.delivery_assignments
  for all to authenticated
  using (
    private.has_org_permission(organization_id, 'orders.create')
    and private.has_branch_access(organization_id, branch_id)
  )
  with check (
    private.has_org_permission(organization_id, 'orders.create')
    and private.has_branch_access(organization_id, branch_id)
  );

-- 5. Public Scoped QR Menu Loader RPC (safe for anon & authenticated; exposes public menu only)
create or replace function public.get_public_qr_menu(
  p_org_slug text,
  p_branch_code text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_org public.organizations;
  v_settings public.organization_settings;
  v_branch public.branches;
  v_categories jsonb;
  v_products jsonb;
  v_variants jsonb;
  v_zones jsonb;
begin
  select * into v_org
  from public.organizations
  where slug = lower(trim(p_org_slug))
    and status = 'active'
  limit 1;

  if not found then return null; end if;

  select * into v_settings
  from public.organization_settings
  where organization_id = v_org.id;

  select * into v_branch
  from public.branches
  where organization_id = v_org.id
    and is_active = true
    and (p_branch_code is null or code = upper(trim(p_branch_code)))
  order by is_primary desc, name asc
  limit 1;

  if not found then return null; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'name', c.name, 'description', c.description, 'image_url', c.image_url
  ) order by c.sort_order, c.name), '[]'::jsonb)
  into v_categories
  from public.categories c
  where c.organization_id = v_org.id and c.is_active = true;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'category_id', p.category_id, 'name', p.name, 'description', p.description,
    'image_url', p.image_url, 'selling_price', p.selling_price, 'is_out_of_stock', p.is_out_of_stock,
    'tax_exempt', p.tax_exempt, 'tax_rate_override', p.tax_rate_override, 'tax_inclusive', p.tax_inclusive,
    'preparation_station', p.preparation_station
  ) order by p.name), '[]'::jsonb)
  into v_products
  from public.products p
  where p.organization_id = v_org.id
    and p.is_active = true
    and p.is_available = true
    and p.product_type <> 'inventory_only';

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', v.id, 'product_id', v.product_id, 'name', v.name, 'selling_price', v.selling_price
  ) order by v.sort_order), '[]'::jsonb)
  into v_variants
  from public.product_variants v
  where v.organization_id = v_org.id and v.is_active = true and v.is_available = true;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', z.id, 'name', z.name, 'delivery_fee', z.delivery_fee,
    'min_order_amount', z.min_order_amount, 'estimated_minutes', z.estimated_minutes
  ) order by z.name), '[]'::jsonb)
  into v_zones
  from public.delivery_zones z
  where z.branch_id = v_branch.id and z.is_active = true;

  return jsonb_build_object(
    'organization', jsonb_build_object(
      'id', v_org.id,
      'name', v_org.name,
      'slug', v_org.slug,
      'logo_url', v_settings.logo_url,
      'currency_code', coalesce(v_settings.currency_code, 'PKR'),
      'currency_symbol', coalesce(v_settings.currency_symbol, 'Rs'),
      'tax_enabled', coalesce(v_settings.tax_enabled, true),
      'default_tax_rate', coalesce(v_settings.default_tax_rate, 0),
      'tax_inclusive', coalesce(v_settings.tax_inclusive, false),
      'order_number_prefix', coalesce(v_settings.order_number_prefix, 'RX'),
      'table_management_enabled', coalesce(v_settings.table_management_enabled, true)
    ),
    'branch', jsonb_build_object(
      'id', v_branch.id,
      'name', v_branch.name,
      'code', v_branch.code,
      'address', v_branch.address,
      'phone', v_branch.phone
    ),
    'categories', v_categories,
    'products', v_products,
    'variants', v_variants,
    'delivery_zones', v_zones
  );
end;
$$;

-- 6. Public Guest Online Order Placement RPC (idempotent, appears in POS & KDS)
create or replace function public.place_public_online_order(
  p_org_slug text,
  p_branch_code text,
  p_idempotency_key text,
  p_order_type text,
  p_customer_name text,
  p_customer_phone text,
  p_delivery_zone_id uuid,
  p_delivery_address text,
  p_notes text,
  p_items_subtotal numeric,
  p_tax_total numeric,
  p_delivery_charge numeric,
  p_grand_total numeric,
  p_items jsonb
)
returns table (
  order_id uuid,
  order_number text,
  tracking_token text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org public.organizations;
  v_settings public.organization_settings;
  v_branch public.branches;
  v_existing public.orders;
  v_year integer := extract(year from now() at time zone 'UTC')::integer;
  v_next_seq integer;
  v_order_number text;
  v_token text;
  v_order_id uuid;
  v_item jsonb;
begin
  if p_order_type not in ('pickup', 'delivery', 'dine_in') then
    raise exception 'Unsupported online order type';
  end if;

  select * into v_org from public.organizations where slug = lower(trim(p_org_slug)) and status = 'active' limit 1;
  if not found then raise exception 'Restaurant not found'; end if;

  select * into v_settings from public.organization_settings where organization_id = v_org.id;

  select * into v_branch
  from public.branches
  where organization_id = v_org.id and is_active = true
    and (p_branch_code is null or code = upper(trim(p_branch_code)))
  order by is_primary desc
  limit 1;
  if not found then raise exception 'Branch not found'; end if;

  -- Idempotency check
  select * into v_existing
  from public.orders
  where organization_id = v_org.id and idempotency_key = p_idempotency_key
  limit 1;

  if found then
    return query select v_existing.id, v_existing.order_number, v_existing.tracking_token;
    return;
  end if;

  insert into public.branch_order_sequences (branch_id, organization_id, sequence_year, last_number)
  values (v_branch.id, v_org.id, v_year, 1)
  on conflict (branch_id, sequence_year)
  do update set last_number = public.branch_order_sequences.last_number + 1
  returning last_number into v_next_seq;

  v_order_number := upper(coalesce(nullif(trim(v_settings.order_number_prefix), ''), 'RX'))
    || '-' || v_branch.code || '-' || v_year::text || '-' || lpad(v_next_seq::text, 5, '0');
  v_token := encode(extensions.gen_random_bytes(16), 'hex');

  insert into public.orders (
    organization_id, branch_id, order_number, idempotency_key,
    order_type, order_source, status, tracking_token,
    customer_name, customer_phone, delivery_address, delivery_zone_id, notes,
    currency_code, currency_symbol,
    items_subtotal, tax_total, delivery_charge_amount, grand_total,
    sent_to_kitchen_at
  )
  values (
    v_org.id, v_branch.id, v_order_number, p_idempotency_key,
    p_order_type, 'qr_menu', 'confirmed', v_token,
    trim(p_customer_name), trim(p_customer_phone),
    nullif(trim(coalesce(p_delivery_address, '')), ''), p_delivery_zone_id,
    nullif(trim(coalesce(p_notes, '')), ''),
    coalesce(v_settings.currency_code, 'PKR'), coalesce(v_settings.currency_symbol, 'Rs'),
    p_items_subtotal, p_tax_total, p_delivery_charge, p_grand_total,
    now()
  )
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    insert into public.order_items (
      organization_id, branch_id, order_id,
      product_id, product_name, variant_id, variant_name,
      modifiers_snapshot, quantity, unit_price, modifiers_total,
      gross_subtotal, discount_amount, tax_rate, tax_inclusive,
      tax_amount, line_total, preparation_station, notes
    )
    values (
      v_org.id, v_branch.id, v_order_id,
      nullif(v_item ->> 'productId', '')::uuid,
      v_item ->> 'productName',
      nullif(v_item ->> 'variantId', '')::uuid,
      nullif(v_item ->> 'variantName', ''),
      coalesce(v_item -> 'modifiers', '[]'::jsonb),
      (v_item ->> 'quantity')::numeric(10, 3),
      (v_item ->> 'unitPrice')::numeric(12, 2),
      coalesce((v_item ->> 'modifiersTotal')::numeric(12, 2), 0.00),
      (v_item ->> 'grossSubtotal')::numeric(12, 2),
      coalesce((v_item ->> 'discountAmount')::numeric(12, 2), 0.00),
      coalesce((v_item ->> 'taxRatePercent')::numeric(6, 4), 0.0000),
      coalesce((v_item ->> 'taxInclusive')::boolean, false),
      coalesce((v_item ->> 'taxAmount')::numeric(12, 2), 0.00),
      (v_item ->> 'lineTotal')::numeric(12, 2),
      coalesce(nullif(v_item ->> 'preparationStation', ''), 'main_kitchen'),
      nullif(trim(coalesce(v_item ->> 'notes', '')), '')
    );
  end loop;

  if p_order_type = 'delivery' then
    insert into public.delivery_assignments (
      organization_id, branch_id, order_id, zone_id, delivery_address, status
    )
    values (
      v_org.id, v_branch.id, v_order_id, p_delivery_zone_id,
      coalesce(nullif(trim(p_delivery_address), ''), 'Address pending'), 'pending'
    );
  end if;

  return query select v_order_id, v_order_number, v_token;
end;
$$;

-- 7. Public Guest Order Status Tracker RPC (scoped strictly by secret tracking_token)
create or replace function public.get_public_order_status(p_tracking_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_org_name text;
  v_delivery public.delivery_assignments;
  v_items jsonb;
begin
  select * into v_order
  from public.orders
  where tracking_token = trim(p_tracking_token)
  limit 1;

  if not found then return null; end if;

  select name into v_org_name from public.organizations where id = v_order.organization_id;
  select * into v_delivery from public.delivery_assignments where order_id = v_order.id limit 1;

  select coalesce(jsonb_agg(jsonb_build_object(
    'product_name', oi.product_name,
    'variant_name', oi.variant_name,
    'quantity', oi.quantity,
    'line_total', oi.line_total
  )), '[]'::jsonb)
  into v_items
  from public.order_items oi
  where oi.order_id = v_order.id;

  return jsonb_build_object(
    'restaurant_name', v_org_name,
    'order_number', v_order.order_number,
    'order_type', v_order.order_type,
    'status', v_order.status,
    'payment_status', v_order.payment_status,
    'currency_symbol', v_order.currency_symbol,
    'grand_total', v_order.grand_total,
    'created_at', v_order.created_at,
    'items', v_items,
    'delivery', case
      when v_delivery.id is not null then jsonb_build_object(
        'status', v_delivery.status,
        'driver_name', v_delivery.driver_name,
        'driver_phone', v_delivery.driver_phone
      )
      else null
    end
  );
end;
$$;

revoke all on function public.get_public_qr_menu(text, text) from public;
revoke all on function public.place_public_online_order(text, text, text, text, text, text, uuid, text, text, numeric, numeric, numeric, numeric, jsonb) from public;
revoke all on function public.get_public_order_status(text) from public;

grant execute on function public.get_public_qr_menu(text, text) to anon, authenticated;
grant execute on function public.place_public_online_order(text, text, text, text, text, text, uuid, text, text, numeric, numeric, numeric, numeric, jsonb) to anon, authenticated;
grant execute on function public.get_public_order_status(text) to anon, authenticated;
