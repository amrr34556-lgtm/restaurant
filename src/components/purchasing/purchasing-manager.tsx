'use client';

import { useActionState, useState } from 'react';
import { ClipboardCheck, PackageCheck, Plus, Truck, Wallet } from 'lucide-react';
import {
  createPurchaseOrderAction,
  createSupplierAction,
  receivePoItemAction,
  recordSupplierLedgerAction,
  type PurchasingActionState,
} from '@/app/(dashboard)/dashboard/purchasing/actions';
import { formatMoney } from '@/lib/validation/catalog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

export interface SupplierRow {
  id: string;
  name: string;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  current_balance: string;
  status: string;
}

export interface PurchaseOrderRow {
  id: string;
  supplier_id: string;
  po_number: string;
  status: string;
  expected_delivery_date: string | null;
  supplier_invoice_number: string | null;
  grand_total: string;
  created_at: string;
}

export interface PoItemRow {
  id: string;
  purchase_order_id: string;
  inventory_item_id: string;
  ordered_quantity: string;
  received_quantity: string;
  damaged_quantity: string;
  unit_code: string;
  unit_cost: string;
  line_total: string;
}

export interface SupplierLedgerRow {
  id: string;
  supplier_id: string;
  entry_type: string;
  amount_delta: string;
  balance_after: string;
  notes: string | null;
  created_at: string;
}

export interface InvItemOption {
  id: string;
  name: string;
  unit_code: string;
  unit_cost: string;
}

const initialState: PurchasingActionState = {};

