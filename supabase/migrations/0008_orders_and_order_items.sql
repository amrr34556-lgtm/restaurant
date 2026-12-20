-- 0008_orders_and_order_items.sql
-- Core POS orders, immutable historical order item snapshots, atomic per-branch order numbering,
-- idempotency, order audit logs, and transactional order RPCs.

-- 1. Seed order permissions
insert into public.permissions (code, module, description) values
  ('orders.read', 'orders', 'View branch orders and order history'),
  ('orders.create', 'orders', 'Create and update POS orders'),
  ('orders.cancel', 'orders', 'Cancel orders with audit reason'),
  ('orders.discount', 'orders', 'Apply item and order-level discounts')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code in ('orders.read', 'orders.create', 'orders.cancel', 'orders.discount')
where r.organization_id is null and r.code in ('owner', 'admin', 'manager')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code in ('orders.read', 'orders.create')
where r.organization_id is null and r.code in ('cashier', 'waiter')
on conflict do nothing;

-- 2. Atomic per-branch yearly order sequence counter
create table if not exists public.branch_order_sequences (
  branch_id uuid not null references public.branches(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  sequence_year integer not null,
  last_number integer not null default 0,
  primary key (branch_id, sequence_year)
);

-- 3. Orders table
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  order_number text not null,
  idempotency_key text not null,
  order_type text not null check (
    order_type in ('dine_in', 'takeaway', 'pickup', 'delivery', 'counter', 'drive_through')
  ),
  status text not null default 'pending' check (
    status in ('draft', 'pending', 'confirmed', 'preparing', 'ready', 'served', 'completed', 'cancelled')
  ),
  is_held boolean not null default false,
  table_id uuid references public.dining_tables(id) on delete set null,
  customer_name text,
  customer_phone text,
  notes text,
  cashier_user_id uuid references public.profiles(id) on delete set null,
  currency_code text not null default 'PKR',
  currency_symbol text not null default 'Rs',
  items_subtotal numeric(12, 2) not null default 0.00 check (items_subtotal >= 0),
  modifiers_subtotal numeric(12, 2) not null default 0.00 check (modifiers_subtotal >= 0),
  item_discounts_total numeric(12, 2) not null default 0.00 check (item_discounts_total >= 0),
  order_discount_type text not null default 'none' check (order_discount_type in ('none', 'fixed', 'percent')),
  order_discount_value numeric(12, 2) not null default 0.00 check (order_discount_value >= 0),
  order_discount_total numeric(12, 2) not null default 0.00 check (order_discount_total >= 0),
  tax_total numeric(12, 2) not null default 0.00 check (tax_total >= 0),
  service_charge_amount numeric(12, 2) not null default 0.00 check (service_charge_amount >= 0),
  delivery_charge_amount numeric(12, 2) not null default 0.00 check (delivery_charge_amount >= 0),
  rounding_adjustment numeric(12, 2) not null default 0.00,
  grand_total numeric(12, 2) not null default 0.00 check (grand_total >= 0),
  sent_to_kitchen_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_orders_branch_number unique (branch_id, order_number),
  constraint uq_orders_org_idempotency unique (organization_id, idempotency_key)
);

create index if not exists idx_orders_org_branch_created on public.orders (organization_id, branch_id, created_at desc);
create index if not exists idx_orders_org_branch_status on public.orders (organization_id, branch_id, status);
create index if not exists idx_orders_table on public.orders (table_id);

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function private.set_updated_at();

-- 4. Order Items (immutable historical snapshot)
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  variant_id uuid references public.product_variants(id) on delete set null,
  variant_name text,
  modifiers_snapshot jsonb not null default '[]'::jsonb,
  quantity numeric(10, 3) not null check (quantity > 0),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  modifiers_total numeric(12, 2) not null default 0.00,
  gross_subtotal numeric(12, 2) not null check (gross_subtotal >= 0),
  discount_amount numeric(12, 2) not null default 0.00 check (discount_amount >= 0),
  tax_rate numeric(6, 4) not null default 0.0000 check (tax_rate >= 0 and tax_rate <= 100),
  tax_inclusive boolean not null default false,
  tax_amount numeric(12, 2) not null default 0.00 check (tax_amount >= 0),
  line_total numeric(12, 2) not null check (line_total >= 0),
  preparation_station text not null default 'main_kitchen',
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_order_items_order on public.order_items (order_id);
create index if not exists idx_order_items_org_branch on public.order_items (organization_id, branch_id);

-- 5. Append-only Order Audit Logs
create table if not exists public.order_audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  action text not null,
  previous_status text,
  new_status text,
  actor_user_id uuid references public.profiles(id) on delete set null,
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_order_audit_order on public.order_audit_logs (order_id, created_at desc);

-- 6. Enable RLS on all order tables
alter table public.branch_order_sequences enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_audit_logs enable row level security;

