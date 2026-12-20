# RestoraX — Dining Areas, Tables & Reservations (Task 05)

## Database Migration (`0007_tables_and_dining_areas.sql`)
Adds 4 branch-scoped, RLS-protected tables and 3 concurrency-safe atomic RPCs:
- `public.dining_areas` — Floor sections per branch (e.g., Main Hall, Rooftop, Family Section).
- `public.dining_tables` — Tables with capacity, shape, coordinates, `status` (`available`, `occupied`, `reserved`, `cleaning`, `unavailable`), `assigned_waiter_id`, `merged_into_table_id`, unique non-null `active_order_id`, and optimistic concurrency `version`.
- `public.table_reservations` — Guest reservations with UTC `reserved_for`, party size, duration, optional preferred table, and status workflow (`pending`, `confirmed`, `seated`, `completed`, `cancelled`, `no_show`).
- `public.table_events` — Append-only audit history of table opens, releases, transfers, merges, split-bill events, waiter assignments, and seated reservations.
- Permissions seeded: `tables.read`, `tables.manage`, `reservations.manage`.

## Concurrency & Branch Isolation
- Every table enforces `private.has_branch_access(organization_id, branch_id)` in PostgreSQL RLS so staff cannot view or mutate tables in unauthorized branches.
- `public.transition_table_status` locks the table row (`FOR UPDATE`), checks `version = p_expected_version` to reject stale concurrent updates, prevents opening an already-occupied table, increments `version`, and logs an immutable `table_events` entry.
- `public.transfer_table_session` and `public.merge_tables_session` lock both tables in deterministic UUID order (`ORDER BY id FOR UPDATE`) to prevent deadlocks, validate branch & status preconditions, and record audit events atomically.

## Optional Takeaway-Only Support
- If `organization_settings.table_management_enabled` is `false`, `/dashboard/tables` displays a clear takeaway-only notice with a link to Restaurant Settings instead of forcing dining table setup.
