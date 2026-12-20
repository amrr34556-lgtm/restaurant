'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import {
  computePoLineTotal,
  createPoSchema,
  supplierLedgerSchema,
  supplierSchema,
} from '@/lib/validation/purchasing';

export interface PurchasingActionState {
  error?: string;
  success?: string;
}

export async function createSupplierAction(
  _prev: PurchasingActionState,
  formData: FormData,
): Promise<PurchasingActionState> {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'purchasing.manage',
    )
  ) {
    return { error: 'You do not have permission to manage suppliers.' };
  }

  const parsed = supplierSchema.safeParse({
    name: formData.get('name'),
    contactName: formData.get('contactName') ?? '',
    phone: formData.get('phone') ?? '',
    email: formData.get('email') ?? '',
    address: formData.get('address') ?? '',
    notes: formData.get('notes') ?? '',
    openingBalance: formData.get('openingBalance') ?? 0,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid supplier details.' };
  }

  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from('suppliers').insert({
    organization_id: tenant.organization.id,
    name: d.name,
    contact_name: d.contactName || null,
    phone: d.phone || null,
    email: d.email || null,
    address: d.address || null,
    notes: d.notes || null,
    opening_balance: d.openingBalance.toFixed(2),
    current_balance: d.openingBalance.toFixed(2),
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/purchasing');
  return { success: `Supplier "${d.name}" created.` };
}

export async function createPurchaseOrderAction(
  _prev: PurchasingActionState,
  formData: FormData,
): Promise<PurchasingActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'purchasing.manage',
    )
  ) {
    return { error: 'Permission denied.' };
  }

  const parsed = createPoSchema.safeParse({
    supplierId: formData.get('supplierId'),
    expectedDeliveryDate: formData.get('expectedDeliveryDate') ?? '',
    notes: formData.get('notes') ?? '',
    inventoryItemId: formData.get('inventoryItemId'),
    orderedQuantity: formData.get('orderedQuantity'),
    unitCost: formData.get('unitCost'),
    taxRate: formData.get('taxRate') ?? 0,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid purchase order.' };
  }

  const d = parsed.data;
  const supabase = await createClient();

  const { data: invItem } = await supabase
    .from('inventory_items')
    .select('id, unit_code')
    .eq('id', d.inventoryItemId)
    .eq('organization_id', tenant.organization.id)
    .maybeSingle();

  if (!invItem) return { error: 'Inventory item not found.' };

  const calc = computePoLineTotal(d.orderedQuantity, d.unitCost, d.taxRate);
  const poNumber = `PO-${tenant.activeBranch.code}-${Date.now().toString().slice(-6)}`;

  const { data: po, error: poErr } = await supabase
    .from('purchase_orders')
    .insert({
      organization_id: tenant.organization.id,
      branch_id: tenant.activeBranch.id,
      supplier_id: d.supplierId,
      po_number: poNumber,
      status: 'ordered',
      expected_delivery_date: d.expectedDeliveryDate || null,
      subtotal: calc.subtotal,
      tax_total: calc.tax,
      grand_total: calc.total,
      notes: d.notes || null,
      created_by: tenant.user.id,
    })
    .select('id')
    .single();

  if (poErr || !po) return { error: poErr?.message ?? 'Failed to create purchase order.' };

  const { error: lineErr } = await supabase.from('purchase_order_items').insert({
    organization_id: tenant.organization.id,
    purchase_order_id: po.id,
    inventory_item_id: invItem.id,
    ordered_quantity: d.orderedQuantity.toFixed(4),
    unit_code: invItem.unit_code,
    unit_cost: d.unitCost.toFixed(4),
    tax_rate: d.taxRate.toFixed(4),
    line_total: calc.total,
  });

  if (lineErr) return { error: lineErr.message };

  revalidatePath('/dashboard/purchasing');
  return { success: `Purchase Order ${poNumber} created.` };
}

export async function receivePoItemAction(
  _prev: PurchasingActionState,
  formData: FormData,
): Promise<PurchasingActionState> {
  await requireTenantContext();

  const purchaseOrderId = String(formData.get('purchaseOrderId') ?? '');
  const poItemId = String(formData.get('poItemId') ?? '');
  const acceptedQuantity = Number(formData.get('acceptedQuantity') ?? 0);
  const damagedQuantity = Number(formData.get('damagedQuantity') ?? 0);
  const supplierInvoiceNumber = String(formData.get('supplierInvoiceNumber') ?? '');
  const notes = String(formData.get('notes') ?? '');

  if (!purchaseOrderId || !poItemId) {
    return { error: 'Missing purchase order item reference.' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('receive_purchase_order_items', {
    p_purchase_order_id: purchaseOrderId,
    p_supplier_invoice_number: supplierInvoiceNumber,
    p_notes: notes,
    p_lines: [{ poItemId, acceptedQuantity, damagedQuantity }],
  });

  if (error) return { error: error.message };

  const row = Array.isArray(data) ? data[0] : data;
  revalidatePath('/dashboard/purchasing');
  revalidatePath('/dashboard/inventory');
  return {
    success: `Goods received (${row?.receipt_number ?? 'GRN'}). PO status: ${row?.new_po_status ?? 'updated'}.`,
  };
}

export async function recordSupplierLedgerAction(
  _prev: PurchasingActionState,
  formData: FormData,
): Promise<PurchasingActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };

  const parsed = supplierLedgerSchema.safeParse({
    supplierId: formData.get('supplierId'),
    entryType: formData.get('entryType'),
    amount: formData.get('amount'),
    notes: formData.get('notes'),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid ledger entry.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('record_supplier_ledger_entry', {
    p_supplier_id: parsed.data.supplierId,
    p_branch_id: tenant.activeBranch.id,
    p_entry_type: parsed.data.entryType,
    p_amount: parsed.data.amount.toFixed(2),
    p_notes: parsed.data.notes,
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/purchasing');
  return { success: `Supplier ${parsed.data.entryType} recorded and balance reconciled.` };
}
