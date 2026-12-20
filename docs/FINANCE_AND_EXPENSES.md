# RestoraX — Expenses, Finance & Cash Flow (Task 12)

## Database Migration (`0014b_expenses_and_finance.sql` — Live on Supabase)
- `public.expenses` — Branch-attributed expenses across 8 categories (`rent`, `utilities`, `salaries`, `maintenance`, `supplies`, `delivery`, `marketing`, `other`) with strict workflow (`draft` → `submitted` → `approved`/`rejected` → `paid`).
- `public.financial_transactions` — Append-only cash-flow and accounting ledger supporting `sale`, `payment`, `refund`, `purchase`, `supplier_payment`, `expense`, `cash_in`, and `cash_out`.
- `public.transition_expense_status` — Atomic RPC enforcing `finance.approve` for approvals/rejections, `finance.manage` for submission/payment, and posting an `outflow` (`operating_expense`) ledger entry when marked `paid`.

## Financial Reporting Integrity (`/dashboard/finance`)
- `computeFinancialSummary` strictly separates:
  - **Gross Sales** (`items_subtotal` of completed orders)
  - **Discounts** & **Refunds**
  - **Net Sales** (`Gross Sales - Discounts - Refunds`)
  - **Taxes Collected** (tracked separately as tax liability; never included in net sales or profit)
  - **COGS Estimate** (derived from `consumption` and `wastage` stock movements)
  - **Gross Profit** (`Net Sales - COGS`)
  - **Operating Expenses** (approved & paid expenses)
  - **Net Profit Estimate** (`Gross Profit - Operating Expenses`)
- Explicitly labels COGS and Net Profit as estimates where recipe/accounting coverage is incomplete.
