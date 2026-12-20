-- 0013_recipes_and_stock_movements.sql
-- Versioned recipes, ingredient unit conversion & costing, idempotent order stock deduction,
-- explicit reversal/restock policies, auditable wastage logs, and strict RLS.

-- 1. Recipes (product-level or variant-specific, versioned)
create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete cascade,
  version integer not null default 1 check (version >= 1),
  yield_quantity numeric(12, 4) not null default 1.0000 check (yield_quantity > 0),
  yield_unit text not null default 'serving',
  preparation_notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists uq_recipes_one_active_per_target
  on public.recipes (product_id, coalesce(variant_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where is_active = true;
create index if not exists idx_recipes_org on public.recipes (organization_id, product_id);

drop trigger if exists trg_recipes_updated_at on public.recipes;
create trigger trg_recipes_updated_at
  before update on public.recipes
  for each row execute function private.set_updated_at();

-- 2. Recipe Ingredients
create table if not exists public.recipe_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  inventory_item_id uuid not null references public.inventory_items(id) on delete restrict,
  quantity numeric(14, 4) not null check (quantity > 0),
  unit_code text not null,
  notes text,
  created_at timestamptz not null default now(),
  constraint uq_recipe_items_recipe_ing unique (recipe_id, inventory_item_id)
);

create index if not exists idx_recipe_items_recipe on public.recipe_items (recipe_id);

-- 3. Order Stock Deduction Idempotency & Reversal Ledger
create table if not exists public.order_stock_deductions (
  order_id uuid primary key references public.orders(id) on delete restrict,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  deducted_at timestamptz not null default now(),
  reversed_at timestamptz,
  reversal_reason text,
  restocked boolean not null default false
);

create index if not exists idx_order_stock_deductions_branch on public.order_stock_deductions (organization_id, branch_id);

-- 4. Auditable Wastage Logs
create table if not exists public.wastage_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  inventory_item_id uuid not null references public.inventory_items(id) on delete restrict,
  quantity numeric(14, 4) not null check (quantity > 0),
  unit_code text not null,
  unit_cost numeric(12, 4) not null default 0.0000 check (unit_cost >= 0),
  total_cost numeric(12, 2) not null default 0.00 check (total_cost >= 0),
  reason text not null check (char_length(trim(reason)) >= 2),
  approval_status text not null default 'approved' check (approval_status in ('pending', 'approved', 'rejected')),
  stock_movement_id uuid references public.stock_movements(id) on delete set null,
  recorded_by uuid references public.profiles(id) on delete set null,
  approved_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_wastage_logs_branch on public.wastage_logs (organization_id, branch_id, created_at desc);

-- 5. Enable RLS on all Task 10 tables
alter table public.recipes enable row level security;
alter table public.recipe_items enable row level security;
alter table public.order_stock_deductions enable row level security;
alter table public.wastage_logs enable row level security;

grant select, insert, update, delete on public.recipes to authenticated;
grant select, insert, update, delete on public.recipe_items to authenticated;
grant select on public.order_stock_deductions to authenticated;
grant select on public.wastage_logs to authenticated;

drop policy if exists "recipes_select_member" on public.recipes;
create policy "recipes_select_member" on public.recipes
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "recipes_insert_authorized" on public.recipes;
create policy "recipes_insert_authorized" on public.recipes
  for insert to authenticated
  with check (private.has_org_permission(organization_id, 'inventory.manage'));

drop policy if exists "recipes_update_authorized" on public.recipes;
create policy "recipes_update_authorized" on public.recipes
  for update to authenticated
  using (private.has_org_permission(organization_id, 'inventory.manage'))
  with check (private.has_org_permission(organization_id, 'inventory.manage'));

drop policy if exists "recipes_delete_authorized" on public.recipes;
create policy "recipes_delete_authorized" on public.recipes
  for delete to authenticated
  using (private.has_org_permission(organization_id, 'inventory.manage'));

drop policy if exists "recipe_items_select_member" on public.recipe_items;
create policy "recipe_items_select_member" on public.recipe_items
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "recipe_items_insert_authorized" on public.recipe_items;
create policy "recipe_items_insert_authorized" on public.recipe_items
  for insert to authenticated
  with check (private.has_org_permission(organization_id, 'inventory.manage'));

drop policy if exists "recipe_items_update_authorized" on public.recipe_items;
create policy "recipe_items_update_authorized" on public.recipe_items
  for update to authenticated
  using (private.has_org_permission(organization_id, 'inventory.manage'))
  with check (private.has_org_permission(organization_id, 'inventory.manage'));

drop policy if exists "recipe_items_delete_authorized" on public.recipe_items;
create policy "recipe_items_delete_authorized" on public.recipe_items
  for delete to authenticated
  using (private.has_org_permission(organization_id, 'inventory.manage'));

drop policy if exists "order_stock_deductions_select_branch" on public.order_stock_deductions;
create policy "order_stock_deductions_select_branch" on public.order_stock_deductions
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "wastage_logs_select_branch" on public.wastage_logs;
create policy "wastage_logs_select_branch" on public.wastage_logs
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

-- 6. Unit conversion helper in SQL (for recipe -> inventory item unit)
create or replace function private.convert_recipe_qty(
  p_org_id uuid,
  p_qty numeric,
  p_from_code text,
  p_to_code text
)
returns numeric
language plpgsql
stable
set search_path = ''
as $$
declare
  v_from record;
  v_to record;
begin
  if p_from_code = p_to_code then
    return p_qty;
  end if;

  select base_unit_code, conversion_to_base into v_from
  from public.units
  where code = p_from_code and (organization_id = p_org_id or organization_id is null)
  order by organization_id nulls last
  limit 1;

  select base_unit_code, conversion_to_base into v_to
  from public.units
  where code = p_to_code and (organization_id = p_org_id or organization_id is null)
  order by organization_id nulls last
  limit 1;

  if v_from is null or v_to is null or v_from.base_unit_code <> v_to.base_unit_code then
    raise exception 'Incompatible recipe unit conversion from % to %', p_from_code, p_to_code;
  end if;

  return round((p_qty * v_from.conversion_to_base) / v_to.conversion_to_base, 4);
end;
$$;

-- 7. Idempotent Order Recipe Stock Deduction RPC
create or replace function public.deduct_order_recipe_stock(p_order_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_item record;
  v_recipe public.recipes;
  v_ing record;
  v_inv public.inventory_items;
  v_converted_qty numeric(14, 4);
  v_deduct_qty numeric(14, 4);
  v_allow_negative boolean := false;
  v_current_qty numeric(14, 4);
  v_new_qty numeric(14, 4);
  v_idem_key text;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then return false; end if;

  -- Idempotency: never double-deduct an order
  if exists (select 1 from public.order_stock_deductions where order_id = p_order_id) then
    return false;
  end if;

  select coalesce(allow_negative_stock, false) into v_allow_negative
  from public.organization_settings
  where organization_id = v_order.organization_id;

  for v_item in
    select * from public.order_items where order_id = p_order_id
  loop
    if v_item.product_id is null then continue; end if;

    -- Prefer variant-specific active recipe, fallback to product-level active recipe
    select * into v_recipe
    from public.recipes
    where organization_id = v_order.organization_id
      and product_id = v_item.product_id
      and is_active = true
      and (
        (v_item.variant_id is not null and variant_id = v_item.variant_id)
        or variant_id is null
      )
    order by variant_id nulls last
    limit 1;

    if not found then continue; end if;

    for v_ing in
      select * from public.recipe_items where recipe_id = v_recipe.id
    loop
      select * into v_inv from public.inventory_items where id = v_ing.inventory_item_id;
      if not found then continue; end if;

      v_converted_qty := private.convert_recipe_qty(
        v_order.organization_id, v_ing.quantity, v_ing.unit_code, v_inv.unit_code
      );
      v_deduct_qty := round((v_converted_qty / v_recipe.yield_quantity) * v_item.quantity, 4);
      if v_deduct_qty <= 0 then continue; end if;

      v_idem_key := 'order-deduct:' || p_order_id::text || ':' || v_item.id::text || ':' || v_inv.id::text;
      if exists (
        select 1 from public.stock_movements
        where organization_id = v_order.organization_id and idempotency_key = v_idem_key
      ) then
        continue;
      end if;

      insert into public.inventory_balances (organization_id, branch_id, inventory_item_id, quantity_on_hand)
      values (v_order.organization_id, v_order.branch_id, v_inv.id, 0.0000)
      on conflict (branch_id, inventory_item_id) do nothing;

      select quantity_on_hand into v_current_qty
      from public.inventory_balances
      where branch_id = v_order.branch_id and inventory_item_id = v_inv.id
      for update;

      v_new_qty := v_current_qty - v_deduct_qty;
      if v_new_qty < 0 and not v_allow_negative then
        raise exception 'Insufficient ingredient "%" for order %: available %, required %',
          v_inv.name, v_order.order_number, v_current_qty, v_deduct_qty;
      end if;

      update public.inventory_balances
      set quantity_on_hand = v_new_qty
      where branch_id = v_order.branch_id and inventory_item_id = v_inv.id;

      insert into public.stock_movements (
        organization_id, branch_id, inventory_item_id, movement_type,
        quantity_delta, unit_code, unit_cost, balance_after,
        reference_type, reference_id, idempotency_key, reason, actor_user_id
      )
      values (
        v_order.organization_id, v_order.branch_id, v_inv.id, 'consumption',
        -v_deduct_qty, v_inv.unit_code, v_inv.unit_cost, v_new_qty,
        'order', v_order.id, v_idem_key,
        'Recipe consumption for order ' || v_order.order_number, v_order.cashier_user_id
      );
    end loop;
  end loop;

  insert into public.order_stock_deductions (order_id, organization_id, branch_id)
  values (v_order.id, v_order.organization_id, v_order.branch_id)
  on conflict (order_id) do nothing;

  return true;
end;
$$;

-- Trigger automatic recipe deduction when order becomes completed
create or replace function private.handle_order_recipe_deduction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status <> 'completed') then
    perform public.deduct_order_recipe_stock(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_orders_recipe_deduct on public.orders;
create trigger trg_orders_recipe_deduct
  after insert or update of status on public.orders
  for each row execute function private.handle_order_recipe_deduction();

-- 8. Explicit Reversal / Restock Policy RPC for Cancelled or Refunded Orders
create or replace function public.reverse_order_recipe_stock(
  p_order_id uuid,
  p_reason text,
  p_restock boolean default true
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_ded public.order_stock_deductions;
  v_mv record;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;

  select * into v_ded from public.order_stock_deductions where order_id = p_order_id for update;
  if not found then return false; end if;
  if v_ded.reversed_at is not null then return false; end if;

  if not private.has_branch_access(v_ded.organization_id, v_ded.branch_id)
     or not (
       private.has_org_permission(v_ded.organization_id, 'inventory.manage')
       or private.has_org_permission(v_ded.organization_id, 'orders.cancel')
     ) then
    raise exception 'Permission denied for stock reversal';
  end if;

  if p_restock then
    for v_mv in
      select * from public.stock_movements
      where reference_type = 'order'
        and reference_id = p_order_id
        and movement_type = 'consumption'
    loop
      perform public.record_stock_movement(
        v_mv.branch_id,
        v_mv.inventory_item_id,
        'adjustment',
        abs(v_mv.quantity_delta),
        'Order restock reversal: ' || coalesce(nullif(trim(p_reason), ''), 'Order cancelled/refunded'),
        'order_reversal',
        p_order_id,
        'order-reverse:' || v_mv.id::text,
        v_mv.unit_cost,
        null
      );
    end loop;
  end if;

  update public.order_stock_deductions
  set reversed_at = now(),
      reversal_reason = nullif(trim(coalesce(p_reason, '')), ''),
      restocked = p_restock
  where order_id = p_order_id;

  return true;
end;
$$;

-- 9. Atomic Wastage Recording RPC
create or replace function public.record_wastage_log(
  p_branch_id uuid,
  p_inventory_item_id uuid,
  p_quantity numeric,
  p_reason text
)
returns public.wastage_logs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_item public.inventory_items;
  v_move_res record;
  v_total_cost numeric(12, 2);
  v_log public.wastage_logs;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_quantity <= 0 then raise exception 'Wastage quantity must be greater than zero'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Wastage reason is required'; end if;

  select * into v_item from public.inventory_items where id = p_inventory_item_id;
  if not found then raise exception 'Inventory item not found'; end if;

  select * into v_move_res
  from public.record_stock_movement(
    p_branch_id, p_inventory_item_id, 'wastage', -p_quantity,
    trim(p_reason), 'wastage', null, null, v_item.unit_cost, null
  );

  v_total_cost := round(p_quantity * v_item.unit_cost, 2);

  insert into public.wastage_logs (
    organization_id, branch_id, inventory_item_id,
    quantity, unit_code, unit_cost, total_cost,
    reason, approval_status, stock_movement_id, recorded_by, approved_by
  )
  values (
    v_item.organization_id, p_branch_id, v_item.id,
    p_quantity, v_item.unit_code, v_item.unit_cost, v_total_cost,
    trim(p_reason), 'approved', v_move_res.movement_id, v_user_id, v_user_id
  )
  returning * into v_log;

  return v_log;
end;
$$;

revoke all on function public.deduct_order_recipe_stock(uuid) from public;
revoke all on function public.reverse_order_recipe_stock(uuid, text, boolean) from public;
revoke all on function public.record_wastage_log(uuid, uuid, numeric, text) from public;

grant execute on function public.deduct_order_recipe_stock(uuid) to authenticated;
grant execute on function public.reverse_order_recipe_stock(uuid, text, boolean) to authenticated;
grant execute on function public.record_wastage_log(uuid, uuid, numeric, text) to authenticated;
