# RestoraX — Payments, Refunds, Cash Register & Receipts (Task 07)

## Database Migrations (Live on Supabase)
- [0009_payments_and_refunds.sql](file:///f:/restaurant/supabase/migrations/0009_payments_and_refunds.sql) — Extends `orders` with `payment_status`, `paid_total`, `refunded_total`, `receipt_number`; adds immutable `payments` table (protected by `private.prevent_payment_mutation()` trigger so completed payments cannot be silently edited or deleted) and traceable `refunds` table with idempotency keys.
- [0010_cash_sessions_and_movements.sql](file:///f:/restaurant/supabase/migrations/0010_cash_sessions_and_movements.sql) — Adds `cash_registers`, `cash_sessions` (enforcing at most one open shift per register), immutable `cash_movements` ledger, and atomic RPCs `open_cash_session`, `record_cash_movement`, `close_cash_session`, `record_order_payment`, and `record_order_refund`.

## Payment Methods & Verification Integrity
- Supported methods: `cash`, `card`, `bank_transfer`, `jazzcash`, `easypaisa`, and `custom`.
- **Manual vs. Gateway Distinction:** Every payment stores `verification_mode` (`manual` or `gateway_verified`). Cashier-entered JazzCash, Easypaisa, card slip, and bank transfer payments are explicitly recorded and labeled as **Manual** on both the payment ledger and customer receipt.

## Cash Register & Shift Reconciliation (`/dashboard/cash-register`)
- Formula enforced atomically on server close:
  `expected_cash = opening_cash + cash_in_total + cash_sales_total - cash_out_total - cash_refunds_total`
  `cash_variance = closing_counted_cash - expected_cash`
- Every cash payment and cash refund linked to an open shift automatically appends a `cash_sale` or `cash_refund` movement and updates `expected_cash` in the same database transaction.

## Thermal Receipts (`/dashboard/orders/[orderId]/receipt`)
- Supports **58mm** and **80mm** thermal layouts with `@media print` styling via browser printing (`window.print()`).
- Displays restaurant logo, address, phone, branch, receipt #, order #, timestamp, cashier, frozen historical items, modifiers, discounts, taxes, payment breakdown, total, and footer message.
- **Printer Setup Note:** Uses standard browser printing (Chrome/Edge/Firefox with system thermal printer drivers such as Epson TM-T88, Star TSP143, or Xprinter 58/80mm with margins set to `None` and scale `100%`). Direct raw ESC/POS USB/Serial printing is not claimed in Task 07.
