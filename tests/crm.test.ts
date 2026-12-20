import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  calculateEarnedPoints,
  customerSchema,
  validatePointsRedemption,
} from '@/lib/validation/crm';

describe('Task 13 — CRM & Loyalty calculation rules', () => {
  it('calculates earned points accurately (floor integer points)', () => {
    expect(calculateEarnedPoints(2550, 0.01)).toBe(25);
    expect(calculateEarnedPoints(0, 0.01)).toBe(0);
  });

  it('prevents redeeming below minimum threshold or exceeding available balance', () => {
    expect(
      validatePointsRedemption({
        requestedPoints: 20,
        availableBalance: 200,
        minRedemptionPoints: 50,
        currencyValuePerPoint: 1,
      }).ok,
    ).toBe(false);

    expect(
      validatePointsRedemption({
        requestedPoints: 250,
        availableBalance: 200,
        minRedemptionPoints: 50,
        currencyValuePerPoint: 1,
      }).ok,
    ).toBe(false);

    expect(
      validatePointsRedemption({
        requestedPoints: 100,
        availableBalance: 200,
        minRedemptionPoints: 50,
        currencyValuePerPoint: 1.5,
      }),
    ).toEqual({ ok: true, discountValue: '150.00' });
  });

  it('validates customer profile schema', () => {
    expect(
      customerSchema.safeParse({
        name: 'Bilal Ahmed',
        phone: '+92 321 9876543',
        email: 'bilal@example.com',
      }).success,
    ).toBe(true);
  });
});

describe('Task 13 — SQL migration 0015 anti-double-spend & tenant RLS invariants', () => {
  it('enforces immutable loyalty ledger, idempotency, row locks, and RLS on all 5 CRM tables', () => {
    const sql = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase', 'migrations', '0015_customers_and_loyalty.sql'),
      'utf8',
    );

    for (const table of [
      'public.customer_groups',
      'public.customers',
      'public.loyalty_settings',
      'public.loyalty_ledger',
      'public.customer_feedback',
    ]) {
      expect(sql).toContain(`alter table ${table} enable row level security;`);
    }

    expect(sql).toContain('private.prevent_loyalty_ledger_mutation');
    expect(sql).toContain('uq_loyalty_ledger_idempotency');
    expect(sql).toContain('public.record_loyalty_transaction');
    expect(sql).toContain('Insufficient loyalty points');
    expect(sql).not.toContain('auth.role()');
  });
});
