# RestoraX — Subscriptions, Billing & Plan Entitlements (Task 18)

## Scope
- **Migration:** `supabase/migrations/0020_subscriptions_and_billing.sql` (live on Supabase: `subscription_plans`, `coupons`, `organization_subscriptions`, `billing_invoices`)
- **Entitlements Engine:** `src/lib/billing/entitlements.ts`
- **Server Actions:** `src/app/(dashboard)/dashboard/billing/actions.ts`
- **UI:** `/dashboard/billing`

## Configurable Plans
Seeded in `subscription_plans` and configurable by platform administrators:
- **Basic** (1 branch, 5 users, 1 POS device, 200 products)
- **Professional** (3 branches, 20 users, 3 POS devices, 1,000 products — adds Inventory, KDS, Online Ordering)
- **Business** (10 branches, 75 users, 10 POS devices, 5,000 products)
- **Enterprise** (100 branches, 500 users, 100 POS devices, 50,000 products)

## Server-Side Enforcement & Billing Policy
- `evaluateSubscriptionAccess()`, `checkModuleEntitlement()`, and `checkLimitEntitlement()` enforce plan limits and module access on the server (never relying solely on hidden UI links).
- **Manual Invoice Fallback:** `manualInvoiceBillingAdapter` creates `pending` invoices (`payment_verification_mode = 'manual'`). RLS enforces that tenant users can only insert `pending` invoices — paid subscriptions are never activated without verified payment confirmation.
- **Data Retention on Expiry:** Expired, suspended, or cancelled subscriptions transition to `read_only` mode. Tenant restaurant data is never silently deleted.
