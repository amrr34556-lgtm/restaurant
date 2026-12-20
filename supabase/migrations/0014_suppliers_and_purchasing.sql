-- 0014_suppliers_and_purchasing.sql
-- Suppliers, purchase orders, partial/complete goods receiving, damaged quantities,
-- immutable supplier ledger, stock receipt linkage, and tenant/branch RLS.

-- 1. Seed purchasing permissions
insert into public.permissions (code, module, description) values
  ('purchasing.read', 'purchasing', 'View suppliers, purchase orders, and supplier ledger'),
  ('purchasing.manage', 'purchasing', 'Manage suppliers, purchase orders, goods receiving, and supplier payments')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code in ('purchasing.read', 'purchasing.manage')
where r.organization_id is null and r.code in ('owner', 'admin', 'manager', 'inventory_manager')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, 'purchasing.read'
from public.roles r
where r.organization_id is null and r.code = 'accountant'
on conflict do nothing;

-- 2. Suppliers
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  contact_name text,
  phone text,
  email text,
  address text,
  notes text,
  opening_balance numeric(12, 2) not null default 0.00,
  current_balance numeric(12, 2) not null default 0.00,
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_suppliers_org on public.suppliers (organization_id, name);

drop trigger if exists trg_suppliers_updated_at on public.suppliers;
create trigger trg_suppliers_updated_at
  before update on public.suppliers
  for each row execute function private.set_updated_at();

-- 3. Purchase Orders
create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  po_number text not null,
  status text not null default 'ordered' check (
    status in ('draft', 'ordered', 'partially_received', 'received', 'cancelled')
  ),
  expected_delivery_date date,
  supplier_invoice_number text,
  subtotal numeric(12, 2) not null default 0.00 check (subtotal >= 0),
  tax_total numeric(12, 2) not null default 0.00 check (tax_total >= 0),
  grand_total numeric(12, 2) not null default 0.00 check (grand_total >= 0),
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_purchase_orders_branch_number unique (branch_id, po_number)
);

create index if not exists idx_purchase_orders_org_branch on public.purchase_orders (organization_id, branch_id, created_at desc);

drop trigger if exists trg_purchase_orders_updated_at on public.purchase_orders;
create trigger trg_purchase_orders_updated_at
  before update on public.purchase_orders
  for each row execute function private.set_updated_at();

