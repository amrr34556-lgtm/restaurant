# RestoraX — Super Admin & Platform Control Panel (Task 20)

## Scope
- **Migration:** `supabase/migrations/0022_super_admin_and_platform.sql` (live on Supabase: `platform_admins`, `platform_support_tickets`, `platform_settings`, `platform_audit_logs`, `private.is_platform_admin()`)
- **Auth Guard:** `src/lib/admin/auth.ts`
- **Server Actions:** `src/app/admin/actions.ts`
- **Route:** `/admin`

## Security Architecture
- **Strict Role Separation:** Platform roles (`super_admin`, `billing_admin`, `support_agent`) are stored in `public.platform_admins` and enforced both in Next.js Server Components/Actions and PostgreSQL RLS via `private.is_platform_admin(allowed_roles)`.
- **Non-Admin Lockdown:** Regular tenant owners, managers, and cashiers cannot view or mutate platform tables or `/admin`.
- **Support Agent Restriction:** `support_agent` cannot suspend organizations, approve billing invoices, or issue/revoke lifetime licenses.
- **Tenant Financial Protection:** Platform administrators have **no write RLS policies** on tenant restaurant financial tables (`orders`, `payments`, `expenses`, `cash_movements`), preventing silent modification of restaurant business records.
- **Immutable Audit Trail:** Every privileged platform action logs `actor_user_id`, `actor_role`, `action`, `target_type`, `target_id`, and `details` to `platform_audit_logs`.
