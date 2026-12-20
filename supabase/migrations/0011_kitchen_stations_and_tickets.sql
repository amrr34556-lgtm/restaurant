-- 0011_kitchen_stations_and_tickets.sql
-- Kitchen stations, idempotent station-routed tickets, ticket items, immutable ticket history,
-- automatic POS->KDS routing triggers, KDS->POS status sync RPC, Realtime publication, and branch RLS.

-- 1. Kitchen Stations
create table if not exists public.kitchen_stations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  code text not null check (code ~ '^[a-z0-9_]{2,40}$'),
  name text not null check (char_length(trim(name)) >= 2),
  warning_minutes integer not null default 10 check (warning_minutes >= 1 and warning_minutes <= 180),
  critical_minutes integer not null default 20 check (critical_minutes >= warning_minutes and critical_minutes <= 360),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_kitchen_stations_branch_code unique (branch_id, code)
);

create index if not exists idx_kitchen_stations_org_branch on public.kitchen_stations (organization_id, branch_id, sort_order);

drop trigger if exists trg_kitchen_stations_updated_at on public.kitchen_stations;
create trigger trg_kitchen_stations_updated_at
  before update on public.kitchen_stations
  for each row execute function private.set_updated_at();

-- 2. Kitchen Tickets (unique per order_id + station_code for idempotent routing)
create table if not exists public.kitchen_tickets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  station_code text not null,
  ticket_number text not null,
  order_number text not null,
  order_source text not null default 'pos',
  order_type text not null,
  table_label text,
  priority text not null default 'normal' check (priority in ('normal', 'rush', 'vip')),
  status text not null default 'new' check (
    status in ('new', 'accepted', 'preparing', 'ready', 'served', 'cancelled')
  ),
  special_instructions text,
  accepted_at timestamptz,
  preparing_at timestamptz,
  ready_at timestamptz,
  served_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_kitchen_tickets_order_station unique (order_id, station_code)
);

create index if not exists idx_kitchen_tickets_branch_status on public.kitchen_tickets (organization_id, branch_id, status, created_at);
create index if not exists idx_kitchen_tickets_order on public.kitchen_tickets (order_id);

drop trigger if exists trg_kitchen_tickets_updated_at on public.kitchen_tickets;
create trigger trg_kitchen_tickets_updated_at
  before update on public.kitchen_tickets
  for each row execute function private.set_updated_at();

-- 3. Kitchen Ticket Items
create table if not exists public.kitchen_ticket_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  ticket_id uuid not null references public.kitchen_tickets(id) on delete cascade,
  order_item_id uuid not null references public.order_items(id) on delete cascade,
  product_name text not null,
  variant_name text,
  modifiers_snapshot jsonb not null default '[]'::jsonb,
  quantity numeric(10, 3) not null check (quantity > 0),
  notes text,
  status text not null default 'pending' check (status in ('pending', 'preparing', 'ready', 'cancelled')),
  created_at timestamptz not null default now(),
  constraint uq_kitchen_ticket_items_unique unique (ticket_id, order_item_id)
);

create index if not exists idx_kitchen_ticket_items_ticket on public.kitchen_ticket_items (ticket_id);

-- 4. Immutable Kitchen Ticket Event Audit Log
create table if not exists public.kitchen_ticket_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  ticket_id uuid not null references public.kitchen_tickets(id) on delete cascade,
  previous_status text,
  new_status text not null,
  actor_user_id uuid references public.profiles(id) on delete set null,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_kitchen_ticket_events_ticket on public.kitchen_ticket_events (ticket_id, created_at desc);

-- 5. Enable RLS on all KDS tables
alter table public.kitchen_stations enable row level security;
alter table public.kitchen_tickets enable row level security;
alter table public.kitchen_ticket_items enable row level security;
alter table public.kitchen_ticket_events enable row level security;

grant select, insert, update, delete on public.kitchen_stations to authenticated;
grant select on public.kitchen_tickets to authenticated;
grant select on public.kitchen_ticket_items to authenticated;
grant select on public.kitchen_ticket_events to authenticated;

