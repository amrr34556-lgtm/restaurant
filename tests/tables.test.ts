import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  canTransitionReservationStatus,
  canTransitionTableStatus,
  diningAreaSchema,
  diningTableSchema,
  reservationSchema,
} from '@/lib/validation/tables';

describe('Task 05 — Table & Reservation validation', () => {
  it('validates dining areas and tables', () => {
    expect(
      diningAreaSchema.safeParse({ name: 'Rooftop Lounge', floorLevel: '2nd Floor', sortOrder: 1 })
        .success,
    ).toBe(true);

    expect(
      diningTableSchema.safeParse({
        tableNumber: 'T-01',
        capacity: 4,
        shape: 'square',
      }).success,
    ).toBe(true);

    expect(
      diningTableSchema.safeParse({
        tableNumber: '',
        capacity: 0,
      }).success,
    ).toBe(false);
  });

  it('validates reservations', () => {
    expect(
      reservationSchema.safeParse({
        customerName: 'Ayesha Khan',
        customerPhone: '+92 300 5551234',
        partySize: 6,
        reservedFor: '2026-12-25T19:30',
        durationMinutes: 120,
      }).success,
    ).toBe(true);

    expect(
      reservationSchema.safeParse({
        customerName: 'A',
        customerPhone: '123',
        partySize: 0,
        reservedFor: '',
      }).success,
    ).toBe(false);
  });
});

describe('Task 05 — Table and reservation state machines', () => {
  it('enforces valid table status transitions', () => {
    expect(canTransitionTableStatus('available', 'occupied')).toBe(true);
    expect(canTransitionTableStatus('occupied', 'cleaning')).toBe(true);
    expect(canTransitionTableStatus('cleaning', 'available')).toBe(true);

    expect(canTransitionTableStatus('occupied', 'reserved')).toBe(false);
    expect(canTransitionTableStatus('cleaning', 'occupied')).toBe(false);
    expect(canTransitionTableStatus('available', 'available')).toBe(false);
  });

  it('enforces valid reservation status transitions', () => {
    expect(canTransitionReservationStatus('confirmed', 'seated')).toBe(true);
    expect(canTransitionReservationStatus('seated', 'completed')).toBe(true);
    expect(canTransitionReservationStatus('cancelled', 'seated')).toBe(false);
    expect(canTransitionReservationStatus('completed', 'cancelled')).toBe(false);
  });
});

describe('Task 05 — SQL migration 0007 concurrency & branch RLS invariants', () => {
  it('enables branch-scoped RLS and concurrency-safe row locking RPCs', () => {
    const sqlPath = path.resolve(
      process.cwd(),
      'supabase',
      'migrations',
      '0007_tables_and_dining_areas.sql',
    );
    expect(fs.existsSync(sqlPath)).toBe(true);
    const sql = fs.readFileSync(sqlPath, 'utf8');

    const tables = [
      'public.dining_areas',
      'public.dining_tables',
      'public.table_reservations',
      'public.table_events',
    ];
    for (const table of tables) {
      expect(sql).toContain(`alter table ${table} enable row level security;`);
    }

    expect(sql).toContain('private.has_branch_access(organization_id, branch_id)');
    expect(sql).toContain('uq_dining_tables_active_order');
    expect(sql).toContain('for update');
    expect(sql).toContain('v_table.version <> p_expected_version');
    expect(sql).toContain('public.transfer_table_session');
    expect(sql).toContain('public.merge_tables_session');
    expect(sql).not.toContain('auth.role()');
  });
});
