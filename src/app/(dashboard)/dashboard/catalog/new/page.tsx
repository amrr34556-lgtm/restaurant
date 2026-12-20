import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import type { CategoryRecord } from '@/lib/catalog/types';
import { Button } from '@/components/ui/button';
import { ProductForm } from '@/components/catalog/product-form';

export const metadata: Metadata = {
  title: 'Add Product',
};

export default async function NewProductPage() {
  const tenant = await requireTenantContext();
  const canManage = hasPermission(
    { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
    'catalog.manage',
  );

  const supabase = await createClient();
  const { data: categories } = await supabase
    .from('categories')
    .select('id, organization_id, name, slug, description, image_url, sort_order, is_active, created_at')
    .eq('organization_id', tenant.organization.id)
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true })
    .returns<CategoryRecord[]>();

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
        mode="create"
        categories={categories ?? []}
        branches={tenant.branches}
        availableBranchIds={tenant.branches.map((b) => b.id)}
        currencySymbol={tenant.settings?.currency_symbol ?? 'Rs'}
        canManage={canManage}
      />
    </div>
  );
}
