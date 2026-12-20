import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { canPerformPlatformAction } from '@/lib/admin/auth';

describe('Task 20 — Super Admin & Platform Control Panel', () => {
  it('restricts billing and org actions away from ordinary support agents', () => {
    expect(canPerformPlatformAction('super_admin', ['super_admin', 'billing_admin'])).toBe(true);
    expect(canPerformPlatformAction('billing_admin', ['super_admin', 'billing_admin'])).toBe(true);
    expect(canPerformPlatformAction('support_agent', ['super_admin', 'billing_admin'])).toBe(false);
    expect(
      canPerformPlatformAction('support_agent', ['super_admin', 'billing_admin', 'support_agent']),
    ).toBe(true);
  });

  it('enforces platform admin RLS and never grants write access to restaurant orders/payments in 0022', () => {
    const sql = fs.readFileSync(
      path.join(process.cwd(), 'supabase/migrations/0022_super_admin_and_platform.sql'),
      'utf8',
    );
    expect(sql).toContain('create or replace function private.is_platform_admin');
    expect(sql).toContain('alter table public.platform_admins enable row level security');
    expect(sql).toContain('alter table public.platform_audit_logs enable row level security');
    expect(sql).not.toContain('on public.orders');
    expect(sql).not.toContain('on public.payments');
  });
});
