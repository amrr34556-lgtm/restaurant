# RestoraX — Development Status

| Task | Module | Status | Tests | Notes |
|------|--------|--------|-------|-------|
| 01 | Foundation | Verified | Pass | Migrations 0001–0004 live on Supabase, anon RLS lockdown confirmed, 12 tests pass. |
| 02 | Onboarding | Verified | Pass | Migration `0004b` live on Supabase, 12-step resumable wizard, settings, logo upload, branches & selector, 8 tests pass. |
| 03 | Products | Verified | Pass | Migration `0005` live on Supabase, categories, products (6 types), menus, branch availability, images, 6 tests pass. |
| 04 | Variants & Pricing | Verified | Pass | Migration `0006` live on Supabase, decimal-safe BigInt pricing & tax engine, variants, modifiers, branch tax rates, 14 tests pass. |
| 05 | Tables | Verified | Pass | Migration `0007` live on Supabase, dining areas, tables, reservations, concurrency-safe transfer/merge RPCs, 5 tests pass. |
| 06 | POS | Verified | Pass | Migration `0008` live on Supabase, server-verified POS terminal, idempotent atomic orders, snapshots, audit logs, 3 tests pass. |
| 07 | Payments | Verified | Pass | Migrations `0009` & `0010` live on Supabase, immutable payments, split/partial payments, traceable refunds, cash register reconciliation, 58mm/80mm printable receipts, 4 tests pass. |
| 08 | Kitchen | Verified | Pass | Migration `0011` live on Supabase, idempotent station routing, auto-cancel sync, KDS→POS status sync, Supabase Realtime + 10s polling fallback, live delay timers, 4 tests pass. |
| 09 | Inventory | Verified | Pass | Migration `0012` live on Supabase, validated unit conversions, immutable stock ledger, negative-stock policy guard, branch transfers, low-stock alerts, 5 tests pass. |
| 10 | Recipes | Verified | Pass | Migration `0013` live on Supabase, versioned recipes, decimal-safe costing with unit conversion, idempotent automatic order deduction, reversal policy, auditable wastage logs, 4 tests pass. |
| 11 | Purchasing | Verified | Pass | Migration `0014` live on Supabase, suppliers, purchase orders, partial/complete receiving with damaged qty, goods-receipt stock linkage, reconciled supplier ledger, 4 tests pass. |
| 12 | Finance | Verified | Pass | Migration `0014b` live on Supabase, expense approval workflow (`finance.approve`), financial transactions ledger, proper P&L separation (Net Sales, Tax Liability, COGS, Gross Profit, Net Profit Estimate), 4 tests pass. |
| 13 | CRM | Pending | Pending | |
| 14 | Online Ordering | Pending | Pending | |
| 15 | Staff & Payroll | Pending | Pending | |
| 16 | Reports | Pending | Pending | |
| 17 | Offline POS | Pending | Pending | |
| 18 | Subscriptions | Pending | Pending | |
| 19 | Lifetime Licensing | Pending | Pending | |
| 20 | Super Admin | Pending | Pending | |
| 21 | Integrations | Pending | Pending | |
| 22 | Audit | Pending | Pending | |
| 23 | Deployment | Pending | Pending | |
