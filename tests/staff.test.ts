import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  calculatePayrollNet,
  computeAttendanceMetrics,
  employeeSchema,
} from '@/lib/validation/staff';

describe('Task 15 — Staff, Attendance & Payroll', () => {
  it('computes worked minutes and late arrival accurately', () => {
    const onTime = computeAttendanceMetrics({
      checkInIso: '2026-04-01T09:05:00Z',
      checkOutIso: '2026-04-01T17:05:00Z',
      scheduledStartIso: '2026-04-01T09:00:00Z',
    });
    expect(onTime.workedMinutes).toBe(480);
    expect(onTime.lateMinutes).toBe(5);
    expect(onTime.status).toBe('present');

    const late = computeAttendanceMetrics({
      checkInIso: '2026-04-01T09:25:00Z',
      checkOutIso: '2026-04-01T17:25:00Z',
      scheduledStartIso: '2026-04-01T09:00:00Z',
    });
    expect(late.lateMinutes).toBe(25);
    expect(late.status).toBe('late');
  });

  it('rejects checkout before checkin', () => {
    expect(() =>
      computeAttendanceMetrics({
        checkInIso: '2026-04-01T17:00:00Z',
        checkOutIso: '2026-04-01T09:00:00Z',
      }),
    ).toThrow();
  });

  it('calculates decimal-safe payroll net pay with overtime, allowances, advances, and deductions', () => {
    const result = calculatePayrollNet({
      baseSalary: '45000.00',
      allowances: '3500.50',
      overtimeHours: '4.5',
      overtimeRate: '400.00',
      advances: '5000.00',
      deductions: '1250.25',
    });
    expect(result.overtimePay).toBe('1800.00');
    expect(result.grossPay).toBe('50300.50');
    expect(result.totalDeductions).toBe('6250.25');
    expect(result.netPay).toBe('44050.25');
  });

  it('floors net pay at 0.00 when deductions exceed gross', () => {
    const result = calculatePayrollNet({
      baseSalary: '1000',
      allowances: '0',
      overtimeHours: '0',
      overtimeRate: '0',
      advances: '1500',
      deductions: '0',
    });
    expect(result.netPay).toBe('0.00');
  });

  it('validates employee input schema', () => {
    const parsed = employeeSchema.safeParse({
      fullName: 'Ali Hassan',
      roleTitle: 'Head Chef',
      joiningDate: '2026-01-15',
      salaryType: 'monthly',
      baseSalary: 65000,
    });
    expect(parsed.success).toBe(true);
  });

  it('enforces payroll.manage RLS restriction on payroll tables in 0018 migration', () => {
    const sql = fs.readFileSync(
      path.join(process.cwd(), 'supabase/migrations/0018_staff_attendance_payroll.sql'),
      'utf8',
    );
    expect(sql).toContain('alter table public.payroll_runs enable row level security');
    expect(sql).toContain('alter table public.payroll_items enable row level security');
    expect(sql).toContain("private.has_org_permission(organization_id, 'payroll.manage')");
  });
});
