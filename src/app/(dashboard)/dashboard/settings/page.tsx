import type { Metadata } from 'next';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import { SettingsPanel } from '@/components/settings/settings-panel';

export const metadata: Metadata = {
  title: 'Restaurant Settings',
};

export default async function SettingsPage() {
  const tenant = await requireTenantContext();
  const canEdit = hasPermission(
    { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
    'org.update',
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Restaurant Settings
        </h1>
        <p className="text-sm text-slate-600">
          Manage your restaurant profile, logo, regional defaults, tax policy, and receipt
          preferences.
        </p>
      </div>

      <SettingsPanel
        organization={tenant.organization}
        settings={tenant.settings}
        canEdit={canEdit}
      />
    </div>
  );
}
