import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import type {
  CategoryRecord,
  MenuBranchAvailabilityRecord,
  MenuCategoryRecord,
  MenuRecord,
} from '@/lib/catalog/types';
import { Button } from '@/components/ui/button';
import { MenusManager } from '@/components/catalog/menus-manager';

export const metadata: Metadata = {
  title: 'Menus',
};

export default async function MenusPage() {
  const tenant = await requireTenantContext();
  const canManage = hasPermission(
    { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
    'catalog.manage',
  );

  const supabase = await createClient();
  const [menusRes, catsRes, menuCatsRes, menuBranchesRes] = await Promise.all([
    supabase
      .from('menus')
      .select('id, organization_id, name, description, is_active, availability_schedule, created_at')
      .eq('organization_id', tenant.organization.id)
      .order('name', { ascending: true })
      .returns<MenuRecord[]>(),
    supabase
      .from('categories')
      .select('id, organization_id, name, slug, description, image_url, sort_order, is_active, created_at')
      .eq('organization_id', tenant.organization.id)
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .returns<CategoryRecord[]>(),
    supabase
      .from('menu_categories')
      .select('menu_id, category_id, sort_order')
      .eq('organization_id', tenant.organization.id)
      .returns<MenuCategoryRecord[]>(),
    supabase
      .from('menu_branch_availability')
      .select('menu_id, branch_id, is_available')
      .eq('organization_id', tenant.organization.id)
      .returns<MenuBranchAvailabilityRecord[]>(),
  ]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link href="/dashboard/catalog">
          <Button variant="ghost" size="sm" className="mb-2 -ml-3">
            <ArrowLeft className="h-4 w-4" />
            Back to Catalog
          </Button>
        </Link>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Menus</h1>
        <p className="text-sm text-slate-600">
          Organize categories into branch-scoped and scheduled menus.
        </p>
      </div>

      <MenusManager
        menus={menusRes.data ?? []}
        categories={catsRes.data ?? []}
        branches={tenant.branches}
        menuCategories={menuCatsRes.data ?? []}
        menuBranches={menuBranchesRes.data ?? []}
        canManage={canManage}
      />
    </div>
  );
}
