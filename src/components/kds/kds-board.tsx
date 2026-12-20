'use client';

import { useActionState, useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ChefHat,
  Clock,
  Flame,
  History,
  Plus,
  RefreshCw,
  Settings2,
  Trash2,
  Wifi,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  createKitchenStationAction,
  deleteKitchenStationAction,
  transitionKitchenTicketAction,
  type KdsActionState,
} from '@/app/(dashboard)/dashboard/kds/actions';
import {
  DEFAULT_KITCHEN_STATIONS,
  getTicketTimerState,
  type KdsPriority,
  type KdsTicketStatus,
} from '@/lib/validation/kds';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

export interface KdsStationRow {
  id: string;
  code: string;
  name: string;
  warning_minutes: number;
  critical_minutes: number;
}

export interface KdsTicketItemRow {
  id: string;
  ticket_id: string;
  product_name: string;
  variant_name: string | null;
  modifiers_snapshot: Array<{ name: string }>;
  quantity: string;
  notes: string | null;
  status: string;
}

export interface KdsTicketRow {
  id: string;
  order_id: string;
  station_code: string;
  ticket_number: string;
  order_number: string;
  order_source: string;
  order_type: string;
  table_label: string | null;
  priority: KdsPriority;
  status: KdsTicketStatus;
  special_instructions: string | null;
  created_at: string;
  served_at: string | null;
  cancelled_at: string | null;
}

const initialState: KdsActionState = {};

