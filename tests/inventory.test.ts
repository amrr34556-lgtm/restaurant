import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  convertUnitQuantity,
  inventoryItemSchema,
  isLowStock,
  stockMovementSchema,
  SYSTEM_UNIT_SPECS,
} from '@/lib/validation/inventory';

describe('Task 09 — Validated unit conversions & low-stock rules', () => {
  it('converts compatible weight and volume units accurately', () => {
    expect(convertUnitQuantity(2.5, SYSTEM_UNIT_SPECS.kg, SYSTEM_UNIT_SPECS.g)).toBe(2500);
    expect(convertUnitQuantity(500, SYSTEM_UNIT_SPECS.g, SYSTEM_UNIT_SPECS.kg)).toBe(0.5);
    expect(convertUnitQuantity(1.25, SYSTEM_UNIT_SPECS.l, SYSTEM_UNIT_SPECS.ml)).toBe(1250);
  });

  it('supports custom unit conversions to base units and blocks incompatible dimensions', () => {
    const eggTray = { code: 'tray', unitType: 'custom' as const, baseUnitCode: 'pcs', conversionToBase: 30 };
    expect(convertUnitQuantity(2, eggTray, SYSTEM_UNIT_SPECS.pcs)).toBe(60);

    expect(() =>
      convertUnitQuantity(1, SYSTEM_UNIT_SPECS.kg, SYSTEM_UNIT_SPECS.l),
    ).toThrow(/Incompatible unit conversion/);
  });

  it('classifies low stock and critical stock accurately', () => {
    expect(isLowStock(10, 2, 5)).toBe('ok');
    expect(isLowStock(4, 2, 5)).toBe('low');
    expect(isLowStock(2, 2, 5)).toBe('critical');
  });

  it('validates inventory item and stock movement schemas', () => {
    expect(
      inventoryItemSchema.safeParse({
        name: 'Chicken Fillet',
        unitCode: 'kg',
        unitCost: 680,
        minStock: 2,
        reorderLevel: 5,
      }).success,
    ).toBe(true);

    expect(
      stockMovementSchema.safeParse({
        inventoryItemId: '11111111-1111-4111-8111-111111111111',
        movementType: 'wastage',
        quantity: 1.5,
        reason: 'Spoiled batch',
      }).success,
    ).toBe(true);
  });
});

describe('Task 09 — SQL migration 0012 immutability, negative-stock policy & RLS', () => {
  it('enforces immutable ledger, negative stock guard, atomic transfer, and branch RLS', () => {
    const sql = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase', 'migrations', '0012_inventory_and_units.sql'),
      'utf8',
    );

    for (const table of [
      'public.units',
      'public.inventory_items',
      'public.inventory_balances',
      'public.stock_movements',
    ]) {
      expect(sql).toContain(`alter table ${table} enable row level security;`);
    }

    expect(sql).toContain('allow_negative_stock');
    expect(sql).toContain('private.prevent_stock_movement_mutation');
    expect(sql).toContain('public.record_stock_movement');
    expect(sql).toContain('public.transfer_branch_stock');
    expect(sql).toContain('Negative stock is disabled');
    expect(sql).not.toContain('auth.role()');
  });
});
