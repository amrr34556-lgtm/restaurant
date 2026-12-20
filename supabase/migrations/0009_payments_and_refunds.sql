-- 0009_payments_and_refunds.sql
-- Immutable payment records, partial/split payments, traceable refunds, and order payment status.

-- 1. Seed payment & cash register permissions
insert into public.permissions (code, module, description) values
  ('payments.read', 'payments', 'View payments, refunds, and receipts'),
  ('payments.record', 'payments', 'Record full, partial, and split payments'),
  ('payments.refund', 'payments', 'Process full and partial refunds'),
  ('cash_register.manage', 'payments', 'Open/close cash register sessions and record cash movements')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code in ('payments.read', 'payments.record', 'payments.refund', 'cash_register.manage')
where r.organization_id is null and r.code in ('owner', 'admin', 'manager')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code in ('payments.read', 'payments.record', 'cash_register.manage')
where r.organization_id is null and r.code = 'cashier'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, 'payments.read'
from public.roles r
where r.organization_id is null and r.code = 'accountant'
on conflict do nothing;

-- 2. Extend orders with payment tracking and receipt number
alter table public.orders
  add column if not exists payment_status text not null default 'unpaid' check (
    payment_status in ('unpaid', 'partially_paid', 'paid', 'partially_refunded', 'refunded')
  ),
  add column if not exists paid_total numeric(12, 2) not null default 0.00 check (paid_total >= 0),
  add column if not exists refunded_total numeric(12, 2) not null default 0.00 check (refunded_total >= 0),
  add column if not exists receipt_number text;

create unique index if not exists uq_orders_branch_receipt_number
  on public.orders (branch_id, receipt_number)
  where receipt_number is not null;

-- 3. Immutable Payments Table
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete restrict,
  cash_session_id uuid,
  idempotency_key text not null,
  payment_method text not null check (
    payment_method in ('cash', 'card', 'bank_transfer', 'jazzcash', 'easypaisa', 'custom')
  ),
  custom_method_name text,
  verification_mode text not null default 'manual' check (
    verification_mode in ('manual', 'gateway_verified')
  ),
  amount numeric(12, 2) not null check (amount > 0),
  tendered_amount numeric(12, 2),
  change_amount numeric(12, 2) not null default 0.00 check (change_amount >= 0),
  reference_number text,
  status text not null default 'completed' check (status in ('completed', 'reversed')),
  recorded_by uuid references public.profiles(id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  constraint uq_payments_org_idempotency unique (organization_id, idempotency_key)
);

create index if not exists idx_payments_order on public.payments (order_id, created_at);
create index if not exists idx_payments_org_branch on public.payments (organization_id, branch_id, created_at desc);

-- Prevent silent edits to completed payment records
create or replace function private.prevent_payment_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Completed payment records cannot be deleted; issue a refund or reversal instead.';
  end if;
  if old.amount <> new.amount
     or old.payment_method <> new.payment_method
     or old.order_id <> new.order_id
     or old.verification_mode <> new.verification_mode then
    raise exception 'Completed payment financial fields are immutable; issue a refund or reversal instead.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_payments_immutable on public.payments;
create trigger trg_payments_immutable
  before update or delete on public.payments
  for each row execute function private.prevent_payment_mutation();

-- 4. Traceable Refunds Table
create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete restrict,
  payment_id uuid not null references public.payments(id) on delete restrict,
  cash_session_id uuid,
  idempotency_key text not null,
  amount numeric(12, 2) not null check (amount > 0),
  refund_method text not null check (
    refund_method in ('cash', 'card', 'bank_transfer', 'jazzcash', 'easypaisa', 'custom')
  ),
  reason text not null check (char_length(trim(reason)) >= 2),
  reference_number text,
  processed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint uq_refunds_org_idempotency unique (organization_id, idempotency_key)
);

create index if not exists idx_refunds_order on public.refunds (order_id, created_at);
create index if not exists idx_refunds_payment on public.refunds (payment_id);

-- 5. Enable RLS on payments & refunds
alter table public.payments enable row level security;
alter table public.refunds enable row level security;

grant select on public.payments to authenticated;
grant select on public.refunds to authenticated;

drop policy if exists "payments_select_branch" on public.payments;
create policy "payments_select_branch" on public.payments
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "refunds_select_branch" on public.refunds;
create policy "refunds_select_branch" on public.refunds
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));
