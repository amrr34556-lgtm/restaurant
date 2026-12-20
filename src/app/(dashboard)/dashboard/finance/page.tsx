import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import { computeFinancialSummary } from '@/lib/validation/finance';
import { Alert } from '@/components/ui/alert';
import {
  FinanceManager,
  type ExpenseRow,
  type FinancialTxRow,
} from '@/components/finance/finance-manager';

export const metadata: Metadata = {
  title: 'Expenses, Finance & Cash Flow',
};

export default async function FinancePage() {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) {
    return <Alert variant="error">No active branch selected.</Alert>;
  }

  const supabase = await createClient();
  const orgId = tenant.organization.id;
  const branchId = tenant.activeBranch.id;

  const [ordersRes, cogsRes, expensesRes, txRes] = await Promise.all([
    supabase
      .from('orders')
      .select('items_subtotal, item_discounts_total, order_discount_total, tax_total, refunded_total')
      .eq('organization_id', orgId)
      .eq('branch_id', branchId)
      .eq('status', 'completed'),
    supabase
      .from('stock_movements')
      .select('quantity_delta, unit_cost')
      .eq('organization_id', orgId)
      .eq('branch_id', branchId)
      .in('movement_type', ['consumption', 'wastage']),
    supabase
      .from('expenses')
      .select('id, category, title, description, amount, expense_date, status, payment_method, rejection_reason')
      .eq('organization_id', orgId)
      .eq('branch_id', branchId)
      .order('expense_date', { ascending: false })
      .limit(100)
      .returns<ExpenseRow[]>(),
    supabase
      .from('financial_transactions')
      .select('id, transaction_type, direction, account_category, amount, payment_method, notes, occurred_at')
      .eq('organization_id', orgId)
      .eq('branch_id', branchId)
      .order('occurred_at', { ascending: false })
      .limit(100)
      .returns<FinancialTxRow[]>(),
  ]);

  let grossSales = 0;
  let discountsTotal = 0;
  let taxesCollected = 0;
  let refundsTotal = 0;

  for (const o of ordersRes.data ?? []) {
    grossSales += Number(o.items_subtotal ?? 0);
    discountsTotal += Number(o.item_discounts_total ?? 0) + Number(o.order_discount_total ?? 0);
    taxesCollected += Number(o.tax_total ?? 0);
    refundsTotal += Number(o.refunded_total ?? 0);
  }

  let cogsTotal = 0;
  for (const m of cogsRes.data ?? []) {
    cogsTotal += Math.abs(Number(m.quantity_delta ?? 0)) * Number(m.unit_cost ?? 0);
  }

  const expenses = expensesRes.data ?? [];
  const operatingExpenses = expenses
    .filter((e) => e.status === 'approved' || e.status === 'paid')
    .reduce((sum, e) => sum + Number(e.amount ?? 0), 0);

  const summary = computeFinancialSummary({
    grossSales: grossSales.toFixed(2),
    discountsTotal: discountsTotal.toFixed(2),
    refundsTotal: refundsTotal.toFixed(2),
    taxesCollected: taxesCollected.toFixed(2),
    cogsTotal: cogsTotal.toFixed(2),
    operatingExpenses: operatingExpenses.toFixed(2),
  });

  const subject = {
    isOwner: tenant.membership.is_owner,
    permissions: tenant.permissions,
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Expenses, Finance &amp; Cash Flow
        </h1>
        <p className="text-sm text-slate-600">
          Financial summary and expense approvals for{' '}
          <strong className="text-slate-900">
            {tenant.activeBranch.name} ({tenant.activeBranch.code})
          </strong>
          .
        </p>
      </div>

      <FinanceManager
        summary={summary}
        expenses={expenses}
        transactions={txRes.data ?? []}
        currencySymbol={tenant.settings?.currency_symbol ?? 'Rs'}
        canManage={hasPermission(subject, 'finance.manage')}
        canApprove={hasPermission(subject, 'finance.approve')}
      />
    </div>
  );
}
