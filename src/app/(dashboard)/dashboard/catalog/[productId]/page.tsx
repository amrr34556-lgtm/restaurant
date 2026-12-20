import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import type {
  CategoryRecord,
  ProductBranchAvailabilityRecord,
  ProductRecord,
} from '@/lib/catalog/types';
import { Button } from '@/components/ui/button';
import { ProductForm } from '@/components/catalog/product-form';

export const metadata: Metadata = {
  title: 'Product Details',
};

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ productId: string }>;
}) {
  const { productId } = await params;
  const tenant = await requireTenantContext();
  const canManage = hasPermission(
    { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
    'catalog.manage',
  );

  const supabase = await createClient();
  const [productRes, categoriesRes, branchAvailRes] = await Promise.all([
    supabase
      .from('products')
      .select(
        'id, organization_id, category_id, name, slug, description, sku, barcode, image_url, cost_price, selling_price, tax_exempt, tax_rate_override, tax_inclusive, preparation_station, product_type, track_inventory, is_available, is_out_of_stock, is_active, availability_schedule, created_at',
      )
      .eq('id', productId)
      .eq('organization_id', tenant.organization.id)
      .maybeSingle<ProductRecord>(),
    supabase
      .from('categories')
      .select('id, organization_id, name, slug, description, image_url, sort_order, is_active, created_at')
      .eq('organization_id', tenant.organization.id)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true })
      .returns<CategoryRecord[]>(),
    supabase
      .from('product_branch_availability')
      .select('product_id, branch_id, is_available, is_out_of_stock, price_override')
      .eq('product_id', productId)
      .eq('organization_id', tenant.organization.id)
      .returns<ProductBranchAvailabilityRecord[]>(),
  ]);

  if (!productRes.data) {
    notFound();
  }

  const availableBranchIds = (branchAvailRes.data ?? [])
    .filter((row) => row.is_available)
    .map((row) => row.branch_id);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/dashboard/catalog">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Back to Catalog
          </Button>
        </Link>
      </div>

      <ProductForm
        mode="edit"
        product={productRes.data}
        categories={categoriesRes.data ?? []}
        branches={tenant.branches}
        availableBranchIds={availableBranchIds}
        currencySymbol={tenant.settings?.currency_symbol ?? 'Rs'}
        canManage={canManage}
      />
    </div>
  );
}
