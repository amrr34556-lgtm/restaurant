-- 0015_customers_and_loyalty.sql
-- Customer profiles, customer groups, loyalty rules, immutable loyalty ledger (anti-double-spend),
-- customer feedback, guest checkout compatibility, and strict tenant RLS.

-- 1. Seed CRM permissions
insert into public.permissions (code, module, description) values
  ('crm.read', 'crm', 'View customer profiles, order history, and loyalty balances'),
  ('crm.manage', 'crm', 'Create/update customers, loyalty rules, points adjustments, and feedback')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code in ('crm.read', 'crm.manage')
where r.organization_id is null and r.code in ('owner', 'admin', 'manager', 'cashier')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, 'crm.read'
from public.roles r
where r.organization_id is null and r.code = 'waiter'
on conflict do nothing;

-- 2. Customer Groups
create table if not exists public.customer_groups (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  description text,
  default_discount_percent numeric(5, 2) not null default 0.00 check (default_discount_percent >= 0 and default_discount_percent <= 100),
  created_at timestamptz not null default now(),
  constraint uq_customer_groups_org_name unique (organization_id, name)
);

-- 3. Customers
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  group_id uuid references public.customer_groups(id) on delete set null,
  name text not null check (char_length(trim(name)) >= 2),
  phone text,
  email text,
  addresses jsonb not null default '[]'::jsonb,
  preferences text,
  notes text,
  status text not null default 'active' check (status in ('active', 'inactive', 'blocked')),
  loyalty_points_balance integer not null default 0 check (loyalty_points_balance >= 0),
  total_orders_count integer not null default 0 check (total_orders_count >= 0),
  total_spent numeric(12, 2) not null default 0.00 check (total_spent >= 0),
  registered_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_customers_org_name on public.customers (organization_id, name);
create unique index if not exists uq_customers_org_phone
  on public.customers (organization_id, phone)
  where phone is not null and phone <> '';

drop trigger if exists trg_customers_updated_at on public.customers;
create trigger trg_customers_updated_at
  before update on public.customers
  for each row execute function private.set_updated_at();

-- Link optional customer_id on orders (nullable for guest/walk-in checkout)
alter table public.orders
  add column if not exists customer_id uuid references public.customers(id) on delete set null;
create index if not exists idx_orders_customer on public.orders (customer_id);

-- 4. Loyalty Settings
create table if not exists public.loyalty_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  is_enabled boolean not null default false,
  points_per_currency_unit numeric(10, 4) not null default 0.0100 check (points_per_currency_unit >= 0),
  currency_value_per_point numeric(10, 4) not null default 1.0000 check (currency_value_per_point >= 0),
  min_redemption_points integer not null default 50 check (min_redemption_points >= 0),
  points_expiry_days integer check (points_expiry_days is null or points_expiry_days >= 1),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_loyalty_settings_updated_at on public.loyalty_settings;
create trigger trg_loyalty_settings_updated_at
  before update on public.loyalty_settings
  for each row execute function private.set_updated_at();

