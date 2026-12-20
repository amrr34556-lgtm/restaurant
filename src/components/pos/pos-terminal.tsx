'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ChefHat,
  Loader2,
  Minus,
  PauseCircle,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { submitPosOrderAction } from '@/app/(dashboard)/dashboard/pos/actions';
import { ORDER_TYPE_OPTIONS } from '@/lib/validation/orders';
import type { OrderType } from '@/lib/validation/settings';
import { formatMoney } from '@/lib/validation/catalog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

export interface PosCategory {
  id: string;
  name: string;
}

export interface PosVariant {
  id: string;
  product_id: string;
  name: string;
  selling_price: string;
  is_default: boolean;
}

export interface PosModifier {
  id: string;
  modifier_group_id: string;
  name: string;
  price_adjustment: string;
}

export interface PosModifierGroup {
  id: string;
  name: string;
  selection_type: 'single' | 'multiple';
  is_required: boolean;
  min_selections: number;
  max_selections: number | null;
}

export interface PosProduct {
  id: string;
  category_id: string | null;
  name: string;
  sku: string | null;
  selling_price: string;
  is_out_of_stock: boolean;
  product_type: string;
  modifierGroupIds: string[];
}

export interface PosTable {
  id: string;
  table_number: string;
  status: string;
}

interface CartLine {
  key: string;
  productId: string;
  productName: string;
  variantId: string | null;
  variantName: string | null;
  unitPrice: number;
  modifierIds: string[];
  modifierNames: string[];
  modifierUnitTotal: number;
  quantity: number;
  notes: string;
}

function makeIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `pos-${crypto.randomUUID()}`;
  }
  return `pos-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function PosTerminal({
  categories,
  products,
  variants,
  modifierGroups,
  modifiers,
  tables,
  defaultOrderType,
  tableManagementEnabled,
  currencySymbol,
  defaultTaxRate,
  taxEnabled,
  canDiscount,
}: {
  categories: PosCategory[];
  products: PosProduct[];
  variants: PosVariant[];
  modifierGroups: PosModifierGroup[];
  modifiers: PosModifier[];
  tables: PosTable[];
  defaultOrderType: OrderType;
  tableManagementEnabled: boolean;
  currencySymbol: string;
  defaultTaxRate: number;
  taxEnabled: boolean;
  canDiscount: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [orderType, setOrderType] = useState<OrderType>(defaultOrderType);
  const [tableId, setTableId] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [discountType, setDiscountType] = useState<'none' | 'fixed' | 'percent'>('none');
  const [discountValue, setDiscountValue] = useState('0');
  const [deliveryCharge, setDeliveryCharge] = useState('0');

  const [cart, setCart] = useState<CartLine[]>([]);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => makeIdempotencyKey());
  const [error, setError] = useState<string | null>(null);
  const [successOrder, setSuccessOrder] = useState<{
    orderId: string;
    orderNumber: string;
    grandTotal: string;
  } | null>(null);

  // Variant / Modifier modal state
  const [customizingProduct, setCustomizingProduct] = useState<PosProduct | null>(null);
  const [chosenVariantId, setChosenVariantId] = useState<string>('');
  const [chosenModifierIds, setChosenModifierIds] = useState<string[]>([]);
  const [itemNote, setItemNote] = useState('');

  const variantsByProduct = useMemo(() => {
    const map = new Map<string, PosVariant[]>();
    for (const v of variants) {
      const list = map.get(v.product_id) ?? [];
      list.push(v);
      map.set(v.product_id, list);
    }
    return map;
  }, [variants]);

  const groupMap = useMemo(
    () => new Map(modifierGroups.map((g) => [g.id, g])),
    [modifierGroups],
  );

  const modifiersByGroup = useMemo(() => {
    const map = new Map<string, PosModifier[]>();
    for (const m of modifiers) {
      const list = map.get(m.modifier_group_id) ?? [];
      list.push(m);
      map.set(m.modifier_group_id, list);
    }
    return map;
  }, [modifiers]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'all' && p.category_id !== selectedCategory) return false;
      if (q && !p.name.toLowerCase().includes(q) && !(p.sku ?? '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [products, selectedCategory, search]);

  function addDirectToCart(line: Omit<CartLine, 'key'>) {
    const key = `${line.productId}|${line.variantId ?? ''}|${[...line.modifierIds].sort().join(',')}|${line.notes}`;
    setCart((prev) => {
      const existing = prev.find((c) => c.key === key);
      if (existing) {
        return prev.map((c) =>
          c.key === key ? { ...c, quantity: c.quantity + line.quantity } : c,
        );
      }
      return [...prev, { ...line, key }];
    });
    setIdempotencyKey(makeIdempotencyKey());
  }

  function handleProductClick(product: PosProduct) {
    if (product.is_out_of_stock) return;
    setError(null);
    const prodVariants = variantsByProduct.get(product.id) ?? [];
    if (prodVariants.length > 0 || product.modifierGroupIds.length > 0) {
      const defaultVar = prodVariants.find((v) => v.is_default) ?? prodVariants[0];
      setChosenVariantId(defaultVar?.id ?? '');
      setChosenModifierIds([]);
      setItemNote('');
      setCustomizingProduct(product);
      return;
    }

    addDirectToCart({
      productId: product.id,
      productName: product.name,
      variantId: null,
      variantName: null,
      unitPrice: Number(product.selling_price),
      modifierIds: [],
      modifierNames: [],
      modifierUnitTotal: 0,
      quantity: 1,
      notes: '',
    });
  }

  function confirmCustomization() {
    if (!customizingProduct) return;
    const prodVariants = variantsByProduct.get(customizingProduct.id) ?? [];
    const chosenVar = prodVariants.find((v) => v.id === chosenVariantId) ?? null;

    const chosenMods = modifiers.filter((m) => chosenModifierIds.includes(m.id));
    const modTotal = chosenMods.reduce((acc, m) => acc + Number(m.price_adjustment), 0);

    addDirectToCart({
      productId: customizingProduct.id,
      productName: customizingProduct.name,
      variantId: chosenVar?.id ?? null,
      variantName: chosenVar?.name ?? null,
      unitPrice: chosenVar ? Number(chosenVar.selling_price) : Number(customizingProduct.selling_price),
      modifierIds: chosenMods.map((m) => m.id),
      modifierNames: chosenMods.map((m) => m.name),
      modifierUnitTotal: modTotal,
      quantity: 1,
      notes: itemNote.trim(),
    });
    setCustomizingProduct(null);
  }

  function updateQty(key: string, delta: number) {
    setCart((prev) =>
      prev
        .map((c) => (c.key === key ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0),
    );
    setIdempotencyKey(makeIdempotencyKey());
  }

  // Client-side preview estimate (server independently recalculates & persists authoritative totals)
  const estimate = useMemo(() => {
    const subtotal = cart.reduce(
      (sum, c) => sum + (c.unitPrice + c.modifierUnitTotal) * c.quantity,
      0,
    );
    const discVal = Number(discountValue) || 0;
    const discount =
      discountType === 'fixed'
        ? Math.min(subtotal, discVal)
        : discountType === 'percent'
          ? Math.min(subtotal, (subtotal * discVal) / 100)
          : 0;
    const net = Math.max(0, subtotal - discount);
    const estTax = taxEnabled ? (net * defaultTaxRate) / 100 : 0;
    const delivery = orderType === 'delivery' ? Number(deliveryCharge) || 0 : 0;
    return { subtotal, discount, estTax, delivery, total: net + estTax + delivery };
  }, [cart, discountType, discountValue, taxEnabled, defaultTaxRate, orderType, deliveryCharge]);

  function handleSubmit(targetMode: 'hold' | 'send_to_kitchen' | 'complete') {
    setError(null);
    setSuccessOrder(null);
    if (cart.length === 0) {
      setError('Add at least one item to the cart first.');
      return;
    }

    startTransition(async () => {
      const res = await submitPosOrderAction({
        idempotencyKey,
        orderType,
        targetMode,
        tableId: orderType === 'dine_in' ? tableId : '',
        customerName,
        customerPhone,
        notes: orderNotes,
        orderDiscountType: canDiscount ? discountType : 'none',
        orderDiscountValue: canDiscount ? Number(discountValue) || 0 : 0,
        deliveryCharge: orderType === 'delivery' ? Number(deliveryCharge) || 0 : 0,
        items: cart.map((c) => ({
          productId: c.productId,
          variantId: c.variantId,
          modifierIds: c.modifierIds,
          quantity: c.quantity,
          itemDiscountType: 'none',
          itemDiscountValue: 0,
          notes: c.notes,
        })),
      });

      if (!res.ok) {
        setError(res.error ?? 'Order submission failed.');
        return;
      }

      setSuccessOrder({
        orderId: res.orderId ?? '',
        orderNumber: res.orderNumber ?? '',
        grandTotal: res.grandTotal ?? '0.00',
      });
      setCart([]);
      setCustomerName('');
      setCustomerPhone('');
      setOrderNotes('');
      setDiscountType('none');
      setDiscountValue('0');
      setDeliveryCharge('0');
      setIdempotencyKey(makeIdempotencyKey());
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* LEFT: Catalog & Filters */}
      <div className="space-y-4 lg:col-span-7 xl:col-span-8">
        <div className="flex flex-wrap items-center gap-2">
          {ORDER_TYPE_OPTIONS.map((opt) => (
            <Button
              key={opt.value}
              type="button"
              size="sm"
              variant={orderType === opt.value ? 'default' : 'outline'}
              onClick={() => setOrderType(opt.value)}
            >
              {opt.label}
            </Button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products or SKU…"
              className="pl-9"
            />
          </div>

          {orderType === 'dine_in' && tableManagementEnabled && (
            <select
              aria-label="Select dining table"
              value={tableId}
              onChange={(e) => setTableId(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="">Select Table (Optional)…</option>
              {tables.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.table_number} ({t.status})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`rounded-full px-3 py-1 text-xs font-medium cursor-pointer ${
              selectedCategory === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            All Items
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`rounded-full px-3 py-1 text-xs font-medium cursor-pointer ${
                selectedCategory === cat.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            No products available. Add products in the Catalog first.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {filteredProducts.map((product) => {
              const hasCustom =
                (variantsByProduct.get(product.id)?.length ?? 0) > 0 ||
                product.modifierGroupIds.length > 0;
              return (
                <button
                  key={product.id}
                  type="button"
                  disabled={product.is_out_of_stock}
                  onClick={() => handleProductClick(product)}
                  className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                    product.is_out_of_stock
                      ? 'border-slate-200 bg-slate-100 opacity-60 cursor-not-allowed'
                      : 'border-slate-200 bg-white hover:border-orange-500 hover:shadow-sm cursor-pointer'
                  }`}
                >
                  <div>
                    <p className="font-semibold text-slate-900 line-clamp-2">{product.name}</p>
                    {hasCustom && (
                      <p className="mt-1 text-[11px] text-orange-600 font-medium">
                        Customizable
                      </p>
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {formatMoney(product.selling_price, currencySymbol)}
                    </span>
                    {product.is_out_of_stock && <Badge variant="warning">OOS</Badge>}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* RIGHT: Cart Panel */}
      <div className="lg:col-span-5 xl:col-span-4">
        <div className="sticky top-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <ShoppingCart className="h-4 w-4 text-orange-600" />
              Current Order ({cart.reduce((s, c) => s + c.quantity, 0)})
            </h2>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs text-red-600 hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {error && <Alert variant="error">{error}</Alert>}
          {successOrder && (
            <Alert variant="success" title={`Order ${successOrder.orderNumber} saved`}>
              Server total: <strong>{formatMoney(successOrder.grandTotal, currencySymbol)}</strong>.{' '}
              <Link
                href={`/dashboard/orders/${successOrder.orderId}`}
                className="underline font-semibold"
              >
                View Order →
              </Link>
            </Alert>
          )}

          {cart.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              Tap products on the left to build an order.
            </p>
          ) : (
            <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
              {cart.map((line) => (
                <div
                  key={line.key}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">
                        {line.productName}
                        {line.variantName ? ` (${line.variantName})` : ''}
                      </p>
                      {line.modifierNames.length > 0 && (
                        <p className="text-xs text-slate-500">
                          + {line.modifierNames.join(', ')}
                        </p>
                      )}
                      {line.notes && (
                        <p className="text-xs italic text-slate-500">Note: {line.notes}</p>
                      )}
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-900 shrink-0">
                      {formatMoney(
                        (line.unitPrice + line.modifierUnitTotal) * line.quantity,
                        currencySymbol,
                      )}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateQty(line.key, -1)}
                        className="flex h-6 w-6 items-center justify-center rounded border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-6 text-center text-xs font-semibold">{line.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(line.key, 1)}
                        className="flex h-6 w-6 items-center justify-center rounded border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCart((p) => p.filter((c) => c.key !== line.key))}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Customer, Discount & Notes */}
          <div className="space-y-2.5 border-t border-slate-200 pt-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer name (optional)"
                className="h-9 text-xs"
              />
              <Input
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Phone (optional)"
                className="h-9 text-xs"
              />
            </div>

            {canDiscount && (
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Order discount type"
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as 'none' | 'fixed' | 'percent')}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs"
                >
                  <option value="none">No Discount</option>
                  <option value="percent">Discount %</option>
                  <option value="fixed">Discount ({currencySymbol})</option>
                </select>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  disabled={discountType === 'none'}
                  placeholder="0.00"
                  className="h-9 text-xs"
                />
              </div>
            )}

            {orderType === 'delivery' && (
              <div className="space-y-1">
                <Label className="text-xs">Delivery Charge ({currencySymbol})</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={deliveryCharge}
                  onChange={(e) => setDeliveryCharge(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            )}

            <Input
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              placeholder="Kitchen / order notes…"
              className="h-9 text-xs"
            />
          </div>

          {/* Summary */}
          <div className="space-y-1.5 border-t border-slate-200 pt-3 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono">{formatMoney(estimate.subtotal, currencySymbol)}</span>
            </div>
            {estimate.discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span className="font-mono">-{formatMoney(estimate.discount, currencySymbol)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Est. Tax</span>
              <span className="font-mono">{formatMoney(estimate.estTax, currencySymbol)}</span>
            </div>
            {estimate.delivery > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Delivery</span>
                <span className="font-mono">{formatMoney(estimate.delivery, currencySymbol)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
              <span>Est. Total</span>
              <span className="font-mono">{formatMoney(estimate.total, currencySymbol)}</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Final totals are calculated and verified on the server.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="grid gap-2">
            <Button
              type="button"
              disabled={isPending || cart.length === 0}
              onClick={() => handleSubmit('send_to_kitchen')}
              className="w-full"
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ChefHat className="h-4 w-4" />
              )}
              Send to Kitchen
            </Button>

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isPending || cart.length === 0}
                onClick={() => handleSubmit('hold')}
              >
                <PauseCircle className="h-4 w-4" />
                Hold Order
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={isPending || cart.length === 0}
                onClick={() => handleSubmit('complete')}
              >
                <CheckCircle2 className="h-4 w-4" />
                Complete
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Variant & Modifier Modal */}
      {customizingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-bold text-slate-900">{customizingProduct.name}</h3>
              <button
                type="button"
                onClick={() => setCustomizingProduct(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {(variantsByProduct.get(customizingProduct.id)?.length ?? 0) > 0 && (
              <div className="space-y-2">
                <Label>Select Variant</Label>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(variantsByProduct.get(customizingProduct.id) ?? []).map((v) => (
                    <label
                      key={v.id}
                      className={`flex items-center justify-between rounded-lg border p-3 text-sm cursor-pointer ${
                        chosenVariantId === v.id
                          ? 'border-orange-600 bg-orange-50'
                          : 'border-slate-200'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="variant"
                          checked={chosenVariantId === v.id}
                          onChange={() => setChosenVariantId(v.id)}
                          className="accent-orange-600"
                        />
                        {v.name}
                      </span>
                      <span className="font-mono text-xs font-semibold">
                        {formatMoney(v.selling_price, currencySymbol)}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {customizingProduct.modifierGroupIds.map((gid) => {
              const group = groupMap.get(gid);
              if (!group) return null;
              const opts = modifiersByGroup.get(gid) ?? [];
              return (
                <div key={gid} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>{group.name}</Label>
                    <Badge variant={group.is_required ? 'warning' : 'secondary'}>
                      {group.is_required ? 'Required' : 'Optional'}
                    </Badge>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {opts.map((opt) => {
                      const checked = chosenModifierIds.includes(opt.id);
                      return (
                        <label
                          key={opt.id}
                          className={`flex items-center justify-between rounded-lg border p-2.5 text-sm cursor-pointer ${
                            checked ? 'border-orange-600 bg-orange-50' : 'border-slate-200'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type={group.selection_type === 'single' ? 'radio' : 'checkbox'}
                              name={`mg-${gid}`}
                              checked={checked}
                              onChange={() => {
                                if (group.selection_type === 'single') {
                                  const groupOptIds = new Set(opts.map((o) => o.id));
                                  setChosenModifierIds((prev) => [
                                    ...prev.filter((id) => !groupOptIds.has(id)),
                                    opt.id,
                                  ]);
                                } else {
                                  setChosenModifierIds((prev) =>
                                    prev.includes(opt.id)
                                      ? prev.filter((id) => id !== opt.id)
                                      : [...prev, opt.id],
                                  );
                                }
                              }}
                              className="accent-orange-600"
                            />
                            {opt.name}
                          </span>
                          <span className="font-mono text-xs text-slate-600">
                            +{formatMoney(opt.price_adjustment, currencySymbol)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            <div className="space-y-1.5">
              <Label>Item Special Instructions</Label>
              <Input
                value={itemNote}
                onChange={(e) => setItemNote(e.target.value)}
                placeholder="No onions, extra crispy…"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
              <Button variant="outline" onClick={() => setCustomizingProduct(null)}>
                Cancel
              </Button>
              <Button onClick={confirmCustomization}>Add to Order</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
