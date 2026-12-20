import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import { formatMoney } from '@/lib/validation/catalog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  OrderPaymentPanel,
  type PaymentRow,
  type RefundRow,
} from '@/components/payments/order-payment-panel';

export const metadata: Metadata = {
  title: 'Order Details',
};

interface OrderItemRow {
  id: string;
  product_name: string;
  variant_name: string | null;
  modifiers_snapshot: Array<{ id: string; name: string; priceAdjustment: string }>;
  quantity: string;
  unit_price: string;
  discount_amount: string;
  tax_rate: string;
  tax_amount: string;
  line_total: string;
  notes: string | null;
}

interface OrderAuditRow {
  id: string;
  action: string;
  previous_status: string | null;
  new_status: string | null;
  reason: string | null;
  created_at: string;
}

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  const tenant = await requireTenantContext();
  const supabase = await createClient();

  const [orderRes, itemsRes, auditRes, paymentsRes, refundsRes, openSessionRes] =
    await Promise.all([
      supabase
        .from('orders')
        .select('*')
        .eq('id', orderId)
        .eq('organization_id', tenant.organization.id)
        .maybeSingle(),
      supabase
        .from('order_items')
        .select(
          'id, product_name, variant_name, modifiers_snapshot, quantity, unit_price, discount_amount, tax_rate, tax_amount, line_total, notes',
        )
        .eq('order_id', orderId)
        .order('created_at', { ascending: true })
        .returns<OrderItemRow[]>(),
      supabase
        .from('order_audit_logs')
        .select('id, action, previous_status, new_status, reason, created_at')
        .eq('order_id', orderId)
        .order('created_at', { ascending: false })
        .returns<OrderAuditRow[]>(),
      supabase
        .from('payments')
        .select(
          'id, payment_method, custom_method_name, verification_mode, amount, tendered_amount, change_amount, reference_number, status, created_at',
        )
        .eq('order_id', orderId)
        .order('created_at', { ascending: true })
        .returns<PaymentRow[]>(),
      supabase
        .from('refunds')
        .select('id, payment_id, amount, refund_method, reason, reference_number, created_at')
        .eq('order_id', orderId)
        .order('created_at', { ascending: true })
        .returns<RefundRow[]>(),
      tenant.activeBranch
        ? supabase
            .from('cash_sessions')
            .select('id')
            .eq('branch_id', tenant.activeBranch.id)
            .eq('status', 'open')
            .order('opened_at', { ascending: false })
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

  const order = orderRes.data;
  if (!order) notFound();

  const sym = order.currency_symbol ?? 'Rs';
  const subject = {
    isOwner: tenant.membership.is_owner,
    permissions: tenant.permissions,
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href="/dashboard/orders">
        <Button variant="ghost" size="sm" className="-ml-3">
          <ArrowLeft className="h-4 w-4" />
          Back to Orders
        </Button>
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-mono text-2xl font-bold text-slate-900">
            {order.order_number}
          </h1>
          <p className="text-sm text-slate-600 capitalize">
            {String(order.order_type).replace('_', ' ')} ·{' '}
            {new Date(order.created_at).toLocaleString()}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={order.status === 'completed' ? 'success' : 'default'}>
            {order.status}
          </Badge>
          {order.is_held && <Badge variant="warning">Held</Badge>}
        </div>
      </div>

      <OrderPaymentPanel
        orderId={order.id}
        orderStatus={order.status}
        paymentStatus={order.payment_status ?? 'unpaid'}
        grandTotal={String(order.grand_total)}
        paidTotal={String(order.paid_total ?? '0.00')}
        refundedTotal={String(order.refunded_total ?? '0.00')}
        receiptNumber={order.receipt_number ?? null}
        currencySymbol={sym}
        payments={paymentsRes.data ?? []}
        refunds={refundsRes.data ?? []}
        openCashSessionId={openSessionRes.data?.id ?? null}
        canRecordPayment={hasPermission(subject, 'payments.record')}
        canRefund={hasPermission(subject, 'payments.refund')}
      />

      <Card>
        <CardHeader>
          <CardTitle>Historical Order Snapshot</CardTitle>
          <CardDescription>
            Item names, unit prices, modifiers, and tax rates are permanently frozen as of checkout.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
            {(itemsRes.data ?? []).map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-slate-900">
                    {item.quantity} × {item.product_name}
                    {item.variant_name ? ` (${item.variant_name})` : ''}
                  </p>
                  {Array.isArray(item.modifiers_snapshot) && item.modifiers_snapshot.length > 0 && (
                    <p className="text-xs text-slate-500">
                      Modifiers:{' '}
                      {item.modifiers_snapshot
                        .map((m) => `${m.name} (+${formatMoney(m.priceAdjustment, sym)})`)
                        .join(', ')}
                    </p>
                  )}
                  <p className="text-xs text-slate-500">
                    Unit: {formatMoney(item.unit_price, sym)} · Tax ({Number(item.tax_rate)}%):{' '}
                    {formatMoney(item.tax_amount, sym)}
                  </p>
                  {item.notes && (
                    <p className="text-xs italic text-slate-500">Note: {item.notes}</p>
                  )}
                </div>
                <span className="font-mono font-semibold text-slate-900">
                  {formatMoney(item.line_total, sym)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 border-t border-slate-200 pt-3 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Items Subtotal</span>
              <span className="font-mono">{formatMoney(order.items_subtotal, sym)}</span>
            </div>
            {Number(order.order_discount_total) > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Order Discount</span>
                <span className="font-mono">-{formatMoney(order.order_discount_total, sym)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Tax Total</span>
              <span className="font-mono">{formatMoney(order.tax_total, sym)}</span>
            </div>
            {Number(order.delivery_charge_amount) > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Delivery Charge</span>
                <span className="font-mono">{formatMoney(order.delivery_charge_amount, sym)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
              <span>Grand Total</span>
              <span className="font-mono">{formatMoney(order.grand_total, sym)}</span>
            </div>
          </div>

          {order.cancel_reason && (
            <p className="rounded-lg bg-red-50 p-3 text-xs text-red-800">
              <strong>Cancellation Reason:</strong> {order.cancel_reason}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Audit Trail</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-slate-200 text-xs">
            {(auditRes.data ?? []).map((ev) => (
              <div key={ev.id} className="flex items-center justify-between py-2">
                <div>
                  <span className="font-semibold capitalize text-slate-800">
                    {ev.action.replace('_', ' ')}
                  </span>
                  {ev.new_status && (
                    <span className="text-slate-500">
                      {' '}
                      ({ev.previous_status ?? 'new'} → {ev.new_status})
                    </span>
                  )}
                  {ev.reason && <span className="text-slate-600"> — {ev.reason}</span>}
                </div>
                <span className="text-slate-400">
                  {new Date(ev.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
