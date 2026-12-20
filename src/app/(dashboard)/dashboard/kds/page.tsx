import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import { Alert } from '@/components/ui/alert';
import {
  KdsBoard,
  type KdsStationRow,
  type KdsTicketItemRow,
  type KdsTicketRow,
} from '@/components/kds/kds-board';

export const metadata: Metadata = {
  title: 'Kitchen Display System (KDS)',
};

export default async function KdsPage() {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) {
    return <Alert variant="error">No active branch selected.</Alert>;
  }

  const supabase = await createClient();
  const orgId = tenant.organization.id;
  const branchId = tenant.activeBranch.id;

  const [stationsRes, ticketsRes] = await Promise.all([
    supabase
      .from('kitchen_stations')
      .select('id, code, name, warning_minutes, critical_minutes')
      .eq('organization_id', orgId)
      .eq('branch_id', branchId)
      .order('sort_order', { ascending: true })
      .returns<KdsStationRow[]>(),
    supabase
      .from('kitchen_tickets')
      .select(
        'id, order_id, station_code, ticket_number, order_number, order_source, order_type, table_label, priority, status, special_instructions, created_at, served_at, cancelled_at',
      )
      .eq('organization_id', orgId)
      .eq('branch_id', branchId)
      .order('created_at', { ascending: true })
      .limit(100)
      .returns<KdsTicketRow[]>(),
  ]);

  const tickets = ticketsRes.data ?? [];
  const ticketIds = tickets.map((t) => t.id);

  const itemsRes =
    ticketIds.length > 0
      ? await supabase
          .from('kitchen_ticket_items')
          .select(
            'id, ticket_id, product_name, variant_name, modifiers_snapshot, quantity, notes, status',
          )
          .in('ticket_id', ticketIds)
          .returns<KdsTicketItemRow[]>()
      : { data: [] as KdsTicketItemRow[] };

  const subject = {
    isOwner: tenant.membership.is_owner,
    permissions: tenant.permissions,
  };
  const canManage =
    hasPermission(subject, 'kds.access') || hasPermission(subject, 'orders.create');

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Kitchen Display System (KDS)
        </h1>
        <p className="text-sm text-slate-600">
          Live station tickets for{' '}
          <strong className="text-slate-900">
            {tenant.activeBranch.name} ({tenant.activeBranch.code})
          </strong>
          .
        </p>
      </div>

      <KdsBoard
        branchId={branchId}
        stations={stationsRes.data ?? []}
        tickets={tickets}
        items={itemsRes.data ?? []}
        canManage={canManage}
      />
    </div>
  );
}
