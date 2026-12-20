import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  canTransitionExpenseStatus,
  computeFinancialSummary,
  expenseSchema,
} from '@/lib/validation/finance';

describe('Task 12 — Financial Summary Integrity & Expense Workflow', () => {
  it('separates gross sales, discounts, refunds, taxes, COGS, gross profit, and net profit estimate', () => {
    const summary = computeFinancialSummary({
      grossSales: '100000.00',
      discountsTotal: '5000.00',
      refundsTotal: '2000.00',
      taxesCollected: '14880.00', // Must NOT inflate netSales or netProfitEstimate
      cogsTotal: '35000.00',
      operatingExpenses: '28000.00',
    });

    expect(summary.netSales).toBe('93000.00');
    expect(summary.taxesCollected).toBe('14880.00');
    expect(summary.grossProfit).toBe('58000.00');
    expect(summary.netProfitEstimate).toBe('30000.00');
  });

  it('enforces valid expense approval workflow transitions', () => {
    expect(canTransitionExpenseStatus('draft', 'submitted')).toBe(true);
    expect(canTransitionExpenseStatus('submitted', 'approved')).toBe(true);
    expect(canTransitionExpenseStatus('submitted', 'rejected')).toBe(true);
    expect(canTransitionExpenseStatus('approved', 'paid')).toBe(true);

    expect(canTransitionExpenseStatus('draft', 'paid')).toBe(false);
    expect(canTransitionExpenseStatus('rejected', 'paid')).toBe(false);
    expect(canTransitionExpenseStatus('paid', 'rejected')).toBe(false);
  });

  it('validates expense schema', () => {
    expect(
      expenseSchema.safeParse({
        category: 'utilities',
        title: 'Electricity Bill — Dec',
        amount: 42500,
        expenseDate: '2026-12-20',
      }).success,
    ).toBe(true);

    expect(
      expenseSchema.safeParse({
        category: 'rent',
        title: 'A',
        amount: -100,
        expenseDate: 'invalid',
      }).success,
    ).toBe(false);
  });
});

describe('Task 12 — SQL migration 0014b approval permission & RLS invariants', () => {
  it('enforces finance.approve permission and branch-scoped RLS', () => {
    const sql = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase', 'migrations', '0014b_expenses_and_finance.sql'),
      'utf8',
    );

    expect(sql).toContain('alter table public.expenses enable row level security;');
    expect(sql).toContain('alter table public.financial_transactions enable row level security;');
    expect(sql).toContain("private.has_org_permission(v_exp.organization_id, 'finance.approve')");
    expect(sql).toContain('public.transition_expense_status');
    expect(sql).not.toContain('auth.role()');
  });
});
