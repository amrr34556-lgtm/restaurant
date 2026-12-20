import { z } from 'zod';
import {
  formatCents,
  parseDecimalScaled,
  roundScaledToCents,
} from '@/lib/pricing/engine';

export type ModuleFeatureKey =
  | 'inventory'
  | 'kds'
  | 'reports'
  | 'qr_menu'
  | 'online_ordering';

export type SubscriptionStatus =
  | 'trialing'
  | 'active'
  | 'grace_period'
  | 'suspended'
  | 'cancelled'
  | 'expired';

export interface SubscriptionPlanEntitlements {
  code: string;
  name: string;
  monthlyPrice: string;
  annualPrice: string;
  currencyCode: string;
  maxBranches: number;
  maxUsers: number;
  maxPosDevices: number;
  maxProducts: number;
  storageLimitMb: number;
  modules: Record<ModuleFeatureKey, boolean>;
  supportLevel: string;
}

export interface OrganizationSubscriptionState {
  status: SubscriptionStatus;
  billingCycle: 'monthly' | 'annual';
  currentPeriodEnd: string;
  gracePeriodEndsAt: string | null;
}

export interface SubscriptionAccessDecision {
  allowedWrites: boolean;
  mode: 'full' | 'grace' | 'read_only';
  reason: string;
}

/**
 * Evaluates whether an organization's subscription permits write operations.
 * Data is NEVER deleted upon expiry; expired/suspended subscriptions transition to read-only mode.
 */
export function evaluateSubscriptionAccess(
  subscription: OrganizationSubscriptionState | null,
  now: Date = new Date(),
): SubscriptionAccessDecision {
  if (!subscription) {
    return {
      allowedWrites: true,
      mode: 'grace',
      reason: 'No subscription assigned yet; operating in initial setup grace mode.',
    };
  }

  const periodEnd = new Date(subscription.currentPeriodEnd);

  if (subscription.status === 'active' || subscription.status === 'trialing') {
    if (periodEnd.getTime() >= now.getTime()) {
      return {
        allowedWrites: true,
        mode: 'full',
        reason: `Subscription is ${subscription.status} until ${periodEnd.toISOString().slice(0, 10)}.`,
      };
    }
    return {
      allowedWrites: false,
      mode: 'read_only',
      reason:
        'Subscription period has ended. Account is in read-only mode; all restaurant data is preserved.',
    };
  }

  if (subscription.status === 'grace_period') {
    const graceEnd = subscription.gracePeriodEndsAt
      ? new Date(subscription.gracePeriodEndsAt)
      : periodEnd;
    if (graceEnd.getTime() >= now.getTime()) {
      return {
        allowedWrites: true,
        mode: 'grace',
        reason: `Operating in grace period until ${graceEnd.toISOString().slice(0, 10)}. Please renew to avoid read-only lock.`,
      };
    }
    return {
      allowedWrites: false,
      mode: 'read_only',
      reason: 'Grace period expired. Account is read-only; tenant data remains safely stored.',
    };
  }

  return {
    allowedWrites: false,
    mode: 'read_only',
    reason: `Subscription is ${subscription.status}. Account is read-only; no tenant data has been deleted.`,
  };
}

export function checkModuleEntitlement(
  plan: SubscriptionPlanEntitlements,
  subscription: OrganizationSubscriptionState | null,
  moduleKey: ModuleFeatureKey,
  now: Date = new Date(),
): { entitled: boolean; reason: string } {
  const access = evaluateSubscriptionAccess(subscription, now);
  if (!access.allowedWrites) {
    return { entitled: false, reason: access.reason };
  }
  if (!plan.modules[moduleKey]) {
    return {
      entitled: false,
      reason: `The "${moduleKey}" module is not included in the ${plan.name} plan. Upgrade your plan to enable it.`,
    };
  }
  return { entitled: true, reason: 'Entitled' };
}

export type ResourceLimitKey = 'branches' | 'users' | 'pos_devices' | 'products';

