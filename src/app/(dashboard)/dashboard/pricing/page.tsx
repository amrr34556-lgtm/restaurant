import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import {
  PricingManager,
  type ModifierGroupRow,
  type ModifierRow,
  type ProductLiteRow,
  type ProductModifierLinkRow,
  type TaxCategoryRow,
  type TaxRateRow,
  type VariantRow,
} from '@/components/pricing/pricing-manager';

export const metadata: Metadata = {
  title: 'Variants, Modifiers & Tax Engine',
};

export default async function PricingPage() {
  const tenant = await requireTenantContext();
  const canManage = hasPermission(
    { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
    'catalog.manage',
  );

  const supabase = await createClient();
  const orgId = tenant.organization.id;

  const [taxCatsRes, taxRatesRes, productsRes, variantsRes, groupsRes, modsRes, linksRes] =
    await Promise.all([
      supabase
        .from('tax_categories')
        .select('id, name, code, description, is_default')
        .eq('organization_id', orgId)
        .order('name', { ascending: true })
        .returns<TaxCategoryRow[]>(),
      supabase
        .from('tax_rates')
        .select('id, tax_category_id, branch_id, name, rate, is_inclusive, is_active')
        .eq('organization_id', orgId)
        .order('name', { ascending: true })
        .returns<TaxRateRow[]>(),
      supabase
        .from('products')
        .select('id, name, selling_price')
        .eq('organization_id', orgId)
        .eq('is_active', true)
        .order('name', { ascending: true })
        .returns<ProductLiteRow[]>(),
      supabase
        .from('product_variants')
        .select('id, product_id, name, sku, cost_price, selling_price, tax_category_id, is_default, is_available')
        .eq('organization_id', orgId)
        .order('sort_order', { ascending: true })
        .returns<VariantRow[]>(),
      supabase
        .from('modifier_groups')
        .select('id, name, selection_type, is_required, min_selections, max_selections')
        .eq('organization_id', orgId)
        .order('sort_order', { ascending: true })
        .returns<ModifierGroupRow[]>(),
      supabase
        .from('modifiers')
        .select('id, modifier_group_id, name, price_adjustment, cost_adjustment, is_default, is_available')
        .eq('organization_id', orgId)
        .order('sort_order', { ascending: true })
        .returns<ModifierRow[]>(),
      supabase
        .from('product_modifier_groups')
        .select('product_id, modifier_group_id')
        .eq('organization_id', orgId)
        .returns<ProductModifierLinkRow[]>(),
    ]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Variants, Modifiers & Tax Engine
        </h1>
        <p className="text-sm text-slate-600">
          Configure size/portion variants, required & optional modifier groups, and multi-rate
          inclusive/exclusive tax rules.
        </p>
      </div>

      <PricingManager
        taxCategories={taxCatsRes.data ?? []}
        taxRates={taxRatesRes.data ?? []}
        products={productsRes.data ?? []}
        variants={variantsRes.data ?? []}
        modifierGroups={groupsRes.data ?? []}
        modifiers={modsRes.data ?? []}
        productModifierLinks={linksRes.data ?? []}
        branches={tenant.branches}
        currencySymbol={tenant.settings?.currency_symbol ?? 'Rs'}
        canManage={canManage}
      />
    </div>
  );
}
