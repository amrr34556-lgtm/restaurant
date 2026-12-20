-- 0012_inventory_and_units.sql
-- Units, unit conversions, inventory items, branch stock balances, immutable stock movement ledger,
-- negative-stock policy enforcement, atomic movement & transfer RPCs, and branch-scoped RLS.

-- 1. Negative-stock policy on organization_settings (disabled by default)
alter table public.organization_settings
  add column if not exists allow_negative_stock boolean not null default false;

-- 2. Seed inventory.manage permission
insert into public.permissions (code, module, description) values
  ('inventory.manage', 'inventory', 'Create inventory items, record stock movements, adjustments, and transfers')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, 'inventory.manage'
from public.roles r
where r.organization_id is null and r.code in ('owner', 'admin', 'manager', 'inventory_manager')
on conflict do nothing;

-- 3. Measurement Units (system defaults + custom per-organization units)
create table if not exists public.units (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete cascade,
  code text not null check (code ~ '^[a-z0-9_]{1,20}$'),
  name text not null check (char_length(trim(name)) >= 1),
  unit_type text not null check (unit_type in ('weight', 'volume', 'count', 'custom')),
  base_unit_code text not null,
  conversion_to_base numeric(14, 6) not null default 1.000000 check (conversion_to_base > 0),
  is_system boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index if not exists uq_units_system_code
  on public.units (code)
  where organization_id is null;
create unique index if not exists uq_units_org_code
  on public.units (organization_id, code)
  where organization_id is not null;

-- Seed standard restaurant units
insert into public.units (organization_id, code, name, unit_type, base_unit_code, conversion_to_base, is_system) values
  (null, 'kg', 'Kilogram', 'weight', 'g', 1000.000000, true),
  (null, 'g', 'Gram', 'weight', 'g', 1.000000, true),
  (null, 'l', 'Liter', 'volume', 'ml', 1000.000000, true),
  (null, 'ml', 'Milliliter', 'volume', 'ml', 1.000000, true),
  (null, 'pcs', 'Piece', 'count', 'pcs', 1.000000, true),
  (null, 'pkt', 'Packet', 'count', 'pkt', 1.000000, true),
  (null, 'box', 'Box', 'count', 'box', 1.000000, true)
on conflict do nothing;

-- 4. Inventory Items
create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  sku text,
  category text not null default 'General',
  unit_code text not null default 'pcs',
  unit_cost numeric(12, 4) not null default 0.0000 check (unit_cost >= 0),
  min_stock numeric(14, 4) not null default 0.0000 check (min_stock >= 0),
  reorder_level numeric(14, 4) not null default 0.0000 check (reorder_level >= 0),
  supplier_name text,
  track_expiry boolean not null default false,
  shelf_life_days integer check (shelf_life_days is null or shelf_life_days >= 1),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_inventory_items_org on public.inventory_items (organization_id, name);
create unique index if not exists uq_inventory_items_org_sku
  on public.inventory_items (organization_id, sku)
  where sku is not null and sku <> '';

drop trigger if exists trg_inventory_items_updated_at on public.inventory_items;
create trigger trg_inventory_items_updated_at
  before update on public.inventory_items
  for each row execute function private.set_updated_at();

-- 5. Branch Stock Balances
create table if not exists public.inventory_balances (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  inventory_item_id uuid not null references public.inventory_items(id) on delete cascade,
  quantity_on_hand numeric(14, 4) not null default 0.0000,
  updated_at timestamptz not null default now(),
  primary key (branch_id, inventory_item_id)
);

create index if not exists idx_inventory_balances_org_branch on public.inventory_balances (organization_id, branch_id);

drop trigger if exists trg_inventory_balances_updated_at on public.inventory_balances;
create trigger trg_inventory_balances_updated_at
  before update on public.inventory_balances
  for each row execute function private.set_updated_at();

-- 6. Immutable Stock Movement Ledger
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  inventory_item_id uuid not null references public.inventory_items(id) on delete restrict,
  movement_type text not null check (
    movement_type in (
      'opening',
      'receive',
      'adjustment',
      'transfer_in',
      'transfer_out',
      'stock_count',
      'consumption',
      'wastage',
      'damaged',
      'expired'
    )
  ),
  quantity_delta numeric(14, 4) not null,
  unit_code text not null,
  unit_cost numeric(12, 4) not null default 0.0000 check (unit_cost >= 0),
  balance_after numeric(14, 4) not null,
  reference_type text,
  reference_id uuid,
  idempotency_key text,
  reason text,
  expiry_date date,
  actor_user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_stock_movements_org_branch on public.stock_movements (organization_id, branch_id, created_at desc);
create index if not exists idx_stock_movements_item on public.stock_movements (inventory_item_id, created_at desc);
create unique index if not exists uq_stock_movements_idempotency
  on public.stock_movements (organization_id, idempotency_key)
  where idempotency_key is not null;

-- Prevent silent modification or deletion of stock movement ledger rows
create or replace function private.prevent_stock_movement_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Stock movements are immutable ledger entries; record a correcting adjustment movement instead.';
end;
$$;

drop trigger if exists trg_stock_movements_immutable on public.stock_movements;
create trigger trg_stock_movements_immutable
  before update or delete on public.stock_movements
  for each row execute function private.prevent_stock_movement_mutation();

-- 7. Enable RLS on all inventory tables
alter table public.units enable row level security;
alter table public.inventory_items enable row level security;
alter table public.inventory_balances enable row level security;
alter table public.stock_movements enable row level security;

grant select, insert, update, delete on public.units to authenticated;
grant select, insert, update, delete on public.inventory_items to authenticated;
grant select on public.inventory_balances to authenticated;
grant select on public.stock_movements to authenticated;

drop policy if exists "units_select_accessible" on public.units;
create policy "units_select_accessible" on public.units
  for select to authenticated
  using (organization_id is null or private.is_org_member(organization_id));

drop policy if exists "units_insert_custom_authorized" on public.units;
create policy "units_insert_custom_authorized" on public.units
  for insert to authenticated
  with check (
    organization_id is not null
    and is_system = false
    and private.has_org_permission(organization_id, 'inventory.manage')
  );

drop policy if exists "inventory_items_select_member" on public.inventory_items;
create policy "inventory_items_select_member" on public.inventory_items
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "inventory_items_insert_authorized" on public.inventory_items;
create policy "inventory_items_insert_authorized" on public.inventory_items
  for insert to authenticated
  with check (private.has_org_permission(organization_id, 'inventory.manage'));

drop policy if exists "inventory_items_update_authorized" on public.inventory_items;
create policy "inventory_items_update_authorized" on public.inventory_items
  for update to authenticated
  using (private.has_org_permission(organization_id, 'inventory.manage'))
  with check (private.has_org_permission(organization_id, 'inventory.manage'));

drop policy if exists "inventory_balances_select_branch" on public.inventory_balances;
create policy "inventory_balances_select_branch" on public.inventory_balances
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "stock_movements_select_branch" on public.stock_movements;
create policy "stock_movements_select_branch" on public.stock_movements
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

-- 8. Atomic Stock Movement RPC (enforces negative stock policy + idempotency + ledger sync)
create or replace function public.record_stock_movement(
  p_branch_id uuid,
  p_inventory_item_id uuid,
  p_movement_type text,
  p_quantity_delta numeric,
  p_reason text default null,
  p_reference_type text default null,
  p_reference_id uuid default null,
  p_idempotency_key text default null,
  p_unit_cost numeric default null,
  p_expiry_date date default null
)
returns table (
  movement_id uuid,
  balance_after numeric,
  already_existed boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_item public.inventory_items;
  v_existing public.stock_movements;
  v_allow_negative boolean := false;
  v_current_qty numeric(14, 4) := 0.0000;
  v_new_qty numeric(14, 4);
  v_movement_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;

  select * into v_item from public.inventory_items where id = p_inventory_item_id;
  if not found then raise exception 'Inventory item not found'; end if;

  if not private.has_branch_access(v_item.organization_id, p_branch_id)
     or not private.has_org_permission(v_item.organization_id, 'inventory.manage') then
    raise exception 'Permission denied for inventory operations in this branch';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing
    from public.stock_movements
    where organization_id = v_item.organization_id
      and idempotency_key = p_idempotency_key
    limit 1;
    if found then
      return query select v_existing.id, v_existing.balance_after, true;
      return;
    end if;
  end if;

  select coalesce(allow_negative_stock, false) into v_allow_negative
  from public.organization_settings
  where organization_id = v_item.organization_id;

  -- Upsert & lock balance row
  insert into public.inventory_balances (organization_id, branch_id, inventory_item_id, quantity_on_hand)
  values (v_item.organization_id, p_branch_id, v_item.id, 0.0000)
  on conflict (branch_id, inventory_item_id) do nothing;

  select quantity_on_hand into v_current_qty
  from public.inventory_balances
  where branch_id = p_branch_id and inventory_item_id = v_item.id
  for update;

  v_new_qty := v_current_qty + p_quantity_delta;

  if v_new_qty < 0 and not v_allow_negative then
    raise exception 'Insufficient stock for "%": available %, requested change %. Negative stock is disabled.',
      v_item.name, v_current_qty, p_quantity_delta;
  end if;

  update public.inventory_balances
  set quantity_on_hand = v_new_qty
  where branch_id = p_branch_id and inventory_item_id = v_item.id;

  insert into public.stock_movements (
    organization_id, branch_id, inventory_item_id, movement_type,
    quantity_delta, unit_code, unit_cost, balance_after,
    reference_type, reference_id, idempotency_key, reason, expiry_date, actor_user_id
  )
  values (
    v_item.organization_id, p_branch_id, v_item.id, p_movement_type,
    p_quantity_delta, v_item.unit_code, coalesce(p_unit_cost, v_item.unit_cost), v_new_qty,
    p_reference_type, p_reference_id, p_idempotency_key,
    nullif(trim(coalesce(p_reason, '')), ''), p_expiry_date, v_user_id
  )
  returning id into v_movement_id;

  return query select v_movement_id, v_new_qty, false;
end;
$$;

-- 9. Atomic Branch-to-Branch Stock Transfer RPC
create or replace function public.transfer_branch_stock(
  p_source_branch_id uuid,
  p_target_branch_id uuid,
  p_inventory_item_id uuid,
  p_quantity numeric,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_item public.inventory_items;
  v_transfer_ref uuid := gen_random_uuid();
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_source_branch_id = p_target_branch_id then
    raise exception 'Source and destination branches must be different';
  end if;
  if p_quantity <= 0 then raise exception 'Transfer quantity must be greater than zero'; end if;

  select * into v_item from public.inventory_items where id = p_inventory_item_id;
  if not found then raise exception 'Inventory item not found'; end if;

  if not private.has_branch_access(v_item.organization_id, p_source_branch_id)
     or not private.has_branch_access(v_item.organization_id, p_target_branch_id) then
    raise exception 'Branch access denied for transfer';
  end if;

  perform public.record_stock_movement(
    p_source_branch_id, p_inventory_item_id, 'transfer_out', -p_quantity,
    coalesce(nullif(trim(p_reason), ''), 'Branch stock transfer out'),
    'stock_transfer', v_transfer_ref, null, v_item.unit_cost, null
  );

  perform public.record_stock_movement(
    p_target_branch_id, p_inventory_item_id, 'transfer_in', p_quantity,
    coalesce(nullif(trim(p_reason), ''), 'Branch stock transfer in'),
    'stock_transfer', v_transfer_ref, null, v_item.unit_cost, null
  );
end;
$$;

revoke all on function public.record_stock_movement(uuid, uuid, text, numeric, text, text, uuid, text, numeric, date) from public;
revoke all on function public.transfer_branch_stock(uuid, uuid, uuid, numeric, text) from public;

grant execute on function public.record_stock_movement(uuid, uuid, text, numeric, text, text, uuid, text, numeric, date) to authenticated;
grant execute on function public.transfer_branch_stock(uuid, uuid, uuid, numeric, text) to authenticated;
