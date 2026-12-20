# RestoraX — Product Variants, Modifiers, Tax & Pricing Engine (Task 04)

## Database Migration (`0006_variants_and_modifiers.sql`)
Adds 7 multi-tenant RLS-protected tables and extends `public.products` with `tax_category_id` and `pricing_method`:
- `public.tax_categories` — Configurable tax categories (e.g., Standard Food GST, Beverages, Zero-Rated).
- `public.tax_rates` — Multi-rate tax rules supporting inclusive/exclusive modes, effective dates, and branch-specific overrides (`branch_id` nullable for org-wide rates).
- `public.product_variants` — Independent SKU, cost price, selling price, availability, and tax category per variant (Small, Medium, Large, Half Plate, Full Plate, custom).
- `public.modifier_groups` — Required or optional groups with `single` or `multiple` selection and `min_selections` / `max_selections` constraints.
- `public.modifiers` — Individual add-ons with decimal `price_adjustment` and `cost_adjustment`.
- `public.product_modifier_groups` — Assigns modifier groups to products.
- `public.modifier_branch_availability` — Branch-specific availability and price override per modifier.

## Decimal-Safe Calculation Engine (`src/lib/pricing/engine.ts`)
- Uses fixed-point `BigInt` arithmetic at 4-decimal scale (`10_000n`) with half-up rounding to 2 decimal places (`cents/paisa`), eliminating IEEE-754 floating-point drift.
- **Pricing Methods:** `fixed`, `half_full`, `weight` (fractional quantities), `quantity`, `variable`, `combo`, and `custom_authorized` (requires explicit authorization flag).
- **Modifier Validation (`validateModifierSelections`):** Enforces required groups, minimum/maximum selection counts, single vs. multiple selection, and active/available option status.
- **Tax Resolution (`resolveItemTaxRule`):** Evaluates in strict precedence order:
  1. Organization tax toggle & product `tax_exempt` flag
  2. Product-level `tax_rate_override`
  3. Variant or product `tax_category_id` (branch-specific rate overrides org-wide rate)
  4. Organization default tax rate and inclusive/exclusive mode
- **Tax Math:**
  - Exclusive: `tax = taxable * (rate / 100)`, `total = taxable + tax`
  - Inclusive: `net = gross / (1 + rate / 100)`, `tax = gross - net`, `total = gross`
- **Order Totals (`calculateOrderTotals`):** Aggregates subtotal, modifier totals, item discounts, order-level discounts (with proportional tax adjustment), service charges, delivery charges, configurable rounding increment, and grand total.
- **Historical Accuracy:** `calculateLineItem()` returns a frozen immutable snapshot (`Object.freeze`) capturing historical names, prices, modifiers, and tax rates so completed orders never recalculate from current menu prices.

## Management UI (`/dashboard/pricing`)
- Tabs for **Variants**, **Modifiers** (groups, options, and product attachments), and **Tax Engine** (tax categories and org-wide / branch-specific rates).
