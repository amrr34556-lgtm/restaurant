'use client';

import { useActionState, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, Plus, Trash2 } from 'lucide-react';
import {
  addRecipeIngredientAction,
  createRecipeAction,
  recordWastageAction,
  removeRecipeIngredientAction,
  type RecipeActionState,
} from '@/app/(dashboard)/dashboard/recipes/actions';
import { calculateRecipeCost } from '@/lib/validation/recipes';
import type { UnitSpec } from '@/lib/validation/inventory';
import { formatMoney } from '@/lib/validation/catalog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

export interface RecipeProductRow {
  id: string;
  name: string;
  selling_price: string;
}

export interface RecipeVariantRow {
  id: string;
  product_id: string;
  name: string;
  selling_price: string;
}

export interface RecipeRow {
  id: string;
  product_id: string;
  variant_id: string | null;
  version: number;
  yield_quantity: string;
  yield_unit: string;
  preparation_notes: string | null;
  is_active: boolean;
}

export interface RecipeItemRow {
  id: string;
  recipe_id: string;
  inventory_item_id: string;
  quantity: string;
  unit_code: string;
  notes: string | null;
}

export interface InvItemLiteRow {
  id: string;
  name: string;
  unit_code: string;
  unit_cost: string;
}

export interface WastageLogRow {
  id: string;
  inventory_item_id: string;
  quantity: string;
  unit_code: string;
  total_cost: string;
  reason: string;
  approval_status: string;
  created_at: string;
}

const initialState: RecipeActionState = {};

