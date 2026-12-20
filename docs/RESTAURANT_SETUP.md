# RestoraX — Restaurant Setup, Onboarding & Branch Settings (Task 02)

## 12-Step Resumable Onboarding Wizard (`/onboarding`)
Owners complete setup across 12 structured steps:
1. **Restaurant Information** — Restaurant name, unique workspace slug, legal name, contact email/phone, address.
2. **Restaurant Type** — `restaurant`, `cafe`, `fast_food`, `bakery`, `takeaway`, `food_court`, `cloud_kitchen`, `hotel`, or `other`.
3. **Primary Branch Information** — Branch name, branch code, city, address, phone, email. Submitting Step 3 atomically provisions the organization, settings, primary branch, and owner membership via `public.create_organization_with_branch`.
4. **Currency** — ISO 3-letter currency code and display symbol (default `PKR` / `Rs`).
5. **Timezone** — Operating timezone (database timestamps remain UTC).
6. **Country & Date Format** — ISO 2-letter country code and display format (`DD/MM/YYYY`, `MM/DD/YYYY`, `YYYY-MM-DD`).
7. **Language** — Primary interface language (`en`, `ur`, `ar`).
8. **Tax Settings** — Tax toggle, default tax rate (`numeric(6,4)`), exclusive vs. inclusive tax mode.
9. **Receipt Settings** — Order number prefix, 58mm / 80mm thermal paper width, receipt header and footer.
10. **Operating Hours** — Weekly Mon–Sun open/close/closed schedule stored on the primary branch.
11. **Table Management Configuration** — Enable/disable dining table management and choose default POS order type.
12. **Complete Setup** — Summary review that marks `organizations.onboarding_completed = true`.

### Resume Behavior
- Every step persists `organizations.onboarding_step` to PostgreSQL.
- If an owner exits mid-setup, the dashboard displays a "Resume Onboarding" banner and `/onboarding` automatically resumes at the saved step with previously entered values pre-populated.

## Restaurant Settings Module (`/dashboard/settings`)
- **Restaurant Profile:** Updates `organizations` and `organization_settings` (requires `org.update` permission).
- **Logo Upload:** Validates MIME type (`image/png`, `image/jpeg`, `image/webp`) and file size (max 2 MB) server-side via `validateLogoFile()`, uploads to Supabase Storage bucket `organization-assets` at `<organization_id>/logo.<ext>` with `upsert: true`, and stores the public URL on `organization_settings.logo_url`.
- **Regional, Tax & Receipt Preferences:** Server-side Zod validation (`regionalSettingsSchema`, `taxSettingsSchema`, `receiptAndOrderSettingsSchema`) with strict tenant RLS.

## Multi-Branch Management & Branch Selector (`/dashboard/branches`)
- **Authorized Branch Selector:** Topbar selector (`BranchSelector`) lists only RLS-authorized active branches for the signed-in user and persists selection in an `HttpOnly` cookie (`restorax_active_branch`) verified server-side on every request.
- **Branch CRUD & Operating Hours:** Users with `branch.create` / `branch.update` permissions can add branches, update branch profiles, toggle non-primary branch status, and edit weekly Mon–Sun operating hours.

## Storage Migration (`0004b_onboarding_and_storage.sql`)
Run `supabase/migrations/0004b_onboarding_and_storage.sql` in the Supabase SQL Editor (or via `npm run db:migrate` with an IPv4 Session Pooler URI) to create the `organization-assets` bucket and tenant-scoped `INSERT`, `SELECT`, `UPDATE`, and `DELETE` storage RLS policies.
