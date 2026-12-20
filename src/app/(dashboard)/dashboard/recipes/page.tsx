import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import type { UnitSpec } from '@/lib/validation/inventory';
import { Alert } from '@/components/ui/alert';
import {
  RecipesManager,
  type InvItemLiteRow,
  type RecipeItemRow,
  type RecipeProductRow,
  type RecipeRow,
  type RecipeVariantRow,
  type WastageLogRow,
} from '@/components/recipes/recipes-manager';

export const metadata: Metadata = {
  title: 'Recipes, Costing & Wastage',
};

export default async function RecipesPage() {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) {
    return <Alert variant="error">No active branch selected.</Alert>;
  }

  const supabase = await createClient();
  const orgId = tenant.organization.id;
  const branchId = tenant.activeBranch.id;

  const [prodsRes, varsRes, recipesRes, recItemsRes, invRes, unitsRes, wasteRes] =
    await Promise.all([
      supabase
        .from('products')
        .select('id, name, selling_price')
        .eq('organization_id', orgId)
        .eq('is_active', true)
        .order('name', { ascending: true })
        .returns<RecipeProductRow[]>(),
      supabase
        .from('product_variants')
        .select('id, product_id, name, selling_price')
        .eq('organization_id', orgId)
        .eq('is_active', true)
        .returns<RecipeVariantRow[]>(),
      supabase
        .from('recipes')
        .select('id, product_id, variant_id, version, yield_quantity, yield_unit, preparation_notes, is_active')
        .eq('organization_id', orgId)
        .order('created_at', { ascending: false })
        .returns<RecipeRow[]>(),
      supabase
        .from('recipe_items')
        .select('id, recipe_id, inventory_item_id, quantity, unit_code, notes')
        .eq('organization_id', orgId)
        .returns<RecipeItemRow[]>(),
      supabase
        .from('inventory_items')
        .select('id, name, unit_code, unit_cost')
        .eq('organization_id', orgId)
        .eq('is_active', true)
        .order('name', { ascending: true })
        .returns<InvItemLiteRow[]>(),
      supabase
        .from('units')
        .select('code, unit_type, base_unit_code, conversion_to_base')
        .order('code', { ascending: true }),
      supabase
        .from('wastage_logs')
        .select('id, inventory_item_id, quantity, unit_code, total_cost, reason, approval_status, created_at')
        .eq('organization_id', orgId)
        .eq('branch_id', branchId)
        .order('created_at', { ascending: false })
        .limit(50)
        .returns<WastageLogRow[]>(),
    ]);

  const unitSpecs: UnitSpec[] = (unitsRes.data ?? []).map((u) => ({
    code: u.code,
    unitType: u.unit_type as UnitSpec['unitType'],
    baseUnitCode: u.base_unit_code,
    conversionToBase: Number(u.conversion_to_base),
  }));

  const canManage = hasPermission(
    { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
    'inventory.manage',
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Recipes, Ingredient Costing & Wastage
        </h1>
        <p className="text-sm text-slate-600">
          Define versioned product recipes for automatic order stock deduction and track wastage
          costs for{' '}
          <strong className="text-slate-900">
            {tenant.activeBranch.name} ({tenant.activeBranch.code})
          </strong>
          .
        </p>
      </div>

      <RecipesManager
        products={prodsRes.data ?? []}
        variants={varsRes.data ?? []}
        recipes={recipesRes.data ?? []}
        recipeItems={recItemsRes.data ?? []}
        inventoryItems={invRes.data ?? []}
        units={unitSpecs}
        wastageLogs={wasteRes.data ?? []}
        currencySymbol={tenant.settings?.currency_symbol ?? 'Rs'}
        canManage={canManage}
      />
    </div>
  );
}
