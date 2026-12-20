import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import {
  evaluateSubscriptionAccess,
  type ModuleFeatureKey,
  type SubscriptionPlanEntitlements,
  type SubscriptionStatus,
} from '@/lib/billing/entitlements';
import { BillingManager, type BillingInvoiceRow } from '@/components/billing/billing-manager';

export const metadata = {
  title: 'Subscriptions & Billing',
};

export default async function BillingPage() {
  const tenant = await requireTenantContext();
  const supabase = await createClient();
  const orgId = tenant.organization.id;

  const canManageBilling = hasPermission(
    { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
    'billing.manage',
  );

  const [plansRes, subRes, invoicesRes, branchesRes, membersRes, devicesRes, productsRes] =
    await Promise.all([
      supabase
        .from('subscription_plans')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
      supabase
        .from('organization_subscriptions')
        .select('plan_id, billing_cycle, status, current_period_end, grace_period_ends_at')
        .eq('organization_id', orgId)
        .maybeSingle(),
      supabase
        .from('billing_invoices')
        .select(
          'id, invoice_number, plan_code, billing_cycle, subtotal, discount_amount, total_amount, currency_code, status, payment_verification_mode, created_at',
        )
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('branches')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', orgId),
      supabase
        .from('memberships')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', orgId),
      supabase
        .from('pos_devices')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', orgId),
      supabase
        .from('products')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', orgId),
    ]);

  const plans: SubscriptionPlanEntitlements[] = (plansRes.data ?? []).map((p) => {
    const rawMods = (p.modules ?? {}) as Partial<Record<ModuleFeatureKey, boolean>>;
    return {
      code: p.code,
      name: p.name,
      monthlyPrice: String(p.monthly_price),
      annualPrice: String(p.annual_price),
      currencyCode: p.currency_code,
      maxBranches: p.max_branches,
      maxUsers: p.max_users,
      maxPosDevices: p.max_pos_devices,
      maxProducts: p.max_products,
      storageLimitMb: p.storage_limit_mb,
      modules: {
        inventory: Boolean(rawMods.inventory),
        kds: Boolean(rawMods.kds),
        reports: Boolean(rawMods.reports),
        qr_menu: Boolean(rawMods.qr_menu),
        online_ordering: Boolean(rawMods.online_ordering),
      },
      supportLevel: p.support_level,
    };
  });

  const currentPlanRow = subRes.data
    ? (plansRes.data ?? []).find((p) => p.id === subRes.data?.plan_id)
    : null;

  const accessDecision = evaluateSubscriptionAccess(
    subRes.data
      ? {
          status: subRes.data.status as SubscriptionStatus,
          billingCycle: subRes.data.billing_cycle as 'monthly' | 'annual',
          currentPeriodEnd: subRes.data.current_period_end,
          gracePeriodEndsAt: subRes.data.grace_period_ends_at,
        }
      : null,
  );

  const invoices: BillingInvoiceRow[] = (invoicesRes.data ?? []).map((inv) => ({
    id: inv.id,
    invoice_number: inv.invoice_number,
    plan_code: inv.plan_code,
    billing_cycle: inv.billing_cycle,
    subtotal: String(inv.subtotal),
    discount_amount: String(inv.discount_amount),
    total_amount: String(inv.total_amount),
    currency_code: inv.currency_code,
    status: inv.status,
    payment_verification_mode: inv.payment_verification_mode,
    created_at: inv.created_at,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Subscriptions, Billing &amp; Entitlements
        </h1>
        <p className="text-sm text-slate-500">
          Manage your SaaS plan, inspect server-enforced resource limits, and track verifiable billing invoices.
        </p>
      </div>

      <BillingManager
        plans={plans}
        currentPlanCode={currentPlanRow?.code ?? null}
        subscriptionStatus={subRes.data?.status ?? null}
        currentPeriodEnd={subRes.data?.current_period_end ?? null}
        accessDecision={accessDecision}
        usage={{
          branches: branchesRes.count ?? 0,
          users: membersRes.count ?? 0,
          posDevices: devicesRes.count ?? 0,
          products: productsRes.count ?? 0,
        }}
        invoices={invoices}
        canManageBilling={canManageBilling}
      />
    </div>
  );
}
