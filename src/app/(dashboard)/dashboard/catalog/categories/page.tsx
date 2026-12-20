import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import type {
  CategoryBranchAvailabilityRecord,
  CategoryRecord,
} from '@/lib/catalog/types';
import { Button } from '@/components/ui/button';
import { CategoriesManager } from '@/components/catalog/categories-manager';

export const metadata: Metadata = {
  title: 'Categories',
};

export default async function CategoriesPage() {
  const tenant = await requireTenantContext();
  const canManage = hasPermission(
    { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
    'catalog.manage',
  );

  const supabase = await createClient();
  const [catRes, availRes] = await Promise.all([
    supabase
      .from('categories')
      .select('id, organization_id, name, slug, description, image_url, sort_order, is_active, created_at')
      .eq('organization_id', tenant.organization.id)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true })
      .returns<CategoryRecord[]>(),
    supabase
      .from('category_branch_availability')
      .select('category_id, branch_id, is_available')
      .eq('organization_id', tenant.organization.id)
      .returns<CategoryBranchAvailabilityRecord[]>(),
  ]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <Link href="/dashboard/catalog">
            <Button variant="ghost" size="sm" className="mb-2 -ml-3">
              <ArrowLeft className="h-4 w-4" />
              Back to Catalog
            </Button>
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Categories
          </h1>
          <p className="text-sm text-slate-600">
            Create, sort, and configure branch availability for product categories.
          </p>
        </div>
      </div>

      <CategoriesManager
        categories={catRes.data ?? []}
        branches={tenant.branches}
        availability={availRes.data ?? []}
        canManage={canManage}
      />
    </div>
  );
}
