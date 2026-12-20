'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ImageIcon,
  Package,
  Plus,
  Search,
} from 'lucide-react';
import { toggleProductOutOfStockAction } from '@/app/(dashboard)/dashboard/catalog/actions';
import type { CategoryRecord, ProductRecord } from '@/lib/catalog/types';
import { formatMoney, PRODUCT_TYPE_OPTIONS } from '@/lib/validation/catalog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';

export function ProductList({
  products,
  categories,
  currencySymbol,
  canManage,
}: {
  products: ProductRecord[];
  categories: CategoryRecord[];
  currencySymbol: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (q) {
        const matches =
          p.name.toLowerCase().includes(q) ||
          (p.sku ?? '').toLowerCase().includes(q) ||
          (p.barcode ?? '').toLowerCase().includes(q);
        if (!matches) return false;
      }
      if (categoryFilter !== 'all' && p.category_id !== categoryFilter) {
        return false;
      }
      if (typeFilter !== 'all' && p.product_type !== typeFilter) {
        return false;
      }
      if (statusFilter === 'available' && (!p.is_available || p.is_out_of_stock || !p.is_active)) {
        return false;
      }
      if (statusFilter === 'out_of_stock' && !p.is_out_of_stock) {
        return false;
      }
      if (statusFilter === 'inactive' && p.is_active) {
        return false;
      }
      return true;
    });
  }, [products, query, categoryFilter, typeFilter, statusFilter]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, SKU, barcode…"
            className="pl-9"
          />
        </div>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
        >
          <option value="all">All Categories</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by product type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
        >
          <option value="all">All Product Types</option>
          {PRODUCT_TYPE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by availability"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="available">Available</option>
          <option value="out_of_stock">Out of Stock</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Package className="h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-base font-semibold text-slate-900">
              {products.length === 0 ? 'No products yet' : 'No matching products'}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {products.length === 0
                ? 'Add your first menu item or ingredient to start building your catalog.'
                : 'Try adjusting your search query or filters.'}
            </p>
            {canManage && products.length === 0 && (
              <Link href="/dashboard/catalog/new" className="mt-4">
                <Button>
                  <Plus className="h-4 w-4" />
                  Add First Product
                </Button>
              </Link>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Type / Station</th>
                <th className="px-4 py-3 text-right">Price</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((product) => (
                <tr key={product.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                        {product.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={product.image_url}
                            alt={product.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="h-4 w-4 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <Link
                          href={`/dashboard/catalog/${product.id}`}
                          className="font-medium text-slate-900 hover:text-orange-600"
                        >
                          {product.name}
                        </Link>
                        {(product.sku || product.barcode) && (
                          <p className="text-xs text-slate-500 font-mono">
                            {[product.sku && `SKU: ${product.sku}`, product.barcode && `BC: ${product.barcode}`]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {product.category_id ? categoryMap.get(product.category_id) ?? '—' : 'Uncategorized'}
                  </td>
                  <td className="px-4 py-3">
                    <p className="capitalize text-slate-800">
                      {product.product_type.replace('_', ' ')}
                    </p>
                    <p className="text-xs capitalize text-slate-500">
                      {product.preparation_station.replace('_', ' ')}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-medium text-slate-900">
                    {formatMoney(product.selling_price, currencySymbol)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {!product.is_active ? (
                        <Badge variant="secondary">Inactive</Badge>
                      ) : product.is_out_of_stock ? (
                        <Badge variant="warning">Out of Stock</Badge>
                      ) : product.is_available ? (
                        <Badge variant="success">Available</Badge>
                      ) : (
                        <Badge variant="secondary">Unavailable</Badge>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {canManage && product.is_active && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isPending}
                          onClick={() => {
                            startTransition(async () => {
                              await toggleProductOutOfStockAction(
                                product.id,
                                !product.is_out_of_stock,
                              );
                              router.refresh();
                            });
                          }}
                        >
                          {product.is_out_of_stock ? 'Mark In Stock' : 'Mark OOS'}
                        </Button>
                      )}
                      <Link href={`/dashboard/catalog/${product.id}`}>
                        <Button variant="outline" size="sm">
                          {canManage ? 'Edit' : 'View'}
                        </Button>
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
