'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Minus, Plus, ShoppingBag, UtensilsCrossed } from 'lucide-react';
import { placePublicOrderAction, type PublicMenuPayload } from '@/app/menu/actions';
import { formatMoney } from '@/lib/validation/catalog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

interface CartItem {
  key: string;
  productId: string;
  variantId: string | null;
  name: string;
  unitPrice: number;
  quantity: number;
}

export function QrMenuClient({ menu }: { menu: PublicMenuPayload }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [orderType, setOrderType] = useState<'pickup' | 'delivery' | 'dine_in'>('pickup');
  const [zoneId, setZoneId] = useState<string>(menu.delivery_zones[0]?.id ?? '');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentChoice, setPaymentChoice] = useState<
    'cash_on_delivery' | 'pay_at_counter' | 'manual_transfer'
  >('cash_on_delivery');
  const [notes, setNotes] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey] = useState(
    () => `web-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  );

  const sym = menu.organization.currency_symbol;

  const filteredProducts = useMemo(() => {
    if (selectedCat === 'all') return menu.products;
    return menu.products.filter((p) => p.category_id === selectedCat);
  }, [menu.products, selectedCat]);

  const subtotal = cart.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const selectedZone = menu.delivery_zones.find((z) => z.id === zoneId);
  const deliveryFee = orderType === 'delivery' && selectedZone ? Number(selectedZone.delivery_fee) : 0;

  function addToCart(productId: string, variantId: string | null, name: string, price: number) {
    const key = `${productId}|${variantId ?? ''}`;
    setCart((prev) => {
      const hit = prev.find((c) => c.key === key);
      if (hit) {
        return prev.map((c) => (c.key === key ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { key, productId, variantId, name, unitPrice: price, quantity: 1 }];
    });
  }

  function updateQty(key: string, delta: number) {
    setCart((prev) =>
      prev
        .map((c) => (c.key === key ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0),
    );
  }

  function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (cart.length === 0) {
      setError('Add at least one menu item to your cart.');
      return;
    }

    startTransition(async () => {
      const res = await placePublicOrderAction({
        orgSlug: menu.organization.slug,
        branchCode: menu.branch.code,
        idempotencyKey,
        orderType,
        customerName,
        customerPhone,
        deliveryZoneId: orderType === 'delivery' ? zoneId : '',
        deliveryAddress: orderType === 'delivery' ? deliveryAddress : '',
        paymentChoice,
        notes,
        items: cart.map((c) => ({
          productId: c.productId,
          variantId: c.variantId,
          quantity: c.quantity,
        })),
      });

      if (!res.ok) {
        setError(res.error ?? 'Could not place order.');
        return;
      }

      if (res.trackingToken) {
        router.push(`/track/${res.trackingToken}`);
      }
    });
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            {menu.organization.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={menu.organization.logo_url}
                alt={menu.organization.name}
                className="h-11 w-11 rounded-xl border border-slate-200 object-contain"
              />
            ) : (
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-600 text-white">
                <UtensilsCrossed className="h-5 w-5" />
              </div>
            )}
            <div>
              <h1 className="text-lg font-bold text-slate-900">{menu.organization.name}</h1>
              <p className="text-xs text-slate-500">
                {menu.branch.name}
                {menu.branch.address ? ` · ${menu.branch.address}` : ''}
              </p>
            </div>
          </div>
          <Badge variant="success">Online Menu</Badge>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-6 px-4 py-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCat('all')}
              className={`rounded-full px-3 py-1 text-xs font-medium cursor-pointer ${
                selectedCat === 'all'
                  ? 'bg-orange-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700'
              }`}
            >
              All
            </button>
            {menu.categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCat(cat.id)}
                className={`rounded-full px-3 py-1 text-xs font-medium cursor-pointer ${
                  selectedCat === cat.id
                    ? 'bg-orange-600 text-white'
                    : 'border border-slate-200 bg-white text-slate-700'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {filteredProducts.map((product) => {
              const prodVariants = menu.variants.filter((v) => v.product_id === product.id);
              return (
                <div
                  key={product.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-slate-900">{product.name}</h3>
                      {product.is_out_of_stock && <Badge variant="warning">Sold Out</Badge>}
                    </div>
                    {product.description && (
                      <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                        {product.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-100">
                    {prodVariants.length > 0 ? (
                      <div className="space-y-1.5">
                        {prodVariants.map((v) => (
                          <div key={v.id} className="flex items-center justify-between text-xs">
                            <span>
                              {v.name} — <strong>{formatMoney(v.selling_price, sym)}</strong>
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={product.is_out_of_stock}
                              onClick={() =>
                                addToCart(
                                  product.id,
                                  v.id,
                                  `${product.name} (${v.name})`,
                                  Number(v.selling_price),
                                )
                              }
                            >
                              <Plus className="h-3 w-3" /> Add
                            </Button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-sm font-bold text-slate-900">
                          {formatMoney(product.selling_price, sym)}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          disabled={product.is_out_of_stock}
                          onClick={() =>
                            addToCart(product.id, null, product.name, Number(product.selling_price))
                          }
                        >
                          <Plus className="h-3.5 w-3.5" /> Add
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Cart & Guest Checkout */}
        <div className="lg:col-span-5">
          <form
            onSubmit={handleCheckout}
            className="sticky top-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
          >
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <ShoppingBag className="h-4 w-4 text-orange-600" />
              Your Order ({cart.reduce((s, c) => s + c.quantity, 0)})
            </h2>

            {error && <Alert variant="error">{error}</Alert>}

            <div className="flex gap-1.5">
              {(['pickup', 'delivery', 'dine_in'] as const).map((t) => (
                <Button
                  key={t}
                  type="button"
                  size="sm"
                  variant={orderType === t ? 'default' : 'outline'}
                  className="flex-1 capitalize"
                  onClick={() => setOrderType(t)}
                >
                  {t.replace('_', ' ')}
                </Button>
              ))}
            </div>

            {cart.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">Your cart is empty.</p>
            ) : (
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-xs">
                {cart.map((item) => (
                  <div key={item.key} className="flex items-center justify-between px-3 py-2">
                    <div>
                      <p className="font-medium text-slate-900">{item.name}</p>
                      <p className="font-mono text-slate-500">
                        {formatMoney(item.unitPrice * item.quantity, sym)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateQty(item.key, -1)}
                        className="rounded border p-1 cursor-pointer"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-5 text-center font-semibold">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.key, 1)}
                        className="rounded border p-1 cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2.5">
              <div className="grid gap-2 sm:grid-cols-2">
                <Input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Your Name *"
                  required
                />
                <Input
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Phone *"
                  required
                />
              </div>

              {orderType === 'delivery' && (
                <>
                  {menu.delivery_zones.length > 0 && (
                    <div className="space-y-1">
                      <Label className="text-xs">Delivery Zone *</Label>
                      <select
                        value={zoneId}
                        onChange={(e) => setZoneId(e.target.value)}
                        required
                        className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                      >
                        {menu.delivery_zones.map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.name} — Fee {formatMoney(z.delivery_fee, sym)} (Min{' '}
                            {formatMoney(z.min_order_amount, sym)}, ~{z.estimated_minutes}m)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <Input
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Full Delivery Address *"
                    required
                  />
                </>
              )}

              <div className="space-y-1">
                <Label className="text-xs">Payment Choice</Label>
                <select
                  value={paymentChoice}
                  onChange={(e) =>
                    setPaymentChoice(
                      e.target.value as 'cash_on_delivery' | 'pay_at_counter' | 'manual_transfer',
                    )
                  }
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-xs"
                >
                  <option value="cash_on_delivery">Cash on Delivery</option>
                  <option value="pay_at_counter">Pay at Counter</option>
                  <option value="manual_transfer">Manual Bank / JazzCash / Easypaisa</option>
                </select>
              </div>

              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Special instructions (optional)"
              />
            </div>

            <div className="space-y-1 border-t border-slate-200 pt-3 text-xs">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-mono">{formatMoney(subtotal, sym)}</span>
              </div>
              {deliveryFee > 0 && (
                <div className="flex justify-between">
                  <span>Delivery Fee</span>
                  <span className="font-mono">{formatMoney(deliveryFee, sym)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-slate-900 pt-1">
                <span>Estimated Total</span>
                <span className="font-mono">{formatMoney(subtotal + deliveryFee, sym)}</span>
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={isPending || cart.length === 0}>
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Place Order'}
            </Button>
          </form>
        </div>
      </main>
    </div>
  );
}