grant select on public.orders to authenticated;
grant select on public.order_items to authenticated;
grant select on public.order_audit_logs to authenticated;

drop policy if exists "orders_select_branch" on public.orders;
create policy "orders_select_branch" on public.orders
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "order_items_select_branch" on public.order_items;
create policy "order_items_select_branch" on public.order_items
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "order_audit_select_branch" on public.order_audit_logs;
create policy "order_audit_select_branch" on public.order_audit_logs
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

-- 7. Atomic Order Creation RPC (idempotent + safe sequence + table lock + snapshot + audit)
create or replace function public.create_pos_order(
  p_organization_id uuid,
  p_branch_id uuid,
  p_idempotency_key text,
  p_order_type text,
  p_status text,
  p_is_held boolean,
  p_table_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_notes text,
  p_currency_code text,
  p_currency_symbol text,
  p_order_prefix text,
  p_items_subtotal numeric,
  p_modifiers_subtotal numeric,
  p_item_discounts_total numeric,
  p_order_discount_type text,
  p_order_discount_value numeric,
  p_order_discount_total numeric,
  p_tax_total numeric,
  p_service_charge_amount numeric,
  p_delivery_charge_amount numeric,
  p_rounding_adjustment numeric,
  p_grand_total numeric,
  p_items jsonb
)
returns table (
  order_id uuid,
  order_number text,
  already_existed boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing public.orders;
  v_year integer := extract(year from now() at time zone 'UTC')::integer;
  v_next_seq integer;
  v_order_number text;
  v_order_id uuid;
  v_branch_code text;
  v_table public.dining_tables;
  v_item jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if not private.has_branch_access(p_organization_id, p_branch_id)
     or not private.has_org_permission(p_organization_id, 'orders.create') then
    raise exception 'Permission denied for creating orders in this branch';
  end if;

  -- Idempotency check: return existing order cleanly on retry
  select * into v_existing
  from public.orders
  where organization_id = p_organization_id
    and idempotency_key = p_idempotency_key
  limit 1;

  if found then
    return query select v_existing.id, v_existing.order_number, true;
    return;
  end if;

  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Order must contain at least one item';
  end if;

  -- Validate & lock dining table if dine_in with table_id
  if p_table_id is not null then
    select * into v_table
    from public.dining_tables
    where id = p_table_id
      and organization_id = p_organization_id
      and branch_id = p_branch_id
    for update;

    if not found then
      raise exception 'Selected dining table not found in this branch';
    end if;

    if v_table.active_order_id is not null then
      raise exception 'Selected table already has an active dine-in order';
    end if;
  end if;

  -- Generate unique sequential order number safely per branch & year
  select code into v_branch_code from public.branches where id = p_branch_id;

  insert into public.branch_order_sequences (branch_id, organization_id, sequence_year, last_number)
  values (p_branch_id, p_organization_id, v_year, 1)
  on conflict (branch_id, sequence_year)
  do update set last_number = public.branch_order_sequences.last_number + 1
  returning last_number into v_next_seq;

  v_order_number := upper(coalesce(nullif(trim(p_order_prefix), ''), 'RX'))
    || '-' || coalesce(v_branch_code, 'MAIN')
    || '-' || v_year::text
    || '-' || lpad(v_next_seq::text, 5, '0');

  insert into public.orders (
    organization_id, branch_id, order_number, idempotency_key,
    order_type, status, is_held, table_id,
    customer_name, customer_phone, notes, cashier_user_id,
    currency_code, currency_symbol,
    items_subtotal, modifiers_subtotal, item_discounts_total,
    order_discount_type, order_discount_value, order_discount_total,
    tax_total, service_charge_amount, delivery_charge_amount,
    rounding_adjustment, grand_total,
    sent_to_kitchen_at, completed_at
  )
  values (
    p_organization_id, p_branch_id, v_order_number, p_idempotency_key,
    p_order_type, p_status, p_is_held, p_table_id,
    nullif(trim(coalesce(p_customer_name, '')), ''),
    nullif(trim(coalesce(p_customer_phone, '')), ''),
    nullif(trim(coalesce(p_notes, '')), ''),
    v_user_id,
    p_currency_code, p_currency_symbol,
    p_items_subtotal, p_modifiers_subtotal, p_item_discounts_total,
    p_order_discount_type, p_order_discount_value, p_order_discount_total,
    p_tax_total, p_service_charge_amount, p_delivery_charge_amount,
    p_rounding_adjustment, p_grand_total,
    case when p_status in ('confirmed', 'preparing') then now() else null end,
    case when p_status = 'completed' then now() else null end
  )
  returning id into v_order_id;

  -- Insert immutable order item snapshots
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
      p_organization_id,
      p_branch_id,
      v_order_id,
      nullif(v_item ->> 'productId', '')::uuid,
      v_item ->> 'productName',
      nullif(v_item ->> 'variantId', '')::uuid,
      nullif(v_item ->> 'variantName', ''),
      coalesce(v_item -> 'modifiers', '[]'::jsonb),
      (v_item ->> 'quantity')::numeric(10, 3),
      (v_item ->> 'unitPrice')::numeric(12, 2),
      (v_item ->> 'modifiersTotal')::numeric(12, 2),
      (v_item ->> 'grossSubtotal')::numeric(12, 2),
      (v_item ->> 'discountAmount')::numeric(12, 2),
      (v_item ->> 'taxRatePercent')::numeric(6, 4),
      coalesce((v_item ->> 'taxInclusive')::boolean, false),
      (v_item ->> 'taxAmount')::numeric(12, 2),
      (v_item ->> 'lineTotal')::numeric(12, 2),
      coalesce(nullif(v_item ->> 'preparationStation', ''), 'main_kitchen'),
      nullif(trim(coalesce(v_item ->> 'notes', '')), '')
    );
  end loop;

  -- Occupy table if active dine-in order
  if p_table_id is not null and p_status not in ('completed', 'cancelled') then
    update public.dining_tables
    set status = 'occupied',
        active_order_id = v_order_id,
        assigned_waiter_id = coalesce(assigned_waiter_id, v_user_id),
        version = version + 1
    where id = p_table_id;
  end if;

  insert into public.order_audit_logs (
    organization_id, branch_id, order_id, action,
    previous_status, new_status, actor_user_id, metadata
  )
  values (
    p_organization_id, p_branch_id, v_order_id,
    case when p_is_held then 'order_held' else 'order_created' end,
    null, p_status, v_user_id,
    jsonb_build_object('order_number', v_order_number, 'grand_total', p_grand_total)
  );

  return query select v_order_id, v_order_number, false;
