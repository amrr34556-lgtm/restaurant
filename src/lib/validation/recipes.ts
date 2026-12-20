import { z } from 'zod';
import {
  formatCents,
  parseDecimalScaled,
  roundScaledToCents,
} from '@/lib/pricing/engine';
import { convertUnitQuantity, type UnitSpec } from '@/lib/validation/inventory';

export interface RecipeIngredientCostInput {
  inventoryItemId: string;
  inventoryItemName: string;
  recipeQuantity: number;
  recipeUnit: UnitSpec;
  inventoryUnit: UnitSpec;
  inventoryUnitCost: string | number;
}

export interface RecipeCostResult {
  totalBatchCost: string;
  costPerServing: string;
  breakdown: Array<{
    inventoryItemId: string;
    inventoryItemName: string;
    convertedQuantity: number;
    inventoryUnitCode: string;
    lineCost: string;
  }>;
}

export function calculateRecipeCost(input: {
  yieldQuantity: number;
  ingredients: RecipeIngredientCostInput[];
}): RecipeCostResult {
  if (!Number.isFinite(input.yieldQuantity) || input.yieldQuantity <= 0) {
    throw new Error('Recipe yield quantity must be greater than zero');
  }

  let totalScaled = 0n;
  const breakdown = input.ingredients.map((ing) => {
    const convertedQty = convertUnitQuantity(
      ing.recipeQuantity,
      ing.recipeUnit,
      ing.inventoryUnit,
    );
    const qtyScaled = parseDecimalScaled(convertedQty.toFixed(4));
    const costScaled = parseDecimalScaled(ing.inventoryUnitCost);
    const lineScaled = (qtyScaled * costScaled) / 10_000n;
    totalScaled += lineScaled;

    return {
      inventoryItemId: ing.inventoryItemId,
      inventoryItemName: ing.inventoryItemName,
      convertedQuantity: convertedQty,
      inventoryUnitCode: ing.inventoryUnit.code,
      lineCost: formatCents(roundScaledToCents(lineScaled)),
    };
  });

  const yieldScaled = parseDecimalScaled(input.yieldQuantity.toFixed(4));
  const perServingScaled = (totalScaled * 10_000n) / yieldScaled;

  return {
    totalBatchCost: formatCents(roundScaledToCents(totalScaled)),
    costPerServing: formatCents(roundScaledToCents(perServingScaled)),
    breakdown,
  };
}

export const recipeSchema = z.object({
  productId: z.string().uuid('Select a product'),
  variantId: z.string().uuid().optional().or(z.literal('')),
  yieldQuantity: z.coerce.number().positive('Yield must be greater than zero').default(1),
  yieldUnit: z.string().trim().min(1).max(30).default('serving'),
  preparationNotes: z.string().trim().max(1000).optional().or(z.literal('')),
});

export const recipeIngredientSchema = z.object({
  recipeId: z.string().uuid(),
  inventoryItemId: z.string().uuid('Select an ingredient'),
  quantity: z.coerce.number().positive('Quantity must be greater than zero'),
  unitCode: z.string().trim().toLowerCase().min(1).max(20),
  notes: z.string().trim().max(200).optional().or(z.literal('')),
});

export const wastageSchema = z.object({
  inventoryItemId: z.string().uuid('Select an ingredient'),
  quantity: z.coerce.number().positive('Quantity must be greater than zero'),
  reason: z.string().trim().min(2, 'Wastage reason is required').max(300),
});
