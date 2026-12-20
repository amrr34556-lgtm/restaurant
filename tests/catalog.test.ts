import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  categorySchema,
  formatMoney,
  MAX_CATALOG_IMAGE_BYTES,
  menuSchema,
  productSchema,
  validateCatalogImageFile,
} from '@/lib/validation/catalog';

describe('Task 03 — Catalog Zod validation', () => {
  it('validates categories and rejects short names or negative sort order', () => {
    expect(
      categorySchema.safeParse({
        name: 'BBQ & Grills',
        description: 'Charcoal specialties',
        sortOrder: 1,
        isActive: true,
        branchIds: [],
      }).success,
    ).toBe(true);

    expect(
      categorySchema.safeParse({
        name: 'X',
        sortOrder: -1,
      }).success,
    ).toBe(false);
  });

  it('validates products and rejects negative prices or invalid tax override', () => {
    expect(
      productSchema.safeParse({
        name: 'Chicken Karahi (Full)',
        sku: 'KRH-01',
        costPrice: 850,
        sellingPrice: 1650,
        preparationStation: 'main_kitchen',
        productType: 'variant',
        taxExempt: false,
        taxRateOverride: 16,
        taxInclusive: 'exclusive',
        trackInventory: true,
        isAvailable: true,
        isOutOfStock: false,
        isActive: true,
      }).success,
    ).toBe(true);

    expect(
      productSchema.safeParse({
        name: 'Invalid Price Item',
        costPrice: -10,
        sellingPrice: 100,
      }).success,
    ).toBe(false);

    expect(
      productSchema.safeParse({
        name: 'Invalid Tax Item',
        costPrice: 10,
        sellingPrice: 100,
        taxRateOverride: 120,
      }).success,
    ).toBe(false);
  });

  it('validates menus', () => {
    expect(
      menuSchema.safeParse({
        name: 'Dinner Menu',
        description: 'Available 6pm to midnight',
        isActive: true,
        categoryIds: [],
        branchIds: [],
        scheduleStart: '18:00',
        scheduleEnd: '23:59',
      }).success,
    ).toBe(true);
  });
});

describe('Task 03 — Catalog image validation and money formatting', () => {
  it('validates allowed image types and 3 MB cap', () => {
    expect(
      validateCatalogImageFile({ size: 500_000, type: 'image/jpeg' }),
    ).toEqual({ ok: true, extension: 'jpg' });

    expect(
      validateCatalogImageFile({
        size: MAX_CATALOG_IMAGE_BYTES + 1,
        type: 'image/png',
      }).ok,
    ).toBe(false);

    expect(
      validateCatalogImageFile({ size: 1024, type: 'application/pdf' }).ok,
    ).toBe(false);
  });

  it('formats monetary amounts consistently', () => {
    expect(formatMoney('1250.5', 'Rs')).toBe('Rs 1250.50');
    expect(formatMoney(0, '$')).toBe('$ 0.00');
  });
});

describe('Task 03 — SQL migration 0005 security and schema invariants', () => {
  it('enables RLS on all 7 catalog tables and enforces tenant & branch isolation', () => {
    const sqlPath = path.resolve(
      process.cwd(),
      'supabase',
      'migrations',
      '0005_categories_and_products.sql',
    );
    expect(fs.existsSync(sqlPath)).toBe(true);
    const sql = fs.readFileSync(sqlPath, 'utf8');

    const tables = [
      'public.categories',
      'public.category_branch_availability',
      'public.products',
      'public.product_branch_availability',
      'public.menus',
      'public.menu_categories',
      'public.menu_branch_availability',
    ];

    for (const table of tables) {
      expect(sql).toContain(`alter table ${table} enable row level security;`);
    }

    expect(sql).toContain('numeric(12, 2)');
    expect(sql).toContain("private.has_org_permission(organization_id, 'catalog.manage')");
    expect(sql).toContain('private.has_branch_access(organization_id, branch_id)');
    expect(sql).toContain("'catalog-assets'");
    expect(sql).not.toContain('auth.role()');
  });
});
