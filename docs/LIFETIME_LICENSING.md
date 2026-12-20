# RestoraX — Lifetime License System (Task 19)

## Scope
- **Migration:** `supabase/migrations/0021_lifetime_licensing.sql` (live on Supabase: `licenses`, `license_devices`, `license_audit_logs`)
- **Cryptography & Policy:** `src/lib/licensing/crypto.ts` (Ed25519 signing/verification, product tier definitions, device/update/support policy)
- **Online Verification API:** `POST /api/licenses/verify`
- **Tenant UI:** `/dashboard/licensing`

## License Tiers
- **Lifetime Local (`lifetime_local`):** 1 device, 1 branch, local PWA POS, 12m updates, 6m support, 1 transfer per 90 days.
- **Lifetime Hybrid (`lifetime_hybrid`):** 3 devices, 3 branches, local POS + 12m managed cloud sync, 24m updates, 12m support.
- **Lifetime Cloud (`lifetime_cloud`):** 10 devices, 10 branches, managed cloud hosting + 60m updates, 24m support.

## Security & Honest Browser Limitations
- **Server-Only Private Key:** Ed25519 private signing keys (`LICENSE_SIGNING_PRIVATE_KEY`) stay strictly on the trusted server and are never exposed to client bundles.
- **Offline vs Online Verification:** Offline verification validates the Ed25519 signature against the public key. Because a browser-based offline client cannot be made completely tamper-proof against local clock or binary modification, RestoraX re-verifies revocation and active device limits against `POST /api/licenses/verify` whenever internet connectivity is present.
