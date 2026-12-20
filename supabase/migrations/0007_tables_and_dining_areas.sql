-- 0007_tables_and_dining_areas.sql
-- Dining areas, tables, floor layout, reservations, table event history, optimistic concurrency RPCs, and branch-scoped RLS.

-- 1. Seed table & reservation permissions
insert into public.permissions (code, module, description) values
  ('tables.read', 'tables', 'View dining areas, tables, and reservations'),
  ('tables.manage', 'tables', 'Create/edit tables, change table status, transfer, and merge tables'),
  ('reservations.manage', 'tables', 'Create and update table reservations')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code in ('tables.read', 'tables.manage', 'reservations.manage')
where r.organization_id is null and r.code in ('owner', 'admin', 'manager', 'waiter', 'cashier')
on conflict do nothing;

-- 2. Dining Areas / Floor Sections
create table if not exists public.dining_areas (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  floor_level text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_dining_areas_branch_name unique (branch_id, name)
);

create index if not exists idx_dining_areas_org_branch on public.dining_areas (organization_id, branch_id, sort_order);

drop trigger if exists trg_dining_areas_updated_at on public.dining_areas;
create trigger trg_dining_areas_updated_at
  before update on public.dining_areas
  for each row execute function private.set_updated_at();

-- 3. Dining Tables
create table if not exists public.dining_tables (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  dining_area_id uuid references public.dining_areas(id) on delete set null,
  table_number text not null check (char_length(trim(table_number)) >= 1),
  label text,
  capacity smallint not null default 4 check (capacity >= 1 and capacity <= 100),
  status text not null default 'available' check (
    status in ('available', 'occupied', 'reserved', 'cleaning', 'unavailable')
  ),
  assigned_waiter_id uuid references public.profiles(id) on delete set null,
  merged_into_table_id uuid references public.dining_tables(id) on delete set null,
  active_order_id uuid,
  pos_x integer not null default 0,
  pos_y integer not null default 0,
  shape text not null default 'square' check (shape in ('square', 'round', 'rectangle')),
  version integer not null default 1 check (version >= 1),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_dining_tables_branch_number unique (branch_id, table_number)
);

create index if not exists idx_dining_tables_org_branch on public.dining_tables (organization_id, branch_id, status);
create index if not exists idx_dining_tables_area on public.dining_tables (dining_area_id);
create index if not exists idx_dining_tables_waiter on public.dining_tables (assigned_waiter_id);
create unique index if not exists uq_dining_tables_active_order
  on public.dining_tables (active_order_id)
  where active_order_id is not null;

drop trigger if exists trg_dining_tables_updated_at on public.dining_tables;
create trigger trg_dining_tables_updated_at
  before update on public.dining_tables
  for each row execute function private.set_updated_at();

-- 4. Table Reservations
create table if not exists public.table_reservations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  table_id uuid references public.dining_tables(id) on delete set null,
  customer_name text not null check (char_length(trim(customer_name)) >= 2),
  customer_phone text not null check (char_length(trim(customer_phone)) >= 6),
  customer_email text,
  party_size smallint not null check (party_size >= 1 and party_size <= 100),
  reserved_for timestamptz not null,
  duration_minutes integer not null default 90 check (duration_minutes >= 15 and duration_minutes <= 480),
  status text not null default 'confirmed' check (
    status in ('pending', 'confirmed', 'seated', 'completed', 'cancelled', 'no_show')
  ),
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_reservations_org_branch_time on public.table_reservations (organization_id, branch_id, reserved_for);
create index if not exists idx_reservations_table on public.table_reservations (table_id);

drop trigger if exists trg_table_reservations_updated_at on public.table_reservations;
create trigger trg_table_reservations_updated_at
  before update on public.table_reservations
  for each row execute function private.set_updated_at();

