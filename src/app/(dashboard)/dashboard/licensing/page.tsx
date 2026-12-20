import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import {
  getServerSigningKeys,
  verifySignedLicensePayload,
  type LicenseType,
  type SignedLicensePayload,
} from '@/lib/licensing/crypto';
import {
  LicensingManager,
  type LicenseAuditRow,
  type LicenseDeviceRow,
  type LicenseRow,
} from '@/components/licensing/licensing-manager';

export const metadata = {
  title: 'Lifetime Licensing',
};

export default async function LicensingPage() {
  const tenant = await requireTenantContext();
  const supabase = await createClient();
  const orgId = tenant.organization.id;

  const canManage = hasPermission(
    { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
    'billing.manage',
  );

  const [licRes, devRes, auditRes] = await Promise.all([
    supabase
      .from('licenses')
      .select('*')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false }),
    supabase
      .from('license_devices')
      .select('id, license_id, device_fingerprint, device_name, is_active, last_verified_at')
      .eq('organization_id', orgId)
      .order('registered_at', { ascending: false }),
    supabase
      .from('license_audit_logs')
      .select('id, action, created_at, details')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  const { publicKeyPem } = getServerSigningKeys();

  const licenses: LicenseRow[] = (licRes.data ?? []).map((row) => ({
    id: row.id,
    license_key: row.license_key,
    license_type: row.license_type as LicenseType,
    status: row.status,
    max_devices: row.max_devices,
    max_branches: row.max_branches,
    hosting_entitlement: row.hosting_entitlement,
    cloud_allowance_months: row.cloud_allowance_months,
    updates_until: row.updates_until,
    support_until: row.support_until,
    transfer_policy: row.transfer_policy,
    signing_key_id: row.signing_key_id,
    signatureValid: verifySignedLicensePayload(
      row.signed_payload as SignedLicensePayload,
      row.signature,
      publicKeyPem,
    ),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Lifetime License Management
        </h1>
        <p className="text-sm text-slate-500">
          One-time Lifetime Local, Hybrid, and Cloud licenses with Ed25519 signed payloads, device
          binding, and auditable transfers.
        </p>
      </div>

      <LicensingManager
        licenses={licenses}
        devices={(devRes.data ?? []) as LicenseDeviceRow[]}
        auditLogs={(auditRes.data ?? []) as LicenseAuditRow[]}
        canManage={canManage}
      />
    </div>
  );
}
