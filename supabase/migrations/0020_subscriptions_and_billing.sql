-- 0020_subscriptions_and_billing.sql
-- SaaS subscription plans, entitlements, organization subscriptions, invoices, coupons, and RLS.

create table if not exists public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]{2,30}$'),
  name text not null,
  description text,
  monthly_price numeric(12, 2) not null default 0.00 check (monthly_price >= 0),
  annual_price numeric(12, 2) not null default 0.00 check (annual_price >= 0),
  currency_code text not null default 'PKR',
  max_branches integer not null default 1 check (max_branches >= 1),
  max_users integer not null default 5 check (max_users >= 1),
  max_pos_devices integer not null default 1 check (max_pos_devices >= 1),
  max_products integer not null default 200 check (max_products >= 1),
  storage_limit_mb integer not null default 500 check (storage_limit_mb >= 50),
  modules jsonb not null default '{
    "inventory": false,
    "kds": false,
    "reports": true,
    "qr_menu": false,
    "online_ordering": false
  }'::jsonb,
  support_level text not null default 'standard',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_subscription_plans_updated_at on public.subscription_plans;
create trigger trg_subscription_plans_updated_at
  before update on public.subscription_plans
  for each row execute function private.set_updated_at();

-- Seed baseline configurable SaaS plans (Basic, Professional, Business, Enterprise)
insert into public.subscription_plans (
  code, name, description, monthly_price, annual_price,
  max_branches, max_users, max_pos_devices, max_products, storage_limit_mb,
  modules, support_level, sort_order
) values
  (
    'basic', 'Basic', 'Single-branch POS & menu management for cafes and takeaways',
    4500.00, 45000.00, 1, 5, 1, 200, 500,
    '{"inventory": false, "kds": false, "reports": true, "qr_menu": true, "online_ordering": false}'::jsonb,
    'email', 1
  ),
  (
    'professional', 'Professional', 'Full restaurant POS, KDS, Inventory, Recipes, and QR Ordering',
    9500.00, 95000.00, 3, 20, 3, 1000, 2048,
    '{"inventory": true, "kds": true, "reports": true, "qr_menu": true, "online_ordering": true}'::jsonb,
    'priority', 2
  ),
  (
    'business', 'Business', 'Multi-branch restaurant operations, purchasing, payroll, and analytics',
    18500.00, 185000.00, 10, 75, 10, 5000, 10240,
    '{"inventory": true, "kds": true, "reports": true, "qr_menu": true, "online_ordering": true}'::jsonb,
    'dedicated', 3
  ),
  (
    'enterprise', 'Enterprise', 'Unlimited-scale chains with custom SLA and dedicated onboarding',
    35000.00, 350000.00, 100, 500, 100, 50000, 51200,
    '{"inventory": true, "kds": true, "reports": true, "qr_menu": true, "online_ordering": true}'::jsonb,
    '24x7_sla', 4
  )
on conflict (code) do nothing;

create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9_-]{3,30}$'),
  discount_type text not null check (discount_type in ('percent', 'fixed')),
  discount_value numeric(12, 2) not null check (discount_value > 0),
  max_redemptions integer,
  redeemed_count integer not null default 0,
  valid_until timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.organization_subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  plan_id uuid not null references public.subscription_plans(id) on delete restrict,
  billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly', 'annual')),
  status text not null default 'trialing' check (
    status in ('trialing', 'active', 'grace_period', 'suspended', 'cancelled', 'expired')
  ),
  trial_ends_at timestamptz,
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz not null default (now() + interval '14 days'),
  grace_period_ends_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_org_subs_updated_at on public.organization_subscriptions;
create trigger trg_org_subs_updated_at
  before update on public.organization_subscriptions
  for each row execute function private.set_updated_at();

create table if not exists public.billing_invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  subscription_id uuid references public.organization_subscriptions(id) on delete set null,
  invoice_number text not null unique,
  plan_code text not null,
  billing_cycle text not null,
  subtotal numeric(12, 2) not null check (subtotal >= 0),
  discount_amount numeric(12, 2) not null default 0.00 check (discount_amount >= 0),
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  currency_code text not null default 'PKR',
  status text not null default 'pending' check (status in ('pending', 'paid', 'void', 'refunded')),
  payment_verification_mode text not null default 'manual' check (
    payment_verification_mode in ('manual', 'gateway_verified')
  ),
  payment_reference text,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_billing_invoices_org on public.billing_invoices (organization_id, created_at desc);

alter table public.subscription_plans enable row level security;
alter table public.coupons enable row level security;
alter table public.organization_subscriptions enable row level security;
alter table public.billing_invoices enable row level security;

grant select on public.subscription_plans to authenticated;
grant select on public.coupons to authenticated;
grant select, insert, update on public.organization_subscriptions to authenticated;
grant select, insert on public.billing_invoices to authenticated;

drop policy if exists "plans_select_authenticated" on public.subscription_plans;
create policy "plans_select_authenticated" on public.subscription_plans
  for select to authenticated
  using (is_active = true);

drop policy if exists "coupons_select_active" on public.coupons;
create policy "coupons_select_active" on public.coupons
  for select to authenticated
  using (is_active = true);

drop policy if exists "org_subs_select_member" on public.organization_subscriptions;
create policy "org_subs_select_member" on public.organization_subscriptions
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "org_subs_manage_billing" on public.organization_subscriptions;
create policy "org_subs_manage_billing" on public.organization_subscriptions
  for all to authenticated
  using (private.has_org_permission(organization_id, 'billing.manage'))
  with check (private.has_org_permission(organization_id, 'billing.manage'));

drop policy if exists "billing_invoices_select_member" on public.billing_invoices;
create policy "billing_invoices_select_member" on public.billing_invoices
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "billing_invoices_insert_billing" on public.billing_invoices;
create policy "billing_invoices_insert_billing" on public.billing_invoices
  for insert to authenticated
  with check (
    private.has_org_permission(organization_id, 'billing.manage')
    and status = 'pending'
  );
