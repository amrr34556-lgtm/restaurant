# RestoraX — Core POS & Order Management Workflow (Task 06)

## Database Migration (`0008_orders_and_order_items.sql`)
Adds 4 RLS-protected tables and 2 transactional PostgreSQL RPCs:
- `public.branch_order_sequences` — Atomic yearly per-branch sequence counter (`PREFIX-BRANCH-YYYY-00001`).
- `public.orders` — Full order header with `idempotency_key` (`unique (organization_id, idempotency_key)`), `order_type` (`dine_in`, `takeaway`, `pickup`, `delivery`, `counter`, `drive_through`), explicit lifecycle `status` (`draft`, `pending`, `confirmed`, `preparing`, `ready`, `served`, `completed`, `cancelled`), `is_held`, `table_id`, customer info, and `numeric(12,2)` totals.
- `public.order_items` — Immutable historical snapshot preserving `product_id`, `product_name`, `variant_id`, `variant_name`, `modifiers_snapshot jsonb`, `quantity`, `unit_price`, `modifiers_total`, `discount_amount`, `tax_rate`, `tax_inclusive`, `tax_amount`, `line_total`, `preparation_station`, and `notes`.
- `public.order_audit_logs` — Append-only audit trail for order creation, holds, status transitions, and cancellations.
- Permissions seeded: `orders.read`, `orders.create`, `orders.cancel`, `orders.discount`.

## Server-Side Calculation & Security Guarantees
1. **Zero Trust in Client Totals:** `submitPosOrderAction` ignores any client-computed totals. It fetches authoritative product, variant, modifier, and tax rate records from PostgreSQL and computes every line item and grand total using the decimal-safe `BigInt` pricing engine (`src/lib/pricing/engine.ts`).
2. **Idempotent Checkout:** Every cart submission carries a unique `idempotencyKey`. Retrying the same request returns the original `order_id` and `order_number` without creating duplicate orders.
3. **Atomic Table Locking:** When a `dine_in` order specifies a `table_id`, `public.create_pos_order` locks the table `FOR UPDATE`, rejects if another active order occupies it, and marks the table `occupied`. Completing or cancelling the order atomically releases the table to `cleaning`.
4. **Audited Cancellations:** `public.transition_order_status` enforces `orders.cancel` permission and requires a non-empty cancellation reason, writing an immutable `order_audit_logs` entry.

## User Interface
- **POS Terminal (`/dashboard/pos`):** Order type switcher, table selector, category tabs, product search/grid, variant & modifier customization modal, live cart panel with quantity controls, notes, discount entry (permission-gated), Hold Order, Send to Kitchen, and Complete Order actions.
- **Order History (`/dashboard/orders`) & Detail View (`/dashboard/orders/[orderId]`):** Search/filter orders (including Held Orders), resume held orders, complete or cancel with reason, and inspect frozen historical snapshots and audit logs.