export function checkLimitEntitlement(
  plan: SubscriptionPlanEntitlements,
  limitKey: ResourceLimitKey,
  currentCount: number,
): { allowed: boolean; limit: number; reason: string } {
  const limitMap: Record<ResourceLimitKey, number> = {
    branches: plan.maxBranches,
    users: plan.maxUsers,
    pos_devices: plan.maxPosDevices,
    products: plan.maxProducts,
  };
  const limit = limitMap[limitKey];
  if (currentCount >= limit) {
    return {
      allowed: false,
      limit,
      reason: `Plan limit reached: ${plan.name} allows up to ${limit} ${limitKey.replace('_', ' ')}.`,
    };
  }
  return { allowed: true, limit, reason: 'Within plan limit' };
}

export interface CouponSpec {
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: string;
  isActive: boolean;
  validUntil: string | null;
  maxRedemptions: number | null;
  redeemedCount: number;
}

export function applyCouponDiscount(
  subtotalInput: string | number,
  coupon: CouponSpec | null,
  now: Date = new Date(),
): {
  subtotal: string;
  discountAmount: string;
  totalAmount: string;
  applied: boolean;
  reason?: string;
} {
  const subtotalScaled = parseDecimalScaled(subtotalInput);
  const subtotalCents = roundScaledToCents(subtotalScaled);

  if (!coupon) {
    const formatted = formatCents(subtotalCents);
    return { subtotal: formatted, discountAmount: '0.00', totalAmount: formatted, applied: false };
  }

  if (!coupon.isActive) {
    const formatted = formatCents(subtotalCents);
    return {
      subtotal: formatted,
      discountAmount: '0.00',
      totalAmount: formatted,
      applied: false,
      reason: 'Coupon is inactive.',
    };
  }

  if (coupon.validUntil && new Date(coupon.validUntil).getTime() < now.getTime()) {
    const formatted = formatCents(subtotalCents);
    return {
      subtotal: formatted,
      discountAmount: '0.00',
      totalAmount: formatted,
      applied: false,
      reason: 'Coupon has expired.',
    };
  }

  if (coupon.maxRedemptions !== null && coupon.redeemedCount >= coupon.maxRedemptions) {
    const formatted = formatCents(subtotalCents);
    return {
      subtotal: formatted,
      discountAmount: '0.00',
      totalAmount: formatted,
      applied: false,
      reason: 'Coupon redemption limit reached.',
    };
  }

  let discountScaled = 0n;
  if (coupon.discountType === 'percent') {
    const pctScaled = parseDecimalScaled(coupon.discountValue);
    discountScaled = (subtotalScaled * pctScaled) / 1_000_000n;
  } else {
    discountScaled = parseDecimalScaled(coupon.discountValue);
  }

  if (discountScaled > subtotalScaled) {
    discountScaled = subtotalScaled;
  }
  if (discountScaled < 0n) {
    discountScaled = 0n;
  }

  const discountCents = roundScaledToCents(discountScaled);
  const totalCents = subtotalCents - discountCents;

  return {
    subtotal: formatCents(subtotalCents),
    discountAmount: formatCents(discountCents),
    totalAmount: formatCents(totalCents),
    applied: true,
  };
}

export interface BillingProviderAdapter {
  readonly providerName: string;
  readonly verificationMode: 'manual' | 'gateway_verified';
  generateInvoiceReference(organizationId: string, planCode: string): string;
}

/**
 * Default manual invoice billing adapter.
 * Paid subscriptions are only activated after explicit payment verification — never auto-activated.
 */
export const manualInvoiceBillingAdapter: BillingProviderAdapter = {
  providerName: 'manual_invoice',
  verificationMode: 'manual',
  generateInvoiceReference(organizationId: string, planCode: string): string {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const suffix = crypto.randomUUID().slice(0, 6).toUpperCase();
    return `INV-${datePart}-${planCode.toUpperCase().slice(0, 4)}-${organizationId.slice(0, 4).toUpperCase()}-${suffix}`;
  },
};

export const requestPlanInvoiceSchema = z.object({
  planCode: z.string().min(2).max(30),
  billingCycle: z.enum(['monthly', 'annual']),
  couponCode: z.string().trim().max(30).optional().default(''),
});
