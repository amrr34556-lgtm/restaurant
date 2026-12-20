# RestoraX — Recipes, Ingredient Costing & Wastage (Task 10)

## Database Migration (`0013_recipes_and_stock_movements.sql` — Live on Supabase)
- `public.recipes` — Versioned product-level or variant-specific recipes (`uq_recipes_one_active_per_target` ensures one active recipe per product/variant).
- `public.recipe_items` — Ingredient quantities and units per recipe.
- `public.order_stock_deductions` — Per-order idempotency & reversal tracking (`order_id` primary key guarantees an order is never double-deducted on retries).
- `public.wastage_logs` — Auditable wastage records linked directly to immutable `stock_movements` entries with calculated financial cost (`total_cost`).

## Automatic Stock Deduction & Reversal Policy
1. When an order transitions to `completed`, `trg_orders_recipe_deduct` invokes `public.deduct_order_recipe_stock(order_id)`.
2. For each `order_item`, the server resolves the active variant recipe (falling back to the product recipe), converts each ingredient unit via `private.convert_recipe_qty`, scales by `(order_item.quantity / recipe.yield_quantity)`, enforces the organization's `allow_negative_stock` policy, and writes an idempotent `consumption` stock movement referencing `order_id`.
3. For cancelled or refunded orders that were already deducted, `public.reverse_order_recipe_stock(order_id, reason, restock)` records explicit audited reversal/restock adjustments without silently deleting history.

## User Interface (`/dashboard/recipes`)
- **Recipes & Costing:** Create versioned recipes, attach ingredients in any compatible unit, and view live decimal-safe cost per serving and food-cost percentage.
- **Wastage Logs:** Record wastage with mandatory reason, automatic stock deduction, and cost audit history.
