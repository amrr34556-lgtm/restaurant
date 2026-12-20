import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { PrintableReceipt } from '@/components/payments/printable-receipt';

export const metadata: Metadata = {
  title: 'Thermal Receipt',
};

export default async function OrderReceiptPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  const tenant = await requireTenantContext();
  const supabase = await createClient();

  const [orderRes, itemsRes, paymentsRes] = await Promise.all([
    supabase
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .eq('organization_id', tenant.organization.id)
      .maybeSingle(),
    supabase
      .from('order_items')
      .select('id, product_name, variant_name, modifiers_snapshot, quantity, unit_price, line_total')
      .eq('order_id', orderId)
      .order('created_at', { ascending: true }),
    supabase
      .from('payments')
      .select('id, payment_method, custom_method_name, verification_mode, amount, change_amount')
      .eq('order_id', orderId)
      .order('created_at', { ascending: true }),
  ]);

  const order = orderRes.data;
  if (!order) notFound();

  const branch =
    tenant.branches.find((b) => b.id === order.branch_id) ?? tenant.activeBranch;

  const discountTotal = (
    Number(order.item_discounts_total ?? 0) + Number(order.order_discount_total ?? 0)
  ).toFixed(2);

  return (
    <PrintableReceipt
      orderId={order.id}
      restaurantName={tenant.organization.name}
      logoUrl={tenant.settings?.logo_url ?? null}
      address={branch?.address ?? tenant.settings?.address ?? null}
      contactPhone={branch?.phone ?? tenant.settings?.contact_phone ?? null}
      branchName={branch?.name ?? 'Main Branch'}
      branchCode={branch?.code ?? 'MAIN'}
      receiptNumber={order.receipt_number ?? `DRAFT-${order.order_number}`}
      orderNumber={order.order_number}
      orderType={order.order_type}
      createdAt={order.created_at}
      cashierLabel={tenant.profile.full_name ?? tenant.user.email}
      currencySymbol={order.currency_symbol ?? 'Rs'}
      defaultPaperWidthMm={tenant.settings?.receipt_paper_width_mm ?? 80}
      headerMessage={tenant.settings?.receipt_header ?? null}
      footerMessage={tenant.settings?.receipt_footer ?? null}
      items={itemsRes.data ?? []}
      itemsSubtotal={String(order.items_subtotal)}
      discountTotal={discountTotal}
      taxTotal={String(order.tax_total)}
      deliveryCharge={String(order.delivery_charge_amount)}
      grandTotal={String(order.grand_total)}
      payments={paymentsRes.data ?? []}
    />
  );
}
