import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import { Alert } from '@/components/ui/alert';
import {
  CashRegisterManager,
  type CashMovementRow,
  type CashRegisterRow,
  type CashSessionRow,
} from '@/components/payments/cash-register-manager';

export const metadata: Metadata = {
  title: 'Cash Register & Reconciliation',
};

export default async function CashRegisterPage() {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) {
    return <Alert variant="error">No active branch selected.</Alert>;
  }

  const supabase = await createClient();
  const branchId = tenant.activeBranch.id;

  const [regsRes, sessionsRes, movesRes] = await Promise.all([
    supabase
      .from('cash_registers')
      .select('id, name, code, is_active')
      .eq('organization_id', tenant.organization.id)
      .eq('branch_id', branchId)
      .order('name', { ascending: true })
      .returns<CashRegisterRow[]>(),
    supabase
      .from('cash_sessions')
      .select(
        'id, register_id, status, opening_cash, cash_in_total, cash_out_total, cash_sales_total, cash_refunds_total, expected_cash, closing_counted_cash, cash_variance, opened_at, closed_at',
      )
      .eq('organization_id', tenant.organization.id)
      .eq('branch_id', branchId)
      .order('opened_at', { ascending: false })
      .limit(20)
      .returns<CashSessionRow[]>(),
    supabase
      .from('cash_movements')
      .select('id, cash_session_id, movement_type, amount, reason, created_at')
      .eq('organization_id', tenant.organization.id)
      .eq('branch_id', branchId)
      .order('created_at', { ascending: false })
      .limit(50)
      .returns<CashMovementRow[]>(),
  ]);

  const canManage = hasPermission(
    { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
    'cash_register.manage',
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Cash Register & Reconciliation
        </h1>
        <p className="text-sm text-slate-600">
          Manage cash drawers, shift opening/closing floats, cash in/out, and cashier variance for{' '}
          <strong className="text-slate-900">
            {tenant.activeBranch.name} ({tenant.activeBranch.code})
          </strong>
          .
        </p>
      </div>

      <CashRegisterManager
        registers={regsRes.data ?? []}
        sessions={sessionsRes.data ?? []}
        movements={movesRes.data ?? []}
        currencySymbol={tenant.settings?.currency_symbol ?? 'Rs'}
        canManage={canManage}
      />
    </div>
  );
}
