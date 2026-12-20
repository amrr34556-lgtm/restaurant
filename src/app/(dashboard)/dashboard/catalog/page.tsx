import type { Metadata } from 'next';
import Link from 'next/link';
import { FolderTree, Plus, Utensils } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import type { CategoryRecord, ProductRecord } from '@/lib/catalog/types';
import { Button } from '@/components/ui/button';
import { ProductList } from '@/components/catalog/product-list';

export const metadata: Metadata = {
  title: 'Product Catalog',
};

export default async function CatalogPage() {
  const tenant = await requireTenantContext();
  const canManage = hasPermission(
    { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
    'catalog.manage',
  );

  const supabase = await createClient();
  const [productsRes, categoriesRes] = await Promise.all([
    supabase
      .from('products')
      .select(
        'id, organization_id, category_id, name, slug, description, sku, barcode, image_url, cost_price, selling_price, tax_exempt, tax_rate_override, tax_inclusive, preparation_station, product_type, track_inventory, is_available, is_out_of_stock, is_active, availability_schedule, created_at',
      )
      .eq('organization_id', tenant.organization.id)
      .order('name', { ascending: true })
      .returns<ProductRecord[]>(),
    supabase
      .from('categories')
      .select('id, organization_id, name, slug, description, image_url, sort_order, is_active, created_at')
      .eq('organization_id', tenant.organization.id)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true })
      .returns<CategoryRecord[]>(),
  ]);

  const products = productsRes.data ?? [];
  const categories = categoriesRes.data ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Product Catalog
          </h1>
          <p className="text-sm text-slate-600">
            Manage menu items, pricing, kitchen stations, and availability across branches.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/dashboard/catalog/categories">
            <Button variant="outline" size="sm">
              <FolderTree className="h-4 w-4" />
              Categories ({categories.length})
            </Button>
          </Link>
          <Link href="/dashboard/catalog/menus">
            <Button variant="outline" size="sm">
              <Utensils className="h-4 w-4" />
              Menus
            </Button>
          </Link>
          {canManage && (
            <Link href="/dashboard/catalog/new">
              <Button size="sm">
                <Plus className="h-4 w-4" />
                Add Product
              </Button>
            </Link>
          )}
        </div>
      </div>

      <ProductList
        products={products}
        categories={categories}
        currencySymbol={tenant.settings?.currency_symbol ?? 'Rs'}
        canManage={canManage}
      />
    </div>
  );
}
