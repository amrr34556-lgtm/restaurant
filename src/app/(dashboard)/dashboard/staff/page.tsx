import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import { Alert } from '@/components/ui/alert';
import {
  StaffManager,
  type AttendanceRow,
  type EmployeeRow,
  type PayrollRunRow,
  type ShiftRow,
} from '@/components/staff/staff-manager';

export const metadata: Metadata = {
  title: 'Staff, Attendance & Payroll',
};

export default async function StaffPage() {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return <Alert variant="error">No active branch selected.</Alert>;

  const subject = { isOwner: tenant.membership.is_owner, permissions: tenant.permissions };
  const canManageStaff = hasPermission(subject, 'staff.manage');
  const canManagePayroll = hasPermission(subject, 'payroll.manage');

  const supabase = await createClient();
  const orgId = tenant.organization.id;
  const branchId = tenant.activeBranch.id;

  const [empRes, shiftRes, attRes, payRes] = await Promise.all([
    supabase
      .from('employees')
      .select(
        'id, full_name, phone, role_title, employment_status, joining_date, salary_type, base_salary, overtime_rate_per_hour',
      )
      .eq('organization_id', orgId)
      .eq('branch_id', branchId)
      .order('full_name', { ascending: true })
      .returns<EmployeeRow[]>(),
    supabase
      .from('staff_shifts')
      .select('id, employee_id, shift_date, start_time, end_time, notes')
      .eq('organization_id', orgId)
      .eq('branch_id', branchId)
      .order('shift_date', { ascending: false })
      .limit(50)
      .returns<ShiftRow[]>(),
    supabase
      .from('attendance_logs')
      .select('id, employee_id, work_date, check_in_at, check_out_at, worked_minutes, status')
      .eq('organization_id', orgId)
      .eq('branch_id', branchId)
      .order('check_in_at', { ascending: false })
      .limit(50)
      .returns<AttendanceRow[]>(),
    canManagePayroll
      ? supabase
          .from('payroll_runs')
          .select('id, period_label, period_start, period_end, status, total_net_pay, created_at')
          .eq('organization_id', orgId)
          .eq('branch_id', branchId)
          .order('created_at', { ascending: false })
          .limit(20)
          .returns<PayrollRunRow[]>()
      : Promise.resolve({ data: [] as PayrollRunRow[] }),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Staff, Attendance, Shifts &amp; Payroll
        </h1>
        <p className="text-sm text-slate-600">
          Workforce management for{' '}
          <strong className="text-slate-900">
            {tenant.activeBranch.name} ({tenant.activeBranch.code})
          </strong>
          .
        </p>
      </div>

      <StaffManager
        employees={empRes.data ?? []}
        shifts={shiftRes.data ?? []}
        attendance={attRes.data ?? []}
        payrollRuns={payRes.data ?? []}
        currencySymbol={tenant.settings?.currency_symbol ?? 'Rs'}
        canManageStaff={canManageStaff}
        canManagePayroll={canManagePayroll}
      />
    </div>
  );
}
