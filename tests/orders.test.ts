import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  canTransitionOrderStatus,
  submitPosOrderSchema,
} from '@/lib/validation/orders';

describe('Task 06 — POS Order validation & lifecycle state machine', () => {
  it('validates a complete POS order payload and rejects empty carts or missing idempotency keys', () => {
    expect(
      submitPosOrderSchema.safeParse({
        idempotencyKey: 'pos-12345678-abcd',
        orderType: 'dine_in',
        targetMode: 'send_to_kitchen',
        items: [
          {
            productId: '11111111-1111-4111-8111-111111111111',
            quantity: 2,
          },
        ],
      }).success,
    ).toBe(true);

    expect(
      submitPosOrderSchema.safeParse({
        idempotencyKey: 'short',
        orderType: 'takeaway',
        targetMode: 'complete',
        items: [],
      }).success,
    ).toBe(false);
  });

  it('enforces valid order lifecycle transitions and locks terminal states', () => {
    expect(canTransitionOrderStatus('draft', 'confirmed')).toBe(true);
    expect(canTransitionOrderStatus('confirmed', 'preparing')).toBe(true);
    expect(canTransitionOrderStatus('preparing', 'ready')).toBe(true);
    expect(canTransitionOrderStatus('ready', 'completed')).toBe(true);
    expect(canTransitionOrderStatus('confirmed', 'cancelled')).toBe(true);

    expect(canTransitionOrderStatus('completed', 'cancelled')).toBe(false);
    expect(canTransitionOrderStatus('cancelled', 'confirmed')).toBe(false);
    expect(canTransitionOrderStatus('pending', 'pending')).toBe(false);
  });
});

describe('Task 06 — SQL migration 0008 transactional, idempotency & RLS invariants', () => {
  it('enables RLS, idempotency, atomic sequences, historical snapshots, and cancel audit checks', () => {
    const sqlPath = path.resolve(
      process.cwd(),
      'supabase',
      'migrations',
      '0008_orders_and_order_items.sql',
    );
    expect(fs.existsSync(sqlPath)).toBe(true);
    const sql = fs.readFileSync(sqlPath, 'utf8');

    const tables = [
      'public.branch_order_sequences',
      'public.orders',
      'public.order_items',
      'public.order_audit_logs',
    ];
    for (const table of tables) {
      expect(sql).toContain(`alter table ${table} enable row level security;`);
    }

    expect(sql).toContain('uq_orders_org_idempotency');
    expect(sql).toContain('public.branch_order_sequences');
    expect(sql).toContain('modifiers_snapshot jsonb');
    expect(sql).toContain('public.create_pos_order');
    expect(sql).toContain('public.transition_order_status');
    expect(sql).toContain("private.has_org_permission(v_order.organization_id, 'orders.cancel')");
    expect(sql).toContain('A cancellation reason is required');
    expect(sql).not.toContain('auth.role()');
  });
});
