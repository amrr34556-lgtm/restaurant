import { computeFinancialSummary, type FinancialSummaryResult } from '@/lib/validation/finance';

export interface ReportOrderInput {
  id: string;
  branch_id: string;
  items_subtotal: string | number;
  item_discounts_total: string | number;
  order_discount_total: string | number;
  tax_total: string | number;
  refunded_total: string | number;
  grand_total: string | number;
}

export interface ReportItemInput {
  product_name: string;
  quantity: string | number;
  line_total: string | number;
}

export interface ReportPaymentInput {
  payment_method: string;
  amount: string | number;
}

export interface SalesAnalyticsSummary {
  financials: FinancialSummaryResult;
  totalOrders: number;
  averageOrderValue: string;
  paymentBreakdown: Array<{ method: string; total: string; count: number }>;
  topProducts: Array<{ productName: string; quantity: number; revenue: string }>;
  branchComparison: Array<{ branchId: string; orders: number; grossSales: string }>;
}

export function aggregateSalesAnalytics(input: {
  orders: ReportOrderInput[];
  items: ReportItemInput[];
  payments: ReportPaymentInput[];
  cogsTotal: number;
  operatingExpenses: number;
}): SalesAnalyticsSummary {
  let grossSales = 0;
  let discounts = 0;
  let refunds = 0;
  let taxes = 0;
  let grandSum = 0;

  const branchAgg = new Map<string, { orders: number; gross: number }>();

  for (const o of input.orders) {
    const g = Number(o.items_subtotal ?? 0);
    grossSales += g;
    discounts += Number(o.item_discounts_total ?? 0) + Number(o.order_discount_total ?? 0);
    refunds += Number(o.refunded_total ?? 0);
    taxes += Number(o.tax_total ?? 0);
    grandSum += Number(o.grand_total ?? 0);

    const prev = branchAgg.get(o.branch_id) ?? { orders: 0, gross: 0 };
    prev.orders += 1;
    prev.gross += g;
    branchAgg.set(o.branch_id, prev);
  }

  const financials = computeFinancialSummary({
    grossSales: grossSales.toFixed(2),
    discountsTotal: discounts.toFixed(2),
    refundsTotal: refunds.toFixed(2),
    taxesCollected: taxes.toFixed(2),
    cogsTotal: input.cogsTotal.toFixed(2),
    operatingExpenses: input.operatingExpenses.toFixed(2),
  });

  const totalOrders = input.orders.length;
  const aov = totalOrders > 0 ? (grandSum / totalOrders).toFixed(2) : '0.00';

  const payMap = new Map<string, { total: number; count: number }>();
  for (const p of input.payments) {
    const prev = payMap.get(p.payment_method) ?? { total: 0, count: 0 };
    prev.total += Number(p.amount ?? 0);
    prev.count += 1;
    payMap.set(p.payment_method, prev);
  }

  const prodMap = new Map<string, { quantity: number; revenue: number }>();
  for (const i of input.items) {
    const prev = prodMap.get(i.product_name) ?? { quantity: 0, revenue: 0 };
    prev.quantity += Number(i.quantity ?? 0);
    prev.revenue += Number(i.line_total ?? 0);
    prodMap.set(i.product_name, prev);
  }

  return {
    financials,
    totalOrders,
    averageOrderValue: aov,
    paymentBreakdown: Array.from(payMap.entries())
      .map(([method, v]) => ({ method, total: v.total.toFixed(2), count: v.count }))
      .sort((a, b) => Number(b.total) - Number(a.total)),
    topProducts: Array.from(prodMap.entries())
      .map(([productName, v]) => ({
        productName,
        quantity: Number(v.quantity.toFixed(2)),
        revenue: v.revenue.toFixed(2),
      }))
      .sort((a, b) => Number(b.revenue) - Number(a.revenue))
      .slice(0, 10),
    branchComparison: Array.from(branchAgg.entries()).map(([branchId, v]) => ({
      branchId,
      orders: v.orders,
      grossSales: v.gross.toFixed(2),
    })),
  };
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  // Neutralize CSV formula injection (=, +, -, @)
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCsv(headers: string[], rows: Array<Array<string | number | null>>): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return lines.join('\r\n');
}
