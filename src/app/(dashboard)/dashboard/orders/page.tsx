import type { Metadata } from 'next';
import Link from 'next/link';
import { ShoppingBag } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { OrdersList, type OrderSummaryRow } from '@/components/orders/orders-list';

export const metadata: Metadata = {
  title: 'Orders History',
};

export default async function OrdersPage() {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) {
    return <Alert variant="error">No active branch found.</Alert>;
  }

  const supabase = await createClient();
  const { data: orders } = await supabase
    .from('orders')
    .select(
      'id, order_number, order_type, status, is_held, customer_name, customer_phone, currency_symbol, grand_total, created_at',
    )
    .eq('organization_id', tenant.organization.id)
    .eq('branch_id', tenant.activeBranch.id)
    .order('created_at', { ascending: false })
    .limit(100)
    .returns<OrderSummaryRow[]>();

  const canCancel = hasPermission(
    { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
    'orders.cancel',
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Orders History</h1>
          <p className="text-sm text-slate-600">
            Showing branch orders for{' '}
            <strong className="text-slate-900">
              {tenant.activeBranch.name} ({tenant.activeBranch.code})
            </strong>
            .
          </p>
        </div>

        <Link href="/dashboard/pos">
          <Button size="sm">
            <ShoppingBag className="h-4 w-4" />
            Open POS Terminal
          </Button>
        </Link>
      </div>

      <OrdersList orders={orders ?? []} canCancel={canCancel} />
    </div>
  );
}
