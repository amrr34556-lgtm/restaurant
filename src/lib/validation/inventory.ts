import { z } from 'zod';

export interface UnitSpec {
  code: string;
  unitType: 'weight' | 'volume' | 'count' | 'custom';
  baseUnitCode: string;
  conversionToBase: number;
}

export const SYSTEM_UNIT_SPECS: Record<string, UnitSpec> = {
  kg: { code: 'kg', unitType: 'weight', baseUnitCode: 'g', conversionToBase: 1000 },
  g: { code: 'g', unitType: 'weight', baseUnitCode: 'g', conversionToBase: 1 },
  l: { code: 'l', unitType: 'volume', baseUnitCode: 'ml', conversionToBase: 1000 },
  ml: { code: 'ml', unitType: 'volume', baseUnitCode: 'ml', conversionToBase: 1 },
  pcs: { code: 'pcs', unitType: 'count', baseUnitCode: 'pcs', conversionToBase: 1 },
  pkt: { code: 'pkt', unitType: 'count', baseUnitCode: 'pkt', conversionToBase: 1 },
  box: { code: 'box', unitType: 'count', baseUnitCode: 'box', conversionToBase: 1 },
};

/**
 * Converts a quantity between two compatible units using their base conversion factors.
 * Throws if units belong to incompatible base dimensions (e.g. kg -> l).
 */
export function convertUnitQuantity(
  quantity: number,
  from: UnitSpec,
  to: UnitSpec,
): number {
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new Error('Quantity must be a non-negative finite number');
  }
  if (from.code === to.code) return Number(quantity.toFixed(4));
  if (from.baseUnitCode !== to.baseUnitCode) {
    throw new Error(
      `Incompatible unit conversion: cannot convert "${from.code}" (base ${from.baseUnitCode}) to "${to.code}" (base ${to.baseUnitCode})`,
    );
  }
  const inBase = quantity * from.conversionToBase;
  const converted = inBase / to.conversionToBase;
  return Number(converted.toFixed(4));
}

export function isLowStock(
  onHand: number,
  minStock: number,
  reorderLevel: number,
): 'ok' | 'low' | 'critical' {
  if (onHand <= minStock) return 'critical';
  if (onHand <= reorderLevel) return 'low';
  return 'ok';
}

export const MOVEMENT_TYPE_OPTIONS = [
  { value: 'opening', label: 'Opening Stock (+)', sign: 1 },
  { value: 'receive', label: 'Receive Stock (+)', sign: 1 },
  { value: 'adjustment', label: 'Manual Adjustment (+/-)', sign: 0 },
  { value: 'stock_count', label: 'Stock Count Variance (+/-)', sign: 0 },
  { value: 'consumption', label: 'Consumption (-)', sign: -1 },
  { value: 'wastage', label: 'Wastage (-)', sign: -1 },
  { value: 'damaged', label: 'Damaged (-)', sign: -1 },
  { value: 'expired', label: 'Expired (-)', sign: -1 },
] as const;

export const inventoryItemSchema = z.object({
  name: z.string().trim().min(2, 'Item name must be at least 2 characters').max(120),
  sku: z.string().trim().max(64).optional().or(z.literal('')),
  category: z.string().trim().min(2).max(60).default('General'),
  unitCode: z.string().trim().toLowerCase().min(1).max(20),
  unitCost: z.coerce.number().min(0, 'Cost cannot be negative').max(99999999),
  minStock: z.coerce.number().min(0).default(0),
  reorderLevel: z.coerce.number().min(0).default(0),
  supplierName: z.string().trim().max(120).optional().or(z.literal('')),
  trackExpiry: z.boolean().default(false),
  shelfLifeDays: z.union([z.literal(''), z.null(), z.coerce.number().int().min(1).max(3650)]).optional(),
  openingStock: z.coerce.number().min(0).default(0),
});

export const stockMovementSchema = z.object({
  inventoryItemId: z.string().uuid('Select an inventory item'),
  movementType: z.enum([
    'opening',
    'receive',
    'adjustment',
    'stock_count',
    'consumption',
    'wastage',
    'damaged',
    'expired',
  ]),
  quantity: z.coerce.number().refine((v) => v !== 0, 'Quantity cannot be zero'),
  reason: z.string().trim().min(2, 'Reason is required for audit trail').max(250),
  expiryDate: z.string().optional().or(z.literal('')),
});

export const stockTransferSchema = z.object({
  inventoryItemId: z.string().uuid('Select an inventory item'),
  targetBranchId: z.string().uuid('Select destination branch'),
  quantity: z.coerce.number().positive('Transfer quantity must be greater than zero'),
  reason: z.string().trim().max(250).optional().or(z.literal('')),
});

export const customUnitSchema = z.object({
  code: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{1,20}$/, 'Unit code must be lowercase letters/digits'),
  name: z.string().trim().min(2).max(60),
  unitType: z.enum(['weight', 'volume', 'count', 'custom']).default('custom'),
  baseUnitCode: z.string().trim().toLowerCase().min(1).max(20),
  conversionToBase: z.coerce.number().positive('Conversion factor must be > 0'),
});