export function PurchasingManager({
  suppliers,
  purchaseOrders,
  poItems,
  ledger,
  inventoryItems,
  currencySymbol,
  canManage,
}: {
  suppliers: SupplierRow[];
  purchaseOrders: PurchaseOrderRow[];
  poItems: PoItemRow[];
  ledger: SupplierLedgerRow[];
  inventoryItems: InvItemOption[];
  currencySymbol: string;
  canManage: boolean;
}) {
  const [tab, setTab] = useState<'pos' | 'suppliers' | 'ledger'>('pos');
  const [supState, supAction, supPending] = useActionState(createSupplierAction, initialState);
  const [poState, poAction, poPending] = useActionState(createPurchaseOrderAction, initialState);
  const [recState, recAction, recPending] = useActionState(receivePoItemAction, initialState);
  const [ledState, ledAction, ledPending] = useActionState(
    recordSupplierLedgerAction,
    initialState,
  );

  const supplierMap = new Map(suppliers.map((s) => [s.id, s.name]));
  const invMap = new Map(inventoryItems.map((i) => [i.id, i.name]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <Button
          type="button"
          size="sm"
          variant={tab === 'pos' ? 'default' : 'outline'}
          onClick={() => setTab('pos')}
        >
          <PackageCheck className="h-4 w-4" />
          Purchase Orders & Receiving ({purchaseOrders.length})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'suppliers' ? 'default' : 'outline'}
          onClick={() => setTab('suppliers')}
        >
          <Truck className="h-4 w-4" />
          Suppliers ({suppliers.length})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'ledger' ? 'default' : 'outline'}
          onClick={() => setTab('ledger')}
        >
          <Wallet className="h-4 w-4" />
          Supplier Ledger
        </Button>
      </div>

      {tab === 'pos' && (
        <div className="space-y-6">
          {canManage && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Create Purchase Order</CardTitle>
              </CardHeader>
              <CardContent>
                <form action={poAction} className="space-y-3">
                  {poState.error && <Alert variant="error">{poState.error}</Alert>}
                  {poState.success && <Alert variant="success">{poState.success}</Alert>}

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label>Supplier *</Label>
                      <select
                        name="supplierId"
                        required
                        disabled={poPending}
                        className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm"
                      >
                        <option value="">Select supplier…</option>
                        {suppliers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label>Inventory Item *</Label>
                      <select
                        name="inventoryItemId"
                        required
                        disabled={poPending}
                        className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm"
                      >
                        <option value="">Select item…</option>
                        {inventoryItems.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name} ({i.unit_code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label>Expected Delivery</Label>
                      <Input name="expectedDeliveryDate" type="date" disabled={poPending} />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label>Quantity *</Label>
                      <Input
                        name="orderedQuantity"
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        disabled={poPending}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Unit Cost ({currencySymbol}) *</Label>
                      <Input
                        name="unitCost"
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        disabled={poPending}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Tax Rate (%)</Label>
                      <Input
                        name="taxRate"
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        defaultValue="0"
                        disabled={poPending}
                      />
                    </div>
                  </div>

                  <Button type="submit" size="sm" disabled={poPending}>
                    <Plus className="h-4 w-4" />
                    Create Purchase Order
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          {recState.error && <Alert variant="error">{recState.error}</Alert>}
          {recState.success && <Alert variant="success">{recState.success}</Alert>}

          {purchaseOrders.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-slate-500">
                No purchase orders created yet.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {purchaseOrders.map((po) => {
                const lines = poItems.filter((l) => l.purchase_order_id === po.id);
                return (
                  <Card key={po.id}>
                    <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
                      <div>
                        <CardTitle className="font-mono text-base">{po.po_number}</CardTitle>
                        <CardDescription>
                          {supplierMap.get(po.supplier_id) ?? 'Supplier'} · Total:{' '}
                          <strong>{formatMoney(po.grand_total, currencySymbol)}</strong>
                          {po.supplier_invoice_number
                            ? ` · Inv: ${po.supplier_invoice_number}`
                            : ''}
                        </CardDescription>
                      </div>
                      <Badge variant={po.status === 'received' ? 'success' : 'warning'}>
                        {po.status.replace('_', ' ')}
                      </Badge>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {lines.map((line) => {
                        const remaining =
                          Number(line.ordered_quantity) -
                          Number(line.received_quantity) -
                          Number(line.damaged_quantity);
                        return (
                          <div
                            key={line.id}
                            className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2 text-sm"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="font-medium text-slate-900">
                                {invMap.get(line.inventory_item_id) ?? 'Item'} — Ordered:{' '}
                                {Number(line.ordered_quantity)} {line.unit_code}
                              </p>
                              <p className="text-xs text-slate-600">
                                Received: {Number(line.received_quantity)} · Damaged:{' '}
                                {Number(line.damaged_quantity)} · Remaining: {remaining.toFixed(2)}
                              </p>
                            </div>

                            {canManage && remaining > 0 && po.status !== 'cancelled' && (
                              <form
                                action={recAction}
                                className="grid gap-2 pt-2 border-t border-slate-200 sm:grid-cols-4"
                              >
                                <input type="hidden" name="purchaseOrderId" value={po.id} />
                                <input type="hidden" name="poItemId" value={line.id} />
                                <Input
                                  name="acceptedQuantity"
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  max={remaining}
                                  defaultValue={remaining}
                                  placeholder="Accepted qty"
                                  className="h-8 text-xs"
                                  disabled={recPending}
                                />
                                <Input
                                  name="damagedQuantity"
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  defaultValue="0"
                                  placeholder="Damaged qty"
                                  className="h-8 text-xs"
                                  disabled={recPending}
                                />
                                <Input
                                  name="supplierInvoiceNumber"
                                  placeholder="Supplier Invoice #"
                                  className="h-8 text-xs"
                                  disabled={recPending}
                                />
                                <Button type="submit" size="sm" disabled={recPending}>
                                  <ClipboardCheck className="h-3.5 w-3.5" />
                                  Receive Goods
                                </Button>
                              </form>
                            )}
                          </div>
                        );
                      })}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="space-y-6">
          {canManage && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Add Supplier</CardTitle>
              </CardHeader>
              <CardContent>
                <form action={supAction} className="space-y-3">
                  {supState.error && <Alert variant="error">{supState.error}</Alert>}
                  {supState.success && <Alert variant="success">{supState.success}</Alert>}

                  <div className="grid gap-3 sm:grid-cols-3">
                    <Input name="name" placeholder="Supplier Name *" required disabled={supPending} />
                    <Input name="contactName" placeholder="Contact Person" disabled={supPending} />
                    <Input name="phone" placeholder="Phone" disabled={supPending} />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Input name="email" type="email" placeholder="Email" disabled={supPending} />
                    <Input name="address" placeholder="Address" disabled={supPending} />
                    <Input
                      name="openingBalance"
                      type="number"
                      step="0.01"
                      defaultValue="0.00"
                      placeholder="Opening Payable"
                      disabled={supPending}
                    />
                  </div>
                  <Button type="submit" size="sm" disabled={supPending}>
                    <Plus className="h-4 w-4" />
                    Add Supplier
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            {suppliers.map((s) => (
              <Card key={s.id}>
                <CardHeader className="flex flex-row items-start justify-between pb-2">
                  <div>
                    <CardTitle className="text-base">{s.name}</CardTitle>
                    <CardDescription>
                      {[s.contact_name, s.phone, s.email].filter(Boolean).join(' · ') || 'No contact info'}
                    </CardDescription>
                  </div>
                  <Badge variant={Number(s.current_balance) > 0 ? 'warning' : 'success'}>
                    Payable: {formatMoney(s.current_balance, currencySymbol)}
                  </Badge>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      )}

      {tab === 'ledger' && (
        <div className="space-y-6">
          {canManage && suppliers.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Record Supplier Payment, Purchase Return, or Adjustment
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form action={ledAction} className="space-y-3">
                  {ledState.error && <Alert variant="error">{ledState.error}</Alert>}
                  {ledState.success && <Alert variant="success">{ledState.success}</Alert>}

                  <div className="grid gap-3 sm:grid-cols-4">
                    <select
                      name="supplierId"
                      required
                      disabled={ledPending}
                      className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm"
                    >
                      <option value="">Select supplier…</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({formatMoney(s.current_balance, currencySymbol)})
                        </option>
                      ))}
                    </select>
                    <select
                      name="entryType"
                      defaultValue="payment"
                      disabled={ledPending}
                      className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm"
                    >
                      <option value="payment">Payment (-)</option>
                      <option value="return">Purchase Return (-)</option>
                      <option value="adjustment">Adjustment (+/-)</option>
                    </select>
                    <Input
                      name="amount"
                      type="number"
                      step="0.01"
                      placeholder="Amount *"
                      required
                      disabled={ledPending}
                    />
                    <Input
                      name="notes"
                      placeholder="Reference / Notes *"
                      required
                      disabled={ledPending}
                    />
                  </div>
                  <Button type="submit" size="sm" disabled={ledPending}>
                    Post Ledger Entry
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Supplier Ledger History</CardTitle>
            </CardHeader>
            <CardContent>
              {ledger.length === 0 ? (
                <p className="text-sm text-slate-500">No supplier ledger entries yet.</p>
              ) : (
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-xs sm:text-sm">
                  {ledger.map((e) => {
                    const delta = Number(e.amount_delta);
                    return (
                      <div key={e.id} className="flex items-center justify-between px-4 py-2.5">
                        <div>
                          <p className="font-medium text-slate-900">
                            {supplierMap.get(e.supplier_id) ?? 'Supplier'} —{' '}
                            <span className="capitalize">{e.entry_type}</span>
                          </p>
                          <p className="text-xs text-slate-500">
                            {e.notes || '—'} · {new Date(e.created_at).toLocaleString()}
                          </p>
                        </div>
                        <div className="text-right font-mono">
                          <p className={delta >= 0 ? 'font-bold text-amber-700' : 'font-bold text-emerald-700'}>
                            {delta >= 0 ? '+' : ''}
                            {formatMoney(delta, currencySymbol)}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Bal: {formatMoney(e.balance_after, currencySymbol)}
                          </p>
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
    </div>
  );
}
