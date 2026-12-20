'use client';

import { useState, useTransition } from 'react';
import { Shield, KeyRound, CheckCircle2, Ban } from 'lucide-react';
import {
  issueLifetimeLicenseAction,
  revokeLifetimeLicenseAction,
  setOrganizationStatusAction,
  updateSupportTicketStatusAction,
  verifyManualInvoicePaymentAction,
} from '@/app/admin/actions';
import type { PlatformAdminRole } from '@/lib/admin/auth';
import type { LicenseType } from '@/lib/licensing/crypto';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface SuperAdminConsoleProps {
  adminRole: PlatformAdminRole;
  kpis: {
    totalOrgs: number;
    activeOrgs: number;
    suspendedOrgs: number;
    activeSubs: number;
    trialSubs: number;
    verifiedRevenue: string;
    lifetimeLicenses: number;
    openTickets: number;
  };
  organizations: Array<{
    id: string;
    name: string;
    slug: string;
    status: string;
    created_at: string;
  }>;
  pendingInvoices: Array<{
    id: string;
    invoice_number: string;
    organization_id: string;
    plan_code: string;
    billing_cycle: string;
    total_amount: string;
    currency_code: string;
  }>;
  licenses: Array<{
    id: string;
    license_key: string;
    license_type: string;
    status: string;
    organization_id: string | null;
  }>;
  tickets: Array<{
    id: string;
    subject: string;
    priority: string;
    status: string;
    created_at: string;
  }>;
  auditLogs: Array<{
    id: string;
    actor_role: string;
    action: string;
    target_type: string;
    created_at: string;
  }>;
}

