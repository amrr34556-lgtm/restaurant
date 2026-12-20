# RestoraX — System Architecture

## Technology Stack
- **Frontend:** Next.js 16.5.3 (App Router), React 19, TypeScript (`strict: true`), Tailwind CSS 4, Lucide React
- **Validation:** Zod (`src/lib/env.ts`, `src/lib/validation/auth.ts`)
- **Backend & Database:** Supabase PostgreSQL + Supabase Auth (`@supabase/supabase-js`, `@supabase/ssr`)
- **Testing:** Vitest (`tests/`)

## Multi-Tenant Architecture
- Every tenant business record is scoped by `organization_id` (and `branch_id` for branch-specific records).
- Users authenticate via Supabase Auth (`auth.users`) and receive an auto-provisioned `public.profiles` row via `on_auth_user_created` trigger.
- Access control is enforced at two layers:
  1. **PostgreSQL Row-Level Security (RLS):** Every table in `public` has RLS enabled. Helper predicates (`private.is_org_member`, `private.has_org_permission`, `private.has_branch_access`) live in the non-exposed `private` schema.
  2. **Server-Side Application Guards:** `src/proxy.ts` refreshes Supabase sessions and protects `/dashboard` and `/onboarding`; `src/lib/auth/context.ts` resolves `TenantContext` server-side via `requireAuth()` and `requireTenantContext()`.

## Atomic Onboarding Flow
`public.create_organization_with_branch(...)` executes in a single database transaction:
1. Verifies `auth.uid()` is authenticated.
2. Ensures a `public.profiles` row exists.
3. Creates `public.organizations` and `public.organization_settings`.
4. Creates the primary `public.branches` row (`is_primary = true`).
5. Creates `public.organization_memberships` (`is_owner = true`, `all_branches = true`).
6. Links membership to the primary branch (`public.membership_branches`) and assigns the system `owner` role (`public.membership_roles`).
7. Updates `profiles.default_organization_id`.