-- 5. Immutable Table Event History
create table if not exists public.table_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  table_id uuid not null references public.dining_tables(id) on delete cascade,
  event_type text not null check (
    event_type in (
      'opened',
      'released',
      'transferred',
      'merged',
      'unmerged',
      'split_bill',
      'waiter_assigned',
      'status_changed',
      'reservation_seated'
    )
  ),
  previous_status text,
  new_status text,
  related_table_id uuid references public.dining_tables(id) on delete set null,
  actor_user_id uuid references public.profiles(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_table_events_org_branch on public.table_events (organization_id, branch_id, created_at desc);
create index if not exists idx_table_events_table on public.table_events (table_id, created_at desc);

-- 6. Enable RLS on all 4 tables (strict branch + tenant isolation)
alter table public.dining_areas enable row level security;
alter table public.dining_tables enable row level security;
alter table public.table_reservations enable row level security;
alter table public.table_events enable row level security;

grant select, insert, update, delete on public.dining_areas to authenticated;
grant select, insert, update, delete on public.dining_tables to authenticated;
grant select, insert, update, delete on public.table_reservations to authenticated;
grant select, insert on public.table_events to authenticated;

-- Dining areas policies
drop policy if exists "dining_areas_select_branch" on public.dining_areas;
create policy "dining_areas_select_branch" on public.dining_areas
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "dining_areas_insert_authorized" on public.dining_areas;
create policy "dining_areas_insert_authorized" on public.dining_areas
  for insert to authenticated
  with check (
    private.has_org_permission(organization_id, 'tables.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "dining_areas_update_authorized" on public.dining_areas;
create policy "dining_areas_update_authorized" on public.dining_areas
  for update to authenticated
  using (
    private.has_org_permission(organization_id, 'tables.manage')
    and private.has_branch_access(organization_id, branch_id)
  )
  with check (
    private.has_org_permission(organization_id, 'tables.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "dining_areas_delete_authorized" on public.dining_areas;
create policy "dining_areas_delete_authorized" on public.dining_areas
  for delete to authenticated
  using (
    private.has_org_permission(organization_id, 'tables.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

-- Dining tables policies
drop policy if exists "dining_tables_select_branch" on public.dining_tables;
create policy "dining_tables_select_branch" on public.dining_tables
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "dining_tables_insert_authorized" on public.dining_tables;
create policy "dining_tables_insert_authorized" on public.dining_tables
  for insert to authenticated
  with check (
    private.has_org_permission(organization_id, 'tables.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "dining_tables_update_authorized" on public.dining_tables;
create policy "dining_tables_update_authorized" on public.dining_tables
  for update to authenticated
  using (
    private.has_org_permission(organization_id, 'tables.manage')
    and private.has_branch_access(organization_id, branch_id)
  )
  with check (
    private.has_org_permission(organization_id, 'tables.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "dining_tables_delete_authorized" on public.dining_tables;
create policy "dining_tables_delete_authorized" on public.dining_tables
  for delete to authenticated
  using (
    private.has_org_permission(organization_id, 'tables.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

-- Reservations policies
drop policy if exists "reservations_select_branch" on public.table_reservations;
create policy "reservations_select_branch" on public.table_reservations
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "reservations_insert_authorized" on public.table_reservations;
create policy "reservations_insert_authorized" on public.table_reservations
  for insert to authenticated
  with check (
    private.has_org_permission(organization_id, 'reservations.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "reservations_update_authorized" on public.table_reservations;
create policy "reservations_update_authorized" on public.table_reservations
  for update to authenticated
  using (
    private.has_org_permission(organization_id, 'reservations.manage')
    and private.has_branch_access(organization_id, branch_id)
  )
  with check (
    private.has_org_permission(organization_id, 'reservations.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "reservations_delete_authorized" on public.table_reservations;
create policy "reservations_delete_authorized" on public.table_reservations
  for delete to authenticated
  using (
    private.has_org_permission(organization_id, 'reservations.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

-- Table events policies (append-only audit log)
drop policy if exists "table_events_select_branch" on public.table_events;
create policy "table_events_select_branch" on public.table_events
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "table_events_insert_authorized" on public.table_events;
create policy "table_events_insert_authorized" on public.table_events
  for insert to authenticated
  with check (
    private.has_org_permission(organization_id, 'tables.manage')
    and private.has_branch_access(organization_id, branch_id)
  );

-- 7. Concurrency-Protected Atomic Table RPCs

create or replace function public.transition_table_status(
  p_table_id uuid,
  p_expected_version integer,
  p_new_status text,
  p_event_type text,
  p_waiter_id uuid default null,
  p_notes text default null
)
returns public.dining_tables
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_table public.dining_tables;
  v_updated public.dining_tables;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select * into v_table
  from public.dining_tables
  where id = p_table_id
  for update;

  if not found then
    raise exception 'Table not found';
  end if;

  if not private.has_branch_access(v_table.organization_id, v_table.branch_id)
     or not private.has_org_permission(v_table.organization_id, 'tables.manage') then
    raise exception 'Permission denied for this branch or table';
  end if;

  if v_table.version <> p_expected_version then
    raise exception 'Concurrent update detected: table state changed by another user. Please refresh.';
  end if;

  if p_event_type = 'opened' and v_table.status = 'occupied' then
    raise exception 'Table is already occupied';
  end if;

  update public.dining_tables
  set
    status = p_new_status,
    assigned_waiter_id = case
      when p_new_status in ('available', 'cleaning', 'unavailable') then null
      when p_waiter_id is not null then p_waiter_id
      else assigned_waiter_id
    end,
    merged_into_table_id = case
      when p_new_status in ('available', 'cleaning', 'unavailable') then null
      else merged_into_table_id
    end,
    version = version + 1
  where id = p_table_id
  returning * into v_updated;

  insert into public.table_events (
    organization_id,
    branch_id,
    table_id,
    event_type,
    previous_status,
    new_status,
    actor_user_id,
    metadata
  )
  values (
    v_table.organization_id,
    v_table.branch_id,
    v_table.id,
    p_event_type,
    v_table.status,
    p_new_status,
    v_user_id,
    jsonb_build_object('notes', coalesce(p_notes, ''), 'waiter_id', p_waiter_id)
  );

  return v_updated;
end;
$$;

create or replace function public.transfer_table_session(
  p_source_table_id uuid,
  p_target_table_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_source public.dining_tables;
  v_target public.dining_tables;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_source_table_id = p_target_table_id then
    raise exception 'Source and target tables must be different';
  end if;

  -- Lock both rows in deterministic UUID order to prevent deadlocks
  perform 1 from public.dining_tables
  where id in (p_source_table_id, p_target_table_id)
  order by id
  for update;

  select * into v_source from public.dining_tables where id = p_source_table_id;
  select * into v_target from public.dining_tables where id = p_target_table_id;

  if v_source.id is null or v_target.id is null then
    raise exception 'Source or target table not found';
  end if;

  if v_source.organization_id <> v_target.organization_id or v_source.branch_id <> v_target.branch_id then
    raise exception 'Tables must belong to the same branch';
  end if;

  if not private.has_branch_access(v_source.organization_id, v_source.branch_id)
     or not private.has_org_permission(v_source.organization_id, 'tables.manage') then
    raise exception 'Permission denied';
  end if;

  if v_source.status <> 'occupied' then
    raise exception 'Only occupied tables can be transferred';
  end if;

  if v_target.status <> 'available' then
    raise exception 'Target table must be available';
  end if;

  update public.dining_tables
  set
    status = 'occupied',
    assigned_waiter_id = v_source.assigned_waiter_id,
    active_order_id = v_source.active_order_id,
    version = version + 1
  where id = v_target.id;

  update public.dining_tables
  set
    status = 'cleaning',
    assigned_waiter_id = null,
    active_order_id = null,
    merged_into_table_id = null,
    version = version + 1
  where id = v_source.id;

  insert into public.table_events (
    organization_id, branch_id, table_id, event_type,
    previous_status, new_status, related_table_id, actor_user_id
  ) values (
    v_source.organization_id, v_source.branch_id, v_source.id, 'transferred',
    v_source.status, 'cleaning', v_target.id, v_user_id
  );
end;
$$;

create or replace function public.merge_tables_session(
  p_primary_table_id uuid,
  p_secondary_table_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_primary public.dining_tables;
  v_secondary public.dining_tables;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_primary_table_id = p_secondary_table_id then
    raise exception 'Cannot merge a table with itself';
  end if;

  perform 1 from public.dining_tables
  where id in (p_primary_table_id, p_secondary_table_id)
  order by id
  for update;

  select * into v_primary from public.dining_tables where id = p_primary_table_id;
  select * into v_secondary from public.dining_tables where id = p_secondary_table_id;

  if v_primary.id is null or v_secondary.id is null then
    raise exception 'Primary or secondary table not found';
  end if;

  if v_primary.organization_id <> v_secondary.organization_id or v_primary.branch_id <> v_secondary.branch_id then
    raise exception 'Tables must belong to the same branch';
  end if;

  if not private.has_branch_access(v_primary.organization_id, v_primary.branch_id)
     or not private.has_org_permission(v_primary.organization_id, 'tables.manage') then
    raise exception 'Permission denied';
  end if;

  if v_primary.status <> 'occupied' then
    raise exception 'Primary table must be occupied before merging another table into it';
  end if;

  if v_secondary.status <> 'available' then
    raise exception 'Secondary table must be available to merge';
  end if;

  update public.dining_tables
  set
    status = 'occupied',
    merged_into_table_id = v_primary.id,
    assigned_waiter_id = v_primary.assigned_waiter_id,
    version = version + 1
  where id = v_secondary.id;

  insert into public.table_events (
    organization_id, branch_id, table_id, event_type,
    previous_status, new_status, related_table_id, actor_user_id
  ) values (
    v_secondary.organization_id, v_secondary.branch_id, v_secondary.id, 'merged',
    v_secondary.status, 'occupied', v_primary.id, v_user_id
  );
end;
$$;

revoke all on function public.transition_table_status(uuid, integer, text, text, uuid, text) from public;
revoke all on function public.transfer_table_session(uuid, uuid) from public;
revoke all on function public.merge_tables_session(uuid, uuid) from public;

grant execute on function public.transition_table_status(uuid, integer, text, text, uuid, text) to authenticated;
grant execute on function public.transfer_table_session(uuid, uuid) to authenticated;
grant execute on function public.merge_tables_session(uuid, uuid) to authenticated;