export function SuperAdminConsole({
  adminRole,
  kpis,
  organizations,
  pendingInvoices,
  licenses,
  tickets,
  auditLogs,
}: SuperAdminConsoleProps) {
  const [selectedOrgId, setSelectedOrgId] = useState(organizations[0]?.id ?? '');
  const [licenseType, setLicenseType] = useState<LicenseType>('lifetime_local');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const canManageBillingOrOrgs = adminRole === 'super_admin' || adminRole === 'billing_admin';

  const runAction = (fn: () => Promise<{ ok: boolean; message?: string; error?: string }>) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await fn();
      setFeedback(
        res.ok
          ? { type: 'ok', text: res.message ?? 'Done.' }
          : { type: 'err', text: res.error ?? 'Action failed.' },
      );
    });
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`rounded-lg border p-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Platform KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Organizations</CardDescription>
            <CardTitle className="text-2xl">{kpis.totalOrgs}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            {kpis.activeOrgs} active • {kpis.suspendedOrgs} suspended
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Subscriptions</CardDescription>
            <CardTitle className="text-2xl">{kpis.activeSubs}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            {kpis.activeSubs} active • {kpis.trialSubs} trialing
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Verified Billing Revenue</CardDescription>
            <CardTitle className="text-2xl">PKR {kpis.verifiedRevenue}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Strictly from paid invoices
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Lifetime Licenses / Tickets</CardDescription>
            <CardTitle className="text-2xl">
              {kpis.lifetimeLicenses} / {kpis.openTickets}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Active licenses • Open support tickets
          </CardContent>
        </Card>
      </div>

      {/* Organization Directory */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Shield className="h-4 w-4 text-orange-600" /> Organization Directory
          </CardTitle>
          <CardDescription>
            Tenant financial records (orders, receipts, expenses) remain isolated and cannot be silently altered here.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-500">
                  <th className="py-2 pr-3">Organization</th>
                  <th className="py-2 pr-3">Slug</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {organizations.map((org) => (
                  <tr key={org.id}>
                    <td className="py-2 pr-3 font-medium">{org.name}</td>
                    <td className="py-2 pr-3 font-mono text-slate-500">{org.slug}</td>
                    <td className="py-2 pr-3">
                      <Badge variant={org.status === 'active' ? 'success' : 'warning'}>
                        {org.status}
                      </Badge>
                    </td>
                    <td className="py-2">
                      {canManageBillingOrOrgs && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() =>
                            runAction(() =>
                              setOrganizationStatusAction({
                                organizationId: org.id,
                                status: org.status === 'active' ? 'suspended' : 'active',
                                reason: 'Admin console toggle',
                              }),
                            )
                          }
                        >
                          {org.status === 'active' ? 'Suspend' : 'Reactivate'}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Pending Manual Invoices & Lifetime License Issuance */}
      {canManageBillingOrOrgs && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Pending Manual Invoices ({pendingInvoices.length})
              </CardTitle>
              <CardDescription>
                Confirm verified payment to activate a tenant&apos;s paid subscription.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {pendingInvoices.length === 0 ? (
                <p className="text-xs text-slate-500">No pending invoices.</p>
              ) : (
                pendingInvoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-slate-200 p-2.5 text-xs"
                  >
                    <div>
                      <p className="font-mono font-semibold">{inv.invoice_number}</p>
                      <p className="text-slate-500">
                        {inv.plan_code} ({inv.billing_cycle}) • {inv.currency_code} {inv.total_amount}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isPending}
                      onClick={() =>
                        runAction(() =>
                          verifyManualInvoicePaymentAction({
                            invoiceId: inv.id,
                            paymentReference: `VERIFIED-${inv.invoice_number}`,
                          }),
                        )
                      }
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mark Paid
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <KeyRound className="h-4 w-4 text-orange-600" /> Issue &amp; Revoke Lifetime Licenses
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <select
                  className="h-9 flex-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
                  value={selectedOrgId}
                  onChange={(e) => setSelectedOrgId(e.target.value)}
                >
                  {organizations.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
                <select
                  className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-xs"
                  value={licenseType}
                  onChange={(e) => setLicenseType(e.target.value as LicenseType)}
                >
                  <option value="lifetime_local">Lifetime Local</option>
                  <option value="lifetime_hybrid">Lifetime Hybrid</option>
                  <option value="lifetime_cloud">Lifetime Cloud</option>
                </select>
                <Button
                  type="button"
                  size="sm"
                  disabled={isPending || !selectedOrgId}
                  onClick={() =>
                    runAction(() =>
                      issueLifetimeLicenseAction({
                        organizationId: selectedOrgId,
                        licenseType,
                      }),
                    )
                  }
                >
                  Issue Signed Key
                </Button>
              </div>

              <div className="space-y-1.5">
                {licenses.slice(0, 6).map((lic) => (
                  <div
                    key={lic.id}
                    className="flex items-center justify-between rounded border border-slate-200 px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-mono">{lic.license_key}</span>
                    <div className="flex items-center gap-2">
                      <Badge variant={lic.status === 'active' ? 'success' : 'warning'}>
                        {lic.status}
                      </Badge>
                      {lic.status === 'active' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() =>
                            runAction(() =>
                              revokeLifetimeLicenseAction({
                                licenseId: lic.id,
                                reason: 'Revoked via Super Admin console',
                              }),
                            )
                          }
                        >
                          <Ban className="h-3 w-3" /> Revoke
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Support Tickets & Platform Audit Logs */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Support Tickets ({tickets.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {tickets.length === 0 ? (
              <p className="text-xs text-slate-500">No support tickets.</p>
            ) : (
              tickets.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 rounded border border-slate-200 p-2 text-xs"
                >
                  <div>
                    <p className="font-medium">{t.subject}</p>
                    <p className="text-slate-500">
                      Priority: {t.priority} • Status: {t.status}
                    </p>
                  </div>
                  {t.status !== 'resolved' && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() =>
                        runAction(() =>
                          updateSupportTicketStatusAction({ ticketId: t.id, status: 'resolved' }),
                        )
                      }
                    >
                      Resolve
                    </Button>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Privileged Platform Audit Log</CardTitle>
          </CardHeader>
          <CardContent>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-slate-500">No audit entries yet.</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {auditLogs.map((log) => (
                  <li
                    key={log.id}
                    className="flex items-center justify-between border-b border-slate-100 pb-1"
                  >
                    <span>
                      <strong className="font-mono">{log.action}</strong> ({log.actor_role})
                    </span>
                    <span className="text-slate-500">
                      {new Date(log.created_at).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
