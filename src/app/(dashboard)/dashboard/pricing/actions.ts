'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import {
  modifierGroupSchema,
  modifierSchema,
  taxCategorySchema,
  taxRateSchema,
  variantSchema,
} from '@/lib/validation/pricing';

export interface PricingActionState {
  error?: string;
  success?: string;
}

function checkPermission(isOwner: boolean, permissions: readonly string[]): string | null {
  if (!hasPermission({ isOwner, permissions }, 'catalog.manage')) {
    return 'You do not have permission to manage pricing, variants, modifiers, or tax rules.';
  }
  return null;
}

export async function createTaxCategoryAction(
  _prev: PricingActionState,
  formData: FormData,
): Promise<PricingActionState> {
  const tenant = await requireTenantContext();
  const permErr = checkPermission(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const parsed = taxCategorySchema.safeParse({
    name: formData.get('name'),
    code: formData.get('code'),
    description: formData.get('description') ?? '',
    isDefault: formData.get('isDefault') === 'on',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid tax category.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('tax_categories').insert({
    organization_id: tenant.organization.id,
    name: parsed.data.name,
    code: parsed.data.code,
    description: parsed.data.description || null,
    is_default: parsed.data.isDefault,
  });

  if (error) {
    if (error.code === '23505') return { error: 'A tax category with this code already exists.' };
    return { error: error.message };
  }

  revalidatePath('/dashboard/pricing');
  return { success: `Tax category "${parsed.data.name}" created.` };
}

export async function deleteTaxCategoryAction(id: string): Promise<PricingActionState> {
  const tenant = await requireTenantContext();
  const permErr = checkPermission(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const supabase = await createClient();
  const { error } = await supabase
    .from('tax_categories')
    .delete()
    .eq('id', id)
    .eq('organization_id', tenant.organization.id);

  if (error) return { error: error.message };
  revalidatePath('/dashboard/pricing');
  return { success: 'Tax category deleted.' };
}

export async function createTaxRateAction(
  _prev: PricingActionState,
  formData: FormData,
): Promise<PricingActionState> {
  const tenant = await requireTenantContext();
  const permErr = checkPermission(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const parsed = taxRateSchema.safeParse({
    taxCategoryId: formData.get('taxCategoryId'),
    branchId: formData.get('branchId') ?? '',
    name: formData.get('name'),
    rate: formData.get('rate'),
    isInclusive: formData.get('taxMode') === 'inclusive',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid tax rate.' };
  }

  if (parsed.data.branchId && !tenant.branches.some((b) => b.id === parsed.data.branchId)) {
    return { error: 'Selected branch is not authorized.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('tax_rates').insert({
    organization_id: tenant.organization.id,
    tax_category_id: parsed.data.taxCategoryId,
    branch_id: parsed.data.branchId || null,
    name: parsed.data.name,
    rate: parsed.data.rate.toFixed(4),
    is_inclusive: parsed.data.isInclusive,
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/pricing');
  return { success: `Tax rate "${parsed.data.name}" (${parsed.data.rate}%) saved.` };
}

export async function deleteTaxRateAction(id: string): Promise<PricingActionState> {
  const tenant = await requireTenantContext();
  const permErr = checkPermission(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const supabase = await createClient();
  const { error } = await supabase
    .from('tax_rates')
    .delete()
    .eq('id', id)
    .eq('organization_id', tenant.organization.id);

  if (error) return { error: error.message };
  revalidatePath('/dashboard/pricing');
  return { success: 'Tax rate deleted.' };
}

export async function createVariantAction(
  _prev: PricingActionState,
  formData: FormData,
): Promise<PricingActionState> {
  const tenant = await requireTenantContext();
  const permErr = checkPermission(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const parsed = variantSchema.safeParse({
    productId: formData.get('productId'),
    name: formData.get('name'),
    sku: formData.get('sku') ?? '',
    costPrice: formData.get('costPrice') ?? 0,
    sellingPrice: formData.get('sellingPrice') ?? 0,
    taxCategoryId: formData.get('taxCategoryId') ?? '',
    sortOrder: formData.get('sortOrder') ?? 0,
    isDefault: formData.get('isDefault') === 'on',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid variant details.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('product_variants').insert({
    organization_id: tenant.organization.id,
    product_id: parsed.data.productId,
    name: parsed.data.name,
    sku: parsed.data.sku || null,
    cost_price: parsed.data.costPrice.toFixed(2),
    selling_price: parsed.data.sellingPrice.toFixed(2),
    tax_category_id: parsed.data.taxCategoryId || null,
    sort_order: parsed.data.sortOrder,
    is_default: parsed.data.isDefault,
  });

  if (error) {
    if (error.code === '23505') return { error: 'A variant with that SKU already exists.' };
    return { error: error.message };
  }

  revalidatePath('/dashboard/pricing');
  return { success: `Variant "${parsed.data.name}" created.` };
}

export async function deleteVariantAction(id: string): Promise<PricingActionState> {
  const tenant = await requireTenantContext();
  const permErr = checkPermission(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const supabase = await createClient();
  const { error } = await supabase
    .from('product_variants')
    .delete()
    .eq('id', id)
    .eq('organization_id', tenant.organization.id);

  if (error) return { error: error.message };
  revalidatePath('/dashboard/pricing');
  return { success: 'Variant deleted.' };
}

export async function createModifierGroupAction(
  _prev: PricingActionState,
  formData: FormData,
): Promise<PricingActionState> {
  const tenant = await requireTenantContext();
  const permErr = checkPermission(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const parsed = modifierGroupSchema.safeParse({
    name: formData.get('name'),
    selectionType: formData.get('selectionType') ?? 'multiple',
    isRequired: formData.get('isRequired') === 'on',
    minSelections: formData.get('minSelections') ?? 0,
    maxSelections: formData.get('maxSelections') ?? '',
    sortOrder: formData.get('sortOrder') ?? 0,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid modifier group.' };
  }

  const maxSel =
    parsed.data.maxSelections === '' ||
    parsed.data.maxSelections === null ||
    parsed.data.maxSelections === undefined
      ? null
      : Number(parsed.data.maxSelections);

  const supabase = await createClient();
  const { error } = await supabase.from('modifier_groups').insert({
    organization_id: tenant.organization.id,
    name: parsed.data.name,
    selection_type: parsed.data.selectionType,
    is_required: parsed.data.isRequired,
    min_selections: parsed.data.isRequired
      ? Math.max(1, parsed.data.minSelections)
      : parsed.data.minSelections,
    max_selections: parsed.data.selectionType === 'single' ? 1 : maxSel,
    sort_order: parsed.data.sortOrder,
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/pricing');
  return { success: `Modifier group "${parsed.data.name}" created.` };
}

export async function deleteModifierGroupAction(id: string): Promise<PricingActionState> {
  const tenant = await requireTenantContext();
  const permErr = checkPermission(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const supabase = await createClient();
  const { error } = await supabase
    .from('modifier_groups')
    .delete()
    .eq('id', id)
    .eq('organization_id', tenant.organization.id);

  if (error) return { error: error.message };
  revalidatePath('/dashboard/pricing');
  return { success: 'Modifier group deleted.' };
}

export async function createModifierAction(
  _prev: PricingActionState,
  formData: FormData,
): Promise<PricingActionState> {
  const tenant = await requireTenantContext();
  const permErr = checkPermission(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const parsed = modifierSchema.safeParse({
    modifierGroupId: formData.get('modifierGroupId'),
    name: formData.get('name'),
    priceAdjustment: formData.get('priceAdjustment') ?? 0,
    costAdjustment: formData.get('costAdjustment') ?? 0,
    sortOrder: formData.get('sortOrder') ?? 0,
    isDefault: formData.get('isDefault') === 'on',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid modifier option.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('modifiers').insert({
    organization_id: tenant.organization.id,
    modifier_group_id: parsed.data.modifierGroupId,
    name: parsed.data.name,
    price_adjustment: parsed.data.priceAdjustment.toFixed(2),
    cost_adjustment: parsed.data.costAdjustment.toFixed(2),
    sort_order: parsed.data.sortOrder,
    is_default: parsed.data.isDefault,
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/pricing');
  return { success: `Modifier "${parsed.data.name}" added.` };
}

export async function deleteModifierAction(id: string): Promise<PricingActionState> {
  const tenant = await requireTenantContext();
  const permErr = checkPermission(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const supabase = await createClient();
  const { error } = await supabase
    .from('modifiers')
    .delete()
    .eq('id', id)
    .eq('organization_id', tenant.organization.id);

  if (error) return { error: error.message };
  revalidatePath('/dashboard/pricing');
  return { success: 'Modifier deleted.' };
}

export async function attachModifierGroupToProductAction(
  _prev: PricingActionState,
  formData: FormData,
): Promise<PricingActionState> {
  const tenant = await requireTenantContext();
  const permErr = checkPermission(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const productId = String(formData.get('productId') ?? '');
  const modifierGroupId = String(formData.get('modifierGroupId') ?? '');

  if (!productId || !modifierGroupId) {
    return { error: 'Select both a product and a modifier group.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('product_modifier_groups').upsert(
    {
      product_id: productId,
      modifier_group_id: modifierGroupId,
      organization_id: tenant.organization.id,
    },
    { onConflict: 'product_id,modifier_group_id' },
  );

  if (error) return { error: error.message };

  revalidatePath('/dashboard/pricing');
  return { success: 'Modifier group linked to product.' };
}

export async function detachModifierGroupFromProductAction(
  productId: string,
  modifierGroupId: string,
): Promise<PricingActionState> {
  const tenant = await requireTenantContext();
  const permErr = checkPermission(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const supabase = await createClient();
  const { error } = await supabase
    .from('product_modifier_groups')
    .delete()
    .eq('product_id', productId)
    .eq('modifier_group_id', modifierGroupId)
    .eq('organization_id', tenant.organization.id);

  if (error) return { error: error.message };
  revalidatePath('/dashboard/pricing');
  return { success: 'Modifier group unlinked from product.' };
}
