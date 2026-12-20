'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import {
  calculateOrderTotals,
  resolveItemTaxRule,
  validateModifierSelections,
  type DiscountSpec,
  type LineItemPricingInput,
  type ModifierGroupSpec,
  type PricingMethod,
} from '@/lib/pricing/engine';
import {
  canTransitionOrderStatus,
  submitPosOrderSchema,
  type OrderStatus,
  type SubmitPosOrderInput,
} from '@/lib/validation/orders';

export interface PosOrderActionResult {
  ok: boolean;
  error?: string;
  orderId?: string;
  orderNumber?: string;
  grandTotal?: string;
  alreadyExisted?: boolean;
}

export async function submitPosOrderAction(
  payload: SubmitPosOrderInput,
): Promise<PosOrderActionResult> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) {
    return { ok: false, error: 'No active branch selected.' };
  }

  const subject = {
    isOwner: tenant.membership.is_owner,
    permissions: tenant.permissions,
  };

  if (!hasPermission(subject, 'orders.create') && !hasPermission(subject, 'pos.access')) {
    return { ok: false, error: 'You do not have permission to create POS orders.' };
  }

  const parsed = submitPosOrderSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid order submission.',
    };
  }

  const data = parsed.data;
  if (
    (data.orderDiscountType !== 'none' && data.orderDiscountValue > 0) ||
    data.items.some((i) => i.itemDiscountType !== 'none' && i.itemDiscountValue > 0)
  ) {
    if (!hasPermission(subject, 'orders.discount')) {
      return { ok: false, error: 'You do not have permission to apply discounts.' };
    }
  }

  const supabase = await createClient();
  const orgId = tenant.organization.id;
  const branchId = tenant.activeBranch.id;

  const productIds = Array.from(new Set(data.items.map((i) => i.productId)));

  const [productsRes, variantsRes, prodGroupsRes, groupsRes, modsRes, taxRatesRes] =
    await Promise.all([
      supabase
        .from('products')
        .select(
          'id, name, selling_price, pricing_method, tax_exempt, tax_rate_override, tax_inclusive, tax_category_id, preparation_station, is_active, is_available, is_out_of_stock',
        )
        .eq('organization_id', orgId)
        .in('id', productIds),
      supabase
        .from('product_variants')
        .select('id, product_id, name, selling_price, tax_category_id, is_active, is_available')
        .eq('organization_id', orgId)
        .in('product_id', productIds),
      supabase
        .from('product_modifier_groups')
        .select('product_id, modifier_group_id')
        .eq('organization_id', orgId)
        .in('product_id', productIds),
      supabase
        .from('modifier_groups')
        .select('id, name, selection_type, is_required, min_selections, max_selections, is_active')
        .eq('organization_id', orgId)
        .eq('is_active', true),
      supabase
        .from('modifiers')
        .select('id, modifier_group_id, name, price_adjustment, is_available, is_active')
        .eq('organization_id', orgId),
      supabase
        .from('tax_rates')
        .select('tax_category_id, branch_id, rate, is_inclusive, is_active')
        .eq('organization_id', orgId)
        .eq('is_active', true),
    ]);

  if (productsRes.error) {
    return { ok: false, error: productsRes.error.message };
  }

  const productMap = new Map((productsRes.data ?? []).map((p) => [p.id, p]));
  const variantMap = new Map((variantsRes.data ?? []).map((v) => [v.id, v]));
  const groupMap = new Map((groupsRes.data ?? []).map((g) => [g.id, g]));
  const modsByGroup = new Map<string, Array<{
    id: string;
    name: string;
    priceAdjustment: string;
    isAvailable: boolean;
    isActive: boolean;
  }>>();

  for (const mod of modsRes.data ?? []) {
    const list = modsByGroup.get(mod.modifier_group_id) ?? [];
    list.push({
      id: mod.id,
      name: mod.name,
      priceAdjustment: String(mod.price_adjustment),
      isAvailable: mod.is_available,
      isActive: mod.is_active,
    });
    modsByGroup.set(mod.modifier_group_id, list);
  }

  const taxRates = taxRatesRes.data ?? [];
  function lookupCategoryTax(categoryId: string | null) {
    if (!categoryId) return null;
    const branchSpecific = taxRates.find(
      (tr) => tr.tax_category_id === categoryId && tr.branch_id === branchId,
    );
    if (branchSpecific) {
      return { rate: String(branchSpecific.rate), isInclusive: branchSpecific.is_inclusive };
    }
    const orgWide = taxRates.find(
      (tr) => tr.tax_category_id === categoryId && tr.branch_id === null,
    );
    if (orgWide) {
      return { rate: String(orgWide.rate), isInclusive: orgWide.is_inclusive };
    }
    return null;
  }

  const pricingItems: LineItemPricingInput[] = [];
  const itemMeta: Array<{ preparationStation: string; notes: string }> = [];

  for (const item of data.items) {
    const product = productMap.get(item.productId);
    if (!product || !product.is_active || !product.is_available || product.is_out_of_stock) {
      return {
        ok: false,
        error: `Product "${product?.name ?? item.productId}" is unavailable or out of stock.`,
      };
    }

    let variantName: string | null = null;
    let variantPrice: string | null = null;
    let effectiveTaxCatId: string | null = product.tax_category_id ?? null;

    if (item.variantId) {
      const variant = variantMap.get(item.variantId);
      if (!variant || variant.product_id !== product.id || !variant.is_active || !variant.is_available) {
        return { ok: false, error: `Selected variant for "${product.name}" is unavailable.` };
      }
      variantName = variant.name;
      variantPrice = String(variant.selling_price);
      if (variant.tax_category_id) effectiveTaxCatId = variant.tax_category_id;
    }

    // Validate modifier selections against attached groups
    const attachedGroupIds = (prodGroupsRes.data ?? [])
      .filter((pg) => pg.product_id === product.id)
      .map((pg) => pg.modifier_group_id);

    const groupSpecs: ModifierGroupSpec[] = attachedGroupIds
      .map((gid) => groupMap.get(gid))
      .filter((g): g is NonNullable<typeof g> => Boolean(g))
      .map((g) => ({
        id: g.id,
        name: g.name,
        selectionType: g.selection_type as 'single' | 'multiple',
        isRequired: g.is_required,
        minSelections: g.min_selections,
        maxSelections: g.max_selections,
        options: modsByGroup.get(g.id) ?? [],
      }));

    const modValidation = validateModifierSelections(groupSpecs, item.modifierIds);
    if (!modValidation.ok) {
      return { ok: false, error: modValidation.errors[0] };
    }

    const taxRule = resolveItemTaxRule({
      taxEnabled: tenant.settings?.tax_enabled ?? true,
      productTaxExempt: product.tax_exempt,
      productTaxRateOverride: product.tax_rate_override,
      productTaxInclusive: product.tax_inclusive,
      categoryTaxRate: lookupCategoryTax(effectiveTaxCatId),
      orgDefaultTaxRate: tenant.settings?.default_tax_rate ?? '0.0000',
      orgDefaultTaxInclusive: tenant.settings?.tax_inclusive ?? false,
    });

    const itemDiscount: DiscountSpec =
      item.itemDiscountType === 'fixed'
        ? { type: 'fixed', amount: item.itemDiscountValue }
        : item.itemDiscountType === 'percent'
          ? { type: 'percent', percent: item.itemDiscountValue }
          : { type: 'none' };

    pricingItems.push({
      productId: product.id,
      productName: product.name,
      pricingMethod: (product.pricing_method ?? 'fixed') as PricingMethod,
      baseUnitPrice: String(product.selling_price),
      variantId: item.variantId ?? null,
      variantName,
      variantPrice,
      quantity: item.quantity,
      selectedModifiers: modValidation.selectedOptions.map((m) => ({
        id: m.id,
        name: m.name,
        priceAdjustment: m.priceAdjustment,
      })),
      itemDiscount,
      taxRule,
    });

    itemMeta.push({
      preparationStation: product.preparation_station ?? 'main_kitchen',
      notes: item.notes ?? '',
    });
  }

  const orderDiscount: DiscountSpec =
    data.orderDiscountType === 'fixed'
      ? { type: 'fixed', amount: data.orderDiscountValue }
      : data.orderDiscountType === 'percent'
        ? { type: 'percent', percent: data.orderDiscountValue }
        : { type: 'none' };

  const totals = calculateOrderTotals({
    items: pricingItems,
    orderDiscount,
    deliveryCharge: data.orderType === 'delivery' ? data.deliveryCharge : 0,
  });

  const statusMap: Record<SubmitPosOrderInput['targetMode'], OrderStatus> = {
    hold: 'draft',
    send_to_kitchen: 'confirmed',
    complete: 'completed',
  };

  const rpcItems = totals.items.map((snap, idx) => ({
    ...snap,
    preparationStation: itemMeta[idx].preparationStation,
    notes: itemMeta[idx].notes,
  }));

  const { data: rpcData, error: rpcErr } = await supabase.rpc('create_pos_order', {
    p_organization_id: orgId,
    p_branch_id: branchId,
    p_idempotency_key: data.idempotencyKey,
    p_order_type: data.orderType,
    p_status: statusMap[data.targetMode],
    p_is_held: data.targetMode === 'hold',
    p_table_id: data.orderType === 'dine_in' && data.tableId ? data.tableId : null,
    p_customer_name: data.customerName ?? '',
    p_customer_phone: data.customerPhone ?? '',
    p_notes: data.notes ?? '',
    p_currency_code: tenant.settings?.currency_code ?? 'PKR',
    p_currency_symbol: tenant.settings?.currency_symbol ?? 'Rs',
    p_order_prefix: tenant.settings?.order_number_prefix ?? 'RX',
    p_items_subtotal: totals.itemsSubtotal,
    p_modifiers_subtotal: totals.modifiersSubtotal,
    p_item_discounts_total: totals.itemDiscountsTotal,
    p_order_discount_type: data.orderDiscountType,
    p_order_discount_value: data.orderDiscountValue.toFixed(2),
    p_order_discount_total: totals.orderDiscountTotal,
    p_tax_total: totals.taxTotal,
    p_service_charge_amount: totals.serviceChargeAmount,
    p_delivery_charge_amount: totals.deliveryChargeAmount,
    p_rounding_adjustment: totals.roundingAdjustment,
    p_grand_total: totals.grandTotal,
    p_items: rpcItems,
  });

  if (rpcErr) {
    return { ok: false, error: rpcErr.message };
  }

  const row = Array.isArray(rpcData) ? rpcData[0] : rpcData;
  revalidatePath('/dashboard/pos');
  revalidatePath('/dashboard/orders');
  revalidatePath('/dashboard/tables');

  return {
    ok: true,
    orderId: row?.order_id,
    orderNumber: row?.order_number,
    grandTotal: totals.grandTotal,
    alreadyExisted: Boolean(row?.already_existed),
  };
}

export async function transitionOrderAction(payload: {
  orderId: string;
  currentStatus: OrderStatus;
  nextStatus: OrderStatus;
  isHeld?: boolean;
  reason?: string;
}): Promise<{ ok: boolean; error?: string }> {
  await requireTenantContext();

  if (!canTransitionOrderStatus(payload.currentStatus, payload.nextStatus)) {
    return {
      ok: false,
      error: `Cannot transition order from "${payload.currentStatus}" to "${payload.nextStatus}".`,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('transition_order_status', {
    p_order_id: payload.orderId,
    p_new_status: payload.nextStatus,
    p_is_held: payload.isHeld ?? null,
    p_reason: payload.reason ?? null,
  });

  if (error) return { ok: false, error: error.message };

  revalidatePath('/dashboard/orders');
  revalidatePath(`/dashboard/orders/${payload.orderId}`);
  revalidatePath('/dashboard/tables');
  return { ok: true };
}
