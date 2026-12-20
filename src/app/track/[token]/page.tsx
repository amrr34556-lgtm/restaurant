import { notFound } from 'next/navigation';
import { CheckCircle2, Clock, Truck } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { formatMoney } from '@/lib/validation/catalog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface TrackedOrder {
  restaurant_name: string;
  order_number: string;
  order_type: string;
  status: string;
  payment_status: string;
  currency_symbol: string;
  grand_total: string;
  created_at: string;
  items: Array<{
    product_name: string;
    variant_name: string | null;
    quantity: number;
    line_total: string;
  }>;
  delivery: {
    status: string;
    driver_name: string | null;
    driver_phone: string | null;
  } | null;
}

export default async function TrackOrderPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const supabase = await createClient();

  const { data } = await supabase.rpc('get_public_order_status', {
    p_tracking_token: token,
  });

  if (!data) notFound();
  const order = data as TrackedOrder;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12">
      <div className="mx-auto max-w-xl space-y-6">
        <Card>
          <CardHeader className="text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              {order.status === 'completed' ? (
                <CheckCircle2 className="h-6 w-6" />
              ) : (
                <Clock className="h-6 w-6" />
              )}
            </div>
            <CardTitle className="mt-2">{order.restaurant_name}</CardTitle>
            <CardDescription className="font-mono">
              Order {order.order_number} ·{' '}
              <span className="capitalize">{order.order_type.replace('_', ' ')}</span>
            </CardDescription>
            <div className="mt-2 flex justify-center gap-2">
              <Badge variant="default" className="capitalize">
                Status: {order.status}
              </Badge>
              <Badge variant="secondary" className="capitalize">
                Payment: {order.payment_status.replace('_', ' ')}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {order.delivery && (
              <div className="rounded-lg border border-orange-200 bg-orange-50/50 p-3 text-sm">
                <p className="flex items-center gap-1.5 font-semibold text-orange-900">
                  <Truck className="h-4 w-4" />
                  Delivery Status: <span className="capitalize">{order.delivery.status.replace('_', ' ')}</span>
                </p>
                {order.delivery.driver_name && (
                  <p className="mt-1 text-xs text-slate-700">
                    Driver: {order.delivery.driver_name}
                    {order.delivery.driver_phone ? ` (${order.delivery.driver_phone})` : ''}
                  </p>
                )}
              </div>
            )}

            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-sm">
              {order.items.map((item, idx) => (
                <div key={idx} className="flex justify-between px-4 py-2.5">
                  <span>
                    {item.quantity} × {item.product_name}
                    {item.variant_name ? ` (${item.variant_name})` : ''}
                  </span>
                  <span className="font-mono">
                    {formatMoney(item.line_total, order.currency_symbol)}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold">
              <span>Grand Total</span>
              <span className="font-mono">
                {formatMoney(order.grand_total, order.currency_symbol)}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
