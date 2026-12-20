'use client';

import { useActionState, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Layers, Link2, Loader2, Percent, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import {
  attachModifierGroupToProductAction,
  createModifierAction,
  createModifierGroupAction,
  createTaxCategoryAction,
  createTaxRateAction,
  createVariantAction,
  deleteModifierAction,
  deleteModifierGroupAction,
  deleteTaxCategoryAction,
  deleteTaxRateAction,
  deleteVariantAction,
  detachModifierGroupFromProductAction,
  type PricingActionState,
} from '@/app/(dashboard)/dashboard/pricing/actions';
import type { BranchRecord } from '@/lib/auth/types';
import { formatMoney } from '@/lib/validation/catalog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

export interface TaxCategoryRow {
  id: string;
  name: string;
  code: string;
  description: string | null;
  is_default: boolean;
}

export interface TaxRateRow {
  id: string;
  tax_category_id: string;
  branch_id: string | null;
  name: string;
  rate: string;
  is_inclusive: boolean;
  is_active: boolean;
}

export interface ProductLiteRow {
  id: string;
  name: string;
  selling_price: string;
}

export interface VariantRow {
  id: string;
  product_id: string;
  name: string;
  sku: string | null;
  cost_price: string;
  selling_price: string;
  tax_category_id: string | null;
  is_default: boolean;
  is_available: boolean;
}

export interface ModifierGroupRow {
  id: string;
  name: string;
  selection_type: 'single' | 'multiple';
  is_required: boolean;
  min_selections: number;
  max_selections: number | null;
}

export interface ModifierRow {
  id: string;
  modifier_group_id: string;
  name: string;
  price_adjustment: string;
  cost_adjustment: string;
  is_default: boolean;
  is_available: boolean;
}

export interface ProductModifierLinkRow {
  product_id: string;
  modifier_group_id: string;
}

const initialState: PricingActionState = {};

export function PricingManager({
  taxCategories,
  taxRates,
  products,
  variants,
  modifierGroups,
  modifiers,
  productModifierLinks,
  branches,
  currencySymbol,
  canManage,
}: {
  taxCategories: TaxCategoryRow[];
  taxRates: TaxRateRow[];
  products: ProductLiteRow[];
  variants: VariantRow[];
  modifierGroups: ModifierGroupRow[];
  modifiers: ModifierRow[];
  productModifierLinks: ProductModifierLinkRow[];
  branches: BranchRecord[];
  currencySymbol: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<'variants' | 'modifiers' | 'taxes'>('variants');
  const [isPending, startTransition] = useTransition();

  const [variantState, variantAction, variantPending] = useActionState(
    createVariantAction,
    initialState,
  );
  const [modGroupState, modGroupAction, modGroupPending] = useActionState(
    createModifierGroupAction,
    initialState,
  );
  const [modState, modAction, modPending] = useActionState(
    createModifierAction,
    initialState,
  );
  const [linkState, linkAction, linkPending] = useActionState(
    attachModifierGroupToProductAction,
    initialState,
  );
  const [taxCatState, taxCatAction, taxCatPending] = useActionState(
    createTaxCategoryAction,
    initialState,
  );
  const [taxRateState, taxRateAction, taxRatePending] = useActionState(
    createTaxRateAction,
    initialState,
  );

  const productMap = new Map(products.map((p) => [p.id, p.name]));
  const taxCatMap = new Map(taxCategories.map((t) => [t.id, `${t.name} (${t.code})`]));
  const branchMap = new Map(branches.map((b) => [b.id, `${b.name} (${b.code})`]));
  const modGroupMap = new Map(modifierGroups.map((g) => [g.id, g.name]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <Button
          type="button"
          variant={tab === 'variants' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setTab('variants')}
        >
          <Layers className="h-4 w-4" />
          Variants ({variants.length})
        </Button>
        <Button
          type="button"
          variant={tab === 'modifiers' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setTab('modifiers')}
        >
          <SlidersHorizontal className="h-4 w-4" />
          Modifiers ({modifierGroups.length})
        </Button>
        <Button
          type="button"
          variant={tab === 'taxes' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setTab('taxes')}
        >
          <Percent className="h-4 w-4" />
          Tax Engine ({taxRates.length})
        </Button>
      </div>

      {/* VARIANTS TAB */}
      {tab === 'variants' && (
        <div className="space-y-6">
          {canManage && (
            <Card>
              <CardHeader>
                <CardTitle>Add Product Variant</CardTitle>
                <CardDescription>
                  Create Small, Medium, Large, Half Plate, Full Plate, or custom variants with
                  independent pricing, SKU, and tax category.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form action={variantAction} className="space-y-4">
                  {variantState.error && <Alert variant="error">{variantState.error}</Alert>}
                  {variantState.success && <Alert variant="success">{variantState.success}</Alert>}

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="varProduct">Product *</Label>
                      <select
                        id="varProduct"
                        name="productId"
                        required
                        disabled={variantPending}
                        className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      >
                        <option value="">Select product…</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="varName">Variant Name *</Label>
                      <Input
                        id="varName"
                        name="name"
                        placeholder="Half Plate / Large"
                        required
                        disabled={variantPending}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="varSku">Variant SKU</Label>
                      <Input
                        id="varSku"
                        name="sku"
                        placeholder="KRH-HALF"
                        disabled={variantPending}
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="varPrice">Selling Price ({currencySymbol}) *</Label>
                      <Input
                        id="varPrice"
                        name="sellingPrice"
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        disabled={variantPending}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="varCost">Cost Price ({currencySymbol})</Label>
                      <Input
                        id="varCost"
                        name="costPrice"
                        type="number"
                        step="0.01"
                        min="0"
                        defaultValue="0.00"
                        disabled={variantPending}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="varTaxCat">Tax Category</Label>
                      <select
                        id="varTaxCat"
                        name="taxCategoryId"
                        disabled={variantPending}
                        className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      >
                        <option value="">Inherit product</option>
                        {taxCategories.map((tc) => (
                          <option key={tc.id} value={tc.id}>
                            {tc.name} ({tc.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <label className="flex items-center gap-2 pt-6 text-sm">
                      <input
                        type="checkbox"
                        name="isDefault"
                        disabled={variantPending}
                        className="h-4 w-4 accent-orange-600"
                      />
                      Default variant
                    </label>
                  </div>

                  <Button type="submit" disabled={variantPending}>
                    {variantPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    Add Variant
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Configured Product Variants</CardTitle>
            </CardHeader>
            <CardContent>
              {variants.length === 0 ? (
                <p className="text-sm text-slate-500">No product variants created yet.</p>
              ) : (
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                  {variants.map((v) => (
                    <div
                      key={v.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                    >
                      <div>
                        <p className="font-medium text-slate-900">
                          {productMap.get(v.product_id) ?? 'Product'} — {v.name}
                          {v.is_default && (
                            <Badge variant="default" className="ml-2">
                              Default
                            </Badge>
                          )}
                        </p>
                        <p className="text-xs text-slate-500 font-mono">
                          Price: {formatMoney(v.selling_price, currencySymbol)} · Cost:{' '}
                          {formatMoney(v.cost_price, currencySymbol)}
                          {v.sku ? ` · SKU: ${v.sku}` : ''}
                        </p>
                      </div>
                      {canManage && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isPending}
                          onClick={() => {
                            startTransition(async () => {
                              await deleteVariantAction(v.id);
                              router.refresh();
                            });
                          }}
                        >
                          <Trash2 className="h-4 w-4 text-red-600" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* MODIFIERS TAB */}
      {tab === 'modifiers' && (
        <div className="space-y-6">
          {canManage && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Create Modifier Group</CardTitle>
                  <CardDescription>
                    E.g., Spice Level (required, single) or Extra Toppings (optional, max 3).
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form action={modGroupAction} className="space-y-4">
                    {modGroupState.error && <Alert variant="error">{modGroupState.error}</Alert>}
                    {modGroupState.success && (
                      <Alert variant="success">{modGroupState.success}</Alert>
                    )}

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="mgName">Group Name *</Label>
                        <Input
                          id="mgName"
                          name="name"
                          placeholder="Spice Level / Extra Toppings"
                          required
                          disabled={modGroupPending}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="mgType">Selection Type</Label>
                        <select
                          id="mgType"
                          name="selectionType"
                          disabled={modGroupPending}
                          className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                        >
                          <option value="multiple">Multiple Choice</option>
                          <option value="single">Single Choice</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="mgMin">Min Selections</Label>
                        <Input
                          id="mgMin"
                          name="minSelections"
                          type="number"
                          min="0"
                          defaultValue="0"
                          disabled={modGroupPending}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="mgMax">Max Selections</Label>
                        <Input
                          id="mgMax"
                          name="maxSelections"
                          type="number"
                          min="1"
                          placeholder="Unlimited"
                          disabled={modGroupPending}
                        />
                      </div>
                      <label className="flex items-center gap-2 pt-6 text-sm">
                        <input
                          type="checkbox"
                          name="isRequired"
                          disabled={modGroupPending}
                          className="h-4 w-4 accent-orange-600"
                        />
                        Required
                      </label>
                    </div>

                    <Button type="submit" disabled={modGroupPending}>
                      {modGroupPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      Create Group
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Add Modifier Option</CardTitle>
                  <CardDescription>
                    Add individual add-ons (Extra Cheese, Garlic Sauce, Mild/Hot) with price
                    adjustments.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form action={modAction} className="space-y-4">
                    {modState.error && <Alert variant="error">{modState.error}</Alert>}
                    {modState.success && <Alert variant="success">{modState.success}</Alert>}

                    <div className="space-y-1.5">
                      <Label htmlFor="modGroup">Modifier Group *</Label>
                      <select
                        id="modGroup"
                        name="modifierGroupId"
                        required
                        disabled={modPending}
                        className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                      >
                        <option value="">Select group…</option>
                        {modifierGroups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="modName">Option Name *</Label>
                        <Input
                          id="modName"
                          name="name"
                          placeholder="Extra Cheese"
                          required
                          disabled={modPending}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="modPrice">Price +/- ({currencySymbol})</Label>
                        <Input
                          id="modPrice"
                          name="priceAdjustment"
                          type="number"
                          step="0.01"
                          defaultValue="0.00"
                          disabled={modPending}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="modCost">Cost ({currencySymbol})</Label>
                        <Input
                          id="modCost"
                          name="costAdjustment"
                          type="number"
                          step="0.01"
                          min="0"
                          defaultValue="0.00"
                          disabled={modPending}
                        />
                      </div>
                    </div>

                    <Button type="submit" disabled={modPending}>
                      {modPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      Add Modifier Option
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}

          {canManage && products.length > 0 && modifierGroups.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Link2 className="h-4 w-4 text-orange-600" />
                  Attach Modifier Group to Product
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form action={linkAction} className="flex flex-wrap items-end gap-3">
                  <div className="min-w-[200px] flex-1 space-y-1">
                    <Label>Product</Label>
                    <select
                      name="productId"
                      required
                      disabled={linkPending}
                      className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="">Select product…</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="min-w-[200px] flex-1 space-y-1">
                    <Label>Modifier Group</Label>
                    <select
                      name="modifierGroupId"
                      required
                      disabled={linkPending}
                      className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="">Select modifier group…</option>
                      {modifierGroups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Button type="submit" disabled={linkPending}>
                    Attach
                  </Button>
                </form>
                {linkState.error && <Alert variant="error" className="mt-3">{linkState.error}</Alert>}
                {linkState.success && (
                  <Alert variant="success" className="mt-3">{linkState.success}</Alert>
                )}

                {productModifierLinks.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {productModifierLinks.map((link) => (
                      <span
                        key={`${link.product_id}-${link.modifier_group_id}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs"
                      >
                        <strong>{productMap.get(link.product_id) ?? 'Product'}</strong> →{' '}
                        {modGroupMap.get(link.modifier_group_id) ?? 'Group'}
                        <button
                          type="button"
                          onClick={() => {
                            startTransition(async () => {
                              await detachModifierGroupFromProductAction(
                                link.product_id,
                                link.modifier_group_id,
                              );
                              router.refresh();
                            });
                          }}
                          className="ml-1 text-red-600 hover:underline cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            {modifierGroups.map((group) => {
              const groupMods = modifiers.filter((m) => m.modifier_group_id === group.id);
              return (
                <Card key={group.id}>
                  <CardHeader className="flex flex-row items-start justify-between pb-3">
                    <div>
                      <CardTitle className="text-base">{group.name}</CardTitle>
                      <CardDescription>
                        {group.selection_type === 'single' ? 'Single' : 'Multiple'} · Min{' '}
                        {group.min_selections}
                        {group.max_selections !== null ? ` / Max ${group.max_selections}` : ''}
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={group.is_required ? 'warning' : 'secondary'}>
                        {group.is_required ? 'Required' : 'Optional'}
                      </Badge>
                      {canManage && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isPending}
                          onClick={() => {
                            startTransition(async () => {
                              await deleteModifierGroupAction(group.id);
                              router.refresh();
                            });
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-600" />
                        </Button>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent>
                    {groupMods.length === 0 ? (
                      <p className="text-xs text-slate-500">No options added yet.</p>
                    ) : (
                      <ul className="divide-y divide-slate-200 text-sm">
                        {groupMods.map((mod) => (
                          <li
                            key={mod.id}
                            className="flex items-center justify-between py-2"
                          >
                            <span>{mod.name}</span>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs text-slate-600">
                                +{formatMoney(mod.price_adjustment, currencySymbol)}
                              </span>
                              {canManage && (
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => {
                                    startTransition(async () => {
                                      await deleteModifierAction(mod.id);
                                      router.refresh();
                                    });
                                  }}
                                  className="text-xs text-red-600 hover:underline cursor-pointer"
                                >
                                  Remove
                                </button>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* TAX ENGINE TAB */}
      {tab === 'taxes' && (
        <div className="space-y-6">
          {canManage && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Create Tax Category</CardTitle>
                  <CardDescription>
                    Group products by tax treatment (e.g., Standard GST, Beverages, Zero-Rated).
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form action={taxCatAction} className="space-y-4">
                    {taxCatState.error && <Alert variant="error">{taxCatState.error}</Alert>}
                    {taxCatState.success && <Alert variant="success">{taxCatState.success}</Alert>}

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="tcName">Category Name *</Label>
                        <Input
                          id="tcName"
                          name="name"
                          placeholder="Standard Food GST"
                          required
                          disabled={taxCatPending}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="tcCode">Code *</Label>
                        <Input
                          id="tcCode"
                          name="code"
                          placeholder="GST-FOOD"
                          required
                          disabled={taxCatPending}
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        name="isDefault"
                        disabled={taxCatPending}
                        className="h-4 w-4 accent-orange-600"
                      />
                      Default tax category
                    </label>

                    <Button type="submit" disabled={taxCatPending}>
                      <Plus className="h-4 w-4" />
                      Create Tax Category
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Add Tax Rate (Org-Wide or Branch-Specific)</CardTitle>
                  <CardDescription>
                    Supports inclusive & exclusive rates and branch-level overrides (e.g. Sindh vs
                    Punjab GST).
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form action={taxRateAction} className="space-y-4">
                    {taxRateState.error && <Alert variant="error">{taxRateState.error}</Alert>}
                    {taxRateState.success && (
                      <Alert variant="success">{taxRateState.success}</Alert>
                    )}

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="trCat">Tax Category *</Label>
                        <select
                          id="trCat"
                          name="taxCategoryId"
                          required
                          disabled={taxRatePending}
                          className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                        >
                          <option value="">Select category…</option>
                          {taxCategories.map((tc) => (
                            <option key={tc.id} value={tc.id}>
                              {tc.name} ({tc.code})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="trBranch">Branch Scope</Label>
                        <select
                          id="trBranch"
                          name="branchId"
                          disabled={taxRatePending}
                          className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                        >
                          <option value="">All Branches (Org-Wide)</option>
                          {branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name} ({b.code})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="trName">Rate Label *</Label>
                        <Input
                          id="trName"
                          name="name"
                          placeholder="SRB 13%"
                          required
                          disabled={taxRatePending}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="trRate">Rate (%) *</Label>
                        <Input
                          id="trRate"
                          name="rate"
                          type="number"
                          step="0.01"
                          min="0"
                          max="100"
                          required
                          disabled={taxRatePending}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="trMode">Mode</Label>
                        <select
                          id="trMode"
                          name="taxMode"
                          disabled={taxRatePending}
                          className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                        >
                          <option value="exclusive">Exclusive</option>
                          <option value="inclusive">Inclusive</option>
                        </select>
                      </div>
                    </div>

                    <Button type="submit" disabled={taxRatePending}>
                      <Plus className="h-4 w-4" />
                      Add Tax Rate
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Active Tax Rates</CardTitle>
            </CardHeader>
            <CardContent>
              {taxRates.length === 0 ? (
                <p className="text-sm text-slate-500">No custom tax rates configured yet.</p>
              ) : (
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                  {taxRates.map((tr) => (
                    <div
                      key={tr.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                    >
                      <div>
                        <p className="font-medium text-slate-900">
                          {tr.name} — <span className="font-mono">{Number(tr.rate)}%</span>
                        </p>
                        <p className="text-xs text-slate-500">
                          Category: {taxCatMap.get(tr.tax_category_id) ?? '—'} · Scope:{' '}
                          {tr.branch_id ? branchMap.get(tr.branch_id) ?? 'Branch' : 'All Branches'}{' '}
                          · {tr.is_inclusive ? 'Inclusive' : 'Exclusive'}
                        </p>
                      </div>
                      {canManage && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isPending}
                          onClick={() => {
                            startTransition(async () => {
                              await deleteTaxRateAction(tr.id);
                              router.refresh();
                            });
                          }}
                        >
                          <Trash2 className="h-4 w-4 text-red-600" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {taxCategories.length > 0 && canManage && (
                <div className="mt-4 flex flex-wrap gap-2 pt-3 border-t border-slate-200">
                  {taxCategories.map((tc) => (
                    <span
                      key={tc.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs"
                    >
                      {tc.name} ({tc.code})
                      <button
                        type="button"
                        onClick={() => {
                          startTransition(async () => {
                            await deleteTaxCategoryAction(tc.id);
                            router.refresh();
                          });
                        }}
                        className="text-red-600 hover:underline cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
