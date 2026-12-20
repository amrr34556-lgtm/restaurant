'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { ExternalLink, MapPin, Plus, QrCode, Truck } from 'lucide-react';
import {
  createDeliveryZoneAction,
  updateDeliveryAssignmentAction,
  type DeliveryActionState,
} from '@/app/(dashboard)/dashboard/delivery/actions';
import { DELIVERY_STATUS_VALUES } from '@/lib/validation/delivery';
import { formatMoney } from '@/lib/validation/catalog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

export interface DeliveryZoneRow {
  id: string;
  name: string;
  delivery_fee: string;
  min_order_amount: string;
  estimated_minutes: number;
  is_active: boolean;
}

export interface DeliveryAssignmentRow {
  id: string;
  order_id: string;
  delivery_address: string;
  driver_name: string | null;
  driver_phone: string | null;
  status: string;
  created_at: string;
}

const initialState: DeliveryActionState = {};

export function DeliveryManager({
  qrMenuPath,
  zones,
  assignments,
  currencySymbol,
}: {
  qrMenuPath: string;
  zones: DeliveryZoneRow[];
  assignments: DeliveryAssignmentRow[];
  currencySymbol: string;
}) {
  const [zoneState, zoneAction, zonePending] = useActionState(
    createDeliveryZoneAction,
    initialState,
  );
  const [assignState, assignAction, assignPending] = useActionState(
    updateDeliveryAssignmentAction,
    initialState,
  );

  return (
    <div className="space-y-6">
      <Card className="border-orange-200 bg-orange-50/40">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <QrCode className="h-4 w-4 text-orange-600" />
              Customer QR Menu &amp; Online Ordering Link
            </CardTitle>
            <CardDescription className="font-mono text-xs">{qrMenuPath}</CardDescription>
          </div>
          <Link href={qrMenuPath} target="_blank">
            <Button size="sm">
              Open Live QR Menu
              <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </CardHeader>
      </Card>

      {/* Delivery Zones */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MapPin className="h-4 w-4 text-orange-600" />
            Delivery Zones ({zones.length})
          </CardTitle>
          <CardDescription>
            Configure zone fees, minimum order thresholds, and delivery ETAs.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form action={zoneAction} className="space-y-3">
            {zoneState.error && <Alert variant="error">{zoneState.error}</Alert>}
            {zoneState.success && <Alert variant="success">{zoneState.success}</Alert>}

            <div className="grid gap-3 sm:grid-cols-4">
              <Input name="name" placeholder="Zone Name (e.g. DHA Phase 6) *" required disabled={zonePending} />
              <Input
                name="deliveryFee"
                type="number"
                step="0.01"
                min="0"
                placeholder={`Fee (${currencySymbol}) *`}
                required
                disabled={zonePending}
              />
              <Input
                name="minOrderAmount"
                type="number"
                step="0.01"
                min="0"
                placeholder={`Min Order (${currencySymbol})`}
                defaultValue="0"
                disabled={zonePending}
              />
              <Input
                name="estimatedMinutes"
                type="number"
                min="5"
                defaultValue="45"
                placeholder="ETA (mins)"
                disabled={zonePending}
              />
            </div>
            <Button type="submit" size="sm" disabled={zonePending}>
              <Plus className="h-4 w-4" />
              Add Delivery Zone
            </Button>
          </form>

          {zones.length > 0 && (
            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-sm">
              {zones.map((z) => (
                <div key={z.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                  <div>
                    <p className="font-medium text-slate-900">{z.name}</p>
                    <p className="text-xs text-slate-500">
                      Fee: {formatMoney(z.delivery_fee, currencySymbol)} · Min Order:{' '}
                      {formatMoney(z.min_order_amount, currencySymbol)} · ETA: ~{z.estimated_minutes}{' '}
                      mins
                    </p>
                  </div>
                  <Badge variant={z.is_active ? 'success' : 'secondary'}>
                    {z.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Active & Recent Deliveries */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Truck className="h-4 w-4 text-orange-600" />
            Delivery Dispatch &amp; Driver Assignments ({assignments.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {assignState.error && <Alert variant="error">{assignState.error}</Alert>}
          {assignState.success && <Alert variant="success">{assignState.success}</Alert>}

          {assignments.length === 0 ? (
            <p className="text-sm text-slate-500">No delivery orders assigned yet.</p>
          ) : (
            <div className="space-y-3">
              {assignments.map((a) => (
                <form
                  key={a.id}
                  action={assignAction}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2 text-sm"
                >
                  <input type="hidden" name="assignmentId" value={a.id} />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-slate-900">{a.delivery_address}</p>
                      <p className="text-xs text-slate-500">
                        <Link href={`/dashboard/orders/${a.order_id}`} className="underline text-orange-600">
                          View Order
                        </Link>{' '}
                        · {new Date(a.created_at).toLocaleString()}
                      </p>
                    </div>
                    <Badge variant={a.status === 'delivered' ? 'success' : 'warning'}>
                      {a.status.replace('_', ' ')}
                    </Badge>
                  </div>

                  <div className="grid gap-2 pt-2 border-t border-slate-200 sm:grid-cols-4">
                    <Input
                      name="driverName"
                      defaultValue={a.driver_name ?? ''}
                      placeholder="Driver Name"
                      className="h-8 text-xs"
                      disabled={assignPending}
                    />
                    <Input
                      name="driverPhone"
                      defaultValue={a.driver_phone ?? ''}
                      placeholder="Driver Phone"
                      className="h-8 text-xs"
                      disabled={assignPending}
                    />
                    <select
                      name="status"
                      defaultValue={a.status}
                      className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs"
                    >
                      {DELIVERY_STATUS_VALUES.map((st) => (
                        <option key={st} value={st}>
                          {st.replace('_', ' ')}
                        </option>
                      ))}
                    </select>
                    <Button type="submit" size="sm" disabled={assignPending}>
                      Update Dispatch
                    </Button>
                  </div>
                </form>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
