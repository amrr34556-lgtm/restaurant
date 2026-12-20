import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { getPublicEnv, isSupabaseConfigured } from '@/lib/env';
import { canAccessBranch, hasPermission } from '@/lib/auth/permissions';
import { normalizeBranchCode, slugify } from '@/lib/utils';
import {
  loginSchema,
  onboardingSchema,
  registerSchema,
} from '@/lib/validation/auth';

describe('Environment validation', () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  afterEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalKey;
  });

  it('rejects missing or invalid Supabase environment variables', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'not-a-url';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = '';

    expect(isSupabaseConfigured()).toBe(false);
    expect(() => getPublicEnv()).toThrow(/Invalid public environment configuration/);
  });

  it('accepts valid Supabase public configuration', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'sb_publishable_test_key';

    expect(isSupabaseConfigured()).toBe(true);
    const env = getPublicEnv();
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe('https://example.supabase.co');
    expect(env.NEXT_PUBLIC_SUPABASE_ANON_KEY).toBe('sb_publishable_test_key');
  });
});

describe('Auth & Onboarding Zod validation', () => {
  it('validates registration input and rejects mismatched passwords', () => {
    const valid = registerSchema.safeParse({
      fullName: 'Ali Hassan',
      email: 'ali@restorax.pk',
      password: 'StrongPassword123!',
      confirmPassword: 'StrongPassword123!',
    });
    expect(valid.success).toBe(true);

    const mismatch = registerSchema.safeParse({
      fullName: 'Ali Hassan',
      email: 'ali@restorax.pk',
      password: 'StrongPassword123!',
      confirmPassword: 'DifferentPassword123!',
    });
    expect(mismatch.success).toBe(false);
  });

  it('validates login input', () => {
    expect(
      loginSchema.safeParse({ email: 'owner@restorax.pk', password: 'secret' }).success,
    ).toBe(true);
    expect(
      loginSchema.safeParse({ email: 'invalid-email', password: '' }).success,
    ).toBe(false);
  });

  it('validates onboarding payload and enforces slug/code formats', () => {
    const valid = onboardingSchema.safeParse({
      organizationName: 'Karachi Spice House',
      organizationSlug: 'karachi-spice-house',
      businessType: 'restaurant',
      branchName: 'Clifton Main',
      branchCode: 'CLF-01',
      currencyCode: 'PKR',
      currencySymbol: 'Rs',
      timezone: 'Asia/Karachi',
      countryCode: 'PK',
    });
    expect(valid.success).toBe(true);

    const invalidSlug = onboardingSchema.safeParse({
      organizationName: 'Karachi Spice House',
      organizationSlug: 'Invalid Slug!!',
      businessType: 'restaurant',
      branchName: 'Main',
      branchCode: 'MAIN',
      currencyCode: 'PKR',
      currencySymbol: 'Rs',
      timezone: 'Asia/Karachi',
      countryCode: 'PK',
    });
    expect(invalidSlug.success).toBe(false);
  });
});

describe('Slug and branch code utilities', () => {
  it('normalizes organization slugs safely', () => {
    expect(slugify('Karachi Spice & Grill!')).toBe('karachi-spice-grill');
    expect(slugify('  --Al-Baik Express--  ')).toBe('al-baik-express');
  });

  it('normalizes branch codes with safe fallback', () => {
    expect(normalizeBranchCode('main-01')).toBe('MAIN-01');
    expect(normalizeBranchCode('!')).toBe('MAIN');
  });
});

describe('RBAC & branch access authorization helpers', () => {
  it('grants all permissions to organization owners', () => {
    expect(
      hasPermission({ isOwner: true, permissions: [] }, 'billing.manage'),
    ).toBe(true);
  });

  it('checks explicit permissions for non-owner roles', () => {
    const cashier = { isOwner: false, permissions: ['org.read', 'branch.read', 'pos.access'] };
    expect(hasPermission(cashier, 'pos.access')).toBe(true);
    expect(hasPermission(cashier, 'billing.manage')).toBe(false);
  });

  it('enforces branch-level access isolation', () => {
    const branchManager = {
      isOwner: false,
      allBranches: false,
      authorizedBranchIds: ['branch-a'],
    };
    expect(canAccessBranch(branchManager, 'branch-a')).toBe(true);
    expect(canAccessBranch(branchManager, 'branch-b')).toBe(false);

    const orgOwner = {
      isOwner: true,
      allBranches: false,
      authorizedBranchIds: [],
    };
    expect(canAccessBranch(orgOwner, 'branch-b')).toBe(true);
  });
});

describe('SQL migrations 0001-0004 security and schema invariants', () => {
  const migrationsDir = path.resolve(process.cwd(), 'supabase', 'migrations');
  const expectedFiles = [
    '0001_extensions_and_helpers.sql',
    '0002_profiles_and_organizations.sql',
    '0003_branches_and_memberships.sql',
    '0004_roles_and_permissions.sql',
  ];

  it('contains all four Task 01 migration files', () => {
    for (const file of expectedFiles) {
      expect(fs.existsSync(path.join(migrationsDir, file))).toBe(true);
    }
  });

  it('enables RLS on every public table and avoids deprecated auth.role()', () => {
    const combinedSql = expectedFiles
      .map((f) => fs.readFileSync(path.join(migrationsDir, f), 'utf8'))
      .join('\n');

    const tables = [
      'public.profiles',
      'public.organizations',
      'public.organization_settings',
      'public.branches',
      'public.organization_memberships',
      'public.membership_branches',
      'public.permissions',
      'public.roles',
      'public.role_permissions',
      'public.membership_roles',
    ];

    for (const table of tables) {
      expect(combinedSql).toContain(`alter table ${table} enable row level security;`);
    }

    expect(combinedSql).not.toContain('auth.role()');
    expect(combinedSql).toContain('create or replace function public.create_organization_with_branch');
    expect(combinedSql).toContain("set search_path = ''");
    expect(combinedSql).toContain('numeric(6, 4)');
  });
});
