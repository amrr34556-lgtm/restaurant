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
| 12 | Finance | Verified | Pass | Migration `0014b` live on Supabase, expense approval workflow (`finance.approve`), financial transactions ledger, proper P&L separation, 4 tests pass. |
| 13 | CRM | Verified | Pass | Migration `0015` live on Supabase, customer profiles, guest checkout support, immutable anti-double-spend loyalty ledger, rules & feedback, 4 tests pass. |
| 14 | Online Ordering | Verified | Pass | Migration `0017` live on Supabase, public QR menu (`/menu/[orgSlug]`), server-verified guest checkout into POS/KDS, order tracking (`/track/[token]`), delivery zones, driver dispatch, HMAC webhook adapter, 5 tests pass. |
| 15 | Staff & Payroll | Verified | Pass | Migration `0018` live on Supabase, employees, shifts, attendance check-in/out & late tracking, decimal-safe payroll runs with `payroll.manage` RLS, 6 tests pass. |
| 16 | Reports | Verified | Pass | Server-side sales, product, payment, branch, COGS, and expense analytics (`/dashboard/reports`), formula-injection-safe CSV export (`/api/reports/export`), print view, 2 tests pass. |
| 17 | Offline POS | Verified | Pass | Migration `0019` live on Supabase, PWA manifest & service worker, typed IndexedDB catalog/outbox, manual payment verification, idempotent `/api/pos/offline-sync` with conflict tracking, JSON recovery backup, 4 tests pass. |
| 18 | Subscriptions | Verified | Pass | Migration `0020` live on Supabase, configurable Basic/Pro/Business/Enterprise plans, server-side module & limit entitlements, coupons, manual invoice verification, zero-deletion read-only expiry policy, 4 tests pass. |
| 19 | Lifetime Licensing | Verified | Pass | Migration `0021` live on Supabase, Ed25519 server-only signing & public-key verification, Local/Hybrid/Cloud tiers, device binding & transfers, `/api/licenses/verify`, `/dashboard/licensing`, 3 tests pass. |
| 20 | Super Admin | Verified | Pass | Migration `0022` live on Supabase, strict `platform_admins` RBAC (`super_admin`, `billing_admin`, `support_agent`), `/admin` control panel, immutable `platform_audit_logs`, tenant financial isolation, 2 tests pass. |
| 21 | Integrations | Verified | Pass | Migration `0023` live on Supabase, in-app operational alerts & live scanner, honest provider adapter status (Email/SMS/WhatsApp/Order & Billing payments), HMAC-SHA256 webhooks, `/dashboard/notifications`, 3 tests pass. |
| 22 | Audit | Verified | Pass | Automated security, RLS, secret-hygiene, XSS, and money-type invariant audit (`tests/audit-invariants.test.ts` + `FINAL_AUDIT.md`, `SECURITY_AUDIT.md`, `PERFORMANCE_AUDIT.md`, `KNOWN_LIMITATIONS.md`), 4 tests pass. |
| 23 | Deployment | Verified | Pass | Updated `.env.example`, added `vercel.json` security/SW headers, created all 8 operational & role guides (`DEPLOYMENT_GUIDE`, `BACKUP_RESTORE`, `USER/OWNER/CASHIER/KITCHEN/ADMIN_GUIDE`, `RELEASE_CHECKLIST`) with honest pre-launch blockers. |
