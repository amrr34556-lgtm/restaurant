# RestoraX — Reports, Analytics & Owner Dashboard (Task 16)

## Scope
- **Engine:** `src/lib/reports/analytics.ts`
- **API:** `GET /api/reports/export` (authenticated, `reports.view` permission-gated CSV export)
- **UI:** `/dashboard/reports`

## Financial Integrity
Reports aggregate real database records (`orders`, `order_items`, `payments`, `inventory_stock_movements`, `expenses`, `inventory_items`) and explicitly separate:
- **Gross Sales** (`items_subtotal`)
- **Discounts** & **Refunds**
- **Net Sales** (`Gross Sales - Discounts - Refunds`)
- **Taxes Collected** (tracked separately, never inflated into sales revenue)
- **Cost of Goods Sold (COGS)** (from recipe/stock consumption movements)
- **Gross Profit** (`Net Sales - COGS`)
- **Operating Expenses**
- **Net Profit Estimate** (`Gross Profit - Operating Expenses`, clearly labeled as an estimate)

## Security & Export
- Date-range and branch filters apply identically to both the on-screen dashboard and CSV downloads.
- `escapeCsvCell()` neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`) before quoting CSV cells.
