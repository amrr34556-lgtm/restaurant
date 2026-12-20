import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildOfflineOrderRecord,
  offlineSyncPayloadSchema,
  parseRecoverySnapshot,
  serializeRecoverySnapshot,
} from '@/lib/offline/db';

describe('Task 17 — Offline-First PWA & Single-Computer POS', () => {
  it('builds a durable offline order with idempotency key and manual payment verification', () => {
    const order = buildOfflineOrderRecord({
      localId: 'local-uuid-001',
      deviceKey: 'pos-device-a1',
      config: {
        organizationId: '11111111-1111-4111-8111-111111111111',
        organizationName: 'Lahore Grill',
        branchId: '22222222-2222-4222-8222-222222222222',
        branchName: 'Gulberg Branch',
        currencyCode: 'PKR',
        taxEnabled: true,
        defaultTaxRate: '16.0000',
        taxInclusive: false,
        receiptFooter: 'Thanks!',
        cachedAt: '2026-04-01T10:00:00Z',
      },
      orderType: 'counter',
      customerName: 'Walk-in',
      paymentMethod: 'jazzcash',
      paymentReference: 'JC-9988',
      cartLines: [
        {
          product: {
            id: '33333333-3333-4333-8333-333333333333',
            name: 'Zinger Burger',
            sellingPrice: '500.00',
            taxExempt: false,
            taxRateOverride: null,
            taxInclusive: null,
            categoryName: 'Burgers',
            variants: [],
          },
          variantId: null,
          variantName: null,
          unitPrice: '500.00',
          quantity: 2,
        },
      ],
    });

    expect(order.idempotencyKey).toBe('offline-pos-device-a1-local-uuid-001');
    expect(order.paymentVerificationMode).toBe('manual');
    expect(order.syncStatus).toBe('pending');
    expect(order.subtotal).toBe('1000.00');
    expect(order.taxTotal).toBe('160.00');
    expect(order.grandTotal).toBe('1160.00');
  });

  it('rejects non-manual payment verification modes in offline sync payloads', () => {
    const invalid = offlineSyncPayloadSchema.safeParse({
      localId: 'local-1234',
      idempotencyKey: 'offline-dev-local-1234',
      deviceKey: 'pos-1234',
      items: [{ productId: '33333333-3333-4333-8333-333333333333', quantity: 1 }],
      clientGrandTotal: '500.00',
      paymentMethod: 'jazzcash',
      paymentVerificationMode: 'gateway_verified',
      createdAt: '2026-04-01T10:00:00Z',
    });
    expect(invalid.success).toBe(false);
  });

  it('round-trips local recovery backup JSON cleanly', () => {
    const serialized = serializeRecoverySnapshot({
      version: 1,
      exportedAt: '2026-04-01T12:00:00Z',
      device: {
        deviceKey: 'pos-001',
        deviceName: 'Main Counter PC',
        lastSyncAt: null,
        lastCatalogSyncAt: '2026-04-01T09:00:00Z',
      },
      config: null,
      products: [],
      orders: [],
    });
    const parsed = parseRecoverySnapshot(serialized);
    expect(parsed.device.deviceKey).toBe('pos-001');
    expect(parsed.orders).toEqual([]);
  });

  it('ships PWA manifest, service worker, and idempotent offline sync migration with RLS', () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'public/manifest.webmanifest'), 'utf8'),
    );
    expect(manifest.start_url).toBe('/dashboard/offline-pos');
    expect(manifest.display).toBe('standalone');

    const sw = fs.readFileSync(path.join(process.cwd(), 'public/sw.js'), 'utf8');
    expect(sw).toContain('restorax-pos-shell-v1');
    expect(sw).not.toContain('indexedDB.deleteDatabase');

    const sql = fs.readFileSync(
      path.join(process.cwd(), 'supabase/migrations/0019_offline_pos_sync.sql'),
      'utf8',
    );
    expect(sql).toContain('uq_offline_sync_org_idem');
    expect(sql).toContain('alter table public.offline_sync_events enable row level security');
    expect(sql).toContain('private.has_branch_access(organization_id, branch_id)');
  });
});
