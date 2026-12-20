'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import {
  organizationProfileSchema,
  receiptAndOrderSettingsSchema,
  regionalSettingsSchema,
  taxSettingsSchema,
  validateLogoFile,
} from '@/lib/validation/settings';

export interface SettingsActionState {
  error?: string;
  success?: string;
}

export async function updateOrganizationProfileAction(
  _prev: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'org.update',
    )
  ) {
    return { error: 'You do not have permission to update restaurant settings.' };
  }

  const parsed = organizationProfileSchema.safeParse({
    name: formData.get('name'),
    legalName: formData.get('legalName') ?? '',
    businessType: formData.get('businessType'),
    contactEmail: formData.get('contactEmail') ?? '',
    contactPhone: formData.get('contactPhone') ?? '',
    address: formData.get('address') ?? '',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid profile values.' };
  }

  const supabase = await createClient();

  const { error: orgErr } = await supabase
    .from('organizations')
    .update({
      name: parsed.data.name,
      legal_name: parsed.data.legalName || null,
      business_type: parsed.data.businessType,
    })
    .eq('id', tenant.organization.id);

  if (orgErr) return { error: orgErr.message };

  const { error: settingsErr } = await supabase
    .from('organization_settings')
    .update({
      contact_email: parsed.data.contactEmail || null,
      contact_phone: parsed.data.contactPhone || null,
      address: parsed.data.address || null,
    })
    .eq('organization_id', tenant.organization.id);

  if (settingsErr) return { error: settingsErr.message };

  revalidatePath('/dashboard');
  revalidatePath('/dashboard/settings');
  return { success: 'Restaurant profile updated.' };
}

export async function uploadOrganizationLogoAction(
  _prev: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'org.update',
    )
  ) {
    return { error: 'You do not have permission to upload the restaurant logo.' };
  }

  const file = formData.get('logo');
  if (!(file instanceof File)) {
    return { error: 'Please select a PNG, JPEG, or WebP logo file.' };
  }

  const check = validateLogoFile({
    size: file.size,
    type: file.type,
    name: file.name,
  });

  if (!check.ok) {
    return { error: check.error };
  }

  const supabase = await createClient();
  const objectPath = `${tenant.organization.id}/logo.${check.extension}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadErr } = await supabase.storage
    .from('organization-assets')
    .upload(objectPath, buffer, {
      contentType: file.type,
      upsert: true,
    });

  if (uploadErr) {
    return {
      error: `Upload failed: ${uploadErr.message}. Ensure migration 0004b_onboarding_and_storage.sql is applied.`,
    };
  }

  const { data: publicUrlData } = supabase.storage
    .from('organization-assets')
    .getPublicUrl(objectPath);

  const versionedUrl = `${publicUrlData.publicUrl}?v=${Date.now()}`;

  const { error: updateErr } = await supabase
    .from('organization_settings')
    .update({ logo_url: versionedUrl })
    .eq('organization_id', tenant.organization.id);

  if (updateErr) {
    return { error: updateErr.message };
  }

  revalidatePath('/dashboard');
  revalidatePath('/dashboard/settings');
  return { success: 'Restaurant logo uploaded successfully.' };
}

export async function updateRegionalSettingsAction(
  _prev: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'org.update',
    )
  ) {
    return { error: 'You do not have permission to update regional settings.' };
  }

  const parsed = regionalSettingsSchema.safeParse({
    currencyCode: formData.get('currencyCode'),
    currencySymbol: formData.get('currencySymbol'),
    timezone: formData.get('timezone'),
    countryCode: formData.get('countryCode'),
    languageCode: formData.get('languageCode'),
    dateFormat: formData.get('dateFormat'),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid regional settings.' };
  }

  const supabase = await createClient();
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
    .eq('organization_id', tenant.organization.id);

  if (error) return { error: error.message };

  revalidatePath('/dashboard');
  revalidatePath('/dashboard/settings');
  return { success: 'Regional & currency settings saved.' };
}

export async function updateTaxSettingsAction(
  _prev: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'org.update',
    )
  ) {
    return { error: 'You do not have permission to update tax settings.' };
  }

  const parsed = taxSettingsSchema.safeParse({
    taxEnabled: formData.get('taxEnabled') === 'on',
    defaultTaxRate: formData.get('defaultTaxRate'),
    taxInclusive: formData.get('taxMode') === 'inclusive',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid tax configuration.' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('organization_settings')
    .update({
      tax_enabled: parsed.data.taxEnabled,
      default_tax_rate: parsed.data.defaultTaxRate.toFixed(4),
      tax_inclusive: parsed.data.taxInclusive,
    })
    .eq('organization_id', tenant.organization.id);

  if (error) return { error: error.message };

  revalidatePath('/dashboard/settings');
  return { success: 'Tax settings saved.' };
}

export async function updateReceiptSettingsAction(
  _prev: SettingsActionState,
  formData: FormData,
): Promise<SettingsActionState> {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'org.update',
    )
  ) {
    return { error: 'You do not have permission to update receipt settings.' };
  }

  const parsed = receiptAndOrderSettingsSchema.safeParse({
    orderNumberPrefix: formData.get('orderNumberPrefix'),
    orderNumberFormat: formData.get('orderNumberFormat') || '{PREFIX}-{YYYY}-{SEQ}',
    defaultOrderType: formData.get('defaultOrderType'),
    tableManagementEnabled: formData.get('tableManagementEnabled') === 'on',
    receiptPaperWidthMm: formData.get('receiptPaperWidthMm'),
    receiptHeader: formData.get('receiptHeader') ?? '',
    receiptFooter: formData.get('receiptFooter') ?? '',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid receipt preferences.' };
  }

  const supabase = await createClient();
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
    .eq('organization_id', tenant.organization.id);

  if (error) return { error: error.message };

  revalidatePath('/dashboard');
  revalidatePath('/dashboard/settings');
  return { success: 'Receipt and order preferences saved.' };
}
