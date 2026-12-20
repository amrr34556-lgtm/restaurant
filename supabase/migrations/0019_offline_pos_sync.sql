-- 0019_offline_pos_sync.sql
-- Designated single-computer POS device registry, sync acknowledgements, and conflict records.

create table if not exists public.pos_devices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  device_key text not null,
  device_name text not null,
  is_active boolean not null default true,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  constraint uq_pos_devices_org_key unique (organization_id, device_key)
);

create table if not exists public.offline_sync_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  device_key text not null,
  local_id text not null,
  idempotency_key text not null,
  entity_type text not null check (entity_type in ('order', 'payment')),
  server_entity_id uuid,
  status text not null default 'synced' check (status in ('synced', 'conflict', 'rejected')),
  conflict_reason text,
  payload_snapshot jsonb not null default '{}'::jsonb,
  synced_at timestamptz not null default now(),
  constraint uq_offline_sync_org_idem unique (organization_id, idempotency_key)
);

create index if not exists idx_offline_sync_branch on public.offline_sync_events (organization_id, branch_id, synced_at desc);

alter table public.pos_devices enable row level security;
alter table public.offline_sync_events enable row level security;

grant select, insert, update on public.pos_devices to authenticated;
grant select, insert on public.offline_sync_events to authenticated;

drop policy if exists "pos_devices_branch_access" on public.pos_devices;
create policy "pos_devices_branch_access" on public.pos_devices
  for all to authenticated
  using (private.has_branch_access(organization_id, branch_id))
  with check (private.has_branch_access(organization_id, branch_id));

drop policy if exists "offline_sync_branch_access" on public.offline_sync_events;
create policy "offline_sync_branch_access" on public.offline_sync_events
  for all to authenticated
  using (private.has_branch_access(organization_id, branch_id))
  with check (private.has_branch_access(organization_id, branch_id));
