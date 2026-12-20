import { z } from 'zod';

export const taxCategorySchema = z.object({
  name: z.string().trim().min(2, 'Tax category name must be at least 2 characters').max(80),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{2,30}$/, 'Code must be 2–30 uppercase letters, digits, _ or -'),
  description: z.string().trim().max(300).optional().or(z.literal('')),
  isDefault: z.boolean().default(false),
});

export const taxRateSchema = z.object({
  taxCategoryId: z.string().uuid('Select a valid tax category'),
  branchId: z.string().uuid().optional().or(z.literal('')),
  name: z.string().trim().min(2, 'Tax rate label must be at least 2 characters').max(80),
  rate: z.coerce.number().min(0, 'Tax rate cannot be negative').max(100, 'Tax rate cannot exceed 100%'),
  isInclusive: z.boolean().default(false),
});

export const variantSchema = z.object({
  productId: z.string().uuid('Select a product'),
  name: z.string().trim().min(1, 'Variant name is required (e.g. Small, Large, Half Plate)').max(80),
  sku: z.string().trim().max(64).optional().or(z.literal('')),
  costPrice: z.coerce.number().min(0, 'Cost cannot be negative').max(99999999.99),
  sellingPrice: z.coerce.number().min(0, 'Price cannot be negative').max(99999999.99),
  taxCategoryId: z.string().uuid().optional().or(z.literal('')),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isDefault: z.boolean().default(false),
});

export const modifierGroupSchema = z
  .object({
    name: z.string().trim().min(2, 'Modifier group name must be at least 2 characters').max(100),
    selectionType: z.enum(['single', 'multiple']).default('multiple'),
    isRequired: z.boolean().default(false),
    minSelections: z.coerce.number().int().min(0).max(50).default(0),
    maxSelections: z.union([z.literal(''), z.null(), z.coerce.number().int().min(1).max(50)]).optional(),
    sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  })
  .refine(
    (data) => {
      if (data.maxSelections === '' || data.maxSelections === null || data.maxSelections === undefined) {
        return true;
      }
      return data.maxSelections >= data.minSelections;
    },
    {
      message: 'Maximum selections must be greater than or equal to minimum selections',
      path: ['maxSelections'],
    },
  );

export const modifierSchema = z.object({
  modifierGroupId: z.string().uuid('Select a modifier group'),
  name: z.string().trim().min(1, 'Modifier option name is required').max(100),
  priceAdjustment: z.coerce.number().min(-999999.99).max(999999.99),
  costAdjustment: z.coerce.number().min(0).max(999999.99).default(0),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isDefault: z.boolean().default(false),
});
