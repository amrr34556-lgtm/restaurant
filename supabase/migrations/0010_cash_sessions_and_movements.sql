-- 0010_cash_sessions_and_movements.sql
-- Cash registers, cashier shift sessions, immutable cash movement ledger, and atomic payment/refund/reconciliation RPCs.

create table if not exists public.cash_registers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  code text not null check (code ~ '^[A-Z0-9_-]{2,20}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_cash_registers_branch_code unique (branch_id, code)
);

create index if not exists idx_cash_registers_org_branch on public.cash_registers (organization_id, branch_id);

drop trigger if exists trg_cash_registers_updated_at on public.cash_registers;
create trigger trg_cash_registers_updated_at
  before update on public.cash_registers
  for each row execute function private.set_updated_at();

create table if not exists public.cash_sessions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  register_id uuid not null references public.cash_registers(id) on delete restrict,
  opened_by uuid references public.profiles(id) on delete set null,
  closed_by uuid references public.profiles(id) on delete set null,
  status text not null default 'open' check (status in ('open', 'closed')),
  opening_cash numeric(12, 2) not null default 0.00 check (opening_cash >= 0),
  cash_in_total numeric(12, 2) not null default 0.00 check (cash_in_total >= 0),
  cash_out_total numeric(12, 2) not null default 0.00 check (cash_out_total >= 0),
  cash_sales_total numeric(12, 2) not null default 0.00 check (cash_sales_total >= 0),
  cash_refunds_total numeric(12, 2) not null default 0.00 check (cash_refunds_total >= 0),
  expected_cash numeric(12, 2) not null default 0.00,
  closing_counted_cash numeric(12, 2),
  cash_variance numeric(12, 2),
  notes text,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists uq_cash_sessions_one_open_per_register
  on public.cash_sessions (register_id)
  where status = 'open';
create index if not exists idx_cash_sessions_org_branch on public.cash_sessions (organization_id, branch_id, opened_at desc);

drop trigger if exists trg_cash_sessions_updated_at on public.cash_sessions;
create trigger trg_cash_sessions_updated_at
  before update on public.cash_sessions
  for each row execute function private.set_updated_at();

create table if not exists public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  cash_session_id uuid not null references public.cash_sessions(id) on delete restrict,
  movement_type text not null check (
    movement_type in ('opening', 'cash_in', 'cash_out', 'cash_sale', 'cash_refund')
  ),
  amount numeric(12, 2) not null check (amount >= 0),
  reference_type text,
  reference_id uuid,
  reason text,
  actor_user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_cash_movements_session on public.cash_movements (cash_session_id, created_at desc);

-- Link payments & refunds cash_session_id -> cash_sessions(id)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'fk_payments_cash_session') then
    alter table public.payments
      add constraint fk_payments_cash_session
      foreign key (cash_session_id) references public.cash_sessions(id) on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'fk_refunds_cash_session') then
    alter table public.refunds
      add constraint fk_refunds_cash_session
      foreign key (cash_session_id) references public.cash_sessions(id) on delete restrict;
  end if;
end $$;

-- Enable RLS on cash tables
alter table public.cash_registers enable row level security;
alter table public.cash_sessions enable row level security;
alter table public.cash_movements enable row level security;

grant select, insert, update on public.cash_registers to authenticated;
grant select on public.cash_sessions to authenticated;
grant select on public.cash_movements to authenticated;

