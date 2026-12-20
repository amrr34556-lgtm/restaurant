'use client';

import { useActionState, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  ClipboardList,
  Plus,
  Ruler,
} from 'lucide-react';
import {
  createCustomUnitAction,
  createInventoryItemAction,
  recordStockMovementAction,
  transferBranchStockAction,
  type InventoryActionState,
} from '@/app/(dashboard)/dashboard/inventory/actions';
import type { BranchRecord } from '@/lib/auth/types';
import { isLowStock, MOVEMENT_TYPE_OPTIONS } from '@/lib/validation/inventory';
import { formatMoney } from '@/lib/validation/catalog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

export interface UnitRow {
  id: string;
  code: string;
  name: string;
  unit_type: string;
  base_unit_code: string;
  conversion_to_base: string;
  is_system: boolean;
}

export interface InventoryItemRow {
  id: string;
  name: string;
  sku: string | null;
  category: string;
  unit_code: string;
  unit_cost: string;
  min_stock: string;
  reorder_level: string;
  supplier_name: string | null;
  track_expiry: boolean;
}

export interface InventoryBalanceRow {
  inventory_item_id: string;
  quantity_on_hand: string;
}

export interface StockMovementRow {
  id: string;
  inventory_item_id: string;
  movement_type: string;
  quantity_delta: string;
  unit_code: string;
  balance_after: string;
  reason: string | null;
  expiry_date: string | null;
  created_at: string;
}

const initialState: InventoryActionState = {};

