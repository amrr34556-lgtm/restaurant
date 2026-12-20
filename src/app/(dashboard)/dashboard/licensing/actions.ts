'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';

export interface LicenseActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

export async function registerLicenseDeviceAction(input: {
  licenseId: string;
  deviceFingerprint: string;
  deviceName: string;
}): Promise<LicenseActionResult> {
  const tenant = await requireTenantContext();
  const subject = {
    isOwner: tenant.membership.is_owner,
    permissions: tenant.permissions,
  };
  if (!hasPermission(subject, 'billing.manage')) {
    return { ok: false, error: 'You do not have permission to manage licensed devices.' };
  }

  const fingerprint = input.deviceFingerprint.trim();
  const name = input.deviceName.trim();
  if (fingerprint.length < 4 || name.length < 2) {
    return { ok: false, error: 'Valid device fingerprint and name are required.' };
  }

  const supabase = await createClient();
  const { data: license } = await supabase
    .from('licenses')
    .select('id, status, max_devices')
    .eq('id', input.licenseId)
    .eq('organization_id', tenant.organization.id)
    .maybeSingle();

  if (!license) {
    return { ok: false, error: 'License not found for your organization.' };
  }
  if (license.status === 'revoked' || license.status === 'suspended') {
    return { ok: false, error: `Cannot register device: license is ${license.status}.` };
  }

  const { count } = await supabase
    .from('license_devices')
    .select('id', { count: 'exact', head: true })
    .eq('license_id', license.id)
    .eq('is_active', true);

  if ((count ?? 0) >= license.max_devices) {
    return {
      ok: false,
      error: `Device limit reached (${license.max_devices}). Transfer or deactivate an existing device first.`,
    };
  }

  const { error } = await supabase.from('license_devices').upsert(
    {
      license_id: license.id,
      organization_id: tenant.organization.id,
      device_fingerprint: fingerprint,
      device_name: name,
      is_active: true,
      deactivated_at: null,
      last_verified_at: new Date().toISOString(),
    },
    { onConflict: 'license_id,device_fingerprint' },
  );

  if (error) return { ok: false, error: error.message };

  await supabase.from('license_audit_logs').insert({
    license_id: license.id,
    organization_id: tenant.organization.id,
    actor_user_id: tenant.user.id,
    action: 'device_registered',
    details: { deviceFingerprint: fingerprint, deviceName: name },
  });

  revalidatePath('/dashboard/licensing');
  return { ok: true, message: `Device "${name}" registered against license.` };
}

export async function transferLicenseDeviceAction(input: {
  licenseId: string;
  oldDeviceId: string;
  newDeviceFingerprint: string;
  newDeviceName: string;
}): Promise<LicenseActionResult> {
  const tenant = await requireTenantContext();
  const subject = {
    isOwner: tenant.membership.is_owner,
    permissions: tenant.permissions,
  };
  if (!hasPermission(subject, 'billing.manage')) {
    return { ok: false, error: 'You do not have permission to transfer licensed devices.' };
  }

  const supabase = await createClient();
  const { error: deactErr } = await supabase
    .from('license_devices')
    .update({ is_active: false, deactivated_at: new Date().toISOString() })
    .eq('id', input.oldDeviceId)
    .eq('license_id', input.licenseId)
    .eq('organization_id', tenant.organization.id);

  if (deactErr) return { ok: false, error: deactErr.message };

  const { error: regErr } = await supabase.from('license_devices').upsert(
    {
      license_id: input.licenseId,
      organization_id: tenant.organization.id,
      device_fingerprint: input.newDeviceFingerprint.trim(),
      device_name: input.newDeviceName.trim(),
      is_active: true,
      deactivated_at: null,
      last_verified_at: new Date().toISOString(),
    },
    { onConflict: 'license_id,device_fingerprint' },
  );

  if (regErr) return { ok: false, error: regErr.message };

  await supabase.from('license_audit_logs').insert({
    license_id: input.licenseId,
    organization_id: tenant.organization.id,
    actor_user_id: tenant.user.id,
    action: 'device_transferred',
    details: {
      oldDeviceId: input.oldDeviceId,
      newDeviceFingerprint: input.newDeviceFingerprint.trim(),
      newDeviceName: input.newDeviceName.trim(),
    },
  });

  revalidatePath('/dashboard/licensing');
  return { ok: true, message: 'License transferred to the new POS device and audited.' };
}
