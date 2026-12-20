'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import { CreditCard, Loader2, Printer, RotateCcw } from 'lucide-react';
import {
  recordPaymentAction,
  recordRefundAction,
  type PaymentActionState,
} from '@/app/(dashboard)/dashboard/payments/actions';
import { PAYMENT_METHOD_OPTIONS, type PaymentMethod } from '@/lib/validation/payments';
import { formatMoney } from '@/lib/validation/catalog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

export interface PaymentRow {
  id: string;
  payment_method: PaymentMethod;
  custom_method_name: string | null;
  verification_mode: 'manual' | 'gateway_verified';
  amount: string;
  tendered_amount: string | null;
  change_amount: string;
  reference_number: string | null;
  status: string;
  created_at: string;
}

export interface RefundRow {
  id: string;
  payment_id: string;
  amount: string;
  refund_method: PaymentMethod;
  reason: string;
  reference_number: string | null;
  created_at: string;
}

const initialState: PaymentActionState = {};

function makeKey(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function OrderPaymentPanel({
  orderId,
  orderStatus,
  paymentStatus,
  grandTotal,
  paidTotal,
  refundedTotal,
  receiptNumber,
  currencySymbol,
  payments,
  refunds,
  openCashSessionId,
  canRecordPayment,
  canRefund,
}: {
  orderId: string;
  orderStatus: string;
  paymentStatus: string;
  grandTotal: string;
  paidTotal: string;
  refundedTotal: string;
  receiptNumber: string | null;
  currencySymbol: string;
  payments: PaymentRow[];
  refunds: RefundRow[];
  openCashSessionId: string | null;
  canRecordPayment: boolean;
  canRefund: boolean;
}) {
  const remaining = Math.max(0, Number(grandTotal) - Number(paidTotal));
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [payKey] = useState(() => makeKey('pay'));
  const [refKey] = useState(() => makeKey('ref'));
  const [refundPaymentId, setRefundPaymentId] = useState<string>(payments[0]?.id ?? '');

  const [payState, payAction, payPending] = useActionState(recordPaymentAction, initialState);
  const [refState, refAction, refPending] = useActionState(recordRefundAction, initialState);

  const selectedMethodOption = PAYMENT_METHOD_OPTIONS.find((m) => m.value === method);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-orange-600" />
              Payments & Split Billing
            </CardTitle>
            <CardDescription>
              Paid: <strong>{formatMoney(paidTotal, currencySymbol)}</strong> · Remaining:{' '}
              <strong>{formatMoney(remaining, currencySymbol)}</strong>
              {Number(refundedTotal) > 0 && (
                <> · Refunded: {formatMoney(refundedTotal, currencySymbol)}</>
              )}
              {receiptNumber && <> · Receipt: {receiptNumber}</>}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={paymentStatus === 'paid' ? 'success' : 'warning'}>
              {paymentStatus.replace('_', ' ')}
            </Badge>
            <Link href={`/dashboard/orders/${orderId}/receipt`}>
              <Button variant="outline" size="sm">
                <Printer className="h-4 w-4" />
                Print Receipt
              </Button>
            </Link>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {canRecordPayment && orderStatus !== 'cancelled' && remaining > 0 && (
            <form action={payAction} className="space-y-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
              <input type="hidden" name="orderId" value={orderId} />
              <input type="hidden" name="idempotencyKey" value={payKey} />
              {openCashSessionId && (
                <input type="hidden" name="cashSessionId" value={openCashSessionId} />
              )}

              {payState.error && <Alert variant="error">{payState.error}</Alert>}
              {payState.success && <Alert variant="success">{payState.success}</Alert>}

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor="payMethod">Payment Method</Label>
                  <select
                    id="payMethod"
                    name="paymentMethod"
                    value={method}
                    onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                    disabled={payPending}
                    className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  >
                    {PAYMENT_METHOD_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="payAmount">Amount ({currencySymbol}) *</Label>
                  <Input
                    id="payAmount"
                    name="amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={remaining.toFixed(2)}
                    defaultValue={remaining.toFixed(2)}
                    required
                    disabled={payPending}
                  />
                </div>

                {method === 'cash' ? (
                  <div className="space-y-1">
                    <Label htmlFor="tenderedAmount">Cash Tendered (Optional)</Label>
                    <Input
                      id="tenderedAmount"
                      name="tenderedAmount"
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder={remaining.toFixed(2)}
                      disabled={payPending}
                    />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Label htmlFor="referenceNumber">Transaction / Slip Ref</Label>
                    <Input
                      id="referenceNumber"
                      name="referenceNumber"
                      placeholder="TID / Last 4 digits"
                      disabled={payPending}
                    />
                  </div>
                )}
              </div>

              {method === 'custom' && (
                <div className="space-y-1">
                  <Label htmlFor="customMethodName">Custom Payment Method Name</Label>
                  <Input
                    id="customMethodName"
                    name="customMethodName"
                    placeholder="Corporate Voucher / SadaPay"
                    disabled={payPending}
                  />
                </div>
              )}

              {selectedMethodOption?.manualNote && (
                <p className="text-xs text-amber-700">{selectedMethodOption.manualNote}</p>
              )}

              {method === 'cash' && !openCashSessionId && (
                <p className="text-xs text-slate-500">
                  Tip: Open a shift in{' '}
                  <Link href="/dashboard/cash-register" className="underline text-orange-600">
                    Cash Register
                  </Link>{' '}
                  to automatically track cash sales in drawer reconciliation.
                </p>
              )}

              <Button type="submit" disabled={payPending}>
                {payPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
                Record Payment (Full / Partial / Split)
              </Button>
            </form>
          )}

          {/* Recorded Payments List */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-800">Payment History</h3>
            {payments.length === 0 ? (
              <p className="text-xs text-slate-500">No payments recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-sm">
                {payments.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                    <div>
                      <p className="font-medium capitalize text-slate-900">
                        {p.custom_method_name || p.payment_method.replace('_', ' ')}{' '}
                        <Badge variant="secondary" className="ml-1">
                          {p.verification_mode === 'gateway_verified'
                            ? 'Gateway Verified'
                            : 'Manual'}
                        </Badge>
                      </p>
                      <p className="text-xs text-slate-500">
                        {new Date(p.created_at).toLocaleString()}
                        {p.reference_number ? ` · Ref: ${p.reference_number}` : ''}
                        {Number(p.change_amount) > 0
                          ? ` · Change: ${formatMoney(p.change_amount, currencySymbol)}`
                          : ''}
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-slate-900">
                      {formatMoney(p.amount, currencySymbol)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Refunds Section */}
          {payments.length > 0 && canRefund && (
            <form action={refAction} className="space-y-3 border-t border-slate-200 pt-4">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                <RotateCcw className="h-4 w-4 text-red-600" />
                Issue Full or Partial Refund
              </h3>
              <input type="hidden" name="orderId" value={orderId} />
              <input type="hidden" name="idempotencyKey" value={refKey} />
              {openCashSessionId && (
                <input type="hidden" name="cashSessionId" value={openCashSessionId} />
              )}

              {refState.error && <Alert variant="error">{refState.error}</Alert>}
              {refState.success && <Alert variant="success">{refState.success}</Alert>}

              <div className="grid gap-3 sm:grid-cols-4">
                <select
                  name="paymentId"
                  value={refundPaymentId}
                  onChange={(e) => setRefundPaymentId(e.target.value)}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-xs"
                  required
                >
                  {payments.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.payment_method} ({formatMoney(p.amount, currencySymbol)})
                    </option>
                  ))}
                </select>
                <Input
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="Refund amount"
                  required
                  disabled={refPending}
                />
                <select
                  name="refundMethod"
                  defaultValue="cash"
                  className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-xs"
                >
                  {PAYMENT_METHOD_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <Input
                  name="reason"
                  placeholder="Refund reason *"
                  required
                  disabled={refPending}
                />
              </div>

              <Button type="submit" variant="destructive" size="sm" disabled={refPending}>
                {refPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                Process Refund
              </Button>
            </form>
          )}

          {refunds.length > 0 && (
            <div className="space-y-2 border-t border-slate-200 pt-3">
              <h3 className="text-sm font-semibold text-red-700">Recorded Refunds</h3>
              <div className="divide-y divide-red-100 rounded-lg border border-red-200 bg-red-50/40 text-xs">
                {refunds.map((r) => (
                  <div key={r.id} className="flex items-center justify-between px-3 py-2">
                    <div>
                      <span className="font-semibold capitalize">{r.refund_method}</span> — {r.reason}
                      <span className="ml-2 text-slate-400">
                        {new Date(r.created_at).toLocaleString()}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-red-700">
                      -{formatMoney(r.amount, currencySymbol)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
