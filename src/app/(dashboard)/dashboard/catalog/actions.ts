'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import { slugify } from '@/lib/utils';
import {
  categorySchema,
  menuSchema,
  productSchema,
  validateCatalogImageFile,
} from '@/lib/validation/catalog';

export interface CatalogActionState {
  error?: string;
  success?: string;
}

function assertCatalogManage(isOwner: boolean, permissions: readonly string[]): string | null {
  if (!hasPermission({ isOwner, permissions }, 'catalog.manage')) {
    return 'You do not have permission to manage the product catalog.';
  }
  return null;
}

function buildSchedule(start?: string, end?: string): Record<string, string> {
  const s = start?.trim();
  const e = end?.trim();
  if (s && e) return { start: s, end: e };
  return {};
}

// ============================================================================
// CATEGORIES
// ============================================================================

export async function createCategoryAction(
  _prev: CatalogActionState,
  formData: FormData,
): Promise<CatalogActionState> {
  const tenant = await requireTenantContext();
  const permErr = assertCatalogManage(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const branchIds = formData.getAll('branchIds').map(String).filter(Boolean);
  const parsed = categorySchema.safeParse({
    name: formData.get('name'),
    description: formData.get('description') ?? '',
    sortOrder: formData.get('sortOrder') ?? 0,
    isActive: formData.get('isActive') !== 'off',
    branchIds,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid category details.' };
  }

  const baseSlug = slugify(parsed.data.name) || `category-${Date.now()}`;
  const supabase = await createClient();

  const { data: created, error } = await supabase
    .from('categories')
    .insert({
      organization_id: tenant.organization.id,
      name: parsed.data.name,
      slug: baseSlug,
      description: parsed.data.description || null,
      sort_order: parsed.data.sortOrder,
      is_active: parsed.data.isActive,
    })
    .select('id')
    .single();

  if (error) {
    if (error.code === '23505') {
      return { error: 'A category with a similar name already exists.' };
    }
    return { error: error.message };
  }

  const authorizedBranchIds = new Set(tenant.branches.map((b) => b.id));
  const targetBranches =
    parsed.data.branchIds.length > 0
      ? parsed.data.branchIds.filter((id) => authorizedBranchIds.has(id))
      : tenant.branches.map((b) => b.id);

  if (created?.id && targetBranches.length > 0) {
    await supabase.from('category_branch_availability').insert(
      targetBranches.map((branchId) => ({
        category_id: created.id,
        branch_id: branchId,
        organization_id: tenant.organization.id,
        is_available: true,
      })),
    );
  }

  revalidatePath('/dashboard/catalog/categories');
  revalidatePath('/dashboard/catalog');
  return { success: `Category "${parsed.data.name}" created.` };
}

export async function updateCategoryAction(
  categoryId: string,
  formData: FormData,
): Promise<CatalogActionState> {
  const tenant = await requireTenantContext();
  const permErr = assertCatalogManage(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const branchIds = formData.getAll('branchIds').map(String).filter(Boolean);
  const parsed = categorySchema.safeParse({
    name: formData.get('name'),
    description: formData.get('description') ?? '',
    sortOrder: formData.get('sortOrder') ?? 0,
    isActive: formData.get('isActive') === 'on',
    branchIds,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid category details.' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('categories')
    .update({
      name: parsed.data.name,
      description: parsed.data.description || null,
      sort_order: parsed.data.sortOrder,
      is_active: parsed.data.isActive,
    })
    .eq('id', categoryId)
    .eq('organization_id', tenant.organization.id);

  if (error) return { error: error.message };

  const authorizedBranchIds = new Set(tenant.branches.map((b) => b.id));
  const selected = new Set(
    parsed.data.branchIds.filter((id) => authorizedBranchIds.has(id)),
  );

  for (const branch of tenant.branches) {
    await supabase.from('category_branch_availability').upsert(
      {
        category_id: categoryId,
        branch_id: branch.id,
        organization_id: tenant.organization.id,
        is_available: selected.has(branch.id),
      },
      { onConflict: 'category_id,branch_id' },
    );
  }

  revalidatePath('/dashboard/catalog/categories');
  revalidatePath('/dashboard/catalog');
  return { success: `Category "${parsed.data.name}" updated.` };
}

export async function uploadCategoryImageAction(
  categoryId: string,
  formData: FormData,
): Promise<CatalogActionState> {
  const tenant = await requireTenantContext();
  const permErr = assertCatalogManage(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const file = formData.get('image');
  if (!(file instanceof File)) {
    return { error: 'Select a PNG, JPEG, or WebP image.' };
  }

  const check = validateCatalogImageFile({ size: file.size, type: file.type });
  if (!check.ok) return { error: check.error };

  const supabase = await createClient();
  const objectPath = `${tenant.organization.id}/categories/${categoryId}.${check.extension}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadErr } = await supabase.storage
    .from('catalog-assets')
    .upload(objectPath, buffer, { contentType: file.type, upsert: true });

  if (uploadErr) {
    return {
      error: `Upload failed: ${uploadErr.message}. Ensure migration 0005_categories_and_products.sql is applied.`,
    };
  }

  const { data: urlData } = supabase.storage
    .from('catalog-assets')
    .getPublicUrl(objectPath);

  const { error: updateErr } = await supabase
    .from('categories')
    .update({ image_url: `${urlData.publicUrl}?v=${Date.now()}` })
    .eq('id', categoryId)
    .eq('organization_id', tenant.organization.id);

  if (updateErr) return { error: updateErr.message };

  revalidatePath('/dashboard/catalog/categories');
  return { success: 'Category image uploaded.' };
}

export async function deleteCategoryAction(categoryId: string): Promise<CatalogActionState> {
  const tenant = await requireTenantContext();
  const permErr = assertCatalogManage(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const supabase = await createClient();
  const { count } = await supabase
    .from('products')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', tenant.organization.id)
    .eq('category_id', categoryId);

  if (count && count > 0) {
    return {
      error: `Cannot delete category while ${count} product(s) belong to it. Deactivate the category or reassign those products first.`,
    };
  }

  const { error } = await supabase
    .from('categories')
    .delete()
    .eq('id', categoryId)
    .eq('organization_id', tenant.organization.id);

  if (error) return { error: error.message };

  revalidatePath('/dashboard/catalog/categories');
  revalidatePath('/dashboard/catalog');
  return { success: 'Category deleted.' };
}

// ============================================================================
// PRODUCTS
// ============================================================================

export async function createProductAction(
  _prev: CatalogActionState,
  formData: FormData,
): Promise<CatalogActionState> {
  const tenant = await requireTenantContext();
  const permErr = assertCatalogManage(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const branchIds = formData.getAll('branchIds').map(String).filter(Boolean);
  const parsed = productSchema.safeParse({
    name: formData.get('name'),
    description: formData.get('description') ?? '',
    sku: formData.get('sku') ?? '',
    barcode: formData.get('barcode') ?? '',
    categoryId: formData.get('categoryId') ?? '',
    costPrice: formData.get('costPrice') ?? 0,
    sellingPrice: formData.get('sellingPrice') ?? 0,
    taxExempt: formData.get('taxExempt') === 'on',
    taxRateOverride: formData.get('taxRateOverride') ?? '',
    taxInclusive: formData.get('taxInclusive') ?? 'inherit',
    preparationStation: formData.get('preparationStation') ?? 'main_kitchen',
    productType: formData.get('productType') ?? 'standard',
    trackInventory: formData.get('trackInventory') === 'on',
    isAvailable: formData.get('isAvailable') === 'on',
    isOutOfStock: formData.get('isOutOfStock') === 'on',
    isActive: true,
    scheduleStart: formData.get('scheduleStart') ?? '',
    scheduleEnd: formData.get('scheduleEnd') ?? '',
    branchIds,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid product details.' };
  }

  const supabase = await createClient();
  const slug = `${slugify(parsed.data.name) || 'product'}-${Date.now().toString(36).slice(-4)}`;

  const taxInclusiveVal =
    parsed.data.taxInclusive === 'inherit'
      ? null
      : parsed.data.taxInclusive === 'inclusive';

  const taxRateVal =
    parsed.data.taxRateOverride === '' ||
    parsed.data.taxRateOverride === null ||
    parsed.data.taxRateOverride === undefined
      ? null
      : Number(parsed.data.taxRateOverride).toFixed(4);

  const { data: created, error } = await supabase
    .from('products')
    .insert({
      organization_id: tenant.organization.id,
      category_id: parsed.data.categoryId || null,
      name: parsed.data.name,
      slug,
      description: parsed.data.description || null,
      sku: parsed.data.sku || null,
      barcode: parsed.data.barcode || null,
      cost_price: parsed.data.costPrice.toFixed(2),
      selling_price: parsed.data.sellingPrice.toFixed(2),
      tax_exempt: parsed.data.taxExempt,
      tax_rate_override: taxRateVal,
      tax_inclusive: taxInclusiveVal,
      preparation_station: parsed.data.preparationStation,
      product_type: parsed.data.productType,
      track_inventory: parsed.data.trackInventory,
      is_available: parsed.data.isAvailable,
      is_out_of_stock: parsed.data.isOutOfStock,
      is_active: true,
      availability_schedule: buildSchedule(
        parsed.data.scheduleStart,
        parsed.data.scheduleEnd,
      ),
    })
    .select('id')
    .single();

  if (error) {
    if (error.code === '23505') {
      return { error: 'A product with this SKU or barcode already exists.' };
    }
    return { error: error.message };
  }

  // Optional initial image upload
  const imageFile = formData.get('image');
  if (created?.id && imageFile instanceof File && imageFile.size > 0) {
    const imgCheck = validateCatalogImageFile({
      size: imageFile.size,
      type: imageFile.type,
    });
    if (imgCheck.ok) {
      const objectPath = `${tenant.organization.id}/products/${created.id}.${imgCheck.extension}`;
      const buffer = Buffer.from(await imageFile.arrayBuffer());
      const { error: upErr } = await supabase.storage
        .from('catalog-assets')
        .upload(objectPath, buffer, { contentType: imageFile.type, upsert: true });
      if (!upErr) {
        const { data: urlData } = supabase.storage
          .from('catalog-assets')
          .getPublicUrl(objectPath);
        await supabase
          .from('products')
          .update({ image_url: `${urlData.publicUrl}?v=${Date.now()}` })
          .eq('id', created.id)
          .eq('organization_id', tenant.organization.id);
      }
    }
  }

  // Branch availability
  const authorizedBranchIds = new Set(tenant.branches.map((b) => b.id));
  const selected = new Set(
    parsed.data.branchIds.filter((id) => authorizedBranchIds.has(id)),
  );
  const useAll = selected.size === 0;

  if (created?.id && tenant.branches.length > 0) {
    await supabase.from('product_branch_availability').insert(
      tenant.branches.map((branch) => ({
        product_id: created.id,
        branch_id: branch.id,
        organization_id: tenant.organization.id,
        is_available: useAll ? true : selected.has(branch.id),
        is_out_of_stock: parsed.data.isOutOfStock,
      })),
    );
  }

  revalidatePath('/dashboard/catalog');
  redirect(`/dashboard/catalog/${created.id}`);
}

export async function updateProductAction(
  productId: string,
  _prev: CatalogActionState,
  formData: FormData,
): Promise<CatalogActionState> {
  const tenant = await requireTenantContext();
  const permErr = assertCatalogManage(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const branchIds = formData.getAll('branchIds').map(String).filter(Boolean);
  const parsed = productSchema.safeParse({
    name: formData.get('name'),
    description: formData.get('description') ?? '',
    sku: formData.get('sku') ?? '',
    barcode: formData.get('barcode') ?? '',
    categoryId: formData.get('categoryId') ?? '',
    costPrice: formData.get('costPrice') ?? 0,
    sellingPrice: formData.get('sellingPrice') ?? 0,
    taxExempt: formData.get('taxExempt') === 'on',
    taxRateOverride: formData.get('taxRateOverride') ?? '',
    taxInclusive: formData.get('taxInclusive') ?? 'inherit',
    preparationStation: formData.get('preparationStation') ?? 'main_kitchen',
    productType: formData.get('productType') ?? 'standard',
    trackInventory: formData.get('trackInventory') === 'on',
    isAvailable: formData.get('isAvailable') === 'on',
    isOutOfStock: formData.get('isOutOfStock') === 'on',
    isActive: formData.get('isActive') === 'on',
    scheduleStart: formData.get('scheduleStart') ?? '',
    scheduleEnd: formData.get('scheduleEnd') ?? '',
    branchIds,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid product details.' };
  }

  const supabase = await createClient();
  const taxInclusiveVal =
    parsed.data.taxInclusive === 'inherit'
      ? null
      : parsed.data.taxInclusive === 'inclusive';

  const taxRateVal =
    parsed.data.taxRateOverride === '' ||
    parsed.data.taxRateOverride === null ||
    parsed.data.taxRateOverride === undefined
      ? null
      : Number(parsed.data.taxRateOverride).toFixed(4);

  const { error } = await supabase
    .from('products')
    .update({
      category_id: parsed.data.categoryId || null,
      name: parsed.data.name,
      description: parsed.data.description || null,
      sku: parsed.data.sku || null,
      barcode: parsed.data.barcode || null,
      cost_price: parsed.data.costPrice.toFixed(2),
      selling_price: parsed.data.sellingPrice.toFixed(2),
      tax_exempt: parsed.data.taxExempt,
      tax_rate_override: taxRateVal,
      tax_inclusive: taxInclusiveVal,
      preparation_station: parsed.data.preparationStation,
      product_type: parsed.data.productType,
      track_inventory: parsed.data.trackInventory,
      is_available: parsed.data.isAvailable,
      is_out_of_stock: parsed.data.isOutOfStock,
      is_active: parsed.data.isActive,
      availability_schedule: buildSchedule(
        parsed.data.scheduleStart,
        parsed.data.scheduleEnd,
      ),
    })
    .eq('id', productId)
    .eq('organization_id', tenant.organization.id);

  if (error) {
    if (error.code === '23505') {
      return { error: 'Another product already uses that SKU or barcode.' };
    }
    return { error: error.message };
  }

  const authorizedBranchIds = new Set(tenant.branches.map((b) => b.id));
  const selected = new Set(
    parsed.data.branchIds.filter((id) => authorizedBranchIds.has(id)),
  );

  for (const branch of tenant.branches) {
    await supabase.from('product_branch_availability').upsert(
      {
        product_id: productId,
        branch_id: branch.id,
        organization_id: tenant.organization.id,
        is_available: selected.has(branch.id),
      },
      { onConflict: 'product_id,branch_id' },
    );
  }

  revalidatePath('/dashboard/catalog');
  revalidatePath(`/dashboard/catalog/${productId}`);
  return { success: 'Product saved.' };
}

export async function uploadProductImageAction(
  productId: string,
  _prev: CatalogActionState,
  formData: FormData,
): Promise<CatalogActionState> {
  const tenant = await requireTenantContext();
  const permErr = assertCatalogManage(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const file = formData.get('image');
  if (!(file instanceof File)) {
    return { error: 'Select a PNG, JPEG, or WebP image.' };
  }

  const check = validateCatalogImageFile({ size: file.size, type: file.type });
  if (!check.ok) return { error: check.error };

  const supabase = await createClient();
  const objectPath = `${tenant.organization.id}/products/${productId}.${check.extension}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadErr } = await supabase.storage
    .from('catalog-assets')
    .upload(objectPath, buffer, { contentType: file.type, upsert: true });

  if (uploadErr) {
    return {
      error: `Upload failed: ${uploadErr.message}. Ensure migration 0005_categories_and_products.sql is applied.`,
    };
  }

  const { data: urlData } = supabase.storage
    .from('catalog-assets')
    .getPublicUrl(objectPath);

  const { error: updateErr } = await supabase
    .from('products')
    .update({ image_url: `${urlData.publicUrl}?v=${Date.now()}` })
    .eq('id', productId)
    .eq('organization_id', tenant.organization.id);

  if (updateErr) return { error: updateErr.message };

  revalidatePath('/dashboard/catalog');
  revalidatePath(`/dashboard/catalog/${productId}`);
  return { success: 'Product image updated.' };
}

export async function toggleProductOutOfStockAction(
  productId: string,
  nextOutOfStock: boolean,
): Promise<CatalogActionState> {
  const tenant = await requireTenantContext();
  const permErr = assertCatalogManage(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const supabase = await createClient();
  const { error } = await supabase
    .from('products')
    .update({ is_out_of_stock: nextOutOfStock })
    .eq('id', productId)
    .eq('organization_id', tenant.organization.id);

  if (error) return { error: error.message };

  revalidatePath('/dashboard/catalog');
  revalidatePath(`/dashboard/catalog/${productId}`);
  return { success: nextOutOfStock ? 'Marked out of stock.' : 'Marked in stock.' };
}

export async function deleteProductAction(productId: string): Promise<void> {
  const tenant = await requireTenantContext();
  const permErr = assertCatalogManage(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return;

  const supabase = await createClient();
  await supabase
    .from('products')
    .delete()
    .eq('id', productId)
    .eq('organization_id', tenant.organization.id);

  revalidatePath('/dashboard/catalog');
  redirect('/dashboard/catalog');
}

// ============================================================================
// MENUS
// ============================================================================

export async function createMenuAction(
  _prev: CatalogActionState,
  formData: FormData,
): Promise<CatalogActionState> {
  const tenant = await requireTenantContext();
  const permErr = assertCatalogManage(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const parsed = menuSchema.safeParse({
    name: formData.get('name'),
    description: formData.get('description') ?? '',
    isActive: formData.get('isActive') !== 'off',
    categoryIds: formData.getAll('categoryIds').map(String).filter(Boolean),
    branchIds: formData.getAll('branchIds').map(String).filter(Boolean),
    scheduleStart: formData.get('scheduleStart') ?? '',
    scheduleEnd: formData.get('scheduleEnd') ?? '',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid menu details.' };
  }

  const supabase = await createClient();
  const { data: created, error } = await supabase
    .from('menus')
    .insert({
      organization_id: tenant.organization.id,
      name: parsed.data.name,
      description: parsed.data.description || null,
      is_active: parsed.data.isActive,
      availability_schedule: buildSchedule(
        parsed.data.scheduleStart,
        parsed.data.scheduleEnd,
      ),
    })
    .select('id')
    .single();

  if (error) return { error: error.message };

  if (created?.id && parsed.data.categoryIds.length > 0) {
    await supabase.from('menu_categories').insert(
      parsed.data.categoryIds.map((categoryId, idx) => ({
        menu_id: created.id,
        category_id: categoryId,
        organization_id: tenant.organization.id,
        sort_order: idx,
      })),
    );
  }

  const authorizedBranchIds = new Set(tenant.branches.map((b) => b.id));
  const selectedBranches = parsed.data.branchIds.filter((id) =>
    authorizedBranchIds.has(id),
  );
  const targetBranches =
    selectedBranches.length > 0
      ? selectedBranches
      : tenant.branches.map((b) => b.id);

  if (created?.id && targetBranches.length > 0) {
    await supabase.from('menu_branch_availability').insert(
      targetBranches.map((branchId) => ({
        menu_id: created.id,
        branch_id: branchId,
        organization_id: tenant.organization.id,
        is_available: true,
      })),
    );
  }

  revalidatePath('/dashboard/catalog/menus');
  return { success: `Menu "${parsed.data.name}" created.` };
}

export async function toggleMenuStatusAction(
  menuId: string,
  nextActive: boolean,
): Promise<CatalogActionState> {
  const tenant = await requireTenantContext();
  const permErr = assertCatalogManage(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const supabase = await createClient();
  const { error } = await supabase
    .from('menus')
    .update({ is_active: nextActive })
    .eq('id', menuId)
    .eq('organization_id', tenant.organization.id);

  if (error) return { error: error.message };

  revalidatePath('/dashboard/catalog/menus');
  return { success: nextActive ? 'Menu activated.' : 'Menu deactivated.' };
}

export async function deleteMenuAction(menuId: string): Promise<CatalogActionState> {
  const tenant = await requireTenantContext();
  const permErr = assertCatalogManage(tenant.membership.is_owner, tenant.permissions);
  if (permErr) return { error: permErr };

  const supabase = await createClient();
  const { error } = await supabase
    .from('menus')
    .delete()
    .eq('id', menuId)
    .eq('organization_id', tenant.organization.id);

  if (error) return { error: error.message };

  revalidatePath('/dashboard/catalog/menus');
  return { success: 'Menu deleted.' };
}
