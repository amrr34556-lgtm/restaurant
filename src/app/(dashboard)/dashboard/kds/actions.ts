'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import {
  canTransitionTicketStatus,
  kitchenStationSchema,
  type KdsPriority,
  type KdsTicketStatus,
} from '@/lib/validation/kds';

export interface KdsActionState {
  error?: string;
  success?: string;
}

export async function createKitchenStationAction(
  _prev: KdsActionState,
  formData: FormData,
): Promise<KdsActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'kds.access',
    )
  ) {
    return { error: 'Permission denied.' };
  }

  const parsed = kitchenStationSchema.safeParse({
    code: formData.get('code'),
    name: formData.get('name'),
    warningMinutes: formData.get('warningMinutes') ?? 10,
    criticalMinutes: formData.get('criticalMinutes') ?? 20,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid kitchen station.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('kitchen_stations').insert({
    organization_id: tenant.organization.id,
    branch_id: tenant.activeBranch.id,
    code: parsed.data.code,
    name: parsed.data.name,
    warning_minutes: parsed.data.warningMinutes,
    critical_minutes: parsed.data.criticalMinutes,
  });

  if (error) {
    if (error.code === '23505') return { error: 'A station with this code already exists in this branch.' };
    return { error: error.message };
  }

  revalidatePath('/dashboard/kds');
  return { success: `Kitchen station "${parsed.data.name}" added.` };
}

export async function deleteKitchenStationAction(stationId: string): Promise<KdsActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'kds.access',
    )
  ) {
    return { error: 'Permission denied.' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('kitchen_stations')
    .delete()
    .eq('id', stationId)
    .eq('organization_id', tenant.organization.id)
    .eq('branch_id', tenant.activeBranch.id);

  if (error) return { error: error.message };
  revalidatePath('/dashboard/kds');
  return { success: 'Station removed.' };
}

export async function transitionKitchenTicketAction(payload: {
  ticketId: string;
  currentStatus: KdsTicketStatus;
  nextStatus: KdsTicketStatus;
  priority?: KdsPriority;
}): Promise<KdsActionState> {
  await requireTenantContext();

  if (
    payload.currentStatus !== payload.nextStatus &&
    !canTransitionTicketStatus(payload.currentStatus, payload.nextStatus)
  ) {
    return {
      error: `Cannot transition ticket from "${payload.currentStatus}" to "${payload.nextStatus}".`,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('transition_kitchen_ticket_status', {
    p_ticket_id: payload.ticketId,
    p_new_status: payload.nextStatus,
    p_priority: payload.priority ?? null,
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/kds');
  revalidatePath('/dashboard/orders');
  return { success: `Ticket moved to ${payload.nextStatus}.` };
}
