import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  canTransitionTicketStatus,
  getTicketTimerState,
  kitchenStationSchema,
} from '@/lib/validation/kds';

describe('Task 08 — KDS validation, status transitions & preparation timers', () => {
  it('validates kitchen station thresholds', () => {
    expect(
      kitchenStationSchema.safeParse({
        code: 'tandoor',
        name: 'Tandoor Station',
        warningMinutes: 10,
        criticalMinutes: 20,
      }).success,
    ).toBe(true);

    expect(
      kitchenStationSchema.safeParse({
        code: 'tandoor',
        name: 'Tandoor',
        warningMinutes: 25,
        criticalMinutes: 10,
      }).success,
    ).toBe(false);
  });

  it('enforces valid ticket status progression and locks served/cancelled tickets', () => {
    expect(canTransitionTicketStatus('new', 'accepted')).toBe(true);
    expect(canTransitionTicketStatus('accepted', 'preparing')).toBe(true);
    expect(canTransitionTicketStatus('preparing', 'ready')).toBe(true);
    expect(canTransitionTicketStatus('ready', 'served')).toBe(true);

    expect(canTransitionTicketStatus('served', 'preparing')).toBe(false);
    expect(canTransitionTicketStatus('cancelled', 'accepted')).toBe(false);
  });

  it('classifies preparation timers into normal, warning, and critical states', () => {
    const base = Date.parse('2026-12-21T12:00:00Z');
    const normal = getTicketTimerState('2026-12-21T12:00:00Z', base + 4 * 60_000, 10, 20);
    expect(normal.severity).toBe('normal');
    expect(normal.formatted).toBe('04:00');

    const warn = getTicketTimerState('2026-12-21T12:00:00Z', base + 12 * 60_000, 10, 20);
    expect(warn.severity).toBe('warning');

    const crit = getTicketTimerState('2026-12-21T12:00:00Z', base + 22 * 60_000, 10, 20);
    expect(crit.severity).toBe('critical');
  });
});

describe('Task 08 — SQL migration 0011 idempotent routing, sync & RLS invariants', () => {
  it('enforces unique order+station routing, POS sync, Realtime, and branch RLS', () => {
    const sql = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase', 'migrations', '0011_kitchen_stations_and_tickets.sql'),
      'utf8',
    );

    for (const table of [
      'public.kitchen_stations',
      'public.kitchen_tickets',
      'public.kitchen_ticket_items',
      'public.kitchen_ticket_events',
    ]) {
      expect(sql).toContain(`alter table ${table} enable row level security;`);
    }

    expect(sql).toContain('uq_kitchen_tickets_order_station');
    expect(sql).toContain('on conflict (order_id, station_code) do nothing');
    expect(sql).toContain('public.route_order_to_kitchen');
    expect(sql).toContain('public.transition_kitchen_ticket_status');
    expect(sql).toContain('supabase_realtime');
    expect(sql).not.toContain('auth.role()');
  });
});
