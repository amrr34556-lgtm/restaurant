import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  applyCouponDiscount,
  checkLimitEntitlement,
  checkModuleEntitlement,
  evaluateSubscriptionAccess,
  type SubscriptionPlanEntitlements,
} from '@/lib/billing/entitlements';

const BASIC_PLAN: SubscriptionPlanEntitlements = {
  code: 'basic',
  name: 'Basic',
  monthlyPrice: '4500.00',
  annualPrice: '45000.00',
  currencyCode: 'PKR',
  maxBranches: 1,
  maxUsers: 5,
  maxPosDevices: 1,
  maxProducts: 200,
  storageLimitMb: 500,
  modules: {
    inventory: false,
    kds: false,
    reports: true,
    qr_menu: true,
    online_ordering: false,
  },
  supportLevel: 'email',
};

describe('Task 18 — Subscriptions, Billing & Plan Entitlements', () => {
  it('enforces active, grace_period, and read-only expired policies without deleting data', () => {
    const now = new Date('2026-04-10T00:00:00Z');

    const active = evaluateSubscriptionAccess(
      {
        status: 'active',
        billingCycle: 'monthly',
        currentPeriodEnd: '2026-05-01T00:00:00Z',
        gracePeriodEndsAt: null,
      },
      now,
    );
    expect(active.allowedWrites).toBe(true);
    expect(active.mode).toBe('full');

    const grace = evaluateSubscriptionAccess(
      {
        status: 'grace_period',
        billingCycle: 'monthly',
        currentPeriodEnd: '2026-04-05T00:00:00Z',
        gracePeriodEndsAt: '2026-04-15T00:00:00Z',
      },
      now,
    );
    expect(grace.allowedWrites).toBe(true);
    expect(grace.mode).toBe('grace');

    const expired = evaluateSubscriptionAccess(
      {
        status: 'expired',
        billingCycle: 'monthly',
        currentPeriodEnd: '2026-04-01T00:00:00Z',
        gracePeriodEndsAt: null,
      },
      now,
    );
    expect(expired.allowedWrites).toBe(false);
    expect(expired.mode).toBe('read_only');
    expect(expired.reason.toLowerCase()).toContain('no tenant data has been deleted');
  });

  it('enforces server-side module and resource limit entitlements', () => {
    const activeSub = {
      status: 'active' as const,
      billingCycle: 'monthly' as const,
      currentPeriodEnd: '2026-05-01T00:00:00Z',
      gracePeriodEndsAt: null,
    };
    const now = new Date('2026-04-10T00:00:00Z');

    expect(checkModuleEntitlement(BASIC_PLAN, activeSub, 'reports', now).entitled).toBe(true);
    expect(checkModuleEntitlement(BASIC_PLAN, activeSub, 'kds', now).entitled).toBe(false);

    expect(checkLimitEntitlement(BASIC_PLAN, 'branches', 0).allowed).toBe(true);
    expect(checkLimitEntitlement(BASIC_PLAN, 'branches', 1).allowed).toBe(false);
  });

  it('applies percentage and fixed coupons safely using decimal arithmetic', () => {
    const pct = applyCouponDiscount(
      '4500.00',
      {
        code: 'LAUNCH20',
        discountType: 'percent',
        discountValue: '20',
        isActive: true,
        validUntil: '2026-12-31T00:00:00Z',
        maxRedemptions: 100,
        redeemedCount: 5,
      },
      new Date('2026-04-10T00:00:00Z'),
    );
    expect(pct.applied).toBe(true);
    expect(pct.discountAmount).toBe('900.00');
    expect(pct.totalAmount).toBe('3600.00');

    const expired = applyCouponDiscount(
      '4500.00',
      {
        code: 'OLD',
        discountType: 'fixed',
        discountValue: '500',
        isActive: true,
        validUntil: '2025-01-01T00:00:00Z',
        maxRedemptions: null,
        redeemedCount: 0,
      },
      new Date('2026-04-10T00:00:00Z'),
    );
    expect(expired.applied).toBe(false);
    expect(expired.totalAmount).toBe('4500.00');
  });

  it('enforces pending-only client invoice inserts and RLS in 0020 migration', () => {
    const sql = fs.readFileSync(
      path.join(process.cwd(), 'supabase/migrations/0020_subscriptions_and_billing.sql'),
      'utf8',
    );
    expect(sql).toContain('alter table public.organization_subscriptions enable row level security');
    expect(sql).toContain('alter table public.billing_invoices enable row level security');
    expect(sql).toContain("and status = 'pending'");
  });
});
