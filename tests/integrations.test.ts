import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  getServerIntegrationStatuses,
  signWebhookPayload,
  verifyWebhookSignature,
  webhookEndpointSchema,
} from '@/lib/integrations/providers';

describe('Task 21 — Notifications & External Integrations', () => {
  it('signs and verifies HMAC-SHA256 webhook payloads with constant-time check', () => {
    const body = JSON.stringify({ event: 'order.completed', orderId: 'ord-123' });
    const secret = 'test-webhook-signing-secret-xyz';
    const sig = signWebhookPayload(body, secret);

    expect(verifyWebhookSignature(body, sig, secret)).toBe(true);
    expect(verifyWebhookSignature(`${body} `, sig, secret)).toBe(false);
    expect(verifyWebhookSignature(body, sig, 'wrong-secret')).toBe(false);
    expect(verifyWebhookSignature(body, '', secret)).toBe(false);
  });

  it('enforces HTTPS-only webhook URLs', () => {
    expect(
      webhookEndpointSchema.safeParse({
        url: 'https://hooks.example.com/restorax',
        event: 'order.completed',
      }).success,
    ).toBe(true);

    expect(
      webhookEndpointSchema.safeParse({
        url: 'http://insecure.example.com/hook',
        event: 'order.completed',
      }).success,
    ).toBe(false);
  });

  it('reports honest integration status and enforces RLS in 0023 migration', () => {
    const statuses = getServerIntegrationStatuses();
    expect(statuses.length).toBeGreaterThanOrEqual(7);
    expect(statuses.some((s) => s.providerType === 'order_payment')).toBe(true);
    expect(statuses.some((s) => s.providerType === 'billing_payment')).toBe(true);

    const sql = fs.readFileSync(
      path.join(process.cwd(), 'supabase/migrations/0023_notifications_and_integrations.sql'),
      'utf8',
    );
    expect(sql).toContain('alter table public.notifications enable row level security');
    expect(sql).toContain('alter table public.webhook_endpoints enable row level security');
    expect(sql).toContain('uq_notif_delivery_org_idem');
  });
});