-- 5. Immutable Loyalty Ledger (prevents double-spend & silent balance edits)
create table if not exists public.loyalty_ledger (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  customer_id uuid not null references public.customers(id) on delete restrict,
  order_id uuid references public.orders(id) on delete set null,
  transaction_type text not null check (transaction_type in ('earn', 'redeem', 'adjust', 'expire')),
  points_delta integer not null check (points_delta <> 0),
  balance_after integer not null check (balance_after >= 0),
  idempotency_key text,
  reason text,
  expires_at timestamptz,
  actor_user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_loyalty_ledger_customer on public.loyalty_ledger (customer_id, created_at desc);
create unique index if not exists uq_loyalty_ledger_idempotency
  on public.loyalty_ledger (organization_id, idempotency_key)
  where idempotency_key is not null;

create or replace function private.prevent_loyalty_ledger_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Loyalty ledger entries are immutable; record an adjustment transaction instead.';
end;
$$;

drop trigger if exists trg_loyalty_ledger_immutable on public.loyalty_ledger;
create trigger trg_loyalty_ledger_immutable
  before update or delete on public.loyalty_ledger
  for each row execute function private.prevent_loyalty_ledger_mutation();

-- 6. Customer Feedback
create table if not exists public.customer_feedback (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  customer_id uuid references public.customers(id) on delete set null,
  order_id uuid references public.orders(id) on delete set null,
  rating smallint not null check (rating >= 1 and rating <= 5),
  comment text,
  created_at timestamptz not null default now()
);

create index if not exists idx_customer_feedback_org on public.customer_feedback (organization_id, created_at desc);

-- 7. Enable RLS on all CRM & Loyalty tables
alter table public.customer_groups enable row level security;
alter table public.customers enable row level security;
alter table public.loyalty_settings enable row level security;
alter table public.loyalty_ledger enable row level security;
alter table public.customer_feedback enable row level security;

grant select, insert, update, delete on public.customer_groups to authenticated;
grant select, insert, update on public.customers to authenticated;
grant select, insert, update on public.loyalty_settings to authenticated;
grant select on public.loyalty_ledger to authenticated;
grant select, insert on public.customer_feedback to authenticated;

drop policy if exists "customer_groups_select_member" on public.customer_groups;
create policy "customer_groups_select_member" on public.customer_groups
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "customer_groups_write_authorized" on public.customer_groups;
create policy "customer_groups_write_authorized" on public.customer_groups
  for all to authenticated
  using (private.has_org_permission(organization_id, 'crm.manage'))
  with check (private.has_org_permission(organization_id, 'crm.manage'));

drop policy if exists "customers_select_member" on public.customers;
create policy "customers_select_member" on public.customers
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "customers_insert_authorized" on public.customers;
create policy "customers_insert_authorized" on public.customers
  for insert to authenticated
  with check (private.has_org_permission(organization_id, 'crm.manage'));

drop policy if exists "customers_update_authorized" on public.customers;
create policy "customers_update_authorized" on public.customers
  for update to authenticated
  using (private.has_org_permission(organization_id, 'crm.manage'))
  with check (private.has_org_permission(organization_id, 'crm.manage'));

drop policy if exists "loyalty_settings_select_member" on public.loyalty_settings;
create policy "loyalty_settings_select_member" on public.loyalty_settings
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "loyalty_settings_write_authorized" on public.loyalty_settings;
create policy "loyalty_settings_write_authorized" on public.loyalty_settings
  for all to authenticated
  using (private.has_org_permission(organization_id, 'crm.manage'))
  with check (private.has_org_permission(organization_id, 'crm.manage'));

drop policy if exists "loyalty_ledger_select_member" on public.loyalty_ledger;
create policy "loyalty_ledger_select_member" on public.loyalty_ledger
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "customer_feedback_select_member" on public.customer_feedback;
create policy "customer_feedback_select_member" on public.customer_feedback
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "customer_feedback_insert_member" on public.customer_feedback;
create policy "customer_feedback_insert_member" on public.customer_feedback
  for insert to authenticated
  with check (private.is_org_member(organization_id));

-- 8. Atomic Anti-Double-Spend Loyalty Transaction RPC
create or replace function public.record_loyalty_transaction(
  p_customer_id uuid,
  p_branch_id uuid,
  p_transaction_type text,
  p_points_delta integer,
  p_reason text,
  p_idempotency_key text default null,
  p_order_id uuid default null
)
returns table (
  ledger_id uuid,
  balance_after integer,
  already_existed boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_cust public.customers;
  v_existing public.loyalty_ledger;
  v_new_balance integer;
  v_ledger_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_points_delta = 0 then raise exception 'Points delta cannot be zero'; end if;

  select * into v_cust from public.customers where id = p_customer_id for update;
  if not found then raise exception 'Customer not found'; end if;

  if not private.has_org_permission(v_cust.organization_id, 'crm.manage') then
    raise exception 'Permission denied';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing
    from public.loyalty_ledger
    where organization_id = v_cust.organization_id
      and idempotency_key = p_idempotency_key
    limit 1;
    if found then
      return query select v_existing.id, v_existing.balance_after, true;
      return;
    end if;
  end if;

  v_new_balance := v_cust.loyalty_points_balance + p_points_delta;
  if v_new_balance < 0 then
    raise exception 'Insufficient loyalty points: available %, requested change %',
      v_cust.loyalty_points_balance, p_points_delta;
  end if;

  update public.customers
  set loyalty_points_balance = v_new_balance
  where id = v_cust.id;

  insert into public.loyalty_ledger (
    organization_id, branch_id, customer_id, order_id,
    transaction_type, points_delta, balance_after,
    idempotency_key, reason, actor_user_id
  )
  values (
    v_cust.organization_id, p_branch_id, v_cust.id, p_order_id,
    p_transaction_type, p_points_delta, v_new_balance,
    p_idempotency_key, nullif(trim(coalesce(p_reason, '')), ''), v_user_id
  )
  returning id into v_ledger_id;

  return query select v_ledger_id, v_new_balance, false;
end;
$$;

revoke all on function public.record_loyalty_transaction(uuid, uuid, text, integer, text, text, uuid) from public;
grant execute on function public.record_loyalty_transaction(uuid, uuid, text, integer, text, text, uuid) to authenticated;
