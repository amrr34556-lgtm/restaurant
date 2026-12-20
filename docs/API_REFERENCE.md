# RestoraX — API & Server Action Reference

## Route Handlers
- `GET /api/health` — Returns service health JSON (`status`, `service`, `supabaseConfigured`, `timestamp`).
- `GET /auth/callback` — Exchanges Supabase auth `code` query parameter for a server session cookie and redirects to a validated internal path (`next`).

## Server Actions (`src/app/auth/actions.ts`)
- `registerAction(prevState, formData)` — Validates with `registerSchema`, calls `supabase.auth.signUp`, redirects to `/onboarding` or displays email confirmation notice.
- `loginAction(prevState, formData)` — Validates with `loginSchema`, calls `supabase.auth.signInWithPassword`, redirects to safe `next` or `/dashboard`.
- `logoutAction()` — Signs out via `supabase.auth.signOut()` and redirects to `/login`.
- `completeOnboardingAction(prevState, formData)` — Validates with `onboardingSchema`, verifies authenticated user, invokes atomic RPC `public.create_organization_with_branch`, and redirects to `/dashboard`.

## Database RPCs
- `public.create_organization_with_branch(p_org_name, p_org_slug, p_business_type, p_branch_name, p_branch_code, p_currency_code, p_currency_symbol, p_timezone, p_country_code)` — Authenticated-only transactional provisioning of organization, settings, primary branch, and owner membership.
