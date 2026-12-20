import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import { aggregateSalesAnalytics } from '@/lib/reports/analytics';
import { Alert } from '@/components/ui/alert';
import { ReportsView } from '@/components/reports/reports-view';

export const metadata: Metadata = {
  title: 'Reports & Analytics',
};

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; branchId?: string }>;
}) {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'reports.view',
    )
  ) {
    return (
      <Alert variant="error" title="Access Restricted">
        Your role does not have permission (<code>reports.view</code>) to view financial reports and
        owner analytics.
      </Alert>
    );
  }

  const params = await searchParams;
  const nowDate = new Date();
  const today = nowDate.toISOString().slice(0, 10);
  const thirtyDaysAgoDate = new Date(nowDate);
  thirtyDaysAgoDate.setUTCDate(thirtyDaysAgoDate.getUTCDate() - 30);
  const thirtyDaysAgo = thirtyDaysAgoDate.toISOString().slice(0, 10);
  const fromDate = params.from || thirtyDaysAgo;
  const toDate = params.to || today;
  const selectedBranchId = params.branchId || 'all';

  const supabase = await createClient();
  const orgId = tenant.organization.id;

  let ordersQuery = supabase
    .from('orders')
    .select(
      'id, branch_id, items_subtotal, item_discounts_total, order_discount_total, tax_total, refunded_total, grand_total',
    )
    .eq('organization_id', orgId)
    .eq('status', 'completed')
    .gte('created_at', `${fromDate}T00:00:00Z`)
    .lte('created_at', `${toDate}T23:59:59Z`);

  let paymentsQuery = supabase
    .from('payments')
    .select('payment_method, amount')
    .eq('organization_id', orgId)
    .gte('created_at', `${fromDate}T00:00:00Z`)
    .lte('created_at', `${toDate}T23:59:59Z`);

  let cogsQuery = supabase
    .from('stock_movements')
    .select('quantity_delta, unit_cost')
    .eq('organization_id', orgId)
    .in('movement_type', ['consumption', 'wastage'])
    .gte('created_at', `${fromDate}T00:00:00Z`)
    .lte('created_at', `${toDate}T23:59:59Z`);

  let expensesQuery = supabase
    .from('expenses')
    .select('amount')
    .eq('organization_id', orgId)
    .in('status', ['approved', 'paid'])
    .gte('expense_date', fromDate)
    .lte('expense_date', toDate);

  if (selectedBranchId !== 'all') {
    ordersQuery = ordersQuery.eq('branch_id', selectedBranchId);
    paymentsQuery = paymentsQuery.eq('branch_id', selectedBranchId);
    cogsQuery = cogsQuery.eq('branch_id', selectedBranchId);
    expensesQuery = expensesQuery.eq('branch_id', selectedBranchId);
  }

  const [ordersRes, paymentsRes, cogsRes, expensesRes, invRes, balRes] = await Promise.all([
    ordersQuery,
    paymentsQuery,
    cogsQuery,
    expensesQuery,
    supabase
      .from('inventory_items')
      .select('id, name, unit_code, reorder_level')
      .eq('organization_id', orgId)
      .eq('is_active', true),
    supabase
      .from('inventory_balances')
      .select('inventory_item_id, quantity_on_hand')
      .eq('organization_id', orgId)
      .eq('branch_id', selectedBranchId !== 'all' ? selectedBranchId : (tenant.activeBranch?.id ?? '')),
  ]);

  const orders = ordersRes.data ?? [];
  const orderIds = orders.map((o) => o.id);
  const itemsRes =
    orderIds.length > 0
      ? await supabase
          .from('order_items')
          .select('product_name, quantity, line_total')
          .in('order_id', orderIds)
      : { data: [] };

  const cogsTotal = (cogsRes.data ?? []).reduce(
    (sum, m) => sum + Math.abs(Number(m.quantity_delta ?? 0)) * Number(m.unit_cost ?? 0),
    0,
  );
  const operatingExpenses = (expensesRes.data ?? []).reduce(
    (sum, e) => sum + Number(e.amount ?? 0),
    0,
  );

  const analytics = aggregateSalesAnalytics({
    orders,
    items: itemsRes.data ?? [],
    payments: paymentsRes.data ?? [],
    cogsTotal,
    operatingExpenses,
  });

  const balMap = new Map((balRes.data ?? []).map((b) => [b.inventory_item_id, Number(b.quantity_on_hand)]));
  const lowStockItems = (invRes.data ?? [])
    .map((item) => ({
      name: item.name,
      onHand: balMap.get(item.id) ?? 0,
      reorderLevel: Number(item.reorder_level ?? 0),
      unit: item.unit_code,
    }))
    .filter((i) => i.onHand <= i.reorderLevel)
    .slice(0, 10);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Reports, Analytics &amp; Owner Dashboard
        </h1>
        <p className="text-sm text-slate-600">
          Server-aggregated sales, COGS, expense, and inventory analytics reconciled against live
          database transactions.
        </p>
      </div>

      <ReportsView
        analytics={analytics}
        branches={tenant.branches.map((b) => ({ id: b.id, name: b.name, code: b.code }))}
        selectedBranchId={selectedBranchId}
        fromDate={fromDate}
        toDate={toDate}
        lowStockItems={lowStockItems}
        currencySymbol={tenant.settings?.currency_symbol ?? 'Rs'}
      />
    </div>
  );
}
