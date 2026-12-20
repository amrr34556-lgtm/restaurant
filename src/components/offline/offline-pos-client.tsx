'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  Download,
  Printer,
  RefreshCw,
  ShoppingBag,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  buildOfflineOrderRecord,
  getOrCreateDeviceState,
  listOfflineOrders,
  loadCatalogCache,
  parseRecoverySnapshot,
  restoreRecoverySnapshot,
  saveCatalogCache,
  saveDeviceState,
  saveOfflineOrder,
  serializeRecoverySnapshot,
  type CachedCatalogProduct,
  type CachedRestaurantConfig,
  type OfflineDeviceState,
  type OfflineOrderRecord,
  type OfflinePaymentMethod,
} from '@/lib/offline/db';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface OfflinePosClientProps {
  serverConfig: CachedRestaurantConfig;
  serverProducts: CachedCatalogProduct[];
}

interface CartLine {
  key: string;
  product: CachedCatalogProduct;
  variantId: string | null;
  variantName: string | null;
  unitPrice: string;
  quantity: number;
}

export function OfflinePosClient({ serverConfig, serverProducts }: OfflinePosClientProps) {
  const [isOnline, setIsOnline] = useState(true);
  const [swStatus, setSwStatus] = useState<'registering' | 'active' | 'unsupported'>('registering');
  const [device, setDevice] = useState<OfflineDeviceState | null>(null);
  const [config, setConfig] = useState<CachedRestaurantConfig>(serverConfig);
  const [products, setProducts] = useState<CachedCatalogProduct[]>(serverProducts);
  const [orders, setOrders] = useState<OfflineOrderRecord[]>([]);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [orderType, setOrderType] = useState<'counter' | 'takeaway' | 'dine_in'>('counter');
  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<OfflinePaymentMethod>('cash');
  const [paymentReference, setPaymentReference] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<OfflineOrderRecord | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Initialize SW + IndexedDB cache on mount
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then(() => setSwStatus('active'))
        .catch(() => setSwStatus('unsupported'));
    }

    (async () => {
      try {
        setIsOnline(navigator.onLine);
        if (!('serviceWorker' in navigator)) {
          setSwStatus('unsupported');
        }
        const dev = await getOrCreateDeviceState();
        const cached = await loadCatalogCache();
        const localOrders = await listOfflineOrders();

        if (serverProducts.length > 0 && navigator.onLine) {
          await saveCatalogCache(serverConfig, serverProducts);
          const updatedDev: OfflineDeviceState = {
            ...dev,
            lastCatalogSyncAt: new Date().toISOString(),
          };
          await saveDeviceState(updatedDev);
          setDevice(updatedDev);
          setConfig(serverConfig);
          setProducts(serverProducts);
        } else {
          setDevice(dev);
          if (cached.config) setConfig(cached.config);
          if (cached.products.length > 0) setProducts(cached.products);
        }
        setOrders(localOrders);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to initialize IndexedDB.');
      }
    })();

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [serverConfig, serverProducts]);

  const pendingOrders = useMemo(
    () => orders.filter((o) => o.syncStatus === 'pending' || o.syncStatus === 'failed'),
    [orders],
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.categoryName ?? '').toLowerCase().includes(q),
    );
  }, [products, search]);

  const addToCart = (
    product: CachedCatalogProduct,
    variant?: { id: string; name: string; sellingPrice: string },
  ) => {
    const key = variant ? `${product.id}:${variant.id}` : product.id;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.key === key);
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [
        ...prev,
        {
          key,
          product,
          variantId: variant?.id ?? null,
          variantName: variant?.name ?? null,
          unitPrice: variant?.sellingPrice ?? product.sellingPrice,
          quantity: 1,
        },
      ];
    });
  };

  const updateQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.key === key ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0),
    );
  };

  const handleRefreshCatalogCache = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await saveCatalogCache(serverConfig, serverProducts);
      const currentDev = device ?? (await getOrCreateDeviceState());
      const updatedDev: OfflineDeviceState = {
        ...currentDev,
        lastCatalogSyncAt: new Date().toISOString(),
      };
      await saveDeviceState(updatedDev);
      setDevice(updatedDev);
      setConfig(serverConfig);
      setProducts(serverProducts);
      setStatusMessage(
        `Cached ${serverProducts.length} products and branch settings locally in IndexedDB.`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to cache catalog.');
    }
  };

  const syncSingleOrder = useCallback(
    async (order: OfflineOrderRecord): Promise<OfflineOrderRecord> => {
      const attemptAt = new Date().toISOString();
      try {
        const res = await fetch('/api/pos/offline-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            localId: order.localId,
            idempotencyKey: order.idempotencyKey,
            deviceKey: order.deviceKey,
            deviceName: device?.deviceName ?? 'Primary POS Computer',
            orderType: order.orderType,
            customerName: order.customerName,
            items: order.items.map((i) => ({
              productId: i.productId,
              variantId: i.variantId,
              quantity: i.quantity,
            })),
            clientGrandTotal: order.grandTotal,
            paymentMethod: order.paymentMethod,
            paymentVerificationMode: 'manual',
            paymentReference: order.paymentReference,
            createdAt: order.createdAt,
          }),
        });

        const payload = (await res.json()) as {
          ok?: boolean;
          status?: 'synced' | 'conflict';
          serverOrderId?: string;
          serverOrderNumber?: string | null;
          conflictReason?: string | null;
          error?: string;
        };

        if (res.ok && payload.ok) {
          const updated: OfflineOrderRecord = {
            ...order,
            syncStatus: payload.status === 'conflict' ? 'conflict' : 'synced',
            attempts: order.attempts + 1,
            lastAttemptAt: attemptAt,
            serverOrderId: payload.serverOrderId ?? order.serverOrderId,
            serverOrderNumber: payload.serverOrderNumber ?? order.serverOrderNumber,
            conflictReason: payload.conflictReason ?? null,
            lastError: null,
          };
          await saveOfflineOrder(updated);
          return updated;
        }

        const failed: OfflineOrderRecord = {
          ...order,
          syncStatus: res.status === 409 ? 'conflict' : 'failed',
          attempts: order.attempts + 1,
          lastAttemptAt: attemptAt,
          conflictReason: res.status === 409 ? (payload.error ?? 'Conflict') : null,
          lastError: payload.error ?? `HTTP ${res.status}`,
        };
        await saveOfflineOrder(failed);
        return failed;
      } catch (err) {
        const failed: OfflineOrderRecord = {
          ...order,
          syncStatus: 'failed',
          attempts: order.attempts + 1,
          lastAttemptAt: attemptAt,
          lastError: err instanceof Error ? err.message : 'Network error during sync.',
        };
        await saveOfflineOrder(failed);
        return failed;
      }
    },
    [device],
  );

  const handleSyncAll = useCallback(async () => {
    if (!navigator.onLine) {
      setErrorMessage('Still offline. Orders remain safely queued in IndexedDB.');
      return;
    }
    setSyncing(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const all = await listOfflineOrders();
      const queue = all.filter((o) => o.syncStatus === 'pending' || o.syncStatus === 'failed');
      let syncedCount = 0;
      let conflictCount = 0;
      let failedCount = 0;

      for (const order of queue) {
        const updated = await syncSingleOrder(order);
        if (updated.syncStatus === 'synced') syncedCount += 1;
        else if (updated.syncStatus === 'conflict') conflictCount += 1;
        else failedCount += 1;
      }

      const refreshed = await listOfflineOrders();
      setOrders(refreshed);

      if (device) {
        const updatedDev: OfflineDeviceState = {
          ...device,
          lastSyncAt: new Date().toISOString(),
        };
        await saveDeviceState(updatedDev);
        setDevice(updatedDev);
      }

      setStatusMessage(
        `Sync finished: ${syncedCount} synced, ${conflictCount} conflict(s), ${failedCount} failed.`,
      );
    } finally {
      setSyncing(false);
    }
  }, [device, syncSingleOrder]);

  // Auto-sync when browser reconnects
  useEffect(() => {
    const onReconnect = () => {
      void handleSyncAll();
    };
    window.addEventListener('online', onReconnect);
    return () => window.removeEventListener('online', onReconnect);
  }, [handleSyncAll]);

  const handleCompleteLocalOrder = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    if (cart.length === 0) {
      setErrorMessage('Add at least one item to the offline cart.');
      return;
    }

    try {
      const dev = device ?? (await getOrCreateDeviceState());
      const localOrder = buildOfflineOrderRecord({
        localId: crypto.randomUUID(),
        deviceKey: dev.deviceKey,
        config,
        orderType,
        customerName,
        paymentMethod,
        paymentReference,
        cartLines: cart.map((c) => ({
          product: c.product,
          variantId: c.variantId,
          variantName: c.variantName,
          unitPrice: c.unitPrice,
          quantity: c.quantity,
        })),
      });

      await saveOfflineOrder(localOrder);
      const updatedOrders = await listOfflineOrders();
      setOrders(updatedOrders);
      setReceiptOrder(localOrder);
      setCart([]);
      setCustomerName('');
      setPaymentReference('');

      if (navigator.onLine) {
        const synced = await syncSingleOrder(localOrder);
        setOrders(await listOfflineOrders());
        setReceiptOrder(synced);
        setStatusMessage(
          synced.syncStatus === 'synced'
            ? `Order saved locally and synced (${synced.serverOrderNumber ?? synced.serverOrderId}).`
            : `Order saved locally. Sync status: ${synced.syncStatus}.`,
        );
      } else {
        setStatusMessage(
          'Offline order saved to IndexedDB outbox. It will survive refresh/restart and sync automatically when online.',
        );
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save offline order.');
    }
  };

  const handleExportRecovery = async () => {
    const dev = device ?? (await getOrCreateDeviceState());
    const snapshot = serializeRecoverySnapshot({
      version: 1,
      exportedAt: new Date().toISOString(),
      device: dev,
      config,
      products,
      orders,
    });
    const blob = new Blob([snapshot], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `restorax-offline-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('Exported local IndexedDB recovery backup.');
  };

  const handleImportRecovery = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseRecoverySnapshot(text);
      await restoreRecoverySnapshot(parsed);
      setDevice(parsed.device);
      if (parsed.config) setConfig(parsed.config);
      if (parsed.products.length > 0) setProducts(parsed.products);
      setOrders(await listOfflineOrders());
      setStatusMessage(`Restored ${parsed.orders.length} local order(s) from recovery backup.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Invalid backup file.');
    } finally {
      event.target.value = '';
    }
  };

  const cartPreview = useMemo(() => {
    if (cart.length === 0) return { subtotal: '0.00', taxTotal: '0.00', grandTotal: '0.00' };
    const preview = buildOfflineOrderRecord({
      localId: 'preview',
      deviceKey: device?.deviceKey ?? 'preview',
      config,
      orderType,
      customerName: '',
      paymentMethod,
      paymentReference: '',
      cartLines: cart.map((c) => ({
        product: c.product,
        variantId: c.variantId,
        variantName: c.variantName,
        unitPrice: c.unitPrice,
        quantity: c.quantity,
      })),
    });
    return {
      subtotal: preview.subtotal,
      taxTotal: preview.taxTotal,
      grandTotal: preview.grandTotal,
    };
  }, [cart, config, device?.deviceKey, orderType, paymentMethod]);

  return (
    <div className="space-y-6">
      {/* Status & Network Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          {isOnline ? (
            <Badge variant="success" className="gap-1.5">
              <Wifi className="h-3.5 w-3.5" /> Online
            </Badge>
          ) : (
            <Badge variant="warning" className="gap-1.5">
              <WifiOff className="h-3.5 w-3.5" /> Offline Mode (Local IndexedDB)
            </Badge>
          )}
          <Badge variant="secondary">
            PWA Service Worker: {swStatus === 'active' ? 'Active' : swStatus}
          </Badge>
          <span className="text-xs text-slate-500">
            Device: <code className="font-mono">{device?.deviceKey ?? 'initializing...'}</code>
          </span>
          <span className="text-xs text-slate-500">
            Last Sync: {device?.lastSyncAt ? new Date(device.lastSyncAt).toLocaleString() : 'Never'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefreshCatalogCache}
            disabled={!isOnline}
          >
            <RefreshCw className="h-4 w-4" /> Cache Catalog ({products.length})
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSyncAll}
            disabled={syncing || !isOnline || pendingOrders.length === 0}
          >
            <Upload className="h-4 w-4" />
            {syncing ? 'Syncing...' : `Sync Outbox (${pendingOrders.length})`}
          </Button>
        </div>
      </div>

      {/* Unsynced Warning + Data Protection Notice */}
      {pendingOrders.length > 0 && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <p className="font-semibold">
              {pendingOrders.length} local order(s) have not yet synced to the server.
            </p>
            <p className="text-xs mt-0.5">
              Do not clear browser site data or delete this browser profile until the outbox reaches 0.
              Export a JSON recovery backup below if connectivity is down for an extended period.
            </p>
          </div>
        </div>
      )}

      {statusMessage && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {/* Main Offline POS Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Cached Product Catalog */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Cached Product Catalog ({config.branchName})</CardTitle>
            <CardDescription>
              Single-computer offline POS. All products below are persisted in IndexedDB for offline checkout.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              placeholder="Search cached products or categories..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {filteredProducts.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                <CloudOff className="mx-auto h-8 w-8 text-slate-300 mb-2" />
                No cached products found. Connect to the internet and click &ldquo;Cache Catalog&rdquo;.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {filteredProducts.map((product) => (
                  <div
                    key={product.id}
                    className="rounded-lg border border-slate-200 p-3 space-y-2 hover:border-orange-300"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm text-slate-900">{product.name}</p>
                        {product.categoryName && (
                          <p className="text-xs text-slate-500">{product.categoryName}</p>
                        )}
                      </div>
                      <span className="text-sm font-bold text-orange-700">
                        {config.currencyCode} {product.sellingPrice}
                      </span>
                    </div>
                    {product.variants.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {product.variants.map((v) => (
                          <Button
                            key={v.id}
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => addToCart(product, v)}
                          >
                            {v.name} ({v.sellingPrice})
                          </Button>
                        ))}
                      </div>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="w-full"
                        onClick={() => addToCart(product)}
                      >
                        <ShoppingBag className="h-3.5 w-3.5" /> Add to Cart
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Local Cart & Manual Payment Recording */}
        <Card>
          <CardHeader>
            <CardTitle>Offline Cart &amp; Payment</CardTitle>
            <CardDescription>
              Offline payments are recorded as <strong>manually verified</strong> (never gateway-verified).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {cart.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">Cart is empty.</p>
            ) : (
              <div className="space-y-2">
                {cart.map((line) => (
                  <div
                    key={line.key}
                    className="flex items-center justify-between gap-2 rounded-md border border-slate-200 p-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">
                        {line.product.name}
                        {line.variantName ? ` (${line.variantName})` : ''}
                      </p>
                      <p className="text-slate-500">
                        {config.currencyCode} {line.unitPrice} × {line.quantity}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => updateQty(line.key, -1)}
                      >
                        -
                      </Button>
                      <span className="w-6 text-center font-semibold">{line.quantity}</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => updateQty(line.key, 1)}
                      >
                        +
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => updateQty(line.key, -line.quantity)}
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-600" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2 border-t border-slate-200 pt-3 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>
                  {config.currencyCode} {cartPreview.subtotal}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tax</span>
                <span>
                  {config.currencyCode} {cartPreview.taxTotal}
                </span>
              </div>
              <div className="flex justify-between font-bold text-slate-900 text-base">
                <span>Grand Total</span>
                <span>
                  {config.currencyCode} {cartPreview.grandTotal}
                </span>
              </div>
            </div>

            <div className="space-y-3 border-t border-slate-200 pt-3">
              <div>
                <Label htmlFor="offline-order-type">Order Type</Label>
                <select
                  id="offline-order-type"
                  className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                  value={orderType}
                  onChange={(e) =>
                    setOrderType(e.target.value as 'counter' | 'takeaway' | 'dine_in')
                  }
                >
                  <option value="counter">Counter</option>
                  <option value="takeaway">Takeaway</option>
                  <option value="dine_in">Dine-in</option>
                </select>
              </div>
              <div>
                <Label htmlFor="offline-customer">Customer Name (Optional)</Label>
                <Input
                  id="offline-customer"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Walk-in customer"
                />
              </div>
              <div>
                <Label htmlFor="offline-payment-method">Manual Payment Method</Label>
                <select
                  id="offline-payment-method"
                  className="mt-1 h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as OfflinePaymentMethod)}
                >
                  <option value="cash">Cash (Manual)</option>
                  <option value="jazzcash">JazzCash (Manual Verification)</option>
                  <option value="easypaisa">Easypaisa (Manual Verification)</option>
                  <option value="card">Card Terminal (Manual Slip)</option>
                  <option value="bank_transfer">Bank Transfer (Manual)</option>
                </select>
              </div>
              <div>
                <Label htmlFor="offline-pay-ref">Manual Reference / Slip # (Optional)</Label>
                <Input
                  id="offline-pay-ref"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="e.g. TXN-12345"
                />
              </div>
              <Button
                type="button"
                className="w-full"
                onClick={handleCompleteLocalOrder}
                disabled={cart.length === 0}
              >
                <CheckCircle2 className="h-4 w-4" /> Complete &amp; Queue Order
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Printable Local Receipt */}
      {receiptOrder && (
        <Card className="border-orange-200 bg-orange-50/30">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">
                Local Receipt — {receiptOrder.serverOrderNumber ?? receiptOrder.localId.slice(0, 8)}
              </CardTitle>
              <CardDescription>
                {config.organizationName} ({config.branchName}) • {new Date(receiptOrder.createdAt).toLocaleString()}
              </CardDescription>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print Receipt
            </Button>
          </CardHeader>
          <CardContent className="space-y-2 text-xs font-mono">
            {receiptOrder.items.map((item, idx) => (
              <div key={idx} className="flex justify-between">
                <span>
                  {item.quantity}x {item.productName}
                  {item.variantName ? ` (${item.variantName})` : ''}
                </span>
                <span>
                  {config.currencyCode} {item.lineTotal}
                </span>
              </div>
            ))}
            <div className="border-t border-slate-300 pt-2 flex justify-between font-bold">
              <span>TOTAL ({receiptOrder.paymentMethod.toUpperCase()} — MANUAL)</span>
              <span>
                {config.currencyCode} {receiptOrder.grandTotal}
              </span>
            </div>
            <p className="text-slate-500 pt-1">{config.receiptFooter}</p>
          </CardContent>
        </Card>
      )}

      {/* Outbox & Sync Queue + Recovery */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Local Outbox &amp; Sync History ({orders.length})</CardTitle>
            <CardDescription>
              Persisted in IndexedDB across browser refresh and restarts. Retries use idempotency keys to prevent duplicates.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {orders.length === 0 ? (
              <p className="text-sm text-slate-500">No local offline orders recorded on this computer yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500">
                      <th className="py-2 pr-3">Local ID</th>
                      <th className="py-2 pr-3">Total</th>
                      <th className="py-2 pr-3">Payment</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Server Ref</th>
                      <th className="py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {orders.map((order) => (
                      <tr key={order.localId}>
                        <td className="py-2 pr-3 font-mono">{order.localId.slice(0, 8)}</td>
                        <td className="py-2 pr-3 font-semibold">
                          {config.currencyCode} {order.grandTotal}
                        </td>
                        <td className="py-2 pr-3 capitalize">
                          {order.paymentMethod.replace('_', ' ')} (manual)
                        </td>
                        <td className="py-2 pr-3">
                          <Badge
                            variant={
                              order.syncStatus === 'synced'
                                ? 'success'
                                : order.syncStatus === 'conflict' || order.syncStatus === 'failed'
                                  ? 'warning'
                                  : 'secondary'
                            }
                          >
                            {order.syncStatus}
                          </Badge>
                          {order.conflictReason && (
                            <p className="text-[11px] text-amber-700 mt-1">{order.conflictReason}</p>
                          )}
                          {order.lastError && (
                            <p className="text-[11px] text-red-600 mt-1">{order.lastError}</p>
                          )}
                        </td>
                        <td className="py-2 pr-3 font-mono">
                          {order.serverOrderNumber ?? order.serverOrderId?.slice(0, 8) ?? '—'}
                        </td>
                        <td className="py-2">
                          {(order.syncStatus === 'pending' || order.syncStatus === 'failed') && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={!isOnline || syncing}
                              onClick={async () => {
                                setSyncing(true);
                                await syncSingleOrder(order);
                                setOrders(await listOfflineOrders());
                                setSyncing(false);
                              }}
                            >
                              Retry
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Local Data Recovery &amp; Warnings</CardTitle>
            <CardDescription>
              Browser IndexedDB is local to this computer and browser profile.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs text-slate-600">
            <p>
              <strong>Important:</strong> IndexedDB is not a replacement for server synchronization or
              external backups. Clearing browser storage, reinstalling the browser, or hardware failure
              will permanently erase unsynced orders unless exported.
            </p>
            <div className="flex flex-col gap-2">
              <Button type="button" variant="outline" size="sm" onClick={handleExportRecovery}>
                <Download className="h-4 w-4" /> Export Local Backup (.json)
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={handleImportRecovery}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" /> Restore Backup (.json)
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
