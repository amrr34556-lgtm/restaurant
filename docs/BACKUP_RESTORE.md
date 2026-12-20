# RestoraX — Backup, Restore & Disaster Recovery Guide

> **Important Honesty Notice:** Automated daily backups and Point-in-Time Recovery (PITR) are **NOT** assumed to be active until explicitly verified on your chosen Supabase billing plan (Supabase Free plan does not include automated daily backups; Pro+ includes daily backups and optional PITR).

## 1. PostgreSQL Database Backups
- **Managed Plan:** Enable Supabase Daily Backups (Pro plan) and PITR (for commercial multi-tenant production). Verify the latest snapshot timestamp in Supabase Dashboard → Database → Backups.
- **Independent Logical Export (`pg_dump`):**
  ```bash
  pg_dump "$DATABASE_URL" --format=custom --no-owner --no-acl -f restorax_$(date +%F).dump
  ```
  Store encrypted backups in off-site object storage (e.g., S3/R2 with versioning and encryption).

## 2. Database Restore Procedure
1. Provision a clean target PostgreSQL instance (always rehearse on Staging first).
2. Restore the dump:
   ```bash
   pg_restore --clean --if-exists --no-owner --no-acl -d "$TARGET_DATABASE_URL" restorax_YYYY-MM-DD.dump
   ```
3. Verify `private.schema_migrations` matches the deployed application version and run `npm test -- tests/audit-invariants.test.ts`.

## 3. Migration Rollback Strategy
- RestoraX uses forward-only additive SQL migrations (`0001`–`0023`).
- Never drop financial/ledger columns in place. To roll back a schema deployment safely:
  1. Deploy the previous application release first (backward-compatible).
  2. Apply a targeted compensating migration if needed, or restore from the pre-migration snapshot taken before running `npm run db:migrate`.

## 4. Storage & Offline POS Recovery
- **Supabase Storage (`restaurant-assets`):** Periodically sync logos and product images to an off-site backup bucket using S3-compatible tooling.
- **Offline POS Local Backup:** Cashiers on single-computer offline POS terminals can export `.json` local snapshots from `/dashboard/offline-pos` → **Export Local Backup** and restore them after browser recovery.

## 5. Recovery Drill Schedule
- Conduct a quarterly Staging restore drill: restore the latest backup into Staging, verify order totals, payment reconciliation, inventory balances, and RLS isolation, and record the RTO/RPO result.
