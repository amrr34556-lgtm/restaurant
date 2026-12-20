# RestoraX — Kitchen Display (KDS) Guide

## Operating the Kitchen Display (`/dashboard/kds`)
1. **Station Filter:** Select your assigned preparation station (`Main Kitchen`, `Grill`, `Drinks`, `Bakery`, `Dessert`, or custom station) to view only relevant tickets.
2. **Incoming Tickets:** Orders sent from the POS or QR Online Ordering appear automatically via Supabase Realtime, with an automatic 10-second polling fallback if connectivity flickers.
3. **Ticket Lifecycle:**
   - **New → Accepted:** Acknowledge receipt of the ticket.
   - **Accepted → Preparing:** Mark when cooking begins.
   - **Preparing → Ready:** Alerts front-of-house/POS that the order is ready for pickup or table service.
   - **Ready → Served:** Moves the ticket to completed history.
4. **Delay Timers:** Tickets automatically highlight when preparation time exceeds warning thresholds so kitchen leads can prioritize delayed orders.
5. **Cancelled Orders:** Cancelled POS orders automatically flag as cancelled on KDS so kitchen staff stop preparation immediately.
