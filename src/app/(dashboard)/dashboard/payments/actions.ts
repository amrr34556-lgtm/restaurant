'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import {
  cashMovementSchema,
  closeCashSessionSchema,
  createRegisterSchema,
  openCashSessionSchema,
  recordPaymentSchema,
  recordRefundSchema,
} from '@/lib/validation/payments';

export interface PaymentActionState {
  error?: string;
  success?: string;
}

export async function recordPaymentAction(
  _prev: PaymentActionState,
  formData: FormData,
): Promise<PaymentActionState> {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'payments.record',
    )
  ) {
    return { error: 'You do not have permission to record payments.' };
  }

  const parsed = recordPaymentSchema.safeParse({
    orderId: formData.get('orderId'),
    idempotencyKey: formData.get('idempotencyKey'),
    paymentMethod: formData.get('paymentMethod'),
    customMethodName: formData.get('customMethodName') ?? '',
    amount: formData.get('amount'),
    tenderedAmount: formData.get('tenderedAmount') ?? '',
    referenceNumber: formData.get('referenceNumber') ?? '',
    cashSessionId: formData.get('cashSessionId') ?? '',
    notes: formData.get('notes') ?? '',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid payment details.' };
  }

  const d = parsed.data;
  const tendered =
    d.tenderedAmount === '' || d.tenderedAmount === null || d.tenderedAmount === undefined
      ? null
      : Number(d.tenderedAmount).toFixed(2);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('record_order_payment', {
    p_order_id: d.orderId,
    p_idempotency_key: d.idempotencyKey,
    p_payment_method: d.paymentMethod,
    p_custom_method_name: d.customMethodName ?? '',
    // Manual cashier entry is always explicitly recorded as 'manual' (never falsely 'gateway_verified')
    p_verification_mode: 'manual',
    p_amount: d.amount.toFixed(2),
    p_tendered_amount: tendered,
    p_reference_number: d.referenceNumber ?? '',
    p_cash_session_id: d.cashSessionId || null,
    p_notes: d.notes ?? '',
  });

  if (error) return { error: error.message };

  const row = Array.isArray(data) ? data[0] : data;
  revalidatePath(`/dashboard/orders/${d.orderId}`);
  revalidatePath('/dashboard/orders');
  revalidatePath('/dashboard/cash-register');
  return {
    success: `Payment recorded (${row?.order_payment_status ?? 'updated'}). Receipt: ${row?.receipt_number ?? ''}`,
  };
}

export async function recordRefundAction(
  _prev: PaymentActionState,
  formData: FormData,
): Promise<PaymentActionState> {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'payments.refund',
    )
  ) {
    return { error: 'You do not have permission to process refunds.' };
  }

  const parsed = recordRefundSchema.safeParse({
    paymentId: formData.get('paymentId'),
    orderId: formData.get('orderId'),
    idempotencyKey: formData.get('idempotencyKey'),
    amount: formData.get('amount'),
    refundMethod: formData.get('refundMethod'),
    reason: formData.get('reason'),
    referenceNumber: formData.get('referenceNumber') ?? '',
    cashSessionId: formData.get('cashSessionId') ?? '',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid refund details.' };
  }

  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc('record_order_refund', {
    p_payment_id: d.paymentId,
    p_idempotency_key: d.idempotencyKey,
    p_amount: d.amount.toFixed(2),
    p_refund_method: d.refundMethod,
    p_reason: d.reason,
    p_reference_number: d.referenceNumber ?? '',
    p_cash_session_id: d.cashSessionId || null,
  });

  if (error) return { error: error.message };

  revalidatePath(`/dashboard/orders/${d.orderId}`);
  revalidatePath('/dashboard/orders');
  revalidatePath('/dashboard/cash-register');
  return { success: 'Refund processed and recorded.' };
}

export async function createCashRegisterAction(
  _prev: PaymentActionState,
  formData: FormData,
): Promise<PaymentActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'cash_register.manage',
    )
  ) {
    return { error: 'Permission denied.' };
  }

  const parsed = createRegisterSchema.safeParse({
    name: formData.get('name'),
    code: formData.get('code'),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid cash register details.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('cash_registers').insert({
    organization_id: tenant.organization.id,
    branch_id: tenant.activeBranch.id,
    name: parsed.data.name,
    code: parsed.data.code,
  });

  if (error) {
    if (error.code === '23505') return { error: 'A cash register with this code already exists.' };
    return { error: error.message };
  }

  revalidatePath('/dashboard/cash-register');
  return { success: `Cash register "${parsed.data.name}" created.` };
}

export async function openCashSessionAction(
  _prev: PaymentActionState,
  formData: FormData,
): Promise<PaymentActionState> {
  await requireTenantContext();
  const parsed = openCashSessionSchema.safeParse({
    registerId: formData.get('registerId'),
    openingCash: formData.get('openingCash') ?? 0,
    notes: formData.get('notes') ?? '',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid shift details.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('open_cash_session', {
    p_register_id: parsed.data.registerId,
    p_opening_cash: parsed.data.openingCash.toFixed(2),
    p_notes: parsed.data.notes || null,
  });

  if (error) {
    if (error.code === '23505') {
      return { error: 'This cash register already has an open shift. Close it first.' };
    }
    return { error: error.message };
  }

  revalidatePath('/dashboard/cash-register');
  return { success: 'Cash shift opened.' };
}

export async function recordCashMovementAction(
  _prev: PaymentActionState,
  formData: FormData,
): Promise<PaymentActionState> {
  await requireTenantContext();
  const parsed = cashMovementSchema.safeParse({
    cashSessionId: formData.get('cashSessionId'),
    movementType: formData.get('movementType'),
    amount: formData.get('amount'),
    reason: formData.get('reason'),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid cash movement.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('record_cash_movement', {
    p_cash_session_id: parsed.data.cashSessionId,
    p_movement_type: parsed.data.movementType,
    p_amount: parsed.data.amount.toFixed(2),
    p_reason: parsed.data.reason,
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/cash-register');
  return {
    success:
      parsed.data.movementType === 'cash_in'
        ? 'Cash In recorded.'
        : 'Cash Out recorded.',
  };
}

export async function closeCashSessionAction(
  _prev: PaymentActionState,
  formData: FormData,
): Promise<PaymentActionState> {
  await requireTenantContext();
  const parsed = closeCashSessionSchema.safeParse({
    cashSessionId: formData.get('cashSessionId'),
    closingCountedCash: formData.get('closingCountedCash'),
    notes: formData.get('notes') ?? '',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid closing count.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('close_cash_session', {
    p_cash_session_id: parsed.data.cashSessionId,
    p_closing_counted_cash: parsed.data.closingCountedCash.toFixed(2),
    p_notes: parsed.data.notes || null,
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/cash-register');
  return { success: 'Cash shift closed and reconciled.' };
}
