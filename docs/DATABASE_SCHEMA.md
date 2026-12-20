# RestoraX — Database Schema

All timestamps use `timestamptz` (UTC). Monetary and tax rates use `numeric`. Row-Level Security (RLS) is enabled on all tables in `public`.

## Migration 0001 — Extensions & Helpers
- Extension `pgcrypto` (in `extensions` schema)
- Non-exposed schema `private`
- `private.set_updated_at()` trigger function
- `private.normalize_slug(text)` immutable helper

## Migration 0002 — Profiles & Organizations
- `public.profiles`: 1:1 with `auth.users(id)` (auto-created by `on_auth_user_created` trigger)
- `public.organizations`: Multi-tenant restaurant organization root (`owner_user_id`, `slug`, `business_type`, `status`, `onboarding_completed`, `onboarding_step`)
- `public.organization_settings`: 1:1 with `organizations` (`currency_code`, `currency_symbol`, `timezone`, `country_code`, `default_tax_rate numeric(6,4)`, `tax_inclusive`, `order_number_prefix`, `receipt_paper_width_mm`, etc.)

## Migration 0003 — Branches & Memberships
- `public.branches`: Branch records scoped to `organization_id` with unique `(organization_id, code)` and partial unique index enforcing at most one `is_primary = true` branch per organization
- `public.organization_memberships`: User membership in an organization (`is_owner`, `all_branches`, `default_branch_id`, `status`)
- `public.membership_branches`: Explicit branch grants for branch-scoped memberships

## Migration 0004 — Roles, Permissions, RLS & Onboarding RPC
- `public.permissions`: Baseline permission catalog (17 seeded permissions)
- `public.roles`: System roles (`organization_id is null`: `owner`, `admin`, `manager`, `cashier`, `waiter`, `kitchen_staff`, `inventory_manager`, `accountant`) and custom per-organization roles
- `public.role_permissions`: Role-to-permission join table
- `public.membership_roles`: Membership-to-role join table
- `private.is_org_member(uuid)`, `private.has_org_permission(uuid, text)`, `private.has_branch_access(uuid, uuid)`
- `public.create_organization_with_branch(...)`: Atomic onboarding RPC
