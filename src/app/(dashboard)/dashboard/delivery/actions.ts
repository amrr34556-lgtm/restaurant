'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import {
  DELIVERY_STATUS_VALUES,
  deliveryZoneSchema,
  type DeliveryStatus,
} from '@/lib/validation/delivery';

export interface DeliveryActionState {
  error?: string;
  success?: string;
}

export async function createDeliveryZoneAction(
  _prev: DeliveryActionState,
  formData: FormData,
): Promise<DeliveryActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };

  const parsed = deliveryZoneSchema.safeParse({
    name: formData.get('name'),
    deliveryFee: formData.get('deliveryFee') ?? 0,
    minOrderAmount: formData.get('minOrderAmount') ?? 0,
    estimatedMinutes: formData.get('estimatedMinutes') ?? 45,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid delivery zone.' };
  }

  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.from('delivery_zones').insert({
    organization_id: tenant.organization.id,
    branch_id: tenant.activeBranch.id,
    name: d.name,
    delivery_fee: d.deliveryFee.toFixed(2),
    min_order_amount: d.minOrderAmount.toFixed(2),
    estimated_minutes: d.estimatedMinutes,
  });

  if (error) {
    if (error.code === '23505') return { error: 'A delivery zone with that name already exists.' };
    return { error: error.message };
  }

  revalidatePath('/dashboard/delivery');
  return { success: `Delivery zone "${d.name}" created.` };
}

export async function updateDeliveryAssignmentAction(
  _prev: DeliveryActionState,
  formData: FormData,
): Promise<DeliveryActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };

  const assignmentId = String(formData.get('assignmentId') ?? '');
  const driverName = String(formData.get('driverName') ?? '').trim();
  const driverPhone = String(formData.get('driverPhone') ?? '').trim();
  const status = String(formData.get('status') ?? 'assigned') as DeliveryStatus;

  if (!assignmentId || !DELIVERY_STATUS_VALUES.includes(status)) {
    return { error: 'Invalid delivery assignment update.' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('delivery_assignments')
    .update({
      driver_name: driverName || null,
      driver_phone: driverPhone || null,
      status,
      assigned_at: status === 'assigned' ? new Date().toISOString() : undefined,
      delivered_at: status === 'delivered' ? new Date().toISOString() : undefined,
    })
    .eq('id', assignmentId)
    .eq('organization_id', tenant.organization.id)
    .eq('branch_id', tenant.activeBranch.id);

  if (error) return { error: error.message };

  revalidatePath('/dashboard/delivery');
  return { success: `Delivery updated to ${status.replace('_', ' ')}.` };
}
