# RestoraX — Security Audit Report (Task 22)

## Threat Surface Verification
1. **Multi-Tenant Isolation (PostgreSQL RLS):**
   - Verified programmatically via `tests/audit-invariants.test.ts`: every `public.*` table created across migrations `0001` through `0023` enables `ROW LEVEL SECURITY`.
   - All tenant tables scope access via `private.is_org_member(organization_id)`, `private.has_org_permission(...)`, or `private.has_branch_access(organization_id, branch_id)`.
   - Anonymous (`anon`) access is restricted strictly to published public QR menu data and token-scoped order tracking.
2. **Privilege Escalation Prevention:**
   - Payroll (`payroll_runs`, `payroll_items`) requires `payroll.manage`.
   - Expense approvals require `finance.approve`.
   - Platform administration (`/admin`) requires an active row in `public.platform_admins`; `support_agent` cannot modify plans, billing invoices, or licenses.
   - Platform admins have no write policies on tenant financial records (`orders`, `payments`, `expenses`).
3. **Secret & Key Hygiene:**
   - Verified zero exposure of `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, or `LICENSE_SIGNING_PRIVATE_KEY` in client bundles or `NEXT_PUBLIC_*` variables.
4. **Injection & XSS Controls:**
   - Parameterized Supabase SDK and PostgreSQL RPC calls throughout; zero raw SQL string interpolation.
   - Zero `dangerouslySetInnerHTML` usage across `src/`.
   - CSV exports escape leading `=`, `+`, `-`, `@` characters against formula injection.
5. **Webhook & Payment Integrity:**
   - Webhook signatures use HMAC-SHA256 verified with `crypto.timingSafeEqual`.
   - Offline and manual JazzCash/Easypaisa payments are explicitly labeled `manual` and never misrepresented as gateway-verified.
6. **File Uploads:**
   - Logo and product image uploads validate MIME types and size limits server-side before writing to Supabase Storage.
