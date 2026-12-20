import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  calculateLineItem,
  calculateOrderTotals,
  formatCents,
  parseDecimalScaled,
  resolveItemTaxRule,
  roundScaledToCents,
  validateModifierSelections,
  type ModifierGroupSpec,
} from '@/lib/pricing/engine';
import {
  modifierGroupSchema,
  taxCategorySchema,
  taxRateSchema,
  variantSchema,
} from '@/lib/validation/pricing';

describe('Task 04 — Decimal-safe arithmetic', () => {
  it('avoids IEEE-754 floating-point drift (0.1 + 0.2 === 0.30)', () => {
    const sum = parseDecimalScaled('0.10') + parseDecimalScaled('0.20');
    expect(formatCents(roundScaledToCents(sum))).toBe('0.30');
  });

  it('rounds half-up accurately to 2 decimal places', () => {
    expect(formatCents(roundScaledToCents(parseDecimalScaled('10.005')))).toBe('10.01');
    expect(formatCents(roundScaledToCents(parseDecimalScaled('10.0049')))).toBe('10.00');
  });
});

describe('Task 04 — Variant, weight & custom-authorized pricing', () => {
  const zeroTax = { ratePercent: '0.0000', isInclusive: false, isExempt: true };

  it('uses variant selling price over base product price', () => {
    const snap = calculateLineItem({
      productId: 'p1',
      productName: 'Chicken Karahi',
      pricingMethod: 'half_full',
      baseUnitPrice: '1600.00',
      variantId: 'v-half',
      variantName: 'Half Plate',
      variantPrice: '950.00',
      quantity: 2,
      selectedModifiers: [],
      taxRule: zeroTax,
    });

    expect(snap.unitPrice).toBe('950.00');
    expect(snap.grossSubtotal).toBe('1900.00');
    expect(snap.lineTotal).toBe('1900.00');
  });

  it('supports weight-based pricing with fractional quantities', () => {
    const snap = calculateLineItem({
      productId: 'p2',
      productName: 'Mutton Seekh (per kg)',
      pricingMethod: 'weight',
      baseUnitPrice: '2400.00',
      quantity: '0.75',
      selectedModifiers: [],
      taxRule: zeroTax,
    });

    expect(snap.quantity).toBe('0.75');
    expect(snap.lineTotal).toBe('1800.00');
  });

  it('enforces authorization on custom-authorized pricing', () => {
    expect(() =>
      calculateLineItem({
        productId: 'p3',
        productName: 'VIP Catering Platter',
        pricingMethod: 'custom_authorized',
        baseUnitPrice: '5000.00',
        customUnitPrice: '4200.00',
        customPriceAuthorized: false,
        quantity: 1,
        selectedModifiers: [],
        taxRule: zeroTax,
      }),
    ).toThrow(/requires manager\/owner authorization/);

    const authorized = calculateLineItem({
      productId: 'p3',
      productName: 'VIP Catering Platter',
      pricingMethod: 'custom_authorized',
      baseUnitPrice: '5000.00',
      customUnitPrice: '4200.00',
      customPriceAuthorized: true,
      quantity: 1,
      selectedModifiers: [],
      taxRule: zeroTax,
    });
    expect(authorized.lineTotal).toBe('4200.00');
  });
});

