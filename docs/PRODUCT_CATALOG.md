# RestoraX — Product Catalog, Categories & Menu Management (Task 03)

## Database Migration (`0005_categories_and_products.sql`)
Adds 7 multi-tenant RLS-protected tables and the `catalog-assets` Supabase Storage bucket:
- `public.categories` & `public.category_branch_availability`
- `public.products` & `public.product_branch_availability`
- `public.menus`, `public.menu_categories`, & `public.menu_branch_availability`
- Permissions seeded: `catalog.read` and `catalog.manage`
- Monetary fields use `numeric(12, 2)` and tax overrides use `numeric(6, 4)`
- Partial unique indexes enforce per-organization uniqueness for non-empty `sku` and `barcode`
- Storage bucket `catalog-assets` enforces PNG/JPEG/WebP, 3 MB limit, and tenant-scoped `INSERT`, `SELECT`, `UPDATE`, and `DELETE` RLS policies

## Features Implemented
1. **Category Management (`/dashboard/catalog/categories`)**
   - Create/edit categories, sort order, descriptions, active/inactive toggle, branch availability checkboxes, and image upload.
   - Safe deletion: prevents deleting a category that still has linked products (directing users to deactivate or reassign products first).

2. **Product Management (`/dashboard/catalog`, `/dashboard/catalog/new`, `/dashboard/catalog/[productId]`)**
   - Supports all 6 product types: `standard`, `variant`, `modifier`, `combo`, `variable_price`, and `inventory_only`.
   - Supports preparation stations (`main_kitchen`, `grill`, `drinks`, `bakery`, `dessert`, `bar`, `cold_station`, `none`), SKU, barcode, cost & selling price, tax exemption/override/inclusive mode, inventory tracking toggle, availability time window, out-of-stock quick toggle, branch availability, and image upload.
   - Live client-side search (name, SKU, barcode) and filters (category, product type, availability/out-of-stock/inactive).

3. **Menu Management (`/dashboard/catalog/menus`)**
   - Create and manage scheduled menus with category assignments, branch availability, and activate/deactivate/delete controls.

## Activation Step
Run [0005_categories_and_products.sql](file:///f:/restaurant/supabase/migrations/0005_categories_and_products.sql) in your Supabase SQL Editor (or via `npm run db:migrate` with an IPv4 Session Pooler URI).
