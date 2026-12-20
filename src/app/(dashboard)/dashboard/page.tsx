import type { Metadata } from 'next';
import { Building2, CheckCircle2, Globe, MapPin, Shield } from 'lucide-react';
import { requireTenantContext } from '@/lib/auth/context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export const metadata: Metadata = {
  title: 'Dashboard',
};

export default async function DashboardPage() {
  const tenant = await requireTenantContext();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Workspace Overview
          </h1>
          <p className="text-sm text-slate-600">
            Multi-tenant foundation active for{' '}
            <span className="font-medium text-slate-900">{tenant.organization.name}</span>.
          </p>
        </div>
        <Badge variant="success">Foundation Active (Task 01)</Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Building2 className="h-4 w-4 text-orange-600" />
              Organization
            </CardDescription>
            <CardTitle className="text-base">{tenant.organization.name}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Slug: <code className="font-mono text-slate-700">{tenant.organization.slug}</code>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-orange-600" />
              Authorized Branches
            </CardDescription>
            <CardTitle className="text-base">{tenant.branches.length}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Active: {tenant.activeBranch?.name ?? 'None'}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Globe className="h-4 w-4 text-orange-600" />
              Regional Defaults
            </CardDescription>
            <CardTitle className="text-base">
              {tenant.settings?.currency_code ?? 'PKR'} ({tenant.settings?.currency_symbol ?? 'Rs'})
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Timezone: {tenant.settings?.timezone ?? 'Asia/Karachi'}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Shield className="h-4 w-4 text-orange-600" />
              Access & RBAC
            </CardDescription>
            <CardTitle className="text-base">
              {tenant.membership.is_owner
                ? 'Organization Owner'
                : `${tenant.permissions.length} Permissions`}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Roles: {tenant.roles.length > 0 ? tenant.roles.join(', ') : 'owner'}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Authorized Branches</CardTitle>
          <CardDescription>
            Only branches permitted by your organization membership and PostgreSQL RLS are shown.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {tenant.branches.length === 0 ? (
            <p className="text-sm text-slate-500">No active branches found.</p>
          ) : (
            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
              {tenant.branches.map((branch) => (
                <div
                  key={branch.id}
                  className="flex items-center justify-between px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-900">{branch.name}</p>
                    <p className="text-xs text-slate-500">
                      Code: <span className="font-mono">{branch.code}</span> · Timezone:{' '}
                      {branch.timezone}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {branch.is_primary && <Badge>Primary</Badge>}
                    <Badge variant="success">
                      <CheckCircle2 className="mr-1 h-3 w-3" />
                      Active
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
