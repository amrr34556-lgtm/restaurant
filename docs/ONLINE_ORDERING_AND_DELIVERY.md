# RestoraX — Online Ordering, QR Menu & Delivery (Task 14)

## Database Migration (`0017_delivery_and_online_orders.sql` — Live on Supabase)
- `public.delivery_zones` — Branch-scoped delivery zones with `delivery_fee`, `min_order_amount`, and `estimated_minutes`.
- `public.delivery_assignments` — Driver dispatch assignments (`pending`, `assigned`, `picked_up`, `on_the_way`, `delivered`, `failed`) linked 1:1 to delivery orders.
- Extends `public.orders` with `order_source` (`pos`, `qr_menu`, `online`), cryptographically random `tracking_token`, `delivery_address`, and `delivery_zone_id`.
- **Scoped Public RPCs (Zero Direct `anon` Table Exposure):**
  - `public.get_public_qr_menu(org_slug, branch_code)` — Returns only active public menu branding, categories, available products, variants, and active delivery zones.
  - `public.place_public_online_order(...)` — Idempotent guest checkout that inserts directly into `public.orders` (`status = 'confirmed'`, triggering immediate POS & KDS visibility) and creates `delivery_assignments` when `order_type = 'delivery'`.
  - `public.get_public_order_status(tracking_token)` — Returns order status, items, and driver dispatch status strictly for that secret token.

## Payment Provider Adapter (`src/lib/payments/provider-adapter.ts`)
- Defines `OnlinePaymentProviderAdapter` with timing-safe HMAC-SHA256 webhook signature verification (`verifyHmacSha256Signature`) and server-side transaction verification contract.
- Ships with `ManualPaymentFallbackAdapter` (Cash on Delivery / Pay at Counter / Manual Transfer). No external online payment gateway is claimed live without real credentials and verified sandbox/live testing.

## Routes
- **Public QR Menu:** `/menu/[orgSlug]?branch=[branchCode]`
- **Public Order Tracker:** `/track/[token]`
- **Restaurant Dispatch Console:** `/dashboard/delivery`
