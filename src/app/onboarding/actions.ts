'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getTenantContext, requireAuth } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import { onboardingSchema } from '@/lib/validation/auth';
import {
  operatingHoursSchema,
  organizationProfileSchema,
  receiptAndOrderSettingsSchema,
  regionalSettingsSchema,
  taxSettingsSchema,
} from '@/lib/validation/settings';

export interface WizardActionResult {
  ok: boolean;
  error?: string;
  nextStep?: number;
}

export async function provisionOrganizationStepAction(payload: {
  organizationName: string;
  organizationSlug: string;
  legalName: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  businessType: string;
  branchName: string;
  branchCode: string;
  branchCity: string;
  branchAddress: string;
  branchPhone: string;
  branchEmail: string;
}): Promise<WizardActionResult> {
  await requireAuth();
  const existing = await getTenantContext();

  const supabase = await createClient();

  if (!existing) {
    const parsed = onboardingSchema.safeParse({
      organizationName: payload.organizationName,
      organizationSlug: payload.organizationSlug,
      businessType: payload.businessType,
      branchName: payload.branchName,
      branchCode: payload.branchCode,
      currencyCode: 'PKR',
      currencySymbol: 'Rs',
      timezone: 'Asia/Karachi',
      countryCode: 'PK',
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Please check restaurant and branch details.',
      };
    }

    const { data, error } = await supabase.rpc('create_organization_with_branch', {
      p_org_name: parsed.data.organizationName,
      p_org_slug: parsed.data.organizationSlug,
      p_business_type: parsed.data.businessType,
      p_branch_name: parsed.data.branchName,
      p_branch_code: parsed.data.branchCode,
      p_currency_code: parsed.data.currencyCode,
      p_currency_symbol: parsed.data.currencySymbol,
      p_timezone: parsed.data.timezone,
      p_country_code: parsed.data.countryCode,
    });

    if (error) {
      if (error.code === '23505') {
        return {
          ok: false,
          error: 'That workspace slug is already in use. Please choose another slug.',
        };
      }
      return { ok: false, error: error.message };
    }

    const created = Array.isArray(data) ? data[0] : data;
    const orgId = created?.organization_id as string | undefined;
    const branchId = created?.branch_id as string | undefined;

    if (orgId) {
      await supabase
        .from('organizations')
        .update({
          legal_name: payload.legalName.trim() || null,
          onboarding_step: 4,
        })
        .eq('id', orgId);

      await supabase
        .from('organization_settings')
        .update({
          contact_email: payload.contactEmail.trim() || null,
          contact_phone: payload.contactPhone.trim() || null,
          address: payload.address.trim() || null,
        })
        .eq('organization_id', orgId);
    }

    if (branchId) {
      await supabase
        .from('branches')
        .update({
          city: payload.branchCity.trim() || null,
          address: payload.branchAddress.trim() || null,
          phone: payload.branchPhone.trim() || null,
          email: payload.branchEmail.trim() || null,
        })
        .eq('id', branchId);
    }

    revalidatePath('/onboarding');
    return { ok: true, nextStep: 4 };
  }

  if (
    !hasPermission(
      { isOwner: existing.membership.is_owner, permissions: existing.permissions },
      'org.update',
    )
  ) {
    return { ok: false, error: 'You do not have permission to update organization setup.' };
  }

  const profileCheck = organizationProfileSchema.safeParse({
    name: payload.organizationName,
    legalName: payload.legalName,
    businessType: payload.businessType,
    contactEmail: payload.contactEmail,
    contactPhone: payload.contactPhone,
    address: payload.address,
  });

  if (!profileCheck.success) {
    return {
      ok: false,
      error: profileCheck.error.issues[0]?.message ?? 'Invalid organization details.',
    };
  }

  const { error: orgErr } = await supabase
    .from('organizations')
    .update({
      name: profileCheck.data.name,
      legal_name: profileCheck.data.legalName || null,
      business_type: profileCheck.data.businessType,
      onboarding_step: Math.max(existing.organization.onboarding_step, 4),
    })
    .eq('id', existing.organization.id);

  if (orgErr) {
    return { ok: false, error: orgErr.message };
  }

  await supabase
    .from('organization_settings')
    .update({
      contact_email: profileCheck.data.contactEmail || null,
      contact_phone: profileCheck.data.contactPhone || null,
      address: profileCheck.data.address || null,
    })
    .eq('organization_id', existing.organization.id);

  const primaryBranch = existing.branches.find((b) => b.is_primary) ?? existing.branches[0];
  if (primaryBranch) {
    const { error: brErr } = await supabase
      .from('branches')
      .update({
        name: payload.branchName.trim(),
        code: payload.branchCode.trim().toUpperCase(),
        city: payload.branchCity.trim() || null,
        address: payload.branchAddress.trim() || null,
        phone: payload.branchPhone.trim() || null,
        email: payload.branchEmail.trim() || null,
      })
      .eq('id', primaryBranch.id);

    if (brErr) {
      return { ok: false, error: brErr.message };
    }
  }

  revalidatePath('/onboarding');
  return { ok: true, nextStep: 4 };
}

