'use client';

import { useActionState, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Calendar, Clock, DollarSign, Plus, UserCheck } from 'lucide-react';
import {
  checkInEmployeeAction,
  checkOutAttendanceAction,
  createEmployeeAction,
  createPayrollRunAction,
  createShiftAction,
  type StaffActionState,
} from '@/app/(dashboard)/dashboard/staff/actions';
import { formatMoney } from '@/lib/validation/catalog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

export interface EmployeeRow {
  id: string;
  full_name: string;
  phone: string | null;
  role_title: string;
  employment_status: string;
  joining_date: string;
  salary_type: string;
  base_salary: string;
  overtime_rate_per_hour: string;
}

export interface ShiftRow {
  id: string;
  employee_id: string;
  shift_date: string;
  start_time: string;
  end_time: string;
  notes: string | null;
}

export interface AttendanceRow {
  id: string;
  employee_id: string;
  work_date: string;
  check_in_at: string;
  check_out_at: string | null;
  worked_minutes: number;
  status: string;
}

export interface PayrollRunRow {
  id: string;
  period_label: string;
  period_start: string;
  period_end: string;
  status: string;
  total_net_pay: string;
  created_at: string;
}

const initialState: StaffActionState = {};

export function StaffManager({
  employees,
  shifts,
  attendance,
  payrollRuns,
  currencySymbol,
  canManageStaff,
  canManagePayroll,
}: {
  employees: EmployeeRow[];
  shifts: ShiftRow[];
  attendance: AttendanceRow[];
  payrollRuns: PayrollRunRow[];
  currencySymbol: string;
  canManageStaff: boolean;
  canManagePayroll: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<'employees' | 'attendance' | 'shifts' | 'payroll'>('employees');
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<StaffActionState>({});

  const [empState, empAction, empPending] = useActionState(createEmployeeAction, initialState);
  const [shiftState, shiftAction, shiftPending] = useActionState(createShiftAction, initialState);
  const [payState, payAction, payPending] = useActionState(createPayrollRunAction, initialState);

  const empMap = new Map(employees.map((e) => [e.id, e]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <Button
          type="button"
          size="sm"
          variant={tab === 'employees' ? 'default' : 'outline'}
          onClick={() => setTab('employees')}
        >
          <UserCheck className="h-4 w-4" />
          Employees ({employees.length})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'attendance' ? 'default' : 'outline'}
          onClick={() => setTab('attendance')}
        >
          <Clock className="h-4 w-4" />
          Attendance
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'shifts' ? 'default' : 'outline'}
          onClick={() => setTab('shifts')}
        >
          <Calendar className="h-4 w-4" />
          Shifts ({shifts.length})
        </Button>
        {canManagePayroll && (
          <Button
            type="button"
            size="sm"
            variant={tab === 'payroll' ? 'default' : 'outline'}
            onClick={() => setTab('payroll')}
          >
            <DollarSign className="h-4 w-4" />
            Payroll (Restricted)
          </Button>
        )}
      </div>

      {feedback.error && <Alert variant="error">{feedback.error}</Alert>}
      {feedback.success && <Alert variant="success">{feedback.success}</Alert>}

      {tab === 'employees' && (
        <div className="space-y-6">
          {canManageStaff && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Add Employee</CardTitle>
              </CardHeader>
              <CardContent>
                <form action={empAction} className="space-y-3">
                  {empState.error && <Alert variant="error">{empState.error}</Alert>}
                  {empState.success && <Alert variant="success">{empState.success}</Alert>}

                  <div className="grid gap-3 sm:grid-cols-3">
                    <Input name="fullName" placeholder="Full Name *" required disabled={empPending} />
                    <Input name="roleTitle" placeholder="Role (e.g. Head Chef)" required disabled={empPending} />
                    <Input name="phone" placeholder="Phone" disabled={empPending} />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-4">
                    <Input
                      name="joiningDate"
                      type="date"
                      defaultValue={new Date().toISOString().slice(0, 10)}
                      disabled={empPending}
                    />
                    <select
                      name="salaryType"
                      defaultValue="monthly"
                      className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm"
                    >
                      <option value="monthly">Monthly</option>
                      <option value="daily">Daily</option>
                      <option value="hourly">Hourly</option>
                    </select>
                    <Input
                      name="baseSalary"
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder={`Base Salary (${currencySymbol})`}
                      defaultValue="0"
                      disabled={empPending}
                    />
                    <Input
                      name="overtimeRatePerHour"
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Overtime / hr"
                      defaultValue="0"
                      disabled={empPending}
                    />
                  </div>
                  <Button type="submit" size="sm" disabled={empPending}>
                    <Plus className="h-4 w-4" />
                    Add Employee
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white text-sm">
            {employees.length === 0 ? (
              <p className="py-8 text-center text-slate-500">No employees added yet.</p>
            ) : (
              employees.map((e) => (
                <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div>
                    <p className="font-medium text-slate-900">
                      {e.full_name} · <span className="text-slate-600">{e.role_title}</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      Joined {e.joining_date}
                      {e.phone ? ` · ${e.phone}` : ''}
                      {canManagePayroll
                        ? ` · Salary: ${formatMoney(e.base_salary, currencySymbol)} (${e.salary_type})`
                        : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="success">{e.employment_status}</Badge>
                    {canManageStaff && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isPending}
                        onClick={() => {
                          startTransition(async () => {
                            const res = await checkInEmployeeAction(e.id);
                            setFeedback(res);
                            router.refresh();
                          });
                        }}
                      >
                        Check In
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'attendance' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Attendance Logs</CardTitle>
          </CardHeader>
          <CardContent>
            {attendance.length === 0 ? (
              <p className="text-sm text-slate-500">No attendance logs yet.</p>
            ) : (
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-sm">
                {attendance.map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                    <div>
                      <p className="font-medium text-slate-900">
                        {empMap.get(a.employee_id)?.full_name ?? 'Employee'}
                      </p>
                      <p className="text-xs text-slate-500">
                        {a.work_date} · In: {new Date(a.check_in_at).toLocaleTimeString()}
                        {a.check_out_at
                          ? ` · Out: ${new Date(a.check_out_at).toLocaleTimeString()} (${a.worked_minutes}m)`
                          : ' · On Shift'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={a.status === 'late' ? 'warning' : 'success'}>
                        {a.status}
                      </Badge>
                      {canManageStaff && !a.check_out_at && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() => {
                            startTransition(async () => {
                              const res = await checkOutAttendanceAction(a.id, a.check_in_at);
                              setFeedback(res);
                              router.refresh();
                            });
                          }}
                        >
                          Check Out
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'shifts' && (
        <div className="space-y-6">
          {canManageStaff && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Schedule Shift</CardTitle>
              </CardHeader>
              <CardContent>
                <form action={shiftAction} className="space-y-3">
                  {shiftState.error && <Alert variant="error">{shiftState.error}</Alert>}
                  {shiftState.success && <Alert variant="success">{shiftState.success}</Alert>}
                  <div className="grid gap-3 sm:grid-cols-4">
                    <select
                      name="employeeId"
                      required
                      className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm"
                    >
                      <option value="">Employee…</option>
                      {employees.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.full_name}
                        </option>
                      ))}
                    </select>
                    <Input
                      name="shiftDate"
                      type="date"
                      defaultValue={new Date().toISOString().slice(0, 10)}
                      required
                    />
                    <Input name="startTime" type="time" defaultValue="09:00" required />
                    <Input name="endTime" type="time" defaultValue="17:00" required />
                  </div>
                  <Button type="submit" size="sm" disabled={shiftPending}>
                    Assign Shift
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Scheduled Shifts</CardTitle>
            </CardHeader>
            <CardContent>
              {shifts.length === 0 ? (
                <p className="text-sm text-slate-500">No shifts scheduled.</p>
              ) : (
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-sm">
                  {shifts.map((s) => (
                    <div key={s.id} className="flex items-center justify-between px-4 py-2.5">
                      <span className="font-medium">
                        {empMap.get(s.employee_id)?.full_name ?? 'Employee'}
                      </span>
                      <span className="font-mono text-xs text-slate-600">
                        {s.shift_date} · {s.start_time} – {s.end_time}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'payroll' && canManagePayroll && (
        <div className="space-y-6">
          <Alert variant="info" title="Configurable Payroll Disclaimer">
            Payroll formulas, allowances, advances, and deductions are configurable per
            organization. Statutory tax or legal compliance for your jurisdiction must be verified
            with a qualified accountant.
          </Alert>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Run Payroll Calculation</CardTitle>
            </CardHeader>
            <CardContent>
              <form action={payAction} className="space-y-3">
                {payState.error && <Alert variant="error">{payState.error}</Alert>}
                {payState.success && <Alert variant="success">{payState.success}</Alert>}

                <div className="grid gap-3 sm:grid-cols-4">
                  <Input name="periodLabel" placeholder="Dec 2026" required disabled={payPending} />
                  <Input
                    name="periodStart"
                    type="date"
                    defaultValue={new Date().toISOString().slice(0, 8) + '01'}
                    required
                  />
                  <Input
                    name="periodEnd"
                    type="date"
                    defaultValue={new Date().toISOString().slice(0, 10)}
                    required
                  />
                  <select
                    name="employeeId"
                    required
                    className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm"
                  >
                    <option value="">Employee…</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.full_name} ({formatMoney(e.base_salary, currencySymbol)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-3 sm:grid-cols-5">
                  <Input name="baseSalary" type="number" step="0.01" placeholder="Base *" required />
                  <Input name="allowances" type="number" step="0.01" placeholder="Allowances" defaultValue="0" />
                  <Input name="overtimeHours" type="number" step="0.5" placeholder="OT Hours" defaultValue="0" />
                  <Input name="advances" type="number" step="0.01" placeholder="Advances" defaultValue="0" />
                  <Input name="deductions" type="number" step="0.01" placeholder="Deductions" defaultValue="0" />
                </div>
                <Button type="submit" size="sm" disabled={payPending}>
                  Calculate &amp; Approve Payroll
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Payroll Runs</CardTitle>
            </CardHeader>
            <CardContent>
              {payrollRuns.length === 0 ? (
                <p className="text-sm text-slate-500">No payroll runs recorded.</p>
              ) : (
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-sm">
                  {payrollRuns.map((r) => (
                    <div key={r.id} className="flex items-center justify-between px-4 py-2.5">
                      <div>
                        <p className="font-medium text-slate-900">{r.period_label}</p>
                        <p className="text-xs text-slate-500">
                          {r.period_start} to {r.period_end}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold">
                          {formatMoney(r.total_net_pay, currencySymbol)}
                        </span>
                        <Badge variant="success">{r.status}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
