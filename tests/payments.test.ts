import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  cashMovementSchema,
  computeCashReconciliation,
  computeOrderPaymentStatus,
  recordPaymentSchema,
  recordRefundSchema,
} from '@/lib/validation/payments';

describe('Task 07 — Payment, Refund & Cash Reconciliation logic', () => {
  it('computes exact decimal cash reconciliation and variance', () => {
    const balanced = computeCashReconciliation({
      openingCash: '5000.00',
      cashIn: '1000.00',
      cashSales: '12450.50',
      cashOut: '800.00',
      cashRefunds: '450.50',
      closingCount: '17200.00',
    });
    expect(balanced.expectedCash).toBe('17200.00');
    expect(balanced.variance).toBe('0.00');

    const shortage = computeCashReconciliation({
      openingCash: '5000.00',
      cashIn: '0.00',
      cashSales: '2500.00',
      cashOut: '0.00',
      cashRefunds: '0.00',
      closingCount: '7450.00',
    });
    expect(shortage.expectedCash).toBe('7500.00');
    expect(shortage.variance).toBe('-50.00');
  });

  it('derives accurate order payment status for full, partial, split, and refunded orders', () => {
    expect(
      computeOrderPaymentStatus({ grandTotal: '1000.00', paidTotal: '0.00', refundedTotal: '0.00' }),
    ).toBe('unpaid');
    expect(
      computeOrderPaymentStatus({ grandTotal: '1000.00', paidTotal: '400.00', refundedTotal: '0.00' }),
    ).toBe('partially_paid');
    expect(
      computeOrderPaymentStatus({ grandTotal: '1000.00', paidTotal: '1000.00', refundedTotal: '0.00' }),
    ).toBe('paid');
    expect(
      computeOrderPaymentStatus({ grandTotal: '1000.00', paidTotal: '1000.00', refundedTotal: '250.00' }),
    ).toBe('partially_refunded');
    expect(
      computeOrderPaymentStatus({ grandTotal: '1000.00', paidTotal: '1000.00', refundedTotal: '1000.00' }),
    ).toBe('refunded');
  });

  it('validates payment, refund, and cash movement schemas', () => {
    expect(
      recordPaymentSchema.safeParse({
        orderId: '11111111-1111-4111-8111-111111111111',
        idempotencyKey: 'pay-12345678',
        paymentMethod: 'jazzcash',
        amount: 1200,
        referenceNumber: 'TID-998877',
      }).success,
    ).toBe(true);

    expect(
      recordRefundSchema.safeParse({
        paymentId: '11111111-1111-4111-8111-111111111111',
        orderId: '22222222-2222-4222-8222-222222222222',
        idempotencyKey: 'ref-12345678',
        amount: 500,
        refundMethod: 'cash',
        reason: 'Wrong item prepared',
      }).success,
    ).toBe(true);

    expect(
      cashMovementSchema.safeParse({
        cashSessionId: '11111111-1111-4111-8111-111111111111',
        movementType: 'cash_out',
        amount: 300,
        reason: 'Ice purchase',
      }).success,
    ).toBe(true);
  });
});

describe('Task 07 — SQL migrations 0009 & 0010 immutability and RLS invariants', () => {
  it('enforces payment immutability, verification_mode, single open session, and RLS', () => {
    const sql09 = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase', 'migrations', '0009_payments_and_refunds.sql'),
      'utf8',
    );
    const sql10 = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase', 'migrations', '0010_cash_sessions_and_movements.sql'),
      'utf8',
    );
    const combined = `${sql09}\n${sql10}`;

    for (const table of [
      'public.payments',
      'public.refunds',
      'public.cash_registers',
      'public.cash_sessions',
      'public.cash_movements',
    ]) {
      expect(combined).toContain(`alter table ${table} enable row level security;`);
    }

    expect(combined).toContain('private.prevent_payment_mutation');
    expect(combined).toContain("verification_mode in ('manual', 'gateway_verified')");
    expect(combined).toContain('uq_cash_sessions_one_open_per_register');
    expect(combined).toContain('public.record_order_payment');
    expect(combined).toContain('public.record_order_refund');
    expect(combined).toContain('public.close_cash_session');
    expect(combined).not.toContain('auth.role()');
  });
});
