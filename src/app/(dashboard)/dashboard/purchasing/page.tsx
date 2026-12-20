import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import { Alert } from '@/components/ui/alert';
import {
  PurchasingManager,
  type InvItemOption,
  type PoItemRow,
  type PurchaseOrderRow,
  type SupplierLedgerRow,
  type SupplierRow,
} from '@/components/purchasing/purchasing-manager';

export const metadata: Metadata = {
  title: 'Suppliers & Purchasing',
};

export default async function PurchasingPage() {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) {
    return <Alert variant="error">No active branch selected.</Alert>;
  }

  const supabase = await createClient();
  const orgId = tenant.organization.id;
  const branchId = tenant.activeBranch.id;

  const [supRes, poRes, poItemsRes, ledRes, invRes] = await Promise.all([
    supabase
      .from('suppliers')
      .select('id, name, contact_name, phone, email, current_balance, status')
      .eq('organization_id', orgId)
      .order('name', { ascending: true })
      .returns<SupplierRow[]>(),
    supabase
      .from('purchase_orders')
      .select(
        'id, supplier_id, po_number, status, expected_delivery_date, supplier_invoice_number, grand_total, created_at',
      )
      .eq('organization_id', orgId)
      .eq('branch_id', branchId)
      .order('created_at', { ascending: false })
      .limit(50)
      .returns<PurchaseOrderRow[]>(),
    supabase
      .from('purchase_order_items')
      .select(
        'id, purchase_order_id, inventory_item_id, ordered_quantity, received_quantity, damaged_quantity, unit_code, unit_cost, line_total',
      )
      .eq('organization_id', orgId)
      .returns<PoItemRow[]>(),
    supabase
      .from('supplier_ledger')
      .select('id, supplier_id, entry_type, amount_delta, balance_after, notes, created_at')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
      .limit(60)
      .returns<SupplierLedgerRow[]>(),
    supabase
      .from('inventory_items')
      .select('id, name, unit_code, unit_cost')
      .eq('organization_id', orgId)
      .eq('is_active', true)
      .order('name', { ascending: true })
      .returns<InvItemOption[]>(),
  ]);

  const canManage = hasPermission(
    { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
    'purchasing.manage',
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Suppliers, Purchase Orders & Receiving
        </h1>
        <p className="text-sm text-slate-600">
          Purchasing and goods receiving for{' '}
          <strong className="text-slate-900">
            {tenant.activeBranch.name} ({tenant.activeBranch.code})
          </strong>
          .
        </p>
      </div>

      <PurchasingManager
        suppliers={supRes.data ?? []}
        purchaseOrders={poRes.data ?? []}
        poItems={poItemsRes.data ?? []}
        ledger={ledRes.data ?? []}
        inventoryItems={invRes.data ?? []}
        currencySymbol={tenant.settings?.currency_symbol ?? 'Rs'}
        canManage={canManage}
      />
    </div>
  );
}
