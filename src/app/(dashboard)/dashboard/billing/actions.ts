'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import {
  applyCouponDiscount,
  manualInvoiceBillingAdapter,
  requestPlanInvoiceSchema,
  type CouponSpec,
} from '@/lib/billing/entitlements';

export interface BillingActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  invoiceNumber?: string;
}

export async function startTrialSubscriptionAction(
  planCode: string,
): Promise<BillingActionResult> {
  const tenant = await requireTenantContext();
  const subject = {
    isOwner: tenant.membership.is_owner,
    permissions: tenant.permissions,
  };
  if (!hasPermission(subject, 'billing.manage')) {
    return { ok: false, error: 'You do not have permission to manage billing.' };
  }

  const supabase = await createClient();
  const { data: plan, error: planError } = await supabase
    .from('subscription_plans')
    .select('id, code, name')
    .eq('code', planCode)
    .eq('is_active', true)
    .maybeSingle();

  if (planError || !plan) {
    return { ok: false, error: 'Selected plan is unavailable.' };
  }

  const now = new Date();
  const trialEnd = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

  const { error } = await supabase.from('organization_subscriptions').upsert(
    {
      organization_id: tenant.organization.id,
      plan_id: plan.id,
      billing_cycle: 'monthly',
      status: 'trialing',
      trial_ends_at: trialEnd.toISOString(),
      current_period_start: now.toISOString(),
      current_period_end: trialEnd.toISOString(),
      cancelled_at: null,
    },
    { onConflict: 'organization_id' },
  );

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath('/dashboard/billing');
  return {
    ok: true,
    message: `Started 14-day trial on the ${plan.name} plan (ends ${trialEnd.toISOString().slice(0, 10)}).`,
  };
}

export async function requestSubscriptionInvoiceAction(input: {
  planCode: string;
  billingCycle: 'monthly' | 'annual';
  couponCode?: string;
}): Promise<BillingActionResult> {
  const tenant = await requireTenantContext();
  const subject = {
    isOwner: tenant.membership.is_owner,
    permissions: tenant.permissions,
  };
  if (!hasPermission(subject, 'billing.manage')) {
    return { ok: false, error: 'You do not have permission to manage billing.' };
  }

  const parsed = requestPlanInvoiceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid billing request.' };
  }

  const supabase = await createClient();
  const { data: plan, error: planErr } = await supabase
    .from('subscription_plans')
    .select('id, code, name, monthly_price, annual_price, currency_code')
    .eq('code', parsed.data.planCode)
    .eq('is_active', true)
    .maybeSingle();

  if (planErr || !plan) {
    return { ok: false, error: 'Selected plan not found.' };
  }

  let couponSpec: CouponSpec | null = null;
  if (parsed.data.couponCode) {
    const normalized = parsed.data.couponCode.toUpperCase();
    const { data: couponRow } = await supabase
      .from('coupons')
      .select('code, discount_type, discount_value, is_active, valid_until, max_redemptions, redeemed_count')
      .eq('code', normalized)
      .maybeSingle();

    if (!couponRow) {
      return { ok: false, error: `Coupon "${normalized}" was not found.` };
    }
    couponSpec = {
      code: couponRow.code,
      discountType: couponRow.discount_type as 'percent' | 'fixed',
      discountValue: String(couponRow.discount_value),
      isActive: couponRow.is_active,
      validUntil: couponRow.valid_until,
      maxRedemptions: couponRow.max_redemptions,
      redeemedCount: couponRow.redeemed_count,
    };
  }

  const basePrice =
    parsed.data.billingCycle === 'annual'
      ? String(plan.annual_price)
      : String(plan.monthly_price);

  const calc = applyCouponDiscount(basePrice, couponSpec);
  if (couponSpec && !calc.applied) {
    return { ok: false, error: calc.reason ?? 'Coupon cannot be applied.' };
  }

  const { data: existingSub } = await supabase
    .from('organization_subscriptions')
    .select('id')
    .eq('organization_id', tenant.organization.id)
    .maybeSingle();

  const invoiceNumber = manualInvoiceBillingAdapter.generateInvoiceReference(
    tenant.organization.id,
    plan.code,
  );

  // Paid subscriptions are NEVER auto-activated before payment verification.
  const { error: invErr } = await supabase.from('billing_invoices').insert({
    organization_id: tenant.organization.id,
    subscription_id: existingSub?.id ?? null,
    invoice_number: invoiceNumber,
    plan_code: plan.code,
    billing_cycle: parsed.data.billingCycle,
    subtotal: Number(calc.subtotal),
    discount_amount: Number(calc.discountAmount),
    total_amount: Number(calc.totalAmount),
    currency_code: plan.currency_code,
    status: 'pending',
    payment_verification_mode: manualInvoiceBillingAdapter.verificationMode,
  });

  if (invErr) {
    return { ok: false, error: invErr.message };
  }

  revalidatePath('/dashboard/billing');
  return {
    ok: true,
    invoiceNumber,
    message: `Invoice ${invoiceNumber} created (${plan.currency_code} ${calc.totalAmount}). Your paid plan will activate once payment is manually verified by platform billing.`,
  };
}

export async function cancelSubscriptionAction(): Promise<BillingActionResult> {
  const tenant = await requireTenantContext();
  const subject = {
    isOwner: tenant.membership.is_owner,
    permissions: tenant.permissions,
  };
  if (!hasPermission(subject, 'billing.manage')) {
    return { ok: false, error: 'You do not have permission to cancel subscriptions.' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('organization_subscriptions')
    .update({
      status: 'cancelled',
      cancelled_at: new Date().toISOString(),
    })
    .eq('organization_id', tenant.organization.id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath('/dashboard/billing');
  return {
    ok: true,
    message:
      'Subscription marked cancelled. All restaurant records remain preserved in read-only mode and are never silently deleted.',
  };
}
