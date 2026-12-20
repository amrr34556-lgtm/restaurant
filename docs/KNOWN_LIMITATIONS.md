# RestoraX — Known Limitations

1. **IPv4-only local connectivity to Supabase Direct Host:** `db.gxieqqjxttgstxfidcba.supabase.co` resolves only to an IPv6 (`AAAA`) address. Local CLI/Node migration execution on IPv4 networks requires the Supabase **Session Pooler** URI (`*.pooler.supabase.com:5432`) from Supabase Dashboard → Connect.
2. **Supabase Publishable/Anon Key Not Yet Set:** `.env.local` currently has an empty `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Live auth and onboarding cannot execute until this key is added from Supabase Project Settings → API Keys.
3. **Single-Task Scope (Task 01):** Modules for full 12-step onboarding, product catalog, POS, payments, KDS, inventory, recipes, purchasing, finance, CRM, online ordering, payroll, reports, offline PWA, subscriptions, licensing, and Super Admin are scheduled in Tasks 02–23.
