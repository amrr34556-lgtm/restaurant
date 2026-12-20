'use server';

import { createClient } from '@/lib/supabase/server';
import {
  calculateOrderTotals,
  resolveItemTaxRule,
  type LineItemPricingInput,
} from '@/lib/pricing/engine';
import {
  publicOrderSchema,
  validateDeliveryZoneEligibility,
} from '@/lib/validation/delivery';

export interface PublicMenuPayload {
  organization: {
    id: string;
    name: string;
    slug: string;
    logo_url: string | null;
    currency_code: string;
    currency_symbol: string;
    tax_enabled: boolean;
    default_tax_rate: number;
    tax_inclusive: boolean;
    order_number_prefix: string;
    table_management_enabled: boolean;
  };
  branch: {
    id: string;
    name: string;
    code: string;
    address: string | null;
    phone: string | null;
  };
  categories: Array<{ id: string; name: string; description: string | null }>;
  products: Array<{
    id: string;
    category_id: string | null;
    name: string;
    description: string | null;
    image_url: string | null;
    selling_price: number;
    is_out_of_stock: boolean;
    tax_exempt: boolean;
    tax_rate_override: number | null;
    tax_inclusive: boolean | null;
    preparation_station: string;
  }>;
  variants: Array<{
    id: string;
    product_id: string;
    name: string;
    selling_price: number;
  }>;
  delivery_zones: Array<{
    id: string;
    name: string;
    delivery_fee: number;
    min_order_amount: number;
    estimated_minutes: number;
  }>;
}

export async function placePublicOrderAction(raw: unknown): Promise<{
  ok: boolean;
  error?: string;
  orderNumber?: string;
  trackingToken?: string;
}> {
  const parsed = publicOrderSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid order details.' };
  }

  const d = parsed.data;
  const supabase = await createClient();

  // Always load authoritative menu & prices from the server RPC (never trust client totals)
  const { data: menuData, error: menuErr } = await supabase.rpc('get_public_qr_menu', {
    p_org_slug: d.orgSlug,
    p_branch_code: d.branchCode || null,
  });

  if (menuErr || !menuData) {
    return { ok: false, error: 'Restaurant menu is currently unavailable.' };
  }

  const menu = menuData as PublicMenuPayload;
  const productMap = new Map(menu.products.map((p) => [p.id, p]));
  const variantMap = new Map(menu.variants.map((v) => [v.id, v]));

  const pricingItems: LineItemPricingInput[] = [];
  const stations: string[] = [];

  for (const item of d.items) {
    const product = productMap.get(item.productId);
    if (!product || product.is_out_of_stock) {
      return {
        ok: false,
        error: `"${product?.name ?? 'Item'}" is currently out of stock.`,
      };
    }

    const variant = item.variantId ? variantMap.get(item.variantId) : null;
    const taxRule = resolveItemTaxRule({
      taxEnabled: menu.organization.tax_enabled,
      productTaxExempt: product.tax_exempt,
      productTaxRateOverride: product.tax_rate_override,
      productTaxInclusive: product.tax_inclusive,
      orgDefaultTaxRate: menu.organization.default_tax_rate,
      orgDefaultTaxInclusive: menu.organization.tax_inclusive,
    });

    pricingItems.push({
      productId: product.id,
      productName: product.name,
      pricingMethod: 'fixed',
      baseUnitPrice: product.selling_price,
      variantId: variant?.id ?? null,
      variantName: variant?.name ?? null,
      variantPrice: variant?.selling_price ?? null,
      quantity: item.quantity,
      selectedModifiers: [],
      taxRule,
    });
    stations.push(product.preparation_station || 'main_kitchen');
  }

  // First pass without delivery fee to validate zone minimum order
  const preCheck = calculateOrderTotals({ items: pricingItems });
  let deliveryFee = 0;

  if (d.orderType === 'delivery') {
    if (!d.deliveryAddress?.trim()) {
      return { ok: false, error: 'Delivery address is required for delivery orders.' };
    }
    if (menu.delivery_zones.length > 0) {
      const zone = menu.delivery_zones.find((z) => z.id === d.deliveryZoneId);
      if (!zone) {
        return { ok: false, error: 'Please select a valid delivery zone.' };
      }
      const check = validateDeliveryZoneEligibility({
        subtotal: Number(preCheck.itemsSubtotal),
        zone: {
          name: zone.name,
          deliveryFee: Number(zone.delivery_fee),
          minOrderAmount: Number(zone.min_order_amount),
        },
      });
      if (!check.ok) return { ok: false, error: check.error };
      deliveryFee = check.deliveryFee;
    }
  }

  const finalTotals = calculateOrderTotals({
    items: pricingItems,
    deliveryCharge: deliveryFee,
  });

  const rpcItems = finalTotals.items.map((snap, idx) => ({
    ...snap,
    preparationStation: stations[idx],
    notes: '',
  }));

  const combinedNotes = [
    d.notes?.trim(),
    `Payment choice: ${d.paymentChoice.replace(/_/g, ' ')} (Manual confirmation)`,
  ]
    .filter(Boolean)
    .join(' | ');

  const { data: placed, error: placeErr } = await supabase.rpc('place_public_online_order', {
    p_org_slug: d.orgSlug,
    p_branch_code: d.branchCode || null,
    p_idempotency_key: d.idempotencyKey,
    p_order_type: d.orderType,
    p_customer_name: d.customerName,
    p_customer_phone: d.customerPhone,
    p_delivery_zone_id: d.orderType === 'delivery' && d.deliveryZoneId ? d.deliveryZoneId : null,
    p_delivery_address: d.orderType === 'delivery' ? (d.deliveryAddress ?? '') : '',
    p_notes: combinedNotes,
    p_items_subtotal: finalTotals.itemsSubtotal,
    p_tax_total: finalTotals.taxTotal,
    p_delivery_charge: finalTotals.deliveryChargeAmount,
    p_grand_total: finalTotals.grandTotal,
    p_items: rpcItems,
  });

  if (placeErr) return { ok: false, error: placeErr.message };

  const row = Array.isArray(placed) ? placed[0] : placed;
  return {
    ok: true,
    orderNumber: row?.order_number,
    trackingToken: row?.tracking_token,
  };
}
