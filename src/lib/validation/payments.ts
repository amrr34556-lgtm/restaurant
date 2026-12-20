import { z } from 'zod';
import {
  formatCents,
  parseDecimalScaled,
  roundScaledToCents,
} from '@/lib/pricing/engine';

export const PAYMENT_METHOD_VALUES = [
  'cash',
  'card',
  'bank_transfer',
  'jazzcash',
  'easypaisa',
  'custom',
] as const;

export type PaymentMethod = (typeof PAYMENT_METHOD_VALUES)[number];

export const PAYMENT_METHOD_OPTIONS: Array<{
  value: PaymentMethod;
  label: string;
  manualNote?: string;
}> = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card (POS Terminal — Manual)' },
  { value: 'bank_transfer', label: 'Bank Transfer (Manual)' },
  {
    value: 'jazzcash',
    label: 'JazzCash (Manual Record)',
    manualNote: 'Recorded manually by cashier; not automated gateway-verified.',
  },
  {
    value: 'easypaisa',
    label: 'Easypaisa (Manual Record)',
    manualNote: 'Recorded manually by cashier; not automated gateway-verified.',
  },
  { value: 'custom', label: 'Custom Method' },
];

export const recordPaymentSchema = z.object({
  orderId: z.string().uuid(),
  idempotencyKey: z.string().trim().min(8).max(120),
  paymentMethod: z.enum(PAYMENT_METHOD_VALUES),
  customMethodName: z.string().trim().max(60).optional().or(z.literal('')),
  amount: z.coerce.number().positive('Payment amount must be greater than zero'),
  tenderedAmount: z.union([z.literal(''), z.null(), z.coerce.number().min(0)]).optional(),
  referenceNumber: z.string().trim().max(100).optional().or(z.literal('')),
  cashSessionId: z.string().uuid().optional().or(z.literal('')),
  notes: z.string().trim().max(300).optional().or(z.literal('')),
});

export const recordRefundSchema = z.object({
  paymentId: z.string().uuid(),
  orderId: z.string().uuid(),
  idempotencyKey: z.string().trim().min(8).max(120),
  amount: z.coerce.number().positive('Refund amount must be greater than zero'),
  refundMethod: z.enum(PAYMENT_METHOD_VALUES),
  reason: z.string().trim().min(2, 'Refund reason is required').max(300),
  referenceNumber: z.string().trim().max(100).optional().or(z.literal('')),
  cashSessionId: z.string().uuid().optional().or(z.literal('')),
});

export const createRegisterSchema = z.object({
  name: z.string().trim().min(2, 'Register name is required').max(80),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{2,20}$/, 'Code must be 2–20 uppercase letters/digits'),
});

export const openCashSessionSchema = z.object({
  registerId: z.string().uuid('Select a cash register'),
  openingCash: z.coerce.number().min(0, 'Opening cash cannot be negative'),
  notes: z.string().trim().max(300).optional().or(z.literal('')),
});

export const cashMovementSchema = z.object({
  cashSessionId: z.string().uuid(),
  movementType: z.enum(['cash_in', 'cash_out']),
  amount: z.coerce.number().positive('Amount must be greater than zero'),
  reason: z.string().trim().min(2, 'Reason is required').max(200),
});

export const closeCashSessionSchema = z.object({
  cashSessionId: z.string().uuid(),
  closingCountedCash: z.coerce.number().min(0, 'Closing count cannot be negative'),
  notes: z.string().trim().max(300).optional().or(z.literal('')),
});

export function computeCashReconciliation(input: {
  openingCash: string | number;
  cashIn: string | number;
  cashSales: string | number;
  cashOut: string | number;
  cashRefunds: string | number;
  closingCount?: string | number | null;
}): {
  expectedCash: string;
  variance: string | null;
} {
  const opening = roundScaledToCents(parseDecimalScaled(input.openingCash));
  const cIn = roundScaledToCents(parseDecimalScaled(input.cashIn));
  const sales = roundScaledToCents(parseDecimalScaled(input.cashSales));
  const cOut = roundScaledToCents(parseDecimalScaled(input.cashOut));
  const refunds = roundScaledToCents(parseDecimalScaled(input.cashRefunds));

  const expected = opening + cIn + sales - cOut - refunds;

  if (input.closingCount === undefined || input.closingCount === null) {
    return { expectedCash: formatCents(expected), variance: null };
  }

  const counted = roundScaledToCents(parseDecimalScaled(input.closingCount));
  return {
    expectedCash: formatCents(expected),
    variance: formatCents(counted - expected),
  };
}

export function computeOrderPaymentStatus(input: {
  grandTotal: string | number;
  paidTotal: string | number;
  refundedTotal: string | number;
}): 'unpaid' | 'partially_paid' | 'paid' | 'partially_refunded' | 'refunded' {
  const grand = roundScaledToCents(parseDecimalScaled(input.grandTotal));
  const paid = roundScaledToCents(parseDecimalScaled(input.paidTotal));
  const refunded = roundScaledToCents(parseDecimalScaled(input.refundedTotal));

  if (refunded > 0n) {
    return refunded >= paid ? 'refunded' : 'partially_refunded';
  }
  if (paid <= 0n) return 'unpaid';
  return paid >= grand ? 'paid' : 'partially_paid';
}
