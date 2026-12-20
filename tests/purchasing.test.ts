import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computePoLineTotal,
  reconcileSupplierBalance,
  supplierLedgerSchema,
  supplierSchema,
} from '@/lib/validation/purchasing';

describe('Task 11 — PO totals & supplier balance reconciliation', () => {
  it('computes decimal-safe PO line subtotal, tax, and total', () => {
    const res = computePoLineTotal(10, '450.00', '16');
    expect(res.subtotal).toBe('4500.00');
    expect(res.tax).toBe('720.00');
    expect(res.total).toBe('5220.00');
  });

  it('reconciles supplier balance across opening, purchases, payments, returns, and adjustments', () => {
    const balance = reconcileSupplierBalance('10000.00', [
      { entryType: 'purchase', amount: '25000.00' },
      { entryType: 'payment', amount: '15000.00' },
      { entryType: 'return', amount: '2500.00' },
      { entryType: 'adjustment', amount: '-500.00' },
    ]);
    expect(balance).toBe('17000.00');
  });

  it('validates supplier and ledger schemas', () => {
    expect(supplierSchema.safeParse({ name: 'Metro Cash & Carry' }).success).toBe(true);
    expect(
      supplierLedgerSchema.safeParse({
        supplierId: '11111111-1111-4111-8111-111111111111',
        entryType: 'payment',
        amount: 5000,
        notes: 'Bank transfer #8832',
      }).success,
    ).toBe(true);
  });
});

describe('Task 11 — SQL migration 0014 goods receipt linkage & RLS invariants', () => {
  it('enables RLS on all 5 purchasing tables and links stock movements to goods_receipt', () => {
    const sql = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase', 'migrations', '0014_suppliers_and_purchasing.sql'),
      'utf8',
    );

    for (const table of [
      'public.suppliers',
      'public.purchase_orders',
      'public.purchase_order_items',
      'public.goods_receipts',
      'public.supplier_ledger',
    ]) {
      expect(sql).toContain(`alter table ${table} enable row level security;`);
    }

    expect(sql).toContain('public.receive_purchase_order_items');
    expect(sql).toContain('public.record_supplier_ledger_entry');
    expect(sql).toContain("'goods_receipt'");
    expect(sql).not.toContain('auth.role()');
  });
});
