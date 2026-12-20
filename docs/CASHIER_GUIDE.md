# RestoraX — Cashier Guide

## 1. Shift Start — Open Cash Register
- Open `/dashboard/cash-register` at the start of your shift and record your **Opening Cash** count.
- Record any mid-shift cash drops or petty cash payouts using **Cash In / Cash Out** movements.

## 2. Online POS Terminal (`/dashboard/pos`)
1. Select order type (`Dine-in`, `Takeaway`, `Pickup`, `Delivery`, or `Counter`) and assign a table or customer if applicable.
2. Tap products, choose variants and required modifiers, and adjust quantities.
3. Choose **Hold Order**, **Send to Kitchen**, or **Complete Order**. Totals are verified server-side.
4. Record full, partial, or split payments (`Cash`, `Card`, `Bank Transfer`, `JazzCash (Manual)`, `Easypaisa (Manual)`). Note: manual mobile-wallet entries require checking the customer's transaction confirmation before marking paid.
5. Print the 58mm or 80mm thermal receipt via browser print (`/dashboard/orders/<id>/receipt`).

## 3. Offline POS Mode (`/dashboard/offline-pos`)
1. While online at the start of the day, click **Cache Catalog** so products and tax settings are stored in IndexedDB.
2. If internet connectivity drops, continue creating orders and recording manual cash/digital payments locally. Orders survive browser refresh and restarts.
3. When internet returns, orders automatically sync using idempotency keys (or click **Sync Outbox**).
4. **Safety Rule:** Never clear browser site data while pending outbox orders remain. Use **Export Local Backup (.json)** if internet stays down for an extended period.

## 4. Shift End — Close & Reconcile
- Count physical drawer cash in `/dashboard/cash-register`, enter **Closing Count**, and review the calculated **Expected Cash** and **Variance**.
