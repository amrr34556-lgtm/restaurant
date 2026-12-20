# RestoraX — Production Deployment Guide

## 1. Environments
Maintain three isolated environments with separate Supabase projects:
- **Development:** Local Next.js (`http://localhost:3000`) connected to a dev Supabase project via `.env.local`.
- **Staging:** Preview deployment (`https://staging.restorax.yourdomain.com`) connected to a staging Supabase project for migration rehearsals, QA, and E2E testing.
- **Production:** Managed Node.js / Vercel hosting (`https://app.restorax.yourdomain.com`) with HTTPS/TLS 1.2+ enforced, connected to the production Supabase project.

## 2. Supabase Project Configuration
1. **Apply Migrations:** Run `npm run db:migrate` against the target `DATABASE_URL` (use the Supabase IPv4 Session Pooler URI if the build host is IPv4-only). All 24 migrations (`0001`–`0023`) are tracked in `private.schema_migrations`.
2. **Verify RLS:** Confirm every table in `public` has Row-Level Security enabled (automated check: `npm test -- tests/audit-invariants.test.ts`).
3. **Storage Buckets:** Verify `restaurant-assets` (public read, org-scoped authenticated upload) exists as created by `0004b_onboarding_and_storage.sql`.
4. **Auth Redirect URLs:** In Supabase Dashboard → Authentication → URL Configuration:
   - Site URL: `https://app.restorax.yourdomain.com`
   - Redirect URLs: `https://app.restorax.yourdomain.com/auth/callback`
5. **Email Provider:** Configure custom SMTP (e.g., Resend / Postmark / SES) in Supabase Auth settings for production verification & password-reset emails (do not rely on Supabase's default rate-limited dev mailer).
6. **Bootstrap First Super Admin:** Insert the platform operator's `auth.users.id` into `public.platform_admins` with `role = 'super_admin'` directly via SQL Editor.

## 3. Application Environment Variables
Configure all required variables from `.env.example` in your hosting platform (Vercel Project Settings → Environment Variables):
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_APP_URL`
- `LICENSE_SIGNING_PRIVATE_KEY` & `LICENSE_SIGNING_PUBLIC_KEY` (server-only Ed25519 PEM keys; **required** before issuing commercial lifetime licenses)
- Optional server-only provider credentials (`RESEND_API_KEY` / `SMTP_*`, `ORDER_PAYMENT_WEBHOOK_SECRET`, etc.).

## 4. Build, Domain & SSL
- Build command: `npm run build` (Next.js 16.5.3 Turbopack; `vercel.json` applies security headers and `Service-Worker-Allowed` for `/sw.js`).
- Health endpoint: `GET /api/health` returns `{ status: "ok", service: "restorax", supabaseConfigured: true }`.
- Point DNS (`A`/`CNAME`) to your host and verify TLS certificate issuance before enabling the PWA Service Worker (Service Workers require HTTPS in production).

## 5. Error Monitoring & Structured Logs
- Connect Vercel Log Drains or your Node host's stdout collector to a centralized log sink (e.g., Datadog, Better Stack, or Sentry).
- Monitor HTTP 5xx rates on `/api/pos/offline-sync`, `/api/reports/export`, and `/api/licenses/verify`, plus Supabase slow-query logs.
