'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireTenantContext } from '@/lib/auth/context';
import { hasPermission } from '@/lib/auth/permissions';
import {
  canTransitionReservationStatus,
  canTransitionTableStatus,
  diningAreaSchema,
  diningTableSchema,
  reservationSchema,
  type ReservationStatus,
  type TableStatus,
} from '@/lib/validation/tables';

export interface TableActionState {
  error?: string;
  success?: string;
}

export async function createDiningAreaAction(
  _prev: TableActionState,
  formData: FormData,
): Promise<TableActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'tables.manage',
    )
  ) {
    return { error: 'You do not have permission to manage dining areas.' };
  }

  const parsed = diningAreaSchema.safeParse({
    name: formData.get('name'),
    floorLevel: formData.get('floorLevel') ?? '',
    sortOrder: formData.get('sortOrder') ?? 0,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid dining area.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('dining_areas').insert({
    organization_id: tenant.organization.id,
    branch_id: tenant.activeBranch.id,
    name: parsed.data.name,
    floor_level: parsed.data.floorLevel || null,
    sort_order: parsed.data.sortOrder,
  });

  if (error) {
    if (error.code === '23505') return { error: 'A dining area with that name already exists in this branch.' };
    return { error: error.message };
  }

  revalidatePath('/dashboard/tables');
  return { success: `Dining area "${parsed.data.name}" created.` };
}

export async function deleteDiningAreaAction(areaId: string): Promise<TableActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'tables.manage',
    )
  ) {
    return { error: 'Permission denied.' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('dining_areas')
    .delete()
    .eq('id', areaId)
    .eq('organization_id', tenant.organization.id)
    .eq('branch_id', tenant.activeBranch.id);

  if (error) return { error: error.message };
  revalidatePath('/dashboard/tables');
  return { success: 'Dining area deleted.' };
}

export async function createTableAction(
  _prev: TableActionState,
  formData: FormData,
): Promise<TableActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'tables.manage',
    )
  ) {
    return { error: 'You do not have permission to create tables.' };
  }

  const parsed = diningTableSchema.safeParse({
    diningAreaId: formData.get('diningAreaId') ?? '',
    tableNumber: formData.get('tableNumber'),
    label: formData.get('label') ?? '',
    capacity: formData.get('capacity') ?? 4,
    shape: formData.get('shape') ?? 'square',
    posX: formData.get('posX') ?? 0,
    posY: formData.get('posY') ?? 0,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid table configuration.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('dining_tables').insert({
    organization_id: tenant.organization.id,
    branch_id: tenant.activeBranch.id,
    dining_area_id: parsed.data.diningAreaId || null,
    table_number: parsed.data.tableNumber,
    label: parsed.data.label || null,
    capacity: parsed.data.capacity,
    shape: parsed.data.shape,
    pos_x: parsed.data.posX,
    pos_y: parsed.data.posY,
  });

  if (error) {
    if (error.code === '23505') return { error: 'That table number already exists in this branch.' };
    return { error: error.message };
  }

  revalidatePath('/dashboard/tables');
  return { success: `Table "${parsed.data.tableNumber}" created.` };
}

export async function transitionTableAction(payload: {
  tableId: string;
  currentStatus: TableStatus;
  expectedVersion: number;
  newStatus: TableStatus;
  eventType:
    | 'opened'
    | 'released'
    | 'status_changed'
    | 'waiter_assigned'
    | 'split_bill';
  waiterId?: string | null;
  notes?: string;
}): Promise<TableActionState> {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'tables.manage',
    )
  ) {
    return { error: 'Permission denied.' };
  }

  if (
    payload.eventType !== 'waiter_assigned' &&
    payload.eventType !== 'split_bill' &&
    !canTransitionTableStatus(payload.currentStatus, payload.newStatus)
  ) {
    return {
      error: `Cannot transition table from "${payload.currentStatus}" to "${payload.newStatus}".`,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('transition_table_status', {
    p_table_id: payload.tableId,
    p_expected_version: payload.expectedVersion,
    p_new_status: payload.newStatus,
    p_event_type: payload.eventType,
    p_waiter_id: payload.waiterId ?? null,
    p_notes: payload.notes ?? null,
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/tables');
  return { success: `Table updated to ${payload.newStatus}.` };
}

export async function transferTableAction(
  _prev: TableActionState,
  formData: FormData,
): Promise<TableActionState> {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'tables.manage',
    )
  ) {
    return { error: 'Permission denied.' };
  }

  const sourceTableId = String(formData.get('sourceTableId') ?? '');
  const targetTableId = String(formData.get('targetTableId') ?? '');
  if (!sourceTableId || !targetTableId) {
    return { error: 'Select both a source (occupied) and target (available) table.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('transfer_table_session', {
    p_source_table_id: sourceTableId,
    p_target_table_id: targetTableId,
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/tables');
  return { success: 'Table transferred successfully.' };
}

export async function mergeTablesAction(
  _prev: TableActionState,
  formData: FormData,
): Promise<TableActionState> {
  const tenant = await requireTenantContext();
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'tables.manage',
    )
  ) {
    return { error: 'Permission denied.' };
  }

  const primaryTableId = String(formData.get('primaryTableId') ?? '');
  const secondaryTableId = String(formData.get('secondaryTableId') ?? '');
  if (!primaryTableId || !secondaryTableId) {
    return { error: 'Select both a primary (occupied) and secondary (available) table.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('merge_tables_session', {
    p_primary_table_id: primaryTableId,
    p_secondary_table_id: secondaryTableId,
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/tables');
  return { success: 'Tables merged successfully.' };
}

export async function deleteTableAction(tableId: string): Promise<TableActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'tables.manage',
    )
  ) {
    return { error: 'Permission denied.' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('dining_tables')
    .delete()
    .eq('id', tableId)
    .eq('organization_id', tenant.organization.id)
    .eq('branch_id', tenant.activeBranch.id)
    .neq('status', 'occupied');

  if (error) return { error: error.message };
  revalidatePath('/dashboard/tables');
  return { success: 'Table deleted.' };
}

export async function createReservationAction(
  _prev: TableActionState,
  formData: FormData,
): Promise<TableActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'reservations.manage',
    )
  ) {
    return { error: 'You do not have permission to create reservations.' };
  }

  const parsed = reservationSchema.safeParse({
    tableId: formData.get('tableId') ?? '',
    customerName: formData.get('customerName'),
    customerPhone: formData.get('customerPhone'),
    customerEmail: formData.get('customerEmail') ?? '',
    partySize: formData.get('partySize') ?? 2,
    reservedFor: formData.get('reservedFor'),
    durationMinutes: formData.get('durationMinutes') ?? 90,
    notes: formData.get('notes') ?? '',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid reservation details.' };
  }

  const reservedDate = new Date(parsed.data.reservedFor);
  if (Number.isNaN(reservedDate.getTime())) {
    return { error: 'Invalid reservation date/time.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('table_reservations').insert({
    organization_id: tenant.organization.id,
    branch_id: tenant.activeBranch.id,
    table_id: parsed.data.tableId || null,
    customer_name: parsed.data.customerName,
    customer_phone: parsed.data.customerPhone,
    customer_email: parsed.data.customerEmail || null,
    party_size: parsed.data.partySize,
    reserved_for: reservedDate.toISOString(),
    duration_minutes: parsed.data.durationMinutes,
    status: 'confirmed',
    notes: parsed.data.notes || null,
    created_by: tenant.user.id,
  });

  if (error) return { error: error.message };

  revalidatePath('/dashboard/tables');
  return { success: `Reservation confirmed for ${parsed.data.customerName}.` };
}

