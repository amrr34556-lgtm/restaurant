# RestoraX — Kitchen Display System (Task 08)

## Database Migration (`0011_kitchen_stations_and_tickets.sql` — Live on Supabase)
- `public.kitchen_stations` — Configurable per-branch kitchen stations (`main_kitchen`, `grill`, `drinks`, `bakery`, `dessert`, or custom codes) with configurable warning and critical delay thresholds.
- `public.kitchen_tickets` — Station-routed tickets with `unique (order_id, station_code)` preventing duplicate tickets on retried or repeated events.
- `public.kitchen_ticket_items` — Item-level kitchen checklist with modifiers and special instructions (`unique (ticket_id, order_item_id)`).
- `public.kitchen_ticket_events` — Append-only audit history of every status change.
- **Automatic POS → KDS Routing:** Triggers on `orders` and `order_items` invoke `public.route_order_to_kitchen(order_id)` whenever an order is confirmed, grouping items by `preparation_station` (skipping `none`). Cancelling an order automatically marks its active kitchen tickets and items as `cancelled`.
- **KDS → POS Sync:** `public.transition_kitchen_ticket_status` updates ticket & item statuses, logs an audit event, and aggregates status back to `public.orders` (`preparing` → `ready` when all active station tickets are ready → `served` when all are served).

## Realtime & Connectivity Resilience (`/dashboard/kds`)
- Subscribes to `public.kitchen_tickets` via Supabase Realtime (`postgres_changes` filtered by `branch_id`).
- Runs a built-in 10-second `router.refresh()` polling fallback and manual Refresh button so temporary connectivity drops never lose tickets.
- Live 1-second preparation timers highlight warning (amber) and delayed/critical (red) orders automatically.
