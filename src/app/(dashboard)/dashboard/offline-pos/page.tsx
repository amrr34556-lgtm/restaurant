import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { OfflinePosClient } from '@/components/offline/offline-pos-client';
import type { CachedCatalogProduct, CachedRestaurantConfig } from '@/lib/offline/db';

export const metadata = {
  title: 'Offline POS',
};

export default async function OfflinePosPage() {
  const tenant = await requireTenantContext();
  const supabase = await createClient();
  const orgId = tenant.organization.id;
  const branch = tenant.activeBranch;

  const [productsRes, variantsRes, categoriesRes] = await Promise.all([
    supabase
      .from('products')
      .select(
        'id, name, selling_price, tax_exempt, tax_rate_override, tax_inclusive, category_id, is_active, is_available, is_out_of_stock',
      )
      .eq('organization_id', orgId)
      .eq('is_active', true)
      .eq('is_available', true)
      .eq('is_out_of_stock', false)
      .order('name', { ascending: true }),
    supabase
      .from('product_variants')
      .select('id, product_id, name, selling_price, is_active, is_available')
      .eq('organization_id', orgId)
      .eq('is_active', true)
      .eq('is_available', true),
    supabase
      .from('categories')
      .select('id, name')
      .eq('organization_id', orgId),
  ]);

  const catMap = new Map((categoriesRes.data ?? []).map((c) => [c.id, c.name]));
  const variantsByProduct = new Map<
    string,
    Array<{ id: string; name: string; sellingPrice: string }>
  >();

  for (const v of variantsRes.data ?? []) {
    const list = variantsByProduct.get(v.product_id) ?? [];
    list.push({
      id: v.id,
      name: v.name,
      sellingPrice: String(v.selling_price),
    });
    variantsByProduct.set(v.product_id, list);
  }

  const serverProducts: CachedCatalogProduct[] = (productsRes.data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    sellingPrice: String(p.selling_price),
    taxExempt: Boolean(p.tax_exempt),
    taxRateOverride: p.tax_rate_override ? String(p.tax_rate_override) : null,
    taxInclusive: p.tax_inclusive,
    categoryName: p.category_id ? (catMap.get(p.category_id) ?? null) : null,
    variants: variantsByProduct.get(p.id) ?? [],
  }));

  const serverConfig: CachedRestaurantConfig = {
    organizationId: orgId,
    organizationName: tenant.organization.name,
    branchId: branch?.id ?? '',
    branchName: branch?.name ?? 'Default Branch',
    currencyCode: tenant.settings?.currency_code ?? 'PKR',
    taxEnabled: tenant.settings?.tax_enabled ?? true,
    defaultTaxRate: String(tenant.settings?.default_tax_rate ?? '0.0000'),
    taxInclusive: Boolean(tenant.settings?.tax_inclusive),
    receiptFooter: tenant.settings?.receipt_footer ?? 'Thank you for dining with us!',
    cachedAt: new Date().toISOString(),
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Offline-First Single-Computer POS
        </h1>
        <p className="text-sm text-slate-500">
          Installable PWA with IndexedDB catalog caching, durable local outbox, idempotent server sync, and JSON recovery backup.
        </p>
      </div>

      <OfflinePosClient serverConfig={serverConfig} serverProducts={serverProducts} />
    </div>
  );
}