-- 4. Purchase Order Line Items
create table if not exists public.purchase_order_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  inventory_item_id uuid not null references public.inventory_items(id) on delete restrict,
  ordered_quantity numeric(14, 4) not null check (ordered_quantity > 0),
  received_quantity numeric(14, 4) not null default 0.0000 check (received_quantity >= 0),
  damaged_quantity numeric(14, 4) not null default 0.0000 check (damaged_quantity >= 0),
  unit_code text not null,
  unit_cost numeric(12, 4) not null check (unit_cost >= 0),
  tax_rate numeric(6, 4) not null default 0.0000 check (tax_rate >= 0 and tax_rate <= 100),
  line_total numeric(12, 2) not null check (line_total >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_po_items_po on public.purchase_order_items (purchase_order_id);

-- 5. Goods Receipts
create table if not exists public.goods_receipts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  purchase_order_id uuid not null references public.purchase_orders(id) on delete restrict,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  receipt_number text not null,
  supplier_invoice_number text,
  received_value numeric(12, 2) not null default 0.00 check (received_value >= 0),
  notes text,
  received_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_goods_receipts_po on public.goods_receipts (purchase_order_id);

-- 6. Immutable Supplier Ledger
create table if not exists public.supplier_ledger (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  entry_type text not null check (
    entry_type in ('opening', 'purchase', 'payment', 'return', 'adjustment')
  ),
  amount_delta numeric(12, 2) not null,
  balance_after numeric(12, 2) not null,
  reference_type text,
  reference_id uuid,
  notes text,
  actor_user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_supplier_ledger_supplier on public.supplier_ledger (supplier_id, created_at desc);

-- 7. Enable RLS on all purchasing tables
alter table public.suppliers enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_items enable row level security;
alter table public.goods_receipts enable row level security;
alter table public.supplier_ledger enable row level security;

grant select, insert, update on public.suppliers to authenticated;
grant select, insert, update on public.purchase_orders to authenticated;
grant select, insert, update on public.purchase_order_items to authenticated;
grant select on public.goods_receipts to authenticated;
grant select on public.supplier_ledger to authenticated;

drop policy if exists "suppliers_select_member" on public.suppliers;
create policy "suppliers_select_member" on public.suppliers
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "suppliers_insert_authorized" on public.suppliers;
create policy "suppliers_insert_authorized" on public.suppliers
  for insert to authenticated
  with check (private.has_org_permission(organization_id, 'purchasing.manage'));

drop policy if exists "suppliers_update_authorized" on public.suppliers;
create policy "suppliers_update_authorized" on public.suppliers
  for update to authenticated
  using (private.has_org_permission(organization_id, 'purchasing.manage'))
  with check (private.has_org_permission(organization_id, 'purchasing.manage'));

drop policy if exists "purchase_orders_select_branch" on public.purchase_orders;
create policy "purchase_orders_select_branch" on public.purchase_orders
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "purchase_orders_insert_authorized" on public.purchase_orders;
create policy "purchase_orders_insert_authorized" on public.purchase_orders
  for insert to authenticated
  with check (
    private.has_org_permission(organization_id, 'purchasing.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "purchase_orders_update_authorized" on public.purchase_orders;
create policy "purchase_orders_update_authorized" on public.purchase_orders
  for update to authenticated
  using (
    private.has_org_permission(organization_id, 'purchasing.manage')
    and private.has_branch_access(organization_id, branch_id)
  )
  with check (
    private.has_org_permission(organization_id, 'purchasing.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "po_items_select_member" on public.purchase_order_items;
create policy "po_items_select_member" on public.purchase_order_items
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "po_items_insert_authorized" on public.purchase_order_items;
create policy "po_items_insert_authorized" on public.purchase_order_items
  for insert to authenticated
  with check (private.has_org_permission(organization_id, 'purchasing.manage'));

drop policy if exists "goods_receipts_select_branch" on public.goods_receipts;
create policy "goods_receipts_select_branch" on public.goods_receipts
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "supplier_ledger_select_member" on public.supplier_ledger;
create policy "supplier_ledger_select_member" on public.supplier_ledger
  for select to authenticated
  using (private.is_org_member(organization_id));

-- 8. Atomic Goods Receiving RPC (partial/complete receive + damaged qty + stock receipt + supplier ledger)
create or replace function public.receive_purchase_order_items(
  p_purchase_order_id uuid,
  p_supplier_invoice_number text,
  p_notes text,
  p_lines jsonb
)
returns table (
  goods_receipt_id uuid,
  receipt_number text,
  new_po_status text,
  received_value numeric
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_po public.purchase_orders;
  v_supplier public.suppliers;
  v_receipt_id uuid;
  v_receipt_num text;
  v_line jsonb;
  v_po_item public.purchase_order_items;
  v_accept_qty numeric(14, 4);
  v_damage_qty numeric(14, 4);
  v_total_value numeric(12, 2) := 0.00;
  v_new_balance numeric(12, 2);
  v_unreceived_count integer;
  v_new_status text;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;

  select * into v_po from public.purchase_orders where id = p_purchase_order_id for update;
  if not found then raise exception 'Purchase order not found'; end if;

  if not private.has_branch_access(v_po.organization_id, v_po.branch_id)
     or not private.has_org_permission(v_po.organization_id, 'purchasing.manage') then
    raise exception 'Permission denied for receiving goods';
  end if;

  if v_po.status in ('received', 'cancelled') then
    raise exception 'Purchase order is already %', v_po.status;
  end if;

  select * into v_supplier from public.suppliers where id = v_po.supplier_id for update;

  v_receipt_num := 'GRN-' || v_po.po_number || '-' || to_char(now(), 'HH24MISS');

  insert into public.goods_receipts (
    organization_id, branch_id, purchase_order_id, supplier_id,
    receipt_number, supplier_invoice_number, notes, received_by
  )
  values (
    v_po.organization_id, v_po.branch_id, v_po.id, v_po.supplier_id,
    v_receipt_num, nullif(trim(coalesce(p_supplier_invoice_number, '')), ''),
    nullif(trim(coalesce(p_notes, '')), ''), v_user_id
  )
  returning id into v_receipt_id;

  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    select * into v_po_item
    from public.purchase_order_items
    where id = (v_line ->> 'poItemId')::uuid
      and purchase_order_id = v_po.id
    for update;

    if not found then continue; end if;

    v_accept_qty := coalesce((v_line ->> 'acceptedQuantity')::numeric(14, 4), 0);
    v_damage_qty := coalesce((v_line ->> 'damagedQuantity')::numeric(14, 4), 0);

    if v_accept_qty < 0 or v_damage_qty < 0 then
      raise exception 'Received and damaged quantities cannot be negative';
    end if;

    if v_accept_qty = 0 and v_damage_qty = 0 then continue; end if;

    if (v_po_item.received_quantity + v_po_item.damaged_quantity + v_accept_qty + v_damage_qty)
       > v_po_item.ordered_quantity then
      raise exception 'Receiving quantity exceeds ordered quantity for line %', v_po_item.id;
    end if;

    update public.purchase_order_items
    set
      received_quantity = received_quantity + v_accept_qty,
      damaged_quantity = damaged_quantity + v_damage_qty
    where id = v_po_item.id;

    if v_accept_qty > 0 then
      -- Link every stock increase directly to the goods_receipt source document
      perform public.record_stock_movement(
        v_po.branch_id,
        v_po_item.inventory_item_id,
        'receive',
        v_accept_qty,
        'Goods receipt ' || v_receipt_num || ' (PO ' || v_po.po_number || ')',
        'goods_receipt',
        v_receipt_id,
        null,
        v_po_item.unit_cost,
        null
      );

      update public.inventory_items
      set unit_cost = v_po_item.unit_cost
      where id = v_po_item.inventory_item_id;

      v_total_value := v_total_value + round(
        v_accept_qty * v_po_item.unit_cost * (1 + (v_po_item.tax_rate / 100.0)),
        2
      );
    end if;
  end loop;

  update public.goods_receipts
  set received_value = v_total_value
  where id = v_receipt_id;

  -- Reconcile supplier payable balance
  if v_total_value > 0 then
    v_new_balance := v_supplier.current_balance + v_total_value;
    update public.suppliers
    set current_balance = v_new_balance
    where id = v_supplier.id;

    insert into public.supplier_ledger (
      organization_id, branch_id, supplier_id, entry_type,
      amount_delta, balance_after, reference_type, reference_id, notes, actor_user_id
    )
    values (
      v_po.organization_id, v_po.branch_id, v_supplier.id, 'purchase',
      v_total_value, v_new_balance, 'goods_receipt', v_receipt_id,
      'Goods received: ' || v_receipt_num, v_user_id
    );
  end if;

  select count(*) into v_unreceived_count
  from public.purchase_order_items
  where purchase_order_id = v_po.id
    and (received_quantity + damaged_quantity) < ordered_quantity;

  v_new_status := case when v_unreceived_count = 0 then 'received' else 'partially_received' end;

  update public.purchase_orders
  set
    status = v_new_status,
    supplier_invoice_number = coalesce(nullif(trim(coalesce(p_supplier_invoice_number, '')), ''), supplier_invoice_number)
  where id = v_po.id;

  return query select v_receipt_id, v_receipt_num, v_new_status, v_total_value;
end;
$$;

-- 9. Atomic Supplier Ledger Entry RPC (payments, returns, adjustments)
create or replace function public.record_supplier_ledger_entry(
  p_supplier_id uuid,
  p_branch_id uuid,
  p_entry_type text,
  p_amount numeric,
  p_notes text
)
returns public.supplier_ledger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_supplier public.suppliers;
  v_delta numeric(12, 2);
  v_new_balance numeric(12, 2);
  v_entry public.supplier_ledger;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_entry_type not in ('payment', 'return', 'adjustment') then
    raise exception 'Invalid ledger entry type';
  end if;
  if p_amount = 0 then raise exception 'Amount cannot be zero'; end if;

  select * into v_supplier from public.suppliers where id = p_supplier_id for update;
  if not found then raise exception 'Supplier not found'; end if;

  if not private.has_org_permission(v_supplier.organization_id, 'purchasing.manage') then
    raise exception 'Permission denied';
  end if;

  v_delta := case
    when p_entry_type in ('payment', 'return') then -abs(p_amount)
    else p_amount
  end;

  v_new_balance := v_supplier.current_balance + v_delta;

  update public.suppliers
  set current_balance = v_new_balance
  where id = v_supplier.id;

  insert into public.supplier_ledger (
    organization_id, branch_id, supplier_id, entry_type,
    amount_delta, balance_after, notes, actor_user_id
  )
  values (
    v_supplier.organization_id, p_branch_id, v_supplier.id, p_entry_type,
    v_delta, v_new_balance, nullif(trim(coalesce(p_notes, '')), ''), v_user_id
  )
  returning * into v_entry;

  return v_entry;
end;
$$;

revoke all on function public.receive_purchase_order_items(uuid, text, text, jsonb) from public;
revoke all on function public.record_supplier_ledger_entry(uuid, uuid, text, numeric, text) from public;

grant execute on function public.receive_purchase_order_items(uuid, text, text, jsonb) to authenticated;
grant execute on function public.record_supplier_ledger_entry(uuid, uuid, text, numeric, text) to authenticated;
