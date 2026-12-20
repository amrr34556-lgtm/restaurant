import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  evaluateLicensePolicy,
  generateEd25519KeyPair,
  generateLicenseKey,
  signLicensePayload,
  verifySignedLicensePayload,
  type SignedLicensePayload,
} from '@/lib/licensing/crypto';

describe('Task 19 — Lifetime License System', () => {
  it('signs and verifies Ed25519 license payloads and detects tampering', () => {
    const { publicKeyPem, privateKeyPem } = generateEd25519KeyPair();
    const key = generateLicenseKey('lifetime_hybrid');
    expect(key).toMatch(/^RXHYB-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/);

    const payload: SignedLicensePayload = {
      licenseKey: key,
      licenseType: 'lifetime_hybrid',
      organizationId: '11111111-1111-4111-8111-111111111111',
      maxDevices: 3,
      maxBranches: 3,
      hostingEntitlement: 'Local + 12m cloud',
      cloudAllowanceMonths: 12,
      updatesUntil: '2028-01-01T00:00:00Z',
      supportUntil: '2027-01-01T00:00:00Z',
      issuedAt: '2026-01-01T00:00:00Z',
    };

    const sig = signLicensePayload(payload, privateKeyPem);
    expect(verifySignedLicensePayload(payload, sig, publicKeyPem)).toBe(true);

    // Tampering with maxDevices must fail verification
    const tampered: SignedLicensePayload = { ...payload, maxDevices: 99 };
    expect(verifySignedLicensePayload(tampered, sig, publicKeyPem)).toBe(false);
  });

  it('enforces device limits, revocation, and update/support expiry rules', () => {
    const now = new Date('2026-06-01T00:00:00Z');

    const active = evaluateLicensePolicy({
      status: 'active',
      maxDevices: 2,
      activeDeviceCount: 2,
      updatesUntil: '2027-01-01T00:00:00Z',
      supportUntil: '2026-01-01T00:00:00Z',
      now,
    });
    expect(active.valid).toBe(true);
    expect(active.updatesActive).toBe(true);
    expect(active.supportActive).toBe(false);

    const exceeded = evaluateLicensePolicy({
      status: 'active',
      maxDevices: 1,
      activeDeviceCount: 2,
      updatesUntil: null,
      supportUntil: null,
      now,
    });
    expect(exceeded.valid).toBe(false);

    const revoked = evaluateLicensePolicy({
      status: 'revoked',
      maxDevices: 5,
      activeDeviceCount: 1,
      updatesUntil: null,
      supportUntil: null,
      now,
    });
    expect(revoked.valid).toBe(false);
  });

  it('enforces RLS on licenses, license_devices, and license_audit_logs in 0021', () => {
    const sql = fs.readFileSync(
      path.join(process.cwd(), 'supabase/migrations/0021_lifetime_licensing.sql'),
      'utf8',
    );
    expect(sql).toContain('alter table public.licenses enable row level security');
    expect(sql).toContain('alter table public.license_devices enable row level security');
    expect(sql).toContain('alter table public.license_audit_logs enable row level security');
  });
});
