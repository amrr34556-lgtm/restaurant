# RestoraX — Notifications & External Integrations (Task 21)

## Scope
- **Migration:** `supabase/migrations/0023_notifications_and_integrations.sql` (live on Supabase: `notifications`, `notification_deliveries`, `integration_configs`, `webhook_endpoints`)
- **Provider Adapters:** `src/lib/integrations/providers.ts`
- **UI:** `/dashboard/notifications`

## Architecture
- **In-App Notifications:** Supports `low_stock`, `new_order`, `kitchen_delay`, `subscription_expiry`, `failed_sync`, `payment_status`, and `system_alert` with real database alert scanning.
- **Provider Interfaces:** Separate server-side adapters for Email (`SMTP_HOST` / `RESEND_API_KEY`), SMS (`SMS_PROVIDER_API_KEY`), Official WhatsApp Cloud API (`WHATSAPP_CLOUD_ACCESS_TOKEN`), Customer Order Payments, and SaaS Subscription Billing Payments. Unconfigured adapters honestly report `unconfigured` rather than fabricating keys or live connections.
- **Signed Webhooks:** HTTPS-only endpoints with HMAC-SHA256 signing (`signWebhookPayload`) and constant-time verification (`verifyWebhookSignature`).
- **Idempotent Delivery Tracking:** `notification_deliveries` enforces `unique (organization_id, idempotency_key)` and logs failed attempts for safe retry.
