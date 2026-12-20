import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ManualPaymentFallbackAdapter,
  verifyHmacSha256Signature,
} from '@/lib/payments/provider-adapter';
import {
  deliveryZoneSchema,
  validateDeliveryZoneEligibility,
} from '@/lib/validation/delivery';

describe('Task 14 — Delivery zones & payment webhook security', () => {
  it('enforces delivery zone minimum order threshold and returns exact fee', () => {
    const zone = { name: 'Clifton', deliveryFee: 200, minOrderAmount: 1000 };

    expect(validateDeliveryZoneEligibility({ subtotal: 850, zone }).ok).toBe(false);
    expect(validateDeliveryZoneEligibility({ subtotal: 1200, zone })).toEqual({
      ok: true,
      deliveryFee: 200,
    });
  });

  it('verifies HMAC-SHA256 webhook signatures using timing-safe comparison', () => {
    const secret = 'test-webhook-secret';
    const payload = JSON.stringify({ event: 'payment.succeeded', amount: 1500 });
    const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');

    expect(verifyHmacSha256Signature(payload, `sha256=${sig}`, secret)).toBe(true);
    expect(verifyHmacSha256Signature(payload, 'sha256=deadbeef', secret)).toBe(false);
    expect(verifyHmacSha256Signature('tampered', `sha256=${sig}`, secret)).toBe(false);
  });

  it('keeps manual payment fallback explicitly marked manual (not gateway_verified)', async () => {
    const adapter = new ManualPaymentFallbackAdapter();
    const res = await adapter.verifyTransaction('COD-123');
    expect(res.verificationMode).toBe('manual');
    expect(res.verified).toBe(false);
  });

  it('validates delivery zone schema', () => {
    expect(
      deliveryZoneSchema.safeParse({
        name: 'DHA Phase 6',
        deliveryFee: 250,
        minOrderAmount: 1000,
        estimatedMinutes: 40,
      }).success,
    ).toBe(true);
  });
});

describe('Task 14 — SQL migration 0017 scoped public RPC & branch RLS invariants', () => {
  it('enables RLS on delivery tables and exposes only scoped public RPCs', () => {
    const sql = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase', 'migrations', '0017_delivery_and_online_orders.sql'),
      'utf8',
    );

    expect(sql).toContain('alter table public.delivery_zones enable row level security;');
    expect(sql).toContain('alter table public.delivery_assignments enable row level security;');
    expect(sql).toContain('public.get_public_qr_menu');
    expect(sql).toContain('public.place_public_online_order');
    expect(sql).toContain('public.get_public_order_status');
    expect(sql).toContain('uq_orders_tracking_token');
    expect(sql).not.toContain('auth.role()');
  });
});
