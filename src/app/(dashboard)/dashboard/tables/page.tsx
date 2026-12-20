import type { Metadata } from 'next';
import Link from 'next/link';
import { Settings } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  TablesManager,
  type DiningAreaRow,
  type DiningTableRow,
  type ReservationRow,
  type TableEventRow,
} from '@/components/tables/tables-manager';

export const metadata: Metadata = {
  title: 'Dining Areas & Tables',
};

export default async function TablesPage() {
  const tenant = await requireTenantContext();

  if (tenant.settings && !tenant.settings.table_management_enabled) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Dining Areas & Tables
        </h1>
        <Alert variant="info" title="Table management is disabled">
          Your restaurant is currently configured for takeaway/counter service without dining table
          management. You can enable it anytime in Restaurant Settings.
        </Alert>
        <Link href="/dashboard/settings">
          <Button variant="outline">
            <Settings className="h-4 w-4" />
            Open Restaurant Settings
          </Button>
        </Link>
      </div>
    );
  }

  if (!tenant.activeBranch) {
    return (
      <Alert variant="error">No active branch found. Create a branch to manage tables.</Alert>
    );
  }

  const subject = {
    isOwner: tenant.membership.is_owner,
    permissions: tenant.permissions,
  };

  const supabase = await createClient();
  const branchId = tenant.activeBranch.id;

  const [areasRes, tablesRes, reservationsRes, eventsRes] = await Promise.all([
    supabase
      .from('dining_areas')
      .select('id, name, floor_level, sort_order')
      .eq('organization_id', tenant.organization.id)
      .eq('branch_id', branchId)
      .order('sort_order', { ascending: true })
      .returns<DiningAreaRow[]>(),
    supabase
      .from('dining_tables')
      .select(
        'id, dining_area_id, table_number, label, capacity, status, assigned_waiter_id, merged_into_table_id, shape, version',
      )
      .eq('organization_id', tenant.organization.id)
      .eq('branch_id', branchId)
      .order('table_number', { ascending: true })
      .returns<DiningTableRow[]>(),
    supabase
      .from('table_reservations')
      .select(
        'id, table_id, customer_name, customer_phone, party_size, reserved_for, duration_minutes, status, notes',
      )
      .eq('organization_id', tenant.organization.id)
      .eq('branch_id', branchId)
      .order('reserved_for', { ascending: true })
      .limit(50)
      .returns<ReservationRow[]>(),
    supabase
      .from('table_events')
      .select('id, table_id, event_type, previous_status, new_status, created_at')
      .eq('organization_id', tenant.organization.id)
      .eq('branch_id', branchId)
      .order('created_at', { ascending: false })
      .limit(50)
      .returns<TableEventRow[]>(),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Dining Areas, Tables & Reservations
        </h1>
        <p className="text-sm text-slate-600">
          Managing floor layout and table sessions for{' '}
          <strong className="text-slate-900">
            {tenant.activeBranch.name} ({tenant.activeBranch.code})
          </strong>
          .
        </p>
      </div>

      <TablesManager
        areas={areasRes.data ?? []}
        tables={tablesRes.data ?? []}
        reservations={reservationsRes.data ?? []}
        events={eventsRes.data ?? []}
        currentUserId={tenant.user.id}
        canManageTables={hasPermission(subject, 'tables.manage')}
        canManageReservations={hasPermission(subject, 'reservations.manage')}
      />
    </div>
  );
}
