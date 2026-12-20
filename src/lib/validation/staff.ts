import { z } from 'zod';
import {
  formatCents,
  parseDecimalScaled,
  roundScaledToCents,
} from '@/lib/pricing/engine';

export const employeeSchema = z.object({
  fullName: z.string().trim().min(2, 'Employee name is required').max(120),
  phone: z.string().trim().max(32).optional().or(z.literal('')),
  address: z.string().trim().max(300).optional().or(z.literal('')),
  roleTitle: z.string().trim().min(2).max(60).default('Staff'),
  joiningDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  salaryType: z.enum(['monthly', 'daily', 'hourly']).default('monthly'),
  baseSalary: z.coerce.number().min(0).max(99999999),
  overtimeRatePerHour: z.coerce.number().min(0).max(999999).default(0),
  emergencyContact: z.string().trim().max(120).optional().or(z.literal('')),
});

export const shiftSchema = z.object({
  employeeId: z.string().uuid('Select an employee'),
  shiftDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  notes: z.string().trim().max(250).optional().or(z.literal('')),
});

export const payrollLineSchema = z.object({
  periodLabel: z.string().trim().min(2).max(60),
  periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  employeeId: z.string().uuid(),
  baseSalary: z.coerce.number().min(0),
  allowances: z.coerce.number().min(0).default(0),
  overtimeHours: z.coerce.number().min(0).default(0),
  overtimeRate: z.coerce.number().min(0).default(0),
  advances: z.coerce.number().min(0).default(0),
  deductions: z.coerce.number().min(0).default(0),
});

export function computeAttendanceMetrics(input: {
  checkInIso: string;
  checkOutIso: string;
  scheduledStartIso?: string | null;
}): { workedMinutes: number; lateMinutes: number; status: 'present' | 'late' } {
  const inMs = new Date(input.checkInIso).getTime();
  const outMs = new Date(input.checkOutIso).getTime();
  if (Number.isNaN(inMs) || Number.isNaN(outMs) || outMs < inMs) {
    throw new Error('Check-out time must be after check-in time');
  }
  const workedMinutes = Math.round((outMs - inMs) / 60_000);
  let lateMinutes = 0;
  if (input.scheduledStartIso) {
    const schedMs = new Date(input.scheduledStartIso).getTime();
    if (!Number.isNaN(schedMs) && inMs > schedMs) {
      lateMinutes = Math.round((inMs - schedMs) / 60_000);
    }
  }
  return {
    workedMinutes,
    lateMinutes,
    status: lateMinutes > 10 ? 'late' : 'present',
  };
}

export function calculatePayrollNet(input: {
  baseSalary: string | number;
  allowances: string | number;
  overtimeHours: string | number;
  overtimeRate: string | number;
  advances: string | number;
  deductions: string | number;
}): { overtimePay: string; grossPay: string; totalDeductions: string; netPay: string } {
  const base = roundScaledToCents(parseDecimalScaled(input.baseSalary));
  const allow = roundScaledToCents(parseDecimalScaled(input.allowances));
  const otScaled =
    (parseDecimalScaled(input.overtimeHours) * parseDecimalScaled(input.overtimeRate)) /
    10_000n;
  const otCents = roundScaledToCents(otScaled);
  const adv = roundScaledToCents(parseDecimalScaled(input.advances));
  const ded = roundScaledToCents(parseDecimalScaled(input.deductions));

  const gross = base + allow + otCents;
  const totalDed = adv + ded;
  const net = gross - totalDed < 0n ? 0n : gross - totalDed;

  return {
    overtimePay: formatCents(otCents),
    grossPay: formatCents(gross),
    totalDeductions: formatCents(totalDed),
    netPay: formatCents(net),
  };
}
