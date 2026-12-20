-- 0023_notifications_and_integrations.sql
-- In-app notifications, delivery logs, provider integration configs, and signed webhook endpoints.

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid references public.branches(id) on delete set null,
  category text not null check (
    category in (
      'low_stock',
      'new_order',
      'kitchen_delay',
      'subscription_expiry',
      'failed_sync',
      'payment_status',
      'system_alert'
    )
  ),
  severity text not null default 'info' check (severity in ('info', 'warning', 'critical')),
  title text not null,
  message text not null,
  is_read boolean not null default false,
  read_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  notification_id uuid references public.notifications(id) on delete set null,
  channel text not null check (channel in ('in_app', 'email', 'sms', 'whatsapp', 'webhook')),
  recipient text not null,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  idempotency_key text not null,
  retry_count integer not null default 0,
  error_message text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  constraint uq_notif_delivery_org_idem unique (organization_id, idempotency_key)
);

create table if not exists public.integration_configs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  provider_type text not null check (
    provider_type in (
      'email',
      'sms',
      'whatsapp',
      'order_payment',
      'billing_payment',
      'webhook',
      'printer',
      'accounting_export'
    )
  ),
  provider_name text not null,
  is_enabled boolean not null default false,
  config_public jsonb not null default '{}'::jsonb,
  last_status text not null default 'unconfigured',
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_integration_org_type unique (organization_id, provider_type)
);

drop trigger if exists trg_integration_configs_updated_at on public.integration_configs;
create trigger trg_integration_configs_updated_at
  before update on public.integration_configs
  for each row execute function private.set_updated_at();

create table if not exists public.webhook_endpoints (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  url text not null,
  subscribed_events text[] not null default array['order.completed'],
  signing_secret_hint text not null default 'configured-server-side',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_org on public.notifications (organization_id, is_read, created_at desc);
create index if not exists idx_notif_deliveries_org on public.notification_deliveries (organization_id, created_at desc);

alter table public.notifications enable row level security;
alter table public.notification_deliveries enable row level security;
alter table public.integration_configs enable row level security;
alter table public.webhook_endpoints enable row level security;

grant select, insert, update on public.notifications to authenticated;
grant select, insert, update on public.notification_deliveries to authenticated;
grant select, insert, update on public.integration_configs to authenticated;
grant select, insert, update, delete on public.webhook_endpoints to authenticated;

drop policy if exists "notifications_org_member" on public.notifications;
create policy "notifications_org_member" on public.notifications
  for all to authenticated
  using (private.is_org_member(organization_id))
  with check (private.is_org_member(organization_id));

drop policy if exists "notif_deliveries_org_member" on public.notification_deliveries;
create policy "notif_deliveries_org_member" on public.notification_deliveries
  for all to authenticated
  using (private.is_org_member(organization_id))
  with check (private.is_org_member(organization_id));

drop policy if exists "integration_configs_select_member" on public.integration_configs;
create policy "integration_configs_select_member" on public.integration_configs
  for select to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists "integration_configs_manage" on public.integration_configs;
create policy "integration_configs_manage" on public.integration_configs
  for all to authenticated
  using (private.has_org_permission(organization_id, 'settings.manage'))
  with check (private.has_org_permission(organization_id, 'settings.manage'));

drop policy if exists "webhook_endpoints_manage" on public.webhook_endpoints;
create policy "webhook_endpoints_manage" on public.webhook_endpoints
  for all to authenticated
  using (private.has_org_permission(organization_id, 'settings.manage'))
  with check (private.has_org_permission(organization_id, 'settings.manage'));