export function KdsBoard({
  branchId,
  stations,
  tickets,
  items,
  canManage,
}: {
  branchId: string;
  stations: KdsStationRow[];
  tickets: KdsTicketRow[];
  items: KdsTicketItemRow[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<'active' | 'history' | 'stations'>('active');
  const [stationFilter, setStationFilter] = useState<string>('all');
  const [realtimeLive, setRealtimeLive] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [feedback, setFeedback] = useState<KdsActionState>({});
  const [isPending, startTransition] = useTransition();

  const [stationState, stationAction, stationPending] = useActionState(
    createKitchenStationAction,
    initialState,
  );

  // Live 1-second timer tick for preparation timers
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Supabase Realtime subscription + 10-second polling fallback
  useEffect(() => {
    let channel: ReturnType<ReturnType<typeof createClient>['channel']> | null = null;
    try {
      const supabase = createClient();
      channel = supabase
        .channel(`kds-branch-${branchId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'kitchen_tickets',
            filter: `branch_id=eq.${branchId}`,
          },
          () => {
            router.refresh();
          },
        )
        .subscribe((status) => {
          setRealtimeLive(status === 'SUBSCRIBED');
        });
    } catch {
      // Realtime unavailable; 10-second polling fallback remains active
    }

    const fallbackPoll = setInterval(() => {
      router.refresh();
    }, 10_000);

    return () => {
      clearInterval(fallbackPoll);
      if (channel) {
        try {
          createClient().removeChannel(channel);
        } catch {
          // ignore cleanup errors
        }
      }
    };
  }, [branchId, router]);

  const effectiveStations = useMemo(() => {
    const map = new Map<string, { code: string; name: string; warning: number; critical: number }>();
    for (const def of DEFAULT_KITCHEN_STATIONS) {
      map.set(def.code, {
        code: def.code,
        name: def.name,
        warning: def.warningMinutes,
        critical: def.criticalMinutes,
      });
    }
    for (const custom of stations) {
      map.set(custom.code, {
        code: custom.code,
        name: custom.name,
        warning: custom.warning_minutes,
        critical: custom.critical_minutes,
      });
    }
    return map;
  }, [stations]);

  const itemsByTicket = useMemo(() => {
    const map = new Map<string, KdsTicketItemRow[]>();
    for (const item of items) {
      const list = map.get(item.ticket_id) ?? [];
      list.push(item);
      map.set(item.ticket_id, list);
    }
    return map;
  }, [items]);

  const activeTickets = useMemo(
    () =>
      tickets.filter(
        (t) =>
          t.status !== 'served' &&
          t.status !== 'cancelled' &&
          (stationFilter === 'all' || t.station_code === stationFilter),
      ),
    [tickets, stationFilter],
  );

  const cancelledRecent = useMemo(
    () =>
      tickets
        .filter(
          (t) =>
            t.status === 'cancelled' &&
            (stationFilter === 'all' || t.station_code === stationFilter),
        )
        .slice(0, 5),
    [tickets, stationFilter],
  );

  const historyTickets = useMemo(
    () =>
      tickets.filter(
        (t) =>
          (t.status === 'served' || t.status === 'cancelled') &&
          (stationFilter === 'all' || t.station_code === stationFilter),
      ),
    [tickets, stationFilter],
  );

  function advanceTicket(
    ticket: KdsTicketRow,
    nextStatus: KdsTicketStatus,
    priority?: KdsPriority,
  ) {
    setFeedback({});
    startTransition(async () => {
      const res = await transitionKitchenTicketAction({
        ticketId: ticket.id,
        currentStatus: ticket.status,
        nextStatus,
        priority,
      });
      setFeedback(res);
      if (res.success) router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={tab === 'active' ? 'default' : 'outline'}
            onClick={() => setTab('active')}
          >
            <ChefHat className="h-4 w-4" />
            Active Queue ({activeTickets.length})
          </Button>
          <Button
            type="button"
            size="sm"
            variant={tab === 'history' ? 'default' : 'outline'}
            onClick={() => setTab('history')}
          >
            <History className="h-4 w-4" />
            Completed History ({historyTickets.length})
          </Button>
          <Button
            type="button"
            size="sm"
            variant={tab === 'stations' ? 'default' : 'outline'}
            onClick={() => setTab('stations')}
          >
            <Settings2 className="h-4 w-4" />
            Stations
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={realtimeLive ? 'success' : 'secondary'}>
            <Wifi className="mr-1 h-3 w-3" />
            {realtimeLive ? 'Realtime Live' : 'Auto-Refresh (10s)'}
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.refresh()}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Station Filter Pills */}
      {tab !== 'stations' && (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setStationFilter('all')}
            className={`rounded-full px-3 py-1 text-xs font-medium cursor-pointer ${
              stationFilter === 'all'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            All Stations
          </button>
          {Array.from(effectiveStations.values()).map((st) => (
            <button
              key={st.code}
              type="button"
              onClick={() => setStationFilter(st.code)}
              className={`rounded-full px-3 py-1 text-xs font-medium cursor-pointer ${
                stationFilter === st.code
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {st.name}
            </button>
          ))}
        </div>
      )}

      {feedback.error && <Alert variant="error">{feedback.error}</Alert>}

      {/* ACTIVE TICKETS BOARD */}
      {tab === 'active' && (
        <div className="space-y-5">
          {cancelledRecent.length > 0 && (
            <Alert variant="error" title="Recently Cancelled Tickets">
              {cancelledRecent
                .map((c) => `${c.ticket_number} (${c.order_number})`)
                .join(', ')}{' '}
              — Do not prepare cancelled items.
            </Alert>
          )}

          {activeTickets.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-sm text-slate-500">
                No active kitchen tickets right now. Orders sent to kitchen from the POS appear here
                automatically.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {activeTickets.map((ticket) => {
                const stInfo = effectiveStations.get(ticket.station_code);
                const timer = getTicketTimerState(
                  ticket.created_at,
                  nowMs,
                  stInfo?.warning ?? 10,
                  stInfo?.critical ?? 20,
                );
                const ticketItems = itemsByTicket.get(ticket.id) ?? [];

                const borderClass =
                  timer.severity === 'critical'
                    ? 'border-red-500 ring-1 ring-red-200'
                    : timer.severity === 'warning'
                      ? 'border-amber-400'
                      : 'border-slate-200';

                return (
                  <Card key={ticket.id} className={borderClass}>
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <CardTitle className="font-mono text-sm">
                            {ticket.order_number}
                          </CardTitle>
                          <CardDescription className="text-xs">
                            {stInfo?.name ?? ticket.station_code} ·{' '}
                            <span className="capitalize">
                              {ticket.order_type.replace('_', ' ')}
                            </span>
                            {ticket.table_label ? ` · Table ${ticket.table_label}` : ''}
                          </CardDescription>
                        </div>

                        <div className="flex flex-col items-end gap-1">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-xs font-bold ${
                              timer.severity === 'critical'
                                ? 'bg-red-100 text-red-800'
                                : timer.severity === 'warning'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {timer.severity === 'critical' ? (
                              <AlertTriangle className="h-3 w-3" />
                            ) : (
                              <Clock className="h-3 w-3" />
                            )}
                            {timer.formatted}
                          </span>
                          <div className="flex gap-1">
                            <Badge variant={ticket.status === 'ready' ? 'success' : 'default'}>
                              {ticket.status}
                            </Badge>
                            {ticket.priority !== 'normal' && (
                              <Badge variant="warning">
                                <Flame className="mr-0.5 h-3 w-3" />
                                {ticket.priority.toUpperCase()}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-3">
                      <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50/70 text-sm">
                        {ticketItems.map((item) => (
                          <li key={item.id} className="px-3 py-2">
                            <p className="font-semibold text-slate-900">
                              {item.quantity} × {item.product_name}
                              {item.variant_name ? ` (${item.variant_name})` : ''}
                            </p>
                            {Array.isArray(item.modifiers_snapshot) &&
                              item.modifiers_snapshot.length > 0 && (
                                <p className="text-xs text-orange-700">
                                  + {item.modifiers_snapshot.map((m) => m.name).join(', ')}
                                </p>
                              )}
                            {item.notes && (
                              <p className="text-xs italic text-slate-600">Note: {item.notes}</p>
                            )}
                          </li>
                        ))}
                      </ul>

                      {ticket.special_instructions && (
                        <p className="rounded bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
                          <strong>Order Note:</strong> {ticket.special_instructions}
                        </p>
                      )}

                      {canManage && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {ticket.status === 'new' && (
                            <Button
                              type="button"
                              size="sm"
                              disabled={isPending}
                              onClick={() => advanceTicket(ticket, 'accepted')}
                            >
                              Accept
                            </Button>
                          )}
                          {(ticket.status === 'new' || ticket.status === 'accepted') && (
                            <Button
                              type="button"
                              size="sm"
                              variant={ticket.status === 'accepted' ? 'default' : 'outline'}
                              disabled={isPending}
                              onClick={() => advanceTicket(ticket, 'preparing')}
                            >
                              Start Preparing
                            </Button>
                          )}
                          {ticket.status === 'preparing' && (
                            <Button
                              type="button"
                              size="sm"
                              disabled={isPending}
                              onClick={() => advanceTicket(ticket, 'ready')}
                            >
                              Mark Ready
                            </Button>
                          )}
                          {ticket.status === 'ready' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              disabled={isPending}
                              onClick={() => advanceTicket(ticket, 'served')}
                            >
                              Mark Served
                            </Button>
                          )}
                          {ticket.priority === 'normal' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={isPending}
                              onClick={() => advanceTicket(ticket, ticket.status, 'rush')}
                            >
                              Rush
                            </Button>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* HISTORY TAB */}
      {tab === 'history' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Completed & Cancelled Ticket History</CardTitle>
          </CardHeader>
          <CardContent>
            {historyTickets.length === 0 ? (
              <p className="text-sm text-slate-500">No completed tickets yet.</p>
            ) : (
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-sm">
                {historyTickets.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
                  >
                    <div>
                      <span className="font-mono font-semibold text-slate-900">
                        {t.ticket_number}
                      </span>{' '}
                      <span className="text-xs text-slate-500">
                        ({t.station_code} · {t.order_type})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={t.status === 'served' ? 'success' : 'secondary'}>
                        {t.status}
                      </Badge>
                      <span className="text-xs text-slate-400">
                        {new Date(t.served_at ?? t.cancelled_at ?? t.created_at).toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* STATIONS SETUP TAB */}
      {tab === 'stations' && (
        <div className="space-y-6">
          {canManage && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Configure Kitchen Station</CardTitle>
                <CardDescription>
                  Customize warning/delayed timer thresholds or add custom stations for this branch.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form action={stationAction} className="space-y-3">
                  {stationState.error && <Alert variant="error">{stationState.error}</Alert>}
                  {stationState.success && <Alert variant="success">{stationState.success}</Alert>}

                  <div className="grid gap-3 sm:grid-cols-4">
                    <div className="space-y-1">
                      <Label>Station Code *</Label>
                      <Input
                        name="code"
                        placeholder="tandoor / grill"
                        required
                        disabled={stationPending}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Display Name *</Label>
                      <Input
                        name="name"
                        placeholder="Tandoor Station"
                        required
                        disabled={stationPending}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Warning (mins)</Label>
                      <Input
                        name="warningMinutes"
                        type="number"
                        min="1"
                        defaultValue="10"
                        disabled={stationPending}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Delayed (mins)</Label>
                      <Input
                        name="criticalMinutes"
                        type="number"
                        min="1"
                        defaultValue="20"
                        disabled={stationPending}
                      />
                    </div>
                  </div>
                  <Button type="submit" size="sm" disabled={stationPending}>
                    <Plus className="h-4 w-4" />
                    Add Station
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Custom Branch Stations</CardTitle>
            </CardHeader>
            <CardContent>
              {stations.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Using built-in default stations (Main Kitchen, Grill, Drinks, Bakery, Dessert).
                </p>
              ) : (
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-sm">
                  {stations.map((st) => (
                    <div key={st.id} className="flex items-center justify-between px-4 py-2.5">
                      <div>
                        <span className="font-medium text-slate-900">{st.name}</span>{' '}
                        <span className="font-mono text-xs text-slate-500">({st.code})</span>
                        <p className="text-xs text-slate-500">
                          Warning: {st.warning_minutes}m · Delayed: {st.critical_minutes}m
                        </p>
                      </div>
                      {canManage && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isPending}
                          onClick={() => {
                            startTransition(async () => {
                              await deleteKitchenStationAction(st.id);
                              router.refresh();
                            });
                          }}
                        >
                          <Trash2 className="h-4 w-4 text-red-600" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
