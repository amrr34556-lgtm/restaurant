-- 0014b_expenses_and_finance.sql
-- Expenses with approval workflow, unified financial_transactions ledger, expense receipt storage, and RLS.

-- 1. Seed finance permissions
insert into public.permissions (code, module, description) values
  ('finance.read', 'finance', 'View expenses, cash flow, and financial summaries'),
  ('finance.manage', 'finance', 'Create/edit draft expenses and record payments'),
  ('finance.approve', 'finance', 'Approve or reject submitted expenses')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code in ('finance.read', 'finance.manage', 'finance.approve')
where r.organization_id is null and r.code in ('owner', 'admin')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code in ('finance.read', 'finance.manage')
where r.organization_id is null and r.code in ('manager', 'accountant')
on conflict do nothing;

-- 2. Expenses table
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  category text not null check (
    category in ('rent', 'utilities', 'salaries', 'maintenance', 'supplies', 'delivery', 'marketing', 'other')
  ),
  title text not null check (char_length(trim(title)) >= 2),
  description text,
  amount numeric(12, 2) not null check (amount > 0),
  expense_date date not null default current_date,
  status text not null default 'draft' check (
    status in ('draft', 'submitted', 'approved', 'rejected', 'paid')
  ),
  payment_method text check (
    payment_method is null or payment_method in ('cash', 'bank_transfer', 'card', 'jazzcash', 'easypaisa', 'other')
  ),
  receipt_url text,
  submitted_by uuid references public.profiles(id) on delete set null,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  paid_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_expenses_org_branch on public.expenses (organization_id, branch_id, expense_date desc);
create index if not exists idx_expenses_status on public.expenses (organization_id, status);

drop trigger if exists trg_expenses_updated_at on public.expenses;
create trigger trg_expenses_updated_at
  before update on public.expenses
  for each row execute function private.set_updated_at();

-- 3. Unified Financial Transactions Ledger (append-only)
create table if not exists public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  transaction_type text not null check (
    transaction_type in ('sale', 'payment', 'refund', 'purchase', 'supplier_payment', 'expense', 'cash_in', 'cash_out')
  ),
  direction text not null check (direction in ('inflow', 'outflow')),
  account_category text not null check (
    account_category in ('revenue', 'tax_collected', 'cogs', 'operating_expense', 'cash_flow', 'payable')
  ),
  amount numeric(12, 2) not null check (amount > 0),
  payment_method text,
  reference_type text,
  reference_id uuid,
  notes text,
  actor_user_id uuid references public.profiles(id) on delete set null,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_fin_tx_org_branch on public.financial_transactions (organization_id, branch_id, occurred_at desc);

-- 4. Enable RLS
alter table public.expenses enable row level security;
alter table public.financial_transactions enable row level security;

grant select, insert, update on public.expenses to authenticated;
grant select on public.financial_transactions to authenticated;

drop policy if exists "expenses_select_branch" on public.expenses;
create policy "expenses_select_branch" on public.expenses
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "expenses_insert_authorized" on public.expenses;
create policy "expenses_insert_authorized" on public.expenses
  for insert to authenticated
  with check (
    private.has_org_permission(organization_id, 'finance.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "expenses_update_draft_authorized" on public.expenses;
create policy "expenses_update_draft_authorized" on public.expenses
  for update to authenticated
  using (
    status = 'draft'
    and private.has_org_permission(organization_id, 'finance.manage')
    and private.has_branch_access(organization_id, branch_id)
  )
  with check (
    status = 'draft'
    and private.has_org_permission(organization_id, 'finance.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "fin_tx_select_branch" on public.financial_transactions;
create policy "fin_tx_select_branch" on public.financial_transactions
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

-- 5. Atomic Expense Approval & Payment Transition RPC
create or replace function public.transition_expense_status(
  p_expense_id uuid,
  p_next_status text,
  p_payment_method text default null,
  p_reason text default null
)
returns public.expenses
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_exp public.expenses;
  v_updated public.expenses;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;

  select * into v_exp from public.expenses where id = p_expense_id for update;
  if not found then raise exception 'Expense record not found'; end if;

  if not private.has_branch_access(v_exp.organization_id, v_exp.branch_id) then
    raise exception 'Branch access denied';
  end if;

  if p_next_status in ('approved', 'rejected') then
    if not private.has_org_permission(v_exp.organization_id, 'finance.approve') then
      raise exception 'Permission denied: finance.approve is required';
    end if;
    if v_exp.status <> 'submitted' then
      raise exception 'Only submitted expenses can be approved or rejected';
    end if;
  elsif p_next_status = 'submitted' then
    if not private.has_org_permission(v_exp.organization_id, 'finance.manage') then
      raise exception 'Permission denied';
    end if;
    if v_exp.status <> 'draft' then
      raise exception 'Only draft expenses can be submitted';
    end if;
  elsif p_next_status = 'paid' then
    if not private.has_org_permission(v_exp.organization_id, 'finance.manage') then
      raise exception 'Permission denied';
    end if;
    if v_exp.status <> 'approved' then
      raise exception 'Only approved expenses can be marked paid';
    end if;
  else
    raise exception 'Invalid target expense status';
  end if;

  update public.expenses
  set
    status = p_next_status,
    submitted_by = case when p_next_status = 'submitted' then v_user_id else submitted_by end,
    approved_by = case when p_next_status in ('approved', 'rejected') then v_user_id else approved_by end,
    approved_at = case when p_next_status = 'approved' then now() else approved_at end,
    rejection_reason = case when p_next_status = 'rejected' then nullif(trim(coalesce(p_reason, '')), '') else rejection_reason end,
    payment_method = case when p_next_status = 'paid' then coalesce(p_payment_method, 'cash') else payment_method end,
    paid_at = case when p_next_status = 'paid' then now() else paid_at end
  where id = p_expense_id
  returning * into v_updated;

  if p_next_status = 'paid' then
    insert into public.financial_transactions (
      organization_id, branch_id, transaction_type, direction,
      account_category, amount, payment_method,
      reference_type, reference_id, notes, actor_user_id
    )
    values (
      v_exp.organization_id, v_exp.branch_id, 'expense', 'outflow',
      'operating_expense', v_exp.amount, coalesce(p_payment_method, 'cash'),
      'expense', v_exp.id, v_exp.category || ': ' || v_exp.title, v_user_id
    );
  end if;

  return v_updated;
end;
$$;

revoke all on function public.transition_expense_status(uuid, text, text, text) from public;
grant execute on function public.transition_expense_status(uuid, text, text, text) to authenticated;
