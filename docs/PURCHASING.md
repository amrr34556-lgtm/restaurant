# RestoraX — Suppliers, Purchase Orders & Goods Receiving (Task 11)

## Database Migration (`0014_suppliers_and_purchasing.sql` — Live on Supabase)
- `public.suppliers` — Supplier profiles, contact details, `opening_balance`, and reconciled `current_balance`.
- `public.purchase_orders` & `public.purchase_order_items` — Branch-scoped purchase orders supporting `draft`, `ordered`, `partially_received`, `received`, and `cancelled` statuses, plus `ordered_quantity`, `received_quantity`, and `damaged_quantity`.
- `public.goods_receipts` — Source document for every partial or complete goods receiving event, linked to supplier invoices.
- `public.supplier_ledger` — Immutable payable ledger tracking `opening`, `purchase`, `payment`, `return`, and `adjustment` entries with `balance_after`.

## Atomic Receiving & Ledger Reconciliation
- `public.receive_purchase_order_items` locks the PO and supplier rows `FOR UPDATE`, validates that `received + damaged <= ordered`, calls `public.record_stock_movement` with `reference_type = 'goods_receipt'` and `reference_id = goods_receipt_id` (guaranteeing every stock change links back to its source document), updates ingredient `unit_cost`, updates PO status (`partially_received` vs `received`), and posts the received value to `supplier_ledger`.
- `public.record_supplier_ledger_entry` atomically records supplier payments, purchase returns, and adjustments and reconciles `suppliers.current_balance`.
