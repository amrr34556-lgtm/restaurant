'use client';

import { useActionState } from 'react';
import { ImageIcon, Loader2, Save, Trash2, Upload } from 'lucide-react';
import {
  createProductAction,
  deleteProductAction,
  updateProductAction,
  uploadProductImageAction,
  type CatalogActionState,
} from '@/app/(dashboard)/dashboard/catalog/actions';
import type { BranchRecord } from '@/lib/auth/types';
import type { CategoryRecord, ProductRecord } from '@/lib/catalog/types';
import {
  PREPARATION_STATION_OPTIONS,
  PRODUCT_TYPE_OPTIONS,
} from '@/lib/validation/catalog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert } from '@/components/ui/alert';

const initialState: CatalogActionState = {};

export function ProductForm({
  mode,
  product,
  categories,
  branches,
  availableBranchIds,
  currencySymbol,
  canManage,
}: {
  mode: 'create' | 'edit';
  product?: ProductRecord;
  categories: CategoryRecord[];
  branches: BranchRecord[];
  availableBranchIds: string[];
  currencySymbol: string;
  canManage: boolean;
}) {
  const boundAction =
    mode === 'edit' && product
      ? updateProductAction.bind(null, product.id)
      : createProductAction;

  const [state, formAction, isPending] = useActionState(boundAction, initialState);

  const boundImageAction =
    mode === 'edit' && product
      ? uploadProductImageAction.bind(null, product.id)
      : async () => ({ error: 'Save product first.' });

  const [imgState, imgFormAction, imgPending] = useActionState(
    boundImageAction,
    initialState,
  );

  const defaultTaxInclusive =
    product?.tax_inclusive === null || product?.tax_inclusive === undefined
      ? 'inherit'
      : product.tax_inclusive
        ? 'inclusive'
        : 'exclusive';

  return (
    <div className="space-y-6">
      {mode === 'edit' && product && (
        <Card>
          <CardHeader>
            <CardTitle>Product Image</CardTitle>
            <CardDescription>
              PNG, JPEG, or WebP up to 3 MB stored in Supabase Storage.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={imgFormAction} className="space-y-4">
              {imgState.error && <Alert variant="error">{imgState.error}</Alert>}
              {imgState.success && <Alert variant="success">{imgState.success}</Alert>}

              <div className="flex flex-wrap items-center gap-4">
                <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  {product.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={product.image_url}
                      alt={product.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="h-6 w-6 text-slate-400" />
                  )}
                </div>

                <div className="flex-1 min-w-[220px] space-y-1.5">
                  <Label htmlFor="editProductImage">Upload New Image</Label>
                  <Input
                    id="editProductImage"
                    name="image"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={!canManage || imgPending}
                    required
                  />
                </div>
              </div>

              {canManage && (
                <Button type="submit" variant="outline" disabled={imgPending}>
                  {imgPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  Update Image
                </Button>
              )}
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{mode === 'create' ? 'Product Details' : `Edit ${product?.name}`}</CardTitle>
          <CardDescription>
            Configure pricing, tax rules, kitchen preparation station, and branch availability.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={formAction} className="space-y-5">
            {state.error && <Alert variant="error">{state.error}</Alert>}
            {state.success && <Alert variant="success">{state.success}</Alert>}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="name">Product Name *</Label>
                <Input
                  id="name"
                  name="name"
                  defaultValue={product?.name ?? ''}
                  placeholder="Chicken Tikka Burger"
                  disabled={!canManage || isPending}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="categoryId">Category</Label>
                <select
                  id="categoryId"
                  name="categoryId"
                  defaultValue={product?.category_id ?? ''}
                  disabled={!canManage || isPending}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Uncategorized</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="description">Description</Label>
              <Input
                id="description"
                name="description"
                defaultValue={product?.description ?? ''}
                placeholder="Char-grilled chicken breast with garlic mayo and fries"
                disabled={!canManage || isPending}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="sellingPrice">Selling Price ({currencySymbol}) *</Label>
                <Input
                  id="sellingPrice"
                  name="sellingPrice"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={product?.selling_price ?? '0.00'}
                  disabled={!canManage || isPending}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="costPrice">Cost Price ({currencySymbol})</Label>
                <Input
                  id="costPrice"
                  name="costPrice"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={product?.cost_price ?? '0.00'}
                  disabled={!canManage || isPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sku">SKU</Label>
                <Input
                  id="sku"
                  name="sku"
                  defaultValue={product?.sku ?? ''}
                  placeholder="BRG-001"
                  disabled={!canManage || isPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="barcode">Barcode</Label>
                <Input
                  id="barcode"
                  name="barcode"
                  defaultValue={product?.barcode ?? ''}
                  placeholder="8961234567890"
                  disabled={!canManage || isPending}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="productType">Product Type</Label>
                <select
                  id="productType"
                  name="productType"
                  defaultValue={product?.product_type ?? 'standard'}
                  disabled={!canManage || isPending}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {PRODUCT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="preparationStation">Preparation Station</Label>
                <select
                  id="preparationStation"
                  name="preparationStation"
                  defaultValue={product?.preparation_station ?? 'main_kitchen'}
                  disabled={!canManage || isPending}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {PREPARATION_STATION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="taxInclusive">Tax Pricing Mode</Label>
                <select
                  id="taxInclusive"
                  name="taxInclusive"
                  defaultValue={defaultTaxInclusive}
                  disabled={!canManage || isPending}
                  className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="inherit">Inherit Organization Default</option>
                  <option value="exclusive">Exclusive (Added at checkout)</option>
                  <option value="inclusive">Inclusive (Included in price)</option>
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="taxRateOverride">Tax Rate Override (%)</Label>
                <Input
                  id="taxRateOverride"
                  name="taxRateOverride"
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  defaultValue={product?.tax_rate_override ?? ''}
                  placeholder="Leave blank for default"
                  disabled={!canManage || isPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="scheduleStart">Available From (Optional)</Label>
                <Input
                  id="scheduleStart"
                  name="scheduleStart"
                  type="time"
                  defaultValue={product?.availability_schedule?.start ?? ''}
                  disabled={!canManage || isPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="scheduleEnd">Available Until (Optional)</Label>
                <Input
                  id="scheduleEnd"
                  name="scheduleEnd"
                  type="time"
                  defaultValue={product?.availability_schedule?.end ?? ''}
                  disabled={!canManage || isPending}
                />
              </div>
            </div>

            {mode === 'create' && (
              <div className="space-y-1.5">
                <Label htmlFor="image">Product Image (Optional, PNG/JPEG/WebP ≤ 3 MB)</Label>
                <Input
                  id="image"
                  name="image"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={!canManage || isPending}
                />
              </div>
            )}

            <div className="flex flex-wrap gap-6 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="taxExempt"
                  defaultChecked={product?.tax_exempt ?? false}
                  disabled={!canManage || isPending}
                  className="h-4 w-4 accent-orange-600"
                />
                Tax Exempt
              </label>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="trackInventory"
                  defaultChecked={product?.track_inventory ?? false}
                  disabled={!canManage || isPending}
                  className="h-4 w-4 accent-orange-600"
                />
                Track Inventory
              </label>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="isAvailable"
                  defaultChecked={product?.is_available ?? true}
                  disabled={!canManage || isPending}
                  className="h-4 w-4 accent-orange-600"
                />
                Available for Sale
              </label>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="isOutOfStock"
                  defaultChecked={product?.is_out_of_stock ?? false}
                  disabled={!canManage || isPending}
                  className="h-4 w-4 accent-orange-600"
                />
                Out of Stock
              </label>

              {mode === 'edit' && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="isActive"
                    defaultChecked={product?.is_active ?? true}
                    disabled={!canManage || isPending}
                    className="h-4 w-4 accent-orange-600"
                  />
                  Active
                </label>
              )}
            </div>

            {branches.length > 0 && (
              <div className="space-y-2">
                <Label>Branch Availability</Label>
                <div className="flex flex-wrap gap-3">
                  {branches.map((branch) => (
                    <label
                      key={branch.id}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        name="branchIds"
                        value={branch.id}
                        defaultChecked={
                          mode === 'create'
                            ? true
                            : availableBranchIds.includes(branch.id)
                        }
                        disabled={!canManage || isPending}
                        className="h-4 w-4 accent-orange-600"
                      />
                      {branch.name} ({branch.code})
                    </label>
                  ))}
                </div>
              </div>
            )}

            {canManage && (
              <div className="flex items-center justify-between pt-2">
                <Button type="submit" disabled={isPending}>
                  {isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  {mode === 'create' ? 'Create Product' : 'Save Changes'}
                </Button>
              </div>
            )}
          </form>

          {mode === 'edit' && product && canManage && (
            <form
              action={deleteProductAction.bind(null, product.id)}
              className="mt-6 border-t border-slate-200 pt-4"
            >
              <Button type="submit" variant="destructive" size="sm">
                <Trash2 className="h-4 w-4" />
                Delete Product
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
