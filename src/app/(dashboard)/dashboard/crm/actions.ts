'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import {
  customerSchema,
  feedbackSchema,
  loyaltySettingsSchema,
  loyaltyTxSchema,
} from '@/lib/validation/crm';

export interface CrmActionState {
  error?: string;
  success?: string;
}

export async function createCustomerAction(
  _prev: CrmActionState,
  formData: FormData,
): Promise<CrmActionState> {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'crm.manage',
    )
  ) {
    return { error: 'You do not have permission to add customers.' };
  }

  const parsed = customerSchema.safeParse({
    name: formData.get('name'),
    phone: formData.get('phone') ?? '',
    email: formData.get('email') ?? '',
    address: formData.get('address') ?? '',
    preferences: formData.get('preferences') ?? '',
    notes: formData.get('notes') ?? '',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid customer details.' };
  }

  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from('customers').insert({
    organization_id: tenant.organization.id,
    name: d.name,
    phone: d.phone || null,
    email: d.email || null,
    addresses: d.address ? [{ label: 'Primary', address: d.address }] : [],
    preferences: d.preferences || null,
    notes: d.notes || null,
  });

  if (error) {
    if (error.code === '23505') return { error: 'A customer with this phone number already exists.' };
    return { error: error.message };
  }

  revalidatePath('/dashboard/crm');
  return { success: `Customer "${d.name}" registered.` };
}

export async function updateLoyaltySettingsAction(
  _prev: CrmActionState,
  formData: FormData,
): Promise<CrmActionState> {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'crm.manage',
    )
  ) {
    return { error: 'Permission denied.' };
  }

  const parsed = loyaltySettingsSchema.safeParse({
    isEnabled: formData.get('isEnabled') === 'on',
    pointsPerCurrencyUnit: formData.get('pointsPerCurrencyUnit') ?? 0.01,
    currencyValuePerPoint: formData.get('currencyValuePerPoint') ?? 1,
    minRedemptionPoints: formData.get('minRedemptionPoints') ?? 50,
    pointsExpiryDays: formData.get('pointsExpiryDays') ?? '',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid loyalty rules.' };
  }

  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from('loyalty_settings').upsert(
    {
      organization_id: tenant.organization.id,
      is_enabled: d.isEnabled,
      points_per_currency_unit: d.pointsPerCurrencyUnit.toFixed(4),
      currency_value_per_point: d.currencyValuePerPoint.toFixed(4),
      min_redemption_points: d.minRedemptionPoints,
      points_expiry_days:
        d.pointsExpiryDays === '' || d.pointsExpiryDays === null || d.pointsExpiryDays === undefined
          ? null
          : Number(d.pointsExpiryDays),
    },
    { onConflict: 'organization_id' },
  );

  if (error) return { error: error.message };

  revalidatePath('/dashboard/crm');
  return { success: 'Loyalty program rules saved.' };
}

export async function recordLoyaltyTransactionAction(
  _prev: CrmActionState,
  formData: FormData,
): Promise<CrmActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };

  const parsed = loyaltyTxSchema.safeParse({
    customerId: formData.get('customerId'),
    transactionType: formData.get('transactionType'),
    points: formData.get('points'),
    reason: formData.get('reason'),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid loyalty transaction.' };
  }

  const d = parsed.data;
  const signedDelta =
    d.transactionType === 'redeem' || d.transactionType === 'expire'
      ? -Math.abs(d.points)
      : d.transactionType === 'earn'
        ? Math.abs(d.points)
        : d.points;

  const supabase = await createClient();
  const { error } = await supabase.rpc('record_loyalty_transaction', {
    p_customer_id: d.customerId,
    p_branch_id: tenant.activeBranch.id,
    p_transaction_type: d.transactionType,
    p_points_delta: signedDelta,
    p_reason: d.reason,
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/crm');
  return { success: 'Loyalty ledger transaction recorded.' };
}

export async function recordFeedbackAction(
  _prev: CrmActionState,
  formData: FormData,
): Promise<CrmActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };

  const parsed = feedbackSchema.safeParse({
    customerId: formData.get('customerId') ?? '',
    rating: formData.get('rating'),
    comment: formData.get('comment') ?? '',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid feedback.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('customer_feedback').insert({
    organization_id: tenant.organization.id,
    branch_id: tenant.activeBranch.id,
    customer_id: parsed.data.customerId || null,
    rating: parsed.data.rating,
    comment: parsed.data.comment || null,
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/crm');
  return { success: 'Customer feedback recorded.' };
}