drop policy if exists "kitchen_stations_select_branch" on public.kitchen_stations;
create policy "kitchen_stations_select_branch" on public.kitchen_stations
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "kitchen_stations_insert_authorized" on public.kitchen_stations;
create policy "kitchen_stations_insert_authorized" on public.kitchen_stations
  for insert to authenticated
  with check (
    private.has_org_permission(organization_id, 'kds.access')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "kitchen_stations_update_authorized" on public.kitchen_stations;
create policy "kitchen_stations_update_authorized" on public.kitchen_stations
  for update to authenticated
  using (
    private.has_org_permission(organization_id, 'kds.access')
    and private.has_branch_access(organization_id, branch_id)
  )
  with check (
    private.has_org_permission(organization_id, 'kds.access')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "kitchen_stations_delete_authorized" on public.kitchen_stations;
create policy "kitchen_stations_delete_authorized" on public.kitchen_stations
  for delete to authenticated
  using (
    private.has_org_permission(organization_id, 'kds.access')
    and private.has_branch_access(organization_id, branch_id)
  );

drop policy if exists "kitchen_tickets_select_branch" on public.kitchen_tickets;
create policy "kitchen_tickets_select_branch" on public.kitchen_tickets
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "kitchen_ticket_items_select_branch" on public.kitchen_ticket_items;
create policy "kitchen_ticket_items_select_branch" on public.kitchen_ticket_items
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "kitchen_ticket_events_select_branch" on public.kitchen_ticket_events;
create policy "kitchen_ticket_events_select_branch" on public.kitchen_ticket_events
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

-- 6. Idempotent Station Routing Function
create or replace function public.route_order_to_kitchen(p_order_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders;
  v_table_label text;
  v_station record;
  v_ticket_id uuid;
  v_created_count integer := 0;
begin
  select * into v_order from public.orders where id = p_order_id;
  if not found then return 0; end if;

  if v_order.status not in ('confirmed', 'preparing') then
    return 0;
  end if;

  if v_order.table_id is not null then
    select table_number into v_table_label from public.dining_tables where id = v_order.table_id;
  end if;

  for v_station in
    select distinct oi.preparation_station as station_code
    from public.order_items oi
    where oi.order_id = v_order.id
      and oi.preparation_station <> 'none'
  loop
    insert into public.kitchen_tickets (
      organization_id, branch_id, order_id, station_code,
      ticket_number, order_number, order_source, order_type,
      table_label, status, special_instructions
    )
    values (
      v_order.organization_id, v_order.branch_id, v_order.id, v_station.station_code,
      'KOT-' || v_order.order_number || '-' || upper(left(v_station.station_code, 3)),
      v_order.order_number, 'pos', v_order.order_type,
      v_table_label, 'new', v_order.notes
    )
    on conflict (order_id, station_code) do nothing
    returning id into v_ticket_id;

    if v_ticket_id is null then
      select id into v_ticket_id
      from public.kitchen_tickets
      where order_id = v_order.id and station_code = v_station.station_code;
    else
      v_created_count := v_created_count + 1;
      insert into public.kitchen_ticket_events (
        organization_id, branch_id, ticket_id, previous_status, new_status, actor_user_id, notes
      ) values (
        v_order.organization_id, v_order.branch_id, v_ticket_id, null, 'new', v_order.cashier_user_id, 'Auto-routed from POS'
      );
    end if;

    insert into public.kitchen_ticket_items (
      organization_id, branch_id, ticket_id, order_item_id,
      product_name, variant_name, modifiers_snapshot, quantity, notes
    )
    select
      oi.organization_id, oi.branch_id, v_ticket_id, oi.id,
      oi.product_name, oi.variant_name, oi.modifiers_snapshot, oi.quantity, oi.notes
    from public.order_items oi
    where oi.order_id = v_order.id
      and oi.preparation_station = v_station.station_code
    on conflict (ticket_id, order_item_id) do nothing;
  end loop;

  return v_created_count;
end;
$$;

-- Trigger on order_items insert & orders update to auto-route & auto-cancel tickets
create or replace function private.handle_order_kds_sync()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('confirmed', 'preparing') and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    perform public.route_order_to_kitchen(new.id);
  end if;

  if new.status = 'cancelled' and (tg_op = 'UPDATE' and old.status <> 'cancelled') then
    update public.kitchen_tickets
    set status = 'cancelled', cancelled_at = now()
    where order_id = new.id
      and status not in ('served', 'cancelled');

    update public.kitchen_ticket_items
    set status = 'cancelled'
    where ticket_id in (select id from public.kitchen_tickets where order_id = new.id);
  end if;

  return new;
end;
$$;

drop trigger if exists trg_orders_kds_sync on public.orders;
create trigger trg_orders_kds_sync
  after insert or update of status on public.orders
  for each row execute function private.handle_order_kds_sync();

create or replace function private.handle_order_item_kds_route()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.route_order_to_kitchen(new.order_id);
  return new;
end;
$$;

drop trigger if exists trg_order_items_kds_route on public.order_items;
create trigger trg_order_items_kds_route
  after insert on public.order_items
  for each row execute function private.handle_order_item_kds_route();

-- 7. Atomic KDS Ticket Transition RPC (syncs status back to POS orders!)
create or replace function public.transition_kitchen_ticket_status(
  p_ticket_id uuid,
  p_new_status text,
  p_priority text default null
)
returns public.kitchen_tickets
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_ticket public.kitchen_tickets;
  v_updated public.kitchen_tickets;
  v_total_active integer;
  v_ready_or_served integer;
  v_served_count integer;
begin
  if v_user_id is null then raise exception 'Authentication required'; end if;

  select * into v_ticket from public.kitchen_tickets where id = p_ticket_id for update;
  if not found then raise exception 'Kitchen ticket not found'; end if;

  if not private.has_branch_access(v_ticket.organization_id, v_ticket.branch_id)
     or not (
       private.has_org_permission(v_ticket.organization_id, 'kds.access')
       or private.has_org_permission(v_ticket.organization_id, 'orders.create')
     ) then
    raise exception 'Permission denied for kitchen display operations';
  end if;

  if v_ticket.status in ('served', 'cancelled') then
    raise exception 'Completed or cancelled tickets cannot be modified';
  end if;

  update public.kitchen_tickets
  set
    status = p_new_status,
    priority = coalesce(p_priority, priority),
    accepted_at = case when p_new_status = 'accepted' and accepted_at is null then now() else accepted_at end,
    preparing_at = case when p_new_status = 'preparing' and preparing_at is null then now() else preparing_at end,
    ready_at = case when p_new_status = 'ready' and ready_at is null then now() else ready_at end,
    served_at = case when p_new_status = 'served' and served_at is null then now() else served_at end,
    cancelled_at = case when p_new_status = 'cancelled' and cancelled_at is null then now() else cancelled_at end
  where id = p_ticket_id
  returning * into v_updated;

  -- Sync ticket item statuses
  update public.kitchen_ticket_items
  set status = case
    when p_new_status = 'preparing' then 'preparing'
    when p_new_status in ('ready', 'served') then 'ready'
    when p_new_status = 'cancelled' then 'cancelled'
    else status
  end
  where ticket_id = p_ticket_id;

  -- Record immutable KDS audit event
  insert into public.kitchen_ticket_events (
    organization_id, branch_id, ticket_id, previous_status, new_status, actor_user_id
  ) values (
    v_ticket.organization_id, v_ticket.branch_id, v_ticket.id, v_ticket.status, p_new_status, v_user_id
  );

  -- Sync aggregate kitchen status back to parent POS order
  select
    count(*) filter (where status <> 'cancelled'),
    count(*) filter (where status in ('ready', 'served')),
    count(*) filter (where status = 'served')
  into v_total_active, v_ready_or_served, v_served_count
  from public.kitchen_tickets
  where order_id = v_ticket.order_id;

  if p_new_status = 'preparing' then
    update public.orders
    set status = 'preparing'
    where id = v_ticket.order_id and status in ('pending', 'confirmed');
  elsif v_total_active > 0 and v_served_count = v_total_active then
    update public.orders
    set status = 'served'
    where id = v_ticket.order_id and status not in ('completed', 'cancelled');
  elsif v_total_active > 0 and v_ready_or_served = v_total_active then
    update public.orders
    set status = 'ready'
    where id = v_ticket.order_id and status not in ('served', 'completed', 'cancelled');
  end if;

  return v_updated;
end;
$$;

revoke all on function public.route_order_to_kitchen(uuid) from public;
revoke all on function public.transition_kitchen_ticket_status(uuid, text, text) from public;

grant execute on function public.route_order_to_kitchen(uuid) to authenticated;
grant execute on function public.transition_kitchen_ticket_status(uuid, text, text) to authenticated;

-- 8. Enable Supabase Realtime on kitchen_tickets if publication exists
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'kitchen_tickets'
    ) then
      alter publication supabase_realtime add table public.kitchen_tickets;
    end if;
  end if;
end $$;
