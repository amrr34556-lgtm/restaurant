# RestoraX — Platform Super Admin Guide

## Access & Role Hierarchy (`/admin`)
Access to `/admin` is strictly restricted to active rows in `public.platform_admins`:
- **`super_admin`:** Full platform oversight, organization status control, billing verification, lifetime license issuance/revocation, platform settings, and audit log viewing.
- **`billing_admin`:** Organization status control, manual invoice verification, subscription activation, lifetime license issuance/revocation, and audit log viewing.
- **`support_agent`:** View organizations and manage support tickets only. Cannot alter billing, plans, or licenses.

> **Tenant Data Boundary:** Platform administrators cannot silently edit or delete restaurant business/financial records (`orders`, `payments`, `expenses`, `cash_movements`).

## Core Workflows
1. **Verify Manual Subscription Payment:** Review pending invoices in `/admin`, confirm bank/transfer receipt off-platform, and click **Mark Paid**. This updates `billing_invoices`, activates `organization_subscriptions`, and logs an immutable audit entry.
2. **Issue & Revoke Lifetime Licenses:** Select the tenant organization and license tier (`Lifetime Local`, `Lifetime Hybrid`, or `Lifetime Cloud`) and click **Issue Signed Key**. Keys are signed server-side using Ed25519. Revoked licenses are rejected on next online verification (`/api/licenses/verify`).
3. **Organization Suspension:** Suspend non-compliant or delinquent tenants from the Organization Directory (tenant data enters read-only protection and is never silently deleted).
4. **Audit Review:** Inspect the **Privileged Platform Audit Log** for full accountability across all admin actions.
