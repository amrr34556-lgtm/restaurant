# RestoraX — Customer CRM & Loyalty (Task 13)

## Database Migration (`0015_customers_and_loyalty.sql` — Live on Supabase)
- `public.customer_groups` — Configurable customer segments with optional default discounts.
- `public.customers` — Tenant-isolated customer profiles with contact details, JSONB addresses, preferences, notes, order counts, spend totals, and `loyalty_points_balance`.
- `public.loyalty_settings` — Per-organization earning rate (`points_per_currency_unit`), redemption value (`currency_value_per_point`), minimum redemption threshold, and optional expiry window.
- `public.loyalty_ledger` — Append-only, immutable ledger (protected by `private.prevent_loyalty_ledger_mutation()` trigger and `uq_loyalty_ledger_idempotency`) so points cannot be silently edited or spent twice.
- `public.customer_feedback` — 1–5 star guest ratings and comments.
- Guest & walk-in checkout remains fully supported (`orders.customer_id` is nullable).

## Anti-Double-Spend Guarantee
- `public.record_loyalty_transaction` locks the customer row `FOR UPDATE`, checks `idempotency_key`, rejects any deduction that would result in a negative balance, updates `loyalty_points_balance`, and inserts an immutable `loyalty_ledger` record in one transaction.
