'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { transitionOrderAction } from '@/app/(dashboard)/dashboard/pos/actions';
import { ORDER_STATUS_VALUES, type OrderStatus } from '@/lib/validation/orders';
import { formatMoney } from '@/lib/validation/catalog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

export interface OrderSummaryRow {
  id: string;
  order_number: string;
  order_type: string;
  status: OrderStatus;
  is_held: boolean;
  customer_name: string | null;
  customer_phone: string | null;
  currency_symbol: string;
  grand_total: string;
  created_at: string;
}

const STATUS_VARIANT: Record<OrderStatus, 'success' | 'warning' | 'default' | 'secondary'> = {
  draft: 'secondary',
  pending: 'warning',
  confirmed: 'default',
  preparing: 'default',
  ready: 'success',
  served: 'success',
  completed: 'success',
  cancelled: 'secondary',
};

export function OrdersList({
  orders,
  canCancel,
}: {
  orders: OrderSummaryRow[];
  canCancel: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter === 'held' && !o.is_held) return false;
      if (statusFilter !== 'all' && statusFilter !== 'held' && o.status !== statusFilter) {
        return false;
      }
      if (q) {
        const hit =
          o.order_number.toLowerCase().includes(q) ||
          (o.customer_name ?? '').toLowerCase().includes(q) ||
          (o.customer_phone ?? '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [orders, search, statusFilter]);

  function runTransition(
    order: OrderSummaryRow,
    nextStatus: OrderStatus,
    isHeld?: boolean,
    reason?: string,
  ) {
    setError(null);
    startTransition(async () => {
      const res = await transitionOrderAction({
        orderId: order.id,
        currentStatus: order.status,
        nextStatus,
        isHeld,
        reason,
      });
      if (!res.ok) {
        setError(res.error ?? 'Failed to update order.');
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      {error && <Alert variant="error">{error}</Alert>}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, customer name, or phone…"
            className="pl-9"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
        >
          <option value="all">All Orders</option>
          <option value="held">Held Orders Only</option>
          {ORDER_STATUS_VALUES.map((st) => (
            <option key={st} value={st}>
              {st.charAt(0).toUpperCase() + st.slice(1)}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white py-12 text-center text-sm text-slate-500">
          No orders found matching your filter.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Order #</th>
                <th className="px-4 py-3">Type / Customer</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((order) => (
                <tr key={order.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <Link
                      href={`/dashboard/orders/${order.id}`}
                      className="font-mono font-semibold text-slate-900 hover:text-orange-600"
                    >
                      {order.order_number}
                    </Link>
                    <p className="text-xs text-slate-400">
                      {new Date(order.created_at).toLocaleString()}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="capitalize text-slate-800">
                      {order.order_type.replace('_', ' ')}
                    </p>
                    <p className="text-xs text-slate-500">
                      {order.customer_name || 'Walk-in Guest'}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      <Badge variant={STATUS_VARIANT[order.status]}>{order.status}</Badge>
                      {order.is_held && <Badge variant="warning">Held</Badge>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900">
                    {formatMoney(order.grand_total, order.currency_symbol)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {order.is_held && order.status === 'draft' && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={isPending}
                          onClick={() => runTransition(order, 'confirmed', false)}
                        >
                          Resume & Send
                        </Button>
                      )}
                      {order.status !== 'completed' && order.status !== 'cancelled' && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isPending}
                          onClick={() => runTransition(order, 'completed', false)}
                        >
                          Complete
                        </Button>
                      )}
                      {canCancel &&
                        order.status !== 'completed' &&
                        order.status !== 'cancelled' && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={isPending}
                            onClick={() => {
                              const reason = window.prompt(
                                `Enter cancellation reason for ${order.order_number}:`,
                              );
                              if (reason && reason.trim()) {
                                runTransition(order, 'cancelled', false, reason.trim());
                              }
                            }}
                          >
                            Cancel
                          </Button>
                        )}
                      <Link href={`/dashboard/orders/${order.id}`}>
                        <Button variant="secondary" size="sm">
                          Details
                        </Button>
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
