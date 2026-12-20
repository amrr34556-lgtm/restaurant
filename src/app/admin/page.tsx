import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { getPlatformAdminContext } from '@/lib/admin/auth';
import { SuperAdminConsole } from '@/components/admin/super-admin-console';
import { Badge } from '@/components/ui/badge';

export const metadata = {
  title: 'Super Admin Control Panel',
};

export default async function SuperAdminPage() {
  const admin = await getPlatformAdminContext();

  if (!admin) {
    return (
      <div className="mx-auto max-w-lg py-20 px-6 text-center space-y-4">
        <ShieldAlert className="mx-auto h-12 w-12 text-red-600" />
        <h1 className="text-2xl font-bold text-slate-900">Platform Access Restricted</h1>
        <p className="text-sm text-slate-600">
          This route is restricted to verified RestoraX platform administrators (`platform_admins`).
          Regular tenant users and owners cannot access platform administration controls.
        </p>
        <Link
          href="/dashboard"
          className="inline-flex items-center justify-center rounded-lg bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700"
        >
          Return to Restaurant Dashboard
        </Link>
      </div>
    );
  }

  const supabase = await createClient();
  const [orgsRes, subsRes, invRes, licRes, ticketsRes, auditRes] = await Promise.all([
    supabase
      .from('organizations')
      .select('id, name, slug, status, created_at')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase.from('organization_subscriptions').select('status'),
    supabase
      .from('billing_invoices')
      .select('id, invoice_number, organization_id, plan_code, billing_cycle, total_amount, currency_code, status')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('licenses')
      .select('id, license_key, license_type, status, organization_id')
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('platform_support_tickets')
      .select('id, subject, priority, status, created_at')
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('platform_audit_logs')
      .select('id, actor_role, action, target_type, created_at')
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  const orgs = orgsRes.data ?? [];
  const subs = subsRes.data ?? [];
  const invoices = invRes.data ?? [];
  const licenses = licRes.data ?? [];
  const tickets = ticketsRes.data ?? [];

  const verifiedRevenue = invoices
    .filter((i) => i.status === 'paid')
    .reduce((sum, i) => sum + Number(i.total_amount ?? 0), 0)
    .toFixed(2);

  return (
    <div className="min-h-screen bg-slate-50 p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              RestoraX Platform Super Admin
            </h1>
            <p className="text-sm text-slate-500">
              Signed in as {admin.email} • All privileged actions are recorded in the platform audit log.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant="success">Role: {admin.role}</Badge>
            <Link
              href="/dashboard"
              className="text-sm font-medium text-orange-700 hover:underline"
            >
              Tenant Dashboard →
            </Link>
          </div>
        </div>

        <SuperAdminConsole
          adminRole={admin.role}
          kpis={{
            totalOrgs: orgs.length,
            activeOrgs: orgs.filter((o) => o.status === 'active').length,
            suspendedOrgs: orgs.filter((o) => o.status === 'suspended').length,
            activeSubs: subs.filter((s) => s.status === 'active').length,
            trialSubs: subs.filter((s) => s.status === 'trialing').length,
            verifiedRevenue,
            lifetimeLicenses: licenses.filter((l) => l.status === 'active').length,
            openTickets: tickets.filter((t) => t.status === 'open' || t.status === 'in_progress')
              .length,
          }}
          organizations={orgs}
          pendingInvoices={invoices
            .filter((i) => i.status === 'pending')
            .map((i) => ({ ...i, total_amount: String(i.total_amount) }))}
          licenses={licenses}
          tickets={tickets}
          auditLogs={auditRes.data ?? []}
        />
      </div>
    </div>
  );
}