describe('Task 04 — Modifier group validation', () => {
  const groups: ModifierGroupSpec[] = [
    {
      id: 'g-spice',
      name: 'Spice Level',
      selectionType: 'single',
      isRequired: true,
      minSelections: 1,
      maxSelections: 1,
      options: [
        { id: 'm-mild', name: 'Mild', priceAdjustment: '0.00', isAvailable: true, isActive: true },
        { id: 'm-hot', name: 'Hot', priceAdjustment: '0.00', isAvailable: true, isActive: true },
      ],
    },
    {
      id: 'g-toppings',
      name: 'Extra Toppings',
      selectionType: 'multiple',
      isRequired: false,
      minSelections: 0,
      maxSelections: 2,
      options: [
        { id: 'm-cheese', name: 'Extra Cheese', priceAdjustment: '120.00', isAvailable: true, isActive: true },
        { id: 'm-sauce', name: 'Garlic Sauce', priceAdjustment: '60.00', isAvailable: true, isActive: true },
        { id: 'm-jalapeno', name: 'Jalapenos', priceAdjustment: '50.00', isAvailable: false, isActive: true },
      ],
    },
  ];

  it('rejects missing required modifiers and enforces max/single constraints', () => {
    const missing = validateModifierSelections(groups, []);
    expect(missing.ok).toBe(false);

    const tooManySingle = validateModifierSelections(groups, ['m-mild', 'm-hot']);
    expect(tooManySingle.ok).toBe(false);

    const unavailable = validateModifierSelections(groups, ['m-mild', 'm-jalapeno']);
    expect(unavailable.ok).toBe(false);
  });

  it('accepts valid modifier selections', () => {
    const res = validateModifierSelections(groups, ['m-hot', 'm-cheese', 'm-sauce']);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.selectedOptions).toHaveLength(3);
    }
  });
});

describe('Task 04 — Inclusive, Exclusive, and Exempt Tax Engine', () => {
  it('computes exclusive tax accurately', () => {
    const taxRule = resolveItemTaxRule({
      taxEnabled: true,
      productTaxExempt: false,
      productTaxRateOverride: null,
      productTaxInclusive: null,
      categoryTaxRate: { rate: '16.0000', isInclusive: false },
      orgDefaultTaxRate: '13.0000',
      orgDefaultTaxInclusive: false,
    });

    const snap = calculateLineItem({
      productId: 'p1',
      productName: 'Zinger Burger',
      pricingMethod: 'fixed',
      baseUnitPrice: '1000.00',
      quantity: 1,
      selectedModifiers: [],
      taxRule,
    });

    expect(snap.taxableAmount).toBe('1000.00');
    expect(snap.taxAmount).toBe('160.00');
    expect(snap.lineTotal).toBe('1160.00');
  });

  it('extracts inclusive tax accurately without inflating gross price', () => {
    const taxRule = resolveItemTaxRule({
      taxEnabled: true,
      productTaxExempt: false,
      productTaxRateOverride: '16.0000',
      productTaxInclusive: true,
      orgDefaultTaxRate: '13.0000',
      orgDefaultTaxInclusive: false,
    });

    const snap = calculateLineItem({
      productId: 'p1',
      productName: 'Zinger Burger',
      pricingMethod: 'fixed',
      baseUnitPrice: '1160.00',
      quantity: 1,
      selectedModifiers: [],
      taxRule,
    });

    expect(snap.taxableAmount).toBe('1000.00');
    expect(snap.taxAmount).toBe('160.00');
    expect(snap.lineTotal).toBe('1160.00');
  });

  it('respects tax-exempt products even when org tax is enabled', () => {
    const rule = resolveItemTaxRule({
      taxEnabled: true,
      productTaxExempt: true,
      productTaxRateOverride: null,
      productTaxInclusive: null,
      orgDefaultTaxRate: '16.0000',
      orgDefaultTaxInclusive: false,
    });
    expect(rule.isExempt).toBe(true);
    expect(rule.ratePercent).toBe('0.0000');
  });
});

