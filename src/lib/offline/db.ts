import { z } from 'zod';
import { calculateOrderTotals, resolveItemTaxRule } from '@/lib/pricing/engine';

export interface CachedCatalogProduct {
  id: string;
  name: string;
  sellingPrice: string;
  taxExempt: boolean;
  taxRateOverride: string | null;
  taxInclusive: boolean | null;
  categoryName: string | null;
  variants: Array<{
    id: string;
    name: string;
    sellingPrice: string;
  }>;
}

export interface CachedRestaurantConfig {
  organizationId: string;
  organizationName: string;
  branchId: string;
  branchName: string;
  currencyCode: string;
  taxEnabled: boolean;
  defaultTaxRate: string;
  taxInclusive: boolean;
  receiptFooter: string;
  cachedAt: string;
}

export interface OfflineOrderItem {
  productId: string;
  productName: string;
  variantId: string | null;
  variantName: string | null;
  unitPrice: string;
  quantity: number;
  taxRate: string;
  lineTotal: string;
}

export type OfflinePaymentMethod =
  | 'cash'
  | 'card'
  | 'bank_transfer'
  | 'jazzcash'
  | 'easypaisa';

export type OfflineSyncStatus = 'pending' | 'synced' | 'conflict' | 'failed';

export interface OfflineOrderRecord {
  localId: string;
  idempotencyKey: string;
  deviceKey: string;
  organizationId: string;
  branchId: string;
  orderType: 'takeaway' | 'dine_in' | 'counter';
  customerName: string;
  items: OfflineOrderItem[];
  subtotal: string;
  taxTotal: string;
  grandTotal: string;
  paymentMethod: OfflinePaymentMethod;
  paymentVerificationMode: 'manual';
  paymentReference: string;
  createdAt: string;
  syncStatus: OfflineSyncStatus;
  attempts: number;
  lastAttemptAt: string | null;
  serverOrderId: string | null;
  serverOrderNumber: string | null;
  conflictReason: string | null;
  lastError: string | null;
}

export interface OfflineDeviceState {
  deviceKey: string;
  deviceName: string;
  lastSyncAt: string | null;
  lastCatalogSyncAt: string | null;
}

export interface OfflineRecoverySnapshot {
  version: 1;
  exportedAt: string;
  device: OfflineDeviceState;
  config: CachedRestaurantConfig | null;
  products: CachedCatalogProduct[];
  orders: OfflineOrderRecord[];
}

export const offlineSyncPayloadSchema = z.object({
  localId: z.string().min(4).max(120),
  idempotencyKey: z.string().min(8).max(160),
  deviceKey: z.string().min(4).max(120),
  deviceName: z.string().min(2).max(120).default('Primary POS Computer'),
  orderType: z.enum(['takeaway', 'dine_in', 'counter']).default('counter'),
  customerName: z.string().max(120).optional().default(''),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        variantId: z.string().uuid().nullable().optional(),
        quantity: z.number().int().min(1).max(999),
      }),
    )
    .min(1),
  clientGrandTotal: z.string().min(1),
  paymentMethod: z.enum(['cash', 'card', 'bank_transfer', 'jazzcash', 'easypaisa']),
  paymentVerificationMode: z.literal('manual'),
  paymentReference: z.string().max(120).optional().default(''),
  createdAt: z.string().min(10),
});

export type OfflineSyncPayload = z.infer<typeof offlineSyncPayloadSchema>;

/**
 * Pure helper: builds an offline order snapshot using the same decimal-safe
 * BigInt pricing engine used on the server.
 */
export function buildOfflineOrderRecord(input: {
  localId: string;
  deviceKey: string;
  config: CachedRestaurantConfig;
  orderType: 'takeaway' | 'dine_in' | 'counter';
  customerName: string;
  paymentMethod: OfflinePaymentMethod;
  paymentReference: string;
  cartLines: Array<{
    product: CachedCatalogProduct;
    variantId: string | null;
    variantName: string | null;
    unitPrice: string;
    quantity: number;
  }>;
}): OfflineOrderRecord {
  const pricing = calculateOrderTotals({
    items: input.cartLines.map((line) => ({
      productId: line.product.id,
      productName: line.product.name,
      pricingMethod: 'fixed',
      baseUnitPrice: line.unitPrice,
      variantId: line.variantId,
      variantName: line.variantName,
      variantPrice: line.variantId ? line.unitPrice : null,
      quantity: line.quantity,
      selectedModifiers: [],
      itemDiscount: { type: 'none' },
      taxRule: resolveItemTaxRule({
        taxEnabled: input.config.taxEnabled,
        productTaxExempt: line.product.taxExempt,
        productTaxRateOverride: line.product.taxRateOverride,
        productTaxInclusive: line.product.taxInclusive,
        orgDefaultTaxRate: input.config.defaultTaxRate,
        orgDefaultTaxInclusive: input.config.taxInclusive,
      }),
    })),
    orderDiscount: { type: 'none' },
  });

  return {
    localId: input.localId,
    idempotencyKey: `offline-${input.deviceKey}-${input.localId}`,
    deviceKey: input.deviceKey,
    organizationId: input.config.organizationId,
    branchId: input.config.branchId,
    orderType: input.orderType,
    customerName: input.customerName.trim(),
    items: pricing.items.map((line) => ({
      productId: line.productId,
      productName: line.productName,
      variantId: line.variantId,
      variantName: line.variantName,
      unitPrice: line.unitPrice,
      quantity: Number(line.quantity),
      taxRate: line.taxRatePercent,
      lineTotal: line.lineTotal,
    })),
    subtotal: pricing.itemsSubtotal,
    taxTotal: pricing.taxTotal,
    grandTotal: pricing.grandTotal,
    paymentMethod: input.paymentMethod,
    paymentVerificationMode: 'manual',
    paymentReference: input.paymentReference.trim(),
    createdAt: new Date().toISOString(),
    syncStatus: 'pending',
    attempts: 0,
    lastAttemptAt: null,
    serverOrderId: null,
    serverOrderNumber: null,
    conflictReason: null,
    lastError: null,
  };
}