export async function updateReservationStatusAction(payload: {
  reservationId: string;
  currentStatus: ReservationStatus;
  nextStatus: ReservationStatus;
  tableId: string | null;
  tableVersion?: number;
}): Promise<TableActionState> {
  const tenant = await requireTenantContext();
  if (!tenant.activeBranch) return { error: 'No active branch selected.' };
  if (
    !hasPermission(
      { isOwner: tenant.membership.is_owner, permissions: tenant.permissions },
      'reservations.manage',
    )
  ) {
    return { error: 'Permission denied.' };
  }

  if (!canTransitionReservationStatus(payload.currentStatus, payload.nextStatus)) {
    return {
      error: `Cannot change reservation from "${payload.currentStatus}" to "${payload.nextStatus}".`,
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('table_reservations')
    .update({ status: payload.nextStatus })
    .eq('id', payload.reservationId)
    .eq('organization_id', tenant.organization.id)
    .eq('branch_id', tenant.activeBranch.id);

  if (error) return { error: error.message };

  if (
    payload.nextStatus === 'seated' &&
    payload.tableId &&
    payload.tableVersion !== undefined
  ) {
    await supabase.rpc('transition_table_status', {
      p_table_id: payload.tableId,
      p_expected_version: payload.tableVersion,
      p_new_status: 'occupied',
      p_event_type: 'reservation_seated',
      p_waiter_id: tenant.user.id,
      p_notes: `Reservation ${payload.reservationId} seated`,
    });
  }

  revalidatePath('/dashboard/tables');
  return { success: `Reservation marked ${payload.nextStatus}.` };
}