drop policy if exists "cash_registers_select_branch" on public.cash_registers;
create policy "cash_registers_select_branch" on public.cash_registers
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "cash_registers_insert_authorized" on public.cash_registers;
create policy "cash_registers_insert_authorized" on public.cash_registers
  for insert to authenticated
  with check (
    private.has_org_permission(organization_id, 'cash_register.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "cash_registers_update_authorized" on public.cash_registers;
create policy "cash_registers_update_authorized" on public.cash_registers
  for update to authenticated
  using (
    private.has_org_permission(organization_id, 'cash_register.manage')
    and private.has_branch_access(organization_id, branch_id)
  )
  with check (
    private.has_org_permission(organization_id, 'cash_register.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "cash_sessions_select_branch" on public.cash_sessions;
create policy "cash_sessions_select_branch" on public.cash_sessions
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "cash_movements_select_branch" on public.cash_movements;
create policy "cash_movements_select_branch" on public.cash_movements
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

-- ============================================================================
-- Atomic Payment, Refund & Cash Session RPCs
-- ============================================================================

create or replace function public.open_cash_session(
  p_register_id uuid,
  p_opening_cash numeric,
  p_notes text default null
)
returns public.cash_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_reg public.cash_registers;
  v_session public.cash_sessions;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;

  select * into v_reg from public.cash_registers where id = p_register_id for update;
  if not found then raise exception 'Cash register not found'; end if;

  if not private.has_branch_access(v_reg.organization_id, v_reg.branch_id)
     or not private.has_org_permission(v_reg.organization_id, 'cash_register.manage') then
    raise exception 'Permission denied';
  end if;

  if p_opening_cash < 0 then raise exception 'Opening cash cannot be negative'; end if;

  insert into public.cash_sessions (
    organization_id, branch_id, register_id, opened_by,
    status, opening_cash, expected_cash, notes
  )
  values (
    v_reg.organization_id, v_reg.branch_id, v_reg.id, v_user_id,
    'open', p_opening_cash, p_opening_cash, nullif(trim(coalesce(p_notes, '')), '')
  )
  returning * into v_session;

  insert into public.cash_movements (
    organization_id, branch_id, cash_session_id, movement_type,
    amount, reason, actor_user_id
  )
  values (
    v_reg.organization_id, v_reg.branch_id, v_session.id, 'opening',
    p_opening_cash, 'Opening float', v_user_id
  );

  return v_session;
end;
$$;

create or replace function public.record_cash_movement(
  p_cash_session_id uuid,
  p_movement_type text,
  p_amount numeric,
  p_reason text
)
returns public.cash_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.cash_sessions;
  v_updated public.cash_sessions;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_movement_type not in ('cash_in', 'cash_out') then
    raise exception 'Invalid manual movement type';
  end if;
  if p_amount <= 0 then raise exception 'Amount must be greater than zero'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Reason is required'; end if;

  select * into v_session from public.cash_sessions where id = p_cash_session_id for update;
  if not found then raise exception 'Cash session not found'; end if;
  if v_session.status <> 'open' then raise exception 'Cash session is already closed'; end if;

  if not private.has_branch_access(v_session.organization_id, v_session.branch_id)
     or not private.has_org_permission(v_session.organization_id, 'cash_register.manage') then
    raise exception 'Permission denied';
  end if;

  insert into public.cash_movements (
    organization_id, branch_id, cash_session_id, movement_type,
    amount, reason, actor_user_id
  )
  values (
    v_session.organization_id, v_session.branch_id, v_session.id, p_movement_type,
    p_amount, trim(p_reason), v_user_id
  );

  update public.cash_sessions
  set
    cash_in_total = cash_in_total + case when p_movement_type = 'cash_in' then p_amount else 0 end,
    cash_out_total = cash_out_total + case when p_movement_type = 'cash_out' then p_amount else 0 end,
    expected_cash = opening_cash
      + (cash_in_total + case when p_movement_type = 'cash_in' then p_amount else 0 end)
      + cash_sales_total
      - (cash_out_total + case when p_movement_type = 'cash_out' then p_amount else 0 end)
      - cash_refunds_total
  where id = v_session.id
  returning * into v_updated;

  return v_updated;
end;
$$;

create or replace function public.close_cash_session(
  p_cash_session_id uuid,
  p_closing_counted_cash numeric,
  p_notes text default null
)
returns public.cash_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.cash_sessions;
  v_updated public.cash_sessions;
  v_expected numeric(12, 2);
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if p_closing_counted_cash < 0 then raise exception 'Closing count cannot be negative'; end if;

  select * into v_session from public.cash_sessions where id = p_cash_session_id for update;
  if not found then raise exception 'Cash session not found'; end if;
  if v_session.status <> 'open' then raise exception 'Cash session is already closed'; end if;

  if not private.has_branch_access(v_session.organization_id, v_session.branch_id)
     or not private.has_org_permission(v_session.organization_id, 'cash_register.manage') then
    raise exception 'Permission denied';
  end if;

  v_expected := v_session.opening_cash + v_session.cash_in_total + v_session.cash_sales_total
    - v_session.cash_out_total - v_session.cash_refunds_total;

  update public.cash_sessions
  set
    status = 'closed',
    closed_by = v_user_id,
    closed_at = now(),
    expected_cash = v_expected,
    closing_counted_cash = p_closing_counted_cash,
    cash_variance = p_closing_counted_cash - v_expected,
    notes = coalesce(nullif(trim(coalesce(p_notes, '')), ''), notes)
  where id = v_session.id
  returning * into v_updated;

  return v_updated;
end;
$$;

create or replace function public.record_order_payment(
  p_order_id uuid,
  p_idempotency_key text,
  p_payment_method text,
  p_custom_method_name text,
  p_verification_mode text,
  p_amount numeric,
  p_tendered_amount numeric,
  p_reference_number text,
  p_cash_session_id uuid,
  p_notes text
)
returns table (
  payment_id uuid,
  receipt_number text,
  order_payment_status text,
  already_existed boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_order public.orders;
  v_existing public.payments;
  v_remaining numeric(12, 2);
  v_applied numeric(12, 2);
  v_change numeric(12, 2);
  v_new_paid numeric(12, 2);
  v_new_status text;
  v_receipt text;
  v_payment_id uuid;
  v_session public.cash_sessions;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;

  if not private.has_branch_access(v_order.organization_id, v_order.branch_id)
     or not private.has_org_permission(v_order.organization_id, 'payments.record') then
    raise exception 'Permission denied';
  end if;

  -- Idempotency check
  select * into v_existing
  from public.payments
  where organization_id = v_order.organization_id
    and idempotency_key = p_idempotency_key
  limit 1;

  if found then
    return query select v_existing.id, v_order.receipt_number, v_order.payment_status, true;
    return;
  end if;

  if v_order.status = 'cancelled' then
    raise exception 'Cannot record payment for a cancelled order';
  end if;

  v_remaining := v_order.grand_total - v_order.paid_total;
  if v_remaining <= 0 then
    raise exception 'Order is already fully paid';
  end if;

  if p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero';
  end if;

  if p_amount > v_remaining then
    raise exception 'Payment amount (%) exceeds remaining order balance (%)', p_amount, v_remaining;
  end if;

  v_applied := p_amount;
  v_change := case
    when p_payment_method = 'cash' and p_tendered_amount is not null and p_tendered_amount > v_applied
      then p_tendered_amount - v_applied
    else 0.00
  end;

  -- Validate optional open cash session
  if p_cash_session_id is not null then
    select * into v_session
    from public.cash_sessions
    where id = p_cash_session_id
      and branch_id = v_order.branch_id
      and status = 'open'
    for update;
    if not found then
      raise exception 'Selected cash session is not open for this branch';
    end if;
  end if;

  insert into public.payments (
    organization_id, branch_id, order_id, cash_session_id, idempotency_key,
    payment_method, custom_method_name, verification_mode,
    amount, tendered_amount, change_amount, reference_number, recorded_by, notes
  )
  values (
    v_order.organization_id, v_order.branch_id, v_order.id, p_cash_session_id, p_idempotency_key,
    p_payment_method, nullif(trim(coalesce(p_custom_method_name, '')), ''), p_verification_mode,
    v_applied, p_tendered_amount, v_change, nullif(trim(coalesce(p_reference_number, '')), ''),
    v_user_id, nullif(trim(coalesce(p_notes, '')), '')
  )
  returning id into v_payment_id;

  v_new_paid := v_order.paid_total + v_applied;
  v_new_status := case when v_new_paid >= v_order.grand_total then 'paid' else 'partially_paid' end;
  v_receipt := coalesce(v_order.receipt_number, 'RCP-' || v_order.order_number);

  update public.orders
  set
    paid_total = v_new_paid,
    payment_status = v_new_status,
    receipt_number = v_receipt
  where id = v_order.id;

  -- Record cash sale movement when paid by cash into an open cash session
  if p_payment_method = 'cash' and p_cash_session_id is not null then
    insert into public.cash_movements (
      organization_id, branch_id, cash_session_id, movement_type,
      amount, reference_type, reference_id, reason, actor_user_id
    )
    values (
      v_order.organization_id, v_order.branch_id, p_cash_session_id, 'cash_sale',
      v_applied, 'payment', v_payment_id, 'Order ' || v_order.order_number, v_user_id
    );

    update public.cash_sessions
    set
      cash_sales_total = cash_sales_total + v_applied,
      expected_cash = opening_cash + cash_in_total + (cash_sales_total + v_applied)
        - cash_out_total - cash_refunds_total
    where id = p_cash_session_id;
  end if;

  insert into public.order_audit_logs (
    organization_id, branch_id, order_id, action, actor_user_id, metadata
  )
  values (
    v_order.organization_id, v_order.branch_id, v_order.id, 'payment_recorded', v_user_id,
    jsonb_build_object(
      'payment_id', v_payment_id,
      'method', p_payment_method,
      'verification_mode', p_verification_mode,
      'amount', v_applied
    )
  );

  return query select v_payment_id, v_receipt, v_new_status, false;
end;
$$;

create or replace function public.record_order_refund(
  p_payment_id uuid,
  p_idempotency_key text,
  p_amount numeric,
  p_refund_method text,
  p_reason text,
  p_reference_number text,
  p_cash_session_id uuid
)
returns table (
  refund_id uuid,
  order_payment_status text,
  already_existed boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_payment public.payments;
  v_order public.orders;
  v_existing public.refunds;
  v_already_refunded numeric(12, 2);
  v_new_order_refunded numeric(12, 2);
  v_new_status text;
  v_refund_id uuid;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Refund reason is required'; end if;

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then raise exception 'Payment record not found'; end if;

  select * into v_order from public.orders where id = v_payment.order_id for update;

  if not private.has_branch_access(v_order.organization_id, v_order.branch_id)
     or not private.has_org_permission(v_order.organization_id, 'payments.refund') then
    raise exception 'Permission denied: payments.refund is required';
  end if;

  select * into v_existing
  from public.refunds
  where organization_id = v_order.organization_id
    and idempotency_key = p_idempotency_key
  limit 1;

  if found then
    return query select v_existing.id, v_order.payment_status, true;
    return;
  end if;

  select coalesce(sum(amount), 0.00) into v_already_refunded
  from public.refunds
  where payment_id = v_payment.id;

  if p_amount <= 0 or (v_already_refunded + p_amount) > v_payment.amount then
    raise exception 'Refund amount exceeds refundable payment balance';
  end if;

  insert into public.refunds (
    organization_id, branch_id, order_id, payment_id, cash_session_id,
    idempotency_key, amount, refund_method, reason, reference_number, processed_by
  )
  values (
    v_order.organization_id, v_order.branch_id, v_order.id, v_payment.id, p_cash_session_id,
    p_idempotency_key, p_amount, p_refund_method, trim(p_reason),
    nullif(trim(coalesce(p_reference_number, '')), ''), v_user_id
  )
  returning id into v_refund_id;

  v_new_order_refunded := v_order.refunded_total + p_amount;
  v_new_status := case
    when v_new_order_refunded >= v_order.paid_total then 'refunded'
    else 'partially_refunded'
  end;

  update public.orders
  set refunded_total = v_new_order_refunded,
      payment_status = v_new_status
  where id = v_order.id;

  if p_refund_method = 'cash' and p_cash_session_id is not null then
    insert into public.cash_movements (
      organization_id, branch_id, cash_session_id, movement_type,
      amount, reference_type, reference_id, reason, actor_user_id
    )
    values (
      v_order.organization_id, v_order.branch_id, p_cash_session_id, 'cash_refund',
      p_amount, 'refund', v_refund_id, 'Refund: ' || trim(p_reason), v_user_id
    );

    update public.cash_sessions
    set
      cash_refunds_total = cash_refunds_total + p_amount,
      expected_cash = opening_cash + cash_in_total + cash_sales_total
        - cash_out_total - (cash_refunds_total + p_amount)
    where id = p_cash_session_id and status = 'open';
  end if;

  insert into public.order_audit_logs (
    organization_id, branch_id, order_id, action, actor_user_id, reason, metadata
  )
  values (
    v_order.organization_id, v_order.branch_id, v_order.id, 'refund_processed',
    v_user_id, trim(p_reason),
    jsonb_build_object('refund_id', v_refund_id, 'payment_id', v_payment.id, 'amount', p_amount)
  );

  return query select v_refund_id, v_new_status, false;
end;
$$;

revoke all on function public.open_cash_session(uuid, numeric, text) from public;
revoke all on function public.record_cash_movement(uuid, text, numeric, text) from public;
revoke all on function public.close_cash_session(uuid, numeric, text) from public;
revoke all on function public.record_order_payment(uuid, text, text, text, text, numeric, numeric, text, uuid, text) from public;
revoke all on function public.record_order_refund(uuid, text, numeric, text, text, text, uuid) from public;

grant execute on function public.open_cash_session(uuid, numeric, text) to authenticated;
grant execute on function public.record_cash_movement(uuid, text, numeric, text) to authenticated;
grant execute on function public.close_cash_session(uuid, numeric, text) to authenticated;
grant execute on function public.record_order_payment(uuid, text, text, text, text, numeric, numeric, text, uuid, text) to authenticated;
grant execute on function public.record_order_refund(uuid, text, numeric, text, text, text, uuid) to authenticated;
