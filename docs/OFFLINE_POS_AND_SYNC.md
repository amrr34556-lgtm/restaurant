# RestoraX — Offline-First PWA & Single-Computer POS (Task 17)

## Scope
- **Migration:** `supabase/migrations/0019_offline_pos_sync.sql` (live on Supabase: `pos_devices`, `offline_sync_events`)
- **PWA Assets:** `public/manifest.webmanifest`, `public/sw.js`, `public/icons/icon-192.svg`, `public/icons/icon-512.svg`
- **Local Database:** `src/lib/offline/db.ts` (typed zero-dependency IndexedDB storage)
- **Sync API:** `POST /api/pos/offline-sync`
- **UI:** `/dashboard/offline-pos`

## Architecture & Single-Computer Scope
- Designed for **one designated POS computer per branch/organization** (multi-device LAN sync is intentionally out of scope for this release).
- **App Shell Caching:** `public/sw.js` caches `/dashboard/offline-pos`, the manifest, icons, and Next.js static chunks. Service worker updates never clear IndexedDB outbox records.
- **Outbox Pattern:** Every offline order generates a UUID `localId`, a deterministic `idempotencyKey`, calculates totals with the same BigInt decimal engine used on the server, marks payments as `paymentVerificationMode: 'manual'` (never falsely claiming gateway verification), and persists to IndexedDB across page refreshes and browser restarts.
- **Idempotent Sync & Conflict Policy:** `POST /api/pos/offline-sync` checks `offline_sync_events(organization_id, idempotency_key)` first so retries never duplicate orders. Authoritative server totals are computed via `submitPosOrderAction`. If an offline snapshot's price differs from the server's authoritative total or fails validation, a `conflict` event is recorded in `offline_sync_events` rather than silently overwriting completed financial data.

## Browser Storage Limitations & Recovery
- IndexedDB is tied to the local computer and browser profile. Clearing site data, uninstalling the browser, or hardware failure will permanently erase unsynced orders.
- Operators are warned whenever unsynced orders exist and can export/restore a `.json` local recovery snapshot at any time.
- Printing uses browser print (`window.print()`) with thermal-friendly receipt markup; direct ESC/POS hardware printing is not claimed.
