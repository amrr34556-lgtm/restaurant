import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import {
  CrmManager,
  type CustomerRow,
  type FeedbackRow,
  type LoyaltyLedgerRow,
  type LoyaltySettingsRow,
} from '@/components/crm/crm-manager';

export const metadata: Metadata = {
  title: 'Customer CRM & Loyalty',
};

export default async function CrmPage() {
  const tenant = await requireTenantContext();
  const supabase = await createClient();
  const orgId = tenant.organization.id;

  const [custRes, rulesRes, ledgerRes, fbRes] = await Promise.all([
    supabase
      .from('customers')
      .select(
        'id, name, phone, email, preferences, status, loyalty_points_balance, total_orders_count, total_spent, registered_at',
      )
      .eq('organization_id', orgId)
      .order('name', { ascending: true })
      .limit(200)
      .returns<CustomerRow[]>(),
    supabase
      .from('loyalty_settings')
      .select(
        'is_enabled, points_per_currency_unit, currency_value_per_point, min_redemption_points, points_expiry_days',
      )
      .eq('organization_id', orgId)
      .maybeSingle<LoyaltySettingsRow>(),
    supabase
      .from('loyalty_ledger')
      .select('id, customer_id, transaction_type, points_delta, balance_after, reason, created_at')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
      .limit(60)
      .returns<LoyaltyLedgerRow[]>(),
    supabase
      .from('customer_feedback')
      .select('id, customer_id, rating, comment, created_at')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
      .limit(50)
      .returns<FeedbackRow[]>(),
  ]);

  const canManage = hasPermission(
    { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
    'crm.manage',
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Customer CRM &amp; Loyalty
        </h1>
        <p className="text-sm text-slate-600">
          Tenant-isolated customer profiles, immutable loyalty points ledger, and guest feedback.
        </p>
      </div>

      <CrmManager
        customers={custRes.data ?? []}
        loyaltySettings={rulesRes.data ?? null}
        ledger={ledgerRes.data ?? []}
        feedback={fbRes.data ?? []}
        currencySymbol={tenant.settings?.currency_symbol ?? 'Rs'}
        canManage={canManage}
      />
    </div>
  );
}
