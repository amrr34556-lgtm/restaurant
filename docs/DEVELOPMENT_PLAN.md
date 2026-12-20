# RestoraX — Development Plan

RestoraX is developed strictly one task at a time following the 23-task commercial playbook:

1. **Task 01 (Current):** Project Foundation, Authentication & Multi-Tenant Database (`0001`–`0004`)
2. **Task 02:** Restaurant Onboarding & Branch Settings
3. **Task 03:** Product Catalog, Categories & Menu Management (`0005`)
4. **Task 04:** Product Variants, Modifiers, Tax & Pricing Engine (`0006`)
5. **Task 05:** Dining Areas, Tables & Reservations (`0007`)
6. **Task 06:** Core POS & Order Management (`0008`)
7. **Task 07:** Payments, Refunds, Cash Register & Receipts (`0009`–`0010`)
8. **Task 08:** Kitchen Display System (`0011`)
9. **Task 09:** Inventory, Stock & Unit Management (`0012`)
10. **Task 10:** Recipes, Ingredient Costing & Wastage (`0013`)
11. **Task 11:** Suppliers, Purchase Orders & Goods Receiving (`0014`)
12. **Task 12:** Expenses, Finance & Cash Flow
13. **Task 13:** Customer CRM & Loyalty (`0015`)
14. **Task 14:** Online Ordering, QR Menu & Delivery (`0017`)
15. **Task 15:** Staff, Attendance, Shifts & Payroll
16. **Task 16:** Reports, Analytics & Owner Dashboard
17. **Task 17:** Offline-First PWA & Single-Computer POS
18. **Task 18:** Subscriptions, Billing & Plan Entitlements
19. **Task 19:** Lifetime License System
20. **Task 20:** Super Admin & Platform Control Panel
21. **Task 21:** Notifications & External Integrations
22. **Task 22:** Full Quality, Security & Performance Audit
23. **Task 23:** Production Deployment & Handover

**Gate rule:** Task 02 must not begin until Task 01 live database migrations, auth flows, and cross-tenant RLS isolation are verified end-to-end.
