import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import { Alert } from '@/components/ui/alert';
import {
  InventoryManager,
  type InventoryBalanceRow,
  type InventoryItemRow,
  type StockMovementRow,
  type UnitRow,
} from '@/components/inventory/inventory-manager';

export const metadata: Metadata = {
  title: 'Inventory & Stock Management',
};

export default async function InventoryPage() {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) {
    return <Alert variant="error">No active branch selected.</Alert>;
  }

  const supabase = await createClient();
  const orgId = tenant.organization.id;
  const branchId = tenant.activeBranch.id;

  const [unitsRes, itemsRes, balancesRes, movementsRes] = await Promise.all([
    supabase
      .from('units')
      .select('id, code, name, unit_type, base_unit_code, conversion_to_base, is_system')
      .order('is_system', { ascending: false })
      .order('code', { ascending: true })
      .returns<UnitRow[]>(),
    supabase
      .from('inventory_items')
      .select(
        'id, name, sku, category, unit_code, unit_cost, min_stock, reorder_level, supplier_name, track_expiry',
      )
      .eq('organization_id', orgId)
      .eq('is_active', true)
      .order('name', { ascending: true })
      .returns<InventoryItemRow[]>(),
    supabase
      .from('inventory_balances')
      .select('inventory_item_id, quantity_on_hand')
      .eq('organization_id', orgId)
      .eq('branch_id', branchId)
      .returns<InventoryBalanceRow[]>(),
    supabase
      .from('stock_movements')
      .select(
        'id, inventory_item_id, movement_type, quantity_delta, unit_code, balance_after, reason, expiry_date, created_at',
      )
      .eq('organization_id', orgId)
      .eq('branch_id', branchId)
      .order('created_at', { ascending: false })
      .limit(60)
      .returns<StockMovementRow[]>(),
  ]);

  const canManage = hasPermission(
    { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
    'inventory.manage',
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Inventory, Stock & Units
        </h1>
        <p className="text-sm text-slate-600">
          Branch stock balances and immutable movement ledger for{' '}
          <strong className="text-slate-900">
            {tenant.activeBranch.name} ({tenant.activeBranch.code})
          </strong>
          .
        </p>
      </div>

      <InventoryManager
        units={unitsRes.data ?? []}
        items={itemsRes.data ?? []}
        balances={balancesRes.data ?? []}
        movements={movementsRes.data ?? []}
        branches={tenant.branches}
        activeBranchId={branchId}
        currencySymbol={tenant.settings?.currency_symbol ?? 'Rs'}
        canManage={canManage}
      />
    </div>
  );
}
