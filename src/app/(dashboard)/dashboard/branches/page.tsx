import type { Metadata } from 'next';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import { BranchesManager } from '@/components/branches/branches-manager';

export const metadata: Metadata = {
  title: 'Branches & Operating Hours',
};

export default async function BranchesPage() {
  const tenant = await requireTenantContext();
  const subject = {
    isOwner: tenant.membership.is_owner,
    permissions: tenant.permissions,
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Branches & Operating Hours
        </h1>
        <p className="text-sm text-slate-600">
          Manage your restaurant locations, branch contact profiles, and weekly operating hours.
        </p>
      </div>

      <BranchesManager
        branches={tenant.branches}
        canCreate={hasPermission(subject, 'branch.create')}
        canUpdate={hasPermission(subject, 'branch.update')}
        defaultCountryCode={tenant.settings?.country_code ?? 'PK'}
        defaultTimezone={tenant.settings?.timezone ?? 'Asia/Karachi'}
      />
    </div>
  );
}
