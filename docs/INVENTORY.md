# RestoraX — Inventory, Stock & Unit Management (Task 09)

## Database Migration (`0012_inventory_and_units.sql` — Live on Supabase)
- `public.units` — Built-in standard units (`kg`, `g`, `l`, `ml`, `pcs`, `pkt`, `box`) plus custom per-organization units with `base_unit_code` and `conversion_to_base`.
- `public.inventory_items` — Ingredients and stock items with SKU, category, unit, `numeric(12,4)` unit cost, minimum stock, reorder level, supplier, and expiry tracking.
- `public.inventory_balances` — Branch-scoped on-hand balances (`primary key (branch_id, inventory_item_id)`).
- `public.stock_movements` — Append-only, immutable ledger (protected by `private.prevent_stock_movement_mutation()` trigger) recording `opening`, `receive`, `adjustment`, `transfer_in`, `transfer_out`, `stock_count`, `consumption`, `wastage`, `damaged`, and `expired` movements with `balance_after`, `reason`, `expiry_date`, `idempotency_key`, and `actor_user_id`.
- **Negative Stock Policy:** `organization_settings.allow_negative_stock` defaults to `false`. `public.record_stock_movement` locks the branch balance `FOR UPDATE` and rejects any deduction that would result in negative stock unless explicitly enabled by the organization.
- **Branch Transfers:** `public.transfer_branch_stock` verifies branch access to both source and destination branches and executes paired `transfer_out` + `transfer_in` movements atomically.

## Unit Conversion Engine (`src/lib/validation/inventory.ts`)
- `convertUnitQuantity(qty, from, to)` converts between any two units sharing a `baseUnitCode` (e.g., `kg` ↔ `g`, `l` ↔ `ml`, custom `tray` → `pcs`) and rejects incompatible dimensions (e.g., `kg` → `l`).

## User Interface (`/dashboard/inventory`)
- **Stock Balances & Low-Stock Alerts:** Live branch stock levels, critical/low-stock badges, filter toggle, and inline stock movement entry.
- **Movement Ledger:** Full audit log of every stock change and resulting balance.
- **Branch Transfer:** Transfer stock between authorized branches.
- **New Item & Units:** Create inventory items with optional opening stock and define custom conversion units.
