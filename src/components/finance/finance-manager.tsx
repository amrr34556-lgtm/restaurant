'use client';

import { useActionState, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Plus, Receipt, TrendingUp, XCircle } from 'lucide-react';
import {
  createExpenseAction,
  transitionExpenseAction,
  type FinanceActionState,
} from '@/app/(dashboard)/dashboard/finance/actions';
import {
  EXPENSE_CATEGORY_VALUES,
  type ExpenseStatus,
  type FinancialSummaryResult,
} from '@/lib/validation/finance';
import { formatMoney } from '@/lib/validation/catalog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

export interface ExpenseRow {
  id: string;
  category: string;
  title: string;
  description: string | null;
  amount: string;
  expense_date: string;
  status: ExpenseStatus;
  payment_method: string | null;
  rejection_reason: string | null;
}

export interface FinancialTxRow {
  id: string;
  transaction_type: string;
  direction: 'inflow' | 'outflow';
  account_category: string;
  amount: string;
  payment_method: string | null;
  notes: string | null;
  occurred_at: string;
}

const initialState: FinanceActionState = {};

export function FinanceManager({
  summary,
  expenses,
  transactions,
  currencySymbol,
  canManage,
  canApprove,
}: {
  summary: FinancialSummaryResult;
  expenses: ExpenseRow[];
  transactions: FinancialTxRow[];
  currencySymbol: string;
  canManage: boolean;
  canApprove: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<'summary' | 'expenses' | 'ledger'>('summary');
  const [feedback, setFeedback] = useState<FinanceActionState>({});
  const [isPending, startTransition] = useTransition();
  const [createState, createAction, createPending] = useActionState(
    createExpenseAction,
    initialState,
  );

  function moveExpense(
    exp: ExpenseRow,
    nextStatus: ExpenseStatus,
    paymentMethod?: string,
    reason?: string,
  ) {
    setFeedback({});
    startTransition(async () => {
      const res = await transitionExpenseAction({
        expenseId: exp.id,
        currentStatus: exp.status,
        nextStatus,
        paymentMethod,
        reason,
      });
      setFeedback(res);
      if (res.success) router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <Button
          type="button"
          size="sm"
          variant={tab === 'summary' ? 'default' : 'outline'}
          onClick={() => setTab('summary')}
        >
          <TrendingUp className="h-4 w-4" />
          P&amp;L &amp; Cash Flow Summary
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'expenses' ? 'default' : 'outline'}
          onClick={() => setTab('expenses')}
        >
          <Receipt className="h-4 w-4" />
          Expenses ({expenses.length})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'ledger' ? 'default' : 'outline'}
          onClick={() => setTab('ledger')}
        >
          Financial Ledger ({transactions.length})
        </Button>
      </div>

      {feedback.error && <Alert variant="error">{feedback.error}</Alert>}
      {feedback.success && <Alert variant="success">{feedback.success}</Alert>}

      {tab === 'summary' && (
        <div className="space-y-4">
          <Alert variant="info" title="Accounting Integrity Notice">
            Net Profit Estimate separates Gross Sales, Discounts, Refunds, Taxes Collected (liability,
            excluded from profit), COGS (derived from recipe/inventory consumption movements), and
            Paid/Approved Operating Expenses. If some menu items lack recipes, COGS is an estimate.
          </Alert>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Gross Sales (Completed Orders)</CardDescription>
                <CardTitle className="font-mono text-xl">
                  {formatMoney(summary.grossSales, currencySymbol)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">
                Discounts: -{formatMoney(summary.discountsTotal, currencySymbol)} · Refunds: -
                {formatMoney(summary.refundsTotal, currencySymbol)}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Net Sales (Excl. Tax)</CardDescription>
                <CardTitle className="font-mono text-xl text-emerald-700">
                  {formatMoney(summary.netSales, currencySymbol)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">
                Taxes Collected (Separate Liability):{' '}
                {formatMoney(summary.taxesCollected, currencySymbol)}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Cost of Goods Sold (COGS Estimate)</CardDescription>
                <CardTitle className="font-mono text-xl text-amber-700">
                  -{formatMoney(summary.cogsTotal, currencySymbol)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">
                Gross Profit: {formatMoney(summary.grossProfit, currencySymbol)}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Operating Expenses (Approved &amp; Paid)</CardDescription>
                <CardTitle className="font-mono text-xl text-red-700">
                  -{formatMoney(summary.operatingExpenses, currencySymbol)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">
                Rent, utilities, salaries, supplies, marketing, etc.
              </CardContent>
            </Card>

            <Card className="border-orange-200 bg-orange-50/40 sm:col-span-2">
              <CardHeader className="pb-2">
                <CardDescription className="text-orange-800 font-medium">
                  Net Profit Estimate (Net Sales − COGS − Operating Expenses)
                </CardDescription>
                <CardTitle className="font-mono text-2xl text-slate-900">
                  {formatMoney(summary.netProfitEstimate, currencySymbol)}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-slate-600">
                Reconciled directly from branch orders, refunds, stock consumption, and expense
                records.
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {tab === 'expenses' && (
        <div className="space-y-6">
          {canManage && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Record New Expense (Draft)</CardTitle>
              </CardHeader>
              <CardContent>
                <form action={createAction} className="space-y-3">
                  {createState.error && <Alert variant="error">{createState.error}</Alert>}
                  {createState.success && <Alert variant="success">{createState.success}</Alert>}

                  <div className="grid gap-3 sm:grid-cols-4">
                    <select
                      name="category"
                      defaultValue="utilities"
                      disabled={createPending}
                      className="h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm capitalize"
                    >
                      {EXPENSE_CATEGORY_VALUES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <Input
                      name="title"
                      placeholder="Expense title *"
                      required
                      disabled={createPending}
                    />
                    <Input
                      name="amount"
                      type="number"
                      step="0.01"
                      min="0.01"
                      placeholder={`Amount (${currencySymbol}) *`}
                      required
                      disabled={createPending}
                    />
                    <Input
                      name="expenseDate"
                      type="date"
                      defaultValue={new Date().toISOString().slice(0, 10)}
                      required
                      disabled={createPending}
                    />
                  </div>
                  <div className="flex flex-wrap gap-3 items-center">
                    <Input
                      name="description"
                      placeholder="Description / vendor notes (optional)"
                      className="flex-1 min-w-[220px]"
                      disabled={createPending}
                    />
                    <Button type="submit" size="sm" disabled={createPending}>
                      <Plus className="h-4 w-4" />
                      Save Draft Expense
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {expenses.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-slate-500">
                No expenses recorded for this branch yet.
              </CardContent>
            </Card>
          ) : (
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white text-sm">
              {expenses.map((exp) => (
                <div
                  key={exp.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div>
                    <p className="font-medium text-slate-900">
                      {exp.title}{' '}
                      <Badge variant="secondary" className="ml-1 capitalize">
                        {exp.category}
                      </Badge>
                    </p>
                    <p className="text-xs text-slate-500">
                      {exp.expense_date}
                      {exp.description ? ` · ${exp.description}` : ''}
                      {exp.rejection_reason ? ` · Rejected: ${exp.rejection_reason}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-slate-900">
                      {formatMoney(exp.amount, currencySymbol)}
                    </span>
                    <Badge
                      variant={
                        exp.status === 'paid' || exp.status === 'approved'
                          ? 'success'
                          : exp.status === 'rejected'
                            ? 'warning'
                            : 'secondary'
                      }
                    >
                      {exp.status}
                    </Badge>

                    {canManage && exp.status === 'draft' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isPending}
                        onClick={() => moveExpense(exp, 'submitted')}
                      >
                        Submit
                      </Button>
                    )}
                    {canApprove && exp.status === 'submitted' && (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          disabled={isPending}
                          onClick={() => moveExpense(exp, 'approved')}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isPending}
                          onClick={() => {
                            const reason = window.prompt('Rejection reason:') ?? 'Rejected';
                            moveExpense(exp, 'rejected', undefined, reason);
                          }}
                        >
                          <XCircle className="h-3.5 w-3.5 text-red-600" />
                          Reject
                        </Button>
                      </>
                    )}
                    {canManage && exp.status === 'approved' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={isPending}
                        onClick={() => moveExpense(exp, 'paid', 'cash')}
                      >
                        Mark Paid
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'ledger' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Financial Transactions Ledger</CardTitle>
          </CardHeader>
          <CardContent>
            {transactions.length === 0 ? (
              <p className="text-sm text-slate-500">No financial ledger entries recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 text-xs sm:text-sm">
                {transactions.map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between px-4 py-2.5">
                    <div>
                      <p className="font-medium capitalize text-slate-900">
                        {tx.transaction_type.replace('_', ' ')} ({tx.account_category.replace('_', ' ')})
                      </p>
                      <p className="text-xs text-slate-500">
                        {tx.notes || '—'} · {new Date(tx.occurred_at).toLocaleString()}
                      </p>
                    </div>
                    <span
                      className={`font-mono font-bold ${
                        tx.direction === 'inflow' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {tx.direction === 'inflow' ? '+' : '-'}
                      {formatMoney(tx.amount, currencySymbol)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
