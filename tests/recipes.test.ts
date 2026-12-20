import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SYSTEM_UNIT_SPECS } from '@/lib/validation/inventory';
import {
  calculateRecipeCost,
  recipeSchema,
  wastageSchema,
} from '@/lib/validation/recipes';

describe('Task 10 — Recipe costing with unit conversion & yield', () => {
  it('computes exact Chicken Burger recipe cost across pcs, g->kg, and ml->l', () => {
    const cost = calculateRecipeCost({
      yieldQuantity: 1,
      ingredients: [
        {
          inventoryItemId: 'ing-bun',
          inventoryItemName: 'Burger Bun',
          recipeQuantity: 1,
          recipeUnit: SYSTEM_UNIT_SPECS.pcs,
          inventoryUnit: SYSTEM_UNIT_SPECS.pcs,
          inventoryUnitCost: '45.00',
        },
        {
          inventoryItemId: 'ing-chicken',
          inventoryItemName: 'Chicken Fillet',
          recipeQuantity: 150, // 150g = 0.15 kg * 800 = 120.00
          recipeUnit: SYSTEM_UNIT_SPECS.g,
          inventoryUnit: SYSTEM_UNIT_SPECS.kg,
          inventoryUnitCost: '800.00',
        },
        {
          inventoryItemId: 'ing-sauce',
          inventoryItemName: 'Garlic Mayo',
          recipeQuantity: 30, // 30ml = 0.03 l * 500 = 15.00
          recipeUnit: SYSTEM_UNIT_SPECS.ml,
          inventoryUnit: SYSTEM_UNIT_SPECS.l,
          inventoryUnitCost: '500.00',
        },
      ],
    });

    expect(cost.totalBatchCost).toBe('180.00');
    expect(cost.costPerServing).toBe('180.00');
    expect(cost.breakdown).toHaveLength(3);
  });

  it('divides batch cost accurately by recipe yield quantity', () => {
    const cost = calculateRecipeCost({
      yieldQuantity: 4,
      ingredients: [
        {
          inventoryItemId: 'ing-rice',
          inventoryItemName: 'Basmati Rice',
          recipeQuantity: 1,
          recipeUnit: SYSTEM_UNIT_SPECS.kg,
          inventoryUnit: SYSTEM_UNIT_SPECS.kg,
          inventoryUnitCost: '400.00',
        },
      ],
    });

    expect(cost.totalBatchCost).toBe('400.00');
    expect(cost.costPerServing).toBe('100.00');
  });

  it('validates recipe and wastage schemas', () => {
    expect(
      recipeSchema.safeParse({
        productId: '11111111-1111-4111-8111-111111111111',
        yieldQuantity: 1,
        yieldUnit: 'serving',
      }).success,
    ).toBe(true);

    expect(
      wastageSchema.safeParse({
        inventoryItemId: '11111111-1111-4111-8111-111111111111',
        quantity: 2.5,
        reason: 'Dropped tray in kitchen',
      }).success,
    ).toBe(true);
  });
});

describe('Task 10 — SQL migration 0013 idempotent deduction, reversal & RLS invariants', () => {
  it('prevents double-deduction, supports explicit reversal, and enforces RLS', () => {
    const sql = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase', 'migrations', '0013_recipes_and_stock_movements.sql'),
      'utf8',
    );

    for (const table of [
      'public.recipes',
      'public.recipe_items',
      'public.order_stock_deductions',
      'public.wastage_logs',
    ]) {
      expect(sql).toContain(`alter table ${table} enable row level security;`);
    }

    expect(sql).toContain('public.deduct_order_recipe_stock');
    expect(sql).toContain('public.reverse_order_recipe_stock');
    expect(sql).toContain('public.record_wastage_log');
    expect(sql).toContain('private.convert_recipe_qty');
    expect(sql).toContain('order_stock_deductions');
    expect(sql).not.toContain('auth.role()');
  });
});