export function InventoryManager({
  units,
  items,
  balances,
  movements,
  branches,
  activeBranchId,
  currencySymbol,
  canManage,
}: {
  units: UnitRow[];
  items: InventoryItemRow[];
  balances: InventoryBalanceRow[];
  movements: StockMovementRow[];
  branches: BranchRecord[];
  activeBranchId: string;
  currencySymbol: string;
  canManage: boolean;
}) {
  const [tab, setTab] = useState<'stock' | 'ledger' | 'transfer' | 'setup'>('stock');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [itemState, itemAction, itemPending] = useActionState(
    createInventoryItemAction,
    initialState,
  );
  const [moveState, moveAction, movePending] = useActionState(
    recordStockMovementAction,
    initialState,
  );
  const [transferState, transferAction, transferPending] = useActionState(
    transferBranchStockAction,
    initialState,
  );
  const [unitState, unitAction, unitPending] = useActionState(
    createCustomUnitAction,
    initialState,
  );

  const balanceMap = useMemo(
    () => new Map(balances.map((b) => [b.inventory_item_id, Number(b.quantity_on_hand)])),
    [balances],
  );
  const itemMap = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const enriched = useMemo(
    () =>
      items.map((item) => {
        const onHand = balanceMap.get(item.id) ?? 0;
        const status = isLowStock(onHand, Number(item.min_stock), Number(item.reorder_level));
        return { ...item, onHand, stockStatus: status };
      }),
    [items, balanceMap],
  );

  const lowStockCount = enriched.filter((e) => e.stockStatus !== 'ok').length;
  const displayed = lowStockOnly
    ? enriched.filter((e) => e.stockStatus !== 'ok')
    : enriched;

  const otherBranches = branches.filter((b) => b.id !== activeBranchId && b.is_active);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <Button
          type="button"
          size="sm"
          variant={tab === 'stock' ? 'default' : 'outline'}
          onClick={() => setTab('stock')}
        >
          <Boxes className="h-4 w-4" />
          Stock Balances ({items.length})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'ledger' ? 'default' : 'outline'}
          onClick={() => setTab('ledger')}
        >
          <ClipboardList className="h-4 w-4" />
          Movement Ledger
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'transfer' ? 'default' : 'outline'}
          onClick={() => setTab('transfer')}
        >
          <ArrowLeftRight className="h-4 w-4" />
          Branch Transfer
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'setup' ? 'default' : 'outline'}
          onClick={() => setTab('setup')}
        >
          <Ruler className="h-4 w-4" />
          New Item & Units
        </Button>
      </div>

      {/* STOCK TAB */}
      {tab === 'stock' && (
        <div className="space-y-6">
          {lowStockCount > 0 && (
            <Alert variant="error" title={`${lowStockCount} item(s) at or below reorder level`}>
              Review low-stock items below and receive stock or issue purchase orders.
            </Alert>
          )}

          {canManage && items.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Record Stock Movement</CardTitle>
                <CardDescription>
                  Receive stock, adjust balances, or log wastage/damaged/expired stock. Every change
                  writes an immutable ledger entry.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form action={moveAction} className="space-y-3">
                  {moveState.error && <Alert variant="error">{moveState.error}</Alert>}
                  {moveState.success && <Alert variant="success">{moveState.success}</Alert>}

                  <div className="grid gap-3 sm:grid-cols-4">
                    <select
                      name="inventoryItemId"
                      required
                      disabled={movePending}
                      className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm"
                    >
                      <option value="">Select ingredient…</option>
                      {items.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} ({item.unit_code})
                        </option>
                      ))}
                    </select>

                    <select
                      name="movementType"
                      defaultValue="receive"
                      disabled={movePending}
                      className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm"
                    >
                      {MOVEMENT_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    <Input
                      name="quantity"
                      type="number"
                      step="0.001"
                      placeholder="Quantity *"
                      required
                      disabled={movePending}
                    />

                    <Input
                      name="reason"
                      placeholder="Audit reason *"
                      required
                      disabled={movePending}
                    />
                  </div>
                  <Button type="submit" size="sm" disabled={movePending}>
                    Record Stock Movement
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={lowStockOnly}
                onChange={(e) => setLowStockOnly(e.target.checked)}
                className="h-4 w-4 accent-orange-600"
              />
              Show low-stock alerts only ({lowStockCount})
            </label>
          </div>

          {displayed.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-slate-500">
                No inventory items found. Add items in the &ldquo;New Item &amp; Units&rdquo; tab.
              </CardContent>
            </Card>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Item</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-right">On Hand</th>
                    <th className="px-4 py-3 text-right">Reorder / Min</th>
                    <th className="px-4 py-3 text-right">Unit Cost</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {displayed.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{item.name}</p>
                        {item.sku && <p className="text-xs font-mono text-slate-500">{item.sku}</p>}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{item.category}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold">
                        {item.onHand.toFixed(2)} {item.unit_code}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-500">
                        {Number(item.reorder_level).toFixed(2)} / {Number(item.min_stock).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {formatMoney(item.unit_cost, currencySymbol)}
                      </td>
                      <td className="px-4 py-3">
                        {item.stockStatus === 'critical' ? (
                          <Badge variant="warning">
                            <AlertTriangle className="mr-1 h-3 w-3" />
                            Critical
                          </Badge>
                        ) : item.stockStatus === 'low' ? (
                          <Badge variant="warning">Low Stock</Badge>
                        ) : (
                          <Badge variant="success">Healthy</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* LEDGER TAB */}
      {tab === 'ledger' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Immutable Stock Movement Ledger</CardTitle>
          </CardHeader>
          <CardContent>
            {movements.length === 0 ? (
              <p className="text-sm text-slate-500">No stock movements recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-xs sm:text-sm">
                {movements.map((m) => {
                  const delta = Number(m.quantity_delta);
                  return (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
                    >
                      <div>
                        <p className="font-medium text-slate-900">
                          {itemMap.get(m.inventory_item_id)?.name ?? 'Item'} —{' '}
                          <span className="capitalize">{m.movement_type.replace('_', ' ')}</span>
                        </p>
                        <p className="text-xs text-slate-500">
                          {m.reason || '—'} · {new Date(m.created_at).toLocaleString()}
                        </p>
                      </div>
                      <div className="text-right font-mono">
                        <p className={delta >= 0 ? 'font-bold text-emerald-700' : 'font-bold text-red-700'}>
                          {delta >= 0 ? '+' : ''}
                          {delta.toFixed(2)} {m.unit_code}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Bal: {Number(m.balance_after).toFixed(2)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* TRANSFER TAB */}
      {tab === 'transfer' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Transfer Stock to Another Branch</CardTitle>
            <CardDescription>
              Atomically deducts from the active branch and adds to the destination branch.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {otherBranches.length === 0 ? (
              <p className="text-sm text-slate-500">
                Add a second branch in Branches to enable inter-branch stock transfers.
              </p>
            ) : (
              <form action={transferAction} className="space-y-4">
                {transferState.error && <Alert variant="error">{transferState.error}</Alert>}
                {transferState.success && <Alert variant="success">{transferState.success}</Alert>}

                <div className="grid gap-3 sm:grid-cols-3">
                  <select
                    name="inventoryItemId"
                    required
                    disabled={transferPending}
                    className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="">Select item…</option>
                    {items.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({item.unit_code})
                      </option>
                    ))}
                  </select>

                  <select
                    name="targetBranchId"
                    required
                    disabled={transferPending}
                    className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="">Destination branch…</option>
                    {otherBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>

                  <Input
                    name="quantity"
                    type="number"
                    step="0.001"
                    min="0.001"
                    placeholder="Quantity *"
                    required
                    disabled={transferPending}
                  />
                </div>
                <Input name="reason" placeholder="Transfer note (optional)" disabled={transferPending} />
                <Button type="submit" disabled={transferPending}>
                  Transfer Stock
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      )}

      {/* SETUP TAB */}
      {tab === 'setup' && (
        <div className="grid gap-6 lg:grid-cols-2">
          {canManage && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Add Inventory Ingredient / Item</CardTitle>
              </CardHeader>
              <CardContent>
                <form action={itemAction} className="space-y-3">
                  {itemState.error && <Alert variant="error">{itemState.error}</Alert>}
                  {itemState.success && <Alert variant="success">{itemState.success}</Alert>}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Item Name *</Label>
                      <Input name="name" placeholder="Chicken Breast" required disabled={itemPending} />
                    </div>
                    <div className="space-y-1">
                      <Label>SKU</Label>
                      <Input name="sku" placeholder="ING-CHK-01" disabled={itemPending} />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label>Category</Label>
                      <Input name="category" defaultValue="Ingredients" disabled={itemPending} />
                    </div>
                    <div className="space-y-1">
                      <Label>Unit *</Label>
                      <select
                        name="unitCode"
                        defaultValue="kg"
                        disabled={itemPending}
                        className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm"
                      >
                        {units.map((u) => (
                          <option key={u.id} value={u.code}>
                            {u.name} ({u.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label>Unit Cost ({currencySymbol})</Label>
                      <Input
                        name="unitCost"
                        type="number"
                        step="0.01"
                        min="0"
                        defaultValue="0.00"
                        disabled={itemPending}
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label>Opening Stock</Label>
                      <Input name="openingStock" type="number" step="0.01" min="0" defaultValue="0" disabled={itemPending} />
                    </div>
                    <div className="space-y-1">
                      <Label>Reorder Level</Label>
                      <Input name="reorderLevel" type="number" step="0.01" min="0" defaultValue="5" disabled={itemPending} />
                    </div>
                    <div className="space-y-1">
                      <Label>Min Stock</Label>
                      <Input name="minStock" type="number" step="0.01" min="0" defaultValue="2" disabled={itemPending} />
                    </div>
                  </div>

                  <Button type="submit" disabled={itemPending}>
                    <Plus className="h-4 w-4" />
                    Create Inventory Item
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          {canManage && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Custom Units & Conversions</CardTitle>
                <CardDescription>
                  Standard units (kg, g, l, ml, pcs, pkt, box) are built in. Add custom packs or
                  containers here.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form action={unitAction} className="space-y-3">
                  {unitState.error && <Alert variant="error">{unitState.error}</Alert>}
                  {unitState.success && <Alert variant="success">{unitState.success}</Alert>}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input name="code" placeholder="Code (e.g. tray)" required disabled={unitPending} />
                    <Input name="name" placeholder="Name (e.g. Egg Tray)" required disabled={unitPending} />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input name="baseUnitCode" placeholder="Base unit (e.g. pcs)" required disabled={unitPending} />
                    <Input
                      name="conversionToBase"
                      type="number"
                      step="0.001"
                      min="0.001"
                      placeholder="Factor (e.g. 30)"
                      required
                      disabled={unitPending}
                    />
                  </div>
                  <Button type="submit" variant="outline" size="sm" disabled={unitPending}>
                    Add Custom Unit
                  </Button>
                </form>

                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200">
                  {units.map((u) => (
                    <Badge key={u.id} variant={u.is_system ? 'secondary' : 'default'}>
                      {u.code} = {Number(u.conversion_to_base)} {u.base_unit_code}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
