import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import { buildCsv } from '@/lib/reports/analytics';

export async function GET(request: Request) {
  const tenant = await getTenantContext();
  if (!tenant) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'reports.view',
    )
  ) {
    return NextResponse.json({ error: 'Permission denied: reports.view required' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const from = searchParams.get('from');
  const to = searchParams.get('to');
  const branchId = searchParams.get('branchId');

  const supabase = await createClient();
  let query = supabase
    .from('orders')
    .select(
      'order_number, order_type, status, payment_status, items_subtotal, order_discount_total, tax_total, refunded_total, grand_total, created_at',
    )
    .eq('organization_id', tenant.organization.id)
    .eq('status', 'completed')
    .order('created_at', { ascending: false })
    .limit(2000);

  if (branchId && branchId !== 'all') {
    query = query.eq('branch_id', branchId);
  }
  if (from) query = query.gte('created_at', `${from}T00:00:00Z`);
  if (to) query = query.lte('created_at', `${to}T23:59:59Z`);

  const { data: orders, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const csv = buildCsv(
    [
      'Order Number',
      'Order Type',
      'Payment Status',
      'Gross Sales',
      'Order Discount',
      'Tax Collected',
      'Refunded',
      'Grand Total',
      'Created At (UTC)',
    ],
    (orders ?? []).map((o) => [
      o.order_number,
      o.order_type,
      o.payment_status,
      o.items_subtotal,
      o.order_discount_total,
      o.tax_total,
      o.refunded_total,
      o.grand_total,
      o.created_at,
    ]),
  );

  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="restorax-sales-report-${from ?? 'all'}.csv"`,
    },
  });
}