export function RecipesManager({
  products,
  variants,
  recipes,
  recipeItems,
  inventoryItems,
  units,
  wastageLogs,
  currencySymbol,
  canManage,
}: {
  products: RecipeProductRow[];
  variants: RecipeVariantRow[];
  recipes: RecipeRow[];
  recipeItems: RecipeItemRow[];
  inventoryItems: InvItemLiteRow[];
  units: UnitSpec[];
  wastageLogs: WastageLogRow[];
  currencySymbol: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<'recipes' | 'wastage'>('recipes');
  const [isPending, startTransition] = useTransition();

  const [recState, recAction, recPending] = useActionState(createRecipeAction, initialState);
  const [ingState, ingAction, ingPending] = useActionState(addRecipeIngredientAction, initialState);
  const [wasteState, wasteAction, wastePending] = useActionState(recordWastageAction, initialState);

  const productMap = new Map(products.map((p) => [p.id, p]));
  const variantMap = new Map(variants.map((v) => [v.id, v]));
  const invMap = new Map(inventoryItems.map((i) => [i.id, i]));
  const unitMap = new Map(units.map((u) => [u.code, u]));

  const activeRecipes = recipes.filter((r) => r.is_active);

  return (
    <div className="space-y-6">
      <div className="flex gap-2 border-b border-slate-200 pb-3">
        <Button
          type="button"
          size="sm"
          variant={tab === 'recipes' ? 'default' : 'outline'}
          onClick={() => setTab('recipes')}
        >
          <BookOpen className="h-4 w-4" />
          Recipes & Costing ({activeRecipes.length})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'wastage' ? 'default' : 'outline'}
          onClick={() => setTab('wastage')}
        >
          <Trash2 className="h-4 w-4" />
          Wastage Logs ({wastageLogs.length})
        </Button>
      </div>

      {tab === 'recipes' && (
        <div className="space-y-6">
          {canManage && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Create / Version Recipe</CardTitle>
                  <CardDescription>
                    Link a menu product (or variant) to ingredients for automatic stock deduction on
                    completed orders.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form action={recAction} className="space-y-3">
                    {recState.error && <Alert variant="error">{recState.error}</Alert>}
                    {recState.success && <Alert variant="success">{recState.success}</Alert>}

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label>Product *</Label>
                        <select
                          name="productId"
                          required
                          disabled={recPending}
                          className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm"
                        >
                          <option value="">Select product…</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label>Variant (Optional)</Label>
                        <select
                          name="variantId"
                          disabled={recPending}
                          className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm"
                        >
                          <option value="">All / Standard</option>
                          {variants.map((v) => (
                            <option key={v.id} value={v.id}>
                              {productMap.get(v.product_id)?.name ?? ''} — {v.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label>Yield Quantity</Label>
                        <Input
                          name="yieldQuantity"
                          type="number"
                          step="0.01"
                          min="0.01"
                          defaultValue="1"
                          disabled={recPending}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Yield Unit</Label>
                        <Input name="yieldUnit" defaultValue="serving" disabled={recPending} />
                      </div>
                    </div>

                    <Input
                      name="preparationNotes"
                      placeholder="Preparation notes (optional)"
                      disabled={recPending}
                    />

                    <Button type="submit" size="sm" disabled={recPending}>
                      <Plus className="h-4 w-4" />
                      Save Recipe
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Add Ingredient to Recipe</CardTitle>
                  <CardDescription>
                    Unit conversions (e.g. grams → kg) are calculated automatically.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form action={ingAction} className="space-y-3">
                    {ingState.error && <Alert variant="error">{ingState.error}</Alert>}
                    {ingState.success && <Alert variant="success">{ingState.success}</Alert>}

                    <div className="space-y-1">
                      <Label>Active Recipe *</Label>
                      <select
                        name="recipeId"
                        required
                        disabled={ingPending}
                        className="flex h-10 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm"
                      >
                        <option value="">Select recipe…</option>
                        {activeRecipes.map((r) => {
                          const p = productMap.get(r.product_id);
                          const v = r.variant_id ? variantMap.get(r.variant_id) : null;
                          return (
                            <option key={r.id} value={r.id}>
                              {p?.name ?? 'Product'}
                              {v ? ` (${v.name})` : ''} — v{r.version}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <select
                        name="inventoryItemId"
                        required
                        disabled={ingPending}
                        className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm"
                      >
                        <option value="">Ingredient…</option>
                        {inventoryItems.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name} ({i.unit_code})
                          </option>
                        ))}
                      </select>
                      <Input
                        name="quantity"
                        type="number"
                        step="0.001"
                        min="0.001"
                        placeholder="Qty *"
                        required
                        disabled={ingPending}
                      />
                      <select
                        name="unitCode"
                        defaultValue="g"
                        disabled={ingPending}
                        className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm"
                      >
                        {units.map((u) => (
                          <option key={u.code} value={u.code}>
                            {u.code}
                          </option>
                        ))}
                      </select>
                    </div>

                    <Button type="submit" size="sm" variant="outline" disabled={ingPending}>
                      Add Ingredient
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}

          {activeRecipes.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-slate-500">
                No active recipes yet. Create a recipe above to enable recipe costing and automatic
                ingredient deduction.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {activeRecipes.map((recipe) => {
                const prod = productMap.get(recipe.product_id);
                const variant = recipe.variant_id ? variantMap.get(recipe.variant_id) : null;
                const lines = recipeItems.filter((ri) => ri.recipe_id === recipe.id);
                const sellingPrice = Number(variant?.selling_price ?? prod?.selling_price ?? 0);

                let costResult: ReturnType<typeof calculateRecipeCost> | null = null;
                let costErr: string | null = null;
                try {
                  costResult = calculateRecipeCost({
                    yieldQuantity: Number(recipe.yield_quantity),
                    ingredients: lines.map((l) => {
                      const inv = invMap.get(l.inventory_item_id);
                      const recUnit = unitMap.get(l.unit_code) ?? {
                        code: l.unit_code,
                        unitType: 'custom',
                        baseUnitCode: l.unit_code,
                        conversionToBase: 1,
                      };
                      const invUnit = unitMap.get(inv?.unit_code ?? l.unit_code) ?? recUnit;
                      return {
                        inventoryItemId: l.inventory_item_id,
                        inventoryItemName: inv?.name ?? 'Ingredient',
                        recipeQuantity: Number(l.quantity),
                        recipeUnit: recUnit,
                        inventoryUnit: invUnit,
                        inventoryUnitCost: inv?.unit_cost ?? '0',
                      };
                    }),
                  });
                } catch (e) {
                  costErr = e instanceof Error ? e.message : 'Cost calculation error';
                }

                const costNum = Number(costResult?.costPerServing ?? 0);
                const foodCostPct =
                  sellingPrice > 0 ? ((costNum / sellingPrice) * 100).toFixed(1) : null;

                return (
                  <Card key={recipe.id}>
                    <CardHeader className="flex flex-row items-start justify-between pb-3">
                      <div>
                        <CardTitle className="text-base">
                          {prod?.name ?? 'Product'}
                          {variant ? ` (${variant.name})` : ''}
                        </CardTitle>
                        <CardDescription>
                          v{recipe.version} · Yield: {Number(recipe.yield_quantity)}{' '}
                          {recipe.yield_unit}
                        </CardDescription>
                      </div>
                      {costResult && (
                        <div className="text-right">
                          <Badge variant="default">
                            Cost: {formatMoney(costResult.costPerServing, currencySymbol)}
                          </Badge>
                          {foodCostPct && (
                            <p className="mt-1 text-[11px] text-slate-500">
                              Food cost: {foodCostPct}%
                            </p>
                          )}
                        </div>
                      )}
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {costErr && <Alert variant="error">{costErr}</Alert>}
                      {lines.length === 0 ? (
                        <p className="text-xs text-slate-500">No ingredients added yet.</p>
                      ) : (
                        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-xs">
                          {lines.map((line) => {
                            const inv = invMap.get(line.inventory_item_id);
                            const bd = costResult?.breakdown.find(
                              (b) => b.inventoryItemId === line.inventory_item_id,
                            );
                            return (
                              <li
                                key={line.id}
                                className="flex items-center justify-between px-3 py-2"
                              >
                                <span>
                                  <strong>{inv?.name ?? 'Ingredient'}</strong> —{' '}
                                  {Number(line.quantity)} {line.unit_code}
                                </span>
                                <div className="flex items-center gap-2">
                                  {bd && (
                                    <span className="font-mono text-slate-600">
                                      {formatMoney(bd.lineCost, currencySymbol)}
                                    </span>
                                  )}
                                  {canManage && (
                                    <button
                                      type="button"
                                      disabled={isPending}
                                      onClick={() => {
                                        startTransition(async () => {
                                          await removeRecipeIngredientAction(line.id);
                                          router.refresh();
                                        });
                                      }}
                                      className="text-red-600 hover:underline cursor-pointer"
                                    >
                                      ×
                                    </button>
                                  )}
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'wastage' && (
        <div className="space-y-6">
          {canManage && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Record Ingredient Wastage</CardTitle>
                <CardDescription>
                  Deducts wasted stock immediately and calculates financial cost for audit reporting.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form action={wasteAction} className="space-y-3">
                  {wasteState.error && <Alert variant="error">{wasteState.error}</Alert>}
                  {wasteState.success && <Alert variant="success">{wasteState.success}</Alert>}

                  <div className="grid gap-3 sm:grid-cols-3">
                    <select
                      name="inventoryItemId"
                      required
                      disabled={wastePending}
                      className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm"
                    >
                      <option value="">Select ingredient…</option>
                      {inventoryItems.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} ({i.unit_code})
                        </option>
                      ))}
                    </select>
                    <Input
                      name="quantity"
                      type="number"
                      step="0.001"
                      min="0.001"
                      placeholder="Wasted quantity *"
                      required
                      disabled={wastePending}
                    />
                    <Input
                      name="reason"
                      placeholder="Reason (e.g. Expired / Burned) *"
                      required
                      disabled={wastePending}
                    />
                  </div>
                  <Button type="submit" variant="destructive" size="sm" disabled={wastePending}>
                    Log Wastage
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Wastage Audit History</CardTitle>
            </CardHeader>
            <CardContent>
              {wastageLogs.length === 0 ? (
                <p className="text-sm text-slate-500">No wastage logged yet.</p>
              ) : (
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-sm">
                  {wastageLogs.map((w) => (
                    <div
                      key={w.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
                    >
                      <div>
                        <p className="font-medium text-slate-900">
                          {invMap.get(w.inventory_item_id)?.name ?? 'Ingredient'} —{' '}
                          {Number(w.quantity)} {w.unit_code}
                        </p>
                        <p className="text-xs text-slate-500">
                          {w.reason} · {new Date(w.created_at).toLocaleString()}
                        </p>
                      </div>
                      <span className="font-mono font-semibold text-red-700">
                        -{formatMoney(w.total_cost, currencySymbol)}
                      </span>
                    </div>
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
