'use client';

import { useActionState, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRightLeft,
  CalendarClock,
  GitMerge,
  History,
  LayoutGrid,
  Loader2,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import {
  createDiningAreaAction,
  createReservationAction,
  createTableAction,
  deleteDiningAreaAction,
  deleteTableAction,
  mergeTablesAction,
  transferTableAction,
  transitionTableAction,
  updateReservationStatusAction,
  type TableActionState,
} from '@/app/(dashboard)/dashboard/tables/actions';
import type { ReservationStatus, TableShape, TableStatus } from '@/lib/validation/tables';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

export interface DiningAreaRow {
  id: string;
  name: string;
  floor_level: string | null;
  sort_order: number;
}

export interface DiningTableRow {
  id: string;
  dining_area_id: string | null;
  table_number: string;
  label: string | null;
  capacity: number;
  status: TableStatus;
  assigned_waiter_id: string | null;
  merged_into_table_id: string | null;
  shape: TableShape;
  version: number;
}

export interface ReservationRow {
  id: string;
  table_id: string | null;
  customer_name: string;
  customer_phone: string;
  party_size: number;
  reserved_for: string;
  duration_minutes: number;
  status: ReservationStatus;
  notes: string | null;
}

export interface TableEventRow {
  id: string;
  table_id: string;
  event_type: string;
  previous_status: string | null;
  new_status: string | null;
  created_at: string;
}

const initialState: TableActionState = {};

const STATUS_BADGE: Record<TableStatus, 'success' | 'warning' | 'default' | 'secondary'> = {
  available: 'success',
  occupied: 'default',
  reserved: 'warning',
  cleaning: 'secondary',
  unavailable: 'secondary',
};

export function TablesManager({
  areas,
  tables,
  reservations,
  events,
  currentUserId,
  canManageTables,
  canManageReservations,
}: {
  areas: DiningAreaRow[];
  tables: DiningTableRow[];
  reservations: ReservationRow[];
  events: TableEventRow[];
  currentUserId: string;
  canManageTables: boolean;
  canManageReservations: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<'floor' | 'reservations' | 'history'>('floor');
  const [feedback, setFeedback] = useState<TableActionState>({});
  const [isPending, startTransition] = useTransition();

  const [areaState, areaAction, areaPending] = useActionState(
    createDiningAreaAction,
    initialState,
  );
  const [tableState, tableAction, tablePending] = useActionState(
    createTableAction,
    initialState,
  );
  const [transferState, transferAction, transferPending] = useActionState(
    transferTableAction,
    initialState,
  );
  const [mergeState, mergeAction, mergePending] = useActionState(
    mergeTablesAction,
    initialState,
  );
  const [resState, resAction, resPending] = useActionState(
    createReservationAction,
    initialState,
  );

  const areaMap = new Map(areas.map((a) => [a.id, a.name]));
  const tableMap = new Map(tables.map((t) => [t.id, t]));
  const occupiedTables = tables.filter((t) => t.status === 'occupied');
  const availableTables = tables.filter((t) => t.status === 'available');

  function runTableTransition(
    table: DiningTableRow,
    newStatus: TableStatus,
    eventType: 'opened' | 'released' | 'status_changed' | 'split_bill',
  ) {
    setFeedback({});
    startTransition(async () => {
      const res = await transitionTableAction({
        tableId: table.id,
        currentStatus: table.status,
        expectedVersion: table.version,
        newStatus,
        eventType,
        waiterId: newStatus === 'occupied' ? currentUserId : null,
      });
      setFeedback(res);
      if (res.success) router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <Button
          type="button"
          variant={tab === 'floor' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setTab('floor')}
        >
          <LayoutGrid className="h-4 w-4" />
          Floor & Tables ({tables.length})
        </Button>
        <Button
          type="button"
          variant={tab === 'reservations' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setTab('reservations')}
        >
          <CalendarClock className="h-4 w-4" />
          Reservations ({reservations.length})
        </Button>
        <Button
          type="button"
          variant={tab === 'history' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setTab('history')}
        >
          <History className="h-4 w-4" />
          Table History
        </Button>
      </div>

      {feedback.error && <Alert variant="error">{feedback.error}</Alert>}
      {feedback.success && <Alert variant="success">{feedback.success}</Alert>}

      {tab === 'floor' && (
        <div className="space-y-6">
          {/* Table Grid */}
          {tables.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-slate-500">
                No tables configured for this branch yet. Create a dining area and add your first
                table below.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {tables.map((table) => {
                const mergedInto = table.merged_into_table_id
                  ? tableMap.get(table.merged_into_table_id)
                  : null;
                return (
                  <Card key={table.id}>
                    <CardHeader className="flex flex-row items-start justify-between pb-3">
                      <div>
                        <CardTitle className="text-base">
                          {table.table_number}
                          {table.label ? ` · ${table.label}` : ''}
                        </CardTitle>
                        <CardDescription>
                          {table.dining_area_id
                            ? areaMap.get(table.dining_area_id) ?? 'Floor'
                            : 'Main Floor'}{' '}
                          · <Users className="inline h-3 w-3" /> {table.capacity} seats
                        </CardDescription>
                      </div>
                      <Badge variant={STATUS_BADGE[table.status]}>{table.status}</Badge>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {mergedInto && (
                        <p className="text-xs font-medium text-orange-700">
                          Merged into {mergedInto.table_number}
                        </p>
                      )}

                      {canManageTables && (
                        <div className="flex flex-wrap gap-1.5">
                          {(table.status === 'available' || table.status === 'reserved') && (
                            <Button
                              type="button"
                              size="sm"
                              disabled={isPending}
                              onClick={() => runTableTransition(table, 'occupied', 'opened')}
                            >
                              Open Table
                            </Button>
                          )}
                          {table.status === 'occupied' && (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isPending}
                                onClick={() => runTableTransition(table, 'cleaning', 'released')}
                              >
                                Release (Cleaning)
                              </Button>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={isPending}
                                onClick={() =>
                                  runTableTransition(table, 'occupied', 'split_bill')
                                }
                              >
                                Log Split Bill
                              </Button>
                            </>
                          )}
                          {(table.status === 'cleaning' || table.status === 'unavailable') && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isPending}
                              onClick={() =>
                                runTableTransition(table, 'available', 'status_changed')
                              }
                            >
                              Mark Available
                            </Button>
                          )}
                          {table.status === 'available' && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={isPending}
                              onClick={() => {
                                startTransition(async () => {
                                  const res = await deleteTableAction(table.id);
                                  setFeedback(res);
                                  if (res.success) router.refresh();
                                });
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-600" />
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

          {/* Transfer & Merge Operations */}
          {canManageTables && occupiedTables.length > 0 && availableTables.length > 0 && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <ArrowRightLeft className="h-4 w-4 text-orange-600" />
                    Transfer Table
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form action={transferAction} className="space-y-3">
                    {transferState.error && <Alert variant="error">{transferState.error}</Alert>}
                    {transferState.success && (
                      <Alert variant="success">{transferState.success}</Alert>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <select
                        name="sourceTableId"
                        required
                        className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      >
                        <option value="">From occupied table…</option>
                        {occupiedTables.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.table_number}
                          </option>
                        ))}
                      </select>
                      <select
                        name="targetTableId"
                        required
                        className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      >
                        <option value="">To available table…</option>
                        {availableTables.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.table_number}
                          </option>
                        ))}
                      </select>
                    </div>
                    <Button type="submit" size="sm" disabled={transferPending}>
                      Transfer
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <GitMerge className="h-4 w-4 text-orange-600" />
                    Merge Tables
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form action={mergeAction} className="space-y-3">
                    {mergeState.error && <Alert variant="error">{mergeState.error}</Alert>}
                    {mergeState.success && <Alert variant="success">{mergeState.success}</Alert>}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <select
                        name="primaryTableId"
                        required
                        className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      >
                        <option value="">Primary occupied table…</option>
                        {occupiedTables.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.table_number}
                          </option>
                        ))}
                      </select>
                      <select
                        name="secondaryTableId"
                        required
                        className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      >
                        <option value="">Merge available table…</option>
                        {availableTables.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.table_number}
                          </option>
                        ))}
                      </select>
                    </div>
                    <Button type="submit" size="sm" disabled={mergePending}>
                      Merge
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Create Area & Table */}
          {canManageTables && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Add Dining Area / Floor Section</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <form action={areaAction} className="space-y-3">
                    {areaState.error && <Alert variant="error">{areaState.error}</Alert>}
                    {areaState.success && <Alert variant="success">{areaState.success}</Alert>}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="areaName">Area Name *</Label>
                        <Input
                          id="areaName"
                          name="name"
                          placeholder="Main Hall / Rooftop"
                          required
                          disabled={areaPending}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="floorLevel">Floor Level</Label>
                        <Input
                          id="floorLevel"
                          name="floorLevel"
                          placeholder="Ground Floor"
                          disabled={areaPending}
                        />
                      </div>
                    </div>
                    <Button type="submit" size="sm" disabled={areaPending}>
                      {areaPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                      Add Dining Area
                    </Button>
                  </form>

                  {areas.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
                      {areas.map((area) => (
                        <span
                          key={area.id}
                          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs"
                        >
                          {area.name}
                          {area.floor_level ? ` (${area.floor_level})` : ''}
                          <button
                            type="button"
                            onClick={() => {
                              startTransition(async () => {
                                const res = await deleteDiningAreaAction(area.id);
                                setFeedback(res);
                                if (res.success) router.refresh();
                              });
                            }}
                            className="text-red-600 hover:underline cursor-pointer"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Add Table</CardTitle>
                </CardHeader>
                <CardContent>
                  <form action={tableAction} className="space-y-3">
                    {tableState.error && <Alert variant="error">{tableState.error}</Alert>}
                    {tableState.success && <Alert variant="success">{tableState.success}</Alert>}
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="space-y-1">
                        <Label htmlFor="tableNumber">Table # *</Label>
                        <Input
                          id="tableNumber"
                          name="tableNumber"
                          placeholder="T-01"
                          required
                          disabled={tablePending}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="tableCapacity">Capacity *</Label>
                        <Input
                          id="tableCapacity"
                          name="capacity"
                          type="number"
                          min="1"
                          max="100"
                          defaultValue="4"
                          required
                          disabled={tablePending}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="tableArea">Dining Area</Label>
                        <select
                          id="tableArea"
                          name="diningAreaId"
                          disabled={tablePending}
                          className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm"
                        >
                          <option value="">Main Floor</option>
                          {areas.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <Button type="submit" size="sm" disabled={tablePending}>
                      {tablePending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                      Add Table
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}

      {tab === 'reservations' && (
        <div className="space-y-6">
          {canManageReservations && (
            <Card>
              <CardHeader>
                <CardTitle>New Reservation</CardTitle>
              </CardHeader>
              <CardContent>
                <form action={resAction} className="space-y-4">
                  {resState.error && <Alert variant="error">{resState.error}</Alert>}
                  {resState.success && <Alert variant="success">{resState.success}</Alert>}
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label htmlFor="resName">Guest Name *</Label>
                      <Input id="resName" name="customerName" required disabled={resPending} />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="resPhone">Phone *</Label>
                      <Input id="resPhone" name="customerPhone" required disabled={resPending} />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="resParty">Party Size *</Label>
                      <Input
                        id="resParty"
                        name="partySize"
                        type="number"
                        min="1"
                        defaultValue="4"
                        required
                        disabled={resPending}
                      />
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label htmlFor="resTime">Date & Time *</Label>
                      <Input
                        id="resTime"
                        name="reservedFor"
                        type="datetime-local"
                        required
                        disabled={resPending}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="resTable">Preferred Table</Label>
                      <select
                        id="resTable"
                        name="tableId"
                        disabled={resPending}
                        className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      >
                        <option value="">Assign later</option>
                        {tables.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.table_number} ({t.capacity} seats)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="resNotes">Notes</Label>
                      <Input id="resNotes" name="notes" placeholder="Birthday / window seat" disabled={resPending} />
                    </div>
                  </div>
                  <Button type="submit" disabled={resPending}>
                    <Plus className="h-4 w-4" />
                    Confirm Reservation
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Upcoming & Active Reservations</CardTitle>
            </CardHeader>
            <CardContent>
              {reservations.length === 0 ? (
                <p className="text-sm text-slate-500">No reservations scheduled.</p>
              ) : (
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                  {reservations.map((r) => {
                    const assignedTable = r.table_id ? tableMap.get(r.table_id) : undefined;
                    return (
                      <div
                        key={r.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                      >
                        <div>
                          <p className="font-medium text-slate-900">
                            {r.customer_name} ({r.party_size} guests) · {r.customer_phone}
                          </p>
                          <p className="text-xs text-slate-500">
                            {new Date(r.reserved_for).toLocaleString()}
                            {assignedTable ? ` · Table ${assignedTable.table_number}` : ''}
                            {r.notes ? ` · ${r.notes}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={r.status === 'seated' ? 'success' : 'secondary'}>
                            {r.status}
                          </Badge>
                          {canManageReservations && r.status === 'confirmed' && (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                disabled={isPending}
                                onClick={() => {
                                  startTransition(async () => {
                                    const res = await updateReservationStatusAction({
                                      reservationId: r.id,
                                      currentStatus: r.status,
                                      nextStatus: 'seated',
                                      tableId: r.table_id,
                                      tableVersion: assignedTable?.version,
                                    });
                                    setFeedback(res);
                                    if (res.success) router.refresh();
                                  });
                                }}
                              >
                                Seat Guest
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isPending}
                                onClick={() => {
                                  startTransition(async () => {
                                    const res = await updateReservationStatusAction({
                                      reservationId: r.id,
                                      currentStatus: r.status,
                                      nextStatus: 'cancelled',
                                      tableId: r.table_id,
                                    });
                                    setFeedback(res);
                                    if (res.success) router.refresh();
                                  });
                                }}
                              >
                                Cancel
                              </Button>
                            </>
                          )}
                          {canManageReservations && r.status === 'seated' && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isPending}
                              onClick={() => {
                                startTransition(async () => {
                                  const res = await updateReservationStatusAction({
                                    reservationId: r.id,
                                    currentStatus: r.status,
                                    nextStatus: 'completed',
                                    tableId: r.table_id,
                                  });
                                  setFeedback(res);
                                  if (res.success) router.refresh();
                                });
                              }}
                            >
                              Complete
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'history' && (
        <Card>
          <CardHeader>
            <CardTitle>Recent Table Activity</CardTitle>
            <CardDescription>Immutable audit trail of table opens, releases, transfers, and merges.</CardDescription>
          </CardHeader>
          <CardContent>
            {events.length === 0 ? (
              <p className="text-sm text-slate-500">No table events recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-sm">
                {events.map((ev) => (
                  <div key={ev.id} className="flex items-center justify-between px-4 py-2.5">
                    <div>
                      <span className="font-medium text-slate-900">
                        {tableMap.get(ev.table_id)?.table_number ?? 'Table'}
                      </span>{' '}
                      — <span className="capitalize">{ev.event_type.replace('_', ' ')}</span>
                      {ev.previous_status && ev.new_status && (
                        <span className="text-xs text-slate-500">
                          {' '}
                          ({ev.previous_status} → {ev.new_status})
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-400">
                      {new Date(ev.created_at).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