export function serializeRecoverySnapshot(snapshot: OfflineRecoverySnapshot): string {
  return JSON.stringify(snapshot, null, 2);
}

export function parseRecoverySnapshot(raw: string): OfflineRecoverySnapshot {
  const parsed = JSON.parse(raw) as Partial<OfflineRecoverySnapshot>;
  if (parsed.version !== 1 || !parsed.device || !Array.isArray(parsed.orders)) {
    throw new Error('Invalid RestoraX offline recovery snapshot format.');
  }
  return {
    version: 1,
    exportedAt: parsed.exportedAt ?? new Date().toISOString(),
    device: parsed.device,
    config: parsed.config ?? null,
    products: Array.isArray(parsed.products) ? parsed.products : [],
    orders: parsed.orders,
  };
}

// ---------------------------------------------------------------------------
// Browser IndexedDB Storage Layer (zero external dependencies)
// ---------------------------------------------------------------------------

const DB_NAME = 'restorax_offline_pos_v1';
const DB_VERSION = 1;
const STORE_META = 'meta';
const STORE_PRODUCTS = 'products';
const STORE_ORDERS = 'orders';

function openOfflineDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is unavailable in this environment.'));
  }

  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
      if (!db.objectStoreNames.contains(STORE_PRODUCTS)) {
        db.createObjectStore(STORE_PRODUCTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ORDERS)) {
        const orderStore = db.createObjectStore(STORE_ORDERS, { keyPath: 'localId' });
        orderStore.createIndex('syncStatus', 'syncStatus', { unique: false });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB.'));
  });
}

async function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = fn(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB operation failed.'));
    tx.oncomplete = () => db.close();
  });
}

export async function getOrCreateDeviceState(): Promise<OfflineDeviceState> {
  const existing = await runTx<OfflineDeviceState | undefined>(STORE_META, 'readonly', (s) =>
    s.get('device'),
  );
  if (existing) return existing;

  const created: OfflineDeviceState = {
    deviceKey: `pos-${crypto.randomUUID().slice(0, 12)}`,
    deviceName: 'Primary POS Computer',
    lastSyncAt: null,
    lastCatalogSyncAt: null,
  };
  await runTx(STORE_META, 'readwrite', (s) => s.put(created, 'device'));
  return created;
}

export async function saveDeviceState(state: OfflineDeviceState): Promise<void> {
  await runTx(STORE_META, 'readwrite', (s) => s.put(state, 'device'));
}

export async function saveCatalogCache(
  config: CachedRestaurantConfig,
  products: CachedCatalogProduct[],
): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_PRODUCTS], 'readwrite');
    tx.objectStore(STORE_META).put(config, 'config');
    const prodStore = tx.objectStore(STORE_PRODUCTS);
    prodStore.clear();
    for (const p of products) {
      prodStore.put(p);
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to cache catalog.'));
    };
  });
}

export async function loadCatalogCache(): Promise<{
  config: CachedRestaurantConfig | null;
  products: CachedCatalogProduct[];
}> {
  const config =
    (await runTx<CachedRestaurantConfig | undefined>(STORE_META, 'readonly', (s) =>
      s.get('config'),
    )) ?? null;
  const products = await runTx<CachedCatalogProduct[]>(STORE_PRODUCTS, 'readonly', (s) =>
    s.getAll(),
  );
  return { config, products };
}

export async function saveOfflineOrder(order: OfflineOrderRecord): Promise<void> {
  await runTx(STORE_ORDERS, 'readwrite', (s) => s.put(order));
}

export async function listOfflineOrders(): Promise<OfflineOrderRecord[]> {
  const rows = await runTx<OfflineOrderRecord[]>(STORE_ORDERS, 'readonly', (s) => s.getAll());
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function restoreRecoverySnapshot(snapshot: OfflineRecoverySnapshot): Promise<void> {
  await saveDeviceState(snapshot.device);
  if (snapshot.config) {
    await saveCatalogCache(snapshot.config, snapshot.products);
  }
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_ORDERS, 'readwrite');
    const store = tx.objectStore(STORE_ORDERS);
    for (const order of snapshot.orders) {
      store.put(order);
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to restore orders.'));
    };
  });
}
