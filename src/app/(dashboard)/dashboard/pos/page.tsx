import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import type { OrderType } from '@/lib/validation/settings';
import { Alert } from '@/components/ui/alert';
import {
  PosTerminal,
  type PosCategory,
  type PosModifier,
  type PosModifierGroup,
  type PosProduct,
  type PosTable,
  type PosVariant,
} from '@/components/pos/pos-terminal';

export const metadata: Metadata = {
  title: 'POS Terminal',
};

export default async function PosPage() {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) {
    return <Alert variant="error">No active branch found.</Alert>;
  }

  const supabase = await createClient();
  const orgId = tenant.organization.id;
  const branchId = tenant.activeBranch.id;

  const [catsRes, prodsRes, varsRes, linksRes, groupsRes, modsRes, tablesRes] =
    await Promise.all([
      supabase
        .from('categories')
        .select('id, name')
        .eq('organization_id', orgId)
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
        .returns<PosCategory[]>(),
      supabase
        .from('products')
        .select('id, category_id, name, sku, selling_price, is_out_of_stock, product_type')
        .eq('organization_id', orgId)
        .eq('is_active', true)
        .eq('is_available', true)
        .neq('product_type', 'inventory_only')
        .order('name', { ascending: true }),
      supabase
        .from('product_variants')
        .select('id, product_id, name, selling_price, is_default')
        .eq('organization_id', orgId)
        .eq('is_active', true)
        .eq('is_available', true)
        .order('sort_order', { ascending: true })
        .returns<PosVariant[]>(),
      supabase
        .from('product_modifier_groups')
        .select('product_id, modifier_group_id')
        .eq('organization_id', orgId),
      supabase
        .from('modifier_groups')
        .select('id, name, selection_type, is_required, min_selections, max_selections')
        .eq('organization_id', orgId)
        .eq('is_active', true)
        .returns<PosModifierGroup[]>(),
      supabase
        .from('modifiers')
        .select('id, modifier_group_id, name, price_adjustment')
        .eq('organization_id', orgId)
        .eq('is_active', true)
        .eq('is_available', true)
        .returns<PosModifier[]>(),
      supabase
        .from('dining_tables')
        .select('id, table_number, status')
        .eq('organization_id', orgId)
        .eq('branch_id', branchId)
        .eq('is_active', true)
        .order('table_number', { ascending: true })
        .returns<PosTable[]>(),
    ]);

  const links = linksRes.data ?? [];
  const products: PosProduct[] = (prodsRes.data ?? []).map((p) => ({
    id: p.id,
    category_id: p.category_id,
    name: p.name,
    sku: p.sku,
    selling_price: String(p.selling_price),
    is_out_of_stock: p.is_out_of_stock,
    product_type: p.product_type,
    modifierGroupIds: links
      .filter((l) => l.product_id === p.id)
      .map((l) => l.modifier_group_id),
  }));

  const canDiscount = hasPermission(
    { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
    'orders.discount',
  );

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">POS Terminal</h1>
        <p className="text-sm text-slate-600">
          Active branch:{' '}
          <strong className="text-slate-900">
            {tenant.activeBranch.name} ({tenant.activeBranch.code})
          </strong>
        </p>
      </div>

      <PosTerminal
        categories={catsRes.data ?? []}
        products={products}
        variants={varsRes.data ?? []}
        modifierGroups={groupsRes.data ?? []}
        modifiers={modsRes.data ?? []}
        tables={tablesRes.data ?? []}
        defaultOrderType={(tenant.settings?.default_order_type ?? 'dine_in') as OrderType}
        tableManagementEnabled={tenant.settings?.table_management_enabled ?? true}
        currencySymbol={tenant.settings?.currency_symbol ?? 'Rs'}
        defaultTaxRate={Number(tenant.settings?.default_tax_rate ?? 0)}
        taxEnabled={tenant.settings?.tax_enabled ?? true}
        canDiscount={canDiscount}
      />
    </div>
  );
}
