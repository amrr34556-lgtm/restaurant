'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import {
  canPerformPlatformAction,
  getPlatformAdminContext,
} from '@/lib/admin/auth';
import {
  generateLicenseKey,
  getServerSigningKeys,
  LICENSE_PRODUCT_DEFINITIONS,
  signLicensePayload,
  type LicenseType,
  type SignedLicensePayload,
} from '@/lib/licensing/crypto';

export interface AdminActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

export async function setOrganizationStatusAction(input: {
  organizationId: string;
  status: 'active' | 'suspended';
  reason: string;
}): Promise<AdminActionResult> {
  const admin = await getPlatformAdminContext();
  if (!admin || !canPerformPlatformAction(admin.role, ['super_admin', 'billing_admin'])) {
    return { ok: false, error: 'Forbidden: Super Admin or Billing Admin role required.' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('organizations')
    .update({ status: input.status })
    .eq('id', input.organizationId);

  if (error) return { ok: false, error: error.message };

  await supabase.from('platform_audit_logs').insert({
    actor_user_id: admin.userId,
    actor_role: admin.role,
    action: `organization.${input.status}`,
    target_type: 'organization',
    target_id: input.organizationId,
    details: { reason: input.reason.trim() || 'Platform status update' },
  });

  revalidatePath('/admin');
  return { ok: true, message: `Organization marked ${input.status}.` };
}

export async function verifyManualInvoicePaymentAction(input: {
  invoiceId: string;
  paymentReference: string;
}): Promise<AdminActionResult> {
  const admin = await getPlatformAdminContext();
  if (!admin || !canPerformPlatformAction(admin.role, ['super_admin', 'billing_admin'])) {
    return { ok: false, error: 'Forbidden: Billing Admin role required.' };
  }

  const supabase = await createClient();
  const { data: invoice } = await supabase
    .from('billing_invoices')
    .select('*')
    .eq('id', input.invoiceId)
    .maybeSingle();

  if (!invoice || invoice.status !== 'pending') {
    return { ok: false, error: 'Pending invoice not found.' };
  }

  const { data: plan } = await supabase
    .from('subscription_plans')
    .select('id')
    .eq('code', invoice.plan_code)
    .maybeSingle();

  if (!plan) {
    return { ok: false, error: 'Associated plan not found.' };
  }

  const now = new Date();
  const days = invoice.billing_cycle === 'annual' ? 365 : 30;
  const periodEnd = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

  const { error: invErr } = await supabase
    .from('billing_invoices')
    .update({
      status: 'paid',
      payment_reference: input.paymentReference.trim() || 'MANUAL-VERIFIED',
      paid_at: now.toISOString(),
    })
    .eq('id', invoice.id);

  if (invErr) return { ok: false, error: invErr.message };

  const { error: subErr } = await supabase.from('organization_subscriptions').upsert(
    {
      organization_id: invoice.organization_id,
      plan_id: plan.id,
      billing_cycle: invoice.billing_cycle,
      status: 'active',
      current_period_start: now.toISOString(),
      current_period_end: periodEnd.toISOString(),
      cancelled_at: null,
    },
    { onConflict: 'organization_id' },
  );

  if (subErr) return { ok: false, error: subErr.message };

  await supabase.from('platform_audit_logs').insert({
    actor_user_id: admin.userId,
    actor_role: admin.role,
    action: 'billing.invoice_verified_paid',
    target_type: 'billing_invoice',
    target_id: invoice.id,
    details: {
      invoiceNumber: invoice.invoice_number,
      organizationId: invoice.organization_id,
      paymentReference: input.paymentReference.trim(),
    },
  });

  revalidatePath('/admin');
  return { ok: true, message: `Invoice ${invoice.invoice_number} verified and subscription activated.` };
}

export async function issueLifetimeLicenseAction(input: {
  organizationId: string;
  licenseType: LicenseType;
}): Promise<AdminActionResult> {
  const admin = await getPlatformAdminContext();
  if (!admin || !canPerformPlatformAction(admin.role, ['super_admin', 'billing_admin'])) {
    return { ok: false, error: 'Forbidden: Super Admin or Billing Admin role required.' };
  }

  const def = LICENSE_PRODUCT_DEFINITIONS[input.licenseType];
  const now = new Date();
  const updatesUntil = new Date(
    now.getTime() + def.updateEntitlementMonths * 30 * 24 * 60 * 60 * 1000,
  ).toISOString();
  const supportUntil = new Date(
    now.getTime() + def.supportEntitlementMonths * 30 * 24 * 60 * 60 * 1000,
  ).toISOString();

  const licenseKey = generateLicenseKey(input.licenseType);
  const payload: SignedLicensePayload = {
    licenseKey,
    licenseType: input.licenseType,
    organizationId: input.organizationId,
    maxDevices: def.defaultMaxDevices,
    maxBranches: def.defaultMaxBranches,
    hostingEntitlement: def.hostingEntitlement,
    cloudAllowanceMonths: def.cloudAllowanceMonths,
    updatesUntil,
    supportUntil,
    issuedAt: now.toISOString(),
  };

  const { privateKeyPem, keyId } = getServerSigningKeys();
  const signature = signLicensePayload(payload, privateKeyPem);

  const supabase = await createClient();
  const { data: created, error } = await supabase
    .from('licenses')
    .insert({
      organization_id: input.organizationId,
      license_key: licenseKey,
      license_type: input.licenseType,
      status: 'active',
      max_devices: def.defaultMaxDevices,
      max_branches: def.defaultMaxBranches,
      hosting_entitlement: def.hostingEntitlement,
      cloud_allowance_months: def.cloudAllowanceMonths,
      updates_until: updatesUntil,
      support_until: supportUntil,
      transfer_policy: def.transferPolicy,
      signed_payload: payload,
      signature,
      signing_key_id: keyId,
      activated_at: now.toISOString(),
    })
    .select('id')
    .single();

  if (error) return { ok: false, error: error.message };

  await supabase.from('platform_audit_logs').insert({
    actor_user_id: admin.userId,
    actor_role: admin.role,
    action: 'license.issued',
    target_type: 'license',
    target_id: created.id,
    details: { licenseKey, licenseType: input.licenseType, organizationId: input.organizationId },
  });

  revalidatePath('/admin');
  return { ok: true, message: `Issued signed ${def.label} license: ${licenseKey}` };
}

export async function revokeLifetimeLicenseAction(input: {
  licenseId: string;
  reason: string;
}): Promise<AdminActionResult> {
  const admin = await getPlatformAdminContext();
  if (!admin || !canPerformPlatformAction(admin.role, ['super_admin', 'billing_admin'])) {
    return { ok: false, error: 'Forbidden: Super Admin or Billing Admin role required.' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('licenses')
    .update({
      status: 'revoked',
      revoked_at: new Date().toISOString(),
      revocation_reason: input.reason.trim() || 'Revoked by platform administrator',
    })
    .eq('id', input.licenseId);

  if (error) return { ok: false, error: error.message };

  await supabase.from('platform_audit_logs').insert({
    actor_user_id: admin.userId,
    actor_role: admin.role,
    action: 'license.revoked',
    target_type: 'license',
    target_id: input.licenseId,
    details: { reason: input.reason.trim() },
  });

  revalidatePath('/admin');
  return { ok: true, message: 'License revoked and recorded in platform audit log.' };
}

export async function updateSupportTicketStatusAction(input: {
  ticketId: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
}): Promise<AdminActionResult> {
  const admin = await getPlatformAdminContext();
  if (!admin) {
    return { ok: false, error: 'Forbidden' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('platform_support_tickets')
    .update({ status: input.status, assigned_admin_id: admin.userId })
    .eq('id', input.ticketId);

  if (error) return { ok: false, error: error.message };

  await supabase.from('platform_audit_logs').insert({
    actor_user_id: admin.userId,
    actor_role: admin.role,
    action: 'support.ticket_updated',
    target_type: 'support_ticket',
    target_id: input.ticketId,
    details: { status: input.status },
  });

  revalidatePath('/admin');
  return { ok: true, message: `Ticket marked ${input.status}.` };
}