describe('Task 04 — Complete order calculation & historical snapshot immutability', () => {
  it('calculates full order with modifiers, discounts, tax, service charge, delivery, and rounding', () => {
    const result = calculateOrderTotals({
      items: [
        {
          productId: 'p1',
          productName: 'Beef Burger',
          pricingMethod: 'fixed',
          baseUnitPrice: '800.00',
          quantity: 2,
          selectedModifiers: [
            { id: 'm1', name: 'Extra Cheese', priceAdjustment: '100.00' },
          ],
          itemDiscount: { type: 'fixed', amount: '100.00' },
          taxRule: { ratePercent: '15.0000', isInclusive: false, isExempt: false },
        },
      ],
      orderDiscount: { type: 'percent', percent: '10' },
      serviceCharge: { type: 'percent', percent: '5' },
      deliveryCharge: '150.00',
      roundingIncrement: '5.00',
    });

    // Item gross = (800 + 100) * 2 = 1800.00; item discount = 100.00 -> 1700.00
    // Order discount = 10% of 1700 = 170.00 -> net = 1530.00
    // Tax = 15% of 1530 = 229.50
    // Service charge = 5% of 1530 = 76.50
    // Delivery = 150.00
    // Pre-rounding = 1530 + 229.50 + 76.50 + 150 = 1986.00 -> rounded to nearest 5 = 1985.00 (-1.00)
    expect(result.itemsSubtotal).toBe('1800.00');
    expect(result.modifiersSubtotal).toBe('200.00');
    expect(result.itemDiscountsTotal).toBe('100.00');
    expect(result.orderDiscountTotal).toBe('170.00');
    expect(result.netSubtotalBeforeTax).toBe('1530.00');
    expect(result.taxTotal).toBe('229.50');
    expect(result.serviceChargeAmount).toBe('76.50');
    expect(result.deliveryChargeAmount).toBe('150.00');
    expect(result.preRoundingTotal).toBe('1986.00');
    expect(result.roundingAdjustment).toBe('-1.00');
    expect(result.grandTotal).toBe('1985.00');
  });

  it('produces frozen historical snapshots unaffected by later price changes', () => {
    const product = { name: 'Biryani', price: '500.00' };
    const snap = calculateLineItem({
      productId: 'p-biryani',
      productName: product.name,
      pricingMethod: 'fixed',
      baseUnitPrice: product.price,
      quantity: 1,
      selectedModifiers: [],
      taxRule: { ratePercent: '10.0000', isInclusive: false, isExempt: false },
    });

    // Simulate menu price increase after order placement
    product.price = '750.00';
    expect(snap.unitPrice).toBe('500.00');
    expect(snap.lineTotal).toBe('550.00');
    expect(Object.isFrozen(snap)).toBe(true);
  });
});

describe('Task 04 — Zod schemas & SQL migration 0006 invariants', () => {
  it('validates tax category, tax rate, variant, and modifier group schemas', () => {
    expect(taxCategorySchema.safeParse({ name: 'Food GST', code: 'GST-FOOD' }).success).toBe(true);
    expect(
      taxRateSchema.safeParse({
        taxCategoryId: '11111111-1111-4111-8111-111111111111',
        name: 'SRB 13%',
        rate: 13,
        isInclusive: false,
      }).success,
    ).toBe(true);
    expect(
      variantSchema.safeParse({
        productId: '11111111-1111-4111-8111-111111111111',
        name: 'Large',
        costPrice: 400,
        sellingPrice: 850,
      }).success,
    ).toBe(true);
    expect(
      modifierGroupSchema.safeParse({
        name: 'Toppings',
        selectionType: 'multiple',
        minSelections: 3,
        maxSelections: 1,
      }).success,
    ).toBe(false);
  });

  it('enables RLS on all 7 Task 04 tables without deprecated auth.role()', () => {
    const sqlPath = path.resolve(
      process.cwd(),
      'supabase',
      'migrations',
      '0006_variants_and_modifiers.sql',
    );
    expect(fs.existsSync(sqlPath)).toBe(true);
    const sql = fs.readFileSync(sqlPath, 'utf8');

    const tables = [
      'public.tax_categories',
      'public.tax_rates',
      'public.product_variants',
      'public.modifier_groups',
      'public.modifiers',
      'public.product_modifier_groups',
      'public.modifier_branch_availability',
    ];

    for (const table of tables) {
      expect(sql).toContain(`alter table ${table} enable row level security;`);
    }

    expect(sql).toContain('numeric(12, 2)');
    expect(sql).toContain('numeric(6, 4)');
    expect(sql).not.toContain('auth.role()');
  });
});
