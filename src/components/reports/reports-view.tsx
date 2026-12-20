'use client';

import { Download, Printer } from 'lucide-react';
import type { SalesAnalyticsSummary } from '@/lib/reports/analytics';
import { formatMoney } from '@/lib/validation/catalog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export function ReportsView({
  analytics,
  branches,
  selectedBranchId,
  fromDate,
  toDate,
  lowStockItems,
  currencySymbol,
}: {
  analytics: SalesAnalyticsSummary;
  branches: Array<{ id: string; name: string; code: string }>;
  selectedBranchId: string;
  fromDate: string;
  toDate: string;
  lowStockItems: Array<{ name: string; onHand: number; reorderLevel: number; unit: string }>;
  currencySymbol: string;
}) {
  const branchMap = new Map(branches.map((b) => [b.id, `${b.name} (${b.code})`]));
  const exportUrl = `/api/reports/export?from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}&branchId=${encodeURIComponent(selectedBranchId)}`;

  return (
    <div className="space-y-6">
      <form
        method="GET"
        className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 print:hidden"
      >
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-600">From</label>
          <input
            type="date"
            name="from"
            defaultValue={fromDate}
            className="block h-9 rounded-lg border border-slate-300 px-2.5 text-sm"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-600">To</label>
          <input
            type="date"
            name="to"
            defaultValue={toDate}
            className="block h-9 rounded-lg border border-slate-300 px-2.5 text-sm"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-600">Branch</label>
          <select
            name="branchId"
            defaultValue={selectedBranchId}
            className="block h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
          >
            <option value="all">All Authorized Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>
        </div>

        <Button type="submit" size="sm">
          Apply Filters
        </Button>

        <div className="ml-auto flex gap-2">
          <a href={exportUrl}>
            <Button type="button" variant="outline" size="sm">
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
          </a>
          <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print Report
          </Button>
        </div>
      </form>

      {/* Core KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Gross Sales</CardDescription>
            <CardTitle className="font-mono text-xl">
              {formatMoney(analytics.financials.grossSales, currencySymbol)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            {analytics.totalOrders} completed orders · AOV{' '}
            {formatMoney(analytics.averageOrderValue, currencySymbol)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Net Sales (Excl. Tax)</CardDescription>
            <CardTitle className="font-mono text-xl text-emerald-700">
              {formatMoney(analytics.financials.netSales, currencySymbol)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Discounts: -{formatMoney(analytics.financials.discountsTotal, currencySymbol)} · Refunds: -
            {formatMoney(analytics.financials.refundsTotal, currencySymbol)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Gross Profit (After COGS Est.)</CardDescription>
            <CardTitle className="font-mono text-xl">
              {formatMoney(analytics.financials.grossProfit, currencySymbol)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            COGS: {formatMoney(analytics.financials.cogsTotal, currencySymbol)} · Tax Liability:{' '}
            {formatMoney(analytics.financials.taxesCollected, currencySymbol)}
          </CardContent>
        </Card>

        <Card className="border-orange-200 bg-orange-50/40">
          <CardHeader className="pb-2">
            <CardDescription className="text-orange-800 font-medium">
              Net Profit Estimate
            </CardDescription>
            <CardTitle className="font-mono text-xl text-slate-900">
              {formatMoney(analytics.financials.netProfitEstimate, currencySymbol)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-600">
            Expenses: -{formatMoney(analytics.financials.operatingExpenses, currencySymbol)}
          </CardContent>
        </Card>
      </div>

      {/* Breakdowns */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Best-Selling Products</CardTitle>
          </CardHeader>
          <CardContent>
            {analytics.topProducts.length === 0 ? (
              <p className="text-sm text-slate-500">No product sales in this period.</p>
            ) : (
              <div className="divide-y divide-slate-200 text-sm">
                {analytics.topProducts.map((p) => (
                  <div key={p.productName} className="flex justify-between py-2">
                    <span>
                      {p.productName}{' '}
                      <span className="text-xs text-slate-500">({p.quantity} sold)</span>
                    </span>
                    <span className="font-mono font-semibold">
                      {formatMoney(p.revenue, currencySymbol)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Payment Methods Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            {analytics.paymentBreakdown.length === 0 ? (
              <p className="text-sm text-slate-500">No payments recorded in this period.</p>
            ) : (
              <div className="divide-y divide-slate-200 text-sm">
                {analytics.paymentBreakdown.map((pm) => (
                  <div key={pm.method} className="flex justify-between py-2">
                    <span className="capitalize">
                      {pm.method.replace('_', ' ')} ({pm.count})
                    </span>
                    <span className="font-mono font-semibold">
                      {formatMoney(pm.total, currencySymbol)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Branch Comparison</CardTitle>
          </CardHeader>
          <CardContent>
            {analytics.branchComparison.length === 0 ? (
              <p className="text-sm text-slate-500">No completed orders in this period.</p>
            ) : (
              <div className="divide-y divide-slate-200 text-sm">
                {analytics.branchComparison.map((bc) => (
                  <div key={bc.branchId} className="flex justify-between py-2">
                    <span>
                      {branchMap.get(bc.branchId) ?? bc.branchId} ({bc.orders} orders)
                    </span>
                    <span className="font-mono font-semibold">
                      {formatMoney(bc.grossSales, currencySymbol)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Low-Stock Alerts</CardTitle>
          </CardHeader>
          <CardContent>
            {lowStockItems.length === 0 ? (
              <p className="text-sm text-emerald-700">All tracked inventory items are healthy.</p>
            ) : (
              <div className="divide-y divide-slate-200 text-sm">
                {lowStockItems.map((i) => (
                  <div key={i.name} className="flex items-center justify-between py-2">
                    <span>{i.name}</span>
                    <Badge variant="warning">
                      {i.onHand.toFixed(2)} / {i.reorderLevel.toFixed(2)} {i.unit}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
