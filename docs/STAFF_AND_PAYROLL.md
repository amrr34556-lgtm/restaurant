# RestoraX — Staff, Attendance, Shifts & Payroll (Task 15)

## Scope
- **Migration:** `supabase/migrations/0018_staff_attendance_payroll.sql` (live on Supabase)
- **Tables:** `employees`, `staff_shifts`, `attendance_logs`, `payroll_runs`, `payroll_items`
- **Routes:** `/dashboard/staff`

## Key Security & Business Rules
- **Salary & Payroll Isolation:** `payroll_runs` and `payroll_items` are strictly restricted via PostgreSQL RLS to users holding the `payroll.manage` organization permission (owners and authorized HR/payroll managers).
- **Attendance Math (`src/lib/validation/staff.ts`):** `computeAttendanceMetrics()` validates check-out > check-in, computes worked minutes, and flags arrivals > 10 minutes past scheduled shift start as `late`.
- **Payroll Calculation:** `calculatePayrollNet()` uses BigInt fixed-point decimal arithmetic (`base + allowances + (overtimeHours * overtimeRate) - advances - deductions`, floored at `0.00`).
- **Statutory Disclaimer:** Payroll formulas, allowances, and deductions are configurable per organization. RestoraX does not claim jurisdiction-specific tax or statutory labor compliance out of the box.
