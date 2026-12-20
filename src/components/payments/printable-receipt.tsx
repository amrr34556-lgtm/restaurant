'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Printer } from 'lucide-react';
import { formatMoney } from '@/lib/validation/catalog';
import { Button } from '@/components/ui/button';

export interface ReceiptProps {
  orderId: string;
  restaurantName: string;
  logoUrl: string | null;
  address: string | null;
  contactPhone: string | null;
  branchName: string;
  branchCode: string;
  receiptNumber: string;
  orderNumber: string;
  orderType: string;
  createdAt: string;
  cashierLabel: string;
  currencySymbol: string;
  defaultPaperWidthMm: number;
  headerMessage: string | null;
  footerMessage: string | null;
  items: Array<{
    id: string;
    product_name: string;
    variant_name: string | null;
    modifiers_snapshot: Array<{ name: string; priceAdjustment: string }>;
    quantity: string;
    unit_price: string;
    line_total: string;
  }>;
  itemsSubtotal: string;
  discountTotal: string;
  taxTotal: string;
  deliveryCharge: string;
  grandTotal: string;
  payments: Array<{
    id: string;
    payment_method: string;
    custom_method_name: string | null;
    verification_mode: string;
    amount: string;
    change_amount: string;
  }>;
}

export function PrintableReceipt(props: ReceiptProps) {
  const [widthMm, setWidthMm] = useState<58 | 80>(
    props.defaultPaperWidthMm === 58 ? 58 : 80,
  );
  const sym = props.currencySymbol;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/dashboard/orders/${props.orderId}`}>
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Back to Order
          </Button>
        </Link>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant={widthMm === 58 ? 'default' : 'outline'}
            size="sm"
            onClick={() => setWidthMm(58)}
          >
            58mm Thermal
          </Button>
          <Button
            type="button"
            variant={widthMm === 80 ? 'default' : 'outline'}
            size="sm"
            onClick={() => setWidthMm(80)}
          >
            80mm Thermal
          </Button>
          <Button type="button" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print Receipt
          </Button>
        </div>
      </div>

      <div
        className="mx-auto rounded-lg border border-slate-300 bg-white p-4 font-mono text-xs text-slate-900 shadow-xs print:border-0 print:shadow-none print:p-0"
        style={{ width: widthMm === 58 ? '58mm' : '80mm' }}
      >
        <div className="text-center space-y-1 border-b border-dashed border-slate-400 pb-2.5">
          {props.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={props.logoUrl}
              alt={props.restaurantName}
              className="mx-auto h-10 w-auto object-contain"
            />
          )}
          <p className="text-sm font-bold uppercase">{props.restaurantName}</p>
          <p>
            {props.branchName} ({props.branchCode})
          </p>
          {props.address && <p>{props.address}</p>}
          {props.contactPhone && <p>Tel: {props.contactPhone}</p>}
          {props.headerMessage && <p className="pt-1 italic">{props.headerMessage}</p>}
        </div>

        <div className="space-y-0.5 border-b border-dashed border-slate-400 py-2">
          <div className="flex justify-between">
            <span>Receipt:</span>
            <span className="font-semibold">{props.receiptNumber}</span>
          </div>
          <div className="flex justify-between">
            <span>Order:</span>
            <span>{props.orderNumber}</span>
          </div>
          <div className="flex justify-between">
            <span>Type:</span>
            <span className="capitalize">{props.orderType.replace('_', ' ')}</span>
          </div>
          <div className="flex justify-between">
            <span>Date:</span>
            <span>{new Date(props.createdAt).toLocaleString()}</span>
          </div>
          <div className="flex justify-between">
            <span>Cashier:</span>
            <span>{props.cashierLabel}</span>
          </div>
        </div>

        <div className="space-y-1.5 border-b border-dashed border-slate-400 py-2">
          {props.items.map((item) => (
            <div key={item.id}>
              <div className="flex justify-between gap-2">
                <span>
                  {item.quantity}x {item.product_name}
                  {item.variant_name ? ` (${item.variant_name})` : ''}
                </span>
                <span>{formatMoney(item.line_total, sym)}</span>
              </div>
              {Array.isArray(item.modifiers_snapshot) &&
                item.modifiers_snapshot.map((m, idx) => (
                  <p key={idx} className="pl-3 text-[10px] text-slate-600">
                    + {m.name} ({formatMoney(m.priceAdjustment, sym)})
                  </p>
                ))}
            </div>
          ))}
        </div>

        <div className="space-y-1 border-b border-dashed border-slate-400 py-2">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatMoney(props.itemsSubtotal, sym)}</span>
          </div>
          {Number(props.discountTotal) > 0 && (
            <div className="flex justify-between">
              <span>Discounts</span>
              <span>-{formatMoney(props.discountTotal, sym)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span>Tax</span>
            <span>{formatMoney(props.taxTotal, sym)}</span>
          </div>
          {Number(props.deliveryCharge) > 0 && (
            <div className="flex justify-between">
              <span>Delivery</span>
              <span>{formatMoney(props.deliveryCharge, sym)}</span>
            </div>
          )}
          <div className="flex justify-between pt-1 text-sm font-bold">
            <span>TOTAL</span>
            <span>{formatMoney(props.grandTotal, sym)}</span>
          </div>
        </div>

        {props.payments.length > 0 && (
          <div className="space-y-1 border-b border-dashed border-slate-400 py-2">
            <p className="font-semibold">Payments</p>
            {props.payments.map((p) => (
              <div key={p.id} className="flex justify-between">
                <span className="capitalize">
                  {p.custom_method_name || p.payment_method.replace('_', ' ')}
                  {p.verification_mode === 'manual' && p.payment_method !== 'cash'
                    ? ' (Manual)'
                    : ''}
                </span>
                <span>{formatMoney(p.amount, sym)}</span>
              </div>
            ))}
          </div>
        )}

        <div className="pt-2.5 text-center text-[11px]">
          <p>{props.footerMessage || 'Thank you for dining with us!'}</p>
          <p className="mt-1 text-[10px] text-slate-500">Powered by RestoraX</p>
        </div>
      </div>
    </div>
  );
}
