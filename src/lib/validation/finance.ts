import { z } from 'zod';
import {
  formatCents,
  parseDecimalScaled,
  roundScaledToCents,
} from '@/lib/pricing/engine';

export const EXPENSE_CATEGORY_VALUES = [
  'rent',
  'utilities',
  'salaries',
  'maintenance',
  'supplies',
  'delivery',
  'marketing',
  'other',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORY_VALUES)[number];

export const EXPENSE_STATUS_VALUES = [
  'draft',
  'submitted',
  'approved',
  'rejected',
  'paid',
] as const;

export type ExpenseStatus = (typeof EXPENSE_STATUS_VALUES)[number];

export const expenseSchema = z.object({
  category: z.enum(EXPENSE_CATEGORY_VALUES),
  title: z.string().trim().min(2, 'Expense title must be at least 2 characters').max(120),
  description: z.string().trim().max(400).optional().or(z.literal('')),
  amount: z.coerce.number().positive('Expense amount must be greater than zero'),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
});

const ALLOWED_EXPENSE_TRANSITIONS: Record<ExpenseStatus, readonly ExpenseStatus[]> = {
  draft: ['submitted'],
  submitted: ['approved', 'rejected'],
  approved: ['paid'],
  rejected: [],
  paid: [],
};

export function canTransitionExpenseStatus(
  from: ExpenseStatus,
  to: ExpenseStatus,
): boolean {
  return ALLOWED_EXPENSE_TRANSITIONS[from].includes(to);
}

export interface FinancialSummaryInput {
  grossSales: string | number;
  discountsTotal: string | number;
  refundsTotal: string | number;
  taxesCollected: string | number;
  cogsTotal: string | number;
  operatingExpenses: string | number;
}

export interface FinancialSummaryResult {
  grossSales: string;
  discountsTotal: string;
  refundsTotal: string;
  netSales: string;
  taxesCollected: string;
  cogsTotal: string;
  grossProfit: string;
  operatingExpenses: string;
  netProfitEstimate: string;
}

/**
 * Strictly separates Gross Sales, Discounts, Refunds, Net Sales, Taxes Collected,
 * COGS, Gross Profit, Operating Expenses, and Net Profit Estimate.
 * Taxes collected are NEVER counted as revenue or profit.
 */
export function computeFinancialSummary(
  input: FinancialSummaryInput,
): FinancialSummaryResult {
  const gross = roundScaledToCents(parseDecimalScaled(input.grossSales));
  const discounts = roundScaledToCents(parseDecimalScaled(input.discountsTotal));
  const refunds = roundScaledToCents(parseDecimalScaled(input.refundsTotal));
  const taxes = roundScaledToCents(parseDecimalScaled(input.taxesCollected));
  const cogs = roundScaledToCents(parseDecimalScaled(input.cogsTotal));
  const opex = roundScaledToCents(parseDecimalScaled(input.operatingExpenses));

  const netSales = gross - discounts - refunds;
  const grossProfit = netSales - cogs;
  const netProfitEstimate = grossProfit - opex;

  return {
    grossSales: formatCents(gross),
    discountsTotal: formatCents(discounts),
    refundsTotal: formatCents(refunds),
    netSales: formatCents(netSales),
    taxesCollected: formatCents(taxes),
    cogsTotal: formatCents(cogs),
    grossProfit: formatCents(grossProfit),
    operatingExpenses: formatCents(opex),
    netProfitEstimate: formatCents(netProfitEstimate),
  };
}
