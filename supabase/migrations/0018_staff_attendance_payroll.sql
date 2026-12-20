-- 0018_staff_attendance_payroll.sql
-- Employee profiles (restricted salary access), shifts, attendance tracking, payroll periods & items, and RLS.

insert into public.permissions (code, module, description) values
  ('staff.read', 'staff', 'View branch employees, shifts, and attendance'),
  ('staff.manage', 'staff', 'Manage employees, shifts, and attendance corrections'),
  ('payroll.manage', 'payroll', 'View and process sensitive salary and payroll records')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code in ('staff.read', 'staff.manage', 'payroll.manage')
where r.organization_id is null and r.code in ('owner', 'admin')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, p.code
from public.roles r
join public.permissions p on p.code in ('staff.read', 'staff.manage')
where r.organization_id is null and r.code = 'manager'
on conflict do nothing;

insert into public.role_permissions (role_id, permission_code)
select r.id, 'payroll.manage'
from public.roles r
where r.organization_id is null and r.code = 'accountant'
on conflict do nothing;

create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  full_name text not null check (char_length(trim(full_name)) >= 2),
  phone text,
  address text,
  role_title text not null default 'Staff',
  employment_status text not null default 'active' check (
    employment_status in ('active', 'on_leave', 'terminated')
  ),
  joining_date date not null default current_date,
  salary_type text not null default 'monthly' check (salary_type in ('monthly', 'daily', 'hourly')),
  base_salary numeric(12, 2) not null default 0.00 check (base_salary >= 0),
  overtime_rate_per_hour numeric(12, 2) not null default 0.00 check (overtime_rate_per_hour >= 0),
  emergency_contact text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_employees_org_branch on public.employees (organization_id, branch_id);

drop trigger if exists trg_employees_updated_at on public.employees;
create trigger trg_employees_updated_at
  before update on public.employees
  for each row execute function private.set_updated_at();

create table if not exists public.staff_shifts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  shift_date date not null,
  start_time time not null,
  end_time time not null,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_staff_shifts_branch_date on public.staff_shifts (organization_id, branch_id, shift_date);

create table if not exists public.attendance_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  shift_id uuid references public.staff_shifts(id) on delete set null,
  work_date date not null default current_date,
  check_in_at timestamptz not null default now(),
  check_out_at timestamptz,
  late_minutes integer not null default 0 check (late_minutes >= 0),
  worked_minutes integer not null default 0 check (worked_minutes >= 0),
  status text not null default 'present' check (status in ('present', 'late', 'half_day', 'absent')),
  corrected_by uuid references public.profiles(id) on delete set null,
  correction_reason text,
  created_at timestamptz not null default now()
);

create index if not exists idx_attendance_branch_date on public.attendance_logs (organization_id, branch_id, work_date desc);

create table if not exists public.payroll_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  period_label text not null,
  period_start date not null,
  period_end date not null,
  status text not null default 'draft' check (status in ('draft', 'approved', 'paid')),
  total_net_pay numeric(12, 2) not null default 0.00 check (total_net_pay >= 0),
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_payroll_runs_updated_at on public.payroll_runs;
create trigger trg_payroll_runs_updated_at
  before update on public.payroll_runs
  for each row execute function private.set_updated_at();

create table if not exists public.payroll_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  payroll_run_id uuid not null references public.payroll_runs(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete restrict,
  base_salary numeric(12, 2) not null default 0.00,
  allowances numeric(12, 2) not null default 0.00,
  overtime_pay numeric(12, 2) not null default 0.00,
  advances numeric(12, 2) not null default 0.00,
  deductions numeric(12, 2) not null default 0.00,
  net_pay numeric(12, 2) not null default 0.00,
  notes text,
  created_at timestamptz not null default now(),
  constraint uq_payroll_items_run_emp unique (payroll_run_id, employee_id)
);

-- Enable strict RLS (salary & payroll strictly gated by payroll.manage!)
alter table public.employees enable row level security;
alter table public.staff_shifts enable row level security;
alter table public.attendance_logs enable row level security;
alter table public.payroll_runs enable row level security;
alter table public.payroll_items enable row level security;

grant select, insert, update on public.employees to authenticated;
grant select, insert, update, delete on public.staff_shifts to authenticated;
grant select, insert, update on public.attendance_logs to authenticated;
grant select, insert, update on public.payroll_runs to authenticated;
grant select, insert, update on public.payroll_items to authenticated;

drop policy if exists "employees_select_authorized" on public.employees;
create policy "employees_select_authorized" on public.employees
  for select to authenticated
  using (
    private.has_branch_access(organization_id, branch_id)
    and (
      private.has_org_permission(organization_id, 'staff.read')
      or private.has_org_permission(organization_id, 'payroll.manage')
    )
  );

drop policy if exists "employees_write_authorized" on public.employees;
create policy "employees_write_authorized" on public.employees
  for all to authenticated
  using (
    private.has_branch_access(organization_id, branch_id)
    and private.has_org_permission(organization_id, 'staff.manage')
  )
  with check (
    private.has_branch_access(organization_id, branch_id)
    and private.has_org_permission(organization_id, 'staff.manage')
  );

drop policy if exists "shifts_select_branch" on public.staff_shifts;
create policy "shifts_select_branch" on public.staff_shifts
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "shifts_write_authorized" on public.staff_shifts;
create policy "shifts_write_authorized" on public.staff_shifts
  for all to authenticated
  using (
    private.has_branch_access(organization_id, branch_id)
    and private.has_org_permission(organization_id, 'staff.manage')
  )
  with check (
    private.has_branch_access(organization_id, branch_id)
    and private.has_org_permission(organization_id, 'staff.manage')
  );

drop policy if exists "attendance_select_branch" on public.attendance_logs;
create policy "attendance_select_branch" on public.attendance_logs
  for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));

drop policy if exists "attendance_write_authorized" on public.attendance_logs;
create policy "attendance_write_authorized" on public.attendance_logs
  for all to authenticated
  using (
    private.has_branch_access(organization_id, branch_id)
    and private.has_org_permission(organization_id, 'staff.manage')
  )
  with check (
    private.has_branch_access(organization_id, branch_id)
    and private.has_org_permission(organization_id, 'staff.manage')
  );

-- Sensitive payroll tables strictly gated by payroll.manage
drop policy if exists "payroll_runs_restricted" on public.payroll_runs;
create policy "payroll_runs_restricted" on public.payroll_runs
  for all to authenticated
  using (
    private.has_branch_access(organization_id, branch_id)
    and private.has_org_permission(organization_id, 'payroll.manage')
  )
  with check (
    private.has_branch_access(organization_id, branch_id)
    and private.has_org_permission(organization_id, 'payroll.manage')
  );

drop policy if exists "payroll_items_restricted" on public.payroll_items;
create policy "payroll_items_restricted" on public.payroll_items
  for all to authenticated
  using (private.has_org_permission(organization_id, 'payroll.manage'))
  with check (private.has_org_permission(organization_id, 'payroll.manage'));
