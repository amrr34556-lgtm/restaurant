'use client';

import { useActionState } from 'react';
import { Banknote, Lock, Plus, Unlock } from 'lucide-react';
import {
  closeCashSessionAction,
  createCashRegisterAction,
  openCashSessionAction,
  recordCashMovementAction,
  type PaymentActionState,
} from '@/app/(dashboard)/dashboard/payments/actions';
import { formatMoney } from '@/lib/validation/catalog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

export interface CashRegisterRow {
  id: string;
  name: string;
  code: string;
  is_active: boolean;
}

export interface CashSessionRow {
  id: string;
  register_id: string;
  status: 'open' | 'closed';
  opening_cash: string;
  cash_in_total: string;
  cash_out_total: string;
  cash_sales_total: string;
  cash_refunds_total: string;
  expected_cash: string;
  closing_counted_cash: string | null;
  cash_variance: string | null;
  opened_at: string;
  closed_at: string | null;
}

export interface CashMovementRow {
  id: string;
  cash_session_id: string;
  movement_type: string;
  amount: string;
  reason: string | null;
  created_at: string;
}

const initialState: PaymentActionState = {};

export function CashRegisterManager({
  registers,
  sessions,
  movements,
  currencySymbol,
  canManage,
}: {
  registers: CashRegisterRow[];
  sessions: CashSessionRow[];
  movements: CashMovementRow[];
  currencySymbol: string;
  canManage: boolean;
}) {
  const [regState, regAction, regPending] = useActionState(
    createCashRegisterAction,
    initialState,
  );
  const [openState, openAction, openPending] = useActionState(
    openCashSessionAction,
    initialState,
  );
  const [moveState, moveAction, movePending] = useActionState(
    recordCashMovementAction,
    initialState,
  );
  const [closeState, closeAction, closePending] = useActionState(
    closeCashSessionAction,
    initialState,
  );

  const registerMap = new Map(registers.map((r) => [r.id, `${r.name} (${r.code})`]));
  const openSessions = sessions.filter((s) => s.status === 'open');
  const closedSessions = sessions.filter((s) => s.status === 'closed');

  return (
    <div className="space-y-6">
      {/* Open Sessions */}
      {openSessions.map((session) => {
        const sessionMoves = movements.filter((m) => m.cash_session_id === session.id);
        return (
          <Card key={session.id} className="border-emerald-200">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Unlock className="h-4 w-4 text-emerald-600" />
                  Open Shift — {registerMap.get(session.register_id) ?? 'Register'}
                </CardTitle>
                <CardDescription>
                  Opened {new Date(session.opened_at).toLocaleString()}
                </CardDescription>
              </div>
              <Badge variant="success">Open</Badge>
            </CardHeader>

            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6 text-xs">
                <div className="rounded-lg bg-slate-50 p-3 border border-slate-200">
                  <p className="text-slate-500">Opening</p>
                  <p className="mt-1 font-mono font-bold text-slate-900">
                    {formatMoney(session.opening_cash, currencySymbol)}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3 border border-slate-200">
                  <p className="text-slate-500">Cash Sales</p>
                  <p className="mt-1 font-mono font-bold text-emerald-700">
                    +{formatMoney(session.cash_sales_total, currencySymbol)}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3 border border-slate-200">
                  <p className="text-slate-500">Cash In</p>
                  <p className="mt-1 font-mono font-bold text-emerald-700">
                    +{formatMoney(session.cash_in_total, currencySymbol)}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3 border border-slate-200">
                  <p className="text-slate-500">Cash Out</p>
                  <p className="mt-1 font-mono font-bold text-red-700">
                    -{formatMoney(session.cash_out_total, currencySymbol)}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3 border border-slate-200">
                  <p className="text-slate-500">Refunds</p>
                  <p className="mt-1 font-mono font-bold text-red-700">
                    -{formatMoney(session.cash_refunds_total, currencySymbol)}
                  </p>
                </div>
                <div className="rounded-lg bg-orange-50 p-3 border border-orange-200">
                  <p className="text-orange-700 font-medium">Expected Cash</p>
                  <p className="mt-1 font-mono font-bold text-orange-900">
                    {formatMoney(session.expected_cash, currencySymbol)}
                  </p>
                </div>
              </div>

              {canManage && (
                <div className="grid gap-4 lg:grid-cols-2">
                  <form
                    action={moveAction}
                    className="space-y-3 rounded-lg border border-slate-200 p-4"
                  >
                    <input type="hidden" name="cashSessionId" value={session.id} />
                    <p className="text-sm font-semibold text-slate-900">Cash In / Cash Out</p>
                    {moveState.error && <Alert variant="error">{moveState.error}</Alert>}
                    {moveState.success && <Alert variant="success">{moveState.success}</Alert>}
                    <div className="grid gap-2 sm:grid-cols-3">
                      <select
                        name="movementType"
                        className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs"
                      >
                        <option value="cash_in">Cash In</option>
                        <option value="cash_out">Cash Out</option>
                      </select>
                      <Input
                        name="amount"
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder="Amount"
                        required
                        className="h-9 text-xs"
                        disabled={movePending}
                      />
                      <Input
                        name="reason"
                        placeholder="Reason *"
                        required
                        className="h-9 text-xs"
                        disabled={movePending}
                      />
                    </div>
                    <Button type="submit" size="sm" variant="outline" disabled={movePending}>
                      Record Movement
                    </Button>
                  </form>

                  <form
                    action={closeAction}
                    className="space-y-3 rounded-lg border border-slate-200 p-4"
                  >
                    <input type="hidden" name="cashSessionId" value={session.id} />
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                      <Lock className="h-3.5 w-3.5 text-orange-600" />
                      Close Shift & Reconcile
                    </p>
                    {closeState.error && <Alert variant="error">{closeState.error}</Alert>}
                    {closeState.success && <Alert variant="success">{closeState.success}</Alert>}
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Input
                        name="closingCountedCash"
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="Counted cash in drawer *"
                        required
                        className="h-9 text-xs"
                        disabled={closePending}
                      />
                      <Input
                        name="notes"
                        placeholder="Closing notes (optional)"
                        className="h-9 text-xs"
                        disabled={closePending}
                      />
                    </div>
                    <Button type="submit" size="sm" disabled={closePending}>
                      Close & Reconcile Shift
                    </Button>
                  </form>
                </div>
              )}

              {sessionMoves.length > 0 && (
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-xs">
                  {sessionMoves.map((m) => (
                    <div key={m.id} className="flex items-center justify-between px-3 py-2">
                      <div>
                        <span className="font-semibold capitalize">
                          {m.movement_type.replace('_', ' ')}
                        </span>
                        {m.reason && <span className="text-slate-500"> — {m.reason}</span>}
                      </div>
                      <span className="font-mono font-medium">
                        {formatMoney(m.amount, currencySymbol)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}

      {/* Setup Register & Open Shift */}
      {canManage && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Banknote className="h-4 w-4 text-orange-600" />
                Open Cash Shift
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form action={openAction} className="space-y-3">
                {openState.error && <Alert variant="error">{openState.error}</Alert>}
                {openState.success && <Alert variant="success">{openState.success}</Alert>}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Cash Register</Label>
                    <select
                      name="registerId"
                      required
                      disabled={openPending}
                      className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="">Select register…</option>
                      {registers.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} ({r.code})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Opening Cash ({currencySymbol})</Label>
                    <Input
                      name="openingCash"
                      type="number"
                      step="0.01"
                      min="0"
                      defaultValue="0.00"
                      required
                      disabled={openPending}
                    />
                  </div>
                </div>
                <Button type="submit" size="sm" disabled={openPending}>
                  Open Shift
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Plus className="h-4 w-4 text-orange-600" />
                Add Cash Register
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form action={regAction} className="space-y-3">
                {regState.error && <Alert variant="error">{regState.error}</Alert>}
                {regState.success && <Alert variant="success">{regState.success}</Alert>}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Register Name</Label>
                    <Input
                      name="name"
                      placeholder="Front Counter POS 1"
                      required
                      disabled={regPending}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Code</Label>
                    <Input
                      name="code"
                      placeholder="POS-01"
                      required
                      disabled={regPending}
                    />
                  </div>
                </div>
                <Button type="submit" size="sm" variant="outline" disabled={regPending}>
                  Create Register
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Closed Shifts History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Closed Shifts & Variances</CardTitle>
        </CardHeader>
        <CardContent>
          {closedSessions.length === 0 ? (
            <p className="text-sm text-slate-500">No closed cash shifts yet.</p>
          ) : (
            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-sm">
              {closedSessions.map((s) => {
                const varianceNum = Number(s.cash_variance ?? 0);
                return (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                  >
                    <div>
                      <p className="font-medium text-slate-900">
                        {registerMap.get(s.register_id) ?? 'Register'}
                      </p>
                      <p className="text-xs text-slate-500">
                        Closed {s.closed_at ? new Date(s.closed_at).toLocaleString() : '—'} ·
                        Expected: {formatMoney(s.expected_cash, currencySymbol)} · Counted:{' '}
                        {formatMoney(s.closing_counted_cash ?? 0, currencySymbol)}
                      </p>
                    </div>
                    <Badge
                      variant={
                        varianceNum === 0
                          ? 'success'
                          : varianceNum > 0
                            ? 'default'
                            : 'warning'
                      }
                    >
                      Variance: {varianceNum >= 0 ? '+' : ''}
                      {formatMoney(varianceNum, currencySymbol)}
                    </Badge>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
