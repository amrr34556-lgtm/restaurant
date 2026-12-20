import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import {
  evaluateLicensePolicy,
  verifyLicenseRequestSchema,
} from '@/lib/licensing/crypto';

export async function POST(request: Request) {
  let tenant;
  try {
    tenant = await requireTenantContext();
  } catch {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = verifyLicenseRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid request.' },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const { data: license } = await supabase
    .from('licenses')
    .select('*')
    .eq('organization_id', tenant.organization.id)
    .eq('license_key', parsed.data.licenseKey)
    .maybeSingle();

  if (!license) {
    return NextResponse.json(
      { ok: false, valid: false, reason: 'License key not found for this organization.' },
      { status: 404 },
    );
  }

  const { count: activeDeviceCount } = await supabase
    .from('license_devices')
    .select('id', { count: 'exact', head: true })
    .eq('license_id', license.id)
    .eq('is_active', true);

  const evaluation = evaluateLicensePolicy({
    status: license.status as 'issued' | 'active' | 'revoked' | 'suspended',
    maxDevices: license.max_devices,
    activeDeviceCount: activeDeviceCount ?? 0,
    updatesUntil: license.updates_until,
    supportUntil: license.support_until,
  });

  // Update last_verified_at on matching device if registered
  await supabase
    .from('license_devices')
    .update({ last_verified_at: new Date().toISOString() })
    .eq('license_id', license.id)
    .eq('device_fingerprint', parsed.data.deviceFingerprint);

  await supabase.from('license_audit_logs').insert({
    license_id: license.id,
    organization_id: tenant.organization.id,
    actor_user_id: tenant.user.id,
    action: 'verified_online',
    details: {
      deviceFingerprint: parsed.data.deviceFingerprint,
      valid: evaluation.valid,
      status: license.status,
    },
  });

  return NextResponse.json({
    ok: true,
    valid: evaluation.valid,
    status: license.status,
    updatesActive: evaluation.updatesActive,
    supportActive: evaluation.supportActive,
    reason: evaluation.reason,
    revocationReason: license.revocation_reason,
  });
}
