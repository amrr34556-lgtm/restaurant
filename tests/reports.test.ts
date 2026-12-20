import { describe, expect, it } from 'vitest';
import {
  aggregateSalesAnalytics,
  buildCsv,
  escapeCsvCell,
} from '@/lib/reports/analytics';

describe('Task 16 — Reports, Analytics & CSV Export', () => {
  it('reconciles gross sales, net sales, taxes, COGS, gross profit, and net profit estimate', () => {
    const summary = aggregateSalesAnalytics({
      orders: [
        {
          id: 'o1',
          branch_id: 'b1',
          items_subtotal: '2000.00',
          item_discounts_total: '100.00',
          order_discount_total: '50.00',
          tax_total: '296.00',
          refunded_total: '200.00',
          grand_total: '2146.00',
        },
        {
          id: 'o2',
          branch_id: 'b2',
          items_subtotal: '1000.00',
          item_discounts_total: '0.00',
          order_discount_total: '0.00',
          tax_total: '160.00',
          refunded_total: '0.00',
          grand_total: '1160.00',
        },
      ],
      items: [
        { product_name: 'Chicken Biryani', quantity: 4, line_total: '2000.00' },
        { product_name: 'Mint Margarita', quantity: 2, line_total: '500.00' },
      ],
      payments: [
        { payment_method: 'cash', amount: '2146.00' },
        { payment_method: 'jazzcash', amount: '1160.00' },
      ],
      cogsTotal: 900,
      operatingExpenses: 400,
    });

    expect(summary.totalOrders).toBe(2);
    expect(summary.averageOrderValue).toBe('1653.00');
    expect(summary.financials.grossSales).toBe('3000.00');
    // Net sales = 3000 - 150 discounts - 200 refunds = 2650.00
    expect(summary.financials.netSales).toBe('2650.00');
    expect(summary.financials.taxesCollected).toBe('456.00');
    // Gross profit = 2650 - 900 = 1750.00
    expect(summary.financials.grossProfit).toBe('1750.00');
    // Net profit estimate = 1750 - 400 = 1350.00
    expect(summary.financials.netProfitEstimate).toBe('1350.00');
    expect(summary.topProducts[0]?.productName).toBe('Chicken Biryani');
    expect(summary.branchComparison).toHaveLength(2);
    expect(summary.paymentBreakdown[0]?.method).toBe('cash');
  });

  it('neutralizes CSV formula injection payloads and escapes commas/quotes', () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"` );
    expect(escapeCsvCell('+1+1')).toBe("'+1+1");
    expect(escapeCsvCell('-2+3')).toBe("'-2+3");
    expect(escapeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    expect(escapeCsvCell('Burger, Large')).toBe('"Burger, Large"');

    const csv = buildCsv(
      ['Order', 'Total'],
      [
        ['ORD-1001', '1250.00'],
        ['=MALICIOUS', '50.00'],
      ],
    );
    expect(csv).toBe("Order,Total\r\nORD-1001,1250.00\r\n'=MALICIOUS,50.00");
  });
});
