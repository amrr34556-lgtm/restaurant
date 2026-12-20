import { z } from 'zod';

export const PRODUCT_TYPE_VALUES = [
  'standard',
  'variant',
  'modifier',
  'combo',
  'variable_price',
  'inventory_only',
] as const;

export type ProductType = (typeof PRODUCT_TYPE_VALUES)[number];

export const PRODUCT_TYPE_OPTIONS: Array<{ value: ProductType; label: string }> = [
  { value: 'standard', label: 'Standard Product' },
  { value: 'variant', label: 'Product with Variants' },
  { value: 'modifier', label: 'Product with Modifiers' },
  { value: 'combo', label: 'Combo Product' },
  { value: 'variable_price', label: 'Variable-Price Product' },
  { value: 'inventory_only', label: 'Inventory-Only Ingredient' },
];

export const PREPARATION_STATION_VALUES = [
  'main_kitchen',
  'grill',
  'drinks',
  'bakery',
  'dessert',
  'bar',
  'cold_station',
  'none',
] as const;

export type PreparationStation = (typeof PREPARATION_STATION_VALUES)[number];

export const PREPARATION_STATION_OPTIONS: Array<{
  value: PreparationStation;
  label: string;
}> = [
  { value: 'main_kitchen', label: 'Main Kitchen' },
  { value: 'grill', label: 'Grill' },
  { value: 'drinks', label: 'Drinks' },
  { value: 'bakery', label: 'Bakery' },
  { value: 'dessert', label: 'Dessert' },
  { value: 'bar', label: 'Bar / Beverages' },
  { value: 'cold_station', label: 'Cold Station' },
  { value: 'none', label: 'No Kitchen Ticket' },
];

export const categorySchema = z.object({
  name: z.string().trim().min(2, 'Category name must be at least 2 characters').max(100),
  description: z.string().trim().max(400).optional().or(z.literal('')),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: z.boolean().default(true),
  branchIds: z.array(z.string().uuid()).default([]),
});

export const productSchema = z.object({
  name: z.string().trim().min(2, 'Product name must be at least 2 characters').max(140),
  description: z.string().trim().max(1000).optional().or(z.literal('')),
  sku: z.string().trim().max(64).optional().or(z.literal('')),
  barcode: z.string().trim().max(64).optional().or(z.literal('')),
  categoryId: z.string().uuid().optional().or(z.literal('')),
  costPrice: z.coerce.number().min(0, 'Cost price cannot be negative').max(99999999.99),
  sellingPrice: z.coerce
    .number()
    .min(0, 'Selling price cannot be negative')
    .max(99999999.99),
  taxExempt: z.boolean().default(false),
  taxRateOverride: z
    .union([z.literal(''), z.null(), z.coerce.number().min(0).max(100)])
    .optional(),
  taxInclusive: z.enum(['inherit', 'inclusive', 'exclusive']).default('inherit'),
  preparationStation: z.enum(PREPARATION_STATION_VALUES).default('main_kitchen'),
  productType: z.enum(PRODUCT_TYPE_VALUES).default('standard'),
  trackInventory: z.boolean().default(false),
  isAvailable: z.boolean().default(true),
  isOutOfStock: z.boolean().default(false),
  isActive: z.boolean().default(true),
  scheduleStart: z.string().optional().or(z.literal('')),
  scheduleEnd: z.string().optional().or(z.literal('')),
  branchIds: z.array(z.string().uuid()).default([]),
});

export const menuSchema = z.object({
  name: z.string().trim().min(2, 'Menu name must be at least 2 characters').max(120),
  description: z.string().trim().max(400).optional().or(z.literal('')),
  isActive: z.boolean().default(true),
  categoryIds: z.array(z.string().uuid()).default([]),
  branchIds: z.array(z.string().uuid()).default([]),
  scheduleStart: z.string().optional().or(z.literal('')),
  scheduleEnd: z.string().optional().or(z.literal('')),
});

export const MAX_CATALOG_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB
export const ALLOWED_CATALOG_IMAGE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export function validateCatalogImageFile(file: {
  size: number;
  type: string;
}): { ok: true; extension: 'png' | 'jpg' | 'webp' } | { ok: false; error: string } {
  if (file.size <= 0) {
    return { ok: false, error: 'Image file is empty.' };
  }
  if (file.size > MAX_CATALOG_IMAGE_BYTES) {
    return { ok: false, error: 'Image must be 3 MB or smaller.' };
  }
  if (
    !ALLOWED_CATALOG_IMAGE_TYPES.includes(
      file.type as (typeof ALLOWED_CATALOG_IMAGE_TYPES)[number],
    )
  ) {
    return { ok: false, error: 'Image must be PNG, JPEG, or WebP.' };
  }
  const extension =
    file.type === 'image/png'
      ? 'png'
      : file.type === 'image/webp'
        ? 'webp'
        : 'jpg';
  return { ok: true, extension };
}

export function formatMoney(amount: string | number, symbol: string): string {
  const numeric = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(numeric)) return `${symbol} 0.00`;
  return `${symbol} ${numeric.toFixed(2)}`;
}