export async function saveWizardStepAction(
  step: number,
  data: Record<string, unknown>,
): Promise<WizardActionResult> {
  await requireAuth();
  const tenant = await getTenantContext();

  if (!tenant) {
    return { ok: false, error: 'Complete restaurant and branch creation first.' };
  }

  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'org.update',
    )
  ) {
    return { ok: false, error: 'You do not have permission to modify setup settings.' };
  }

  const supabase = await createClient();
  const orgId = tenant.organization.id;
  const nextStep = Math.min(12, step + 1);

  if (step >= 4 && step <= 7) {
    const parsed = regionalSettingsSchema.safeParse({
      currencyCode: data.currencyCode ?? tenant.settings?.currency_code ?? 'PKR',
      currencySymbol: data.currencySymbol ?? tenant.settings?.currency_symbol ?? 'Rs',
      timezone: data.timezone ?? tenant.settings?.timezone ?? 'Asia/Karachi',
      countryCode: data.countryCode ?? tenant.settings?.country_code ?? 'PK',
      languageCode: data.languageCode ?? tenant.settings?.language_code ?? 'en',
      dateFormat: data.dateFormat ?? tenant.settings?.date_format ?? 'DD/MM/YYYY',
    });

    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid regional settings.' };
    }

    const { error } = await supabase
      .from('organization_settings')
      .update({
        currency_code: parsed.data.currencyCode,
        currency_symbol: parsed.data.currencySymbol,
        timezone: parsed.data.timezone,
        country_code: parsed.data.countryCode,
        language_code: parsed.data.languageCode,
        date_format: parsed.data.dateFormat,
      })
      .eq('organization_id', orgId);

    if (error) return { ok: false, error: error.message };

    const primaryBranch = tenant.branches.find((b) => b.is_primary) ?? tenant.branches[0];
    if (primaryBranch && (step === 5 || step === 6)) {
      await supabase
        .from('branches')
        .update({
          timezone: parsed.data.timezone,
          country_code: parsed.data.countryCode,
        })
        .eq('id', primaryBranch.id);
    }
  } else if (step === 8) {
    const parsed = taxSettingsSchema.safeParse({
      taxEnabled: Boolean(data.taxEnabled),
      defaultTaxRate: data.defaultTaxRate ?? 0,
      taxInclusive: Boolean(data.taxInclusive),
    });

    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid tax configuration.' };
    }

    const { error } = await supabase
      .from('organization_settings')
      .update({
        tax_enabled: parsed.data.taxEnabled,
        default_tax_rate: parsed.data.defaultTaxRate.toFixed(4),
        tax_inclusive: parsed.data.taxInclusive,
      })
      .eq('organization_id', orgId);

    if (error) return { ok: false, error: error.message };
  } else if (step === 9 || step === 11) {
    const parsed = receiptAndOrderSettingsSchema.safeParse({
      orderNumberPrefix: data.orderNumberPrefix ?? tenant.settings?.order_number_prefix ?? 'RX',
      orderNumberFormat: data.orderNumberFormat ?? '{PREFIX}-{YYYY}-{SEQ}',
      defaultOrderType: data.defaultOrderType ?? tenant.settings?.default_order_type ?? 'dine_in',
      tableManagementEnabled:
        typeof data.tableManagementEnabled === 'boolean'
          ? data.tableManagementEnabled
          : (tenant.settings?.table_management_enabled ?? true),
      receiptPaperWidthMm:
        data.receiptPaperWidthMm ?? tenant.settings?.receipt_paper_width_mm ?? 80,
      receiptHeader: data.receiptHeader ?? tenant.settings?.receipt_header ?? '',
      receiptFooter: data.receiptFooter ?? tenant.settings?.receipt_footer ?? '',
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid receipt or order settings.',
      };
    }

    const { error } = await supabase
      .from('organization_settings')
      .update({
        order_number_prefix: parsed.data.orderNumberPrefix,
        default_order_type: parsed.data.defaultOrderType,
        table_management_enabled: parsed.data.tableManagementEnabled,
        receipt_paper_width_mm: parsed.data.receiptPaperWidthMm,
        receipt_header: parsed.data.receiptHeader || null,
        receipt_footer: parsed.data.receiptFooter || null,
      })
      .eq('organization_id', orgId);

    if (error) return { ok: false, error: error.message };
  } else if (step === 10) {
    const parsed = operatingHoursSchema.safeParse(data.operatingHours);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid operating hours schedule.',
      };
    }

    const primaryBranch = tenant.branches.find((b) => b.is_primary) ?? tenant.branches[0];
    if (!primaryBranch) {
      return { ok: false, error: 'Primary branch not found.' };
    }

    const { error } = await supabase
      .from('branches')
      .update({ operating_hours: parsed.data })
      .eq('id', primaryBranch.id);

    if (error) return { ok: false, error: error.message };
  }

  await supabase
    .from('organizations')
    .update({
      onboarding_step: Math.max(tenant.organization.onboarding_step, nextStep),
    })
    .eq('id', orgId);

  revalidatePath('/onboarding');
  return { ok: true, nextStep };
}

export async function finishOnboardingAction(): Promise<WizardActionResult> {
  await requireAuth();
  const tenant = await getTenantContext();

  if (!tenant) {
    return { ok: false, error: 'Organization not found.' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('organizations')
    .update({
      onboarding_completed: true,
      onboarding_step: 12,
    })
    .eq('id', tenant.organization.id);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath('/dashboard');
  revalidatePath('/onboarding');
  redirect('/dashboard');
}
