'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import {
  recipeIngredientSchema,
  recipeSchema,
  wastageSchema,
} from '@/lib/validation/recipes';

export interface RecipeActionState {
  error?: string;
  success?: string;
}

export async function createRecipeAction(
  _prev: RecipeActionState,
  formData: FormData,
): Promise<RecipeActionState> {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'inventory.manage',
    )
  ) {
    return { error: 'You do not have permission to manage recipes.' };
  }

  const parsed = recipeSchema.safeParse({
    productId: formData.get('productId'),
    variantId: formData.get('variantId') ?? '',
    yieldQuantity: formData.get('yieldQuantity') ?? 1,
    yieldUnit: formData.get('yieldUnit') || 'serving',
    preparationNotes: formData.get('preparationNotes') ?? '',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid recipe details.' };
  }

  const supabase = await createClient();
  const d = parsed.data;

  // Deactivate previous active version for this product/variant if one exists
  const prevQuery = supabase
    .from('recipes')
    .select('id, version')
    .eq('organization_id', tenant.organization.id)
    .eq('product_id', d.productId)
    .eq('is_active', true);

  const { data: prevRows } = d.variantId
    ? await prevQuery.eq('variant_id', d.variantId)
    : await prevQuery.is('variant_id', null);

  let nextVersion = 1;
  if (prevRows && prevRows.length > 0) {
    nextVersion = Math.max(...prevRows.map((r) => r.version)) + 1;
    await supabase
      .from('recipes')
      .update({ is_active: false })
      .in(
        'id',
        prevRows.map((r) => r.id),
      );
  }

  const { error } = await supabase.from('recipes').insert({
    organization_id: tenant.organization.id,
    product_id: d.productId,
    variant_id: d.variantId || null,
    version: nextVersion,
    yield_quantity: d.yieldQuantity.toFixed(4),
    yield_unit: d.yieldUnit,
    preparation_notes: d.preparationNotes || null,
    is_active: true,
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/recipes');
  return { success: `Recipe v${nextVersion} created.` };
}

export async function addRecipeIngredientAction(
  _prev: RecipeActionState,
  formData: FormData,
): Promise<RecipeActionState> {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'inventory.manage',
    )
  ) {
    return { error: 'Permission denied.' };
  }

  const parsed = recipeIngredientSchema.safeParse({
    recipeId: formData.get('recipeId'),
    inventoryItemId: formData.get('inventoryItemId'),
    quantity: formData.get('quantity'),
    unitCode: formData.get('unitCode'),
    notes: formData.get('notes') ?? '',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid ingredient line.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('recipe_items').upsert(
    {
      organization_id: tenant.organization.id,
      recipe_id: parsed.data.recipeId,
      inventory_item_id: parsed.data.inventoryItemId,
      quantity: parsed.data.quantity.toFixed(4),
      unit_code: parsed.data.unitCode,
      notes: parsed.data.notes || null,
    },
    { onConflict: 'recipe_id,inventory_item_id' },
  );

  if (error) return { error: error.message };

  revalidatePath('/dashboard/recipes');
  return { success: 'Ingredient added to recipe.' };
}

export async function removeRecipeIngredientAction(itemId: string): Promise<RecipeActionState> {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'inventory.manage',
    )
  ) {
    return { error: 'Permission denied.' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('recipe_items')
    .delete()
    .eq('id', itemId)
    .eq('organization_id', tenant.organization.id);

  if (error) return { error: error.message };
  revalidatePath('/dashboard/recipes');
  return { success: 'Ingredient removed.' };
}

export async function recordWastageAction(
  _prev: RecipeActionState,
  formData: FormData,
): Promise<RecipeActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'inventory.manage',
    )
  ) {
    return { error: 'Permission denied.' };
  }

  const parsed = wastageSchema.safeParse({
    inventoryItemId: formData.get('inventoryItemId'),
    quantity: formData.get('quantity'),
    reason: formData.get('reason'),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid wastage record.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('record_wastage_log', {
    p_branch_id: tenant.activeBranch.id,
    p_inventory_item_id: parsed.data.inventoryItemId,
    p_quantity: parsed.data.quantity.toFixed(4),
    p_reason: parsed.data.reason,
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/recipes');
  revalidatePath('/dashboard/inventory');
  return { success: 'Wastage recorded and deducted from stock.' };
}
