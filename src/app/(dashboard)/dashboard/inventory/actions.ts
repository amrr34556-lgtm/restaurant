'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import {
  customUnitSchema,
  inventoryItemSchema,
  MOVEMENT_TYPE_OPTIONS,
  stockMovementSchema,
  stockTransferSchema,
} from '@/lib/validation/inventory';

export interface InventoryActionState {
  error?: string;
  success?: string;
}

export async function createInventoryItemAction(
  _prev: InventoryActionState,
  formData: FormData,
): Promise<InventoryActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'inventory.manage',
    )
  ) {
    return { error: 'You do not have permission to create inventory items.' };
  }

  const parsed = inventoryItemSchema.safeParse({
    name: formData.get('name'),
    sku: formData.get('sku') ?? '',
    category: formData.get('category') || 'General',
    unitCode: formData.get('unitCode') || 'pcs',
    unitCost: formData.get('unitCost') ?? 0,
    minStock: formData.get('minStock') ?? 0,
    reorderLevel: formData.get('reorderLevel') ?? 0,
    supplierName: formData.get('supplierName') ?? '',
    trackExpiry: formData.get('trackExpiry') === 'on',
    shelfLifeDays: formData.get('shelfLifeDays') ?? '',
    openingStock: formData.get('openingStock') ?? 0,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid inventory item.' };
  }

  const d = parsed.data;
  const supabase = await createClient();

  const { data: created, error } = await supabase
    .from('inventory_items')
    .insert({
      organization_id: tenant.organization.id,
      name: d.name,
      sku: d.sku || null,
      category: d.category,
      unit_code: d.unitCode,
      unit_cost: d.unitCost.toFixed(4),
      min_stock: d.minStock.toFixed(4),
      reorder_level: d.reorderLevel.toFixed(4),
      supplier_name: d.supplierName || null,
      track_expiry: d.trackExpiry,
      shelf_life_days:
        d.shelfLifeDays === '' || d.shelfLifeDays === null || d.shelfLifeDays === undefined
          ? null
          : Number(d.shelfLifeDays),
    })
    .select('id')
    .single();

  if (error) {
    if (error.code === '23505') return { error: 'An inventory item with that SKU already exists.' };
    return { error: error.message };
  }

  if (created?.id && d.openingStock > 0) {
    await supabase.rpc('record_stock_movement', {
      p_branch_id: tenant.activeBranch.id,
      p_inventory_item_id: created.id,
      p_movement_type: 'opening',
      p_quantity_delta: d.openingStock.toFixed(4),
      p_reason: 'Initial opening stock',
      p_unit_cost: d.unitCost.toFixed(4),
    });
  }

  revalidatePath('/dashboard/inventory');
  return { success: `Inventory item "${d.name}" created.` };
}

export async function recordStockMovementAction(
  _prev: InventoryActionState,
  formData: FormData,
): Promise<InventoryActionState> {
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

  const parsed = stockMovementSchema.safeParse({
    inventoryItemId: formData.get('inventoryItemId'),
    movementType: formData.get('movementType'),
    quantity: formData.get('quantity'),
    reason: formData.get('reason'),
    expiryDate: formData.get('expiryDate') ?? '',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid stock movement.' };
  }

  const d = parsed.data;
  const opt = MOVEMENT_TYPE_OPTIONS.find((o) => o.value === d.movementType);
  const signedQty =
    opt?.sign === -1
      ? -Math.abs(d.quantity)
      : opt?.sign === 1
        ? Math.abs(d.quantity)
        : d.quantity;

  const supabase = await createClient();
  const { error } = await supabase.rpc('record_stock_movement', {
    p_branch_id: tenant.activeBranch.id,
    p_inventory_item_id: d.inventoryItemId,
    p_movement_type: d.movementType,
    p_quantity_delta: signedQty.toFixed(4),
    p_reason: d.reason,
    p_expiry_date: d.expiryDate || null,
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/inventory');
  return { success: 'Stock movement recorded in immutable ledger.' };
}

export async function transferBranchStockAction(
  _prev: InventoryActionState,
  formData: FormData,
): Promise<InventoryActionState> {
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

  const parsed = stockTransferSchema.safeParse({
    inventoryItemId: formData.get('inventoryItemId'),
    targetBranchId: formData.get('targetBranchId'),
    quantity: formData.get('quantity'),
    reason: formData.get('reason') ?? '',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid stock transfer.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('transfer_branch_stock', {
    p_source_branch_id: tenant.activeBranch.id,
    p_target_branch_id: parsed.data.targetBranchId,
    p_inventory_item_id: parsed.data.inventoryItemId,
    p_quantity: parsed.data.quantity.toFixed(4),
    p_reason: parsed.data.reason || null,
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/inventory');
  return { success: 'Stock transferred between branches.' };
}

export async function createCustomUnitAction(
  _prev: InventoryActionState,
  formData: FormData,
): Promise<InventoryActionState> {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'inventory.manage',
    )
  ) {
    return { error: 'Permission denied.' };
  }

  const parsed = customUnitSchema.safeParse({
    code: formData.get('code'),
    name: formData.get('name'),
    unitType: formData.get('unitType') ?? 'custom',
    baseUnitCode: formData.get('baseUnitCode'),
    conversionToBase: formData.get('conversionToBase'),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid custom unit.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('units').insert({
    organization_id: tenant.organization.id,
    code: parsed.data.code,
    name: parsed.data.name,
    unit_type: parsed.data.unitType,
    base_unit_code: parsed.data.baseUnitCode,
    conversion_to_base: parsed.data.conversionToBase.toFixed(6),
    is_system: false,
  });

  if (error) {
    if (error.code === '23505') return { error: 'That unit code already exists.' };
    return { error: error.message };
  }

  revalidatePath('/dashboard/inventory');
  return { success: `Custom unit "${parsed.data.name}" (${parsed.data.code}) added.` };
}
