import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  branchFormSchema,
  DEFAULT_OPERATING_HOURS,
  MAX_LOGO_SIZE_BYTES,
  operatingHoursSchema,
  organizationProfileSchema,
  parseOperatingHours,
  receiptAndOrderSettingsSchema,
  regionalSettingsSchema,
  taxSettingsSchema,
  validateLogoFile,
} from '@/lib/validation/settings';

describe('Task 02 — Restaurant settings & branch validation', () => {
  it('validates restaurant profile and rejects invalid email or short name', () => {
    expect(
      organizationProfileSchema.safeParse({
        name: 'Lahore Grill',
        legalName: 'Lahore Grill Foods Pvt Ltd',
        businessType: 'fast_food',
        contactEmail: 'info@lahoregrill.pk',
        contactPhone: '+92 300 0000000',
        address: 'MM Alam Road, Lahore',
      }).success,
    ).toBe(true);

    expect(
      organizationProfileSchema.safeParse({
        name: 'A',
        businessType: 'restaurant',
        contactEmail: 'not-an-email',
      }).success,
    ).toBe(false);
  });

  it('validates regional settings', () => {
    expect(
      regionalSettingsSchema.safeParse({
        currencyCode: 'PKR',
        currencySymbol: 'Rs',
        timezone: 'Asia/Karachi',
        countryCode: 'PK',
        languageCode: 'en',
        dateFormat: 'DD/MM/YYYY',
      }).success,
    ).toBe(true);

    expect(
      regionalSettingsSchema.safeParse({
        currencyCode: 'PK',
        currencySymbol: 'Rs',
        timezone: 'Asia/Karachi',
        countryCode: 'PAK',
        languageCode: 'en',
        dateFormat: 'DD/MM/YYYY',
      }).success,
    ).toBe(false);
  });

  it('enforces tax rate bounds 0..100', () => {
    expect(
      taxSettingsSchema.safeParse({
        taxEnabled: true,
        defaultTaxRate: 16,
        taxInclusive: false,
      }).success,
    ).toBe(true);

    expect(
      taxSettingsSchema.safeParse({
        taxEnabled: true,
        defaultTaxRate: 150,
        taxInclusive: false,
      }).success,
    ).toBe(false);
  });

  it('validates receipt paper width (58mm/80mm) and order number format', () => {
    expect(
      receiptAndOrderSettingsSchema.safeParse({
        orderNumberPrefix: 'RX',
        orderNumberFormat: '{PREFIX}-{YYYY}-{SEQ}',
        defaultOrderType: 'dine_in',
        tableManagementEnabled: true,
        receiptPaperWidthMm: 80,
        receiptHeader: 'Welcome!',
        receiptFooter: 'Thank you!',
      }).success,
    ).toBe(true);

    expect(
      receiptAndOrderSettingsSchema.safeParse({
        orderNumberPrefix: 'RX',
        orderNumberFormat: 'NO-PLACEHOLDER',
        defaultOrderType: 'dine_in',
        tableManagementEnabled: true,
        receiptPaperWidthMm: 100,
      }).success,
    ).toBe(false);
  });

  it('validates branch form and operating hours with safe defaults', () => {
    expect(
      branchFormSchema.safeParse({
        name: 'Clifton Branch',
        code: 'CLF-01',
        city: 'Karachi',
        countryCode: 'PK',
        timezone: 'Asia/Karachi',
        isActive: true,
      }).success,
    ).toBe(true);

    expect(operatingHoursSchema.safeParse(DEFAULT_OPERATING_HOURS).success).toBe(true);
    expect(parseOperatingHours({ invalid: true })).toEqual(DEFAULT_OPERATING_HOURS);
  });
});

describe('Task 02 — Secure logo file validation', () => {
  it('accepts valid PNG, JPEG, and WebP logos within 2 MB', () => {
    expect(
      validateLogoFile({ name: 'logo.png', type: 'image/png', size: 120_000 }),
    ).toEqual({ ok: true, extension: 'png' });

    expect(
      validateLogoFile({ name: 'logo.webp', type: 'image/webp', size: 50_000 }),
    ).toEqual({ ok: true, extension: 'webp' });
  });

  it('rejects disallowed MIME types, empty files, and oversized files', () => {
    const svg = validateLogoFile({
      name: 'evil.svg',
      type: 'image/svg+xml',
      size: 1024,
    });
    expect(svg.ok).toBe(false);

    const tooBig = validateLogoFile({
      name: 'huge.png',
      type: 'image/png',
      size: MAX_LOGO_SIZE_BYTES + 1,
    });
    expect(tooBig.ok).toBe(false);

    const empty = validateLogoFile({
      name: 'empty.png',
      type: 'image/png',
      size: 0,
    });
    expect(empty.ok).toBe(false);
  });
});

describe('Task 02 — Storage RLS migration invariants', () => {
  it('defines organization-assets bucket and INSERT/SELECT/UPDATE/DELETE tenant policies', () => {
    const sqlPath = path.resolve(
      process.cwd(),
      'supabase',
      'migrations',
      '0004b_onboarding_and_storage.sql',
    );
    expect(fs.existsSync(sqlPath)).toBe(true);
    const sql = fs.readFileSync(sqlPath, 'utf8');

    expect(sql).toContain("'organization-assets'");
    expect(sql).toContain('for select');
    expect(sql).toContain('for insert');
    expect(sql).toContain('for update');
    expect(sql).toContain('for delete');
    expect(sql).toContain("private.has_org_permission(((storage.foldername(name))[1])::uuid, 'org.update')");
  });
});
