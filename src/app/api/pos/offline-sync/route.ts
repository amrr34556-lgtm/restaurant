import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import { offlineSyncPayloadSchema } from '@/lib/offline/db';
import { submitPosOrderAction } from '@/app/(dashboard)/dashboard/pos/actions';
import { parseDecimalScaled } from '@/lib/pricing/engine';

export async function POST(request: Request) {
  let tenant;
  try {
    tenant = await requireTenantContext();
  } catch {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  if (!tenant.activeBranch) {
    return NextResponse.json(
      { ok: false, error: 'No active branch selected.' },
      { status: 400 },
    );
  }

  const subject = {
    isOwner: tenant.membership.is_owner,
    permissions: tenant.permissions,
  };
  if (!hasPermission(subject, 'pos.access') && !hasPermission(subject, 'orders.create')) {
    return NextResponse.json(
      { ok: false, error: 'You do not have permission to synchronize POS orders.' },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body.' }, { status: 400 });
  }

  const parsed = offlineSyncPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid sync payload.' },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const supabase = await createClient();
  const orgId = tenant.organization.id;
  const branchId = tenant.activeBranch.id;

  // 1. Register or update designated POS device heartbeat
  await supabase.from('pos_devices').upsert(
    {
      organization_id: orgId,
      branch_id: branchId,
      device_key: data.deviceKey,
      device_name: data.deviceName,
      is_active: true,
      last_synced_at: new Date().toISOString(),
    },
    { onConflict: 'organization_id,device_key' },
  );

  // 2. Check idempotency ledger first — never duplicate a previously acknowledged event
  const { data: existingEvent } = await supabase
    .from('offline_sync_events')
    .select('id, status, server_entity_id, conflict_reason')
    .eq('organization_id', orgId)
    .eq('idempotency_key', data.idempotencyKey)
    .maybeSingle();

  if (existingEvent) {
    return NextResponse.json({
      ok: true,
      alreadySynced: true,
      status: existingEvent.status,
      serverOrderId: existingEvent.server_entity_id,
      conflictReason: existingEvent.conflict_reason,
    });
  }

  // 3. Process order through authoritative server-side POS pricing & transactional RPC
  const orderResult = await submitPosOrderAction({
    orderType: data.orderType,
    tableId: undefined,
    customerName: data.customerName || 'Offline Walk-in',
    customerPhone: '',
    notes: `[Offline POS ${data.deviceKey}] Local ID: ${data.localId}${
      data.paymentReference ? ` | Manual Ref: ${data.paymentReference}` : ''
    }`,
    orderDiscountType: 'none',
    orderDiscountValue: 0,
    deliveryCharge: 0,
    idempotencyKey: data.idempotencyKey,
    targetMode: 'complete',
    items: data.items.map((item) => ({
      productId: item.productId,
      variantId: item.variantId ?? null,
      quantity: item.quantity,
      modifierIds: [],
      itemDiscountType: 'none',
      itemDiscountValue: 0,
      notes: '',
    })),
  });

  if (!orderResult.ok || !orderResult.orderId) {
    // Record conflict rather than silently dropping or overwriting
    await supabase.from('offline_sync_events').insert({
      organization_id: orgId,
      branch_id: branchId,
      device_key: data.deviceKey,
      local_id: data.localId,
      idempotency_key: data.idempotencyKey,
      entity_type: 'order',
      status: 'conflict',
      conflict_reason: orderResult.error ?? 'Order validation failed on server.',
      payload_snapshot: data,
    });

    return NextResponse.json(
      {
        ok: false,
        status: 'conflict',
        error: orderResult.error ?? 'Order validation failed on server.',
      },
      { status: 409 },
    );
  }

  // 4. Detect pricing drift between offline snapshot and authoritative server total
  let syncStatus: 'synced' | 'conflict' = 'synced';
  let conflictReason: string | null = null;
  if (orderResult.grandTotal) {
    const serverScaled = parseDecimalScaled(orderResult.grandTotal);
    const clientScaled = parseDecimalScaled(data.clientGrandTotal);
    if (serverScaled !== clientScaled) {
      syncStatus = 'conflict';
      conflictReason = `Offline total (${data.clientGrandTotal}) differed from authoritative server total (${orderResult.grandTotal}). Server order preserved without silent overwrite.`;
    }
  }

  // 5. Record manual payment transactionally (never marked gateway-verified)
  if (orderResult.grandTotal) {
    await supabase.rpc('record_order_payment', {
      p_order_id: orderResult.orderId,
      p_payment_method: data.paymentMethod,
      p_amount: Number(orderResult.grandTotal),
      p_reference_number: data.paymentReference || `OFFLINE-${data.localId.slice(0, 8)}`,
      p_is_manual_verification: true,
      p_notes: `Offline POS manual ${data.paymentMethod} payment (${data.deviceKey})`,
      p_idempotency_key: `${data.idempotencyKey}-pay`,
    });
  }

  // 6. Store sync acknowledgement
  await supabase.from('offline_sync_events').insert({
    organization_id: orgId,
    branch_id: branchId,
    device_key: data.deviceKey,
    local_id: data.localId,
    idempotency_key: data.idempotencyKey,
    entity_type: 'order',
    server_entity_id: orderResult.orderId,
    status: syncStatus,
    conflict_reason: conflictReason,
    payload_snapshot: data,
  });

  return NextResponse.json({
    ok: true,
    alreadySynced: Boolean(orderResult.alreadyExisted),
    status: syncStatus,
    serverOrderId: orderResult.orderId,
    serverOrderNumber: orderResult.orderNumber ?? null,
    serverGrandTotal: orderResult.grandTotal ?? null,
    conflictReason,
  });
}