end;
$$;

-- 8. Atomic Order Status Transition RPC
create or replace function public.transition_order_status(
  p_order_id uuid,
  p_new_status text,
  p_is_held boolean default null,
  p_reason text default null
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_order public.orders;
  v_updated public.orders;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Order not found';
  end if;

  if not private.has_branch_access(v_order.organization_id, v_order.branch_id) then
    raise exception 'Branch access denied';
  end if;

  if p_new_status = 'cancelled' then
    if not private.has_org_permission(v_order.organization_id, 'orders.cancel') then
      raise exception 'Permission denied: orders.cancel is required to cancel orders';
    end if;
    if coalesce(trim(p_reason), '') = '' then
      raise exception 'A cancellation reason is required';
    end if;
  else
    if not private.has_org_permission(v_order.organization_id, 'orders.create') then
      raise exception 'Permission denied';
    end if;
  end if;

  if v_order.status in ('completed', 'cancelled') then
    raise exception 'Completed or cancelled orders cannot be modified';
  end if;

  update public.orders
  set
    status = p_new_status,
    is_held = coalesce(p_is_held, case when p_new_status in ('confirmed', 'preparing', 'completed', 'cancelled') then false else is_held end),
    sent_to_kitchen_at = case
      when sent_to_kitchen_at is null and p_new_status in ('confirmed', 'preparing') then now()
      else sent_to_kitchen_at
    end,
    completed_at = case when p_new_status = 'completed' then now() else completed_at end,
    cancelled_at = case when p_new_status = 'cancelled' then now() else cancelled_at end,
    cancel_reason = case when p_new_status = 'cancelled' then trim(p_reason) else cancel_reason end
  where id = p_order_id
  returning * into v_updated;

  -- Release dining table when order completes or cancels
  if v_order.table_id is not null and p_new_status in ('completed', 'cancelled') then
    update public.dining_tables
    set status = 'cleaning',
        active_order_id = null,
        version = version + 1
    where id = v_order.table_id
      and active_order_id = v_order.id;
  end if;

  insert into public.order_audit_logs (
    organization_id, branch_id, order_id, action,
    previous_status, new_status, actor_user_id, reason
  )
  values (
    v_order.organization_id, v_order.branch_id, v_order.id,
    case when p_new_status = 'cancelled' then 'order_cancelled' else 'status_changed' end,
    v_order.status, p_new_status, v_user_id, nullif(trim(coalesce(p_reason, '')), '')
  );

  return v_updated;
end;
$$;

revoke all on function public.create_pos_order(uuid, uuid, text, text, text, boolean, uuid, text, text, text, text, text, text, numeric, numeric, numeric, text, numeric, numeric, numeric, numeric, numeric, numeric, numeric, jsonb) from public;
revoke all on function public.transition_order_status(uuid, text, boolean, text) from public;

grant execute on function public.create_pos_order(uuid, uuid, text, text, text, boolean, uuid, text, text, text, text, text, text, numeric, numeric, numeric, text, numeric, numeric, numeric, numeric, numeric, numeric, numeric, jsonb) to authenticated;
grant execute on function public.transition_order_status(uuid, text, boolean, text) to authenticated;
