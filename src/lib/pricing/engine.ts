/**
 * Decimal-safe Pricing & Tax Calculation Engine for RestoraX.
 *
 * Uses fixed-point BigInt arithmetic (scale 10_000 = 4 decimal places) internally
 * and half-up rounding to 2 decimal places (cents/paisa) for monetary outputs.
 * Never trusts browser-computed totals.
 */

const SCALE = 10_000n; // 4 decimal places
const HUNDRED = 100n;

export type PricingMethod =
  | 'fixed'
  | 'half_full'
  | 'weight'
  | 'quantity'
  | 'variable'
  | 'combo'
  | 'custom_authorized';

export type DiscountSpec =
  | { type: 'none' }
  | { type: 'fixed'; amount: string | number }
  | { type: 'percent'; percent: string | number };

export type ChargeSpec =
  | { type: 'none' }
  | { type: 'fixed'; amount: string | number }
  | { type: 'percent'; percent: string | number };

export interface ModifierOptionSpec {
  id: string;
  name: string;
  priceAdjustment: string | number;
  isAvailable: boolean;
  isActive: boolean;
}

export interface ModifierGroupSpec {
  id: string;
  name: string;
  selectionType: 'single' | 'multiple';
  isRequired: boolean;
  minSelections: number;
  maxSelections: number | null;
  options: ModifierOptionSpec[];
}

export interface TaxResolutionInput {
  taxEnabled: boolean;
  productTaxExempt: boolean;
  productTaxRateOverride: string | number | null;
  productTaxInclusive: boolean | null;
  categoryTaxRate?: { rate: string | number; isInclusive: boolean } | null;
  orgDefaultTaxRate: string | number;
  orgDefaultTaxInclusive: boolean;
}

export interface ResolvedTaxRule {
  ratePercent: string; // e.g. "16.0000"
  isInclusive: boolean;
  isExempt: boolean;
}

export interface LineItemPricingInput {
  productId: string;
  productName: string;
  pricingMethod: PricingMethod;
  baseUnitPrice: string | number;
  variantId?: string | null;
  variantName?: string | null;
  variantPrice?: string | number | null;
  customUnitPrice?: string | number | null;
  customPriceAuthorized?: boolean;
  quantity: string | number; // supports integer count or decimal weight (e.g. 0.5 kg)
  selectedModifiers: Array<{
    id: string;
    name: string;
    priceAdjustment: string | number;
  }>;
  itemDiscount?: DiscountSpec;
  taxRule: ResolvedTaxRule;
}

export interface LineItemSnapshot {
  productId: string;
  productName: string;
  variantId: string | null;
  variantName: string | null;
  pricingMethod: PricingMethod;
  quantity: string;
  unitPrice: string;
  modifierUnitTotal: string;
  modifiersTotal: string;
  modifiers: ReadonlyArray<{
    id: string;
    name: string;
    priceAdjustment: string;
  }>;
  grossSubtotal: string;
  discountAmount: string;
  taxableAmount: string;
  taxRatePercent: string;
  taxInclusive: boolean;
  taxAmount: string;
  lineTotal: string;
}

export interface OrderPricingInput {
  items: LineItemPricingInput[];
  orderDiscount?: DiscountSpec;
  serviceCharge?: ChargeSpec;
  deliveryCharge?: string | number;
  roundingIncrement?: string | number; // e.g. "0.01" (exact), "1.00", "5.00"
}

export interface OrderPricingResult {
  items: LineItemSnapshot[];
  itemsSubtotal: string;
  modifiersSubtotal: string;
  itemDiscountsTotal: string;
  orderDiscountTotal: string;
  netSubtotalBeforeTax: string;
  taxTotal: string;
  serviceChargeAmount: string;
  deliveryChargeAmount: string;
  preRoundingTotal: string;
  roundingAdjustment: string;
  grandTotal: string;
}

// ============================================================================
// Fixed-Point BigInt Decimal Helpers (Scale = 10_000)
// ============================================================================

export function parseDecimalScaled(value: string | number): bigint {
  const raw = typeof value === 'number' ? value.toString() : value.trim();
  if (!raw || !/^-?\d+(?:\.\d+)?$/.test(raw)) {
    throw new Error(`Invalid decimal value: "${value}"`);
  }
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const [intPart, fracPart = ''] = unsigned.split('.');
  const paddedFrac = (fracPart + '0000').slice(0, 4);
  const scaled = BigInt(intPart) * SCALE + BigInt(paddedFrac);
  return negative ? -scaled : scaled;
}

