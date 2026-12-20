import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { Alert } from '@/components/ui/alert';
import {
  DeliveryManager,
  type DeliveryAssignmentRow,
  type DeliveryZoneRow,
} from '@/components/delivery/delivery-manager';

export const metadata: Metadata = {
  title: 'Online Ordering, QR Menu & Delivery',
};

export default async function DeliveryPage() {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) {
    return <Alert variant="error">No active branch selected.</Alert>;
  }

  const supabase = await createClient();
  const [zonesRes, assignRes] = await Promise.all([
    supabase
      .from('delivery_zones')
      .select('id, name, delivery_fee, min_order_amount, estimated_minutes, is_active')
      .eq('organization_id', tenant.organization.id)
      .eq('branch_id', tenant.activeBranch.id)
      .order('name', { ascending: true })
      .returns<DeliveryZoneRow[]>(),
    supabase
      .from('delivery_assignments')
      .select('id, order_id, delivery_address, driver_name, driver_phone, status, created_at')
      .eq('organization_id', tenant.organization.id)
      .eq('branch_id', tenant.activeBranch.id)
      .order('created_at', { ascending: false })
      .limit(50)
      .returns<DeliveryAssignmentRow[]>(),
  ]);

  const qrMenuPath = `/menu/${tenant.organization.slug}?branch=${tenant.activeBranch.code}`;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Online Ordering, QR Menu &amp; Delivery
        </h1>
        <p className="text-sm text-slate-600">
          Public QR menu link, delivery zones, and driver dispatch for{' '}
          <strong className="text-slate-900">
            {tenant.activeBranch.name} ({tenant.activeBranch.code})
          </strong>
          .
        </p>
      </div>

      <DeliveryManager
        qrMenuPath={qrMenuPath}
        zones={zonesRes.data ?? []}
        assignments={assignRes.data ?? []}
        currencySymbol={tenant.settings?.currency_symbol ?? 'Rs'}
      />
    </div>
  );
}
