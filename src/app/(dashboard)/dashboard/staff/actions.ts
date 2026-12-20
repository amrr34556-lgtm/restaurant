'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import {
  calculatePayrollNet,
  computeAttendanceMetrics,
  employeeSchema,
  payrollLineSchema,
  shiftSchema,
} from '@/lib/validation/staff';

export interface StaffActionState {
  error?: string;
  success?: string;
}

export async function createEmployeeAction(
  _prev: StaffActionState,
  formData: FormData,
): Promise<StaffActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'staff.manage',
    )
  ) {
    return { error: 'Permission denied.' };
  }

  const parsed = employeeSchema.safeParse({
    fullName: formData.get('fullName'),
    phone: formData.get('phone') ?? '',
    address: formData.get('address') ?? '',
    roleTitle: formData.get('roleTitle') || 'Staff',
    joiningDate: formData.get('joiningDate') || new Date().toISOString().slice(0, 10),
    salaryType: formData.get('salaryType') || 'monthly',
    baseSalary: formData.get('baseSalary') ?? 0,
    overtimeRatePerHour: formData.get('overtimeRatePerHour') ?? 0,
    emergencyContact: formData.get('emergencyContact') ?? '',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid employee details.' };
  }

  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from('employees').insert({
    organization_id: tenant.organization.id,
    branch_id: tenant.activeBranch.id,
    full_name: d.fullName,
    phone: d.phone || null,
    address: d.address || null,
    role_title: d.roleTitle,
    joining_date: d.joiningDate,
    salary_type: d.salaryType,
    base_salary: d.baseSalary.toFixed(2),
    overtime_rate_per_hour: d.overtimeRatePerHour.toFixed(2),
    emergency_contact: d.emergencyContact || null,
  });

  if (error) return { error: error.message };
  revalidatePath('/dashboard/staff');
  return { success: `Employee "${d.fullName}" added.` };
}

export async function createShiftAction(
  _prev: StaffActionState,
  formData: FormData,
): Promise<StaffActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };

  const parsed = shiftSchema.safeParse({
    employeeId: formData.get('employeeId'),
    shiftDate: formData.get('shiftDate'),
    startTime: formData.get('startTime'),
    endTime: formData.get('endTime'),
    notes: formData.get('notes') ?? '',
  });

  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid shift.' };

  const supabase = await createClient();
  const { error } = await supabase.from('staff_shifts').insert({
    organization_id: tenant.organization.id,
    branch_id: tenant.activeBranch.id,
    employee_id: parsed.data.employeeId,
    shift_date: parsed.data.shiftDate,
    start_time: parsed.data.startTime,
    end_time: parsed.data.endTime,
    notes: parsed.data.notes || null,
  });

  if (error) return { error: error.message };
  revalidatePath('/dashboard/staff');
  return { success: 'Shift scheduled.' };
}

export async function checkInEmployeeAction(employeeId: string): Promise<StaffActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };

  const supabase = await createClient();
  const { error } = await supabase.from('attendance_logs').insert({
    organization_id: tenant.organization.id,
    branch_id: tenant.activeBranch.id,
    employee_id: employeeId,
    work_date: new Date().toISOString().slice(0, 10),
    check_in_at: new Date().toISOString(),
    status: 'present',
  });

  if (error) return { error: error.message };
  revalidatePath('/dashboard/staff');
  return { success: 'Checked in.' };
}

export async function checkOutAttendanceAction(
  logId: string,
  checkInIso: string,
): Promise<StaffActionState> {
  const tenant = await requireTenantContext();
  const nowIso = new Date().toISOString();
  const metrics = computeAttendanceMetrics({ checkInIso, checkOutIso: nowIso });

  const supabase = await createClient();
  const { error } = await supabase
    .from('attendance_logs')
    .update({
      check_out_at: nowIso,
      worked_minutes: metrics.workedMinutes,
      status: metrics.status,
    })
    .eq('id', logId)
    .eq('organization_id', tenant.organization.id);

  if (error) return { error: error.message };
  revalidatePath('/dashboard/staff');
  return { success: `Checked out (${metrics.workedMinutes} mins logged).` };
}

export async function createPayrollRunAction(
  _prev: StaffActionState,
  formData: FormData,
): Promise<StaffActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'payroll.manage',
    )
  ) {
    return { error: 'Permission denied: payroll.manage is required for payroll.' };
  }

  const parsed = payrollLineSchema.safeParse({
    periodLabel: formData.get('periodLabel'),
    periodStart: formData.get('periodStart'),
    periodEnd: formData.get('periodEnd'),
    employeeId: formData.get('employeeId'),
    baseSalary: formData.get('baseSalary'),
    allowances: formData.get('allowances') ?? 0,
    overtimeHours: formData.get('overtimeHours') ?? 0,
    overtimeRate: formData.get('overtimeRate') ?? 0,
    advances: formData.get('advances') ?? 0,
    deductions: formData.get('deductions') ?? 0,
  });

  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Invalid payroll input.' };

  const d = parsed.data;
  const calc = calculatePayrollNet(d);
  const supabase = await createClient();

  const { data: run, error: runErr } = await supabase
    .from('payroll_runs')
    .insert({
      organization_id: tenant.organization.id,
      branch_id: tenant.activeBranch.id,
      period_label: d.periodLabel,
      period_start: d.periodStart,
      period_end: d.periodEnd,
      status: 'approved',
      total_net_pay: calc.netPay,
      approved_by: tenant.user.id,
      approved_at: new Date().toISOString(),
    })
    .select('id')
    .single();

  if (runErr || !run) return { error: runErr?.message ?? 'Failed to create payroll run.' };

  const { error: itemErr } = await supabase.from('payroll_items').insert({
    organization_id: tenant.organization.id,
    payroll_run_id: run.id,
    employee_id: d.employeeId,
    base_salary: d.baseSalary.toFixed(2),
    allowances: d.allowances.toFixed(2),
    overtime_pay: calc.overtimePay,
    advances: d.advances.toFixed(2),
    deductions: d.deductions.toFixed(2),
    net_pay: calc.netPay,
  });

  if (itemErr) return { error: itemErr.message };

  revalidatePath('/dashboard/staff');
  return { success: `Payroll "${d.periodLabel}" created (Net Pay: ${calc.netPay}).` };
}