export function roundScaledToCents(scaled: bigint): bigint {
  // Scale 10_000 -> cents (scale 100), so divide by 100 with half-up rounding
  const negative = scaled < 0n;
  const abs = negative ? -scaled : scaled;
  const quotient = abs / 100n;
  const remainder = abs % 100n;
  const rounded = remainder >= 50n ? quotient + 1n : quotient;
  return negative ? -rounded : rounded;
}

export function formatCents(cents: bigint): string {
  const negative = cents < 0n;
  const abs = negative ? -cents : cents;
  const intPart = abs / 100n;
  const fracPart = (abs % 100n).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${intPart.toString()}.${fracPart}`;
}

export function formatScaled4(scaled: bigint): string {
  const negative = scaled < 0n;
  const abs = negative ? -scaled : scaled;
  const intPart = abs / SCALE;
  const fracPart = (abs % SCALE).toString().padStart(4, '0');
  return `${negative ? '-' : ''}${intPart.toString()}.${fracPart}`;
}

function mulScaled(a: bigint, b: bigint): bigint {
  return (a * b) / SCALE;
}

function divScaled(a: bigint, b: bigint): bigint {
  if (b === 0n) throw new Error('Division by zero in pricing calculation');
  return (a * SCALE) / b;
}

// ============================================================================
// Modifier Validation
// ============================================================================

export function validateModifierSelections(
  groups: ModifierGroupSpec[],
  selectedModifierIds: readonly string[],
): { ok: true; selectedOptions: ModifierOptionSpec[] } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const selectedSet = new Set(selectedModifierIds);
  const selectedOptions: ModifierOptionSpec[] = [];

  for (const group of groups) {
    const groupSelections = group.options.filter((opt) => selectedSet.has(opt.id));

    for (const opt of groupSelections) {
      if (!opt.isActive || !opt.isAvailable) {
        errors.push(`Modifier "${opt.name}" in "${group.name}" is currently unavailable.`);
      } else {
        selectedOptions.push(opt);
      }
    }

    const count = groupSelections.length;
    const minRequired = group.isRequired ? Math.max(1, group.minSelections) : group.minSelections;

    if (count < minRequired) {
      errors.push(
        `Modifier group "${group.name}" requires at least ${minRequired} selection(s).`,
      );
    }

    if (group.selectionType === 'single' && count > 1) {
      errors.push(`Modifier group "${group.name}" allows only 1 selection.`);
    }

    if (group.maxSelections !== null && count > group.maxSelections) {
      errors.push(
        `Modifier group "${group.name}" allows at most ${group.maxSelections} selection(s).`,
      );
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, selectedOptions };
}

// ============================================================================
// Tax Resolution
// ============================================================================

export function resolveItemTaxRule(input: TaxResolutionInput): ResolvedTaxRule {
  if (!input.taxEnabled || input.productTaxExempt) {
    return { ratePercent: '0.0000', isInclusive: false, isExempt: true };
  }

  if (input.productTaxRateOverride !== null && input.productTaxRateOverride !== undefined) {
    const rate = parseDecimalScaled(input.productTaxRateOverride);
    return {
      ratePercent: formatScaled4(rate),
      isInclusive: input.productTaxInclusive ?? input.orgDefaultTaxInclusive,
      isExempt: rate === 0n,
    };
  }

  if (input.categoryTaxRate) {
    const rate = parseDecimalScaled(input.categoryTaxRate.rate);
    return {
      ratePercent: formatScaled4(rate),
      isInclusive: input.productTaxInclusive ?? input.categoryTaxRate.isInclusive,
      isExempt: rate === 0n,
    };
  }

  const orgRate = parseDecimalScaled(input.orgDefaultTaxRate);
  return {
    ratePercent: formatScaled4(orgRate),
    isInclusive: input.productTaxInclusive ?? input.orgDefaultTaxInclusive,
    isExempt: orgRate === 0n,
  };
}

// ============================================================================
// Line Item & Order Calculations
// ============================================================================

function computeDiscountCents(baseCents: bigint, discount?: DiscountSpec): bigint {
  if (!discount || discount.type === 'none' || baseCents <= 0n) return 0n;
  if (discount.type === 'fixed') {
    const fixedCents = roundScaledToCents(parseDecimalScaled(discount.amount));
    if (fixedCents < 0n) throw new Error('Discount amount cannot be negative');
    return fixedCents > baseCents ? baseCents : fixedCents;
  }
  const pctScaled = parseDecimalScaled(discount.percent);
  if (pctScaled < 0n || pctScaled > HUNDRED * SCALE) {
    throw new Error('Discount percentage must be between 0 and 100');
  }
  // baseCents * pctScaled / (100 * SCALE) -> round half-up
  const numerator = baseCents * pctScaled;
  const denom = HUNDRED * SCALE;
  const quotient = numerator / denom;
  const remainder = numerator % denom;
  const result = remainder * 2n >= denom ? quotient + 1n : quotient;
  return result > baseCents ? baseCents : result;
}

function computeTaxCents(
  amountCents: bigint,
  ratePercentScaled: bigint,
  isInclusive: boolean,
): { taxableCents: bigint; taxCents: bigint; totalCents: bigint } {
  if (amountCents <= 0n || ratePercentScaled <= 0n) {
    return { taxableCents: amountCents, taxCents: 0n, totalCents: amountCents };
  }

  const amountScaled = amountCents * 100n; // cents -> scale 10_000
  const rateFactor = ratePercentScaled / HUNDRED; // e.g. 16% -> 0.16 * SCALE = 1600n

  if (isInclusive) {
    // net = gross / (1 + r), tax = gross - net
    const divisor = SCALE + rateFactor;
    const netScaled = divScaled(amountScaled, divisor);
    const netCents = roundScaledToCents(netScaled);
    const taxCents = amountCents - netCents;
    return { taxableCents: netCents, taxCents, totalCents: amountCents };
  }

  // Exclusive: tax = taxable * r
  const taxScaled = mulScaled(amountScaled, rateFactor);
  const taxCents = roundScaledToCents(taxScaled);
  return {
    taxableCents: amountCents,
    taxCents,
    totalCents: amountCents + taxCents,
  };
}

export function calculateLineItem(input: LineItemPricingInput): LineItemSnapshot {
  const qtyScaled = parseDecimalScaled(input.quantity);
  if (qtyScaled <= 0n) {
    throw new Error(`Quantity must be greater than zero for "${input.productName}"`);
  }

  let effectiveUnitScaled = parseDecimalScaled(input.baseUnitPrice);

  if (input.variantPrice !== null && input.variantPrice !== undefined) {
    effectiveUnitScaled = parseDecimalScaled(input.variantPrice);
  }

  if (input.pricingMethod === 'variable' || input.pricingMethod === 'custom_authorized') {
    if (input.customUnitPrice !== null && input.customUnitPrice !== undefined) {
      if (input.pricingMethod === 'custom_authorized' && !input.customPriceAuthorized) {
        throw new Error(
          `Custom price for "${input.productName}" requires manager/owner authorization.`,
        );
      }
      effectiveUnitScaled = parseDecimalScaled(input.customUnitPrice);
    }
  }

  if (effectiveUnitScaled < 0n) {
    throw new Error(`Unit price cannot be negative for "${input.productName}"`);
  }

  let modifierUnitScaled = 0n;
  const modifierSnapshots = input.selectedModifiers.map((m) => {
    const adjScaled = parseDecimalScaled(m.priceAdjustment);
    modifierUnitScaled += adjScaled;
    return Object.freeze({
      id: m.id,
      name: m.name,
      priceAdjustment: formatCents(roundScaledToCents(adjScaled)),
    });
  });

  const baseLineScaled = mulScaled(effectiveUnitScaled, qtyScaled);
  const modifiersLineScaled = mulScaled(modifierUnitScaled, qtyScaled);
  const grossLineCents = roundScaledToCents(baseLineScaled + modifiersLineScaled);
  const modifiersLineCents = roundScaledToCents(modifiersLineScaled);

  const discountCents = computeDiscountCents(grossLineCents, input.itemDiscount);
  const afterDiscountCents = grossLineCents - discountCents;

  const rateScaled = input.taxRule.isExempt
    ? 0n
    : parseDecimalScaled(input.taxRule.ratePercent);

  const { taxableCents, taxCents, totalCents } = computeTaxCents(
    afterDiscountCents,
    rateScaled,
    input.taxRule.isInclusive,
  );

  return Object.freeze({
    productId: input.productId,
    productName: input.productName,
    variantId: input.variantId ?? null,
    variantName: input.variantName ?? null,
    pricingMethod: input.pricingMethod,
    quantity:
      qtyScaled % SCALE === 0n
        ? (qtyScaled / SCALE).toString()
        : formatScaled4(qtyScaled).replace(/0+$/, '').replace(/\.$/, ''),
    unitPrice: formatCents(roundScaledToCents(effectiveUnitScaled)),
    modifierUnitTotal: formatCents(roundScaledToCents(modifierUnitScaled)),
    modifiersTotal: formatCents(modifiersLineCents),
    modifiers: Object.freeze(modifierSnapshots),
    grossSubtotal: formatCents(grossLineCents),
    discountAmount: formatCents(discountCents),
    taxableAmount: formatCents(taxableCents),
    taxRatePercent: formatScaled4(rateScaled),
    taxInclusive: input.taxRule.isInclusive,
    taxAmount: formatCents(taxCents),
    lineTotal: formatCents(totalCents),
  });
}

export function calculateOrderTotals(input: OrderPricingInput): OrderPricingResult {
  const snapshots = input.items.map((item) => calculateLineItem(item));

  let itemsSubtotalCents = 0n;
  let modifiersSubtotalCents = 0n;
  let itemDiscountsCents = 0n;
  let sumAfterItemDiscountsCents = 0n;
  let rawTaxCents = 0n;
  let rawNetBeforeTaxCents = 0n;

  for (const snap of snapshots) {
    const gross = roundScaledToCents(parseDecimalScaled(snap.grossSubtotal));
    const mods = roundScaledToCents(parseDecimalScaled(snap.modifiersTotal));
    const disc = roundScaledToCents(parseDecimalScaled(snap.discountAmount));
    const tax = roundScaledToCents(parseDecimalScaled(snap.taxAmount));
    const taxable = roundScaledToCents(parseDecimalScaled(snap.taxableAmount));

    itemsSubtotalCents += gross;
    modifiersSubtotalCents += mods;
    itemDiscountsCents += disc;
    sumAfterItemDiscountsCents += gross - disc;
    rawTaxCents += tax;
    rawNetBeforeTaxCents += taxable;
  }

  const orderDiscountCents = computeDiscountCents(
    sumAfterItemDiscountsCents,
    input.orderDiscount,
  );

  // Proportionally adjust tax and net subtotal when an order-level discount applies
  let finalTaxCents = rawTaxCents;
  let finalNetBeforeTaxCents = rawNetBeforeTaxCents;

  if (orderDiscountCents > 0n && sumAfterItemDiscountsCents > 0n) {
    const remainingRatioNumerator = sumAfterItemDiscountsCents - orderDiscountCents;
    finalTaxCents =
      (rawTaxCents * remainingRatioNumerator + sumAfterItemDiscountsCents / 2n) /
      sumAfterItemDiscountsCents;
    finalNetBeforeTaxCents =
      (rawNetBeforeTaxCents * remainingRatioNumerator + sumAfterItemDiscountsCents / 2n) /
      sumAfterItemDiscountsCents;
  }

  const netAfterDiscountsCents = finalNetBeforeTaxCents;

  let serviceChargeCents = 0n;
  if (input.serviceCharge && input.serviceCharge.type === 'fixed') {
    serviceChargeCents = roundScaledToCents(parseDecimalScaled(input.serviceCharge.amount));
  } else if (input.serviceCharge && input.serviceCharge.type === 'percent') {
    serviceChargeCents = computeDiscountCents(netAfterDiscountsCents, {
      type: 'percent',
      percent: input.serviceCharge.percent,
    });
  }

  const deliveryChargeCents = input.deliveryCharge
    ? roundScaledToCents(parseDecimalScaled(input.deliveryCharge))
    : 0n;

  if (serviceChargeCents < 0n || deliveryChargeCents < 0n) {
    throw new Error('Service and delivery charges cannot be negative');
  }

  const preRoundingCents =
    netAfterDiscountsCents + finalTaxCents + serviceChargeCents + deliveryChargeCents;

  let grandTotalCents = preRoundingCents;
  if (input.roundingIncrement !== undefined) {
    const incCents = roundScaledToCents(parseDecimalScaled(input.roundingIncrement));
    if (incCents > 1n) {
      const rem = preRoundingCents % incCents;
      grandTotalCents =
        rem * 2n >= incCents
          ? preRoundingCents + (incCents - rem)
          : preRoundingCents - rem;
    }
  }

  const roundingAdjustmentCents = grandTotalCents - preRoundingCents;

  return {
    items: snapshots,
    itemsSubtotal: formatCents(itemsSubtotalCents),
    modifiersSubtotal: formatCents(modifiersSubtotalCents),
    itemDiscountsTotal: formatCents(itemDiscountsCents),
    orderDiscountTotal: formatCents(orderDiscountCents),
    netSubtotalBeforeTax: formatCents(netAfterDiscountsCents),
    taxTotal: formatCents(finalTaxCents),
    serviceChargeAmount: formatCents(serviceChargeCents),
    deliveryChargeAmount: formatCents(deliveryChargeCents),
    preRoundingTotal: formatCents(preRoundingCents),
    roundingAdjustment: formatCents(roundingAdjustmentCents),
    grandTotal: formatCents(grandTotalCents),
  };
}
